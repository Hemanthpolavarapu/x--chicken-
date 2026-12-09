import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateDeliveryEarning,
  calculateHaversineKm,
  estimateDeliveryDurationMins,
} from "@/modules/delivery/pricing";
import {
  generateDeliveryOtp,
  hashDeliveryOtp,
  verifyDeliveryOtpHash,
} from "@/modules/delivery/otp";
import { GET as getOffers } from "@/app/api/v1/delivery/partner/offers/route";
import { POST as acceptOffer } from "@/app/api/v1/delivery/partner/offers/[id]/accept/route";
import { POST as rejectOffer } from "@/app/api/v1/delivery/partner/offers/[id]/reject/route";
import { GET as getPartnerOrders } from "@/app/api/v1/delivery/partner/orders/route";
import { PATCH as patchPartnerOrderStatus } from "@/app/api/v1/delivery/partner/orders/[id]/status/route";
import { GET as getWallet } from "@/app/api/v1/delivery/partner/wallet/route";
import { POST as requestPayout } from "@/app/api/v1/delivery/partner/wallet/payout/route";
import { GET as getIncentives } from "@/app/api/v1/delivery/partner/incentives/route";
import { GET as getPartnerNotifs, PATCH as patchPartnerNotifs } from "@/app/api/v1/delivery/partner/notifications/route";
import { GET as getSupport, POST as postSupport } from "@/app/api/v1/delivery/partner/support/route";
import { POST as rateDelivery } from "@/app/api/v1/orders/[id]/rate-delivery/route";
import { GET as getAdminDeliveryOverview } from "@/app/api/v1/admin/delivery/overview/route";
import { PATCH as patchAdminConfig } from "@/app/api/v1/admin/delivery/config/route";
import { POST as postAdminReassign } from "@/app/api/v1/admin/delivery/reassign/route";
import { POST as postAdminIncentive } from "@/app/api/v1/admin/delivery/incentives/route";
import { PATCH as patchAdminSupport } from "@/app/api/v1/admin/delivery/support/[id]/route";

test("Pricing and distance calculators compute deterministic rider payouts", () => {
  const km = calculateHaversineKm(17.4435, 78.3772, 17.4501, 78.3808);
  assert.ok(km > 0.5 && km < 1.5);

  const baseOnly = calculateDeliveryEarning({
    pickupDistanceKm: 0.8,
    dropDistanceKm: 1.9,
    basePayAmount: 30,
    perKmRate: 10,
    baseDistanceKm: 3,
  });
  assert.equal(baseOnly.basePay, 30);
  assert.equal(baseOnly.distanceBonus, 0);
  assert.equal(baseOnly.totalEarning, 30);

  const extraDist = calculateDeliveryEarning({
    pickupDistanceKm: 1.5,
    dropDistanceKm: 3.5,
    basePayAmount: 30,
    perKmRate: 10,
    baseDistanceKm: 3,
  });
  assert.equal(extraDist.distanceBonus, 20);
  assert.equal(extraDist.totalEarning, 50);

  assert.equal(estimateDeliveryDurationMins(1.5, 3.5), 21);
});

test("Delivery OTP generator and HMAC verification enforce order binding and constant-time checks", () => {
  const otp = generateDeliveryOtp();
  assert.match(otp, /^\d{4}$/);

  const orderA = "6753f0a1b2c3d4e5f6070809";
  const orderB = "6753f0a1b2c3d4e5f6070810";
  const hash = hashDeliveryOtp(orderA, otp);

  assert.notEqual(hash, otp);
  assert.equal(verifyDeliveryOtpHash(orderA, otp, hash), true);
  assert.equal(verifyDeliveryOtpHash(orderA, "0000", hash), otp === "0000");
  assert.equal(verifyDeliveryOtpHash(orderB, otp, hash), false);
});

test("All Phase 3-7 partner, customer rating, and admin endpoints enforce authentication and CSRF", async () => {
  const idCtx = { params: Promise.resolve({ id: "6753f0a1b2c3d4e5f6070809" }) };

  assert.equal((await getOffers(new Request("http://localhost:4000/api/v1/delivery/partner/offers"))).status, 401);
  assert.equal((await getPartnerOrders(new Request("http://localhost:4000/api/v1/delivery/partner/orders"))).status, 401);
  assert.equal((await getWallet(new Request("http://localhost:4000/api/v1/delivery/partner/wallet"))).status, 401);
  assert.equal((await getIncentives(new Request("http://localhost:4000/api/v1/delivery/partner/incentives"))).status, 401);
  assert.equal((await getPartnerNotifs(new Request("http://localhost:4000/api/v1/delivery/partner/notifications"))).status, 401);
  assert.equal((await getSupport(new Request("http://localhost:4000/api/v1/delivery/partner/support"))).status, 401);
  assert.equal((await getAdminDeliveryOverview(new Request("http://localhost:4000/api/v1/admin/delivery/overview"))).status, 401);

  const crossHeaders = {
    origin: "https://evil.example.com",
    "sec-fetch-site": "cross-site",
    "content-type": "application/json",
  };

  assert.equal(
    (await acceptOffer(new Request("http://localhost:4000/api/v1/delivery/partner/offers/1/accept", { method: "POST", headers: crossHeaders }), idCtx)).status,
    403
  );
  assert.equal(
    (await rejectOffer(new Request("http://localhost:4000/api/v1/delivery/partner/offers/1/reject", { method: "POST", headers: crossHeaders }), idCtx)).status,
    403
  );
  assert.equal(
    (await patchPartnerOrderStatus(new Request("http://localhost:4000/api/v1/delivery/partner/orders/1/status", { method: "PATCH", headers: crossHeaders }), idCtx)).status,
    403
  );
  assert.equal(
    (await requestPayout(new Request("http://localhost:4000/api/v1/delivery/partner/wallet/payout", { method: "POST", headers: crossHeaders }))).status,
    403
  );
  assert.equal(
    (await patchPartnerNotifs(new Request("http://localhost:4000/api/v1/delivery/partner/notifications", { method: "PATCH", headers: crossHeaders }))).status,
    403
  );
  assert.equal(
    (await postSupport(new Request("http://localhost:4000/api/v1/delivery/partner/support", { method: "POST", headers: crossHeaders }))).status,
    403
  );
  assert.equal(
    (await rateDelivery(new Request("http://localhost:4000/api/v1/orders/1/rate-delivery", { method: "POST", headers: crossHeaders }), idCtx)).status,
    403
  );
  assert.equal(
    (await patchAdminConfig(new Request("http://localhost:4000/api/v1/admin/delivery/config", { method: "PATCH", headers: crossHeaders }))).status,
    403
  );
  assert.equal(
    (await postAdminReassign(new Request("http://localhost:4000/api/v1/admin/delivery/reassign", { method: "POST", headers: crossHeaders }))).status,
    403
  );
  assert.equal(
    (await postAdminIncentive(new Request("http://localhost:4000/api/v1/admin/delivery/incentives", { method: "POST", headers: crossHeaders }))).status,
    403
  );
  assert.equal(
    (await patchAdminSupport(new Request("http://localhost:4000/api/v1/admin/delivery/support/1", { method: "PATCH", headers: crossHeaders }), idCtx)).status,
    403
  );
});
