import { ObjectId } from "mongodb";
import { rejectDeliveryOfferSchema } from "@x-chicken/shared";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { enforceRateLimit, getClientIp } from "@/middleware/rateLimit";
import { rejectDeliveryOffer } from "@/modules/delivery/dispatchService";
import { requireAuthenticatedPartner } from "@/modules/delivery/partnerService";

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
    const { partner } = await requireAuthenticatedPartner(request, { requireApproved: true });
    const ip = getClientIp(request);
    await enforceRateLimit("partner_offer_reject", partner._id!.toHexString(), 30, 60);

    const { id } = await context.params;
    if (!ObjectId.isValid(id)) {
      throw new ApiError("BAD_REQUEST", "Invalid offer ID.", 400);
    }

    const rawBody = await request.json().catch(() => ({}));
    const parsed = rejectDeliveryOfferSchema.safeParse(rawBody);
    const reason = parsed.success ? parsed.data.reason : "Unable to take delivery";

    await rejectDeliveryOffer({
      offerId: new ObjectId(id),
      partner,
      reason,
      meta: {
        ip,
        userAgent: request.headers.get("user-agent") ?? undefined,
      },
    });

    return applyCorsHeaders(request, apiSuccess({ rejected: true }));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
