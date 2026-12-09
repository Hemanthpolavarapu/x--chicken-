import test from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";
import {
  calculatePerformanceStats,
  computeKycCompletionPercent,
  computeTodayOnlineMinutes,
  getIstDateKey,
  toDeliveryPartnerDTO,
  toDispatchSettingsDTO,
} from "@/modules/delivery/partnerMetrics";
import type { DeliveryPartnerDocument } from "@/database/deliveryCollections";
import { GET as getDashboard } from "@/app/api/v1/delivery/partner/dashboard/route";
import { PATCH as patchAvailability } from "@/app/api/v1/delivery/partner/availability/route";
import { GET as getLocation, POST as postLocation } from "@/app/api/v1/delivery/partner/location/route";

test("computeTodayOnlineMinutes handles IST rollover and elapsed online session time", () => {
  const now = new Date("2026-12-07T10:00:00+05:30");
  const todayKey = getIstDateKey(now);
  assert.equal(todayKey, "2026-12-07");

  // Online for 45 mins today + 15 base mins today = 60 mins
  const mins = computeTodayOnlineMinutes(
    {
      isOnline: true,
      onlineSince: new Date("2026-12-07T09:15:00+05:30"),
      todayOnlineMinutes: 15,
      todayOnlineDate: todayKey,
    },
    now
  );
  assert.equal(mins, 60);

  // Stale base minutes from yesterday reset at midnight IST
  const resetMins = computeTodayOnlineMinutes(
    {
      isOnline: true,
      onlineSince: new Date("2026-12-06T23:00:00+05:30"),
      todayOnlineMinutes: 120,
      todayOnlineDate: "2026-12-06",
    },
    now
  );
  assert.equal(resetMins, 600); // 10 hours since 00:00 IST today
});

test("calculatePerformanceStats avoids division-by-zero and computes accurate rates", () => {
  const emptyStats = calculatePerformanceStats({
    acceptedOffers: 0,
    rejectedOffers: 0,
    expiredOffers: 0,
    completedAssignments: 0,
    failedOrReturnedAssignments: 0,
    ratingAverage: 0,
    ratingCount: 0,
  });
  assert.equal(emptyStats.acceptanceRatePct, null);
  assert.equal(emptyStats.completionRatePct, null);

  const realStats = calculatePerformanceStats({
    acceptedOffers: 8,
    rejectedOffers: 1,
    expiredOffers: 1,
    completedAssignments: 9,
    failedOrReturnedAssignments: 1,
    ratingAverage: 4.856,
    ratingCount: 7,
  });
  assert.equal(realStats.acceptanceRatePct, 80);
  assert.equal(realStats.completionRatePct, 90);
  assert.equal(realStats.ratingAverage, 4.86);
});

test("toDeliveryPartnerDTO redacts sensitive licence hashes and calculates KYC completeness", () => {
  const now = new Date();
  const doc: DeliveryPartnerDocument = {
    _id: new ObjectId(),
    userId: new ObjectId(),
    fullName: "Kiran Reddy",
    phone: "9876543210",
    addressLine: "Madhapur",
    city: "Hyderabad",
    pincode: "500081",
    vehicleType: "BIKE",
    vehicleRegistrationNumber: "TS09AB1234",
    drivingLicenceNumberEncryptedOrMasked: "TS09••••••1234",
    drivingLicenceHash: "secret-sha256-hash",
    drivingLicenceExpiry: new Date("2030-01-01"),
    emergencyContactName: "Suresh",
    emergencyContactPhone: "9876543211",
    bankAccount: {
      accountHolderName: "Kiran Reddy",
      bankName: "HDFC Bank",
      maskedAccountNumber: "••••••••1234",
      accountNumberLast4: "1234",
      ifscCode: "HDFC0001234",
      isVerified: true,
      updatedAt: now,
    },
    approvalStatus: "APPROVED",
    isOnline: false,
    todayOnlineMinutes: 0,
    activeDeliveryCount: 0,
    maxConcurrentDeliveries: 1,
    ratingAverage: 4.9,
    ratingCount: 12,
    totalDeliveries: 20,
    createdAt: now,
    updatedAt: now,
  };

  assert.equal(computeKycCompletionPercent(doc), 100);
  const dto = toDeliveryPartnerDTO(doc);
  assert.equal("drivingLicenceHash" in dto, false);
  assert.equal(dto.bankAccount?.maskedAccountNumber, "••••••••1234");
  assert.equal(toDispatchSettingsDTO(null).basePayAmount, 30);
});

test("Partner Phase 2 routes reject unauthenticated requests and untrusted cross-site origins", async () => {
  const dashRes = await getDashboard(
    new Request("http://localhost:4000/api/v1/delivery/partner/dashboard")
  );
  assert.equal(dashRes.status, 401);

  const locGetRes = await getLocation(
    new Request("http://localhost:4000/api/v1/delivery/partner/location")
  );
  assert.equal(locGetRes.status, 401);

  const availNoAuthRes = await patchAvailability(
    new Request("http://localhost:4000/api/v1/delivery/partner/availability", {
      method: "PATCH",
      headers: { origin: "http://localhost:3000", "content-type": "application/json" },
      body: JSON.stringify({ isOnline: true }),
    })
  );
  assert.equal(availNoAuthRes.status, 401);

  const crossSiteLocRes = await postLocation(
    new Request("http://localhost:4000/api/v1/delivery/partner/location", {
      method: "POST",
      headers: {
        origin: "https://evil.example.com",
        "sec-fetch-site": "cross-site",
        "content-type": "application/json",
      },
      body: JSON.stringify({ lat: 17.44, lng: 78.37, accuracyMeters: 10 }),
    })
  );
  assert.equal(crossSiteLocRes.status, 403);
});
