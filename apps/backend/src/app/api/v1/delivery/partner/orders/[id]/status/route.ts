import { ObjectId } from "mongodb";
import { partnerOrderTransitionSchema } from "@x-chicken/shared";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { enforceRateLimit, getClientIp } from "@/middleware/rateLimit";
import { transitionPartnerOrderStatus } from "@/modules/delivery/orderLifecycleService";
import { requireAuthenticatedPartner } from "@/modules/delivery/partnerService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertTrustedOrigin(request);
    const { partner } = await requireAuthenticatedPartner(request);
    const ip = getClientIp(request);
    await enforceRateLimit("partner_order_transition", partner._id!.toHexString(), 40, 60);

    const { id } = await context.params;
    if (!ObjectId.isValid(id)) {
      throw new ApiError("BAD_REQUEST", "Invalid delivery assignment ID.", 400);
    }

    const body = await request.json().catch(() => null);
    const parsed = partnerOrderTransitionSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid delivery status update",
        400,
        parsed.error.flatten()
      );
    }

    const result = await transitionPartnerOrderStatus({
      partner,
      assignmentId: new ObjectId(id),
      payload: parsed.data,
      meta: {
        ip,
        userAgent: request.headers.get("user-agent") ?? undefined,
      },
    });

    return applyCorsHeaders(request, apiSuccess(result));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
