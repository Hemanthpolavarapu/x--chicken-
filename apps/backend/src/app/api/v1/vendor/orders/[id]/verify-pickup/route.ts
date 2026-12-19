import { ObjectId } from "mongodb";
import { USER_ROLES, vendorPickupVerifySchema } from "@x-chicken/shared";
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
} from "@/database/phase3Collections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { getClientIp } from "@/middleware/rateLimit";
import { writePartnerAuditLog } from "@/modules/audit/logger";
import { createNotification, recordOrderEvent } from "@/modules/notifications/service";
import { toVendorOrderDTO } from "@/modules/orders/service";
import { getVendorAndStoreByUserId } from "@/modules/vendor/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PICKUP_VERIFIABLE_ORDER_STATUSES = new Set([
  "READY_FOR_PICKUP",
  "ASSIGNED_TO_PARTNER",
  "PARTNER_ACCEPTED",
  "ARRIVED_AT_STORE",
]);

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

/**
 * Vendor verifies the X-Chicken Order ID and assigned Delivery Partner before handover.
 * Unlocks the partner's ORDER PICKED UP action in orderLifecycleService.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertTrustedOrigin(request);
    const auth = await requireRole(request, "VENDOR", [USER_ROLES.VENDOR]);
    const vendorData = await getVendorAndStoreByUserId(auth.user._id!);
    if (!vendorData) {
      throw new ApiError("NOT_FOUND", "Vendor store not found.", 404);
    }

    const { id } = await context.params;
    if (!ObjectId.isValid(id)) {
      throw new ApiError("BAD_REQUEST", "Invalid order ID.", 400);
    }

    const body = await request.json().catch(() => ({}));
    const parsed = vendorPickupVerifySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new ApiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid pickup verification payload",
        400,
        parsed.error.flatten()
      );
    }

    const db = await getDatabase();
    await Promise.all([ensurePhase3Indexes(db), ensureDeliveryIndexes(db)]);
    const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
    const assignmentsCol = db.collection<DeliveryAssignmentDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS
    );
    const partnersCol = db.collection<DeliveryPartnerDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
    );

    const existing = await ordersCol.findOne({
      _id: new ObjectId(id),
      vendorId: vendorData.vendor._id!,
    });

    if (!existing) {
      throw new ApiError("NOT_FOUND", "Order not found for your store.", 404);
    }

    if (!existing.partnerId) {
      throw new ApiError(
        "CONFLICT",
        "No delivery partner is assigned to this order yet.",
        409
      );
    }

    if (parsed.data.orderNumber) {
      const submittedNum = parsed.data.orderNumber.trim().replace(/^#/, "").toUpperCase();
      const actualNum = existing.orderNumber.trim().replace(/^#/, "").toUpperCase();
      if (submittedNum !== actualNum) {
        throw new ApiError(
          "BAD_REQUEST",
          `Order ID mismatch. Expected ${existing.orderNumber}.`,
          400
        );
      }
    }

    if (parsed.data.partnerId && parsed.data.partnerId !== existing.partnerId.toHexString()) {
      throw new ApiError(
        "CONFLICT",
        "Assigned delivery partner does not match verification request.",
        409
      );
    }

    if (!PICKUP_VERIFIABLE_ORDER_STATUSES.has(existing.status)) {
      throw new ApiError(
        "CONFLICT",
        "Order must be marked Ready for Pickup before handover.",
        409
      );
    }

    const assignment = await assignmentsCol.findOne(
      existing.deliveryAssignmentId
        ? { _id: existing.deliveryAssignmentId, partnerId: existing.partnerId }
        : { orderId: existing._id!, partnerId: existing.partnerId }
    );
    const partnerAssignmentStatus = assignment?.status ?? existing.status;

    if (partnerAssignmentStatus !== "ARRIVED_AT_STORE") {
      throw new ApiError(
        "CONFLICT",
        "Delivery partner must arrive at the store before handover.",
        409
      );
    }

    if (existing.vendorPickupVerified) {
      return applyCorsHeaders(
        request,
        apiSuccess({
          order: toVendorOrderDTO(existing, assignment?.status),
          alreadyVerified: true,
        })
      );
    }

    const now = new Date();
    const updatedOrder = await ordersCol.findOneAndUpdate(
      {
        _id: existing._id!,
        vendorId: vendorData.vendor._id!,
        partnerId: existing.partnerId,
        status: existing.status,
      },
      {
        $set: {
          vendorPickupVerified: true,
          vendorPickupVerifiedAt: now,
          vendorPickupVerifiedBy: auth.user._id!,
          updatedAt: now,
        },
      },
      { returnDocument: "after" }
    );

    if (!updatedOrder) {
      throw new ApiError("CONFLICT", "Order state changed concurrently.", 409);
    }

    await assignmentsCol.updateOne(
      { orderId: existing._id!, partnerId: existing.partnerId },
      {
        $set: {
          vendorPickupVerified: true,
          vendorPickupVerifiedAt: now,
          vendorPickupVerifiedBy: auth.user._id!,
          updatedAt: now,
        },
      }
    );

    const partner = await partnersCol.findOne({ _id: existing.partnerId });

    await Promise.all([
      recordOrderEvent({
        orderId: existing._id!,
        actorId: auth.user._id!,
        actorRole: USER_ROLES.VENDOR,
        eventType: "PICKUP_VERIFIED",
        message: `${vendorData.store.storeName} verified Order ID ${existing.orderNumber} for handover to ${existing.partnerName || "partner"}.`,
        metadata: {
          partnerId: existing.partnerId.toHexString(),
          notes: parsed.data.notes,
        },
      }),
      partner
        ? createNotification({
            recipientId: partner.userId,
            recipientRole: USER_ROLES.DELIVERY_PARTNER,
            type: "PICKUP_VERIFIED",
            title: `Pickup Verified (${existing.orderNumber})`,
            message: `${vendorData.store.storeName} verified your handover. You can now tap ORDER PICKED UP.`,
            orderId: existing._id!,
          })
        : Promise.resolve(),
      writePartnerAuditLog({
        actorId: auth.user._id!,
        actorRole: USER_ROLES.VENDOR,
        action: "VENDOR_PICKUP_VERIFIED",
        entityType: "order",
        entityId: existing._id!.toHexString(),
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent") ?? undefined,
        metadata: {
          orderNumber: existing.orderNumber,
          partnerId: existing.partnerId.toHexString(),
        },
      }),
    ]);

    return applyCorsHeaders(
      request,
      apiSuccess({ order: toVendorOrderDTO(updatedOrder, assignment?.status) })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
