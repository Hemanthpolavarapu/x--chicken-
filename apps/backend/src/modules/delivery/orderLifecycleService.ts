import { ObjectId } from "mongodb";
import {
  USER_ROLES,
  type DeliveryAssignmentDTO,
  type PartnerOrderTransitionInput,
} from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryAssignmentDocument,
  DeliveryPartnerDocument,
  ensureDeliveryIndexes,
} from "@/database/deliveryCollections";
import {
  ensurePhase3Indexes,
  OrderDocument,
  PHASE3_COLLECTIONS,
  StoreDocument,
} from "@/database/phase3Collections";
import { ApiError } from "@/lib/apiResponse";
import { writePartnerAuditLog } from "@/modules/audit/logger";
import { createNotification, recordOrderEvent } from "@/modules/notifications/service";
import { invalidateVendorStoreCache } from "@/modules/vendor/service";
import { dispatchDeliveryPartnerForOrder, toDeliveryAssignmentDTO } from "./dispatchService";
import { generateDeliveryOtp, hashDeliveryOtp, verifyDeliveryOtpHash } from "./otp";
import { invalidatePartnerCache } from "./partnerService";
import { assertValidOrderTransition } from "./stateMachine";
import { creditPartnerForDelivery } from "./walletService";

const MAX_DELIVERY_OTP_ATTEMPTS = 5;
const DELIVERY_OTP_TTL_MS = 4 * 60 * 60 * 1000;

