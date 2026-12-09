import { z } from "zod";
import { isValidCell } from "h3-js";
import { USER_ROLES } from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryAssignmentDocument,
  DeliveryDispatchAttemptDocument,
  DeliveryPartnerDocument,
  ensureDeliveryIndexes,
  H3CellDocument,
} from "@/database/deliveryCollections";
import {
  ensurePhase3Indexes,
  OrderDocument,
  PHASE3_COLLECTIONS,
  StoreDocument,
} from "@/database/phase3Collections";
import { ApiError, apiSuccess, handleApiError } from "@/lib/apiResponse";
import { requireRole } from "@/middleware/auth";
import { applyCorsHeaders, assertTrustedOrigin, handleCorsPreflight } from "@/middleware/cors";
import { getClientIp } from "@/middleware/rateLimit";
import { writePartnerAuditLog } from "@/modules/audit/logger";
import {
  coordsToH3Index,
  DEFAULT_ANALYTICS_H3_RESOLUTION,
  DEFAULT_DISPATCH_H3_RESOLUTION,
  getAnalyticsParentCell,
  getH3CellGeometry,
  getH3ResolutionMetrics,
  upsertH3CellMetadata,
} from "@/modules/delivery/h3Service";
import { getDispatchSettings } from "@/modules/delivery/partnerService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const toggleCellSchema = z.object({
  h3CellId: z.string().trim().min(5),
  isServiceable: z.boolean(),
});

interface CellBucket {
  h3CellId: string;
  resolution: number;
  analyticsParentCellId: string;
  areaLabel?: string;
  isServiceable: boolean;
  onlinePartnerCount: number;
  availablePartnerCount: number;
  busyPartnerCount: number;
  pendingOrderCount: number;
  activeOrderCount: number;
  storeCount: number;
  partners: Array<{
    id: string;
    name: string;
    phone: string;
    isOnline: boolean;
    activeDeliveryCount: number;
    maxConcurrentDeliveries: number;
    isBusy: boolean;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    deliveryDispatchStatus?: string;
    storeName?: string;
    totalAmount: number;
  }>;
}

