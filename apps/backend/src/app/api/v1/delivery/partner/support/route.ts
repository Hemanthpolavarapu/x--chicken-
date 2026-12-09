import { supportTicketCreateSchema } from "@x-chicken/shared";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { enforceRateLimit, getClientIp } from "@/middleware/rateLimit";
import { requireAuthenticatedPartner } from "@/modules/delivery/partnerService";
import {
  createPartnerSupportTicket,
  listPartnerSupportTickets,
} from "@/modules/delivery/supportService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    const { partner } = await requireAuthenticatedPartner(request);
    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get("page") || "1") || 1);
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") || "20") || 20));
    const result = await listPartnerSupportTickets(partner._id!, page, limit);
    return applyCorsHeaders(request, apiSuccess(result));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const { partner } = await requireAuthenticatedPartner(request);
    const ip = getClientIp(request);
    await enforceRateLimit("partner_support_create", partner._id!.toHexString(), 20, 15 * 60);

    const body = await request.json().catch(() => null);
    const parsed = supportTicketCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid support ticket payload",
        400,
        parsed.error.flatten()
      );
    }

    const ticket = await createPartnerSupportTicket({
      partner,
      payload: parsed.data,
      meta: {
        ip,
        userAgent: request.headers.get("user-agent") ?? undefined,
      },
    });

    return applyCorsHeaders(request, apiSuccess({ ticket }, 201));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
