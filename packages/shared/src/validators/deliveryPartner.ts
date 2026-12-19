import { z } from "zod";
import { emailSchema, passwordSchema } from "./auth";
import { coordinatesSchema } from "./vendor";

export const indianMobileSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number");

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{4,6}$/, "Enter a valid numeric OTP");

export const deliveryPinSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "Delivery OTP must be a 4-digit code");

export const partnerPinSchema = z
  .string()
  .trim()
  .regex(/^\d{4,6}$/, "Partner PIN must be 4 to 6 digits");

export const vehicleTypeSchema = z.enum(["BIKE", "SCOOTER", "BICYCLE", "EV_BIKE"]);

export const documentTypeSchema = z.enum([
  "PROFILE_PHOTO",
  "DRIVING_LICENCE",
  "VEHICLE_RC",
  "IDENTITY_PROOF",
  "BANK_PROOF",
]);

export const requestPartnerOtpSchema = z.object({
  phone: indianMobileSchema,
  purpose: z.enum(["REGISTER", "LOGIN"]).default("LOGIN"),
});

export const verifyPartnerOtpSchema = z.object({
  phone: indianMobileSchema,
  otp: otpCodeSchema,
  purpose: z.enum(["REGISTER", "LOGIN"]).default("LOGIN"),
  deviceLabel: z.string().trim().max(80).optional(),
});

export const registerPartnerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(80),
  phone: indianMobileSchema,
  email: emailSchema.optional().or(z.literal("")),
  password: passwordSchema,
  otp: otpCodeSchema,
});

export const signupPartnerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(80),
  email: emailSchema,
  phone: indianMobileSchema,
  password: passwordSchema,
  city: z.string().trim().min(2, "City is required").max(80).optional().or(z.literal("")),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter a valid 6-digit pincode")
    .optional()
    .or(z.literal("")),
  vehicleType: vehicleTypeSchema.default("BIKE"),
  vehicleRegistrationNumber: z
    .string()
    .trim()
    .min(4, "Enter a valid vehicle registration number")
    .max(20)
    .transform((v) => v.toUpperCase().replace(/\s+/g, ""))
    .optional()
    .or(z.literal("")),
});

export type SignupPartnerInput = z.infer<typeof signupPartnerSchema>;

export const loginPartnerPasswordSchema = z.object({
  phone: indianMobileSchema,
  password: z.string().min(1, "Password is required").max(128),
  deviceLabel: z.string().trim().max(80).optional(),
});

export const partnerOnboardingSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: emailSchema.optional().or(z.literal("")),
  addressLine: z.string().trim().min(5, "Address is required").max(250),
  city: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit pincode"),
  vehicleType: vehicleTypeSchema,
  vehicleRegistrationNumber: z
    .string()
    .trim()
    .min(4)
    .max(20)
    .transform((v) => v.toUpperCase().replace(/\s+/g, "")),
  drivingLicenceNumber: z
    .string()
    .trim()
    .min(6)
    .max(30)
    .transform((v) => v.toUpperCase().replace(/\s+/g, "")),
  drivingLicenceExpiry: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  emergencyContactName: z.string().trim().min(2).max(80),
  emergencyContactPhone: indianMobileSchema,
});

export const partnerBankDetailsSchema = z.object({
  accountHolderName: z.string().trim().min(2).max(100),
  bankName: z.string().trim().min(2).max(100),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{9,18}$/, "Enter a valid 9-18 digit bank account number"),
  ifscCode: z
    .string()
    .trim()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Enter a valid 11-character IFSC code")
    .transform((v) => v.toUpperCase()),
  upiId: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z]{2,32}$/, "Enter a valid UPI ID")
    .optional()
    .or(z.literal("")),
});

export const partnerAvailabilitySchema = z.object({
  isOnline: z.boolean(),
  coordinates: coordinatesSchema.optional(),
  accuracyMeters: z.number().min(0).max(5000).optional(),
});

export const partnerLocationUpdateSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(500),
  heading: z.number().min(0).max(360).optional(),
  speedMps: z.number().min(0).max(60).optional(),
  activeOrderId: z.string().trim().optional(),
  recordedAt: z.string().datetime().optional(),
});

export const vendorPickupVerifySchema = z.object({
  orderNumber: z.string().trim().min(3, "Order ID is required").max(60).optional().or(z.literal("")),
  partnerId: z.string().trim().optional(),
  notes: z.string().trim().max(250).optional(),
});

