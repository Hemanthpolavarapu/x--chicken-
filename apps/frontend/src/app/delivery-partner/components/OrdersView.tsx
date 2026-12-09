"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  Store,
  MapPin,
  Phone,
  Navigation,
  Clock,
  Bike,
  Flame,
  PackageCheck,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Lock,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import type {
  DeliveryAssignmentDTO,
  PartnerOrderTransitionInput,
  RoadRouteDTO,
} from "@x-chicken/shared";
import { apiRequest } from "@/lib/apiClient";
import type { TrackedCoords } from "../hooks/usePartnerGpsTracker";

const PartnerLiveMap = dynamic(
  () => import("./PartnerLiveMap").then((m) => m.PartnerLiveMap),
  { ssr: false }
);

interface OrdersViewProps {
  activeAssignment: DeliveryAssignmentDTO | null;
  isOnDuty: boolean;
  isTogglingDuty: boolean;
  partnerCoords?: TrackedCoords | null;
  h3CellId?: string;
  isGpsStale?: boolean;
  gpsError?: string | null;
  onGoOnDuty: () => void;
  onAssignmentUpdated: () => void;
  onTriggerSos: (orderId?: string) => void;
}

function buildMapsUrl(lat: number, lng: number, address: string): string {
  if (lat !== 0 && lng !== 0) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export function OrdersView({
  activeAssignment,
  isOnDuty,
  isTogglingDuty,
  partnerCoords,
  h3CellId,
  isGpsStale,
  gpsError,
  onGoOnDuty,
  onAssignmentUpdated,
  onTriggerSos,
}: OrdersViewProps) {
  const [activeTab, setActiveTab] = useState<"active" | "history">("active");
  const [packageVerified, setPackageVerified] = useState(false);
  const [deliveryOtp, setDeliveryOtp] = useState("");
  const [codCollected, setCodCollected] = useState(false);
  const [issueMode, setIssueMode] = useState<"none" | "failed" | "return" | "release">("none");
  const [issueReason, setIssueReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeRoute, setActiveRoute] = useState<RoadRouteDTO | null>(null);

  const [history, setHistory] = useState<DeliveryAssignmentDTO[]>([]);
  const [historyFilter, setHistoryFilter] = useState<string>("ALL");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [historyLoadedKey, setHistoryLoadedKey] = useState<string>("");
  const currentHistoryKey = `${historyPage}:${historyFilter}`;
  const historyLoading = activeTab === "history" && historyLoadedKey !== currentHistoryKey;

  const isPostPickup = Boolean(activeAssignment?.customerLocationRevealed);
  const routeTarget = isPostPickup ? "CUSTOMER" : "STORE";
  const roundedFromLat = partnerCoords ? partnerCoords.lat.toFixed(3) : "";
  const roundedFromLng = partnerCoords ? partnerCoords.lng.toFixed(3) : "";

  useEffect(() => {
    if (!activeAssignment || activeTab !== "active" || !partnerCoords) return;
    let active = true;
    const qs = new URLSearchParams({
      assignmentId: activeAssignment.id,
      target: routeTarget,
      fromLat: String(partnerCoords.lat),
      fromLng: String(partnerCoords.lng),
    });
    apiRequest<{ route: RoadRouteDTO }>(`/api/v1/delivery/partner/route?${qs.toString()}`)
      .then((res) => {
        if (active) setActiveRoute(res.route);
      })
      .catch(() => {
        // Keep last route if transient network hiccup occurs
      });
    return () => {
      active = false;
    };
  }, [activeAssignment, activeTab, partnerCoords, routeTarget, roundedFromLat, roundedFromLng]);

  useEffect(() => {
    if (activeTab !== "history") return;
    let active = true;
    const qs = new URLSearchParams({ page: String(historyPage), limit: "10" });
    if (historyFilter !== "ALL") qs.set("status", historyFilter);
    apiRequest<{
      historyAssignments: DeliveryAssignmentDTO[];
      pagination: { page: number; totalPages: number };
    }>(`/api/v1/delivery/partner/orders?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setHistory(res.historyAssignments);
        setHistoryTotalPages(res.pagination.totalPages);
      })
      .catch(() => {
        // Keep existing state on transient error
      })
      .finally(() => {
        if (active) setHistoryLoadedKey(currentHistoryKey);
      });
    return () => {
      active = false;
    };
  }, [activeTab, historyPage, historyFilter, currentHistoryKey]);

  const handleTransition = async (payload: PartnerOrderTransitionInput) => {
    if (!activeAssignment || submitting) return;
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        assignment: DeliveryAssignmentDTO;
        earningsCredited: number;
      }>(`/api/v1/delivery/partner/orders/${activeAssignment.id}/status`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      if (payload.status === "DELIVERED") {
        setNotice(`Delivery completed! ₹${res.earningsCredited} credited to your wallet.`);
        setDeliveryOtp("");
        setCodCollected(false);
        setPackageVerified(false);
      } else {
        setNotice(`Order updated to ${res.assignment.status.replace(/_/g, " ")}.`);
      }
      setIssueMode("none");
      setIssueReason("");
      onAssignmentUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update delivery status.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReleaseBeforePickup = async () => {
    if (!activeAssignment || submitting || issueReason.trim().length < 3) return;
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await apiRequest(`/api/v1/delivery/partner/orders/${activeAssignment.id}/release`, {
        method: "POST",
        body: JSON.stringify({ reason: issueReason.trim() }),
      });
      setIssueMode("none");
      setIssueReason("");
      setNotice("Order released back to X-Chicken H3 dispatch queue.");
      onAssignmentUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not release order.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex flex-col pb-24">
      <header className="sticky top-0 z-30 bg-white border-b border-gray-100 px-4 py-3 shadow-xs">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <h1 className="text-lg font-extrabold text-gray-900 tracking-tight">Delivery Orders</h1>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-red-50 text-[#D11243]">
            {activeAssignment ? "1 Active" : "0 Active"}
          </span>
        </div>
      </header>

      <div className="bg-white border-b border-gray-200">
        <div className="max-w-lg mx-auto grid grid-cols-2 text-center">
          <button
            type="button"
            onClick={() => setActiveTab("active")}
            className={`py-3 text-sm font-bold relative cursor-pointer ${
              activeTab === "active" ? "text-blue-900" : "text-gray-500"
            }`}
          >
            Active Order ({activeAssignment ? 1 : 0})
            {activeTab === "active" && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-900 rounded-t-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`py-3 text-sm font-bold relative cursor-pointer ${
              activeTab === "history" ? "text-blue-900" : "text-gray-500"
            }`}
          >
            Order History
            {activeTab === "history" && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-900 rounded-t-full" />
            )}
          </button>
        </div>
      </div>

      <main className="flex-1 max-w-lg mx-auto w-full p-4 space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
            {notice}
          </div>
        )}
        {(gpsError || isGpsStale) && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              {gpsError || "GPS sync is delayed (>2m). Keep location enabled for live road ETA."}
            </span>
          </div>
        )}

        {activeTab === "active" ? (
          !activeAssignment ? (
            <div className="bg-white rounded-3xl p-8 border border-gray-100 shadow-2xs text-center my-4 flex flex-col items-center">
              <div className="w-20 h-20 rounded-full bg-red-50 text-[#D11243] flex items-center justify-center mb-4">
                <Bike className="w-10 h-10" />
              </div>
              <h3 className="text-base font-extrabold text-gray-900">
                {isOnDuty ? "No active deliveries assigned" : "You are currently OFF DUTY"}
              </h3>
              <p className="text-xs text-gray-500 max-w-xs mt-1.5 leading-relaxed">
                {isOnDuty
                  ? "Standing by in your H3 hexagonal cell for nearby delivery requests."
                  : "Go ON DUTY to start sharing GPS and receiving H3 delivery offers."}
              </p>
              {!isOnDuty && (
                <button
                  type="button"
                  disabled={isTogglingDuty}
                  onClick={onGoOnDuty}
                  className="mt-5 py-2.5 px-6 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {isTogglingDuty ? "Going On Duty..." : "Go On Duty Now"}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Live Route & Hex Zone Map */}
              <div className="bg-white rounded-2xl border border-gray-200/90 shadow-sm p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-gray-900">
                    {isPostPickup ? "Road Route to Customer" : "Road Route to Vendor"}
                  </span>
                  {activeRoute ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold">
                      {activeRoute.distanceKm.toFixed(1)} km • ~{activeRoute.durationMins} min ETA
                    </span>
                  ) : (
                    <span className="text-[11px] text-gray-400 font-semibold">Calculating road ETA...</span>
                  )}
                </div>

                <PartnerLiveMap
                  partnerCoords={
                    partnerCoords
                      ? { lat: partnerCoords.lat, lng: partnerCoords.lng }
                      : null
                  }
                  pickupCoords={
                    !isPostPickup
                      ? {
                          lat: activeAssignment.storeCoordinates.lat,
                          lng: activeAssignment.storeCoordinates.lng,
                          label: activeAssignment.storeName,
                        }
                      : null
                  }
                  dropCoords={
                    isPostPickup && activeAssignment.customerCoordinates
                      ? {
                          lat: activeAssignment.customerCoordinates.lat,
                          lng: activeAssignment.customerCoordinates.lng,
                          label: activeAssignment.customerName,
                        }
                      : null
                  }
                  h3CellId={
                    isPostPickup
                      ? activeAssignment.customerH3CellId ?? h3CellId
                      : activeAssignment.storeH3CellId ?? h3CellId
                  }
                  routePolyline={activeRoute?.polyline}
                  heightClass="h-44"
                />
              </div>

              <div className="bg-white rounded-2xl border border-gray-200/90 shadow-sm overflow-hidden">
                <div className="bg-gray-50 px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">
                      Order ID
                    </span>
                    <span className="text-sm font-extrabold text-gray-900">
                      {activeAssignment.orderNumber}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onTriggerSos(activeAssignment.orderId)}
                      className="px-2.5 py-1 rounded-full bg-[#D11243] text-white text-[10px] font-extrabold tracking-wide cursor-pointer"
                    >
                      SOS
                    </button>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900">
                      <Clock className="w-3 h-3" />
                      {activeAssignment.status.replace(/_/g, " ")}
                    </span>
                  </div>
                </div>

                <div className="p-4 space-y-4">
                  {/* Pickup Store */}
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-red-50 text-[#D11243] flex items-center justify-center shrink-0 mt-0.5">
                      <Store className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-gray-400 uppercase">
                          PICKUP VENDOR
                        </span>
                        <span className="text-xs font-bold text-gray-600">
                          {!isPostPickup && activeRoute
                            ? `${activeRoute.distanceKm.toFixed(1)} km`
                            : `${activeAssignment.pickupDistanceKm.toFixed(1)} km`}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-gray-900">
                        {activeAssignment.storeName}
                      </div>
                      <div className="text-xs text-gray-500">{activeAssignment.storeAddress}</div>
                      <div className="flex gap-2 mt-2">
                        {activeAssignment.storePhone && (
                          <a
                            href={`tel:${activeAssignment.storePhone}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-700 hover:bg-gray-50"
                          >
                            <Phone className="w-3 h-3" /> Call Vendor
                          </a>
                        )}
                        <a
                          href={buildMapsUrl(
                            activeAssignment.storeCoordinates.lat,
                            activeAssignment.storeCoordinates.lng,
                            activeAssignment.storeAddress
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-900 text-[11px] font-bold hover:bg-blue-100"
                        >
                          <Navigation className="w-3 h-3" /> Open Maps to Store
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="border-l-2 border-dashed border-gray-200 ml-4 h-4 -my-2" />

                  {/* Customer Drop — Locked until authorized pickup confirmation */}
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isPostPickup
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-gray-100 text-gray-500"
                      }`}
                    >
                      {isPostPickup ? <MapPin className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-gray-400 uppercase">
                          CUSTOMER DROP
                        </span>
                        <span className="text-xs font-bold text-gray-600">
                          {isPostPickup && activeRoute
                            ? `${activeRoute.distanceKm.toFixed(1)} km`
                            : `${activeAssignment.dropDistanceKm.toFixed(1)} km`}
                        </span>
                      </div>
                      {isPostPickup ? (
                        <>
                          <div className="text-sm font-bold text-gray-900">
                            {activeAssignment.customerName}
                          </div>
                          <div className="text-xs text-gray-500">
                            {activeAssignment.customerAddressLine}
                            {activeAssignment.customerLandmark
                              ? `, Near ${activeAssignment.customerLandmark}`
                              : ""}
                            , {activeAssignment.customerCity} - {activeAssignment.customerPincode}
                          </div>
                          <div className="flex gap-2 mt-2">
                            {activeAssignment.customerPhone && (
                              <a
                                href={`tel:${activeAssignment.customerPhone}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-700 hover:bg-gray-50"
                              >
                                <Phone className="w-3 h-3" /> Call Customer
                              </a>
                            )}
                            {activeAssignment.customerCoordinates && (
                              <a
                                href={buildMapsUrl(
                                  activeAssignment.customerCoordinates.lat,
                                  activeAssignment.customerCoordinates.lng,
                                  `${activeAssignment.customerAddressLine}, ${activeAssignment.customerCity}`
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-900 text-[11px] font-bold hover:bg-emerald-100"
                              >
                                <Navigation className="w-3 h-3" /> Open Maps to Customer
                              </a>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm font-bold text-gray-700">
                            {activeAssignment.customerCity} - {activeAssignment.customerPincode}
                          </div>
                          <div className="text-xs text-gray-500">
                            Full customer name, phone, street address &amp; drop coordinates unlock after pickup verification.
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Items & Payment */}
                  <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 space-y-2">
                    <div className="text-xs font-bold text-gray-700 flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-[#D11243]" />
                      <span>Order Items ({activeAssignment.items.length})</span>
                    </div>
                    <div className="space-y-1">
                      {activeAssignment.items.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs text-gray-700">
                          <span>
                            {item.quantity}x {item.name} ({item.variantLabel})
                          </span>
                          {item.cutPreference && (
                            <span className="text-[11px] text-gray-500 bg-white px-1.5 py-0.5 rounded border border-gray-200">
                              {item.cutPreference}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-gray-200 pt-2 flex items-center justify-between text-xs font-bold">
                      <span className="text-gray-600">
                        Est. Earning: ₹{activeAssignment.estimatedEarnings}
                      </span>
                      <span
                        className={
                          activeAssignment.paymentMethod === "COD"
                            ? "text-amber-800 bg-amber-100 px-2 py-0.5 rounded"
                            : "text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded"
                        }
                      >
                        {activeAssignment.paymentMethod === "COD"
                          ? `Collect COD ₹${activeAssignment.totalAmount}`
                          : `Paid Online (₹${activeAssignment.totalAmount})`}
                      </span>
                    </div>
                  </div>

                  {/* Pre-Pickup Step 1: Arrived at Vendor */}
                  {(activeAssignment.status === "ASSIGNED_TO_PARTNER" ||
                    activeAssignment.status === "PARTNER_ACCEPTED") && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleTransition({ status: "ARRIVED_AT_STORE" })}
                      className="w-full py-3 px-4 rounded-xl bg-blue-900 hover:bg-blue-950 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Store className="w-4 h-4" />
                      )}
                      <span>ARRIVED AT VENDOR</span>
                    </button>
                  )}

                  {/* Pre-Pickup Step 2: Vendor Verification + Order Picked Up */}
                  {activeAssignment.status === "ARRIVED_AT_STORE" && (
                    <div className="space-y-3 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-blue-950 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-blue-700" />
                          Pickup Verification Status
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            activeAssignment.vendorPickupVerified
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {activeAssignment.vendorPickupVerified
                            ? "VERIFIED BY VENDOR"
                            : "AWAITING VENDOR"}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg bg-white border border-blue-100 text-xs text-gray-700 flex items-center justify-between gap-2">
                        <div>
                          Tell vendor Order ID:{" "}
                          <strong className="text-gray-900">{activeAssignment.orderNumber}</strong>
                        </div>
                        {!activeAssignment.vendorPickupVerified && (
                          <button
                            type="button"
                            onClick={() => onAssignmentUpdated()}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-800 hover:underline cursor-pointer shrink-0"
                          >
                            <RefreshCw className="w-3 h-3" /> Check
                          </button>
                        )}
                      </div>

                      <label className="flex items-start gap-2.5 text-xs text-gray-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={packageVerified}
                          onChange={(e) => setPackageVerified(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-gray-300"
                        />
                        <span>
                          <strong>Package Checklist:</strong> Sealed tamper-proof pouch verified,
                          order ID {activeAssignment.orderNumber} matches, and thermal bag secured.
                        </span>
                      </label>

                      <button
                        type="button"
                        disabled={
                          submitting || !packageVerified || !activeAssignment.vendorPickupVerified
                        }
                        onClick={() =>
                          void handleTransition({
                            status: "PICKED_UP",
                            packageVerified: true,
                          })
                        }
                        className="w-full py-3 px-4 rounded-xl bg-blue-900 hover:bg-blue-950 disabled:bg-gray-300 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <PackageCheck className="w-4 h-4" />
                        <span>ORDER PICKED UP</span>
                      </button>
                    </div>
                  )}

                  {/* Pre-Pickup Cancel/Release Option */}
                  {!isPostPickup && (
                    <div className="pt-2 border-t border-gray-100">
                      {issueMode === "release" ? (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                          <div className="text-xs font-bold text-amber-950">
                            Cancel / Release Pickup Back to Dispatch
                          </div>
                          <input
                            type="text"
                            value={issueReason}
                            onChange={(e) => setIssueReason(e.target.value)}
                            placeholder="e.g., Store closed or long preparation delay"
                            className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white text-xs"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setIssueMode("none");
                                setIssueReason("");
                              }}
                              className="flex-1 py-2 rounded-lg border border-gray-300 bg-white text-xs font-bold cursor-pointer"
                            >
                              Back
                            </button>
                            <button
                              type="button"
                              disabled={submitting || issueReason.trim().length < 3}
                              onClick={() => void handleReleaseBeforePickup()}
                              className="flex-1 py-2 rounded-lg bg-amber-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              Confirm Release
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIssueMode("release")}
                          className="w-full py-2 px-3 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 text-[11px] font-bold cursor-pointer"
                        >
                          Unable to Pick Up? Release Order to Dispatch
                        </button>
                      )}
                    </div>
                  )}

                  {/* Post-Pickup Steps */}
                  {activeAssignment.status === "PICKED_UP" && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleTransition({ status: "OUT_FOR_DELIVERY" })}
                      className="w-full py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Bike className="w-4 h-4" />
                      <span>Start Navigation to Customer (Out for Delivery)</span>
                    </button>
                  )}

                  {activeAssignment.status === "OUT_FOR_DELIVERY" && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleTransition({ status: "ARRIVED_AT_CUSTOMER" })}
                      className="w-full py-3 px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <MapPin className="w-4 h-4" />
                      <span>Confirm Arrival at Customer Location</span>
                    </button>
                  )}

                  {activeAssignment.status === "ARRIVED_AT_CUSTOMER" && (
                    <div className="space-y-3 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                      <div className="text-xs text-emerald-950 font-bold flex items-center justify-between">
                        <span>{activeAssignment.orderNumber}</span>
                        <span>{activeAssignment.customerName}</span>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-800 mb-1">
                          Customer 4-Digit Delivery OTP
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={deliveryOtp}
                          onChange={(e) => setDeliveryOtp(e.target.value.replace(/\D/g, ""))}
                          placeholder="Enter 4-digit OTP"
                          className="w-full px-3 py-2.5 rounded-xl border border-gray-300 bg-white text-sm font-bold tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>

                      {activeAssignment.paymentMethod === "COD" && (
                        <label className="flex items-center gap-2.5 text-xs font-bold text-amber-900 bg-amber-50 p-2.5 rounded-xl border border-amber-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={codCollected}
                            onChange={(e) => setCodCollected(e.target.checked)}
                            className="h-4 w-4 rounded border-amber-400"
                          />
                          <span>
                            Confirmed Cash Collected: ₹{activeAssignment.totalAmount}
                          </span>
                        </label>
                      )}

                      <button
                        type="button"
                        disabled={
                          submitting ||
                          deliveryOtp.length !== 4 ||
                          (activeAssignment.paymentMethod === "COD" && !codCollected)
                        }
                        onClick={() =>
                          void handleTransition({
                            status: "DELIVERED",
                            deliveryOtp,
                            codCollected:
                              activeAssignment.paymentMethod === "COD" ? codCollected : true,
                          })
                        }
                        className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Verify OTP &amp; Complete Delivery</span>
                      </button>
                    </div>
                  )}

                  {activeAssignment.status === "RETURN_REQUIRED" && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleTransition({ status: "RETURNED" })}
                      className="w-full py-3 px-4 rounded-xl bg-gray-900 hover:bg-black text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Confirm Order Returned to Store</span>
                    </button>
                  )}

                  {/* Failed Delivery / Return Workflow */}
                  {(activeAssignment.status === "PICKED_UP" ||
                    activeAssignment.status === "OUT_FOR_DELIVERY" ||
                    activeAssignment.status === "ARRIVED_AT_CUSTOMER") && (
                    <div className="pt-2 border-t border-gray-100">
                      {issueMode === "none" ? (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setIssueMode("failed")}
                            className="py-2 px-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" /> Customer Unreachable
                          </button>
                          <button
                            type="button"
                            onClick={() => setIssueMode("return")}
                            className="py-2 px-3 rounded-xl border border-red-200 bg-red-50 text-red-900 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Return to Store
                          </button>
                        </div>
                      ) : issueMode !== "release" ? (
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 space-y-2">
                          <div className="text-xs font-bold text-red-900">
                            {issueMode === "failed"
                              ? "Report Failed Delivery Reason"
                              : "Initiate Return to Store"}
                          </div>
                          <input
                            type="text"
                            value={issueReason}
                            onChange={(e) => setIssueReason(e.target.value)}
                            placeholder="e.g., Customer unreachable after 3 calls"
                            className="w-full px-3 py-2 rounded-lg border border-red-200 bg-white text-xs"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setIssueMode("none");
                                setIssueReason("");
                              }}
                              className="flex-1 py-2 rounded-lg border border-gray-300 bg-white text-xs font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={submitting || issueReason.trim().length < 3}
                              onClick={() =>
                                void handleTransition({
                                  status:
                                    issueMode === "failed" ? "FAILED_DELIVERY" : "RETURN_REQUIRED",
                                  reason: issueReason.trim(),
                                })
                              }
                              className="flex-1 py-2 rounded-lg bg-[#D11243] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              Submit
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        ) : (
          /* Order History Tab */
          <div className="space-y-3">
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
              {["ALL", "DELIVERED", "FAILED_DELIVERY", "RETURNED", "CANCELLED"].map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => {
                    setHistoryFilter(status);
                    setHistoryPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 cursor-pointer ${
                    historyFilter === status
                      ? "bg-gray-900 text-white"
                      : "bg-white text-gray-600 border border-gray-200"
                  }`}
                >
                  {status.replace(/_/g, " ")}
                </button>
              ))}
            </div>

            {historyLoading ? (
              <div className="bg-white rounded-2xl p-8 text-center text-xs text-gray-500 border border-gray-100">
                Loading order history...
              </div>
            ) : history.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center text-xs text-gray-500 border border-gray-100">
                No past orders found for this filter.
              </div>
            ) : (
              <>
                {history.map((order) => (
                  <div
                    key={order.id}
                    className="bg-white rounded-2xl p-4 border border-gray-100 shadow-2xs space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-gray-900">{order.orderNumber}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          order.status === "DELIVERED"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {order.status.replace(/_/g, " ")}
                      </span>
                    </div>
                    <div className="text-gray-600">
                      {order.storeName} → {order.customerName} ({order.customerCity})
                    </div>
                    <div className="border-t border-gray-100 pt-2 flex items-center justify-between">
                      <span className="text-gray-400">
                        {new Date(order.deliveredAt || order.assignedAt).toLocaleString("en-IN")}
                      </span>
                      <span className="font-extrabold text-emerald-700">
                        {order.status === "DELIVERED" ? `+₹${order.estimatedEarnings}` : "₹0"}
                      </span>
                    </div>
                  </div>
                ))}

                {historyTotalPages > 1 && (
                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      disabled={historyPage <= 1}
                      onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-xs font-bold disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> Prev
                    </button>
                    <span className="text-xs text-gray-500 font-semibold">
                      Page {historyPage} / {historyTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={historyPage >= historyTotalPages}
                      onClick={() => setHistoryPage((p) => p + 1)}
                      className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-xs font-bold disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                    >
                      Next <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
