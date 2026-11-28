"use client";

import React from "react";
import { Home, ClipboardList } from "lucide-react";

interface BottomNavProps {
  activeTab: "home" | "orders";
  onTabChange: (tab: "home" | "orders") => void;
  activeOrdersCount?: number;
}

export function BottomNav({
  activeTab,
  onTabChange,
  activeOrdersCount = 0,
}: BottomNavProps) {
  return (
    <nav
      aria-label="Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-gray-100 shadow-[0_-2px_10px_rgba(0,0,0,0.04)] pb-[env(safe-area-inset-bottom,12px)] pt-1"
    >
      <div className="max-w-md mx-auto px-6 py-1.5 flex items-center justify-around gap-4">
        {/* Home Tab */}
        <button
          type="button"
          onClick={() => onTabChange("home")}
          className={`flex-1 py-2 px-4 rounded-full flex items-center justify-center gap-2.5 transition-all duration-200 cursor-pointer select-none active:scale-95 ${
            activeTab === "home"
              ? "bg-gray-100/90 text-gray-900 font-bold shadow-2xs"
              : "text-gray-500 hover:text-gray-800 font-medium"
          }`}
        >
          <Home
            className={`w-5 h-5 transition-transform ${
              activeTab === "home" ? "scale-110 text-gray-900 fill-gray-900" : "stroke-[2]"
            }`}
          />
          <span className="text-sm">Home</span>
        </button>

        {/* Orders Tab */}
        <button
          type="button"
          onClick={() => onTabChange("orders")}
          className={`flex-1 py-2 px-4 rounded-full flex items-center justify-center gap-2.5 transition-all duration-200 cursor-pointer select-none active:scale-95 relative ${
            activeTab === "orders"
              ? "bg-gray-100/90 text-gray-900 font-bold shadow-2xs"
              : "text-gray-500 hover:text-gray-800 font-medium"
          }`}
        >
          <div className="relative">
            <ClipboardList
              className={`w-5 h-5 transition-transform ${
                activeTab === "orders" ? "scale-110 text-gray-900" : "stroke-[2]"
              }`}
            />
            {activeOrdersCount > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 bg-[#D11243] text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                {activeOrdersCount}
              </span>
            )}
          </div>
          <span className="text-sm">Orders</span>
        </button>
      </div>
    </nav>
  );
}
