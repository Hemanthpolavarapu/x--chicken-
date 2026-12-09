import { ObjectId } from "mongodb";
import { USER_ROLES } from "@x-chicken/shared";
import { getCollection } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryPartnerDocument,
} from "@/database/deliveryCollections";
import {
  NotificationDocument,
  OrderDocument,
  OrderEventDocument,
  PHASE3_COLLECTIONS,
} from "@/database/phase3Collections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, handleCorsPreflight } from "@/middleware/cors";
import { expireStaleOffers } from "@/modules/dispatch/engine";
import { toOrderDTO } from "@/modules/orders/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(request, "CUSTOMER", [USER_ROLES.CUSTOMER]);
    const { id } = await context.params;
    if (!ObjectId.isValid(id)) {
      throw new ApiError("BAD_REQUEST", "Invalid order ID.", 400);
    }

    await expireStaleOffers();

    const ordersCol = await getCollection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
    const eventsCol = await getCollection<OrderEventDocument>(PHASE3_COLLECTIONS.ORDER_EVENTS);

    const order = await ordersCol.findOne({
      _id: new ObjectId(id),
      customerId: auth.user._id!,
    });

    if (!order) {
      throw new ApiError("NOT_FOUND", "Order not found.", 404);
    }

    const events = await eventsCol
      .find({ orderId: order._id! })
      .sort({ createdAt: 1 })
      .toArray();

    let partnerLiveLocation: { lat: number; lng: number; recordedAt: string } | null = null;
    const activePartnerStatuses = new Set([
      "ASSIGNED_TO_PARTNER",
      "PARTNER_ACCEPTED",
      "ARRIVED_AT_STORE",
      "PICKED_UP",
      "OUT_FOR_DELIVERY",
      "ARRIVED_AT_CUSTOMER",
    ]);
    if (order.partnerId && activePartnerStatuses.has(order.status)) {
      const partnersCol = await getCollection<DeliveryPartnerDocument>(
        DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
      );
      const partnerDoc = await partnersCol.findOne(
        { _id: order.partnerId },
        { projection: { currentLocation: 1, lastLocationAt: 1 } }
      );
      if (partnerDoc?.currentLocation && partnerDoc.lastLocationAt) {
        partnerLiveLocation = {
          lat: partnerDoc.currentLocation.coordinates[1],
          lng: partnerDoc.currentLocation.coordinates[0],
          recordedAt: partnerDoc.lastLocationAt.toISOString(),
        };
      }
    }

    let deliveryOtp: string | null = null;
    if (["PICKED_UP", "OUT_FOR_DELIVERY", "ARRIVED_AT_CUSTOMER"].includes(order.status)) {
      const notifCol = await getCollection<NotificationDocument>(PHASE3_COLLECTIONS.NOTIFICATIONS);
      const otpNotif = await notifCol.findOne(
        {
          orderId: order._id!,
          recipientId: auth.user._id!,
          recipientRole: USER_ROLES.CUSTOMER,
          message: /delivery OTP is \d{4}/,
        },
        { sort: { createdAt: -1 } }
      );
      const match = otpNotif?.message.match(/delivery OTP is (\d{4})/);
      if (match) deliveryOtp = match[1];
    }

    return applyCorsHeaders(
      request,
      apiSuccess({
        order: toOrderDTO(order),
        partnerLiveLocation,
        deliveryOtp,
        events: events.map((e) => ({
          id: e._id!.toHexString(),
          eventType: e.eventType,
          message: e.message,
          actorRole: e.actorRole,
          createdAt: e.createdAt.toISOString(),
        })),
      })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
