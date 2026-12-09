import { apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, handleCorsPreflight } from "@/middleware/cors";
import { listActiveOffersForPartner } from "@/modules/delivery/dispatchService";
import { requireAuthenticatedPartner } from "@/modules/delivery/partnerService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    const { partner } = await requireAuthenticatedPartner(request, { requireApproved: true });
    const offers = await listActiveOffersForPartner(partner._id!);
    return applyCorsHeaders(request, apiSuccess({ offers }));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
