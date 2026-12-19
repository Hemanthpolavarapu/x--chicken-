import { ObjectId } from "mongodb";
import {
  USER_ROLES,
  type DeliveryAssignmentDTO,
  type DeliveryOfferDTO,
} from "@x-chicken/shared";
import { getDatabase } from "@/database/client";
import {
  DELIVERY_COLLECTIONS,
  DeliveryAssignmentDocument,
  DeliveryDispatchAttemptDocument,
  DeliveryOfferDocument,
  DeliveryPartnerDocument,
  DispatchSettingsDocument,
  ensureDeliveryIndexes,
  H3CellDocument,
} from "@/database/deliveryCollections";
import {
  ensurePhase3Indexes,
  OrderDocument,
  PHASE3_COLLECTIONS,
  StoreDocument,
  VendorDocument,
} from "@/database/phase3Collections";
import { ApiError } from "@/lib/apiResponse";
import { writePartnerAuditLog } from "@/modules/audit/logger";
import { createNotification, recordOrderEvent } from "@/modules/notifications/service";
import {
  coordsToH3Index,
  DEFAULT_ANALYTICS_H3_RESOLUTION,
  DEFAULT_DISPATCH_H3_RESOLUTION,
  getAnalyticsParentCell,
  getH3RingShells,
  upsertH3CellMetadata,
} from "./h3Service";
import {
  toDeliveryAssignmentDTO,
  toDeliveryOfferDTO,
} from "./partnerMetrics";
import { getDispatchSettings, invalidatePartnerCache } from "./partnerService";
import { calculateDeliveryEarning } from "./pricing";
import { getRoadRouteEstimate } from "./routingService";
import { assertValidOrderTransition } from "./stateMachine";

export { toDeliveryAssignmentDTO, toDeliveryOfferDTO };

export interface RankedH3Candidate {
  partner: DeliveryPartnerDocument;
  pickupDistanceKm: number;
  roadDurationMins: number;
  routeSource: "OSRM_ROAD" | "ESTIMATED_ROAD";
  h3RingDistance: number;
  score: number;
}

export interface H3DiscoveryResult {
  storeH3CellId: string;
  h3Resolution: number;
  storeCellDisabled: boolean;
  highestRingSearched: number;
  searchedCellsCount: number;
  candidates: RankedH3Candidate[];
}

