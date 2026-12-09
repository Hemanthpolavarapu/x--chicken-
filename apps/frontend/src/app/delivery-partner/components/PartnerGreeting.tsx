"use client";

import React from "react";
import dynamic from "next/dynamic";
import {
  Bike,
  ShieldCheck,
  Clock,
  Star,
  CheckCircle2,
  TrendingUp,
  MapPin,
  RefreshCw,
  Navigation,
  AlertTriangle,
  Package,
  Hexagon,
  BellRing,
} from "lucide-react";
import type { PartnerDashboardDTO } from "@x-chicken/shared";
import type { GpsStatus, TrackedCoords } from "../hooks/usePartnerGpsTracker";

const PartnerLiveMap = dynamic(
  () => import("./PartnerLiveMap").then((m) => m.PartnerLiveMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-44 rounded-2xl bg-gray-100 border border-gray-200 flex items-center justify-center text-xs text-gray-500">
        Loading live map...
      </div>
    ),
  }
);

interface PartnerGreetingProps {
  dashboard: PartnerDashboardDTO;
  isTogglingDuty: boolean;
  onToggleDuty: () => void;
  gpsStatus: GpsStatus;
  gpsError: string | null;
  currentCoords: TrackedCoords | null;
  h3CellId?: string;
  isGpsStale?: boolean;
  lastSyncedAt: string | null;
  pendingBufferCount: number;
  onRefreshGps: () => void;
  onOpenOrders: () => void;
  onRefreshDashboard?: () => void;
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

export function PartnerGreeting({
  dashboard,
  isTogglingDuty,
  onToggleDuty,
  gpsStatus,
  gpsError,
  currentCoords,
  h3CellId,
  isGpsStale,
  lastSyncedAt,
  pendingBufferCount,
  onRefreshGps,
  onOpenOrders,
  onRefreshDashboard,
}: PartnerGreetingProps) {
  const { partner, earnings, onlineDurationMinutesToday, performance, activeAssignment, pendingOffers } = dashboard;
  const activeH3Cell = h3CellId ?? partner.h3CellId ?? partner.lastLocation?.h3CellId;
  const isOnDuty = partner.isOnline;

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 4 && hour < 12) return { text: "Good Morning", emoji: "☀️" };
    if (hour >= 12 && hour < 17) return { text: "Good Afternoon", emoji: "🌤️" };
    return { text: "Good Evening", emoji: "🌙" };
  };

  const { text: timeGreeting, emoji: timeEmoji } = getGreeting();

  const gpsBadge = (() => {
    switch (gpsStatus) {
      case "active":
        return {
          label: currentCoords?.accuracyMeters
            ? `GPS Active (±${currentCoords.accuracyMeters}m)`
            : "GPS Active",
          tone: "bg-emerald-50 text-emerald-800 border-emerald-200",
        };
      case "requesting":
        return {
          label: "Acquiring GPS...",
          tone: "bg-blue-50 text-blue-800 border-blue-200",
        };
      case "weak_accuracy":
        return {
          label: "Weak GPS Signal",
          tone: "bg-amber-50 text-amber-800 border-amber-200",
        };
      case "offline_buffered":
        return {
          label: `Offline • ${pendingBufferCount} buffered`,
          tone: "bg-amber-50 text-amber-800 border-amber-200",
        };
      case "permission_denied":
        return {
          label: "GPS Permission Denied",
          tone: "bg-red-50 text-red-800 border-red-200",
        };
      case "error":
      case "unsupported":
        return {
          label: "GPS Unavailable",
          tone: "bg-red-50 text-red-800 border-red-200",
        };
      default:
        return {
          label: "GPS Idle (Off Duty)",
          tone: "bg-gray-100 text-gray-600 border-gray-200",
        };
    }
  })();

  return (
    <section className="px-4 py-5 flex flex-col gap-4 max-w-lg mx-auto w-full">
      {/* Greeting Header */}
      <div className="flex items-center justify-between bg-white rounded-2xl p-4 border border-gray-100 shadow-2xs">
        <div>
          <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">
            Hi {partner.fullName}
          </p>
          <h1 className="text-xl font-extrabold text-gray-900 tracking-tight flex items-center gap-1.5 mt-0.5">
            <span>{timeGreeting}</span>
            <span role="img" aria-label="greeting">
              {timeEmoji}
            </span>
          </h1>
        </div>

        <div className="text-right">
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-50 border border-gray-200 text-xs font-bold text-gray-700">
            <Clock className="w-3.5 h-3.5 text-gray-500" />
            <span>{formatDuration(onlineDurationMinutesToday)} online</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            {partner.city || "Service Area"}
          </p>
        </div>
      </div>

      {/* Duty Status Card */}
      {!isOnDuty ? (
        <div className="bg-white border border-gray-200/80 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center shrink-0 text-gray-600">
              <Bike className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-sm font-bold text-gray-900">You are Off Duty</h2>
              <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                Go on duty to share live GPS with dispatch and receive nearby X-Chicken delivery requests.
              </p>
              <button
                type="button"
                disabled={isTogglingDuty}
                onClick={onToggleDuty}
                className="mt-3 w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold transition-all shadow-xs active:scale-98 cursor-pointer"
              >
                {isTogglingDuty ? "Updating Duty Status..." : "Go On Duty Now"}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-emerald-950">You are On Duty</h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-200 text-emerald-900">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping" />
                  LIVE
                </span>
              </div>
              <p className="text-xs text-emerald-800 mt-0.5 leading-relaxed">
                {activeAssignment
                  ? `Active delivery ${activeAssignment.orderNumber} (${activeAssignment.status.replace(/_/g, " ")}).`
                  : "Connected to X-Chicken dispatch. Ready for nearby express orders."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Quick Summary Tiles */}
      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="bg-white rounded-2xl p-3 border border-gray-100 shadow-2xs">
          <div className="text-lg font-black text-gray-900">
            {earnings.todayCompletedDeliveries}
          </div>
          <div className="text-[10px] font-bold text-gray-500 uppercase mt-0.5">
            Today Trips
          </div>
        </div>
        <div className="bg-white rounded-2xl p-3 border border-gray-100 shadow-2xs">
          <div className="text-lg font-black text-emerald-700">₹{earnings.todayEarnings}</div>
          <div className="text-[10px] font-bold text-gray-500 uppercase mt-0.5">
            Today Earned
          </div>
        </div>
        <div className="bg-white rounded-2xl p-3 border border-gray-100 shadow-2xs">
          <div className="text-lg font-black text-gray-900">₹{earnings.weeklyEarnings}</div>
          <div className="text-[10px] font-bold text-gray-500 uppercase mt-0.5">
            7-Day Total
          </div>
        </div>
      </div>

      {/* Pending Offers Banner */}
      {pendingOffers.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-amber-950 truncate">
                {pendingOffers.length} Pending Delivery Offer{pendingOffers.length > 1 ? "s" : ""}
              </div>
              <div className="text-[11px] text-amber-800 truncate">
                {pendingOffers[0].storeName} • ₹{pendingOffers[0].estimatedEarnings}
              </div>
            </div>
          </div>
          {onRefreshDashboard && (
            <button
              type="button"
              onClick={onRefreshDashboard}
              className="px-3 py-1.5 rounded-xl bg-amber-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
            >
              View Offer
            </button>
          )}
        </div>
      )}

      {/* Active Delivery Highlight */}
      {activeAssignment && (
        <button
          type="button"
          onClick={onOpenOrders}
          className="w-full bg-white border-2 border-[#D11243]/30 rounded-2xl p-4 text-left shadow-xs hover:border-[#D11243]/60 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#D11243]">
              <Package className="w-3.5 h-3.5" />
              Active Delivery • {activeAssignment.orderNumber}
            </span>
            <span className="text-xs font-bold text-emerald-700">
              Est. ₹{activeAssignment.estimatedEarnings}
            </span>
          </div>
          <div className="text-sm font-bold text-gray-900 mt-1.5">
            {activeAssignment.storeName} →{" "}
            {activeAssignment.customerLocationRevealed
              ? activeAssignment.customerName
              : activeAssignment.customerCity}
          </div>
          <div className="text-xs text-gray-500 mt-0.5 truncate">
            {activeAssignment.customerLocationRevealed
              ? `${activeAssignment.customerAddressLine}, ${activeAssignment.customerCity}`
              : "Customer exact address unlocked after store pickup verification"}
          </div>
          <div className="mt-2.5 flex items-center justify-between text-xs font-bold text-blue-800">
            <span>Status: {activeAssignment.status.replace(/_/g, " ")}</span>
            <span className="inline-flex items-center gap-1">
              Open Order <Navigation className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>
      )}

      {/* Live GPS & Map Card */}
      <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-2xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-4 h-4 text-[#D11243] shrink-0" />
            <span className="text-xs font-bold text-gray-900">Live GPS &amp; H3 Hex Zone</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${gpsBadge.tone}`}
            >
              {gpsBadge.label}
            </span>
            {(isOnDuty || Boolean(activeAssignment)) && (
              <button
                type="button"
                onClick={onRefreshGps}
                aria-label="Refresh GPS fix"
                className="p-1.5 rounded-full hover:bg-gray-100 text-gray-600 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {(gpsError || isGpsStale) && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
            <span>
              {gpsError || "Your GPS fix is older than 2 minutes. Refresh GPS to stay eligible for H3 dispatch."}
            </span>
          </div>
        )}

        {(isOnDuty || Boolean(activeAssignment) || Boolean(currentCoords)) && (
          <PartnerLiveMap
            partnerCoords={
              currentCoords
                ? {
                    lat: currentCoords.lat,
                    lng: currentCoords.lng,
                    accuracyMeters: currentCoords.accuracyMeters,
                  }
                : null
            }
            pickupCoords={
              activeAssignment
                ? {
                    lat: activeAssignment.storeCoordinates.lat,
                    lng: activeAssignment.storeCoordinates.lng,
                    label: activeAssignment.storeName,
                  }
                : null
            }
            dropCoords={
              activeAssignment?.customerLocationRevealed && activeAssignment.customerCoordinates
                ? {
                    lat: activeAssignment.customerCoordinates.lat,
                    lng: activeAssignment.customerCoordinates.lng,
                    label: activeAssignment.customerName,
                  }
                : null
            }
            h3CellId={activeH3Cell}
          />
        )}

        <div className="flex items-center justify-between text-[11px] text-gray-500">
          <span className="inline-flex items-center gap-1 truncate">
            <Hexagon className="w-3 h-3 text-blue-700 shrink-0" />
            {activeH3Cell
              ? `H3 Cell: ${activeH3Cell}`
              : currentCoords
              ? `${currentCoords.lat.toFixed(4)}, ${currentCoords.lng.toFixed(4)}`
              : "Location hidden while offline"}
          </span>
          <span>
            {lastSyncedAt
              ? `Synced ${new Date(lastSyncedAt).toLocaleTimeString("en-IN", {
                  hour: "numeric",
                  minute: "2-digit",
                })}`
              : "Not synced yet"}
          </span>
        </div>
      </div>

      {/* Performance Statistics */}
      <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-emerald-700" />
            <span>Performance Statistics</span>
          </h3>
          <span className="text-[11px] text-gray-400">
            {partner.totalDeliveries} lifetime deliveries
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 text-center">
            <div className="text-base font-black text-gray-900">
              {performance.acceptanceRatePct !== null
                ? `${performance.acceptanceRatePct}%`
                : "—"}
            </div>
            <div className="text-[10px] font-semibold text-gray-500 mt-0.5">
              Acceptance
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 text-center">
            <div className="text-base font-black text-emerald-700">
              {performance.completionRatePct !== null
                ? `${performance.completionRatePct}%`
                : "—"}
            </div>
            <div className="text-[10px] font-semibold text-gray-500 mt-0.5">
              Completion
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 text-center">
            <div className="text-base font-black text-gray-900 flex items-center justify-center gap-1">
              {performance.ratingCount > 0 ? performance.ratingAverage.toFixed(1) : "—"}
              <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-500" />
            </div>
            <div className="text-[10px] font-semibold text-gray-500 mt-0.5">
              Rating ({performance.ratingCount})
            </div>
          </div>
        </div>
      </div>

      {/* Profile Completion Strip */}
      {partner.kycCompletionPercent < 100 && (
        <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/70 text-xs text-blue-900 flex items-center justify-between">
          <span className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />
            Profile completion: {partner.kycCompletionPercent}%
          </span>
          <span className="text-[11px] font-bold">{partner.approvalStatus}</span>
        </div>
      )}
    </section>
  );
}
