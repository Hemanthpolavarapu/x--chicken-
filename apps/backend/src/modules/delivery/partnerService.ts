import { ObjectId } from "mongodb";
import {
  USER_ROLES,
  type DeliveryAssignmentDTO,
  type DeliveryOfferDTO,
  type IncentiveCampaignDTO,
  type PartnerAvailabilityInput,
  type PartnerDashboardDTO,
  type PartnerIncentiveProgressDTO,
  type PartnerLocationUpdateInput,
} from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryAssignmentDocument,
  DeliveryOfferDocument,
  DeliveryPartnerDocument,
  DispatchSettingsDocument,
  ensureDeliveryIndexes,
  IncentiveCampaignDocument,
  PartnerIncentiveProgressDocument,
  PartnerLocationDocument,
  PartnerWalletDocument,
  WalletTransactionDocument,
} from "@/database/deliveryCollections";
import {
  ensurePhase3Indexes,
  NotificationDocument,
  OrderDocument,
  PHASE3_COLLECTIONS,
  StoreDocument,
} from "@/database/phase3Collections";
import { ApiError } from "@/lib/apiResponse";
import { LRUCache } from "@/lib/cache";
import { requireRole } from "@/middleware/auth";
import { writePartnerAuditLog } from "@/modules/audit/logger";
import { toNotificationDTO } from "@/modules/notifications/service";
import {
  coordsToH3Index,
  DEFAULT_ANALYTICS_H3_RESOLUTION,
  DEFAULT_DISPATCH_H3_RESOLUTION,
  getAnalyticsParentCell,
  upsertH3CellMetadata,
} from "./h3Service";
import {
  calculatePerformanceStats,
  computeKycCompletionPercent,
  computeTodayOnlineMinutes,
  getIstDateKey,
  getIstStartOfTodayUtc,
  MAX_STORED_GPS_ACCURACY_METERS,
  toDeliveryAssignmentDTO,
  toDeliveryOfferDTO,
  toDeliveryPartnerDTO,
  toDispatchSettingsDTO,
} from "./partnerMetrics";
import { calculateHaversineKm } from "./pricing";

export {
  calculatePerformanceStats,
  computeKycCompletionPercent,
  computeTodayOnlineMinutes,
  getIstDateKey,
  getIstStartOfTodayUtc,
  MAX_STORED_GPS_ACCURACY_METERS,
  toDeliveryPartnerDTO,
  toDispatchSettingsDTO,
};

const partnerCache = new LRUCache<string, DeliveryPartnerDocument>(1000, 15_000);

export function invalidatePartnerCache(userIdHex: string): void {
  partnerCache.delete(userIdHex);
}

export async function getDispatchSettings(): Promise<DispatchSettingsDocument> {
  const db = await getDatabase();
  await ensureDeliveryIndexes(db);
  const col = db.collection<DispatchSettingsDocument>(DELIVERY_COLLECTIONS.DISPATCH_SETTINGS);
  const existing = await col.findOne({ key: "GLOBAL" });
  if (existing) return existing;

  const now = new Date();
  const fallback: DispatchSettingsDocument = {
    key: "GLOBAL",
    h3Resolution: DEFAULT_DISPATCH_H3_RESOLUTION,
    analyticsH3Resolution: DEFAULT_ANALYTICS_H3_RESOLUTION,
    maxH3Rings: 5,
    offerBatchSize: 3,
    riderSearchRadiusKm: 5,
    offerExpirySec: 45,
    maxOfferAttempts: 5,
    basePayAmount: 30,
    perKmRate: 10,
    baseDistanceKm: 3,
    minPayoutAmount: 100,
    locationRetentionDays: 7,
    updatedAt: now,
  };
  await col.updateOne({ key: "GLOBAL" }, { $setOnInsert: fallback }, { upsert: true });
  const loaded = await col.findOne({ key: "GLOBAL" });
  return {
    ...fallback,
    ...(loaded ?? {}),
    h3Resolution: loaded?.h3Resolution ?? DEFAULT_DISPATCH_H3_RESOLUTION,
    analyticsH3Resolution: loaded?.analyticsH3Resolution ?? DEFAULT_ANALYTICS_H3_RESOLUTION,
    maxH3Rings: loaded?.maxH3Rings ?? 5,
    offerBatchSize: loaded?.offerBatchSize ?? 3,
  };
}

