import { apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, handleCorsPreflight } from "@/middleware/cors";
import {
  getPartnerDashboardSummary,
  requireAuthenticatedPartner,
} from "@/modules/delivery/partnerService";
import { getPartnerIncentivesList } from "@/modules/delivery/walletService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    const { partner } = await requireAuthenticatedPartner(request);
    const [incentives, dashboard] = await Promise.all([
      getPartnerIncentivesList(partner),
      getPartnerDashboardSummary(partner),
    ]);
    return applyCorsHeaders(
      request,
      apiSuccess({
        incentives,
        performance: dashboard.performance,
      })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
