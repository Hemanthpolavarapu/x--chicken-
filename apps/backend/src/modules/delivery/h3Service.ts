import {
  cellToBoundary,
  cellToLatLng,
  cellToParent,
  getHexagonAreaAvg,
  getHexagonEdgeLengthAvg,
  gridDisk,
  gridDistance,
  isValidCell,
  latLngToCell,
  UNITS,
} from "h3-js";
import type { Db } from "mongodb";
import { DELIVERY_COLLECTIONS, type H3CellDocument } from "@/database/deliveryCollections";

/**
 * Dual-resolution H3 spatial model:
 * - Resolution 8 (~0.53 km avg edge, ~0.737 km²): fine-grained dispatch & rider/store indexing.
 *   Ring 0 = 1 cell, Ring 1 = +6 cells (~1.5 km span), Ring 2 = +12 cells, Ring 3..5 covers ~5 km without
 *   querying hundreds of near-empty micro-cells.
 * - Resolution 7 (~1.40 km avg edge, ~5.16 km²): coarser neighbourhood analytics/demand grouping
 *   matching urban clusters like Madhapur, Kukatpally, Miyapur, Gachibowli.
 */
export const DEFAULT_DISPATCH_H3_RESOLUTION = 8;
export const DEFAULT_ANALYTICS_H3_RESOLUTION = 7;

export function normalizeH3Resolution(res?: number, fallback = DEFAULT_DISPATCH_H3_RESOLUTION): number {
  if (typeof res === "number" && Number.isInteger(res) && res >= 6 && res <= 10) {
    return res;
  }
  return fallback;
}

export function coordsToH3Index(
  lat: number,
  lng: number,
  resolution = DEFAULT_DISPATCH_H3_RESOLUTION
): string {
  const safeRes = normalizeH3Resolution(resolution);
  return latLngToCell(lat, lng, safeRes);
}

export function getAnalyticsParentCell(
  cellId: string,
  analyticsResolution = DEFAULT_ANALYTICS_H3_RESOLUTION
): string {
  if (!isValidCell(cellId)) return cellId;
  try {
    return cellToParent(cellId, normalizeH3Resolution(analyticsResolution, DEFAULT_ANALYTICS_H3_RESOLUTION));
  } catch {
    return cellId;
  }
}

export function getH3RingShells(originCell: string, maxRings: number): Array<{ ring: number; cells: string[] }> {
  if (!isValidCell(originCell)) return [];
  const safeMaxRings = Math.max(0, Math.min(10, Math.floor(maxRings)));
  const seen = new Set<string>();
  const shells: Array<{ ring: number; cells: string[] }> = [];

  for (let ring = 0; ring <= safeMaxRings; ring += 1) {
    const disk = gridDisk(originCell, ring);
    const shellCells = disk.filter((cell) => {
      if (seen.has(cell)) return false;
      seen.add(cell);
      return true;
    });
    if (shellCells.length > 0) {
      shells.push({ ring, cells: shellCells });
    }
  }
  return shells;
}

export function computeH3GridDistance(cellA?: string | null, cellB?: string | null): number | undefined {
  if (!cellA || !cellB || !isValidCell(cellA) || !isValidCell(cellB)) {
    return undefined;
  }
  try {
    return gridDistance(cellA, cellB);
  } catch {
    return undefined;
  }
}

export function getH3CellGeometry(cellId: string): {
  center: { lat: number; lng: number };
  boundary: Array<[number, number]>;
} {
  const [lat, lng] = cellToLatLng(cellId);
  const boundary = cellToBoundary(cellId).map(([bLat, bLng]) => [bLat, bLng] as [number, number]);
  return {
    center: { lat, lng },
    boundary,
  };
}

export function getH3ResolutionMetrics(resolution: number): {
  resolution: number;
  avgEdgeLengthKm: number;
  avgAreaKm2: number;
} {
  const safeRes = normalizeH3Resolution(resolution);
  return {
    resolution: safeRes,
    avgEdgeLengthKm: Number(getHexagonEdgeLengthAvg(safeRes, UNITS.km).toFixed(3)),
    avgAreaKm2: Number(getHexagonAreaAvg(safeRes, UNITS.km2).toFixed(3)),
  };
}

export async function upsertH3CellMetadata(
  db: Db,
  h3CellId: string,
  resolution: number,
  options: { isServiceableDefault?: boolean; areaLabel?: string } = {}
): Promise<H3CellDocument> {
  const col = db.collection<H3CellDocument>(DELIVERY_COLLECTIONS.H3_CELLS);
  const now = new Date();
  const [lat, lng] = cellToLatLng(h3CellId);
  const analyticsParentCellId = getAnalyticsParentCell(h3CellId, DEFAULT_ANALYTICS_H3_RESOLUTION);

  const doc = await col.findOneAndUpdate(
    { h3CellId },
    {
      $set: {
        lastActivityAt: now,
        updatedAt: now,
        ...(options.areaLabel ? { areaLabel: options.areaLabel } : {}),
      },
      $setOnInsert: {
        h3CellId,
        resolution,
        analyticsParentCellId,
        center: { type: "Point", coordinates: [lng, lat] },
        isServiceable: options.isServiceableDefault ?? true,
        activePartnerCount: 0,
        availablePartnerCount: 0,
        activeOrderCount: 0,
        pendingOrderCount: 0,
        createdAt: now,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  return doc!;
}
