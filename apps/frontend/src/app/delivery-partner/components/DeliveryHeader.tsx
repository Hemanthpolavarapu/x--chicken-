"use client";

import React from "react";
import { Menu, MapPin, Bell } from "lucide-react";

interface DeliveryHeaderProps {
  isOnDuty: boolean;
  onToggleDuty: () => void;
  onOpenMenu: () => void;
  onOpenNotifications: () => void;
  unreadNotificationsCount?: number;
  currentHub?: string;
}

export function DeliveryHeader({
  isOnDuty,
  onToggleDuty,
  onOpenMenu,
  onOpenNotifications,
  unreadNotificationsCount = 3,
  currentHub = "Madhapur Hub",
}: DeliveryHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-gray-100 px-4 py-3 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
      <div className="flex items-center justify-between gap-2 max-w-lg mx-auto">
        {/* Left: Hamburger Menu */}
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open menu"
          className="p-2 -ml-1 text-gray-700 hover:text-gray-900 active:scale-95 transition-all rounded-full hover:bg-gray-100"
        >
          <Menu className="w-6 h-6 stroke-[2.2]" />
        </button>

        {/* Center: ON DUTY / OFF DUTY Toggle */}
        <button
          type="button"
          onClick={onToggleDuty}
          aria-label={`Toggle Duty Status, currently ${isOnDuty ? "On Duty" : "Off Duty"}`}
          className={`flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border transition-all duration-300 shadow-xs cursor-pointer select-none active:scale-98 ${
            isOnDuty
              ? "bg-emerald-50 border-emerald-300 text-emerald-800"
              : "bg-gray-100/90 border-gray-300 text-gray-600 hover:bg-gray-200/80"
          }`}
        >
          <span
            className={`text-[12.5px] font-bold tracking-wider uppercase ${
              isOnDuty ? "text-emerald-700" : "text-gray-600"
            }`}
          >
            {isOnDuty ? "ON DUTY" : "OFF DUTY"}
          </span>

          {/* Switch Track */}
          <div
            className={`w-10 h-5.5 flex items-center rounded-full p-0.5 transition-colors duration-300 ${
              isOnDuty ? "bg-emerald-600" : "bg-gray-300"
            }`}
          >
            {/* Switch Knob */}
            <div
              className={`bg-white w-4.5 h-4.5 rounded-full shadow-md transform transition-transform duration-300 ease-in-out ${
                isOnDuty ? "translate-x-4.5" : "translate-x-0"
              }`}
            />
          </div>
        </button>

        {/* Right Actions: Location & Notifications */}
        <div className="flex items-center gap-1">
          {/* Location / Zone Pin */}
          <button
            type="button"
            title={`Active Zone: ${currentHub}`}
            className="p-2 text-gray-600 hover:text-gray-900 active:scale-95 transition-all rounded-full hover:bg-gray-100 relative group"
          >
            <MapPin className="w-5.5 h-5.5 stroke-[2]" />
            <span className="sr-only">Current location: {currentHub}</span>
          </button>

          {/* Notification Bell */}
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="View notifications"
            className="p-2 -mr-1 text-gray-700 hover:text-gray-900 active:scale-95 transition-all rounded-full hover:bg-gray-100 relative"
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
