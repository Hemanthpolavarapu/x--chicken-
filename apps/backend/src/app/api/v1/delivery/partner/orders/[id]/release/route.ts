import { ObjectId } from "mongodb";
import { partnerReleaseOrderSchema } from "@x-chicken/shared";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { getClientIp } from "@/middleware/rateLimit";
import { releasePartnerAssignmentBeforePickup } from "@/modules/delivery/orderLifecycleService";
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
    const { id } = await context.params;
    if (!ObjectId.isValid(id)) {
      throw new ApiError("BAD_REQUEST", "Invalid assignment ID.", 400);
    }

    const body = await request.json().catch(() => null);
    const parsed = partnerReleaseOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid release reason",
        400,
        parsed.error.flatten()
      );
    }

    const result = await releasePartnerAssignmentBeforePickup({
      partner,
      assignmentId: new ObjectId(id),
      reason: parsed.data.reason,
      meta: {
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent") ?? undefined,
      },
    });

    return applyCorsHeaders(request, apiSuccess(result));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
