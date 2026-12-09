import { ObjectId } from "mongodb";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryAssignmentDocument,
  ensureDeliveryIndexes,
} from "@/database/deliveryCollections";
import {
  ensurePhase3Indexes,
  OrderDocument,
  PHASE3_COLLECTIONS,
  StoreDocument,
} from "@/database/phase3Collections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, handleCorsPreflight } from "@/middleware/cors";
import { enforceRateLimit } from "@/middleware/rateLimit";
import { isCustomerLocationRevealed } from "@/modules/delivery/partnerMetrics";
import { requireAuthenticatedPartner } from "@/modules/delivery/partnerService";
import { getRoadRouteEstimate } from "@/modules/delivery/routingService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

/**
 * Returns server-authoritative road route polyline, remaining distance, and ETA
 * for either:
 * - An active assignment leg ("STORE" before pickup, "CUSTOMER" only after PICKED_UP), OR
 * - A store leg for a currently pending delivery offer (never exposes customer coordinates).
 */
export async function GET(request: Request) {
  try {
    const { partner } = await requireAuthenticatedPartner(request, { requireApproved: true });
    await enforceRateLimit("partner_route", partner._id!.toHexString(), 60, 60);

    const url = new URL(request.url);
    const assignmentId = url.searchParams.get("assignmentId");
    const storeIdParam = url.searchParams.get("storeId");
    const target = url.searchParams.get("target") === "CUSTOMER" ? "CUSTOMER" : "STORE";
    const fromLat = Number(url.searchParams.get("fromLat") ?? partner.currentLocation?.coordinates[1]);
    const fromLng = Number(url.searchParams.get("fromLng") ?? partner.currentLocation?.coordinates[0]);

    if (!Number.isFinite(fromLat) || !Number.isFinite(fromLng)) {
      throw new ApiError("BAD_REQUEST", "Valid origin GPS coordinates are required for routing.", 400);
    }

    const db = await getDatabase();
    await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);
    const storesCol = db.collection<StoreDocument>(PHASE3_COLLECTIONS.STORES);

    let destination: { lat: number; lng: number } | null = null;

    if (assignmentId) {
      if (!ObjectId.isValid(assignmentId)) {
        throw new ApiError("BAD_REQUEST", "Invalid assignment ID.", 400);
      }
      const assignCol = db.collection<DeliveryAssignmentDocument>(
        DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS
      );
      const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);

      const assignment = await assignCol.findOne({
        _id: new ObjectId(assignmentId),
        partnerId: partner._id!,
      });
      if (!assignment) {
        throw new ApiError("NOT_FOUND", "Delivery assignment not found.", 404);
      }

      if (target === "CUSTOMER") {
        if (!isCustomerLocationRevealed(assignment.status)) {
          throw new ApiError(
            "FORBIDDEN",
            "Customer location and route unlock only after store pickup verification.",
            403
          );
        }
        const order = await ordersCol.findOne({ _id: assignment.orderId, partnerId: partner._id! });
        if (!order) {
          throw new ApiError("NOT_FOUND", "Order not found.", 404);
        }
        destination = {
          lat: order.deliveryAddress.location.coordinates[1],
          lng: order.deliveryAddress.location.coordinates[0],
        };
      } else {
        const store = await storesCol.findOne({ _id: assignment.storeId });
        if (!store) throw new ApiError("NOT_FOUND", "Store not found.", 404);
        destination = {
          lat: store.location.coordinates[1],
          lng: store.location.coordinates[0],
        };
      }
    } else if (storeIdParam && ObjectId.isValid(storeIdParam)) {
      const store = await storesCol.findOne({ _id: new ObjectId(storeIdParam) });
      if (!store) throw new ApiError("NOT_FOUND", "Store not found.", 404);
      destination = {
        lat: store.location.coordinates[1],
        lng: store.location.coordinates[0],
      };
    } else {
      throw new ApiError("BAD_REQUEST", "assignmentId or storeId is required.", 400);
    }

    const route = await getRoadRouteEstimate({ lat: fromLat, lng: fromLng }, destination);
    return applyCorsHeaders(request, apiSuccess({ route }));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
