import { partnerLocationUpdateSchema } from "@x-chicken/shared";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { enforceRateLimit } from "@/middleware/rateLimit";
import {
  recordPartnerLocation,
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
    return applyCorsHeaders(
      request,
      apiSuccess({
        isOnline: partner.isOnline,
        trackingEnabled: partner.isOnline || partner.activeDeliveryCount > 0,
        lastLocation:
          partner.currentLocation && partner.lastLocationAt
            ? {
                lat: partner.currentLocation.coordinates[1],
                lng: partner.currentLocation.coordinates[0],
                accuracyMeters: partner.lastLocationAccuracyMeters,
                h3CellId: partner.h3CellId,
                h3Resolution: partner.h3Resolution,
                recordedAt: partner.lastLocationAt.toISOString(),
              }
            : null,
      })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}

export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request);
    const { partner } = await requireAuthenticatedPartner(request);
    await enforceRateLimit("partner_location", partner._id!.toHexString(), 30, 60);

    const body = await request.json().catch(() => null);
    const parsed = partnerLocationUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid GPS location payload",
        400,
        parsed.error.flatten()
      );
    }

    const recorded = await recordPartnerLocation(partner, parsed.data);
    return applyCorsHeaders(request, apiSuccess({ location: recorded }));
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
