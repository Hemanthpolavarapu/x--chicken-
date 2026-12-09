import { partnerAvailabilitySchema } from "@x-chicken/shared";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { enforceRateLimit, getClientIp } from "@/middleware/rateLimit";
import {
  computeTodayOnlineMinutes,
  requireAuthenticatedPartner,
  toDeliveryPartnerDTO,
  togglePartnerAvailability,
} from "@/modules/delivery/partnerService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function PATCH(request: Request) {
  try {
    assertTrustedOrigin(request);
    const { partner } = await requireAuthenticatedPartner(request);
    const ip = getClientIp(request);
    await enforceRateLimit("partner_availability", partner._id!.toHexString(), 30, 60);

    const body = await request.json().catch(() => null);
    const parsed = partnerAvailabilitySchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid availability payload",
        400,
        parsed.error.flatten()
      );
    }

    const updated = await togglePartnerAvailability(partner, parsed.data, {
      ip,
      userAgent: request.headers.get("user-agent") ?? undefined,
    });

    return applyCorsHeaders(
      request,
      apiSuccess({
        partner: toDeliveryPartnerDTO(updated),
        isOnline: updated.isOnline,
        onlineDurationMinutesToday: computeTodayOnlineMinutes(updated),
      })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
