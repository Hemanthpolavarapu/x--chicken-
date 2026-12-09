import type {
  DeliveryAssignmentDTO,
  DeliveryAssignmentStatus,
  DeliveryOfferDTO,
  DeliveryPartnerDTO,
  DispatchSettingsDTO,
  PartnerPerformanceStatsDTO,
} from "@x-chicken/shared";
import type {
  DeliveryAssignmentDocument,
  DeliveryOfferDocument,
  DeliveryPartnerDocument,
  DispatchSettingsDocument,
} from "@/database/deliveryCollections";
import type { OrderDocument, StoreDocument } from "@/database/phase3Collections";

export const MAX_STORED_GPS_ACCURACY_METERS = 200;

export function getIstDateKey(date = new Date()): string {
  const istMs = date.getTime() + 330 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

export function getIstStartOfTodayUtc(date = new Date()): Date {
  const key = getIstDateKey(date);
  return new Date(`${key}T00:00:00+05:30`);
}

export function computeTodayOnlineMinutes(
  partner: Pick<
    DeliveryPartnerDocument,
    "isOnline" | "onlineSince" | "todayOnlineMinutes" | "todayOnlineDate"
  >,
  now = new Date()
): number {
  const todayKey = getIstDateKey(now);
  const baseMinutes = partner.todayOnlineDate === todayKey ? partner.todayOnlineMinutes || 0 : 0;
  if (!partner.isOnline || !partner.onlineSince) {
    return baseMinutes;
  }
  const todayStart = getIstStartOfTodayUtc(now);
  const effectiveStartMs = Math.max(partner.onlineSince.getTime(), todayStart.getTime());
  const elapsedMinutes = Math.max(0, Math.floor((now.getTime() - effectiveStartMs) / 60_000));
  return baseMinutes + elapsedMinutes;
}

export function computeKycCompletionPercent(doc: DeliveryPartnerDocument): number {
  const checks = [
    Boolean(doc.fullName),
    Boolean(doc.phone),
    Boolean(doc.addressLine && doc.city && doc.pincode),
    Boolean(doc.vehicleType && doc.vehicleRegistrationNumber),
    Boolean(doc.drivingLicenceNumberEncryptedOrMasked && doc.drivingLicenceExpiry),
    Boolean(doc.emergencyContactName && doc.emergencyContactPhone),
    Boolean(doc.bankAccount?.maskedAccountNumber && doc.bankAccount?.ifscCode),
  ];
  const passed = checks.filter(Boolean).length;
  return Math.round((passed / checks.length) * 100);
}

export function toDeliveryPartnerDTO(doc: DeliveryPartnerDocument): DeliveryPartnerDTO {
  return {
    id: doc._id!.toHexString(),
    userId: doc.userId.toHexString(),
    fullName: doc.fullName,
    phone: doc.phone,
    email: doc.email,
    addressLine: doc.addressLine,
    city: doc.city,
    pincode: doc.pincode,
    vehicleType: doc.vehicleType,
    vehicleRegistrationNumber: doc.vehicleRegistrationNumber,
    drivingLicenceNumberMasked: doc.drivingLicenceNumberEncryptedOrMasked,
    drivingLicenceExpiry: doc.drivingLicenceExpiry?.toISOString().slice(0, 10),
    emergencyContactName: doc.emergencyContactName,
    emergencyContactPhone: doc.emergencyContactPhone,
    approvalStatus: doc.approvalStatus,
    approvalReason: doc.approvalReason,
    isOnline: doc.isOnline,
    activeDeliveryCount: doc.activeDeliveryCount,
    maxConcurrentDeliveries: doc.maxConcurrentDeliveries,
    onlineSince: doc.onlineSince?.toISOString(),
    todayOnlineMinutes: computeTodayOnlineMinutes(doc),
    ratingAverage: Number((doc.ratingAverage ?? 0).toFixed(2)),
    ratingCount: doc.ratingCount ?? 0,
    totalDeliveries: doc.totalDeliveries ?? 0,
    kycCompletionPercent: computeKycCompletionPercent(doc),
    h3CellId: doc.h3CellId,
    h3Resolution: doc.h3Resolution,
    ...(doc.bankAccount
      ? {
          bankAccount: {
            accountHolderName: doc.bankAccount.accountHolderName,
            bankName: doc.bankAccount.bankName,
            maskedAccountNumber: doc.bankAccount.maskedAccountNumber,
            ifscCode: doc.bankAccount.ifscCode,
            upiId: doc.bankAccount.upiId,
            isVerified: doc.bankAccount.isVerified,
          },
        }
      : {}),
    ...(doc.currentLocation && doc.lastLocationAt
      ? {
          lastLocation: {
            lat: doc.currentLocation.coordinates[1],
            lng: doc.currentLocation.coordinates[0],
            accuracyMeters: doc.lastLocationAccuracyMeters,
            h3CellId: doc.h3CellId,
            recordedAt: doc.lastLocationAt.toISOString(),
          },
        }
      : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function toDispatchSettingsDTO(doc?: DispatchSettingsDocument | null): DispatchSettingsDTO {
  return {
    h3Resolution: doc?.h3Resolution ?? 8,
    analyticsH3Resolution: doc?.analyticsH3Resolution ?? 7,
    maxH3Rings: doc?.maxH3Rings ?? 5,
    offerBatchSize: doc?.offerBatchSize ?? 3,
    riderSearchRadiusKm: doc?.riderSearchRadiusKm ?? 5,
    offerExpirySec: doc?.offerExpirySec ?? 45,
    maxOfferAttempts: doc?.maxOfferAttempts ?? 5,
    basePayAmount: doc?.basePayAmount ?? 30,
    perKmRate: doc?.perKmRate ?? 10,
    baseDistanceKm: doc?.baseDistanceKm ?? 3,
    minPayoutAmount: doc?.minPayoutAmount ?? 100,
    locationRetentionDays: doc?.locationRetentionDays ?? 7,
    updatedAt: (doc?.updatedAt ?? new Date()).toISOString(),
  };
}

export function calculatePerformanceStats(input: {
  acceptedOffers: number;
  rejectedOffers: number;
  expiredOffers: number;
  completedAssignments: number;
  failedOrReturnedAssignments: number;
  ratingAverage: number;
  ratingCount: number;
}): PartnerPerformanceStatsDTO {
  const totalOffers = input.acceptedOffers + input.rejectedOffers + input.expiredOffers;
  const totalAssignments = input.completedAssignments + input.failedOrReturnedAssignments;

  return {
    totalOffers,
    acceptedOffers: input.acceptedOffers,
    acceptanceRatePct:
      totalOffers > 0 ? Math.round((input.acceptedOffers / totalOffers) * 100) : null,
    totalAssignments,
    completedAssignments: input.completedAssignments,
    completionRatePct:
      totalAssignments > 0
        ? Math.round((input.completedAssignments / totalAssignments) * 100)
        : null,
    ratingAverage: Number((input.ratingAverage ?? 0).toFixed(2)),
    ratingCount: input.ratingCount ?? 0,
  };
}

const POST_PICKUP_STATUSES = new Set<DeliveryAssignmentStatus | string>([
  "PICKED_UP",
  "OUT_FOR_DELIVERY",
  "ARRIVED_AT_CUSTOMER",
  "DELIVERED",
  "FAILED_DELIVERY",
  "RETURN_REQUIRED",
  "RETURNED",
]);

export function isCustomerLocationRevealed(status: DeliveryAssignmentStatus | string): boolean {
  return POST_PICKUP_STATUSES.has(status);
}

export function toDeliveryAssignmentDTO(
  assignment: DeliveryAssignmentDocument,
  order: OrderDocument,
  store?: StoreDocument | null
): DeliveryAssignmentDTO {
  const revealed = isCustomerLocationRevealed(assignment.status);
  const vendorPickupVerified = Boolean(
    assignment.vendorPickupVerified || order.vendorPickupVerified || revealed
  );

  return {
    id: assignment._id!.toHexString(),
    orderId: assignment.orderId.toHexString(),
    orderNumber: assignment.orderNumber,
    partnerId: assignment.partnerId.toHexString(),
    storeId: assignment.storeId.toHexString(),
    storeName: store?.storeName ?? order.storeName ?? "X-Chicken Store",
    storeAddress: store ? `${store.addressLine}, ${store.city} - ${store.pincode}` : "",
    storePhone: store?.contactPhone ?? "",
    storeCoordinates: store
      ? {
          lat: store.location.coordinates[1],
          lng: store.location.coordinates[0],
        }
      : { lat: 0, lng: 0 },
    storeH3CellId: assignment.storeH3CellId ?? order.storeH3CellId ?? store?.h3CellId,
    customerH3CellId: revealed ? assignment.customerH3CellId ?? order.customerH3CellId : undefined,
    customerLocationRevealed: revealed,
    vendorPickupVerified,
    vendorPickupVerifiedAt:
      assignment.vendorPickupVerifiedAt?.toISOString() ??
      order.vendorPickupVerifiedAt?.toISOString(),
    pickupInstructions: vendorPickupVerified
      ? "Handover verified by store. Complete package checklist and confirm pickup."
      : `Tell vendor Order ID ${assignment.orderNumber} and show your assigned profile for handover verification.`,
    customerName: revealed
      ? order.deliveryAddress.recipientName || order.customerName
      : "Customer (Unlocked after pickup)",
    customerPhone: revealed ? order.deliveryAddress.phone || order.customerPhone : "",
    customerAddressLine: revealed
      ? order.deliveryAddress.addressLine
      : "Address & exact pin protected until vendor pickup confirmation",
    customerLandmark: revealed ? order.deliveryAddress.landmark : undefined,
    customerCity: order.deliveryAddress.city,
    customerPincode: order.deliveryAddress.pincode,
    ...(revealed
      ? {
          customerCoordinates: {
            lat: order.deliveryAddress.location.coordinates[1],
            lng: order.deliveryAddress.location.coordinates[0],
          },
        }
      : {}),
    items: order.items.map((item) => ({
      name: item.name,
      variantLabel: item.variantLabel,
      quantity: item.quantity,
      cutPreference: item.cutPreference,
    })),
    paymentMethod: order.paymentMethod,
    totalAmount: order.totalAmount,
    codCollected: assignment.codCollected,
    pickupDistanceKm: assignment.pickupDistanceKm,
    dropDistanceKm: assignment.dropDistanceKm,
    estimatedEarnings: assignment.estimatedEarnings,
    status: assignment.status,
    packageVerified: assignment.packageVerified,
    failedReason: assignment.failedReason,
    assignedAt: assignment.assignedAt.toISOString(),
    acceptedAt: assignment.acceptedAt?.toISOString(),
    arrivedAtStoreAt: assignment.arrivedAtStoreAt?.toISOString(),
    pickedUpAt: assignment.pickedUpAt?.toISOString(),
    outForDeliveryAt: assignment.outForDeliveryAt?.toISOString(),
    arrivedAtCustomerAt: assignment.arrivedAtCustomerAt?.toISOString(),
    deliveredAt: assignment.deliveredAt?.toISOString(),
    returnedAt: assignment.returnedAt?.toISOString(),
  };
}

export function toDeliveryOfferDTO(
  offer: DeliveryOfferDocument,
  order: OrderDocument,
  store?: StoreDocument | null
): DeliveryOfferDTO {
  return {
    id: offer._id!.toHexString(),
    orderId: offer.orderId.toHexString(),
    orderNumber: offer.orderNumber,
    partnerId: offer.partnerId.toHexString(),
    storeId: offer.storeId.toHexString(),
    storeName: store?.storeName ?? order.storeName ?? "X-Chicken Store",
    storeAddress: store ? `${store.addressLine}, ${store.city} - ${store.pincode}` : "",
    storeCoordinates: store
      ? {
          lat: store.location.coordinates[1],
          lng: store.location.coordinates[0],
        }
      : { lat: 0, lng: 0 },
    storeH3CellId: offer.storeH3CellId ?? order.storeH3CellId ?? store?.h3CellId,
    h3Resolution: offer.h3Resolution,
    h3RingDistance: offer.h3RingDistance,
    customerDropArea: `${order.deliveryAddress.city} - ${order.deliveryAddress.pincode}`,
    pickupDistanceKm: offer.pickupDistanceKm,
    dropDistanceKm: offer.dropDistanceKm,
    estimatedDurationMins: offer.estimatedDurationMins,
    routeSource: offer.routeSource,
    estimatedEarnings: offer.estimatedEarnings,
    paymentMethod: order.paymentMethod,
    totalAmount: order.totalAmount,
    itemCount: order.items.reduce((sum, i) => sum + i.quantity, 0),
    status: offer.status,
    attemptNumber: offer.attemptNumber,
    offeredAt: offer.offeredAt.toISOString(),
    expiresAt: offer.expiresAt.toISOString(),
    respondedAt: offer.respondedAt?.toISOString(),
    rejectionReason: offer.rejectionReason,
  };
}
