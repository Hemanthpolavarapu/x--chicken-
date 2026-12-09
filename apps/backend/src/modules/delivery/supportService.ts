import { ObjectId } from "mongodb";
import {
  USER_ROLES,
  type SupportTicketCreateInput,
  type SupportTicketDTO,
} from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryPartnerDocument,
  ensureDeliveryIndexes,
  SupportTicketDocument,
} from "@/database/deliveryCollections";
import { OrderDocument, PHASE3_COLLECTIONS } from "@/database/phase3Collections";
import { ApiError } from "@/lib/apiResponse";
import { writePartnerAuditLog } from "@/modules/audit/logger";

export function toSupportTicketDTO(doc: SupportTicketDocument): SupportTicketDTO {
  return {
    id: doc._id!.toHexString(),
    partnerId: doc.partnerId.toHexString(),
    orderId: doc.orderId?.toHexString(),
    orderNumber: doc.orderNumber,
    category: doc.category,
    priority: doc.priority,
    subject: doc.subject,
    description: doc.description,
    status: doc.status,
    adminResponse: doc.adminResponse,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function createPartnerSupportTicket(input: {
  partner: DeliveryPartnerDocument;
  payload: SupportTicketCreateInput;
  meta: { ip?: string; userAgent?: string };
}): Promise<SupportTicketDTO> {
  const db = await getDatabase();
  await ensureDeliveryIndexes(db);

  const ticketsCol = db.collection<SupportTicketDocument>(DELIVERY_COLLECTIONS.SUPPORT_TICKETS);
  const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);

  let orderId: ObjectId | undefined;
  let orderNumber: string | undefined;

  if (input.payload.orderId) {
    if (!ObjectId.isValid(input.payload.orderId)) {
      throw new ApiError("BAD_REQUEST", "Invalid order ID.", 400);
    }
    const order = await ordersCol.findOne({
      _id: new ObjectId(input.payload.orderId),
      partnerId: input.partner._id!,
    });
    if (!order) {
      throw new ApiError("NOT_FOUND", "Order not found for your account.", 404);
    }
    orderId = order._id!;
    orderNumber = order.orderNumber;
  }

  const isSos = input.payload.category === "SAFETY_SOS" || input.payload.priority === "SOS";
  const now = new Date();
  const doc: SupportTicketDocument = {
    _id: new ObjectId(),
    partnerId: input.partner._id!,
    orderId,
    orderNumber,
    category: input.payload.category,
    priority: isSos ? "SOS" : input.payload.priority,
    subject: input.payload.subject,
    description: input.payload.description,
    status: isSos ? "ESCALATED" : "OPEN",
    createdAt: now,
    updatedAt: now,
  };

  await ticketsCol.insertOne(doc);

  await writePartnerAuditLog({
    actorId: input.partner.userId,
    actorRole: USER_ROLES.DELIVERY_PARTNER,
    action: isSos ? "PARTNER_SOS_TRIGGERED" : "SUPPORT_TICKET_CREATED",
    entityType: "support_ticket",
    entityId: doc._id!.toHexString(),
    ip: input.meta.ip,
    userAgent: input.meta.userAgent,
    metadata: {
      category: doc.category,
      priority: doc.priority,
      orderNumber: doc.orderNumber,
    },
  });

  return toSupportTicketDTO(doc);
}

export async function listPartnerSupportTickets(
  partnerId: ObjectId,
  page = 1,
  limit = 20
): Promise<{
  tickets: SupportTicketDTO[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const db = await getDatabase();
  await ensureDeliveryIndexes(db);
  const ticketsCol = db.collection<SupportTicketDocument>(DELIVERY_COLLECTIONS.SUPPORT_TICKETS);

  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    ticketsCol.find({ partnerId }).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    ticketsCol.countDocuments({ partnerId }),
  ]);

  return {
    tickets: docs.map(toSupportTicketDTO),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