export async function transitionPartnerOrderStatus(input: {
  partner: DeliveryPartnerDocument;
  assignmentId: ObjectId;
  payload: PartnerOrderTransitionInput;
  meta: { ip?: string; userAgent?: string };
}): Promise<{ assignment: DeliveryAssignmentDTO; earningsCredited: number }> {
  const db = await getDatabase();
  await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);

  const assignmentsCol = db.collection<DeliveryAssignmentDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS
  );
  const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
  const storesCol = db.collection<StoreDocument>(PHASE3_COLLECTIONS.STORES);
  const partnersCol = db.collection<DeliveryPartnerDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
  );

  const assignment = await assignmentsCol.findOne({
    _id: input.assignmentId,
    partnerId: input.partner._id!,
  });
  if (!assignment) {
    throw new ApiError("NOT_FOUND", "Delivery assignment not found for your account.", 404);
  }

  const order = await ordersCol.findOne({
    _id: assignment.orderId,
    partnerId: input.partner._id!,
  });
  if (!order) {
    throw new ApiError("NOT_FOUND", "Assigned order not found.", 404);
  }

  const nextStatus = input.payload.status;
  assertValidOrderTransition(assignment.status, nextStatus, USER_ROLES.DELIVERY_PARTNER, true);

  const now = new Date();
  const orderSet: Record<string, unknown> = { status: nextStatus, updatedAt: now };
  const assignSet: Record<string, unknown> = { status: nextStatus, updatedAt: now };
  let generatedPlainOtp: string | null = null;
  let earningsCredited = 0;

  if (nextStatus === "ARRIVED_AT_STORE") {
    assignSet.arrivedAtStoreAt = now;
    if (order.status === "ASSIGNED" || order.status === "PREPARING") {
      delete orderSet.status;
    }
  } else if (nextStatus === "PICKED_UP") {
    if (order.status === "ASSIGNED" || order.status === "PREPARING") {
      throw new ApiError(
        "CONFLICT",
        "Order is still being prepared by the store. Wait until it is ready for pickup.",
        409
      );
    }
    if (!order.vendorPickupVerified && !assignment.vendorPickupVerified) {
      throw new ApiError(
        "CONFLICT",
        "Store vendor must verify your Order ID and handover before pickup can be confirmed.",
        409
      );
    }
    if (!input.payload.packageVerified) {
      throw new ApiError(
        "BAD_REQUEST",
        "Confirm package checklist verification before marking order picked up.",
        400
      );
    }
    generatedPlainOtp = generateDeliveryOtp();
    orderSet.deliveryOtpHash = hashDeliveryOtp(order._id!.toHexString(), generatedPlainOtp);
    orderSet.deliveryOtpExpiresAt = new Date(now.getTime() + DELIVERY_OTP_TTL_MS);
    orderSet.deliveryOtpAttempts = 0;
    orderSet.pickedUpAt = now;

    assignSet.packageVerified = true;
    assignSet.pickedUpAt = now;
  } else if (nextStatus === "OUT_FOR_DELIVERY") {
    orderSet.outForDeliveryAt = now;
    assignSet.outForDeliveryAt = now;
  } else if (nextStatus === "ARRIVED_AT_CUSTOMER") {
    assignSet.arrivedAtCustomerAt = now;
  } else if (nextStatus === "DELIVERED") {
    if (!order.deliveryOtpHash || !order.deliveryOtpExpiresAt) {
      throw new ApiError("CONFLICT", "Delivery OTP was not initialized for this order.", 409);
    }
    if (order.deliveryOtpExpiresAt <= now) {
      throw new ApiError("CONFLICT", "Delivery OTP has expired. Contact support/admin.", 409);
    }
    if ((order.deliveryOtpAttempts ?? 0) >= MAX_DELIVERY_OTP_ATTEMPTS) {
      throw new ApiError(
        "TOO_MANY_REQUESTS",
        "Maximum delivery OTP verification attempts exceeded. Escalate to support.",
        429
      );
    }
    if (!input.payload.deliveryOtp) {
      throw new ApiError("BAD_REQUEST", "Customer 4-digit delivery OTP is required.", 400);
    }

    const isOtpMatch = verifyDeliveryOtpHash(
      order._id!.toHexString(),
      input.payload.deliveryOtp,
      order.deliveryOtpHash
    );
    if (!isOtpMatch) {
      await ordersCol.updateOne(
        { _id: order._id! },
        { $inc: { deliveryOtpAttempts: 1 }, $set: { updatedAt: now } }
      );
      throw new ApiError("BAD_REQUEST", "Invalid 4-digit delivery OTP.", 400);
    }

    if (order.paymentMethod === "COD" && !input.payload.codCollected) {
      throw new ApiError(
        "BAD_REQUEST",
        `Confirm Cash on Delivery collection of ₹${order.totalAmount} before completing delivery.`,
        400
      );
    }

    orderSet.deliveredAt = now;
    if (order.paymentMethod === "COD") {
      orderSet.codCollected = true;
      orderSet.codCollectedAmount = order.totalAmount;
      orderSet.codCollectedAt = now;
      assignSet.codCollected = true;
      assignSet.codCollectedAmount = order.totalAmount;
    }
    assignSet.deliveredAt = now;
  } else if (nextStatus === "FAILED_DELIVERY" || nextStatus === "RETURN_REQUIRED") {
    const reason = input.payload.reason?.trim();
    if (!reason || reason.length < 3) {
      throw new ApiError("BAD_REQUEST", "Please provide a valid reason for delivery failure/return.", 400);
    }
    orderSet.failedDeliveryReason = reason;
    if (nextStatus === "RETURN_REQUIRED") {
      orderSet.returnReason = reason;
      assignSet.returnReason = reason;
    } else {
      assignSet.failedReason = reason;
    }
  } else if (nextStatus === "RETURNED") {
    orderSet.returnedAt = now;
    assignSet.returnedAt = now;
  }

  const updatedOrder = await ordersCol.findOneAndUpdate(
    { _id: order._id!, status: order.status, partnerId: input.partner._id! },
    { $set: orderSet },
    { returnDocument: "after" }
  );

  if (!updatedOrder) {
    throw new ApiError("CONFLICT", "Order status changed concurrently. Please refresh.", 409);
  }

  const updatedAssignment = await assignmentsCol.findOneAndUpdate(
    { _id: assignment._id!, partnerId: input.partner._id! },
    { $set: assignSet },
    { returnDocument: "after" }
  );

  // Release store & rider capacity on terminal outcomes (DELIVERED or RETURNED)
  if (nextStatus === "DELIVERED" || nextStatus === "RETURNED") {
    await Promise.all([
      order.storeId
        ? storesCol.updateOne(
            { _id: order.storeId, activeOrderCount: { $gt: 0 } },
            { $inc: { activeOrderCount: -1 }, $set: { updatedAt: now } }
          )
        : Promise.resolve(),
      partnersCol.updateOne(
        { _id: input.partner._id!, activeDeliveryCount: { $gt: 0 } },
        {
          $inc: {
            activeDeliveryCount: -1,
            ...(nextStatus === "DELIVERED" ? { totalDeliveries: 1 } : {}),
          },
          $set: { updatedAt: now },
        }
      ),
    ]);
    invalidatePartnerCache(input.partner.userId.toHexString());
    if (order.vendorId) {
      const store = await storesCol.findOne({ _id: order.storeId });
      if (store) {
        // Vendor cache is keyed by vendor userId; clear when available
        const vendorUser = await db
          .collection("vendors")
          .findOne({ _id: order.vendorId }, { projection: { userId: 1 } });
        if (vendorUser?.userId) {
          invalidateVendorStoreCache(vendorUser.userId.toHexString());
        }
      }
    }
  }

  if (nextStatus === "DELIVERED" && updatedAssignment) {
    const creditRes = await creditPartnerForDelivery({
      assignment: updatedAssignment,
      order: updatedOrder,
      partner: input.partner,
    });
    earningsCredited = creditRes.amount;
  }

  const customerNotificationMessage = (() => {
    if (nextStatus === "PICKED_UP" && generatedPlainOtp) {
      return `${input.partner.fullName} picked up your fresh order ${order.orderNumber}. Your delivery OTP is ${generatedPlainOtp}.`;
    }
    if (nextStatus === "OUT_FOR_DELIVERY") {
      return `${input.partner.fullName} is out for delivery with order ${order.orderNumber}.`;
    }
    if (nextStatus === "ARRIVED_AT_CUSTOMER") {
      return `${input.partner.fullName} has arrived at your delivery location for ${order.orderNumber}.`;
    }
    if (nextStatus === "DELIVERED") {
      return `Order ${order.orderNumber} delivered! Enjoy your fresh X-Chicken order.`;
    }
    if (nextStatus === "FAILED_DELIVERY" || nextStatus === "RETURN_REQUIRED") {
      return `Delivery update for ${order.orderNumber}: ${input.payload.reason}`;
    }
    return `Delivery partner updated order ${order.orderNumber} to ${nextStatus.replace(/_/g, " ")}.`;
  })();

  const vendorUserDoc = order.vendorId
    ? await db.collection("vendors").findOne({ _id: order.vendorId }, { projection: { userId: 1 } })
    : null;

  await Promise.all([
    recordOrderEvent({
      orderId: order._id!,
      actorId: input.partner.userId,
      actorRole: USER_ROLES.DELIVERY_PARTNER,
      eventType:
        nextStatus === "ARRIVED_AT_STORE"
          ? "PARTNER_ARRIVED_AT_VENDOR"
          : nextStatus === "PICKED_UP"
          ? "ORDER_PICKED_UP"
          : nextStatus === "ARRIVED_AT_CUSTOMER"
          ? "PARTNER_ARRIVED_AT_CUSTOMER"
          : nextStatus === "DELIVERED"
          ? "ORDER_DELIVERED"
          : nextStatus === "FAILED_DELIVERY"
          ? "DELIVERY_FAILED"
          : `ORDER_${nextStatus}`,
      message:
        nextStatus === "PICKED_UP"
          ? `Order picked up and sealed package verified by ${input.partner.fullName}.`
          : `Partner updated order status to ${nextStatus.replace(/_/g, " ")}.`,
    }),
    createNotification({
      recipientId: order.customerId,
      recipientRole: USER_ROLES.CUSTOMER,
      type: `ORDER_${nextStatus}`,
      title: `Order ${order.orderNumber}: ${nextStatus.replace(/_/g, " ")}`,
      message: customerNotificationMessage,
      orderId: order._id!,
    }),
    vendorUserDoc?.userId &&
    (nextStatus === "ARRIVED_AT_STORE" ||
      nextStatus === "PICKED_UP" ||
      nextStatus === "DELIVERED" ||
      nextStatus === "FAILED_DELIVERY" ||
      nextStatus === "RETURN_REQUIRED")
      ? createNotification({
          recipientId: vendorUserDoc.userId as ObjectId,
          recipientRole: USER_ROLES.VENDOR,
          type: `ORDER_${nextStatus}`,
          title: `Order ${order.orderNumber}: ${nextStatus.replace(/_/g, " ")}`,
          message:
            nextStatus === "ARRIVED_AT_STORE"
              ? `${input.partner.fullName} has arrived at your store. Verify Order ID ${order.orderNumber} for handover.`
              : nextStatus === "PICKED_UP"
              ? `${input.partner.fullName} picked up order ${order.orderNumber}.`
              : nextStatus === "DELIVERED"
              ? `Order ${order.orderNumber} delivered by ${input.partner.fullName} (OTP verified).`
              : `Delivery update for ${order.orderNumber}: ${input.payload.reason ?? nextStatus}.`,
          orderId: order._id!,
        })
      : Promise.resolve(),
    writePartnerAuditLog({
      actorId: input.partner.userId,
      actorRole: USER_ROLES.DELIVERY_PARTNER,
      action: `ORDER_STATUS_${nextStatus}`,
      entityType: "delivery_assignment",
      entityId: assignment._id!.toHexString(),
      ip: input.meta.ip,
      userAgent: input.meta.userAgent,
      metadata: {
        orderId: order._id!.toHexString(),
        orderNumber: order.orderNumber,
        codCollected: nextStatus === "DELIVERED" ? updatedOrder.codCollected : undefined,
        earningsCredited: nextStatus === "DELIVERED" ? earningsCredited : undefined,
      },
    }),
  ]);

  const store = order.storeId ? await storesCol.findOne({ _id: order.storeId }) : null;
  return {
    assignment: toDeliveryAssignmentDTO(updatedAssignment ?? assignment, updatedOrder, store),
    earningsCredited,
  };
}

