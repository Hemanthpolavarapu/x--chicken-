import { apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, handleCorsPreflight } from "@/middleware/cors";
import { expireStaleDeliveryOffers } from "@/modules/delivery/dispatchService";
import {
  getPartnerDashboardSummary,
  requireAuthenticatedPartner,
} from "@/modules/delivery/partnerService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    const { partner } = await requireAuthenticatedPartner(request);
    await expireStaleDeliveryOffers();
    const dashboard = await getPartnerDashboardSummary(partner);
    return applyCorsHeaders(request, apiSuccess(dashboard));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
