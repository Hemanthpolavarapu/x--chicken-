import { ObjectId } from "mongodb";
import { loginSchema } from "@x-chicken/shared";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { enforceRateLimit, getClientIp } from "@/middleware/rateLimit";
import { authenticateUser } from "@/modules/auth/service";
import { setSessionCookie } from "@/modules/auth/session";
import { getPartnerByUserId } from "@/modules/delivery/partnerService";
import { parseRequestBody } from "@/validators/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const ip = getClientIp(request);
    await enforceRateLimit("partner_login", ip, 15, 15 * 60);

    const input = await parseRequestBody(request, loginSchema);
    const { user, sessionToken } = await authenticateUser(input, "PARTNER", {
      ip,
      userAgent: request.headers.get("user-agent") || undefined,
    });

    const partner = await getPartnerByUserId(new ObjectId(user.id));
    if (!partner) {
      throw new ApiError("NOT_FOUND", "Delivery partner profile not found.", 404);
    }
    if (partner.approvalStatus === "SUSPENDED") {
      throw new ApiError("FORBIDDEN", "Your delivery partner account is suspended.", 403);
    }

    const response = apiSuccess({ user }, 200, request);
    setSessionCookie(response, "PARTNER", sessionToken);
    return response;
  } catch (error) {
    return handleApiError(error, request);
  }
}