export async function listPartnerOrdersAndHistory(input: {
  partnerId: ObjectId;
  page?: number;
  limit?: number;
  statusFilter?: string;
}) {
  const db = await getDatabase();
  await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);

  const assignmentsCol = db.collection<DeliveryAssignmentDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS
  );
  const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
  const storesCol = db.collection<StoreDocument>(PHASE3_COLLECTIONS.STORES);

  const activeStatuses = [
    "ASSIGNED_TO_PARTNER",
    "PARTNER_ACCEPTED",
    "ARRIVED_AT_STORE",
    "PICKED_UP",
    "OUT_FOR_DELIVERY",
    "ARRIVED_AT_CUSTOMER",
    "RETURN_REQUIRED",
  ] as const;
  const historyStatuses = ["DELIVERED", "FAILED_DELIVERY", "RETURNED", "CANCELLED"] as const;

  const page = Math.max(1, input.page ?? 1);
  const limit = Math.min(50, Math.max(1, input.limit ?? 15));
  const skip = (page - 1) * limit;

  const historyQuery: Record<string, unknown> = {
    partnerId: input.partnerId,
    status:
      input.statusFilter && historyStatuses.includes(input.statusFilter as (typeof historyStatuses)[number])
        ? input.statusFilter
        : { $in: [...historyStatuses] },
  };

  const [activeDocs, historyDocs, totalHistory] = await Promise.all([
    assignmentsCol
      .find({ partnerId: input.partnerId, status: { $in: [...activeStatuses] } })
      .sort({ assignedAt: -1 })
      .toArray(),
    assignmentsCol
      .find(historyQuery)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    assignmentsCol.countDocuments(historyQuery),
  ]);

  const allDocs = [...activeDocs, ...historyDocs];
  if (allDocs.length === 0) {
    return {
      activeAssignments: [],
      historyAssignments: [],
      pagination: { page, limit, total: 0, totalPages: 1 },
    };
  }

  const [orders, stores] = await Promise.all([
    ordersCol.find({ _id: { $in: allDocs.map((a) => a.orderId) } }).toArray(),
    storesCol.find({ _id: { $in: allDocs.map((a) => a.storeId) } }).toArray(),
  ]);
  const orderMap = new Map(orders.map((o) => [o._id!.toHexString(), o]));
  const storeMap = new Map(stores.map((s) => [s._id!.toHexString(), s]));

  const mapAssignment = (doc: DeliveryAssignmentDocument) => {
    const ord = orderMap.get(doc.orderId.toHexString());
    if (!ord) return null;
    const store = storeMap.get(doc.storeId.toHexString());
    return toDeliveryAssignmentDTO(doc, ord, store);
  };

  return {
    activeAssignments: activeDocs
      .map(mapAssignment)
      .filter((x): x is DeliveryAssignmentDTO => x !== null),
    historyAssignments: historyDocs
      .map(mapAssignment)
      .filter((x): x is DeliveryAssignmentDTO => x !== null),
    pagination: {
      page,
      limit,
      total: totalHistory,
      totalPages: Math.max(1, Math.ceil(totalHistory / limit)),
    },
  };
}

