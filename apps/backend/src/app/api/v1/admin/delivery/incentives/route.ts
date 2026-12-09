import { ObjectId } from "mongodb";
import { z } from "zod";
import { USER_ROLES } from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  ensureDeliveryIndexes,
  IncentiveCampaignDocument,
} from "@/database/deliveryCollections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { getClientIp } from "@/middleware/rateLimit";
import { writePartnerAuditLog } from "@/modules/audit/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createCampaignSchema = z.object({
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().min(5).max(300),
  period: z.enum(["DAILY", "WEEKLY", "MONTHLY", "CAMPAIGN"]),
  targetDeliveries: z.number().int().min(1).max(500),
  rewardAmount: z.number().positive().max(25000),
  minAcceptanceRatePct: z.number().min(0).max(100).optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime(),
});

const toggleCampaignSchema = z.object({
  campaignId: z.string().trim().min(1),
  isActive: z.boolean(),
});

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const auth = await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const body = await request.json().catch(() => null);
    const parsed = createCampaignSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid incentive campaign",
        400,
        parsed.error.flatten()
      );
    }

    const db = await getDatabase();
    await ensureDeliveryIndexes(db);
    const col = db.collection<IncentiveCampaignDocument>(DELIVERY_COLLECTIONS.INCENTIVE_CAMPAIGNS);
    const now = new Date();
    const doc: IncentiveCampaignDocument = {
      _id: new ObjectId(),
      title: parsed.data.title,
      description: parsed.data.description,
      period: parsed.data.period,
      targetDeliveries: parsed.data.targetDeliveries,
      rewardAmount: Math.round(parsed.data.rewardAmount),
      minAcceptanceRatePct: parsed.data.minAcceptanceRatePct,
      isActive: true,
      startAt: parsed.data.startAt ? new Date(parsed.data.startAt) : now,
      endAt: new Date(parsed.data.endAt),
      createdBy: auth.user._id!,
      createdAt: now,
      updatedAt: now,
    };

    await col.insertOne(doc);
    await writePartnerAuditLog({
      actorId: auth.user._id!,
      actorRole: USER_ROLES.ADMIN,
      action: "ADMIN_INCENTIVE_CREATED",
      entityType: "incentive_campaign",
      entityId: doc._id!.toHexString(),
      ip: getClientIp(request),
      metadata: { title: doc.title, period: doc.period, rewardAmount: doc.rewardAmount },
    });

    return applyCorsHeaders(
      request,
      apiSuccess(
        {
          campaign: {
            id: doc._id!.toHexString(),
            title: doc.title,
            description: doc.description,
            period: doc.period,
            targetDeliveries: doc.targetDeliveries,
            rewardAmount: doc.rewardAmount,
            isActive: doc.isActive,
            startAt: doc.startAt.toISOString(),
            endAt: doc.endAt.toISOString(),
          },
        },
        201
      )
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}

export async function PATCH(request: Request) {
  try {
    assertTrustedOrigin(request);
    const auth = await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const body = await request.json().catch(() => null);
    const parsed = toggleCampaignSchema.safeParse(body);
    if (!parsed.success || !ObjectId.isValid(parsed.data.campaignId)) {
      throw new ApiError("BAD_REQUEST", "Valid campaignId and isActive flag are required.", 400);
    }

    const db = await getDatabase();
    await ensureDeliveryIndexes(db);
    const col = db.collection<IncentiveCampaignDocument>(DELIVERY_COLLECTIONS.INCENTIVE_CAMPAIGNS);
    const updated = await col.findOneAndUpdate(
      { _id: new ObjectId(parsed.data.campaignId) },
      { $set: { isActive: parsed.data.isActive, updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!updated) {
      throw new ApiError("NOT_FOUND", "Incentive campaign not found.", 404);
    }

    await writePartnerAuditLog({
      actorId: auth.user._id!,
      actorRole: USER_ROLES.ADMIN,
      action: "ADMIN_INCENTIVE_TOGGLED",
      entityType: "incentive_campaign",
      entityId: updated._id!.toHexString(),
      ip: getClientIp(request),
      metadata: { isActive: updated.isActive },
    });

    return applyCorsHeaders(
      request,
      apiSuccess({ id: updated._id!.toHexString(), isActive: updated.isActive })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
