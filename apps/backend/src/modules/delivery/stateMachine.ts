import type { OrderStatus, UserRole } from "@x-chicken/shared";
import { ApiError } from "@/lib/apiResponse";

/**
 * Authoritative server-side order lifecycle transitions.
 * Preserves legacy vendor direct transitions when no delivery partner is assigned,
 * and enforces full multi-stage partner verification once a rider is involved.
 */
export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["SEARCHING", "CANCELLED"],
  SEARCHING: ["OFFERED", "ASSIGNED", "NO_VENDOR_AVAILABLE", "CANCELLED"],
  OFFERED: ["ASSIGNED", "NO_VENDOR_AVAILABLE", "CANCELLED"],
  ASSIGNED: ["PREPARING", "ASSIGNED_TO_PARTNER", "CANCELLED"],
  PREPARING: ["READY_FOR_PICKUP", "ASSIGNED_TO_PARTNER", "CANCELLED"],
  READY_FOR_PICKUP: ["ASSIGNED_TO_PARTNER", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"],
  ASSIGNED_TO_PARTNER: ["PARTNER_ACCEPTED", "READY_FOR_PICKUP", "CANCELLED"],
  PARTNER_ACCEPTED: ["ARRIVED_AT_STORE", "PICKED_UP", "READY_FOR_PICKUP", "CANCELLED"],
  ARRIVED_AT_STORE: ["PICKED_UP", "READY_FOR_PICKUP", "CANCELLED"],
  PICKED_UP: ["OUT_FOR_DELIVERY", "FAILED_DELIVERY", "RETURN_REQUIRED"],
  OUT_FOR_DELIVERY: ["ARRIVED_AT_CUSTOMER", "DELIVERED", "FAILED_DELIVERY", "RETURN_REQUIRED"],
  ARRIVED_AT_CUSTOMER: ["DELIVERED", "FAILED_DELIVERY", "RETURN_REQUIRED"],
  FAILED_DELIVERY: ["OUT_FOR_DELIVERY", "RETURN_REQUIRED", "CANCELLED"],
  RETURN_REQUIRED: ["RETURNED"],
  RETURNED: [],
  DELIVERED: [],
  NO_VENDOR_AVAILABLE: ["SEARCHING", "CANCELLED"],
  CANCELLED: [],
};

export type TransitionActor = UserRole | "SYSTEM";

export const ACTOR_PERMITTED_TARGETS: Record<TransitionActor, OrderStatus[]> = {
  SYSTEM: ["SEARCHING", "OFFERED", "ASSIGNED_TO_PARTNER", "READY_FOR_PICKUP", "NO_VENDOR_AVAILABLE"],
  CUSTOMER: ["CANCELLED"],
  VENDOR: ["ASSIGNED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "DELIVERED"],
  DELIVERY_PARTNER: [
    "PARTNER_ACCEPTED",
    "ARRIVED_AT_STORE",
    "PICKED_UP",
    "OUT_FOR_DELIVERY",
    "ARRIVED_AT_CUSTOMER",
    "DELIVERED",
    "FAILED_DELIVERY",
    "RETURN_REQUIRED",
    "RETURNED",
  ],
  ADMIN: [
    "SEARCHING",
    "READY_FOR_PICKUP",
    "ASSIGNED_TO_PARTNER",
    "FAILED_DELIVERY",
    "RETURN_REQUIRED",
    "RETURNED",
    "CANCELLED",
  ],
};

export function assertValidOrderTransition(
  currentStatus: OrderStatus,
  nextStatus: OrderStatus,
  actor: TransitionActor,
  hasAssignedPartner = false
): void {
  const allowedTargets = ALLOWED_ORDER_TRANSITIONS[currentStatus] ?? [];
  if (!allowedTargets.includes(nextStatus)) {
    throw new ApiError(
      "CONFLICT",
      `Cannot transition order from ${currentStatus} to ${nextStatus}.`,
      409
    );
  }

  const actorAllowed = ACTOR_PERMITTED_TARGETS[actor] ?? [];
  if (!actorAllowed.includes(nextStatus)) {
    throw new ApiError(
      "FORBIDDEN",
      `Actor ${actor} is not authorized to set order status to ${nextStatus}.`,
      403
    );
  }

  // Prevent vendor from bypassing rider OTP/delivery once a delivery partner owns the trip
  if (
    actor === "VENDOR" &&
    hasAssignedPartner &&
    (nextStatus === "OUT_FOR_DELIVERY" || nextStatus === "DELIVERED")
  ) {
    throw new ApiError(
      "CONFLICT",
      "An assigned delivery partner is handling this delivery. Partner verification is required.",
      409
    );
  }
}
