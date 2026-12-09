import { adminDispatchConfigSchema, USER_ROLES } from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DispatchSettingsDocument,
  ensureDeliveryIndexes,
} from "@/database/deliveryCollections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { getClientIp } from "@/middleware/rateLimit";
import { writePartnerAuditLog } from "@/modules/audit/logger";
import { toDispatchSettingsDTO } from "@/modules/delivery/partnerService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function PATCH(request: Request) {
  try {
    assertTrustedOrigin(request);
    const auth = await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const body = await request.json().catch(() => null);
    const parsed = adminDispatchConfigSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid dispatch settings payload",
        400,
        parsed.error.flatten()
      );
    }

    const db = await getDatabase();
    await ensureDeliveryIndexes(db);
    const col = db.collection<DispatchSettingsDocument>(DELIVERY_COLLECTIONS.DISPATCH_SETTINGS);
    const now = new Date();

    const updated = await col.findOneAndUpdate(
      { key: "GLOBAL" },
      {
        $set: {
          ...parsed.data,
          updatedBy: auth.user._id!,
          updatedAt: now,
        },
        $setOnInsert: { key: "GLOBAL" },
      },
      { upsert: true, returnDocument: "after" }
    );

    await writePartnerAuditLog({
      actorId: auth.user._id!,
      actorRole: USER_ROLES.ADMIN,
      action: "ADMIN_DISPATCH_CONFIG_UPDATED",
      entityType: "dispatch_settings",
      entityId: "GLOBAL",
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? undefined,
      metadata: parsed.data,
    });

    return applyCorsHeaders(
      request,
      apiSuccess({ dispatchSettings: toDispatchSettingsDTO(updated) })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