export async function getPartnerByUserId(userId: ObjectId): Promise<DeliveryPartnerDocument | null> {
  const key = userId.toHexString();
  const cached = partnerCache.get(key);
  if (cached) return cached;

  const db = await getDatabase();
  await ensureDeliveryIndexes(db);
  const col = db.collection<DeliveryPartnerDocument>(DELIVERY_COLLECTIONS.DELIVERY_PARTNERS);
  const partner = await col.findOne({ userId });
  if (partner) {
    partnerCache.set(key, partner);
  }
  return partner;
}

export async function requireAuthenticatedPartner(
  request: Request,
  options: { requireApproved?: boolean } = {}
): Promise<{
  userId: ObjectId;
  partner: DeliveryPartnerDocument;
}> {
  const auth = await requireRole(request, "PARTNER", [USER_ROLES.DELIVERY_PARTNER]);
  const partner = await getPartnerByUserId(auth.user._id!);
  if (!partner || !partner._id) {
    throw new ApiError("NOT_FOUND", "Delivery partner profile not found.", 404);
  }
  if (partner.approvalStatus === "SUSPENDED") {
    throw new ApiError("FORBIDDEN", "Your delivery partner account is suspended.", 403);
  }
  if (options.requireApproved && partner.approvalStatus !== "APPROVED") {
    throw new ApiError(
      "FORBIDDEN",
      `Partner approval status (${partner.approvalStatus}) is not eligible for this action.`,
      403
    );
  }
  return { userId: auth.user._id!, partner };
}

export async function togglePartnerAvailability(
  partner: DeliveryPartnerDocument,
  input: PartnerAvailabilityInput,
  meta: { ip?: string; userAgent?: string }
): Promise<DeliveryPartnerDocument> {
  if (input.isOnline && partner.approvalStatus !== "APPROVED") {
    throw new ApiError(
      "FORBIDDEN",
      `Cannot go on duty while partner status is ${partner.approvalStatus}.`,
      403
    );
  }

  const db = await getDatabase();
  await ensureDeliveryIndexes(db);
  const col = db.collection<DeliveryPartnerDocument>(DELIVERY_COLLECTIONS.DELIVERY_PARTNERS);
  const now = new Date();
  const todayKey = getIstDateKey(now);
  const updatedOnlineMinutes = computeTodayOnlineMinutes(partner, now);

  const updates: Record<string, unknown> = {
    isOnline: input.isOnline,
    todayOnlineMinutes: updatedOnlineMinutes,
    todayOnlineDate: todayKey,
    onlineSince: input.isOnline ? now : null,
    updatedAt: now,
  };

  if (input.coordinates) {
    if (input.accuracyMeters !== undefined && input.accuracyMeters > MAX_STORED_GPS_ACCURACY_METERS) {
      throw new ApiError(
        "BAD_REQUEST",
        `GPS accuracy (${Math.round(input.accuracyMeters)}m) is too weak. Move outdoors and retry.`,
        400
      );
    }
    const settings = await getDispatchSettings();
    const h3Resolution = settings.h3Resolution || DEFAULT_DISPATCH_H3_RESOLUTION;
    const analyticsResolution = settings.analyticsH3Resolution || DEFAULT_ANALYTICS_H3_RESOLUTION;
    const h3CellId = coordsToH3Index(input.coordinates.lat, input.coordinates.lng, h3Resolution);
    const h3AnalyticsCellId = getAnalyticsParentCell(h3CellId, analyticsResolution);

    updates.currentLocation = {
      type: "Point",
      coordinates: [input.coordinates.lng, input.coordinates.lat],
    };
    updates.lastLocationAt = now;
    updates.h3CellId = h3CellId;
    updates.h3Resolution = h3Resolution;
    updates.h3AnalyticsCellId = h3AnalyticsCellId;
    if (input.accuracyMeters !== undefined) {
      updates.lastLocationAccuracyMeters = input.accuracyMeters;
    }
    await upsertH3CellMetadata(db, h3CellId, h3Resolution, { areaLabel: partner.city });
  }

  const updated = await col.findOneAndUpdate(
    { _id: partner._id! },
    { $set: updates },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new ApiError("NOT_FOUND", "Delivery partner profile not found.", 404);
  }

  invalidatePartnerCache(partner.userId.toHexString());

  await writePartnerAuditLog({
    actorId: partner.userId,
    actorRole: USER_ROLES.DELIVERY_PARTNER,
    action: input.isOnline ? "PARTNER_WENT_ONLINE" : "PARTNER_WENT_OFFLINE",
    entityType: "delivery_partner",
    entityId: partner._id!.toHexString(),
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: {
      todayOnlineMinutes: updatedOnlineMinutes,
      hasCoordinates: Boolean(input.coordinates),
    },
  });

  return updated;
}

