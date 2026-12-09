import { ObjectId } from "mongodb";
import { deliveryRatingCreateSchema, USER_ROLES } from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryPartnerDocument,
  DeliveryRatingDocument,
  ensureDeliveryIndexes,
} from "@/database/deliveryCollections";
import { ensurePhase3Indexes, OrderDocument, PHASE3_COLLECTIONS } from "@/database/phase3Collections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { invalidatePartnerCache } from "@/modules/delivery/partnerService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertTrustedOrigin(request);
    const auth = await requireRole(request, "CUSTOMER", [USER_ROLES.CUSTOMER]);
    const { id } = await context.params;
    if (!ObjectId.isValid(id)) {
      throw new ApiError("BAD_REQUEST", "Invalid order ID.", 400);
    }

    const body = await request.json().catch(() => null);
    const parsed = deliveryRatingCreateSchema.safeParse({
      ...(typeof body === "object" && body !== null ? body : {}),
      orderId: id,
    });
    if (!parsed.success) {
      throw new ApiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid delivery rating",
        400,
        parsed.error.flatten()
      );
    }

    const db = await getDatabase();
    await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);
    const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
    const ratingsCol = db.collection<DeliveryRatingDocument>(DELIVERY_COLLECTIONS.DELIVERY_RATINGS);
    const partnersCol = db.collection<DeliveryPartnerDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
    );

    const order = await ordersCol.findOne({
      _id: new ObjectId(id),
      customerId: auth.user._id!,
    });
    if (!order) {
      throw new ApiError("NOT_FOUND", "Order not found.", 404);
    }
    if (order.status !== "DELIVERED" || !order.partnerId) {
      throw new ApiError(
        "CONFLICT",
        "Delivery rating can only be submitted after delivery is completed by a partner.",
        409
      );
    }

    const existing = await ratingsCol.findOne({ orderId: order._id! });
    if (existing) {
      throw new ApiError("CONFLICT", "You have already rated this delivery.", 409);
    }

    const now = new Date();
    const ratingDoc: DeliveryRatingDocument = {
      _id: new ObjectId(),
      orderId: order._id!,
      orderNumber: order.orderNumber,
      partnerId: order.partnerId,
      customerId: auth.user._id!,
      rating: parsed.data.rating,
      comment: parsed.data.comment?.trim() || undefined,
      createdAt: now,
    };
    await ratingsCol.insertOne(ratingDoc);

    const agg = await ratingsCol
      .aggregate<{ _id: null; avg: number; count: number }>([
        { $match: { partnerId: order.partnerId } },
        { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } },
      ])
      .toArray();
    const stats = agg[0];
    if (stats) {
      const updatedPartner = await partnersCol.findOneAndUpdate(
        { _id: order.partnerId },
        {
          $set: {
            ratingAverage: Number(stats.avg.toFixed(2)),
            ratingCount: stats.count,
            updatedAt: now,
          },
        },
        { returnDocument: "after" }
      );
      if (updatedPartner) {
        invalidatePartnerCache(updatedPartner.userId.toHexString());
      }
    }

    return applyCorsHeaders(
      request,
      apiSuccess(
        {
          rating: {
            id: ratingDoc._id!.toHexString(),
            orderId: ratingDoc.orderId.toHexString(),
            rating: ratingDoc.rating,
            comment: ratingDoc.comment,
            createdAt: ratingDoc.createdAt.toISOString(),
          },
        },
        201
      )
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