export async function findEligiblePartnersForOrder(
  store: StoreDocument,
  attemptedPartnerIds: ObjectId[],
  settingsOrRadius?: DispatchSettingsDocument | number
): Promise<H3DiscoveryResult> {
  const db = await getDatabase();
  await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);
  const settings =
    typeof settingsOrRadius === "object" && settingsOrRadius !== null
      ? settingsOrRadius
      : await getDispatchSettings();

  const partnersCol = db.collection<DeliveryPartnerDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
  );
  const h3Col = db.collection<H3CellDocument>(DELIVERY_COLLECTIONS.H3_CELLS);
  const storesCol = db.collection<StoreDocument>(PHASE3_COLLECTIONS.STORES);

  const h3Resolution = settings.h3Resolution || DEFAULT_DISPATCH_H3_RESOLUTION;
  const analyticsResolution = settings.analyticsH3Resolution || DEFAULT_ANALYTICS_H3_RESOLUTION;
  const maxH3Rings = Math.max(0, Math.min(10, settings.maxH3Rings ?? 5));
  const batchLimit = Math.max(1, Math.min(5, settings.offerBatchSize ?? 3));

  const storeLat = store.location.coordinates[1];
  const storeLng = store.location.coordinates[0];
  const storeH3CellId = coordsToH3Index(storeLat, storeLng, h3Resolution);
  const storeAnalyticsCell = getAnalyticsParentCell(storeH3CellId, analyticsResolution);

  await Promise.all([
    store.h3CellId !== storeH3CellId || store.h3Resolution !== h3Resolution
      ? storesCol.updateOne(
          { _id: store._id! },
          {
            $set: {
              h3CellId: storeH3CellId,
              h3Resolution,
              h3AnalyticsCellId: storeAnalyticsCell,
              updatedAt: new Date(),
            },
          }
        )
      : Promise.resolve(),
    upsertH3CellMetadata(db, storeH3CellId, h3Resolution, { areaLabel: store.city }),
  ]);

  const disabledDocs = await h3Col
    .find({ isServiceable: false }, { projection: { h3CellId: 1 } })
    .toArray();
  const disabledCellSet = new Set(disabledDocs.map((d) => d.h3CellId));

  if (disabledCellSet.has(storeH3CellId)) {
    return {
      storeH3CellId,
      h3Resolution,
      storeCellDisabled: true,
      highestRingSearched: 0,
      searchedCellsCount: 1,
      candidates: [],
    };
  }

  // Only match partners who updated GPS within the last 10 minutes
  const gpsFreshSince = new Date(Date.now() - 10 * 60 * 1000);
  const shells = getH3RingShells(storeH3CellId, maxH3Rings);
  const collectedPartners: Array<{ partner: DeliveryPartnerDocument; ring: number }> = [];
  const seenPartnerIds = new Set<string>(attemptedPartnerIds.map((id) => id.toHexString()));
  let highestRingSearched = 0;
  let searchedCellsCount = 0;

  for (const shell of shells) {
    highestRingSearched = shell.ring;
    const activeCells = shell.cells.filter((cell) => !disabledCellSet.has(cell));
    searchedCellsCount += activeCells.length;
    if (activeCells.length === 0) continue;

    const excludeIds = Array.from(seenPartnerIds)
      .filter((hex) => ObjectId.isValid(hex))
      .map((hex) => new ObjectId(hex));

    const ringPartners = await partnersCol
      .find({
        approvalStatus: "APPROVED",
        isOnline: true,
        h3CellId: { $in: activeCells },
        _id: { $nin: excludeIds },
        lastLocationAt: { $gte: gpsFreshSince },
        $expr: { $lt: ["$activeDeliveryCount", "$maxConcurrentDeliveries"] },
      })
      .sort({ activeDeliveryCount: 1, ratingAverage: -1, lastLocationAt: -1 })
      .limit(12)
      .toArray();

    for (const p of ringPartners) {
      const idHex = p._id!.toHexString();
      if (seenPartnerIds.has(idHex)) continue;
      seenPartnerIds.add(idHex);
      collectedPartners.push({ partner: p, ring: shell.ring });
    }

    if (collectedPartners.length >= batchLimit * 2 && shell.ring >= 1) {
      break;
    }
    if (collectedPartners.length >= batchLimit && shell.ring === 0) {
      break;
    }
  }

  if (collectedPartners.length === 0) {
    return {
      storeH3CellId,
      h3Resolution,
      storeCellDisabled: false,
      highestRingSearched,
      searchedCellsCount,
      candidates: [],
    };
  }

  const ranked = await Promise.all(
    collectedPartners.slice(0, 10).map(async ({ partner, ring }) => {
      const pCoords = partner.currentLocation?.coordinates;
      const route = pCoords
        ? await getRoadRouteEstimate(
            { lat: pCoords[1], lng: pCoords[0] },
            { lat: storeLat, lng: storeLng }
          )
        : {
            distanceKm: 1.5,
            durationMins: 6,
            polyline: [],
            source: "ESTIMATED_ROAD" as const,
          };

      const score =
        route.durationMins * 100 +
        route.distanceKm * 15 +
        (partner.activeDeliveryCount ?? 0) * 80 -
        (partner.ratingAverage ?? 0) * 10 +
        ring * 8;

      return {
        partner,
        pickupDistanceKm: route.distanceKm,
        roadDurationMins: route.durationMins,
        routeSource: route.source,
        h3RingDistance: ring,
        score,
      } satisfies RankedH3Candidate;
    })
  );

  ranked.sort((a, b) => a.score - b.score);

  return {
    storeH3CellId,
    h3Resolution,
    storeCellDisabled: false,
    highestRingSearched,
    searchedCellsCount,
    candidates: ranked,
  };
}

export const PARTNER_DISPATCHABLE_STATUSES = ["ASSIGNED", "PREPARING", "READY_FOR_PICKUP"] as const;

export function isPartnerDispatchableStatus(status: string): boolean {
  return (PARTNER_DISPATCHABLE_STATUSES as readonly string[]).includes(status);
}