export async function releasePartnerAssignmentBeforePickup(input: {
  partner: DeliveryPartnerDocument;
  assignmentId: ObjectId;
  reason: string;
  meta: { ip?: string; userAgent?: string };
}): Promise<{ released: boolean; orderId: string }> {
  const db = await getDatabase();
  await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);

  const assignmentsCol = db.collection<DeliveryAssignmentDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS
  );
  const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
  const partnersCol = db.collection<DeliveryPartnerDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
  );

  const assignment = await assignmentsCol.findOne({
    _id: input.assignmentId,
    partnerId: input.partner._id!,
  });
  if (!assignment) {
    throw new ApiError("NOT_FOUND", "Delivery assignment not found.", 404);
  }

  const releasableStatuses = new Set([
    "ASSIGNED_TO_PARTNER",
    "PARTNER_ACCEPTED",
    "ARRIVED_AT_STORE",
  ]);
  if (!releasableStatuses.has(assignment.status)) {
    throw new ApiError(
      "CONFLICT",
      "Cannot release an order once it has been picked up. Use Return to Store instead.",
      409
    );
  }

  const now = new Date();
  const updatedOrder = await ordersCol.findOneAndUpdate(
    {
      _id: assignment.orderId,
      partnerId: input.partner._id!,
      status: { $in: ["ASSIGNED_TO_PARTNER", "PARTNER_ACCEPTED", "ARRIVED_AT_STORE"] },
    },
    {
      $set: {
        status: "READY_FOR_PICKUP",
        deliveryDispatchStatus: "SEARCHING",
        updatedAt: now,
      },
      $unset: {
        partnerId: "",
        partnerName: "",
        partnerPhone: "",
        deliveryAssignmentId: "",
        vendorPickupVerified: "",
        vendorPickupVerifiedAt: "",
        vendorPickupVerifiedBy: "",
      },
    },
    { returnDocument: "after" }
  );

  if (!updatedOrder) {
    throw new ApiError("CONFLICT", "Order status changed concurrently.", 409);
  }

  await Promise.all([
    assignmentsCol.updateOne(
      { _id: assignment._id! },
      {
        $set: {
          status: "CANCELLED",
          failedReason: input.reason,
          cancelledAt: now,
          updatedAt: now,
        },
      }
    ),
    partnersCol.updateOne(
      { _id: input.partner._id!, activeDeliveryCount: { $gt: 0 } },
      { $inc: { activeDeliveryCount: -1 }, $set: { updatedAt: now } }
    ),
    recordOrderEvent({
      orderId: assignment.orderId,
      actorId: input.partner.userId,
      actorRole: USER_ROLES.DELIVERY_PARTNER,
      eventType: "PARTNER_RELEASED_ORDER",
      message: `${input.partner.fullName} cancelled/released pickup before collection: ${input.reason}`,
    }),
    writePartnerAuditLog({
      actorId: input.partner.userId,
      actorRole: USER_ROLES.DELIVERY_PARTNER,
      action: "PARTNER_ORDER_RELEASED_BEFORE_PICKUP",
      entityType: "delivery_assignment",
      entityId: assignment._id!.toHexString(),
      ip: input.meta.ip,
      userAgent: input.meta.userAgent,
      metadata: { orderId: assignment.orderId.toHexString(), reason: input.reason },
    }),
  ]);

  invalidatePartnerCache(input.partner.userId.toHexString());
  await dispatchDeliveryPartnerForOrder(assignment.orderId).catch(() => {});

  return { released: true, orderId: assignment.orderId.toHexString() };
}