export function isPlausibleLocationTransition(
  prevCoords: [number, number] | undefined,
  prevAt: Date | undefined,
  nextLat: number,
  nextLng: number,
  nextAt: Date
): boolean {
  if (!prevCoords || !prevAt) return true;
  const elapsedSeconds = (nextAt.getTime() - prevAt.getTime()) / 1000;
  if (elapsedSeconds <= 0 || elapsedSeconds > 180) return true;
  const distanceKm = calculateHaversineKm(prevCoords[1], prevCoords[0], nextLat, nextLng);
  if (distanceKm <= 1.5) return true;
  const speedKmh = (distanceKm / elapsedSeconds) * 3600;
  return speedKmh <= 180;
}

export async function recordPartnerLocation(
  partner: DeliveryPartnerDocument,
  input: PartnerLocationUpdateInput
): Promise<{
  recordedAt: string;
  accuracyMeters: number;
  lat: number;
  lng: number;
  h3CellId: string;
  h3Resolution: number;
  activeOrderId?: string;
}> {
  if (!partner.isOnline && partner.activeDeliveryCount <= 0) {
    throw new ApiError(
      "CONFLICT",
      "Location updates are disabled while off duty with no active delivery.",
      409
    );
  }

  if (input.accuracyMeters > MAX_STORED_GPS_ACCURACY_METERS) {
    throw new ApiError(
      "BAD_REQUEST",
      `GPS accuracy (${Math.round(input.accuracyMeters)}m) exceeds maximum allowed (${MAX_STORED_GPS_ACCURACY_METERS}m).`,
      400
    );
  }

  const db = await getDatabase();
  await ensureDeliveryIndexes(db);
  const settings = await getDispatchSettings();

  const partnersCol = db.collection<DeliveryPartnerDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
  );
  const locationsCol = db.collection<PartnerLocationDocument>(
    DELIVERY_COLLECTIONS.PARTNER_LOCATIONS
  );
  const assignmentsCol = db.collection<DeliveryAssignmentDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS
  );

  const now = new Date();
  const recordedAt = input.recordedAt ? new Date(input.recordedAt) : now;
  const safeRecordedAt =
    Number.isNaN(recordedAt.getTime()) || recordedAt.getTime() > now.getTime() + 60_000
      ? now
      : recordedAt;

  if (
    !isPlausibleLocationTransition(
      partner.currentLocation?.coordinates,
      partner.lastLocationAt,
      input.lat,
      input.lng,
      safeRecordedAt
    )
  ) {
    throw new ApiError(
      "BAD_REQUEST",
      "Implausible GPS jump detected. Location update rejected.",
      400
    );
  }

  const h3Resolution = settings.h3Resolution || DEFAULT_DISPATCH_H3_RESOLUTION;
  const analyticsResolution = settings.analyticsH3Resolution || DEFAULT_ANALYTICS_H3_RESOLUTION;
  const h3CellId = coordsToH3Index(input.lat, input.lng, h3Resolution);
  const h3AnalyticsCellId = getAnalyticsParentCell(h3CellId, analyticsResolution);

  const retentionDays = Math.max(1, settings.locationRetentionDays || 7);
  const expiresAt = new Date(now.getTime() + retentionDays * 24 * 60 * 60 * 1000);

  const activeAssignment =
    partner.activeDeliveryCount > 0
      ? await assignmentsCol.findOne(
          {
            partnerId: partner._id!,
            status: {
              $in: [
                "ASSIGNED_TO_PARTNER",
                "PARTNER_ACCEPTED",
                "ARRIVED_AT_STORE",
                "PICKED_UP",
                "OUT_FOR_DELIVERY",
                "ARRIVED_AT_CUSTOMER",
              ],
            },
          },
          { projection: { _id: 1, orderId: 1 } }
        )
      : null;

  const activeOrderObjectId =
    input.activeOrderId && ObjectId.isValid(input.activeOrderId)
      ? new ObjectId(input.activeOrderId)
      : activeAssignment?.orderId;

  const geoPoint = {
    type: "Point" as const,
    coordinates: [input.lng, input.lat] as [number, number],
  };

  await Promise.all([
    partnersCol.updateOne(
      { _id: partner._id! },
      {
        $set: {
          currentLocation: geoPoint,
          lastLocationAccuracyMeters: input.accuracyMeters,
          lastLocationAt: safeRecordedAt,
          h3CellId,
          h3Resolution,
          h3AnalyticsCellId,
          updatedAt: now,
        },
      }
    ),
    locationsCol.insertOne({
      partnerId: partner._id!,
      location: geoPoint,
      accuracyMeters: input.accuracyMeters,
      heading: input.heading,
      speedMps: input.speedMps,
      h3CellId,
      h3Resolution,
      h3AnalyticsCellId,
      assignmentId: activeAssignment?._id,
      activeOrderId: activeOrderObjectId,
      recordedAt: safeRecordedAt,
      expiresAt,
    }),
    upsertH3CellMetadata(db, h3CellId, h3Resolution, { areaLabel: partner.city }),
  ]);

  invalidatePartnerCache(partner.userId.toHexString());

  return {
    recordedAt: safeRecordedAt.toISOString(),
    accuracyMeters: input.accuracyMeters,
    lat: input.lat,
    lng: input.lng,
    h3CellId,
    h3Resolution,
    activeOrderId: activeOrderObjectId?.toHexString(),
  };
}

