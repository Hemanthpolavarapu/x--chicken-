"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, Wallet, Banknote, Clock, BadgePercent, ArrowRight } from "lucide-react";
import type { PartnerDashboardDTO } from "@x-chicken/shared";

interface EarningsCollapsibleProps {
  earnings: PartnerDashboardDTO["earnings"];
  primaryIncentive?: PartnerDashboardDTO["incentives"][number] | null;
  onOpenRateCard: () => void;
  onNavigateEarnings: () => void;
}

export function EarningsCollapsible({
  earnings,
  primaryIncentive,
  onOpenRateCard,
  onNavigateEarnings,
}: EarningsCollapsibleProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const targetCount = primaryIncentive?.campaign.targetDeliveries ?? 0;
  const completedCount = primaryIncentive?.completedDeliveries ?? earnings.todayCompletedDeliveries;
  const progressPct =
    targetCount > 0 ? Math.min(100, Math.round((completedCount / targetCount) * 100)) : 0;

  return (
    <section className="bg-[#EBF1FD] border-b border-blue-100/70 transition-all duration-200">
      <div className="max-w-lg mx-auto">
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

        {!isExpanded && primaryIncentive && (
          <div className="px-4 pb-3">
            <div className="bg-white rounded-xl p-3 border border-blue-100 shadow-2xs">
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-700 text-white tracking-wide uppercase">
                  {primaryIncentive.campaign.period}
                </span>
                <span className="text-xs font-medium text-gray-600 truncate max-w-[65%]">
                  {primaryIncentive.campaign.title}
                </span>
              </div>

              <div className="w-full bg-blue-100/70 h-2 rounded-full overflow-hidden my-2">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs font-semibold text-gray-700">
                <span>
                  {completedCount}/{targetCount} deliveries
                </span>
                <span className="text-blue-900">
                  Bonus ₹{primaryIncentive.campaign.rewardAmount}
                </span>
              </div>
            </div>
          </div>
        )}

        {isExpanded && (
          <div className="px-4 pb-4 pt-1">
            <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none snap-x snap-mandatory">
              <button
                type="button"
                onClick={onNavigateEarnings}
                className="min-w-[165px] flex-1 bg-white p-3.5 rounded-xl border border-blue-100 shadow-2xs snap-start hover:border-blue-300 transition-all cursor-pointer flex flex-col justify-between text-left"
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
                    <span>View Wallet</span>
                    <ArrowRight className="w-3 h-3" />
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onNavigateEarnings}
                className="min-w-[165px] flex-1 bg-white p-3.5 rounded-xl border border-blue-100 shadow-2xs snap-start hover:border-blue-300 transition-all cursor-pointer flex flex-col justify-between text-left"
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
                    {earnings.todayCompletedDeliveries}{" "}
                    {earnings.todayCompletedDeliveries === 1 ? "order" : "orders"} today • ₹
                    {earnings.weeklyEarnings.toLocaleString("en-IN")} this week
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onNavigateEarnings}
                className="min-w-[165px] flex-1 bg-white p-3.5 rounded-xl border border-blue-100 shadow-2xs snap-start hover:border-blue-300 transition-all cursor-pointer flex flex-col justify-between text-left"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-gray-500">Last Order</span>
                  <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                    <Clock className="w-4 h-4 stroke-[2]" />
                  </div>
                </div>
                <div>
                  <div className="text-xl font-bold text-gray-900">
                    {earnings.lastOrderEarnings
                      ? `₹${earnings.lastOrderEarnings.amount}`
                      : "₹0"}
                  </div>
                  <div className="text-[11px] text-gray-500 mt-1 truncate">
                    {earnings.lastOrderEarnings
                      ? `${earnings.lastOrderEarnings.orderNumber} • ${earnings.lastOrderEarnings.orderType}`
                      : "No completed deliveries yet"}
                  </div>
                </div>
              </button>
            </div>

            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={onOpenRateCard}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-900 bg-white/80 hover:bg-white px-3.5 py-1.5 rounded-full border border-blue-200 shadow-2xs transition-all active:scale-95 cursor-pointer"
              >
                <BadgePercent className="w-3.5 h-3.5 text-blue-600" />
                <span>View Rate Card</span>
              </button>
            </div>

            <div className="w-10 h-1 bg-blue-200/80 rounded-full mx-auto mt-2.5" />
          </div>
        )}
      </div>
    </section>
  );
}
