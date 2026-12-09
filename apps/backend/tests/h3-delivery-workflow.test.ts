import test from "node:test";
import assert from "node:assert/strict";
import dns from "node:dns";
import { ObjectId } from "mongodb";
import { USER_ROLES } from "@x-chicken/shared";

try {
  process.loadEnvFile(".env.local");
} catch {
  // Use ambient environment when .env.local is absent
}

if (process.env.MONGODB_URI?.startsWith("mongodb+srv://")) {
  const servers = dns.getServers();
  if (servers.length === 0 || servers.every((s) => s === "127.0.0.1" || s === "::1")) {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
  }
}

import { getDatabase, getMongoClient } from "@/database/client";
import { COLLECTIONS } from "@/database/collections";
import { DELIVERY_COLLECTIONS } from "@/database/deliveryCollections";
import { PHASE3_COLLECTIONS } from "@/database/phase3Collections";
import { createSession, COOKIE_NAMES } from "@/modules/auth/session";
import {
  computeH3GridDistance,
  coordsToH3Index,
  DEFAULT_ANALYTICS_H3_RESOLUTION,
  DEFAULT_DISPATCH_H3_RESOLUTION,
  getAnalyticsParentCell,
  getH3CellGeometry,
  getH3ResolutionMetrics,
  getH3RingShells,
} from "@/modules/delivery/h3Service";
import {
  toDeliveryAssignmentDTO,
  toDeliveryOfferDTO,
} from "@/modules/delivery/partnerMetrics";
import { isPlausibleLocationTransition } from "@/modules/delivery/partnerService";
import { buildEstimatedRoadFallback } from "@/modules/delivery/routingService";
import { GET as getPartnerDashboard } from "@/app/api/v1/delivery/partner/dashboard/route";
import { PATCH as patchAvailability } from "@/app/api/v1/delivery/partner/availability/route";
import { POST as postPartnerLocation } from "@/app/api/v1/delivery/partner/location/route";
import { GET as getPartnerOffers } from "@/app/api/v1/delivery/partner/offers/route";
import { POST as postAcceptOffer } from "@/app/api/v1/delivery/partner/offers/[id]/accept/route";
import { GET as getPartnerRoute } from "@/app/api/v1/delivery/partner/route/route";
import { PATCH as patchPartnerOrderStatus } from "@/app/api/v1/delivery/partner/orders/[id]/status/route";
import { POST as postPartnerRelease } from "@/app/api/v1/delivery/partner/orders/[id]/release/route";
import { GET as getVendorOrders } from "@/app/api/v1/vendor/orders/route";
import { PATCH as patchVendorOrderStatus } from "@/app/api/v1/vendor/orders/[id]/status/route";
import { POST as postVendorVerifyPickup } from "@/app/api/v1/vendor/orders/[id]/verify-pickup/route";
import { GET as getCustomerOrderDetail } from "@/app/api/v1/orders/[id]/route";

test("H3 geospatial helpers generate dual-resolution indexes, concentric rings, and 6-vertex polygons", () => {
  const lat = 17.4435;
  const lng = 78.3772;
  const dispatchCell = coordsToH3Index(lat, lng, DEFAULT_DISPATCH_H3_RESOLUTION);
  const analyticsCell = getAnalyticsParentCell(dispatchCell, DEFAULT_ANALYTICS_H3_RESOLUTION);

  assert.equal(dispatchCell.length, 15);
  assert.equal(analyticsCell.length, 15);
  assert.notEqual(dispatchCell, analyticsCell);

  const shells = getH3RingShells(dispatchCell, 2);
  assert.equal(shells.length, 3);
  assert.equal(shells[0].ring, 0);
  assert.equal(shells[0].cells.length, 1);
  assert.equal(shells[1].ring, 1);
  assert.equal(shells[1].cells.length, 6);
  assert.equal(shells[2].ring, 2);
  assert.equal(shells[2].cells.length, 12);

  assert.equal(computeH3GridDistance(dispatchCell, shells[1].cells[0]), 1);
  assert.equal(computeH3GridDistance(dispatchCell, shells[2].cells[0]), 2);

  const geom = getH3CellGeometry(dispatchCell);
  assert.equal(geom.boundary.length, 6);
  const metrics = getH3ResolutionMetrics(DEFAULT_DISPATCH_H3_RESOLUTION);
  assert.ok(metrics.avgEdgeLengthKm > 0.3 && metrics.avgAreaKm2 > 0.5);
});

