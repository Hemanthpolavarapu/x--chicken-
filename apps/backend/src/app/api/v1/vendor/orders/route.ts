import { ObjectId } from "mongodb";
import { DeliveryAssignmentStatus, USER_ROLES } from "@x-chicken/shared";
import { getCollection } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryAssignmentDocument,
} from "@/database/deliveryCollections";
import {
  OrderDocument,
  PHASE3_COLLECTIONS,
  VendorOrderOfferDocument,
} from "@/database/phase3Collections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, handleCorsPreflight } from "@/middleware/cors";
import {
  dispatchDueScheduledOrders,
  expireStaleOffers,
  toVendorOfferDTO,
} from "@/modules/dispatch/engine";
import { toVendorOrderDTO } from "@/modules/orders/service";
import { getVendorAndStoreByUserId } from "@/modules/vendor/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    const auth = await requireRole(request, "VENDOR", [USER_ROLES.VENDOR]);
    const data = await getVendorAndStoreByUserId(auth.user._id!);
    if (!data) {
      throw new ApiError("NOT_FOUND", "Vendor store not found.", 404);
    }

    await Promise.all([expireStaleOffers(), dispatchDueScheduledOrders()]);

    const offersCol = await getCollection<VendorOrderOfferDocument>(
      PHASE3_COLLECTIONS.VENDOR_ORDER_OFFERS
    );
    const ordersCol = await getCollection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);

    const now = new Date();
    const [pendingOffers, assignedOrders] = await Promise.all([
      offersCol
        .find({
          vendorId: data.vendor._id!,
          status: "OFFERED",
          expiresAt: { $gt: now },
        })
        .sort({ offeredAt: -1 })
        .toArray(),
      ordersCol
        .find({ vendorId: data.vendor._id! })
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray(),
    ]);

    const offerOrderIds = pendingOffers.map((o) => o.orderId);
    const offerOrders =
      offerOrderIds.length > 0
        ? await ordersCol.find({ _id: { $in: offerOrderIds } }).toArray()
        : [];
    const offerOrderMap = new Map(offerOrders.map((o) => [o._id!.toHexString(), o]));

    const incomingOffers = pendingOffers
      .map((offer) => {
        const ord = offerOrderMap.get(offer.orderId.toHexString());
        return ord ? toVendorOfferDTO(offer, ord) : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const activeStatuses = new Set([
      "ASSIGNED",
      "PREPARING",
      "READY_FOR_PICKUP",
      "ASSIGNED_TO_PARTNER",
      "PARTNER_ACCEPTED",
      "ARRIVED_AT_STORE",
      "PICKED_UP",
      "OUT_FOR_DELIVERY",
      "ARRIVED_AT_CUSTOMER",
      "FAILED_DELIVERY",
      "RETURN_REQUIRED",
    ]);

    const assignmentIds = assignedOrders
      .map((o) => o.deliveryAssignmentId)
      .filter((id): id is ObjectId => Boolean(id));
    const assignmentsCol = await getCollection<DeliveryAssignmentDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS
    );
    const assignments =
      assignmentIds.length > 0
        ? await assignmentsCol
            .find(
              { _id: { $in: assignmentIds } },
              { projection: { _id: 1, status: 1 } }
            )
            .toArray()
        : [];
    const assignmentStatusMap = new Map<string, DeliveryAssignmentStatus>(
      assignments.map((a) => [a._id!.toHexString(), a.status])
    );

    const activeOrders: ReturnType<typeof toVendorOrderDTO>[] = [];
    const completedOrders: ReturnType<typeof toVendorOrderDTO>[] = [];
    let deliveredCount = 0;
    let deliveredRevenue = 0;

    // Single O(N) pass for active, completed, count, and revenue
    for (const o of assignedOrders) {
      const assignmentStatus = o.deliveryAssignmentId
        ? assignmentStatusMap.get(o.deliveryAssignmentId.toHexString())
        : undefined;
      if (activeStatuses.has(o.status)) {
        activeOrders.push(toVendorOrderDTO(o, assignmentStatus));
      } else if (o.status === "DELIVERED" || o.status === "CANCELLED" || o.status === "RETURNED") {
        completedOrders.push(toVendorOrderDTO(o, assignmentStatus));
        if (o.status === "DELIVERED") {
          deliveredCount += 1;
          deliveredRevenue += o.totalAmount;
        }
      }
    }

    return applyCorsHeaders(
      request,
      apiSuccess({
        incomingOffers,
        activeOrders,
        completedOrders,
        metrics: {
          incomingCount: incomingOffers.length,
          activeCount: activeOrders.length,
          deliveredCount,
          totalRevenue: deliveredRevenue,
        },
      })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