export const partnerReleaseOrderSchema = z.object({
  reason: z.string().trim().min(3, "Provide a valid reason").max(250),
});

export const rejectDeliveryOfferSchema = z.object({
  reason: z.string().trim().min(2).max(200).default("Unable to take delivery"),
});

export const partnerOrderTransitionSchema = z.object({
  status: z.enum([
    "ARRIVED_AT_STORE",
    "PICKED_UP",
    "OUT_FOR_DELIVERY",
    "ARRIVED_AT_CUSTOMER",
    "DELIVERED",
    "FAILED_DELIVERY",
    "RETURN_REQUIRED",
    "RETURNED",
  ]),
  packageVerified: z.boolean().optional(),
  deliveryOtp: deliveryPinSchema.optional(),
  codCollected: z.boolean().optional(),
  reason: z.string().trim().max(250).optional(),
  coordinates: coordinatesSchema.optional(),
});

export const payoutRequestSchema = z.object({
  amount: z.number().positive().max(100000),
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
});

export const supportTicketCreateSchema = z.object({
  orderId: z.string().trim().optional(),
  category: z.enum(["ORDER_ISSUE", "PAYOUT", "KYC", "VEHICLE", "SAFETY_SOS", "OTHER"]),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "SOS"]).default("MEDIUM"),
  subject: z.string().trim().min(3).max(140),
  description: z.string().trim().min(5).max(1500),
});

export const deliveryRatingCreateSchema = z.object({
  orderId: z.string().trim().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(400).optional(),
});

export const adminPartnerApprovalSchema = z.object({
  approvalStatus: z.enum(["APPROVED", "REJECTED", "SUSPENDED", "UNDER_REVIEW"]),
  reason: z.string().trim().max(300).optional(),
});

export const adminDocumentVerifySchema = z.object({
  verificationStatus: z.enum(["VERIFIED", "REJECTED", "EXPIRED"]),
  rejectionReason: z.string().trim().max(300).optional(),
  expiresAt: z.string().datetime().optional(),
});

export const adminDispatchConfigSchema = z.object({
  h3Resolution: z.number().int().min(7).max(10).default(8),
  analyticsH3Resolution: z.number().int().min(6).max(9).default(7),
  maxH3Rings: z.number().int().min(1).max(10).default(5),
  offerBatchSize: z.number().int().min(1).max(5).default(3),
  riderSearchRadiusKm: z.number().min(1).max(25),
  offerExpirySec: z.number().int().min(15).max(180),
  maxOfferAttempts: z.number().int().min(1).max(20),
  basePayAmount: z.number().min(10).max(500),
  perKmRate: z.number().min(0).max(100),
  baseDistanceKm: z.number().min(0.5).max(10),
  minPayoutAmount: z.number().min(50).max(5000),
  locationRetentionDays: z.number().int().min(1).max(90),
});

export type RequestPartnerOtpInput = z.infer<typeof requestPartnerOtpSchema>;
export type VerifyPartnerOtpInput = z.infer<typeof verifyPartnerOtpSchema>;
export type RegisterPartnerInput = z.infer<typeof registerPartnerSchema>;
export type LoginPartnerPasswordInput = z.infer<typeof loginPartnerPasswordSchema>;
export type PartnerOnboardingInput = z.infer<typeof partnerOnboardingSchema>;
export type PartnerBankDetailsInput = z.infer<typeof partnerBankDetailsSchema>;
export type PartnerAvailabilityInput = z.infer<typeof partnerAvailabilitySchema>;
export type PartnerLocationUpdateInput = z.infer<typeof partnerLocationUpdateSchema>;
export type VendorPickupVerifyInput = z.infer<typeof vendorPickupVerifySchema>;
export type PartnerReleaseOrderInput = z.infer<typeof partnerReleaseOrderSchema>;
export type RejectDeliveryOfferInput = z.infer<typeof rejectDeliveryOfferSchema>;
export type PartnerOrderTransitionInput = z.infer<typeof partnerOrderTransitionSchema>;
export type PayoutRequestInput = z.infer<typeof payoutRequestSchema>;
export type SupportTicketCreateInput = z.infer<typeof supportTicketCreateSchema>;
export type DeliveryRatingCreateInput = z.infer<typeof deliveryRatingCreateSchema>;
export type AdminPartnerApprovalInput = z.infer<typeof adminPartnerApprovalSchema>;
export type AdminDocumentVerifyInput = z.infer<typeof adminDocumentVerifySchema>;
export type AdminDispatchConfigInput = z.infer<typeof adminDispatchConfigSchema>;
