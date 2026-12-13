import test from "node:test";
import assert from "node:assert/strict";
import {
  adminDispatchConfigSchema,
  indianMobileSchema,
  partnerBankDetailsSchema,
  partnerLocationUpdateSchema,
  partnerOrderTransitionSchema,
  USER_ROLES,
} from "@x-chicken/shared";
import { assertValidOrderTransition } from "@/modules/delivery/stateMachine";
import { redactSensitiveData } from "@/modules/audit/redact";
import { assertTrustedOrigin, isOriginAllowed } from "@/middleware/cors";

test("USER_ROLES includes DELIVERY_PARTNER alongside existing roles", () => {
  assert.equal(USER_ROLES.ADMIN, "ADMIN");
  assert.equal(USER_ROLES.CUSTOMER, "CUSTOMER");
  assert.equal(USER_ROLES.VENDOR, "VENDOR");
  assert.equal(USER_ROLES.DELIVERY_PARTNER, "DELIVERY_PARTNER");
});

test("Shared delivery partner Zod validators enforce strict formats", () => {
  assert.equal(indianMobileSchema.safeParse("9876543210").success, true);
  assert.equal(indianMobileSchema.safeParse("1234567890").success, false);

  const bankValid = partnerBankDetailsSchema.safeParse({
    accountHolderName: "Ravi Kumar",
    bankName: "HDFC Bank",
    accountNumber: "123456789012",
    ifscCode: "HDFC0001234",
    upiId: "ravi@okhdfcbank",
  });
  assert.equal(bankValid.success, true);

  const bankBadIfsc = partnerBankDetailsSchema.safeParse({
    accountHolderName: "Ravi Kumar",
    bankName: "HDFC Bank",
    accountNumber: "123456789012",
    ifscCode: "INVALID",
  });
  assert.equal(bankBadIfsc.success, false);

  assert.equal(
    partnerLocationUpdateSchema.safeParse({ lat: 17.44, lng: 78.37, accuracyMeters: 12 }).success,
    true
  );
  assert.equal(
    partnerLocationUpdateSchema.safeParse({ lat: 120, lng: 78.37, accuracyMeters: 12 }).success,
    false
  );
  assert.equal(
    partnerLocationUpdateSchema.safeParse({ lat: 17.44, lng: 78.37, accuracyMeters: 900 }).success,
    false
  );

  assert.equal(
    partnerOrderTransitionSchema.safeParse({ status: "DELIVERED", deliveryOtp: "4821" }).success,
    true
  );
  assert.equal(
    adminDispatchConfigSchema.safeParse({
      riderSearchRadiusKm: 5,
      offerExpirySec: 45,
      maxOfferAttempts: 5,
      basePayAmount: 30,
      perKmRate: 10,
      baseDistanceKm: 3,
      minPayoutAmount: 100,
      locationRetentionDays: 7,
    }).success,
    true
  );
});

test("Order state machine enforces actor permissions and prevents vendor bypass", () => {
  assert.doesNotThrow(() =>
    assertValidOrderTransition("ASSIGNED", "ASSIGNED_TO_PARTNER", "SYSTEM", false)
  );
  assert.doesNotThrow(() =>
    assertValidOrderTransition("READY_FOR_PICKUP", "ASSIGNED_TO_PARTNER", "SYSTEM", false)
  );
  assert.doesNotThrow(() =>
    assertValidOrderTransition("ARRIVED_AT_CUSTOMER", "DELIVERED", USER_ROLES.DELIVERY_PARTNER, true)
  );

  // Vendor cannot mark DELIVERED once a delivery partner is assigned
  assert.throws(
    () => assertValidOrderTransition("READY_FOR_PICKUP", "DELIVERED", USER_ROLES.VENDOR, true),
    /assigned delivery partner/i
  );

  // Delivery partner cannot mark PREPARING
  assert.throws(
    () => assertValidOrderTransition("ASSIGNED", "PREPARING", USER_ROLES.DELIVERY_PARTNER, true),
    /not authorized/i
  );

  // Invalid backward transition
  assert.throws(
    () => assertValidOrderTransition("DELIVERED", "PICKED_UP", USER_ROLES.DELIVERY_PARTNER, true),
    /Cannot transition/i
  );
});

test("redactSensitiveData masks secrets, OTPs, tokens, and bank account numbers", () => {
  const redacted = redactSensitiveData({
    partnerId: "p1",
    otp: "1234",
    otpHash: "abcdef",
    passwordHash: "$2b$12$abc",
    accountNumber: "998877665544",
    nested: {
      rawToken: "secret-token",
      safeField: "visible",
    },
  }) as Record<string, unknown>;

  assert.equal(redacted.partnerId, "p1");
  assert.equal(redacted.otp, "[REDACTED]");
  assert.equal(redacted.otpHash, "[REDACTED]");
  assert.equal(redacted.passwordHash, "[REDACTED]");
  assert.equal(redacted.accountNumber, "[REDACTED]");
  assert.deepEqual(redacted.nested, {
    rawToken: "[REDACTED]",
    safeField: "visible",
  });
});

test("CSRF/CORS origin validation rejects cross-site and untrusted origins", () => {
  assert.equal(isOriginAllowed("http://localhost:3000"), true);
  assert.equal(isOriginAllowed("https://evil.example.com"), false);

  const goodReq = new Request("http://localhost:4000/api/v1/orders", {
    method: "POST",
    headers: { origin: "http://localhost:3000", "sec-fetch-site": "same-site" },
  });
  assert.doesNotThrow(() => assertTrustedOrigin(goodReq));

  const allowedCrossSiteReq = new Request("http://localhost:4000/api/v1/auth/login", {
    method: "POST",
    headers: { origin: "http://localhost:3000", "sec-fetch-site": "cross-site" },
  });
  assert.doesNotThrow(() => assertTrustedOrigin(allowedCrossSiteReq));

  const crossSiteReq = new Request("http://localhost:4000/api/v1/orders", {
    method: "POST",
    headers: { "sec-fetch-site": "cross-site" },
  });
  assert.throws(() => assertTrustedOrigin(crossSiteReq), /Cross-site/i);

  const badRefererReq = new Request("http://localhost:4000/api/v1/orders", {
    method: "POST",
    headers: { referer: "https://evil.example.com/attack" },
  });
  assert.throws(() => assertTrustedOrigin(badRefererReq), /Untrusted request referer/i);
});
