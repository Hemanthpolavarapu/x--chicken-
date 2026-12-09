import { ObjectId } from "mongodb";
import { z } from "zod";
import { USER_ROLES } from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryPartnerDocument,
  ensureDeliveryIndexes,
  SupportTicketDocument,
} from "@/database/deliveryCollections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { getClientIp } from "@/middleware/rateLimit";
import { writePartnerAuditLog } from "@/modules/audit/logger";
import { toSupportTicketDTO } from "@/modules/delivery/supportService";
import { createNotification } from "@/modules/notifications/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateTicketSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "ESCALATED", "RESOLVED", "CLOSED"]),
  adminResponse: z.string().trim().min(2).max(1000).optional(),
});

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertTrustedOrigin(request);
    const auth = await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const { id } = await context.params;
    if (!ObjectId.isValid(id)) {
      throw new ApiError("BAD_REQUEST", "Invalid ticket ID.", 400);
    }

    const body = await request.json().catch(() => null);
    const parsed = updateTicketSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid ticket update payload", 400);
    }

    const db = await getDatabase();
    await ensureDeliveryIndexes(db);
    const ticketsCol = db.collection<SupportTicketDocument>(DELIVERY_COLLECTIONS.SUPPORT_TICKETS);
    const partnersCol = db.collection<DeliveryPartnerDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
    );

    const now = new Date();
    const updated = await ticketsCol.findOneAndUpdate(
      { _id: new ObjectId(id) },
      {
        $set: {
          status: parsed.data.status,
          ...(parsed.data.adminResponse ? { adminResponse: parsed.data.adminResponse } : {}),
          ...(parsed.data.status === "RESOLVED" || parsed.data.status === "CLOSED"
            ? { resolvedBy: auth.user._id!, resolvedAt: now }
            : {}),
          updatedAt: now,
        },
      },
      { returnDocument: "after" }
    );
    if (!updated) {
      throw new ApiError("NOT_FOUND", "Support ticket not found.", 404);
    }

    const partner = await partnersCol.findOne({ _id: updated.partnerId });
    if (partner) {
      await createNotification({
        recipientId: partner.userId,
        recipientRole: USER_ROLES.DELIVERY_PARTNER,
        type: "SUPPORT_TICKET_UPDATED",
        title: `Support Update: ${updated.subject}`,
        message:
          parsed.data.adminResponse ||
          `Ticket status changed to ${parsed.data.status}.`,
        orderId: updated.orderId,
      });
    }

    await writePartnerAuditLog({
      actorId: auth.user._id!,
      actorRole: USER_ROLES.ADMIN,
      action: "ADMIN_SUPPORT_TICKET_UPDATED",
      entityType: "support_ticket",
      entityId: updated._id!.toHexString(),
      ip: getClientIp(request),
      metadata: { status: updated.status },
    });

    return applyCorsHeaders(request, apiSuccess({ ticket: toSupportTicketDTO(updated) }));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