export async function dispatchDeliveryPartnerForOrder(orderId: ObjectId): Promise<{
  dispatched: boolean;
  offerId?: string;
  reason?: string;
}> {
  const db = await getDatabase();
  await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);

  const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
  const storesCol = db.collection<StoreDocument>(PHASE3_COLLECTIONS.STORES);
  const offersCol = db.collection<DeliveryOfferDocument>(DELIVERY_COLLECTIONS.DELIVERY_OFFERS);

  const order = await ordersCol.findOne({ _id: orderId });
  if (!order || !order.storeId || !order.vendorId) {
    return { dispatched: false, reason: "Order or store not found" };
  }

  // Dispatch once vendor has accepted (ASSIGNED / PREPARING / READY_FOR_PICKUP) and no partner assigned yet
  if (!isPartnerDispatchableStatus(order.status) || order.partnerId) {
    return { dispatched: false, reason: `Order status ${order.status} is not eligible` };
  }

  const now = new Date();
  const activeOffer = await offersCol.findOne({
    orderId,
    status: "OFFERED",
    expiresAt: { $gt: now },
  });
  if (activeOffer) {
    return { dispatched: true, offerId: activeOffer._id!.toHexString() };
  }

  const [store, existingOffers, settings] = await Promise.all([
    storesCol.findOne({ _id: order.storeId }),
    offersCol.find({ orderId }).toArray(),
    getDispatchSettings(),
  ]);

  if (!store) {
    return { dispatched: false, reason: "Pickup store not found" };
  }

  if (existingOffers.length >= settings.maxOfferAttempts) {
    const storeH3CellId = coordsToH3Index(
      store.location.coordinates[1],
      store.location.coordinates[0],
      settings.h3Resolution || DEFAULT_DISPATCH_H3_RESOLUTION
    );
    await Promise.all([
      ordersCol.updateOne(
        {
          _id: orderId,
          status: { $in: [...PARTNER_DISPATCHABLE_STATUSES] },
          partnerId: { $exists: false },
        },
        { $set: { deliveryDispatchStatus: "FAILED", updatedAt: now } }
      ),
      db.collection<DeliveryDispatchAttemptDocument>(DELIVERY_COLLECTIONS.DELIVERY_DISPATCH_ATTEMPTS).insertOne({
        orderId,
        orderNumber: order.orderNumber,
        storeId: store._id!,
        storeH3CellId,
        h3Resolution: settings.h3Resolution || DEFAULT_DISPATCH_H3_RESOLUTION,
        ring: settings.maxH3Rings ?? 5,
        searchedCellsCount: 0,
        eligiblePartnerIds: [],
        selectedPartnerIds: [],
        status: "ESCALATED",
        createdAt: now,
      }),
      recordOrderEvent({
        orderId,
        actorRole: "SYSTEM",
        eventType: "DISPATCH_ESCALATED",
        message: "Maximum H3 hexagonal dispatch attempts reached without acceptance. Escalated to Admin.",
      }),
    ]);
    return { dispatched: false, reason: "Max offer attempts exhausted" };
  }

  const h3Resolution = settings.h3Resolution || DEFAULT_DISPATCH_H3_RESOLUTION;
  const storeH3CellId = coordsToH3Index(
    store.location.coordinates[1],
    store.location.coordinates[0],
    h3Resolution
  );
  const customerH3CellId = coordsToH3Index(
    order.deliveryAddress.location.coordinates[1],
    order.deliveryAddress.location.coordinates[0],
    h3Resolution
  );

  if (order.storeH3CellId !== storeH3CellId || order.customerH3CellId !== customerH3CellId) {
    await ordersCol.updateOne(
      { _id: orderId },
      { $set: { storeH3CellId, customerH3CellId, updatedAt: now } }
    );
  }

  await recordOrderEvent({
    orderId,
    actorRole: "SYSTEM",
    eventType: "H3_CELL_SEARCH_STARTED",
    message: `Searching H3 hex cell ${storeH3CellId} (res ${h3Resolution}) and concentric rings up to ${settings.maxH3Rings ?? 5}.`,
    metadata: { storeH3CellId, h3Resolution, maxH3Rings: settings.maxH3Rings ?? 5 },
  });

  const attemptedPartnerIds = existingOffers.map((o) => o.partnerId);
  const discovery = await findEligiblePartnersForOrder(store, attemptedPartnerIds, settings);

  const dispatchAttemptsCol = db.collection<DeliveryDispatchAttemptDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_DISPATCH_ATTEMPTS
  );

  if (discovery.storeCellDisabled || discovery.candidates.length === 0) {
    await Promise.all([
      ordersCol.updateOne(
        {
          _id: orderId,
          status: { $in: [...PARTNER_DISPATCHABLE_STATUSES] },
          partnerId: { $exists: false },
        },
        {
          $set: {
            deliveryDispatchStatus: discovery.storeCellDisabled ? "FAILED" : "SEARCHING",
            updatedAt: now,
          },
        }
      ),
      dispatchAttemptsCol.insertOne({
        orderId,
        orderNumber: order.orderNumber,
        storeId: store._id!,
        storeH3CellId: discovery.storeH3CellId,
        h3Resolution: discovery.h3Resolution,
        ring: discovery.highestRingSearched,
        searchedCellsCount: discovery.searchedCellsCount,
        eligiblePartnerIds: [],
        selectedPartnerIds: [],
        status: discovery.storeCellDisabled ? "ESCALATED" : "NO_CANDIDATES",
        createdAt: now,
      }),
      recordOrderEvent({
        orderId,
        actorRole: "SYSTEM",
        eventType: discovery.storeCellDisabled ? "DISPATCH_ESCALATED" : "DELIVERY_PARTNER_SEARCHING",
        message: discovery.storeCellDisabled
          ? `Store H3 cell ${discovery.storeH3CellId} is disabled. Escalated to Admin.`
          : `Searched ${discovery.searchedCellsCount} H3 cells up to ring ${discovery.highestRingSearched}; no online riders available yet.`,
      }),
    ]);
    return {
      dispatched: false,
      reason: discovery.storeCellDisabled
        ? "Pickup H3 cell is disabled"
        : "No eligible online partners in nearby H3 cells",
    };
  }

  const dropRoute = await getRoadRouteEstimate(
    { lat: store.location.coordinates[1], lng: store.location.coordinates[0] },
    {
      lat: order.deliveryAddress.location.coordinates[1],
      lng: order.deliveryAddress.location.coordinates[0],
    }
  );
  const dropDistanceKm = dropRoute.distanceKm;

  const remainingOfferSlots = Math.max(1, settings.maxOfferAttempts - existingOffers.length);
  const batchSize = Math.min(
    remainingOfferSlots,
    Math.max(1, Math.min(3, settings.offerBatchSize ?? 3)),
    discovery.candidates.length
  );
  const selectedBatch = discovery.candidates.slice(0, batchSize);
  const expiresAt = new Date(now.getTime() + settings.offerExpirySec * 1000);
  const createdOfferIds: ObjectId[] = [];

  for (let i = 0; i < selectedBatch.length; i += 1) {
    const chosen = selectedBatch[i];
    const estimatedDurationMins = chosen.roadDurationMins + dropRoute.durationMins;
    const earning = calculateDeliveryEarning({
      pickupDistanceKm: chosen.pickupDistanceKm,
      dropDistanceKm,
      basePayAmount: settings.basePayAmount,
      perKmRate: settings.perKmRate,
      baseDistanceKm: settings.baseDistanceKm,
    });

    const offerId = new ObjectId();
    const attemptNumber = existingOffers.length + i + 1;

    const offerDoc: DeliveryOfferDocument = {
      _id: offerId,
      orderId,
      orderNumber: order.orderNumber,
      partnerId: chosen.partner._id!,
      storeId: store._id!,
      vendorId: order.vendorId,
      storeH3CellId: discovery.storeH3CellId,
      partnerH3CellId: chosen.partner.h3CellId,
      h3Resolution: discovery.h3Resolution,
      h3RingDistance: chosen.h3RingDistance,
      routeSource: chosen.routeSource,
      status: "OFFERED",
      attemptNumber,
      pickupDistanceKm: chosen.pickupDistanceKm,
      dropDistanceKm,
      estimatedDurationMins,
      estimatedEarnings: earning.totalEarning,
      offeredAt: now,
      expiresAt,
    };

    await offersCol.insertOne(offerDoc);
    createdOfferIds.push(offerId);

    await Promise.all([
      recordOrderEvent({
        orderId,
        actorRole: "SYSTEM",
        eventType: "PARTNER_OFFER_CREATED",
        message: `Sent delivery offer #${attemptNumber} in H3 ring ${chosen.h3RingDistance} (${chosen.pickupDistanceKm.toFixed(1)} km road distance, ~${chosen.roadDurationMins} min pickup).`,
        metadata: {
          partnerId: chosen.partner._id!.toHexString(),
          offerId: offerId.toHexString(),
          storeH3CellId: discovery.storeH3CellId,
          partnerH3CellId: chosen.partner.h3CellId,
          h3RingDistance: chosen.h3RingDistance,
          estimatedEarnings: earning.totalEarning,
        },
      }),
      createNotification({
        recipientId: chosen.partner.userId,
        recipientRole: USER_ROLES.DELIVERY_PARTNER,
        type: "NEW_DELIVERY_OFFER",
        title: `New Delivery Request • ₹${earning.totalEarning}`,
        message: `${store.storeName} (${chosen.pickupDistanceKm.toFixed(1)} km, ~${chosen.roadDurationMins}m) → ${order.deliveryAddress.city} (${dropDistanceKm.toFixed(1)} km)`,
        orderId,
        offerId,
      }),
    ]);
  }

  await Promise.all([
    ordersCol.updateOne(
      {
        _id: orderId,
        status: { $in: [...PARTNER_DISPATCHABLE_STATUSES] },
        partnerId: { $exists: false },
      },
      { $set: { deliveryDispatchStatus: "OFFERED", updatedAt: now } }
    ),
    dispatchAttemptsCol.insertOne({
      orderId,
      orderNumber: order.orderNumber,
      storeId: store._id!,
      storeH3CellId: discovery.storeH3CellId,
      h3Resolution: discovery.h3Resolution,
      ring: Math.max(...selectedBatch.map((c) => c.h3RingDistance)),
      searchedCellsCount: discovery.searchedCellsCount,
      eligiblePartnerIds: discovery.candidates.map((c) => c.partner._id!),
      selectedPartnerIds: selectedBatch.map((c) => c.partner._id!),
      status: "OFFERED",
      createdAt: now,
    }),
  ]);

  return { dispatched: true, offerId: createdOfferIds[0].toHexString() };
}

