export type PartnerApprovalStatus =
  | "PENDING_KYC"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED";

export type VehicleType = "BIKE" | "SCOOTER" | "BICYCLE" | "EV_BIKE";

export type DocumentType =
  | "PROFILE_PHOTO"
  | "DRIVING_LICENCE"
  | "VEHICLE_RC"
  | "IDENTITY_PROOF"
  | "BANK_PROOF";

export type DocumentVerificationStatus =
  | "PENDING"
  | "VERIFIED"
  | "REJECTED"
  | "EXPIRED";

export type DeliveryDispatchStatus =
  | "NOT_READY"
  | "SEARCHING"
  | "OFFERED"
  | "ASSIGNED"
  | "FAILED";

export type DeliveryOfferStatus =
  | "OFFERED"
  | "ACCEPTED"
  | "REJECTED"
  | "EXPIRED"
  | "SUPERSEDED";

export type DeliveryAssignmentStatus =
  | "ASSIGNED_TO_PARTNER"
  | "PARTNER_ACCEPTED"
  | "ARRIVED_AT_STORE"
  | "PICKED_UP"
  | "OUT_FOR_DELIVERY"
  | "ARRIVED_AT_CUSTOMER"
  | "DELIVERED"
  | "FAILED_DELIVERY"
  | "RETURN_REQUIRED"
  | "RETURNED"
  | "CANCELLED";

export type WalletTransactionType =
  | "DELIVERY_EARNING"
  | "DISTANCE_BONUS"
  | "INCENTIVE_PAYOUT"
  | "TIP_CREDIT"
  | "PAYOUT_DEBIT"
  | "PAYOUT_REVERSAL"
  | "COD_ADJUSTMENT"
  | "ADMIN_ADJUSTMENT";

export type PayoutStatus =
  | "REQUESTED"
  | "PROCESSING"
  | "PAID"
  | "FAILED"
  | "REVERSED";

export type IncentivePeriod = "DAILY" | "WEEKLY" | "MONTHLY" | "CAMPAIGN";

export type SupportTicketStatus = "OPEN" | "IN_PROGRESS" | "ESCALATED" | "RESOLVED" | "CLOSED";
export type SupportTicketPriority = "LOW" | "MEDIUM" | "HIGH" | "SOS";

export interface PartnerBankAccountDTO {
  accountHolderName: string;
  bankName: string;
  maskedAccountNumber: string;
  ifscCode: string;
  upiId?: string;
  isVerified: boolean;
}

