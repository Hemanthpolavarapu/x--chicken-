"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  Headphones,
  Receipt,
  Clock,
  BadgePercent,
  ChevronRight,
  Wallet,
  Building2,
  CheckCircle2,
  ArrowUpRight,
  Info,
  Calendar,
  Sparkles,
} from "lucide-react";
import type { PartnerEarnings } from "../types";

interface EarningsViewProps {
  earnings: PartnerEarnings;
  onBack: () => void;
  onOpenHelp: () => void;
  onOpenRateCard: () => void;
  onOpenTransferModal: () => void;
  onOpenOrderHistory: () => void;
}

export function EarningsView({
  earnings,
  onBack,
  onOpenHelp,
  onOpenRateCard,
  onOpenTransferModal,
  onOpenOrderHistory,
}: EarningsViewProps) {
  const [activeTab, setActiveTab] = useState<"all" | "wallet">("all");

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex flex-col pb-20">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-gray-100 px-4 py-3 shadow-xs">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to home"
              className="p-1.5 -ml-1 text-gray-700 hover:text-gray-900 rounded-full hover:bg-gray-100 active:scale-95 transition-all"
            >
              <ArrowLeft className="w-6 h-6 stroke-[2.2]" />
            </button>
            <h1 className="text-lg font-extrabold text-gray-900 tracking-tight">Earnings</h1>
          </div>

          {/* Help Action Pill */}
          <button
            type="button"
            onClick={onOpenHelp}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-gray-300 text-gray-700 hover:text-gray-900 hover:bg-gray-50 active:scale-95 transition-all text-xs font-bold"
          >
            <Headphones className="w-4 h-4 text-gray-600" />
            <span>Help</span>
          </button>
        </div>
      </header>

      {/* Tabs Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-lg mx-auto grid grid-cols-2 text-center">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`py-3.5 text-sm font-bold transition-all relative ${
              activeTab === "all"
                ? "text-blue-900"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            All Earnings
            {activeTab === "all" && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-900 rounded-t-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("wallet")}
            className={`py-3.5 text-sm font-bold transition-all relative ${
              activeTab === "wallet"
                ? "text-blue-900"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Wallet
            {activeTab === "wallet" && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-900 rounded-t-full" />
            )}
          </button>
        </div>
      </div>

      {/* Content Container */}
      <main className="flex-1 max-w-lg mx-auto w-full p-4 space-y-4">
        {activeTab === "all" ? (
          <>
            {/* Today's Earnings Big Summary Card (Screenshot 4) */}
            <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-2xs text-center">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Today&apos;s Earnings
              </span>
              <div className="text-4xl font-black text-gray-900 my-2 tracking-tight">
                ₹{earnings.todayEarnings.toLocaleString("en-IN")}
              </div>
              <div className="text-xs text-gray-500 flex items-center justify-center gap-1.5">
                <span>{earnings.todayDeliveries} {earnings.todayDeliveries === 1 ? "delivery" : "deliveries"} completed today</span>
              </div>
            </div>

            {/* Action Cards List */}
            <div className="space-y-2.5">
              {/* All Orders Card */}
              <button
                type="button"
                onClick={onOpenOrderHistory}
                className="w-full flex items-center justify-between p-4 bg-white rounded-2xl border border-gray-100 shadow-2xs hover:border-gray-200 active:bg-gray-50 transition-all text-left group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    <Receipt className="w-5 h-5 stroke-[2]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-gray-900 group-hover:text-blue-700 transition-colors">
                      All Orders
                    </div>
                    <div className="text-xs text-gray-500">
                      Order History and Order Earnings
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-400 group-hover:text-gray-700 transition-colors" />
              </button>

              {/* Last Order Earnings Card */}
              <button
                type="button"
                onClick={onOpenOrderHistory}
                className="w-full flex items-center justify-between p-4 bg-white rounded-2xl border border-gray-100 shadow-2xs hover:border-gray-200 active:bg-gray-50 transition-all text-left group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5 stroke-[2]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-gray-900 group-hover:text-amber-700 transition-colors">
                      Last Order Earnings
                    </div>
                    <div className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                      <span className="font-bold text-emerald-700">₹{earnings.lastOrderEarnings.amount}</span>
                      <span>•</span>
                      <span>{earnings.lastOrderEarnings.orderType}</span>
                      <span>•</span>
                      <span>{earnings.lastOrderEarnings.completedAt}</span>
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-400 group-hover:text-gray-700 transition-colors" />
              </button>

              {/* View Rate Card Card */}
              <button
                type="button"
                onClick={onOpenRateCard}
                className="w-full flex items-center justify-between p-4 bg-white rounded-2xl border border-gray-100 shadow-2xs hover:border-gray-200 active:bg-gray-50 transition-all text-left group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <BadgePercent className="w-5 h-5 stroke-[2]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-gray-900 group-hover:text-emerald-700 transition-colors">
                      View Rate Card
                    </div>
                    <div className="text-xs text-gray-500">
                      Standard fare, surge bonus &amp; weather allowances
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-400 group-hover:text-gray-700 transition-colors" />
              </button>
            </div>

            {/* X-Chicken Partner Benefit Card */}
            <div className="p-4 bg-gradient-to-r from-red-50 to-orange-50 border border-red-100 rounded-2xl flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#D11243] text-white flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-gray-900">0% Commission Model</h4>
                <p className="text-[11px] text-gray-600 mt-0.5 leading-relaxed">
                  X-Chicken partners keep 100% of all customer delivery fees and customer tips. Daily auto-settlements straight to your linked bank account.
                </p>
              </div>
            </div>
          </>
        ) : (
          /* Wallet Tab */
          <div className="space-y-4">
            {/* Wallet Balance Card */}
            <div className="bg-gradient-to-br from-emerald-600 to-emerald-800 text-white rounded-2xl p-6 shadow-md">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-emerald-100 uppercase tracking-wider">
                  Available Wallet Balance
                </span>
                <Wallet className="w-5 h-5 text-emerald-200" />
              </div>

              <div className="text-4xl font-extrabold my-2 tracking-tight">
                ₹{earnings.walletBalance.toLocaleString("en-IN")}
              </div>

              <p className="text-xs text-emerald-100/90 mb-5">
                Minimum bank withdrawal limit is ₹100. Payouts processed within 30 minutes.
              </p>

              <button
                type="button"
                onClick={onOpenTransferModal}
                disabled={earnings.walletBalance < 100}
                className="w-full py-3 px-4 bg-white text-emerald-900 hover:bg-emerald-50 disabled:bg-white/40 disabled:text-white/70 rounded-xl font-bold text-sm shadow-xs transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Transfer Money to Bank</span>
              </button>
            </div>

            {/* Linked Bank Account Card */}
            <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-2xs">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-gray-900">Linked Bank Account</h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified
                </span>
              </div>

              <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
                <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-gray-700 shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-gray-900 truncate">HDFC Bank Limited</div>
                  <div className="text-xs text-gray-500">A/C: •••••••• 4892 • IFSC: HDFC0001248</div>
                </div>
              </div>
            </div>

            {/* Recent Wallet Settlements */}
            <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-2xs">
              <h3 className="text-sm font-bold text-gray-900 mb-3">Recent Payouts</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between py-2 border-b border-gray-100 text-xs">
                  <div>
                    <div className="font-bold text-gray-900">Bank Transfer • HDFC</div>
                    <div className="text-gray-500">Nov 27, 2026 • 11:30 PM</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-emerald-700">+₹850</div>
                    <div className="text-[10px] text-emerald-600 font-semibold">Completed</div>
                  </div>
                </div>

                <div className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <div className="font-bold text-gray-900">Bank Transfer • HDFC</div>
                    <div className="text-gray-500">Nov 26, 2026 • 11:15 PM</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-emerald-700">+₹1,240</div>
                    <div className="text-[10px] text-emerald-600 font-semibold">Completed</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