export async function getPartnerDashboardSummary(
  partner: DeliveryPartnerDocument
): Promise<PartnerDashboardDTO> {
  const db = await getDatabase();
  await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);

  const now = new Date();
  const todayStart = getIstStartOfTodayUtc(now);
  const weekStart = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);
  const monthStart = new Date(todayStart.getTime() - 29 * 24 * 60 * 60 * 1000);

  const walletsCol = db.collection<PartnerWalletDocument>(DELIVERY_COLLECTIONS.PARTNER_WALLETS);
  const txCol = db.collection<WalletTransactionDocument>(DELIVERY_COLLECTIONS.WALLET_TRANSACTIONS);
  const offersCol = db.collection<DeliveryOfferDocument>(DELIVERY_COLLECTIONS.DELIVERY_OFFERS);
  const assignmentsCol = db.collection<DeliveryAssignmentDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS
  );
  const campaignsCol = db.collection<IncentiveCampaignDocument>(
    DELIVERY_COLLECTIONS.INCENTIVE_CAMPAIGNS
  );
  const progressCol = db.collection<PartnerIncentiveProgressDocument>(
    DELIVERY_COLLECTIONS.PARTNER_INCENTIVE_PROGRESS
  );
  const notifCol = db.collection<NotificationDocument>(PHASE3_COLLECTIONS.NOTIFICATIONS);
  const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
  const storesCol = db.collection<StoreDocument>(PHASE3_COLLECTIONS.STORES);

  const earningTypes = ["DELIVERY_EARNING", "DISTANCE_BONUS", "INCENTIVE_PAYOUT", "TIP_CREDIT"] as const;

  const [
    wallet,
    earningAgg,
    lastEarningTx,
    todayCompletedCount,
    offerCounts,
    assignmentCounts,
    activeAssignmentDoc,
    pendingOfferDocs,
    activeCampaigns,
    progressDocs,
    recentNotifs,
    unreadNotifs,
    settings,
  ] = await Promise.all([
    walletsCol.findOne({ partnerId: partner._id! }),
    txCol
      .aggregate<{
        _id: null;
        todayEarnings: number;
        weeklyEarnings: number;
        monthlyEarnings: number;
      }>([
        {
          $match: {
            partnerId: partner._id!,
            status: "POSTED",
            type: { $in: [...earningTypes] },
            createdAt: { $gte: monthStart },
          },
        },
        {
          $group: {
            _id: null,
            todayEarnings: {
              $sum: { $cond: [{ $gte: ["$createdAt", todayStart] }, "$amount", 0] },
            },
            weeklyEarnings: {
              $sum: { $cond: [{ $gte: ["$createdAt", weekStart] }, "$amount", 0] },
            },
            monthlyEarnings: { $sum: "$amount" },
          },
        },
      ])
      .toArray(),
    txCol
      .find({
        partnerId: partner._id!,
        status: "POSTED",
        type: { $in: [...earningTypes] },
      })
      .sort({ createdAt: -1 })
      .limit(1)
      .toArray(),
    assignmentsCol.countDocuments({
      partnerId: partner._id!,
      status: "DELIVERED",
      deliveredAt: { $gte: todayStart },
    }),
    offersCol
      .aggregate<{ _id: string; count: number }>([
        {
          $match: {
            partnerId: partner._id!,
            status: { $in: ["ACCEPTED", "REJECTED", "EXPIRED"] },
          },
        },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ])
      .toArray(),
    assignmentsCol
      .aggregate<{ _id: string; count: number }>([
        {
          $match: {
            partnerId: partner._id!,
            status: { $in: ["DELIVERED", "FAILED_DELIVERY", "RETURN_REQUIRED", "RETURNED"] },
          },
        },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ])
      .toArray(),
    assignmentsCol.findOne({
      partnerId: partner._id!,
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
    }),
    offersCol
      .find({
        partnerId: partner._id!,
        status: "OFFERED",
        expiresAt: { $gt: now },
      })
      .sort({ offeredAt: -1 })
      .limit(5)
      .toArray(),
    campaignsCol
      .find({ isActive: true, endAt: { $gte: now } })
      .sort({ endAt: 1 })
      .limit(10)
      .toArray(),
    progressCol.find({ partnerId: partner._id! }).toArray(),
    notifCol
      .find({ recipientId: partner.userId, recipientRole: USER_ROLES.DELIVERY_PARTNER })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray(),
    notifCol.countDocuments({
      recipientId: partner.userId,
      recipientRole: USER_ROLES.DELIVERY_PARTNER,
      isRead: false,
    }),
    getDispatchSettings(),
  ]);

  let activeAssignment: DeliveryAssignmentDTO | null = null;
  if (activeAssignmentDoc) {
    const [orderDoc, storeDoc] = await Promise.all([
      ordersCol.findOne({ _id: activeAssignmentDoc.orderId }),
      storesCol.findOne({ _id: activeAssignmentDoc.storeId }),
    ]);

    if (orderDoc) {
      activeAssignment = toDeliveryAssignmentDTO(activeAssignmentDoc, orderDoc, storeDoc);
    }
  }

  const offerMap = new Map(offerCounts.map((o) => [o._id, o.count]));
  const assignMap = new Map(assignmentCounts.map((a) => [a._id, a.count]));

  const performance = calculatePerformanceStats({
    acceptedOffers: offerMap.get("ACCEPTED") ?? 0,
    rejectedOffers: offerMap.get("REJECTED") ?? 0,
    expiredOffers: offerMap.get("EXPIRED") ?? 0,
    completedAssignments: assignMap.get("DELIVERED") ?? 0,
    failedOrReturnedAssignments:
      (assignMap.get("FAILED_DELIVERY") ?? 0) +
      (assignMap.get("RETURN_REQUIRED") ?? 0) +
      (assignMap.get("RETURNED") ?? 0),
    ratingAverage: partner.ratingAverage ?? 0,
    ratingCount: partner.ratingCount ?? 0,
  });

  const progressByCampaign = new Map<string, PartnerIncentiveProgressDocument>();
  for (const prog of progressDocs) {
    const key = prog.campaignId.toHexString();
    const existing = progressByCampaign.get(key);
    if (!existing || prog.updatedAt > existing.updatedAt) {
      progressByCampaign.set(key, prog);
    }
  }

  const incentives: PartnerIncentiveProgressDTO[] = activeCampaigns.map((camp) => {
    const campDto: IncentiveCampaignDTO = {
      id: camp._id!.toHexString(),
      title: camp.title,
      description: camp.description,
      period: camp.period,
      targetDeliveries: camp.targetDeliveries,
      rewardAmount: camp.rewardAmount,
      minAcceptanceRatePct: camp.minAcceptanceRatePct,
      isActive: camp.isActive,
      startAt: camp.startAt.toISOString(),
      endAt: camp.endAt.toISOString(),
    };
    const prog = progressByCampaign.get(campDto.id);
    return {
      id: prog?._id?.toHexString() ?? `pending:${campDto.id}`,
      partnerId: partner._id!.toHexString(),
      campaign: campDto,
      completedDeliveries: prog?.completedDeliveries ?? 0,
      isCompleted: prog?.isCompleted ?? false,
      rewardCredited: prog?.rewardCredited ?? false,
      updatedAt: (prog?.updatedAt ?? camp.updatedAt).toISOString(),
    };
  });

  const sums = earningAgg[0];
  const latestTx = lastEarningTx[0];

  const pendingOffers: DeliveryOfferDTO[] = [];
  if (pendingOfferDocs.length > 0) {
    const [offerOrders, offerStores] = await Promise.all([
      ordersCol.find({ _id: { $in: pendingOfferDocs.map((o) => o.orderId) } }).toArray(),
      storesCol.find({ _id: { $in: pendingOfferDocs.map((o) => o.storeId) } }).toArray(),
    ]);
    const offerOrderMap = new Map(offerOrders.map((o) => [o._id!.toHexString(), o]));
    const offerStoreMap = new Map(offerStores.map((s) => [s._id!.toHexString(), s]));
    for (const offer of pendingOfferDocs) {
      const ord = offerOrderMap.get(offer.orderId.toHexString());
      if (
        !ord ||
        !["ASSIGNED", "PREPARING", "READY_FOR_PICKUP"].includes(ord.status) ||
        ord.partnerId
      ) {
        continue;
      }
      const st = offerStoreMap.get(offer.storeId.toHexString());
      pendingOffers.push(toDeliveryOfferDTO(offer, ord, st));
    }
  }

  return {
    partner: toDeliveryPartnerDTO(partner),
    earnings: {
      todayEarnings: sums?.todayEarnings ?? 0,
      weeklyEarnings: sums?.weeklyEarnings ?? 0,
      monthlyEarnings: sums?.monthlyEarnings ?? 0,
      walletBalance: wallet?.availableBalance ?? 0,
      pendingBalance: wallet?.pendingBalance ?? 0,
      codCashInHand: wallet?.codCashInHand ?? 0,
      todayCompletedDeliveries: todayCompletedCount,
      lastOrderEarnings: latestTx
        ? {
            amount: latestTx.amount,
            orderNumber: latestTx.orderNumber ?? "—",
            orderType: latestTx.description,
            completedAt: latestTx.createdAt.toISOString(),
          }
        : null,
    },
    onlineDurationMinutesToday: computeTodayOnlineMinutes(partner, now),
    performance,
    pendingOffers,
    activeAssignment,
    incentives,
    unreadNotificationsCount: unreadNotifs,
    recentNotifications: recentNotifs.map(toNotificationDTO).map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      orderId: n.orderId,
      isRead: n.isRead,
      createdAt: n.createdAt,
    })),
    dispatchSettings: toDispatchSettingsDTO(settings),
  };
}
