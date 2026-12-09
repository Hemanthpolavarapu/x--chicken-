import { Db, ObjectId } from "mongodb";
import type {
  DeliveryAssignmentStatus,
  DeliveryOfferStatus,
  DocumentType,
  DocumentVerificationStatus,
  GeoPoint,
  IncentivePeriod,
  PartnerApprovalStatus,
  PayoutStatus,
  SupportTicketPriority,
  SupportTicketStatus,
  VehicleType,
  WalletTransactionType,
} from "@x-chicken/shared";

export const DELIVERY_COLLECTIONS = {
  DELIVERY_PARTNERS: "delivery_partners",
  PARTNER_LOCATIONS: "partner_locations",
  DELIVERY_OFFERS: "delivery_offers",
  DELIVERY_ASSIGNMENTS: "delivery_assignments",
  PARTNER_WALLETS: "partner_wallets",
  WALLET_TRANSACTIONS: "wallet_transactions",
  INCENTIVE_CAMPAIGNS: "incentive_campaigns",
  PARTNER_INCENTIVE_PROGRESS: "partner_incentive_progress",
  DELIVERY_RATINGS: "delivery_ratings",
  SUPPORT_TICKETS: "support_tickets",
  PARTNER_DOCUMENTS: "partner_documents",
  PARTNER_AUDIT_LOGS: "partner_audit_logs",
  OTP_CHALLENGES: "otp_challenges",
  DISPATCH_SETTINGS: "dispatch_settings",
  PAYOUT_REQUESTS: "payout_requests",
  H3_CELLS: "h3_cells",
  DELIVERY_DISPATCH_ATTEMPTS: "delivery_dispatch_attempts",
} as const;

