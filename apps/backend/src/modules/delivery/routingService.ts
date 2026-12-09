import type { RoadRouteDTO } from "@x-chicken/shared";
import { LRUCache } from "@/lib/cache";
import { calculateHaversineKm } from "./pricing";

const routeCache = new LRUCache<string, RoadRouteDTO>(500, 60_000);

function cacheKey(from: { lat: number; lng: number }, to: { lat: number; lng: number }): string {
  return `${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
}

/**
 * Fallback urban road route estimate when an external OSRM routing endpoint is unreachable
 * or rate-limited. Applies an urban road detour factor (1.35x) and ~22 km/h urban speed
 * rather than treating straight-line distance as direct travel time.
 */
export function buildEstimatedRoadFallback(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): RoadRouteDTO {
  const straightKm = calculateHaversineKm(from.lat, from.lng, to.lat, to.lng);
  const roadKm = Math.max(0.1, Number((straightKm * 1.35).toFixed(2)));
  const avgUrbanSpeedKmph = 22;
  const durationMins = Math.max(2, Math.round((roadKm / avgUrbanSpeedKmph) * 60 + 1));

  // Add a midpoint inflection so UI renders an articulated urban leg even in fallback mode
  const midLat = Number(((from.lat + to.lat) / 2).toFixed(6));
  const midLng = Number(((from.lng + to.lng) / 2).toFixed(6));
  const polyline: Array<[number, number]> =
    straightKm < 0.05
      ? [
          [from.lat, from.lng],
          [to.lat, to.lng],
        ]
      : [
          [from.lat, from.lng],
          [midLat, from.lng],
          [midLat, midLng],
          [to.lat, to.lng],
        ];

  return {
    distanceKm: roadKm,
    durationMins,
    polyline,
    source: "ESTIMATED_ROAD",
  };
}

/**
 * Computes road distance, travel duration, and polyline via OSRM Driving API,
 * falling back cleanly if the routing provider times out or rejects.
 */
export async function getRoadRouteEstimate(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): Promise<RoadRouteDTO> {
  const key = cacheKey(from, to);
  const cached = routeCache.get(key);
  if (cached) return cached;

  const baseUrl = (process.env.OSRM_BASE_URL || "https://router.project-osrm.org").replace(/\/$/, "");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2200);

  try {
    const url = `${baseUrl}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      const json = (await res.json()) as {
        code?: string;
        routes?: Array<{
          distance: number;
          duration: number;
          geometry?: { coordinates?: Array<[number, number]> };
        }>;
      };
      const best = json.routes?.[0];
      if (json.code === "Ok" && best && typeof best.distance === "number" && typeof best.duration === "number") {
        const coords =
          best.geometry?.coordinates?.map(([lng, lat]) => [lat, lng] as [number, number]) ??
          [
            [from.lat, from.lng],
            [to.lat, to.lng],
          ];
        const route: RoadRouteDTO = {
          distanceKm: Math.max(0.1, Number((best.distance / 1000).toFixed(2))),
          durationMins: Math.max(1, Math.round(best.duration / 60)),
          polyline: coords,
          source: "OSRM_ROAD",
        };
        routeCache.set(key, route);
        return route;
      }
    }
  } catch {
    clearTimeout(timeout);
  }

  const fallback = buildEstimatedRoadFallback(from, to);
  routeCache.set(key, fallback);
  return fallback;
}