function getStartOfTodayIST(): Date {
  const now = new Date();
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffsetMs);
  const istMidnight = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate(),
    0,
    0,
    0,
    0
  );
  return new Date(istMidnight - istOffsetMs);
}

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  try {
    await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const url = new URL(request.url);
    const reqRes = Number(url.searchParams.get("resolution") || DEFAULT_DISPATCH_H3_RESOLUTION);

    const db = await getDatabase();
    await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);

    const settings = await getDispatchSettings();
    const dispatchResolution = settings.h3Resolution || DEFAULT_DISPATCH_H3_RESOLUTION;
    const analyticsResolution =
      settings.analyticsH3Resolution || DEFAULT_ANALYTICS_H3_RESOLUTION;
    const activeResolution =
      reqRes === analyticsResolution ? analyticsResolution : dispatchResolution;

    const partnersCol = db.collection<DeliveryPartnerDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
    );
    const assignmentsCol = db.collection<DeliveryAssignmentDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS
    );
    const h3CellsCol = db.collection<H3CellDocument>(DELIVERY_COLLECTIONS.H3_CELLS);
    const dispatchAttemptsCol = db.collection<DeliveryDispatchAttemptDocument>(
      DELIVERY_COLLECTIONS.DELIVERY_DISPATCH_ATTEMPTS
    );
    const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
    const storesCol = db.collection<StoreDocument>(PHASE3_COLLECTIONS.STORES);

    const startOfToday = getStartOfTodayIST();

    const [
      partners,
      activeAssignments,
      completedTodayCount,
      failedDeliveriesCount,
      dispatchFailureCount,
      recentOrders,
      storedCells,
      stores,
      recentDispatchAttempts,
    ] = await Promise.all([
      partnersCol.find({}).limit(500).toArray(),
      assignmentsCol
        .find({
          status: {
            $in: [
              "ASSIGNED_TO_PARTNER",
              "PARTNER_ACCEPTED",
              "ARRIVED_AT_STORE",
              "PICKED_UP",
              "OUT_FOR_DELIVERY",
              "ARRIVED_AT_CUSTOMER",
              "RETURN_REQUIRED",
            ],
          },
        })
        .limit(500)
        .toArray(),
      assignmentsCol.countDocuments({
        status: "DELIVERED",
        deliveredAt: { $gte: startOfToday },
      }),
      ordersCol.countDocuments({
        status: { $in: ["FAILED_DELIVERY", "RETURN_REQUIRED", "RETURNED"] },
      }),
      Promise.all([
        ordersCol.countDocuments({
          $or: [
            { deliveryDispatchStatus: "FAILED" },
            { dispatchStatus: "NO_VENDOR_AVAILABLE" },
          ],
        }),
        dispatchAttemptsCol.countDocuments({
          status: { $in: ["NO_CANDIDATES", "ESCALATED"] },
        }),
      ]).then(([ordersFailed, attemptsFailed]) => Math.max(ordersFailed, attemptsFailed)),
      ordersCol
        .find({
          status: {
            $in: [
              "PENDING",
              "SEARCHING",
              "OFFERED",
              "ASSIGNED",
              "PREPARING",
              "READY_FOR_PICKUP",
              "OUT_FOR_DELIVERY",
              "FAILED_DELIVERY",
              "RETURN_REQUIRED",
            ],
          },
        })
        .sort({ updatedAt: -1 })
        .limit(300)
        .toArray(),
      h3CellsCol.find({}).limit(500).toArray(),
      storesCol.find({}).limit(200).toArray(),
      dispatchAttemptsCol.find({}).sort({ createdAt: -1 }).limit(30).toArray(),
    ]);

    const onlinePartners = partners.filter((p) => p.isOnline);
    const availablePartners = onlinePartners.filter(
      (p) =>
        p.approvalStatus === "APPROVED" &&
        p.activeDeliveryCount < Math.max(1, p.maxConcurrentDeliveries || 1)
    );
    const busyPartners = onlinePartners.filter(
      (p) => p.activeDeliveryCount > 0 || p.activeDeliveryCount >= Math.max(1, p.maxConcurrentDeliveries || 1)
    );

    const waitingForPartnerOrders = recentOrders.filter(
      (o) =>
        !o.partnerId &&
        (["PENDING", "SEARCHING", "OFFERED"].includes(o.deliveryDispatchStatus || "") ||
          o.status === "READY_FOR_PICKUP")
    );

    const awaitingPickupAssignments = activeAssignments.filter((a) =>
      ["ASSIGNED_TO_PARTNER", "PARTNER_ACCEPTED", "ARRIVED_AT_STORE"].includes(a.status)
    );
    const outForDeliveryAssignments = activeAssignments.filter((a) =>
      ["PICKED_UP", "OUT_FOR_DELIVERY", "ARRIVED_AT_CUSTOMER"].includes(a.status)
    );

    const overview = {
      totalOnlinePartners: onlinePartners.length,
      availablePartners: availablePartners.length,
      busyPartners: busyPartners.length,
      activeDeliveries: activeAssignments.length,
      ordersWaitingForPartner: waitingForPartnerOrders.length,
      ordersAwaitingPickup: awaitingPickupAssignments.length,
      ordersOutForDelivery: outForDeliveryAssignments.length,
      completedDeliveriesToday: completedTodayCount,
      failedDeliveries: failedDeliveriesCount,
      dispatchFailures: dispatchFailureCount,
    };

    // Build H3 cell buckets at the requested resolution (8 for dispatch, 7 for analytics)
    const buckets = new Map<string, CellBucket>();
    const storedCellById = new Map<string, H3CellDocument>(
      storedCells.map((c) => [c.h3CellId, c])
    );

    const toTargetCell = (
      rawCell?: string | null,
      coords?: [number, number] | null
    ): string | null => {
      if (rawCell && isValidCell(rawCell)) {
        if (activeResolution === analyticsResolution) {
          return getAnalyticsParentCell(rawCell, analyticsResolution);
        }
        return rawCell;
      }
      if (coords && coords.length === 2) {
        return coordsToH3Index(coords[1], coords[0], activeResolution);
      }
      return null;
    };

    const ensureBucket = (cellId: string): CellBucket => {
      let bucket = buckets.get(cellId);
      if (!bucket) {
        const stored = storedCellById.get(cellId);
        // For analytics parent cells (res 7), disable only if explicitly disabled at res 7
        const isServiceable = stored ? stored.isServiceable : true;
        bucket = {
          h3CellId: cellId,
          resolution: activeResolution,
          analyticsParentCellId: getAnalyticsParentCell(cellId, analyticsResolution),
          areaLabel: stored?.areaLabel,
          isServiceable,
          onlinePartnerCount: 0,
          availablePartnerCount: 0,
          busyPartnerCount: 0,
          pendingOrderCount: 0,
          activeOrderCount: 0,
          storeCount: 0,
          partners: [],
          orders: [],
        };
        buckets.set(cellId, bucket);
      }
      return bucket;
    };

    for (const stored of storedCells) {
      if (stored.resolution === activeResolution && isValidCell(stored.h3CellId)) {
        ensureBucket(stored.h3CellId);
      } else if (
        activeResolution === analyticsResolution &&
        isValidCell(stored.analyticsParentCellId)
      ) {
        ensureBucket(stored.analyticsParentCellId);
      }
    }

    for (const store of stores) {
      const cellId = toTargetCell(store.h3CellId, store.location?.coordinates);
      if (!cellId || !isValidCell(cellId)) continue;
      const bucket = ensureBucket(cellId);
      bucket.storeCount += 1;
      if (!bucket.areaLabel && store.city) {
        bucket.areaLabel = `${store.storeName} (${store.city})`;
      }
    }

    for (const partner of partners) {
      const cellId = toTargetCell(
        activeResolution === analyticsResolution ? partner.h3AnalyticsCellId || partner.h3CellId : partner.h3CellId,
        partner.currentLocation?.coordinates
      );
      if (!cellId || !isValidCell(cellId)) continue;
      const bucket = ensureBucket(cellId);
      const isBusy =
        partner.isOnline &&
        (partner.activeDeliveryCount > 0 ||
          partner.activeDeliveryCount >= Math.max(1, partner.maxConcurrentDeliveries || 1));
      const isAvailable =
        partner.isOnline &&
        partner.approvalStatus === "APPROVED" &&
        partner.activeDeliveryCount < Math.max(1, partner.maxConcurrentDeliveries || 1);

      if (partner.isOnline) bucket.onlinePartnerCount += 1;
      if (isAvailable) bucket.availablePartnerCount += 1;
      if (isBusy) bucket.busyPartnerCount += 1;

      bucket.partners.push({
        id: partner._id!.toHexString(),
        name: partner.fullName,
        phone: partner.phone,
        isOnline: partner.isOnline,
        activeDeliveryCount: partner.activeDeliveryCount,
        maxConcurrentDeliveries: partner.maxConcurrentDeliveries,
        isBusy,
      });
    }

    for (const order of recentOrders) {
      const cellId = toTargetCell(
        order.customerH3CellId || order.storeH3CellId,
        order.deliveryAddress?.location?.coordinates
      );
      if (!cellId || !isValidCell(cellId)) continue;
      const bucket = ensureBucket(cellId);

      const isPendingOrder =
        !order.partnerId &&
        (["PENDING", "SEARCHING", "OFFERED"].includes(order.deliveryDispatchStatus || "") ||
          ["PENDING", "SEARCHING", "OFFERED", "READY_FOR_PICKUP"].includes(order.status));
      const isActiveOrder = ["ASSIGNED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"].includes(
        order.status
      );

      if (isPendingOrder) bucket.pendingOrderCount += 1;
      if (isActiveOrder) bucket.activeOrderCount += 1;

      bucket.orders.push({
        id: order._id!.toHexString(),
        orderNumber: order.orderNumber,
        status: order.status,
        deliveryDispatchStatus: order.deliveryDispatchStatus,
        storeName: order.storeName,
        totalAmount: order.totalAmount,
      });
    }

    const cells = Array.from(buckets.values())
      .filter((b) => isValidCell(b.h3CellId))
      .map((b) => {
        const geometry = getH3CellGeometry(b.h3CellId);
        return {
          ...b,
          center: geometry.center,
          boundary: geometry.boundary,
        };
      });

    const nowMs = Date.now();
    const staleGpsAlerts = onlinePartners
      .filter((p) => !p.lastLocationAt || nowMs - p.lastLocationAt.getTime() > 60_000)
      .map((p) => ({
        partnerId: p._id!.toHexString(),
        name: p.fullName,
        phone: p.phone,
        h3CellId: p.h3CellId ?? null,
        lastLocationAt: p.lastLocationAt ? p.lastLocationAt.toISOString() : null,
        staleSeconds: p.lastLocationAt
          ? Math.floor((nowMs - p.lastLocationAt.getTime()) / 1000)
          : null,
      }));

    const partnerById = new Map(partners.map((p) => [p._id!.toHexString(), p]));
    const storeById = new Map(stores.map((s) => [s._id!.toHexString(), s]));
    const orderById = new Map(recentOrders.map((o) => [o._id!.toHexString(), o]));

    const activeTimelines = activeAssignments.map((a) => {
      const partner = partnerById.get(a.partnerId.toHexString());
      const store = storeById.get(a.storeId.toHexString());
      const order = orderById.get(a.orderId.toHexString());
      return {
        assignmentId: a._id!.toHexString(),
        orderId: a.orderId.toHexString(),
        orderNumber: a.orderNumber,
        status: a.status,
        partnerName: partner?.fullName ?? "Partner",
        partnerLastLocationAt: partner?.lastLocationAt?.toISOString() ?? null,
        partnerLocation: partner?.currentLocation
          ? {
              lat: partner.currentLocation.coordinates[1],
              lng: partner.currentLocation.coordinates[0],
            }
          : null,
        storeName: store?.storeName ?? order?.storeName ?? "Store",
        storeLocation: store?.location
          ? { lat: store.location.coordinates[1], lng: store.location.coordinates[0] }
          : null,
        customerLocation: order?.deliveryAddress?.location
          ? {
              lat: order.deliveryAddress.location.coordinates[1],
              lng: order.deliveryAddress.location.coordinates[0],
            }
          : null,
        assignedAt: a.assignedAt.toISOString(),
        acceptedAt: a.acceptedAt?.toISOString() ?? null,
        arrivedAtStoreAt: a.arrivedAtStoreAt?.toISOString() ?? null,
        pickedUpAt: a.pickedUpAt?.toISOString() ?? null,
        outForDeliveryAt: a.outForDeliveryAt?.toISOString() ?? null,
        arrivedAtCustomerAt: a.arrivedAtCustomerAt?.toISOString() ?? null,
      };
    });

    const dispatchAttempts = recentDispatchAttempts.map((d) => ({
      id: d._id!.toHexString(),
      orderNumber: d.orderNumber,
      storeH3CellId: d.storeH3CellId,
      h3Resolution: d.h3Resolution,
      ring: d.ring,
      searchedCellsCount: d.searchedCellsCount,
      eligibleCount: d.eligiblePartnerIds.length,
      selectedCount: d.selectedPartnerIds.length,
      status: d.status,
      createdAt: d.createdAt.toISOString(),
    }));

    return applyCorsHeaders(
      request,
      apiSuccess({
        overview,
        config: {
          dispatchResolution,
          analyticsResolution,
          activeResolution,
          dispatchMetrics: getH3ResolutionMetrics(dispatchResolution),
          analyticsMetrics: getH3ResolutionMetrics(analyticsResolution),
        },
        cells,
        staleGpsAlerts,
        dispatchAttempts,
        activeTimelines,
      })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}

