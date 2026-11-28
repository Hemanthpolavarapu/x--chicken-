"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, Wallet, Banknote, Clock, BadgePercent, ArrowRight } from "lucide-react";
import type { PartnerEarnings } from "../types";

interface EarningsCollapsibleProps {
  earnings: PartnerEarnings;
  onOpenRateCard: () => void;
  onNavigateEarnings: () => void;
}

export function EarningsCollapsible({
  earnings,
  onOpenRateCard,
  onNavigateEarnings,
}: EarningsCollapsibleProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <section className="bg-[#EBF1FD] border-b border-blue-100/70 transition-all duration-300">
      <div className="max-w-lg mx-auto">
        {/* Collapsed Header / Toggle bar */}
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-blue-100/40 active:bg-blue-100/60 transition-colors cursor-pointer select-none text-left"
          aria-expanded={isExpanded}
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-gray-800">Today&apos;s Earnings</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-base font-bold text-gray-900 tracking-tight">
              ₹{earnings.todayEarnings.toLocaleString("en-IN")}
            </span>
            <div className="w-5 h-5 rounded-full bg-white/70 flex items-center justify-center text-gray-600 shadow-2xs">
              {isExpanded ? (
                <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
              )}
            </div>
          </div>
        </button>

        {/* In Collapsed State: Show Compact Active Plan progress bar (like Screenshot 1) */}
        {!isExpanded && (
          <div className="px-4 pb-3">
            <div className="bg-white rounded-xl p-3 border border-blue-100 shadow-2xs">
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-700 text-white tracking-wide uppercase">
                  Active Plan
                </span>
                <span className="text-xs font-medium text-gray-600">Daily Express Target</span>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-blue-100/70 h-2 rounded-full overflow-hidden my-2">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(8, (earnings.todayDeliveries / 8) * 100)
                    )}%`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between text-xs font-semibold text-gray-700">
                <span>{earnings.todayDeliveries}/8 deliveries</span>
                <span className="flex items-center gap-1 text-blue-900">
                  ₹{earnings.todayEarnings}/₹400 Earned
                  <span className="w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-bold">
                    ₹
                  </span>
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Expanded State: Horizontal scrollable cards (Screenshot 2) */}
        {isExpanded && (
          <div className="px-4 pb-4 pt-1 animate-in fade-in slide-in-from-top-2 duration-200">
            {/* Horizontal cards container */}
            <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none snap-x snap-mandatory">
              {/* Card 1: Wallet Balance */}
              <div
                onClick={onNavigateEarnings}
                className="min-w-[175px] flex-1 bg-white p-3.5 rounded-xl border border-blue-100 shadow-2xs snap-start hover:border-blue-300 transition-all cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-gray-500">Wallet Balance</span>
                  <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                    <Wallet className="w-4 h-4 stroke-[2]" />
                  </div>
                </div>
                <div>
                  <div className="text-xl font-bold text-gray-900">
                    ₹{earnings.walletBalance.toLocaleString("en-IN")}
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-emerald-700 font-semibold mt-1">
                    <span>Ready to withdraw</span>
                    <ArrowRight className="w-3 h-3" />
                  </div>
                </div>
              </div>

              {/* Card 2: Today's Earnings */}
              <div
                onClick={onNavigateEarnings}
                className="min-w-[175px] flex-1 bg-white p-3.5 rounded-xl border border-blue-100 shadow-2xs snap-start hover:border-blue-300 transition-all cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-gray-500">Today&apos;s Earnings</span>
                  <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                    <Banknote className="w-4 h-4 stroke-[2]" />
                  </div>
                </div>
                <div>
                  <div className="text-xl font-bold text-gray-900">
                    ₹{earnings.todayEarnings.toLocaleString("en-IN")}
                  </div>
                  <div className="text-[11px] text-gray-500 mt-1">
                    {earnings.todayDeliveries} {earnings.todayDeliveries === 1 ? "order" : "orders"} completed
                  </div>
                </div>
              </div>

              {/* Card 3: Last Order Earnings */}
              <div
                onClick={onNavigateEarnings}
                className="min-w-[175px] flex-1 bg-white p-3.5 rounded-xl border border-blue-100 shadow-2xs snap-start hover:border-blue-300 transition-all cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-gray-500">Last Order Earnings</span>
                  <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                    <Clock className="w-4 h-4 stroke-[2]" />
                  </div>
                </div>
                <div>
                  <div className="text-xl font-bold text-gray-900">
                    ₹{earnings.lastOrderEarnings.amount}
                  </div>
                  <div className="text-[11px] text-gray-500 mt-1 truncate">
                    {earnings.lastOrderEarnings.orderType || "Express Delivery"}
                  </div>
                </div>
              </div>
            </div>

            {/* View Rate Card action below cards */}
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={onOpenRateCard}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-900 bg-white/80 hover:bg-white px-3.5 py-1.5 rounded-full border border-blue-200 shadow-2xs transition-all active:scale-95"
              >
                <BadgePercent className="w-3.5 h-3.5 text-blue-600" />
                <span>View Rate Card</span>
              </button>
            </div>

            {/* Subtle pull handle line indicator */}
            <div className="w-10 h-1 bg-blue-200/80 rounded-full mx-auto mt-2.5" />
          </div>
        )}
      </div>
    </section>
  );
}