export interface DeliveryPartnerDTO {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  email?: string;
  profilePhotoUrl?: string;
  addressLine?: string;
  city?: string;
  pincode?: string;
  vehicleType?: VehicleType;
  vehicleRegistrationNumber?: string;
  drivingLicenceNumberMasked?: string;
  drivingLicenceExpiry?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  approvalStatus: PartnerApprovalStatus;
  approvalReason?: string;
  isOnline: boolean;
  activeDeliveryCount: number;
  maxConcurrentDeliveries: number;
  onlineSince?: string;
  todayOnlineMinutes: number;
  ratingAverage: number;
  ratingCount: number;
  totalDeliveries: number;
  kycCompletionPercent: number;
  h3CellId?: string;
  h3Resolution?: number;
  bankAccount?: PartnerBankAccountDTO;
  lastLocation?: {
    lat: number;
    lng: number;
    accuracyMeters?: number;
    h3CellId?: string;
    recordedAt: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PartnerDocumentDTO {
  id: string;
  partnerId: string;
  docType: DocumentType;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  verificationStatus: DocumentVerificationStatus;
  rejectionReason?: string;
  expiresAt?: string;
  verifiedAt?: string;
  uploadedAt: string;
  updatedAt: string;
}

export interface PartnerLocationDTO {
  partnerId: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  heading?: number;
  speedMps?: number;
  h3CellId?: string;
  h3Resolution?: number;
  activeOrderId?: string;
  recordedAt: string;
}

export interface RoadRouteDTO {
  distanceKm: number;
  durationMins: number;
  polyline: Array<[number, number]>;
  source: "OSRM_ROAD" | "ESTIMATED_ROAD";
}

export interface DeliveryOfferDTO {
  id: string;
  orderId: string;
  orderNumber: string;
  partnerId: string;
  storeId: string;
  storeName: string;
  storeAddress: string;
  storeCoordinates: { lat: number; lng: number };
  storeH3CellId?: string;
  h3Resolution?: number;
  h3RingDistance?: number;
  customerDropArea: string;
  pickupDistanceKm: number;
  dropDistanceKm: number;
  estimatedDurationMins: number;
  routeSource?: "OSRM_ROAD" | "ESTIMATED_ROAD";
  estimatedEarnings: number;
  paymentMethod: "COD" | "ONLINE_PENDING";
  totalAmount: number;
  itemCount: number;
  status: DeliveryOfferStatus;
  attemptNumber: number;
  offeredAt: string;
  expiresAt: string;
  respondedAt?: string;
  rejectionReason?: string;
}

export interface DeliveryAssignmentDTO {
  id: string;
  orderId: string;
  orderNumber: string;
  partnerId: string;
  storeId: string;
  storeName: string;
  storeAddress: string;
  storePhone: string;
  storeCoordinates: { lat: number; lng: number };
  storeH3CellId?: string;
  customerH3CellId?: string;
  customerLocationRevealed: boolean;
  vendorPickupVerified: boolean;
  vendorPickupVerifiedAt?: string;
  pickupInstructions?: string;
  customerName: string;
  customerPhone: string;
  customerAddressLine: string;
  customerLandmark?: string;
  customerCity: string;
  customerPincode: string;
  customerCoordinates?: { lat: number; lng: number };
  items: Array<{
    name: string;
    variantLabel: string;
    quantity: number;
    cutPreference?: string;
  }>;
  paymentMethod: "COD" | "ONLINE_PENDING";
  totalAmount: number;
  codCollected: boolean;
  pickupDistanceKm: number;
  dropDistanceKm: number;
  estimatedEarnings: number;
  status: DeliveryAssignmentStatus;
  packageVerified: boolean;
  failedReason?: string;
  assignedAt: string;
  acceptedAt?: string;
  arrivedAtStoreAt?: string;
  pickedUpAt?: string;
  outForDeliveryAt?: string;
  arrivedAtCustomerAt?: string;
  deliveredAt?: string;
  returnedAt?: string;
}

export interface PartnerWalletDTO {
  partnerId: string;
  availableBalance: number;
  pendingBalance: number;
  lifetimeEarnings: number;
  codCashInHand: number;
  updatedAt: string;
}

export interface WalletTransactionDTO {
  id: string;
  partnerId: string;
  assignmentId?: string;
  orderNumber?: string;
  type: WalletTransactionType;
  amount: number;
  balanceAfter: number;
  description: string;
  status: "POSTED" | "PENDING" | "FAILED" | "REVERSED";
  createdAt: string;
}

export interface PayoutRequestDTO {
  id: string;
  partnerId: string;
  amount: number;
  status: PayoutStatus;
  destinationMasked: string;
  providerReference?: string;
  failureReason?: string;
  requestedAt: string;
  processedAt?: string;
}

export interface IncentiveCampaignDTO {
  id: string;
  title: string;
  description: string;
  period: IncentivePeriod;
  targetDeliveries: number;
  rewardAmount: number;
  minAcceptanceRatePct?: number;
  isActive: boolean;
  startAt: string;
  endAt: string;
}

export interface PartnerIncentiveProgressDTO {
  id: string;
  partnerId: string;
  campaign: IncentiveCampaignDTO;
  completedDeliveries: number;
  isCompleted: boolean;
  rewardCredited: boolean;
  updatedAt: string;
}

export interface DeliveryRatingDTO {
  id: string;
  orderId: string;
  orderNumber: string;
  partnerId: string;
  customerId: string;
  rating: number;
  comment?: string;
  createdAt: string;
}

export interface SupportTicketDTO {
  id: string;
  partnerId: string;
  orderId?: string;
  orderNumber?: string;
  category: "ORDER_ISSUE" | "PAYOUT" | "KYC" | "VEHICLE" | "SAFETY_SOS" | "OTHER";
  priority: SupportTicketPriority;
  subject: string;
  description: string;
  status: SupportTicketStatus;
  adminResponse?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PartnerAuditLogDTO {
  id: string;
  actorId?: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface DispatchSettingsDTO {
  h3Resolution: number;
  analyticsH3Resolution: number;
  maxH3Rings: number;
  offerBatchSize: number;
  riderSearchRadiusKm: number;
  offerExpirySec: number;
  maxOfferAttempts: number;
  basePayAmount: number;
  perKmRate: number;
  baseDistanceKm: number;
  minPayoutAmount: number;
  locationRetentionDays: number;
  updatedAt: string;
}

export interface PartnerPerformanceStatsDTO {
  totalOffers: number;
  acceptedOffers: number;
  acceptanceRatePct: number | null;
  totalAssignments: number;
  completedAssignments: number;
  completionRatePct: number | null;
  ratingAverage: number;
  ratingCount: number;
}

export interface PartnerDashboardDTO {
  partner: DeliveryPartnerDTO;
  earnings: {
    todayEarnings: number;
    weeklyEarnings: number;
    monthlyEarnings: number;
    walletBalance: number;
    pendingBalance: number;
    codCashInHand: number;
    todayCompletedDeliveries: number;
    lastOrderEarnings: {
      amount: number;
      orderNumber: string;
      orderType: string;
      completedAt: string;
    } | null;
  };
  onlineDurationMinutesToday: number;
  performance: PartnerPerformanceStatsDTO;
  pendingOffers: DeliveryOfferDTO[];
  activeAssignment: DeliveryAssignmentDTO | null;
  incentives: PartnerIncentiveProgressDTO[];
  unreadNotificationsCount: number;
  recentNotifications: Array<{
    id: string;
    type: string;
    title: string;
    message: string;
    orderId?: string;
    isRead: boolean;
    createdAt: string;
  }>;
  dispatchSettings: DispatchSettingsDTO;
}