let lastPartnerOfferSweepAt = 0;

export async function expireStaleDeliveryOffers(force = false): Promise<number> {
  const nowMs = Date.now();
  if (!force && nowMs - lastPartnerOfferSweepAt < 3000) {
    return 0;
  }
  lastPartnerOfferSweepAt = nowMs;

  const db = await getDatabase();
  await ensureDeliveryIndexes(db);
  const offersCol = db.collection<DeliveryOfferDocument>(DELIVERY_COLLECTIONS.DELIVERY_OFFERS);
  const partnersCol = db.collection<DeliveryPartnerDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
  );

  const now = new Date();
  const stale = await offersCol
    .find({ status: "OFFERED", expiresAt: { $lte: now } })
    .limit(50)
    .toArray();

  let expiredCount = 0;
  for (const offer of stale) {
    const updated = await offersCol.findOneAndUpdate(
      { _id: offer._id, status: "OFFERED", expiresAt: { $lte: now } },
      { $set: { status: "EXPIRED", respondedAt: now } },
      { returnDocument: "after" }
    );
    if (!updated) continue;
    expiredCount += 1;

    const partner = await partnersCol.findOne({ _id: offer.partnerId });
    await Promise.all([
      recordOrderEvent({
        orderId: offer.orderId,
        actorRole: "SYSTEM",
        eventType: "DELIVERY_OFFER_EXPIRED",
        message: `Delivery offer #${offer.attemptNumber} expired without partner response.`,
        metadata: { partnerId: offer.partnerId.toHexString() },
      }),
      partner
        ? createNotification({
            recipientId: partner.userId,
            recipientRole: USER_ROLES.DELIVERY_PARTNER,
            type: "DELIVERY_OFFER_EXPIRED",
            title: `Offer Missed (${offer.orderNumber})`,
            message: "A delivery request expired before you responded.",
            orderId: offer.orderId,
            offerId: offer._id,
          })
        : Promise.resolve(),
    ]);

    await dispatchDeliveryPartnerForOrder(offer.orderId);
  }

  return expiredCount;
}

