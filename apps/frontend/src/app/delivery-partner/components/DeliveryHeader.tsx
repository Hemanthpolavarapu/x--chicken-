"use client";

import React from "react";
import { Menu, MapPin, Bell, Loader2, WifiOff } from "lucide-react";
import type { GpsStatus } from "../hooks/usePartnerGpsTracker";

interface DeliveryHeaderProps {
  isOnDuty: boolean;
  isTogglingDuty?: boolean;
  onToggleDuty: () => void;
  onOpenMenu: () => void;
  onOpenNotifications: () => void;
  unreadNotificationsCount?: number;
  currentHub?: string;
  gpsStatus?: GpsStatus;
  isOffline?: boolean;
}

export function DeliveryHeader({
  isOnDuty,
  isTogglingDuty = false,
  onToggleDuty,
  onOpenMenu,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  currentHub = "Service Zone",
  gpsStatus = "idle",
  isOffline = false,
}: DeliveryHeaderProps) {
  const gpsDotColor =
    gpsStatus === "active"
      ? "text-emerald-600"
      : gpsStatus === "weak_accuracy" || gpsStatus === "offline_buffered"
      ? "text-amber-500"
      : gpsStatus === "permission_denied" || gpsStatus === "error"
      ? "text-red-600"
      : "text-gray-500";

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-gray-100 px-4 py-3 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
      <div className="flex items-center justify-between gap-2 max-w-lg mx-auto">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open menu"
          className="p-2 -ml-1 text-gray-700 hover:text-gray-900 active:scale-95 transition-all rounded-full hover:bg-gray-100 cursor-pointer"
        >
          <Menu className="w-6 h-6 stroke-[2.2]" />
        </button>

        <button
          type="button"
          onClick={onToggleDuty}
          disabled={isTogglingDuty}
          aria-label={`Toggle Duty Status, currently ${isOnDuty ? "On Duty" : "Off Duty"}`}
          className={`flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border transition-all duration-200 shadow-xs cursor-pointer select-none active:scale-98 disabled:opacity-70 ${
            isOnDuty
              ? "bg-emerald-50 border-emerald-300 text-emerald-800"
              : "bg-gray-100/90 border-gray-300 text-gray-600 hover:bg-gray-200/80"
          }`}
        >
          {isTogglingDuty ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <span
              className={`text-[12px] font-bold tracking-wider uppercase ${
                isOnDuty ? "text-emerald-700" : "text-gray-600"
              }`}
            >
              {isOnDuty ? "ON DUTY" : "OFF DUTY"}
            </span>
          )}

          <div
            className={`w-10 h-5.5 flex items-center rounded-full p-0.5 transition-colors duration-200 ${
              isOnDuty ? "bg-emerald-600" : "bg-gray-300"
            }`}
          >
            <div
              className={`bg-white w-4.5 h-4.5 rounded-full shadow-md transform transition-transform duration-200 ease-in-out ${
                isOnDuty ? "translate-x-4.5" : "translate-x-0"
              }`}
            />
          </div>
        </button>

        <div className="flex items-center gap-1">
          {isOffline && (
            <span
              title="Network offline"
              className="p-1.5 text-amber-600 bg-amber-50 rounded-full"
            >
              <WifiOff className="w-4 h-4" />
            </span>
          )}

          <span
            title={`Active Zone: ${currentHub} (GPS: ${gpsStatus})`}
            className={`p-2 rounded-full ${gpsDotColor}`}
          >
            <MapPin className="w-5 h-5 stroke-[2.1]" />
            <span className="sr-only">Zone: {currentHub}</span>
          </span>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="View notifications"
            className="p-2 -mr-1 text-gray-700 hover:text-gray-900 active:scale-95 transition-all rounded-full hover:bg-gray-100 relative cursor-pointer"
          >
            <Bell className="w-5.5 h-5.5 stroke-[2]" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 bg-[#D11243] text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white leading-none shadow-xs">
                {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
