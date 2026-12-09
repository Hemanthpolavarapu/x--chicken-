import crypto from "node:crypto";
import { payoutRequestSchema } from "@x-chicken/shared";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { enforceRateLimit, getClientIp } from "@/middleware/rateLimit";
import { requireAuthenticatedPartner } from "@/modules/delivery/partnerService";
import { requestPartnerPayout } from "@/modules/delivery/walletService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const { partner } = await requireAuthenticatedPartner(request, { requireApproved: true });
    const ip = getClientIp(request);
    await enforceRateLimit("partner_payout_request", partner._id!.toHexString(), 10, 15 * 60);

    const body = await request.json().catch(() => null);
    const parsed = payoutRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid payout request",
        400,
        parsed.error.flatten()
      );
    }

    const rawIdempotencyKey =
      request.headers.get("idempotency-key")?.trim() ||
      request.headers.get("x-idempotency-key")?.trim() ||
      parsed.data.idempotencyKey ||
      crypto.randomUUID();

    const result = await requestPartnerPayout({
      partner,
      amount: parsed.data.amount,
      rawIdempotencyKey,
      meta: {
        ip,
        userAgent: request.headers.get("user-agent") ?? undefined,
      },
    });

    return applyCorsHeaders(
      request,
      apiSuccess(result, result.deduplicated ? 200 : 201)
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