test("Road route fallback applies detour factor and GPS jump validator rejects impossible speeds", () => {
  const route = buildEstimatedRoadFallback(
    { lat: 17.4435, lng: 78.3772 },
    { lat: 17.456, lng: 78.391 }
  );
  assert.equal(route.source, "ESTIMATED_ROAD");
  assert.ok(route.distanceKm > 1.8);
  assert.ok(route.durationMins >= 5);
  assert.ok(route.polyline.length >= 2);

  const baseTime = new Date("2026-12-07T07:00:00.000Z");
  // Plausible urban scooter movement (~300m in 30s)
  assert.equal(
    isPlausibleLocationTransition(
      [78.3772, 17.4435],
      baseTime,
      17.446,
      78.379,
      new Date(baseTime.getTime() + 30_000)
    ),
    true
  );

  // Implausible 25 km teleport in 10 seconds
  assert.equal(
    isPlausibleLocationTransition(
      [78.3772, 17.4435],
      baseTime,
      17.65,
      78.55,
      new Date(baseTime.getTime() + 10_000)
    ),
    false
  );
});

test("Pre-pickup DTO redaction masks customer address, phone, and coordinates until PICKED_UP", () => {
  const now = new Date();
  const baseOrder = {
    _id: new ObjectId(),
    orderNumber: "XC-PRIV-1001",
    idempotencyKey: "idem-priv",
    customerId: new ObjectId(),
    customerName: "Ananya Rao",
    customerPhone: "9876543210",
    storeH3CellId: "8860a259bdfffff",
    status: "PARTNER_ACCEPTED" as const,
    dispatchStatus: "ASSIGNED" as const,
    items: [],
    subtotal: 320,
    deliveryFee: 0,
    discount: 0,
    totalAmount: 320,
    paymentMethod: "COD" as const,
    deliveryAddress: {
      label: "Home",
      recipientName: "Ananya Rao",
      phone: "9876543210",
      addressLine: "Flat 402 Secret Villa, Road 12",
      landmark: "Opposite Park",
      city: "Hyderabad",
      pincode: "500081",
      location: { type: "Point" as const, coordinates: [78.388, 17.448] as [number, number] },
    },
    createdAt: now,
    updatedAt: now,
  };

  const offerDto = toDeliveryOfferDTO(
    {
      _id: new ObjectId(),
      orderId: baseOrder._id,
      orderNumber: baseOrder.orderNumber,
      partnerId: new ObjectId(),
      storeId: new ObjectId(),
      vendorId: new ObjectId(),
      status: "OFFERED",
      attemptNumber: 1,
      pickupDistanceKm: 1.2,
      dropDistanceKm: 2.1,
      estimatedDurationMins: 18,
      estimatedEarnings: 42,
      offeredAt: now,
      expiresAt: new Date(now.getTime() + 45_000),
    },
    baseOrder,
    null
  );
  assert.equal("customerCoordinates" in offerDto, false);
  assert.equal(offerDto.customerDropArea, "Hyderabad - 500081");

  const baseAssign = {
    _id: new ObjectId(),
    orderId: baseOrder._id,
    orderNumber: baseOrder.orderNumber,
    partnerId: new ObjectId(),
    storeId: new ObjectId(),
    vendorId: new ObjectId(),
    status: "PARTNER_ACCEPTED" as const,
    pickupDistanceKm: 1.2,
    dropDistanceKm: 2.1,
    estimatedEarnings: 42,
    packageVerified: false,
    codCollected: false,
    assignedAt: now,
    updatedAt: now,
  };

  const prePickupDto = toDeliveryAssignmentDTO(baseAssign, baseOrder, null);
  assert.equal(prePickupDto.customerLocationRevealed, false);
  assert.equal(prePickupDto.customerCoordinates, undefined);
  assert.equal(prePickupDto.customerPhone, "");
  assert.ok(!prePickupDto.customerAddressLine.includes("Secret Villa"));

  const postPickupDto = toDeliveryAssignmentDTO(
    { ...baseAssign, status: "PICKED_UP" },
    { ...baseOrder, status: "PICKED_UP" },
    null
  );
  assert.equal(postPickupDto.customerLocationRevealed, true);
  assert.deepEqual(postPickupDto.customerCoordinates, { lat: 17.448, lng: 78.388 });
  assert.equal(postPickupDto.customerPhone, "9876543210");
  assert.equal(postPickupDto.customerAddressLine, "Flat 402 Secret Villa, Road 12");
});

