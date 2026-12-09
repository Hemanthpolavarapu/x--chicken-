import { ObjectId } from "mongodb";
import { getCollection } from "@/database/client";
import { DELIVERY_COLLECTIONS, PartnerAuditLogDocument } from "@/database/deliveryCollections";
import { redactSensitiveData } from "./redact";

export { redactSensitiveData };

export async function writePartnerAuditLog(input: {
  actorId?: ObjectId;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const col = await getCollection<PartnerAuditLogDocument>(
      DELIVERY_COLLECTIONS.PARTNER_AUDIT_LOGS
    );
    await col.insertOne({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      ip: input.ip,
      userAgent: input.userAgent?.slice(0, 200),
      metadata: input.metadata
        ? (redactSensitiveData(input.metadata) as Record<string, unknown>)
        : undefined,
      createdAt: new Date(),
    });
  } catch (err) {
    // Audit logging should never crash primary business flow, but failures are logged safely
    console.error("[Audit] Failed to write partner audit log:", {
      action: input.action,
      entityType: input.entityType,
      error: err instanceof Error ? err.message : "unknown",
    });
  }
}
