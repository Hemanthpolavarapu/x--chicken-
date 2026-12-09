import { apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, handleCorsPreflight } from "@/middleware/cors";
import { listPartnerOrdersAndHistory } from "@/modules/delivery/orderLifecycleService";
import { requireAuthenticatedPartner } from "@/modules/delivery/partnerService";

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
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") || "15") || 15));
    const statusFilter = url.searchParams.get("status")?.trim() || undefined;

    const result = await listPartnerOrdersAndHistory({
      partnerId: partner._id!,
      page,
      limit,
      statusFilter,
    });

    return applyCorsHeaders(request, apiSuccess(result));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