export async function listActiveOffersForPartner(
  partnerId: ObjectId
): Promise<DeliveryOfferDTO[]> {
  await expireStaleDeliveryOffers();
  const db = await getDatabase();
  await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);

  const offersCol = db.collection<DeliveryOfferDocument>(DELIVERY_COLLECTIONS.DELIVERY_OFFERS);
  const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
  const storesCol = db.collection<StoreDocument>(PHASE3_COLLECTIONS.STORES);

  const now = new Date();
  const offers = await offersCol
    .find({
      partnerId,
      status: "OFFERED",
      expiresAt: { $gt: now },
    })
    .sort({ offeredAt: -1 })
    .limit(10)
    .toArray();

  if (offers.length === 0) return [];

  const orderIds = offers.map((o) => o.orderId);
  const storeIds = offers.map((o) => o.storeId);
  const [orders, stores] = await Promise.all([
    ordersCol.find({ _id: { $in: orderIds } }).toArray(),
    storesCol.find({ _id: { $in: storeIds } }).toArray(),
  ]);

  const orderMap = new Map(orders.map((o) => [o._id!.toHexString(), o]));
  const storeMap = new Map(stores.map((s) => [s._id!.toHexString(), s]));

  return offers
    .map((offer) => {
      const ord = orderMap.get(offer.orderId.toHexString());
      if (!ord || !isPartnerDispatchableStatus(ord.status) || ord.partnerId) return null;
      const store = storeMap.get(offer.storeId.toHexString());
      return toDeliveryOfferDTO(offer, ord, store);
    })
    .filter((item): item is DeliveryOfferDTO => item !== null);
}