test("New partner routing/release and vendor pickup verification endpoints enforce auth and CSRF", async () => {
  const ctx = { params: Promise.resolve({ id: new ObjectId().toHexString() }) };
  assert.equal(
    (await getPartnerRoute(new Request("http://localhost:4000/api/v1/delivery/partner/route"))).status,
    401
  );

  const crossHeaders = {
    origin: "https://evil.example.com",
    "sec-fetch-site": "cross-site",
    "content-type": "application/json",
  };
  assert.equal(
    (
      await postPartnerRelease(
        new Request("http://localhost:4000/api/v1/delivery/partner/orders/1/release", {
          method: "POST",
          headers: crossHeaders,
        }),
        ctx
      )
    ).status,
    403
  );
  assert.equal(
    (
      await postVendorVerifyPickup(
        new Request("http://localhost:4000/api/v1/vendor/orders/1/verify-pickup", {
          method: "POST",
          headers: crossHeaders,
        }),
        ctx
      )
    ).status,
    403
  );
});

test(
  "E2E Live MongoDB Workflow: H3 ring discovery, concurrent offer race, vendor handover verification, privacy unlock & OTP completion",
  { skip: !process.env.MONGODB_URI },
  async () => {
    const db = await getDatabase();
    const runTag = `h3e2e_${Date.now()}`;
    const now = new Date();

    // Coords around Madhapur, Hyderabad (store in Ring 0, partners in neighbouring Ring 1 cell)
    const storeLat = 17.4435;
    const storeLng = 78.3772;
    const storeCell = coordsToH3Index(storeLat, storeLng, DEFAULT_DISPATCH_H3_RESOLUTION);
    const ring1Cells = getH3RingShells(storeCell, 1)[1].cells;
    const partnerACoords = getH3CellGeometry(ring1Cells[0]).center;
    const partnerBCoords = getH3CellGeometry(ring1Cells[1]).center;

    const customerUserId = new ObjectId();
    const vendorUserId = new ObjectId();
    const partnerAUserId = new ObjectId();
    const partnerBUserId = new ObjectId();
    const vendorId = new ObjectId();
    const storeId = new ObjectId();
    const partnerAId = new ObjectId();
    const partnerBId = new ObjectId();
    const orderId = new ObjectId();
    const orderNumber = `XC-H3-${String(Date.now()).slice(-6)}`;

    const cleanupIds = async () => {
      await Promise.all([
        db.collection(COLLECTIONS.USERS).deleteMany({
          _id: { $in: [customerUserId, vendorUserId, partnerAUserId, partnerBUserId] },
        }),
        db.collection(COLLECTIONS.SESSIONS).deleteMany({
          userId: { $in: [customerUserId, vendorUserId, partnerAUserId, partnerBUserId] },
        }),
        db.collection(PHASE3_COLLECTIONS.VENDORS).deleteMany({ _id: vendorId }),
        db.collection(PHASE3_COLLECTIONS.STORES).deleteMany({ _id: storeId }),
        db.collection(PHASE3_COLLECTIONS.ORDERS).deleteMany({ _id: orderId }),
        db.collection(PHASE3_COLLECTIONS.ORDER_EVENTS).deleteMany({ orderId }),
        db.collection(PHASE3_COLLECTIONS.NOTIFICATIONS).deleteMany({
          $or: [
            { orderId },
            { recipientId: { $in: [customerUserId, vendorUserId, partnerAUserId, partnerBUserId] } },
          ],
        }),
        db.collection(DELIVERY_COLLECTIONS.DELIVERY_PARTNERS).deleteMany({
          _id: { $in: [partnerAId, partnerBId] },
        }),
        db.collection(DELIVERY_COLLECTIONS.PARTNER_LOCATIONS).deleteMany({
          partnerId: { $in: [partnerAId, partnerBId] },
        }),
        db.collection(DELIVERY_COLLECTIONS.DELIVERY_OFFERS).deleteMany({ orderId }),
        db.collection(DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS).deleteMany({ orderId }),
        db.collection(DELIVERY_COLLECTIONS.DELIVERY_DISPATCH_ATTEMPTS).deleteMany({ orderId }),
        db.collection(DELIVERY_COLLECTIONS.PARTNER_WALLETS).deleteMany({
          partnerId: { $in: [partnerAId, partnerBId] },
        }),
        db.collection(DELIVERY_COLLECTIONS.WALLET_TRANSACTIONS).deleteMany({
          partnerId: { $in: [partnerAId, partnerBId] },
        }),
        db.collection(DELIVERY_COLLECTIONS.PARTNER_INCENTIVE_PROGRESS).deleteMany({
          partnerId: { $in: [partnerAId, partnerBId] },
        }),
        db.collection(DELIVERY_COLLECTIONS.PARTNER_AUDIT_LOGS).deleteMany({
          actorId: { $in: [vendorUserId, partnerAUserId, partnerBUserId] },
        }),
      ]);
    };

    try {
      await db.collection(COLLECTIONS.USERS).insertMany([
        {
          _id: customerUserId,
          email: `${runTag}.cust@example.com`,
          name: "Test Customer",
          phone: "9000000001",
          passwordHash: "hash",
          role: USER_ROLES.CUSTOMER,
          status: "ACTIVE",
          createdAt: now,
          updatedAt: now,
        },
        {
          _id: vendorUserId,
          email: `${runTag}.vend@example.com`,
          name: "Test Vendor",
          phone: "9000000002",
          passwordHash: "hash",
          role: USER_ROLES.VENDOR,
          status: "ACTIVE",
          createdAt: now,
          updatedAt: now,
        },
        {
          _id: partnerAUserId,
          email: `${runTag}.pa@example.com`,
          name: "Rider Alpha",
          phone: `91${String(Date.now()).slice(-8)}`,
          passwordHash: "hash",
          role: USER_ROLES.DELIVERY_PARTNER,
          status: "ACTIVE",
          createdAt: now,
          updatedAt: now,
        },
        {
          _id: partnerBUserId,
          email: `${runTag}.pb@example.com`,
          name: "Rider Beta",
          phone: `92${String(Date.now()).slice(-8)}`,
          passwordHash: "hash",
          role: USER_ROLES.DELIVERY_PARTNER,
          status: "ACTIVE",
          createdAt: now,
          updatedAt: now,
        },
      ]);

      await db.collection(PHASE3_COLLECTIONS.VENDORS).insertOne({
        _id: vendorId,
        userId: vendorUserId,
        ownerName: "Madhapur Owner",
        email: `${runTag}.vend@example.com`,
        phone: "9000000002",
        approvalStatus: "APPROVED",
        fssaiLicense: "12345678901234",
        createdAt: now,
        updatedAt: now,
      });

      await db.collection(PHASE3_COLLECTIONS.STORES).insertOne({
        _id: storeId,
        vendorId,
        storeName: "X-Chicken Madhapur E2E Hub",
        addressLine: "Plot 10 Hitec Road",
        city: "Hyderabad",
        pincode: "500081",
        location: { type: "Point", coordinates: [storeLng, storeLat] },
        serviceRadiusKm: 8,
        contactPhone: "9000000002",
        isOpen: true,
        isOnline: true,
        activeOrderCount: 1,
        maxConcurrentOrders: 20,
        openingTime: "07:00",
        closingTime: "23:00",
        autoAcceptTimeoutSec: 60,
        createdAt: now,
        updatedAt: now,
      });

      await db.collection(DELIVERY_COLLECTIONS.DELIVERY_PARTNERS).insertMany([
        {
          _id: partnerAId,
          userId: partnerAUserId,
          fullName: "Rider Alpha",
          phone: `91${String(Date.now()).slice(-8)}`,
          approvalStatus: "APPROVED",
          isOnline: false,
          todayOnlineMinutes: 0,
          activeDeliveryCount: 0,
          maxConcurrentDeliveries: 2,
          ratingAverage: 4.9,
          ratingCount: 10,
          totalDeliveries: 5,
          createdAt: now,
          updatedAt: now,
        },
        {
          _id: partnerBId,
          userId: partnerBUserId,
          fullName: "Rider Beta",
          phone: `92${String(Date.now()).slice(-8)}`,
          approvalStatus: "APPROVED",
          isOnline: false,
          todayOnlineMinutes: 0,
          activeDeliveryCount: 0,
          maxConcurrentDeliveries: 2,
          ratingAverage: 4.7,
          ratingCount: 8,
          totalDeliveries: 3,
          createdAt: now,
          updatedAt: now,
        },
      ]);

      await db.collection(PHASE3_COLLECTIONS.ORDERS).insertOne({
        _id: orderId,
        orderNumber,
        idempotencyKey: `idem-${runTag}`,
        customerId: customerUserId,
        customerName: "Test Customer",
        customerPhone: "9000000001",
        vendorId,
        storeId,
        storeName: "X-Chicken Madhapur E2E Hub",
        status: "PREPARING",
        dispatchStatus: "ASSIGNED",
        items: [
          {
            productId: "chicken-curry-cut",
            variantId: "500g",
            name: "Chicken Curry Cut",
            variantLabel: "500g",
            quantity: 1,
            unitPrice: 240,
            lineTotal: 240,
          },
        ],
        subtotal: 240,
        deliveryFee: 29,
        discount: 0,
        totalAmount: 269,
        paymentMethod: "COD",
        deliveryAddress: {
          label: "Home",
          recipientName: "Test Customer",
          phone: "9000000001",
          addressLine: "Flat 501 Secret Tower",
          landmark: "Near Cyber Gateway",
          city: "Hyderabad",
          pincode: "500081",
          location: { type: "Point", coordinates: [78.3845, 17.4478] },
        },
        createdAt: now,
        updatedAt: now,
      });

      const [custTok, vendTok, pATok, pBTok] = await Promise.all([
        createSession({ userId: customerUserId, role: USER_ROLES.CUSTOMER, scope: "CUSTOMER" }),
        createSession({ userId: vendorUserId, role: USER_ROLES.VENDOR, scope: "VENDOR" }),
        createSession({ userId: partnerAUserId, role: USER_ROLES.DELIVERY_PARTNER, scope: "PARTNER" }),
        createSession({ userId: partnerBUserId, role: USER_ROLES.DELIVERY_PARTNER, scope: "PARTNER" }),
      ]);

      const headersFor = (cookieName: string, token: string) => ({
        cookie: `${cookieName}=${token}`,
        origin: "http://localhost:3002",
        "content-type": "application/json",
      });

      // Step 1 & 2: Partners go online and update GPS with H3 cell indexing
      const onA = await patchAvailability(
        new Request("http://localhost:4000/api/v1/delivery/partner/availability", {
          method: "PATCH",
          headers: headersFor(COOKIE_NAMES.PARTNER, pATok),
          body: JSON.stringify({ isOnline: true, coordinates: partnerACoords, accuracyMeters: 15 }),
        })
      );
      assert.equal(onA.status, 200);

      const onB = await patchAvailability(
        new Request("http://localhost:4000/api/v1/delivery/partner/availability", {
          method: "PATCH",
          headers: headersFor(COOKIE_NAMES.PARTNER, pBTok),
          body: JSON.stringify({ isOnline: true, coordinates: partnerBCoords, accuracyMeters: 15 }),
        })
      );
      assert.equal(onB.status, 200);

      // Verify GPS location response includes H3 cell & impossible jump is rejected
      const locRes = await postPartnerLocation(
        new Request("http://localhost:4000/api/v1/delivery/partner/location", {
          method: "POST",
          headers: headersFor(COOKIE_NAMES.PARTNER, pATok),
          body: JSON.stringify({
            lat: partnerACoords.lat,
            lng: partnerACoords.lng,
            accuracyMeters: 12,
          }),
        })
      );
      const locBody = (await locRes.json()) as { ok: boolean; data: { location: { h3CellId: string } } };
      assert.equal(locRes.status, 200);
      assert.equal(locBody.data.location.h3CellId, ring1Cells[0]);

      const badJumpRes = await postPartnerLocation(
        new Request("http://localhost:4000/api/v1/delivery/partner/location", {
          method: "POST",
          headers: headersFor(COOKIE_NAMES.PARTNER, pATok),
          body: JSON.stringify({
            lat: partnerACoords.lat + 0.5,
            lng: partnerACoords.lng + 0.5,
            accuracyMeters: 12,
          }),
        })
      );
      assert.equal(badJumpRes.status, 400);

      // Step 3-5: Vendor marks order READY_FOR_PICKUP -> H3 dispatch discovers Ring-1 partners & creates offers
      const readyRes = await patchVendorOrderStatus(
        new Request(`http://localhost:4000/api/v1/vendor/orders/${orderId.toHexString()}/status`, {
          method: "PATCH",
          headers: headersFor(COOKIE_NAMES.VENDOR, vendTok),
          body: JSON.stringify({ status: "READY_FOR_PICKUP" }),
        }),
        { params: Promise.resolve({ id: orderId.toHexString() }) }
      );
      assert.equal(readyRes.status, 200);

      const dispatchAttempt = await db
        .collection(DELIVERY_COLLECTIONS.DELIVERY_DISPATCH_ATTEMPTS)
        .findOne({ orderId });
      assert.ok(dispatchAttempt);
      assert.equal(dispatchAttempt.storeH3CellId, storeCell);
      assert.ok(dispatchAttempt.ring >= 1);

      const [offersARes, offersBRes] = await Promise.all([
        getPartnerOffers(
          new Request("http://localhost:4000/api/v1/delivery/partner/offers", {
            headers: headersFor(COOKIE_NAMES.PARTNER, pATok),
          })
        ),
        getPartnerOffers(
          new Request("http://localhost:4000/api/v1/delivery/partner/offers", {
            headers: headersFor(COOKIE_NAMES.PARTNER, pBTok),
          })
        ),
      ]);
      const offersA = ((await offersARes.json()) as { data: { offers: Array<{ id: string; storeH3CellId?: string; h3RingDistance?: number }> } }).data.offers;
      const offersB = ((await offersBRes.json()) as { data: { offers: Array<{ id: string }> } }).data.offers;
      assert.equal(offersA.length, 1);
      assert.equal(offersA[0].storeH3CellId, storeCell);
      assert.equal(offersA[0].h3RingDistance, 1);
      assert.equal(offersB.length, 1);

      // Step 6: Concurrent acceptances — exactly one rider wins atomically
      const [accA, accB] = await Promise.all([
        postAcceptOffer(
          new Request(`http://localhost:4000/api/v1/delivery/partner/offers/${offersA[0].id}/accept`, {
            method: "POST",
            headers: headersFor(COOKIE_NAMES.PARTNER, pATok),
          }),
          { params: Promise.resolve({ id: offersA[0].id }) }
        ),
        postAcceptOffer(
          new Request(`http://localhost:4000/api/v1/delivery/partner/offers/${offersB[0].id}/accept`, {
            method: "POST",
            headers: headersFor(COOKIE_NAMES.PARTNER, pBTok),
          }),
          { params: Promise.resolve({ id: offersB[0].id }) }
        ),
      ]);
      const statuses = [accA.status, accB.status].sort();
      assert.deepEqual(statuses, [200, 409]);

      const winnerToken = accA.status === 200 ? pATok : pBTok;
      const winnerPayload = (await (accA.status === 200 ? accA : accB).json()) as {
        data: {
          assignment: {
            id: string;
            customerLocationRevealed: boolean;
            vendorPickupVerified: boolean;
            customerPhone: string;
            customerCoordinates?: unknown;
          };
        };
      };
      const assignmentId = winnerPayload.data.assignment.id;
      assert.equal(winnerPayload.data.assignment.customerLocationRevealed, false);
      assert.equal(winnerPayload.data.assignment.vendorPickupVerified, false);
      assert.equal(winnerPayload.data.assignment.customerPhone, "");
      assert.equal(winnerPayload.data.assignment.customerCoordinates, undefined);

      // Step 7-8: Vendor still sees order & partner cannot unlock customer route pre-pickup
      const vendorOrdRes = await getVendorOrders(
        new Request("http://localhost:4000/api/v1/vendor/orders", {
          headers: headersFor(COOKIE_NAMES.VENDOR, vendTok),
        })
      );
      const vendorOrdersBody = (await vendorOrdRes.json()) as {
        data: { activeOrders: Array<{ id: string; partnerName?: string }> };
      };
      const foundVendorOrder = vendorOrdersBody.data.activeOrders.find(
        (o) => o.id === orderId.toHexString()
      );
      assert.ok(foundVendorOrder);
      assert.ok(foundVendorOrder.partnerName);

      const storeRouteRes = await getPartnerRoute(
        new Request(
          `http://localhost:4000/api/v1/delivery/partner/route?assignmentId=${assignmentId}&target=STORE`,
          { headers: headersFor(COOKIE_NAMES.PARTNER, winnerToken) }
        )
      );
      assert.equal(storeRouteRes.status, 200, "storeRouteRes failed");

      const blockedCustRouteRes = await getPartnerRoute(
        new Request(
          `http://localhost:4000/api/v1/delivery/partner/route?assignmentId=${assignmentId}&target=CUSTOMER`,
          { headers: headersFor(COOKIE_NAMES.PARTNER, winnerToken) }
        )
      );
      assert.equal(blockedCustRouteRes.status, 403, "blockedCustRouteRes failed");

      // Step 9-11: Partner arrives at store; pickup blocked until vendor verifies exact Order ID
      const arrivedRes = await patchPartnerOrderStatus(
        new Request(`http://localhost:4000/api/v1/delivery/partner/orders/${assignmentId}/status`, {
          method: "PATCH",
          headers: headersFor(COOKIE_NAMES.PARTNER, winnerToken),
          body: JSON.stringify({ status: "ARRIVED_AT_STORE" }),
        }),
        { params: Promise.resolve({ id: assignmentId }) }
      );
      assert.equal(arrivedRes.status, 200, "arrivedRes failed");

      const unverifiedPickupRes = await patchPartnerOrderStatus(
        new Request(`http://localhost:4000/api/v1/delivery/partner/orders/${assignmentId}/status`, {
          method: "PATCH",
          headers: headersFor(COOKIE_NAMES.PARTNER, winnerToken),
          body: JSON.stringify({ status: "PICKED_UP", packageVerified: true }),
        }),
        { params: Promise.resolve({ id: assignmentId }) }
      );
      assert.equal(unverifiedPickupRes.status, 409, "unverifiedPickupRes failed");

      const wrongVerifyRes = await postVendorVerifyPickup(
        new Request(`http://localhost:4000/api/v1/vendor/orders/${orderId.toHexString()}/verify-pickup`, {
          method: "POST",
          headers: headersFor(COOKIE_NAMES.VENDOR, vendTok),
          body: JSON.stringify({ orderNumber: "XC-WRONG-999" }),
        }),
        { params: Promise.resolve({ id: orderId.toHexString() }) }
      );
      assert.equal(wrongVerifyRes.status, 400, "wrongVerifyRes failed");

      const verifyRes = await postVendorVerifyPickup(
        new Request(`http://localhost:4000/api/v1/vendor/orders/${orderId.toHexString()}/verify-pickup`, {
          method: "POST",
          headers: headersFor(COOKIE_NAMES.VENDOR, vendTok),
          body: JSON.stringify({ orderNumber }),
        }),
        { params: Promise.resolve({ id: orderId.toHexString() }) }
      );
      assert.equal(verifyRes.status, 200, "verifyRes failed");

      // Step 11-12: Partner confirms pickup -> Customer location unlocks + OTP generated
      const pickupRes = await patchPartnerOrderStatus(
        new Request(`http://localhost:4000/api/v1/delivery/partner/orders/${assignmentId}/status`, {
          method: "PATCH",
          headers: headersFor(COOKIE_NAMES.PARTNER, winnerToken),
          body: JSON.stringify({ status: "PICKED_UP", packageVerified: true }),
        }),
        { params: Promise.resolve({ id: assignmentId }) }
      );
      assert.equal(pickupRes.status, 200, "pickupRes failed");
      const pickedBody = (await pickupRes.json()) as {
        data: { assignment: { customerLocationRevealed: boolean; customerCoordinates?: { lat: number; lng: number } } };
      };
      assert.equal(pickedBody.data.assignment.customerLocationRevealed, true);
      assert.deepEqual(pickedBody.data.assignment.customerCoordinates, { lat: 17.4478, lng: 78.3845 });

      // Step 13: Customer route unlocked now
      const custRouteRes = await getPartnerRoute(
        new Request(
          `http://localhost:4000/api/v1/delivery/partner/route?assignmentId=${assignmentId}&target=CUSTOMER`,
          { headers: headersFor(COOKIE_NAMES.PARTNER, winnerToken) }
        )
      );
      assert.equal(custRouteRes.status, 200, "custRouteRes failed");

      // Customer live order endpoint exposes partnerLiveLocation
      const custOrderRes = await getCustomerOrderDetail(
        new Request(`http://localhost:4000/api/v1/orders/${orderId.toHexString()}`, {
          headers: headersFor(COOKIE_NAMES.CUSTOMER, custTok),
        }),
        { params: Promise.resolve({ id: orderId.toHexString() }) }
      );
      assert.equal(custOrderRes.status, 200, "custOrderRes failed");
      const custOrderJson = (await custOrderRes.json()) as {
        data: { partnerLiveLocation?: { lat: number; lng: number } };
      };
      assert.ok(custOrderJson.data.partnerLiveLocation);

      // Transition OUT_FOR_DELIVERY -> ARRIVED_AT_CUSTOMER
      const ofdRes = await patchPartnerOrderStatus(
        new Request(`http://localhost:4000/api/v1/delivery/partner/orders/${assignmentId}/status`, {
          method: "PATCH",
          headers: headersFor(COOKIE_NAMES.PARTNER, winnerToken),
          body: JSON.stringify({ status: "OUT_FOR_DELIVERY" }),
        }),
        { params: Promise.resolve({ id: assignmentId }) }
      );
      assert.equal(ofdRes.status, 200, "ofdRes failed");

      const arrivedCustRes = await patchPartnerOrderStatus(
        new Request(`http://localhost:4000/api/v1/delivery/partner/orders/${assignmentId}/status`, {
          method: "PATCH",
          headers: headersFor(COOKIE_NAMES.PARTNER, winnerToken),
          body: JSON.stringify({ status: "ARRIVED_AT_CUSTOMER" }),
        }),
        { params: Promise.resolve({ id: assignmentId }) }
      );
      assert.equal(arrivedCustRes.status, 200, "arrivedCustRes failed");

      // Extract plain 4-digit OTP delivered to customer notification
      const otpNotif = await db.collection(PHASE3_COLLECTIONS.NOTIFICATIONS).findOne({
        recipientId: customerUserId,
        orderId,
        type: "ORDER_PICKED_UP",
      });
      assert.ok(otpNotif);
      const otpMatch = String(otpNotif.message).match(/OTP is (\d{4})\b/);
      assert.ok(otpMatch, "Customer notification should contain 4-digit OTP");
      const plainOtp = otpMatch[1];

      // Step 14-16: Wrong OTP fails; valid OTP marks DELIVERED & credits earnings
      const wrongOtp = plainOtp === "0000" ? "1111" : "0000";
      const wrongOtpRes = await patchPartnerOrderStatus(
        new Request(`http://localhost:4000/api/v1/delivery/partner/orders/${assignmentId}/status`, {
          method: "PATCH",
          headers: headersFor(COOKIE_NAMES.PARTNER, winnerToken),
          body: JSON.stringify({
            status: "DELIVERED",
            deliveryOtp: wrongOtp,
            codCollected: true,
          }),
        }),
        { params: Promise.resolve({ id: assignmentId }) }
      );
      assert.equal(wrongOtpRes.status, 400);

      const deliverRes = await patchPartnerOrderStatus(
        new Request(`http://localhost:4000/api/v1/delivery/partner/orders/${assignmentId}/status`, {
          method: "PATCH",
          headers: headersFor(COOKIE_NAMES.PARTNER, winnerToken),
          body: JSON.stringify({
            status: "DELIVERED",
            deliveryOtp: plainOtp,
            codCollected: true,
          }),
        }),
        { params: Promise.resolve({ id: assignmentId }) }
      );
      assert.equal(deliverRes.status, 200, "deliverRes failed");
      const deliveredJson = (await deliverRes.json()) as {
        data: { earningsCredited: number; assignment: { status: string; codCollected: boolean } };
      };
      assert.equal(deliveredJson.data.assignment.status, "DELIVERED");
      assert.equal(deliveredJson.data.assignment.codCollected, true);
      assert.ok(deliveredJson.data.earningsCredited > 0);

      // Step 17: Partner dashboard reflects completed delivery & wallet earnings
      const dashRes = await getPartnerDashboard(
        new Request("http://localhost:4000/api/v1/delivery/partner/dashboard", {
          headers: headersFor(COOKIE_NAMES.PARTNER, winnerToken),
        })
      );
      assert.equal(dashRes.status, 200, "dashRes failed");
      const dashJson = (await dashRes.json()) as {
        data: {
          activeAssignment: unknown;
          earnings: {
            todayCompletedDeliveries: number;
            todayEarnings: number;
            walletBalance: number;
            codCashInHand: number;
          };
        };
      };
      assert.equal(dashJson.data.activeAssignment, null);
      assert.equal(dashJson.data.earnings.todayCompletedDeliveries, 1);
      assert.equal(dashJson.data.earnings.todayEarnings, deliveredJson.data.earningsCredited);
      assert.equal(dashJson.data.earnings.walletBalance, deliveredJson.data.earningsCredited);
      assert.equal(dashJson.data.earnings.codCashInHand, 269);
    } finally {
      await cleanupIds();
      const client = await getMongoClient().catch(() => null);
      if (client) {
        await client.close().catch(() => {});
        globalThis._mongoClientPromise = undefined;
      }
    }
  }
);
