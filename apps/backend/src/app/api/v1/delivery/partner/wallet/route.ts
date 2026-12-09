import { apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, handleCorsPreflight } from "@/middleware/cors";
import { requireAuthenticatedPartner } from "@/modules/delivery/partnerService";
import { getPartnerWalletAndLedger } from "@/modules/delivery/walletService";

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

    const data = await getPartnerWalletAndLedger(partner._id!, page, limit);
    return applyCorsHeaders(request, apiSuccess(data));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
