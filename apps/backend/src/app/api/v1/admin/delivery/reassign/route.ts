import { ObjectId } from "mongodb";
import { z } from "zod";
import { USER_ROLES } from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryAssignmentDocument,
  DeliveryOfferDocument,
  DeliveryPartnerDocument,
  ensureDeliveryIndexes,
} from "@/database/deliveryCollections";
import { ensurePhase3Indexes, OrderDocument, PHASE3_COLLECTIONS } from "@/database/phase3Collections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { getClientIp } from "@/middleware/rateLimit";
import { writePartnerAuditLog } from "@/modules/audit/logger";
import { dispatchDeliveryPartnerForOrder } from "@/modules/delivery/dispatchService";
import { invalidatePartnerCache } from "@/modules/delivery/partnerService";
import { recordOrderEvent } from "@/modules/notifications/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reassignSchema = z.object({
  orderId: z.string().trim().min(1),
  reason: z.string().trim().min(3).max(200).default("Manual admin reassignment"),
});

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const auth = await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const body = await request.json().catch(() => null);
    const parsed = reassignSchema.safeParse(body);
    if (!parsed.success || !ObjectId.isValid(parsed.data.orderId)) {
      throw new ApiError("BAD_REQUEST", "Valid orderId and reason are required.", 400);
    }

    const db = await getDatabase();
    await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);
    const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
    const assignmentsCol = db.collection<DeliveryAssignmentDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS
    );
    const offersCol = db.collection<DeliveryOfferDocument>(DELIVERY_COLLECTIONS.DELIVERY_OFFERS);
    const partnersCol = db.collection<DeliveryPartnerDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
    );

    const oid = new ObjectId(parsed.data.orderId);
    const order = await ordersCol.findOne({ _id: oid });
    if (!order) {
      throw new ApiError("NOT_FOUND", "Order not found.", 404);
    }
    if (order.status === "DELIVERED" || order.status === "CANCELLED" || order.status === "RETURNED") {
      throw new ApiError("CONFLICT", `Cannot reassign order in ${order.status} status.`, 409);
    }

    const now = new Date();
    if (order.partnerId) {
      const prevPartner = await partnersCol.findOneAndUpdate(
        { _id: order.partnerId, activeDeliveryCount: { $gt: 0 } },
        { $inc: { activeDeliveryCount: -1 }, $set: { updatedAt: now } },
        { returnDocument: "after" }
      );
      if (prevPartner) {
        invalidatePartnerCache(prevPartner.userId.toHexString());
      }
      await assignmentsCol.updateOne(
        { orderId: oid },
        { $set: { status: "CANCELLED", cancelledAt: now, updatedAt: now } }
      );
    }

    await Promise.all([
      offersCol.updateMany(
        { orderId: oid, status: "OFFERED" },
        { $set: { status: "SUPERSEDED", respondedAt: now } }
      ),
      ordersCol.updateOne(
        { _id: oid },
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
          },
        }
      ),
      recordOrderEvent({
        orderId: oid,
        actorId: auth.user._id!,
        actorRole: USER_ROLES.ADMIN,
        eventType: "ADMIN_DELIVERY_REASSIGNED",
        message: `Admin triggered delivery reassignment: ${parsed.data.reason}`,
      }),
      writePartnerAuditLog({
        actorId: auth.user._id!,
        actorRole: USER_ROLES.ADMIN,
        action: "ADMIN_ORDER_REASSIGNED",
        entityType: "order",
        entityId: oid.toHexString(),
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent") ?? undefined,
        metadata: {
          orderNumber: order.orderNumber,
          previousPartnerId: order.partnerId?.toHexString(),
          reason: parsed.data.reason,
        },
      }),
    ]);

    const dispatchResult = await dispatchDeliveryPartnerForOrder(oid);
    return applyCorsHeaders(request, apiSuccess({ reassigned: true, dispatchResult }));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