export interface DeliveryPartnerDocument {
  _id?: ObjectId;
  userId: ObjectId;
  fullName: string;
  phone: string;
  email?: string;
  addressLine?: string;
  city?: string;
  pincode?: string;
  vehicleType?: VehicleType;
  vehicleRegistrationNumber?: string;
  drivingLicenceNumberEncryptedOrMasked?: string;
  drivingLicenceHash?: string;
  drivingLicenceExpiry?: Date;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bankAccount?: {
    accountHolderName: string;
    bankName: string;
    maskedAccountNumber: string;
    accountNumberLast4: string;
    ifscCode: string;
    upiId?: string;
    isVerified: boolean;
    updatedAt: Date;
  };
  approvalStatus: PartnerApprovalStatus;
  approvalReason?: string;
  approvedBy?: ObjectId;
  approvedAt?: Date;
  isOnline: boolean;
  onlineSince?: Date | null;
  todayOnlineMinutes: number;
  todayOnlineDate?: string; // YYYY-MM-DD in IST
  activeDeliveryCount: number;
  maxConcurrentDeliveries: number;
  currentLocation?: GeoPoint;
  lastLocationAccuracyMeters?: number;
  lastLocationAt?: Date;
  h3CellId?: string;
  h3Resolution?: number;
  h3AnalyticsCellId?: string;
  ratingAverage: number;
  ratingCount: number;
  totalDeliveries: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PartnerLocationDocument {
  _id?: ObjectId;
  partnerId: ObjectId;
  location: GeoPoint;
  accuracyMeters: number;
  heading?: number;
  speedMps?: number;
  h3CellId?: string;
  h3Resolution?: number;
  h3AnalyticsCellId?: string;
  assignmentId?: ObjectId;
  activeOrderId?: ObjectId;
  recordedAt: Date;
  expiresAt: Date;
}

export interface DeliveryOfferDocument {
  _id?: ObjectId;
  orderId: ObjectId;
  orderNumber: string;
  partnerId: ObjectId;
  storeId: ObjectId;
  vendorId: ObjectId;
  storeH3CellId?: string;
  partnerH3CellId?: string;
  h3Resolution?: number;
  h3RingDistance?: number;
  routeSource?: "OSRM_ROAD" | "ESTIMATED_ROAD";
  status: DeliveryOfferStatus;
  attemptNumber: number;
  pickupDistanceKm: number;
  dropDistanceKm: number;
  estimatedDurationMins: number;
  estimatedEarnings: number;
  offeredAt: Date;
  expiresAt: Date;
  respondedAt?: Date;
  rejectionReason?: string;
}

export interface DeliveryAssignmentDocument {
  _id?: ObjectId;
  orderId: ObjectId;
  orderNumber: string;
  partnerId: ObjectId;
  storeId: ObjectId;
  vendorId: ObjectId;
  storeH3CellId?: string;
  customerH3CellId?: string;
  status: DeliveryAssignmentStatus;
  pickupDistanceKm: number;
  dropDistanceKm: number;
  estimatedEarnings: number;
  vendorPickupVerified?: boolean;
  vendorPickupVerifiedAt?: Date;
  vendorPickupVerifiedBy?: ObjectId;
  packageVerified: boolean;
  codCollected: boolean;
  codCollectedAmount?: number;
  failedReason?: string;
  returnReason?: string;
  assignedAt: Date;
  acceptedAt?: Date;
  arrivedAtStoreAt?: Date;
  pickedUpAt?: Date;
  outForDeliveryAt?: Date;
  arrivedAtCustomerAt?: Date;
  deliveredAt?: Date;
  returnedAt?: Date;
  cancelledAt?: Date;
  updatedAt: Date;
}

export interface PartnerWalletDocument {
  _id?: ObjectId;
  partnerId: ObjectId;
  availableBalance: number;
  pendingBalance: number;
  lifetimeEarnings: number;
  codCashInHand: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface WalletTransactionDocument {
  _id?: ObjectId;
  partnerId: ObjectId;
  walletId: ObjectId;
  idempotencyKey: string;
  assignmentId?: ObjectId;
  orderId?: ObjectId;
  orderNumber?: string;
  payoutRequestId?: ObjectId;
  type: WalletTransactionType;
  amount: number; // positive credit, negative debit
  balanceAfter: number;
  description: string;
  status: "POSTED" | "PENDING" | "FAILED" | "REVERSED";
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface PayoutRequestDocument {
  _id?: ObjectId;
  partnerId: ObjectId;
  walletId: ObjectId;
  idempotencyKey: string;
  amount: number;
  status: PayoutStatus;
  destinationSnapshot: {
    bankName: string;
    maskedAccountNumber: string;
    ifscCode: string;
    upiId?: string;
  };
  providerReference?: string;
  failureReason?: string;
  requestedAt: Date;
  processedAt?: Date;
  updatedAt: Date;
}

export interface IncentiveCampaignDocument {
  _id?: ObjectId;
  title: string;
  description: string;
  period: IncentivePeriod;
  targetDeliveries: number;
  rewardAmount: number;
  minAcceptanceRatePct?: number;
  isActive: boolean;
  startAt: Date;
  endAt: Date;
  createdBy?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface PartnerIncentiveProgressDocument {
  _id?: ObjectId;
  partnerId: ObjectId;
  campaignId: ObjectId;
  periodKey: string; // e.g., "2026-12-07" or campaignId hex
  completedDeliveries: number;
  isCompleted: boolean;
  rewardCredited: boolean;
  creditedAt?: Date;
  updatedAt: Date;
}

export interface DeliveryRatingDocument {
  _id?: ObjectId;
  orderId: ObjectId;
  orderNumber: string;
  partnerId: ObjectId;
  customerId: ObjectId;
  rating: number;
  comment?: string;
  createdAt: Date;
}

export interface SupportTicketDocument {
  _id?: ObjectId;
  partnerId: ObjectId;
  orderId?: ObjectId;
  orderNumber?: string;
  category: "ORDER_ISSUE" | "PAYOUT" | "KYC" | "VEHICLE" | "SAFETY_SOS" | "OTHER";
  priority: SupportTicketPriority;
  subject: string;
  description: string;
  status: SupportTicketStatus;
  adminResponse?: string;
  resolvedBy?: ObjectId;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface PartnerDocumentFile {
  _id?: ObjectId;
  partnerId: ObjectId;
  docType: DocumentType;
  storageKey: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  verificationStatus: DocumentVerificationStatus;
  rejectionReason?: string;
  verifiedBy?: ObjectId;
  verifiedAt?: Date;
  expiresAt?: Date;
  uploadedAt: Date;
  updatedAt: Date;
}

export interface PartnerAuditLogDocument {
  _id?: ObjectId;
  actorId?: ObjectId;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface OtpChallengeDocument {
  _id?: ObjectId;
  phone: string;
  purpose: "REGISTER" | "LOGIN";
  otpHash: string;
  attempts: number;
  maxAttempts: number;
  verifiedAt?: Date | null;
  consumedAt?: Date | null;
  expiresAt: Date;
  createdAt: Date;
}

export interface DispatchSettingsDocument {
  _id?: ObjectId;
  key: "GLOBAL";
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
  updatedBy?: ObjectId;
  updatedAt: Date;
}

export interface H3CellDocument {
  _id?: ObjectId;
  h3CellId: string;
  resolution: number;
  analyticsParentCellId: string;
  areaLabel?: string;
  center: GeoPoint;
  isServiceable: boolean;
  maxDispatchOrdersPerWindow?: number;
  activePartnerCount: number;
  availablePartnerCount: number;
  activeOrderCount: number;
  pendingOrderCount: number;
  avgPickupMins?: number;
  avgDeliveryMins?: number;
  lastActivityAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface DeliveryDispatchAttemptDocument {
  _id?: ObjectId;
  orderId: ObjectId;
  orderNumber: string;
  storeId: ObjectId;
  storeH3CellId: string;
  h3Resolution: number;
  ring: number;
  searchedCellsCount: number;
  eligiblePartnerIds: ObjectId[];
  selectedPartnerIds: ObjectId[];
  status: "OFFERED" | "NO_CANDIDATES" | "ESCALATED";
  createdAt: Date;
}

let deliveryIndexesPromise: Promise<void> | null = null;

export async function ensureDeliveryIndexes(db: Db): Promise<void> {
  if (!deliveryIndexesPromise) {
    deliveryIndexesPromise = (async () => {
      await Promise.all([
        db.collection(DELIVERY_COLLECTIONS.DELIVERY_PARTNERS).createIndexes([
          { key: { userId: 1 }, unique: true, name: "uniq_dp_user" },
          { key: { phone: 1 }, unique: true, name: "uniq_dp_phone" },
          {
            key: { email: 1 },
            unique: true,
            partialFilterExpression: { email: { $type: "string" } },
            name: "uniq_dp_email_sparse",
          },
          { key: { currentLocation: "2dsphere" }, name: "geo_dp_location" },
          {
            key: { approvalStatus: 1, isOnline: 1, activeDeliveryCount: 1 },
            name: "idx_dp_dispatch_eligibility",
          },
          {
            key: { approvalStatus: 1, isOnline: 1, h3CellId: 1, activeDeliveryCount: 1 },
            name: "idx_dp_h3_dispatch",
          },
          { key: { h3AnalyticsCellId: 1 }, name: "idx_dp_h3_analytics" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.PARTNER_LOCATIONS).createIndexes([
          { key: { partnerId: 1, recordedAt: -1 }, name: "idx_pl_partner_time" },
          { key: { h3CellId: 1, recordedAt: -1 }, name: "idx_pl_h3_time" },
          { key: { location: "2dsphere" }, name: "geo_pl_location" },
          { key: { expiresAt: 1 }, expireAfterSeconds: 0, name: "ttl_pl_retention" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.DELIVERY_OFFERS).createIndexes([
          {
            key: { orderId: 1, partnerId: 1, attemptNumber: 1 },
            unique: true,
            name: "uniq_do_order_partner_attempt",
          },
          { key: { partnerId: 1, status: 1, expiresAt: 1 }, name: "idx_do_partner_active" },
          { key: { status: 1, expiresAt: 1 }, name: "idx_do_expiry_sweep" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.DELIVERY_ASSIGNMENTS).createIndexes([
          { key: { orderId: 1 }, unique: true, name: "uniq_da_order" },
          { key: { partnerId: 1, status: 1, assignedAt: -1 }, name: "idx_da_partner_status" },
          { key: { status: 1, updatedAt: -1 }, name: "idx_da_status_updated" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.PARTNER_WALLETS).createIndexes([
          { key: { partnerId: 1 }, unique: true, name: "uniq_pw_partner" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.WALLET_TRANSACTIONS).createIndexes([
          { key: { idempotencyKey: 1 }, unique: true, name: "uniq_wt_idempotency" },
          { key: { partnerId: 1, createdAt: -1 }, name: "idx_wt_partner_time" },
          { key: { assignmentId: 1, type: 1 }, name: "idx_wt_assignment_type" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.PAYOUT_REQUESTS).createIndexes([
          { key: { idempotencyKey: 1 }, unique: true, name: "uniq_pr_idempotency" },
          { key: { partnerId: 1, requestedAt: -1 }, name: "idx_pr_partner_time" },
          { key: { status: 1, requestedAt: -1 }, name: "idx_pr_status" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.INCENTIVE_CAMPAIGNS).createIndexes([
          { key: { isActive: 1, period: 1, endAt: 1 }, name: "idx_ic_active_period" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.PARTNER_INCENTIVE_PROGRESS).createIndexes([
          {
            key: { partnerId: 1, campaignId: 1, periodKey: 1 },
            unique: true,
            name: "uniq_pip_partner_campaign_period",
          },
          { key: { partnerId: 1, updatedAt: -1 }, name: "idx_pip_partner_updated" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.DELIVERY_RATINGS).createIndexes([
          { key: { orderId: 1 }, unique: true, name: "uniq_dr_order" },
          { key: { partnerId: 1, createdAt: -1 }, name: "idx_dr_partner_time" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.SUPPORT_TICKETS).createIndexes([
          { key: { partnerId: 1, status: 1, createdAt: -1 }, name: "idx_st_partner_status" },
          { key: { priority: 1, status: 1, createdAt: -1 }, name: "idx_st_priority_status" },
          { key: { orderId: 1 }, name: "idx_st_order" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.PARTNER_DOCUMENTS).createIndexes([
          { key: { partnerId: 1, docType: 1 }, unique: true, name: "uniq_pdoc_partner_type" },
          { key: { verificationStatus: 1, updatedAt: -1 }, name: "idx_pdoc_status" },
          { key: { expiresAt: 1 }, name: "idx_pdoc_expiry" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.PARTNER_AUDIT_LOGS).createIndexes([
          { key: { entityType: 1, entityId: 1, createdAt: -1 }, name: "idx_pal_entity_time" },
          { key: { actorId: 1, createdAt: -1 }, name: "idx_pal_actor_time" },
          { key: { action: 1, createdAt: -1 }, name: "idx_pal_action_time" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.OTP_CHALLENGES).createIndexes([
          { key: { phone: 1, purpose: 1, createdAt: -1 }, name: "idx_otp_phone_purpose" },
          { key: { expiresAt: 1 }, expireAfterSeconds: 0, name: "ttl_otp_expiry" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.DISPATCH_SETTINGS).createIndexes([
          { key: { key: 1 }, unique: true, name: "uniq_ds_key" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.H3_CELLS).createIndexes([
          { key: { h3CellId: 1 }, unique: true, name: "uniq_h3_cell" },
          { key: { analyticsParentCellId: 1, isServiceable: 1 }, name: "idx_h3_parent_serviceable" },
          { key: { center: "2dsphere" }, name: "geo_h3_center" },
        ]),
        db.collection(DELIVERY_COLLECTIONS.DELIVERY_DISPATCH_ATTEMPTS).createIndexes([
          { key: { orderId: 1, createdAt: -1 }, name: "idx_dda_order_time" },
          { key: { storeH3CellId: 1, createdAt: -1 }, name: "idx_dda_cell_time" },
        ]),
      ]);
    })().catch((err) => {
      deliveryIndexesPromise = null;
      throw err;
    });
  }
  return deliveryIndexesPromise;
}
