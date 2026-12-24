"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { OrderDTO } from "@x-chicken/shared";
import { apiRequest, getApiBaseUrl } from "@/lib/apiClient";
import { PRODUCTS } from "@/data/products";
import {
  ShoppingBag,
  MapPin,
  Clock,
  XCircle,
  RefreshCw,
  Eye,
  X,
  Store,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Bike,
  KeyRound,
  Star,
} from "lucide-react";

interface OrdersPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const LIFECYCLE_STEPS = [
  { key: "ASSIGNED", label: "Accepted by Store" },
  { key: "PREPARING", label: "Freshly Preparing" },
  { key: "READY_FOR_PICKUP", label: "Ready for Pickup" },
  { key: "PARTNER_ACCEPTED", label: "Delivery Partner Assigned" },
  { key: "PICKED_UP", label: "Picked Up from Store" },
  { key: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
  { key: "DELIVERED", label: "Delivered" },
] as const;

function resolveStepIndex(status: string): number {
  if (status === "ASSIGNED_TO_PARTNER" || status === "ARRIVED_AT_STORE") {
    return LIFECYCLE_STEPS.findIndex((s) => s.key === "PARTNER_ACCEPTED");
  }
  if (status === "ARRIVED_AT_CUSTOMER") {
    return LIFECYCLE_STEPS.findIndex((s) => s.key === "OUT_FOR_DELIVERY");
  }
  return LIFECYCLE_STEPS.findIndex((s) => s.key === status);
}

function getPaymentStatusLabel(order: OrderDTO): string {
  if (order.paymentMethod === "COD") {
    return order.status === "DELIVERED"
      ? "Pay on Delivery • Collected"
      : "Pay on Delivery • Payment Pending";
  }
  return "Online • Pending";
}

export function CustomerOrdersSection() {
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [pagination, setPagination] = useState<OrdersPagination>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [trackedOrder, setTrackedOrder] = useState<OrderDTO | null>(null);
  const [trackedPartnerLoc, setTrackedPartnerLoc] = useState<{
    lat: number;
    lng: number;
    recordedAt: string;
  } | null>(null);
  const [trackedDeliveryOtp, setTrackedDeliveryOtp] = useState<string | null>(null);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const [ratingSuccess, setRatingSuccess] = useState<string | null>(null);

  const productImages = useMemo(
    () => new Map(PRODUCTS.map((p) => [p.id, p.image])),
    []
  );

  const loadOrders = useCallback(async (page = 1) => {
    setError(null);
    try {
      const res = await apiRequest<{
        orders: OrderDTO[];
        pagination?: OrdersPagination;
      }>(`/api/v1/orders?page=${page}&limit=10`);
      setOrders(res.orders);
      if (res.pagination) {
        setPagination(res.pagination);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load your orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders(1);
  }, [loadOrders]);

  const trackedOrderIdRef = useRef<string | null>(null);
  useEffect(() => {
    trackedOrderIdRef.current = trackedOrder?.id ?? null;
  }, [trackedOrder]);

  const activeOrderId = useMemo(() => {
    const activeStatuses = [
      "PENDING",
      "SEARCHING",
      "OFFERED",
      "ASSIGNED",
      "PREPARING",
      "READY_FOR_PICKUP",
      "ASSIGNED_TO_PARTNER",
      "PARTNER_ACCEPTED",
      "ARRIVED_AT_STORE",
      "PICKED_UP",
      "OUT_FOR_DELIVERY",
      "ARRIVED_AT_CUSTOMER",
    ];
    if (trackedOrder && activeStatuses.includes(trackedOrder.status)) {
      return trackedOrder.id;
    }
    return orders.find((o) => activeStatuses.includes(o.status))?.id ?? null;
  }, [orders, trackedOrder]);

  // Realtime SSE updates for the first active order or currently tracked order
  useEffect(() => {
    if (!activeOrderId) return;

    const es = new EventSource(
      `${getApiBaseUrl()}/api/v1/orders/${activeOrderId}/stream`,
      { withCredentials: true }
    );
    es.addEventListener("order_update", (event) => {
      try {
        const updated = JSON.parse((event as MessageEvent).data) as OrderDTO;
        setOrders((prev) =>
          prev.map((o) =>
            o.id === updated.id &&
              (o.status !== updated.status || o.updatedAt !== updated.updatedAt)
              ? updated
              : o
          )
        );
        if (trackedOrderIdRef.current === updated.id) {
          setTrackedOrder((prev) =>
            prev && (prev.status !== updated.status || prev.updatedAt !== updated.updatedAt)
              ? updated
              : prev
          );
        }
      } catch {
        // ignore parse error
      }
    });
    return () => es.close();
  }, [activeOrderId]);

  const handleOpenTracking = async (order: OrderDTO) => {
    setTrackedOrder(order);
    setTrackedPartnerLoc(null);
    setTrackedDeliveryOtp(null);
    setRatingSuccess(null);
    setRatingComment("");
    try {
      const res = await apiRequest<{
        order: OrderDTO;
        partnerLiveLocation?: { lat: number; lng: number; recordedAt: string } | null;
        deliveryOtp?: string | null;
      }>(`/api/v1/orders/${order.id}`);
      setTrackedOrder(res.order);
      setTrackedPartnerLoc(res.partnerLiveLocation ?? null);
      setTrackedDeliveryOtp(res.deliveryOtp ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load order tracking.");
    }
  };

  const handleRateDelivery = async () => {
    if (!trackedOrder || ratingSubmitting) return;
    setRatingSubmitting(true);
    try {
      await apiRequest(`/api/v1/orders/${trackedOrder.id}/rate-delivery`, {
        method: "POST",
        body: JSON.stringify({
          rating: ratingValue,
          comment: ratingComment.trim() || undefined,
        }),
      });
      setRatingSuccess("Thank you for rating your delivery partner!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit rating.");
    } finally {
      setRatingSubmitting(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setError(null);
    try {
      await apiRequest(`/api/v1/orders/${orderId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Cancelled by customer" }),
      });
      await loadOrders(pagination.page);
      if (trackedOrder?.id === orderId) {
        const refreshed = await apiRequest<{ order: OrderDTO }>(
          `/api/v1/orders/${orderId}`
        );
        setTrackedOrder(refreshed.order);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel order.");
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-xs font-semibold text-gray-500">
        Loading your order history...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-black text-gray-900">My Orders</h2>
          <p className="text-xs text-gray-500">
            {pagination.total} {pagination.total === 1 ? "order" : "orders"} placed
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadOrders(pagination.page)}
          className="px-3 py-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-[#D11243] flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => loadOrders(pagination.page)}
            className="underline font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-3">
          <ShoppingBag className="w-10 h-10 text-gray-300 mx-auto" />
          <p className="text-sm font-bold text-gray-800">
            You haven&apos;t placed an order yet.
          </p>
          <p className="text-xs text-gray-500">
            Explore our fresh, never-frozen chicken cuts to place your first order.
          </p>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 rounded-xl bg-[#D11243] hover:bg-[#B00E37] text-white text-xs font-bold"
          >
            Shop Fresh Cuts
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.id}
              className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4 shadow-2xs"
            >
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-sm text-gray-900">
                      {order.orderNumber}
                    </span>
                    <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-rose-50 text-[#D11243]">
                      {order.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Placed on {new Date(order.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="text-right space-y-0.5">
                  <p className="font-black text-base text-gray-900">₹{order.totalAmount}</p>
                  <p className="text-[11px] font-semibold text-gray-500 flex items-center justify-end gap-1">
                    <CreditCard className="w-3 h-3" />
                    {getPaymentStatusLabel(order)}
                  </p>
                </div>
              </div>

              {/* Items with images */}
              <div className="divide-y divide-gray-100">
                {order.items.map((item, idx) => {
                  const imgSrc = productImages.get(item.productId) || "/images/products/prod-2.jpg";
                  return (
                    <div
                      key={idx}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={imgSrc}
                          alt={item.name}
                          className="w-11 h-11 rounded-lg object-cover border border-gray-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-gray-900 truncate">{item.name}</p>
                          <p className="text-gray-500">
                            {item.variantLabel} • Qty {item.quantity}
                          </p>
                        </div>
                      </div>
                      <span className="font-bold text-gray-900 shrink-0">₹{item.lineTotal}</span>
                    </div>
                  );
                })}
              </div>

              {/* Price Breakdown */}
              <div className="bg-gray-50 rounded-xl p-3 text-xs space-y-1">
                <div className="flex justify-between text-gray-600">
                  <span>Item Subtotal</span>
                  <span>₹{order.subtotal}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Delivery Charges</span>
                  <span>{order.deliveryFee === 0 ? "FREE (₹0)" : `₹${order.deliveryFee}`}</span>
                </div>
                {order.discount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Discount {order.promoCode ? `(${order.promoCode})` : ""}</span>
                    <span>-₹{order.discount}</span>
                  </div>
                )}
                <div className="flex justify-between font-black text-gray-900 pt-1 border-t border-gray-200">
                  <span>Final Amount</span>
                  <span className="text-[#D11243]">₹{order.totalAmount}</span>
                </div>
              </div>

              {/* Address & Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                <div className="flex items-start gap-1.5 text-gray-600 max-w-md">
                  <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
                  <span>
                    {order.deliveryAddress.recipientName} ({order.deliveryAddress.phone}) —{" "}
                    {order.deliveryAddress.addressLine}, {order.deliveryAddress.city} -{" "}
                    {order.deliveryAddress.pincode}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  {["PENDING", "SEARCHING", "OFFERED", "NO_VENDOR_AVAILABLE"].includes(
                    order.status
                  ) && (
                      <button
                        type="button"
                        onClick={() => handleCancelOrder(order.id)}
                        className="px-3 py-1.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Cancel
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => handleOpenTracking(order)}
                    className="px-3.5 py-1.5 rounded-xl bg-gray-900 hover:bg-black text-white font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> View / Track Order
                  </button>
                </div>
              </div>
            </div>
          ))}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs">
              <span className="text-gray-500">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => loadOrders(pagination.page - 1)}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white disabled:opacity-40 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => loadOrders(pagination.page + 1)}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white disabled:opacity-40 font-bold flex items-center gap-1 cursor-pointer"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* View / Track Order Modal */}
      {trackedOrder && (() => {
        const currentIdx = resolveStepIndex(trackedOrder.status);
        const isTerminalAlert =
          trackedOrder.status === "CANCELLED" ||
          trackedOrder.status === "NO_VENDOR_AVAILABLE" ||
          trackedOrder.status === "FAILED_DELIVERY" ||
          trackedOrder.status === "RETURN_REQUIRED" ||
          trackedOrder.status === "RETURNED";
        const progressPercent = isTerminalAlert
          ? 0
          : Math.max(
              8,
              Math.round(((Math.max(0, currentIdx) + 1) / LIFECYCLE_STEPS.length) * 100)
            );

        return (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setTrackedOrder(null)}
          >
            <div
              className="bg-white rounded-3xl shadow-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto overflow-x-hidden border border-gray-100"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Branded Modal Header */}
              <div className="bg-gradient-to-r from-[#5E0C1E] via-[#7D142B] to-[#9E1C36] text-white p-5 sm:p-6 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-black uppercase tracking-widest text-rose-200">
                        Live Order Tracking
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                          trackedOrder.status === "DELIVERED"
                            ? "bg-emerald-400/20 text-emerald-200 border border-emerald-300/30"
                            : isTerminalAlert
                            ? "bg-red-400/20 text-red-100 border border-red-300/30"
                            : "bg-white/15 text-white border border-white/20"
                        }`}
                      >
                        {trackedOrder.status.replace(/_/g, " ")}
                      </span>
                    </div>
                    <h3 className="font-black text-lg sm:text-xl tracking-tight truncate">
                      Order {trackedOrder.orderNumber}
                    </h3>
                    <p className="text-[11px] text-rose-100/80 flex items-center gap-1.5">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>Placed {new Date(trackedOrder.createdAt).toLocaleString()}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setTrackedOrder(null)}
                    aria-label="Close tracking modal"
                    className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {!isTerminalAlert && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-rose-100">
                      <span>
                        {trackedOrder.status === "DELIVERED"
                          ? "Order completed"
                          : currentIdx >= 0
                          ? LIFECYCLE_STEPS[currentIdx]?.label
                          : "Finding nearest store"}
                      </span>
                      <span>{progressPercent}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all duration-500"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {isTerminalAlert && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex items-center gap-2.5 text-xs text-[#9E1C36] font-semibold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>
                      This order is currently{" "}
                      <strong>{trackedOrder.status.replace(/_/g, " ").toLowerCase()}</strong>.
                    </span>
                  </div>
                )}

                {/* Partner & Delivery OTP Card */}
                {trackedOrder.partnerName && (
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/60 border border-emerald-200 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                          <Bike className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                            Delivery Partner
                          </p>
                          <p className="text-sm font-black text-emerald-950 truncate">
                            {trackedOrder.partnerName}
                          </p>
                        </div>
                      </div>
                      {trackedPartnerLoc && (
                        <span className="px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-[10px] font-bold text-emerald-700 inline-flex items-center gap-1 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Live GPS
                        </span>
                      )}
                    </div>

                    {trackedDeliveryOtp && (
                      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white border border-emerald-200/80 shadow-2xs">
                        <div className="flex items-center gap-2 text-xs text-emerald-900 font-bold">
                          <KeyRound className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Share Delivery OTP</span>
                        </div>
                        <span className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-mono font-black text-sm tracking-[0.25em]">
                          {trackedDeliveryOtp}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Connected Vertical Fulfillment Stepper */}
                <div className="space-y-3">
                  <p className="text-[11px] font-black uppercase tracking-wider text-gray-400">
                    Fulfillment Progress
                  </p>
                  <div className="pl-1">
                    {LIFECYCLE_STEPS.map((step, idx) => {
                      const reached = !isTerminalAlert && currentIdx >= idx;
                      const isCurrent =
                        !isTerminalAlert &&
                        currentIdx === idx &&
                        trackedOrder.status !== "DELIVERED";
                      const isLast = idx === LIFECYCLE_STEPS.length - 1;

                      return (
                        <div key={step.key} className="flex items-stretch gap-3">
                          <div className="flex flex-col items-center">
                            <div
                              className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${
                                isCurrent
                                  ? "bg-[#D11243] border-[#D11243] text-white ring-4 ring-rose-100"
                                  : reached
                                  ? "bg-emerald-600 border-emerald-600 text-white"
                                  : "bg-white border-gray-200 text-gray-300"
                              }`}
                            >
                              {reached ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <span className="w-1.5 h-1.5 rounded-full bg-gray-300" />
                              )}
                            </div>
                            {!isLast && (
                              <div
                                className={`w-0.5 flex-1 min-h-4 my-1 rounded-full ${
                                  !isTerminalAlert && currentIdx > idx
                                    ? "bg-emerald-500"
                                    : "bg-gray-200"
                                }`}
                              />
                            )}
                          </div>

                          <div className={`pb-3.5 pt-0.5 flex-1 flex items-center justify-between gap-2 text-xs ${isLast ? "pb-0" : ""}`}>
                            <span
                              className={
                                isCurrent
                                  ? "font-black text-[#D11243]"
                                  : reached
                                  ? "font-bold text-gray-900"
                                  : "font-medium text-gray-400"
                              }
                            >
                              {step.label}
                            </span>
                            {isCurrent && (
                              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-[#D11243] text-[10px] font-black">
                                In Progress
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Compact Order & Delivery Info */}
                <div className="p-3.5 rounded-2xl bg-[#F8F9FB] border border-gray-200/80 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-500 font-medium flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-[#D11243]" />
                      {trackedOrder.storeName || "Assigning nearest store"}
                    </span>
                    <span className="font-black text-gray-900">
                      ₹{trackedOrder.totalAmount} •{" "}
                      {trackedOrder.items.reduce((sum, i) => sum + i.quantity, 0)} items
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-600 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
                    <span>
                      {trackedOrder.deliveryAddress.addressLine}, {trackedOrder.deliveryAddress.city}{" "}
                      - {trackedOrder.deliveryAddress.pincode}
                    </span>
                  </p>
                </div>

                {/* Rating Card */}
                {trackedOrder.status === "DELIVERED" && trackedOrder.partnerId && (
                  <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3 text-xs">
                    <div>
                      <p className="font-black text-gray-900">Rate Your Delivery Partner</p>
                      <p className="text-[11px] text-gray-600">
                        How was your delivery experience with {trackedOrder.partnerName || "our partner"}?
                      </p>
                    </div>
                    {ratingSuccess ? (
                      <p className="text-emerald-700 font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{ratingSuccess}</span>
                      </p>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setRatingValue(star)}
                              className={`flex-1 py-2 rounded-xl border font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                ratingValue >= star
                                  ? "bg-amber-400 border-amber-500 text-white shadow-2xs"
                                  : "bg-white border-gray-200 text-gray-400 hover:text-amber-500"
                              }`}
                            >
                              <Star className={`w-3.5 h-3.5 ${ratingValue >= star ? "fill-current" : ""}`} />
                              <span>{star}</span>
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={ratingComment}
                          onChange={(e) => setRatingComment(e.target.value)}
                          placeholder="Optional feedback..."
                          className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs focus:outline-none focus:border-amber-400"
                        />
                        <button
                          type="button"
                          disabled={ratingSubmitting}
                          onClick={() => void handleRateDelivery()}
                          className="w-full py-2.5 rounded-xl bg-[#D11243] hover:bg-[#B00E37] text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          {ratingSubmitting ? "Submitting..." : "Submit Rating"}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