export async function acceptDeliveryOffer(input: {
  offerId: ObjectId;
  partner: DeliveryPartnerDocument;
  meta: { ip?: string; userAgent?: string };
}): Promise<DeliveryAssignmentDTO> {
  if (input.partner.approvalStatus !== "APPROVED") {
    throw new ApiError("FORBIDDEN", "Partner account is not approved for deliveries.", 403);
  }

  await expireStaleDeliveryOffers();

  const db = await getDatabase();
  await Promise.all([ensureDeliveryIndexes(db), ensurePhase3Indexes(db)]);

  const offersCol = db.collection<DeliveryOfferDocument>(DELIVERY_COLLECTIONS.DELIVERY_OFFERS);
  const partnersCol = db.collection<DeliveryPartnerDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_PARTNERS
  );
  const ordersCol = db.collection<OrderDocument>(PHASE3_COLLECTIONS.ORDERS);
  const assignmentsCol = db.collection<DeliveryAssignmentDocument>(
    DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS
  );
  const storesCol = db.collection<StoreDocument>(PHASE3_COLLECTIONS.STORES);

  const existingAssignment = await assignmentsCol.findOne({
    partnerId: input.partner._id!,
    orderId: (await offersCol.findOne({ _id: input.offerId }))?.orderId ?? new ObjectId(),
  });
  if (existingAssignment) {
    const [ord, st] = await Promise.all([
      ordersCol.findOne({ _id: existingAssignment.orderId }),
      storesCol.findOne({ _id: existingAssignment.storeId }),
    ]);
    if (ord) return toDeliveryAssignmentDTO(existingAssignment, ord, st);
  }

  const now = new Date();
  const claimedOffer = await offersCol.findOneAndUpdate(
    {
      _id: input.offerId,
      partnerId: input.partner._id!,
      status: "OFFERED",
      expiresAt: { $gt: now },
    },
    { $set: { status: "ACCEPTED", respondedAt: now } },
    { returnDocument: "after" }
  );

  if (!claimedOffer) {
    throw new ApiError(
      "CONFLICT",
      "This delivery offer has expired, been declined, or was already claimed.",
      409
    );
  }

  const reservedPartner = await partnersCol.findOneAndUpdate(
    {
      _id: input.partner._id!,
      approvalStatus: "APPROVED",
      $expr: { $lt: ["$activeDeliveryCount", "$maxConcurrentDeliveries"] },
    },
    { $inc: { activeDeliveryCount: 1 }, $set: { updatedAt: now } },
    { returnDocument: "after" }
  );

  if (!reservedPartner) {
    await offersCol.updateOne(
      { _id: claimedOffer._id },
      { $set: { status: "REJECTED", rejectionReason: "Active delivery capacity reached" } }
    );
    throw new ApiError(
      "CONFLICT",
      "You have reached your active delivery capacity limit.",
      409
    );
  }
  invalidatePartnerCache(input.partner.userId.toHexString());

  const existingOrder = await ordersCol.findOne({ _id: claimedOffer.orderId });
  if (!existingOrder || !isPartnerDispatchableStatus(existingOrder.status) || existingOrder.partnerId) {
    await Promise.all([
      partnersCol.updateOne(
        { _id: input.partner._id!, activeDeliveryCount: { $gt: 0 } },
        { $inc: { activeDeliveryCount: -1 } }
      ),
      offersCol.updateOne(
        { _id: claimedOffer._id },
        { $set: { status: "SUPERSEDED", respondedAt: now } }
      ),
    ]);
    invalidatePartnerCache(input.partner.userId.toHexString());
    if (!existingOrder) {
      throw new ApiError("NOT_FOUND", "Order not found.", 404);
    }
    throw new ApiError("CONFLICT", "Order was already assigned or cancelled.", 409);
  }

  assertValidOrderTransition(existingOrder.status, "ASSIGNED_TO_PARTNER", "SYSTEM", false);
  assertValidOrderTransition(
    "ASSIGNED_TO_PARTNER",
    "PARTNER_ACCEPTED",
    USER_ROLES.DELIVERY_PARTNER,
    true
  );

  const assignmentId = new ObjectId();
  const shouldKeepVendorPrepStatus =
    existingOrder.status === "ASSIGNED" || existingOrder.status === "PREPARING";
  const assignedOrder = await ordersCol.findOneAndUpdate(
    {
      _id: claimedOffer.orderId,
      status: { $in: [...PARTNER_DISPATCHABLE_STATUSES] },
      partnerId: { $exists: false },
    },
    {
      $set: {
        ...(shouldKeepVendorPrepStatus ? {} : { status: "PARTNER_ACCEPTED" }),
        deliveryDispatchStatus: "ASSIGNED",
        partnerId: input.partner._id!,
        partnerName: input.partner.fullName,
        partnerPhone: input.partner.phone,
        deliveryAssignmentId: assignmentId,
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );

  if (!assignedOrder) {
    await Promise.all([
      partnersCol.updateOne(
        { _id: input.partner._id!, activeDeliveryCount: { $gt: 0 } },
        { $inc: { activeDeliveryCount: -1 } }
      ),
      offersCol.updateOne(
        { _id: claimedOffer._id },
        { $set: { status: "SUPERSEDED", respondedAt: now } }
      ),
    ]);
    invalidatePartnerCache(input.partner.userId.toHexString());
    throw new ApiError("CONFLICT", "Order was already assigned or cancelled.", 409);
  }

  const assignmentDoc: DeliveryAssignmentDocument = {
    _id: assignmentId,
    orderId: assignedOrder._id!,
    orderNumber: assignedOrder.orderNumber,
    partnerId: input.partner._id!,
    storeId: claimedOffer.storeId,
    vendorId: claimedOffer.vendorId,
    storeH3CellId: claimedOffer.storeH3CellId ?? assignedOrder.storeH3CellId,
    customerH3CellId: assignedOrder.customerH3CellId,
    status: "PARTNER_ACCEPTED",
    pickupDistanceKm: claimedOffer.pickupDistanceKm,
    dropDistanceKm: claimedOffer.dropDistanceKm,
    estimatedEarnings: claimedOffer.estimatedEarnings,
    vendorPickupVerified: Boolean(assignedOrder.vendorPickupVerified),
    packageVerified: false,
    codCollected: false,
    assignedAt: now,
    acceptedAt: now,
    updatedAt: now,
  };

  const vendorDoc = await db
    .collection<VendorDocument>(PHASE3_COLLECTIONS.VENDORS)
    .findOne({ _id: claimedOffer.vendorId }, { projection: { userId: 1 } });

  await Promise.all([
    assignmentsCol.insertOne(assignmentDoc),
    ordersCol.updateOne(
      { _id: assignedOrder._id! },
      { $set: { status: "PARTNER_ACCEPTED", updatedAt: now } }
    ),
    offersCol.updateMany(
      {
        orderId: assignedOrder._id!,
        _id: { $ne: claimedOffer._id },
        status: "OFFERED",
      },
      { $set: { status: "SUPERSEDED", respondedAt: now } }
    ),
    recordOrderEvent({
      orderId: assignedOrder._id!,
      actorId: input.partner.userId,
      actorRole: USER_ROLES.DELIVERY_PARTNER,
      eventType: "PARTNER_ASSIGNED",
      message: `${input.partner.fullName} accepted the delivery and is heading to the store.`,
      metadata: {
        partnerId: input.partner._id!.toHexString(),
        storeH3CellId: claimedOffer.storeH3CellId,
      },
    }),
    createNotification({
      recipientId: assignedOrder.customerId,
      recipientRole: USER_ROLES.CUSTOMER,
      type: "ORDER_PARTNER_ASSIGNED",
      title: `Delivery Partner Assigned (${assignedOrder.orderNumber})`,
      message: `${input.partner.fullName} is on the way to pick up your fresh order.`,
      orderId: assignedOrder._id!,
    }),
    vendorDoc?.userId
      ? createNotification({
          recipientId: vendorDoc.userId,
          recipientRole: USER_ROLES.VENDOR,
          type: "ORDER_PARTNER_ASSIGNED",
          title: `Rider Assigned (${assignedOrder.orderNumber})`,
          message: `${input.partner.fullName} (${input.partner.phone}) accepted ${assignedOrder.orderNumber}. Verify Order ID upon arrival.`,
          orderId: assignedOrder._id!,
        })
      : Promise.resolve(),
    writePartnerAuditLog({
      actorId: input.partner.userId,
      actorRole: USER_ROLES.DELIVERY_PARTNER,
      action: "DELIVERY_OFFER_ACCEPTED",
      entityType: "delivery_offer",
      entityId: claimedOffer._id!.toHexString(),
      ip: input.meta.ip,
      userAgent: input.meta.userAgent,
      metadata: {
        orderId: assignedOrder._id!.toHexString(),
        orderNumber: assignedOrder.orderNumber,
      },
    }),
  ]);

  const syncedAssignment: DeliveryAssignmentDocument = {
    ...assignmentDoc,
    status: "PARTNER_ACCEPTED",
  };
  const syncedOrder: OrderDocument = {
    ...assignedOrder,
    status: "PARTNER_ACCEPTED",
  };

  const store = await storesCol.findOne({ _id: claimedOffer.storeId });
  return toDeliveryAssignmentDTO(syncedAssignment, syncedOrder, store);
}

export async function rejectDeliveryOffer(input: {
  offerId: ObjectId;
  partner: DeliveryPartnerDocument;
  reason: string;
  meta: { ip?: string; userAgent?: string };
}): Promise<void> {
  const db = await getDatabase();
  await ensureDeliveryIndexes(db);
  const offersCol = db.collection<DeliveryOfferDocument>(DELIVERY_COLLECTIONS.DELIVERY_OFFERS);
  const now = new Date();

  const rejected = await offersCol.findOneAndUpdate(
    {
      _id: input.offerId,
      partnerId: input.partner._id!,
      status: "OFFERED",
    },
    {
      $set: {
        status: "REJECTED",
        respondedAt: now,
        rejectionReason: input.reason,
      },
    },
    { returnDocument: "after" }
  );

  if (!rejected) {
    throw new ApiError("CONFLICT", "Delivery offer is no longer pending.", 409);
  }

  await Promise.all([
    recordOrderEvent({
      orderId: rejected.orderId,
      actorId: input.partner.userId,
      actorRole: USER_ROLES.DELIVERY_PARTNER,
      eventType: "DELIVERY_OFFER_REJECTED",
      message: `Delivery offer #${rejected.attemptNumber} declined: ${input.reason}`,
    }),
    writePartnerAuditLog({
      actorId: input.partner.userId,
      actorRole: USER_ROLES.DELIVERY_PARTNER,
      action: "DELIVERY_OFFER_REJECTED",
      entityType: "delivery_offer",
      entityId: rejected._id!.toHexString(),
      ip: input.meta.ip,
      userAgent: input.meta.userAgent,
      metadata: { orderId: rejected.orderId.toHexString(), reason: input.reason },
    }),
  ]);

  await dispatchDeliveryPartnerForOrder(rejected.orderId);
}