export async function PATCH(request: Request) {
  try {
    assertTrustedOrigin(request);
    const auth = await requireRole(request, "ADMIN", [USER_ROLES.ADMIN]);
    const body = await request.json().catch(() => null);
    const parsed = toggleCellSchema.safeParse(body);
    if (!parsed.success || !isValidCell(parsed.data.h3CellId)) {
      throw new ApiError("VALIDATION_ERROR", "Valid H3 cell ID and serviceability status are required.", 400);
    }

    const db = await getDatabase();
    await ensureDeliveryIndexes(db);
    const settings = await getDispatchSettings();

    await upsertH3CellMetadata(
      db,
      parsed.data.h3CellId,
      settings.h3Resolution || DEFAULT_DISPATCH_H3_RESOLUTION
    );

    const h3Col = db.collection<H3CellDocument>(DELIVERY_COLLECTIONS.H3_CELLS);
    const updated = await h3Col.findOneAndUpdate(
      { h3CellId: parsed.data.h3CellId },
      {
        $set: {
          isServiceable: parsed.data.isServiceable,
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    );

    await writePartnerAuditLog({
      actorId: auth.user._id!,
      actorRole: USER_ROLES.ADMIN,
      action: "ADMIN_H3_CELL_SERVICEABILITY_UPDATED",
      entityType: "h3_cell",
      entityId: parsed.data.h3CellId,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? undefined,
      metadata: { isServiceable: parsed.data.isServiceable },
    });

    return applyCorsHeaders(
      request,
      apiSuccess({
        h3CellId: parsed.data.h3CellId,
        isServiceable: updated?.isServiceable ?? parsed.data.isServiceable,
      })
    );
  } catch (error) {
    return applyCorsHeaders(request, handleApiError(error));
  }
}
