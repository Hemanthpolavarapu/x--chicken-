"use client";

import React, { useEffect, useState } from "react";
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
} from "lucide-react";
import type {
  DeliveryPartnerDTO,
  PartnerDashboardDTO,
  PartnerWalletDTO,
  PayoutRequestDTO,
  WalletTransactionDTO,
} from "@x-chicken/shared";
import { apiRequest } from "@/lib/apiClient";

interface EarningsViewProps {
  dashboard: PartnerDashboardDTO;
  partner: DeliveryPartnerDTO;
  onBack: () => void;
  onOpenHelp: () => void;
  onOpenRateCard: () => void;
  onOpenTransferModal: () => void;
}

export function EarningsView({
  dashboard,
  partner,
  onBack,
  onOpenHelp,
  onOpenRateCard,
  onOpenTransferModal,
}: EarningsViewProps) {
  const [activeTab, setActiveTab] = useState<"all" | "wallet">("all");
  const { earnings, dispatchSettings } = dashboard;

  const [ledger, setLedger] = useState<{
    wallet: PartnerWalletDTO;
    transactions: WalletTransactionDTO[];
    payouts: PayoutRequestDTO[];
  } | null>(null);

  useEffect(() => {
    if (activeTab !== "wallet") return;
    let active = true;
    apiRequest<{
      wallet: PartnerWalletDTO;
      transactions: WalletTransactionDTO[];
      payouts: PayoutRequestDTO[];
    }>("/api/v1/delivery/partner/wallet?page=1&limit=20")
      .then((data) => {
        if (active) setLedger(data);
      })
      .catch(() => {
        // Keep dashboard summary values on transient error
      });
    return () => {
      active = false;
    };
  }, [activeTab]);

  const availableBalance = ledger?.wallet.availableBalance ?? earnings.walletBalance;
  const pendingBalance = ledger?.wallet.pendingBalance ?? earnings.pendingBalance;
  const codCashInHand = ledger?.wallet.codCashInHand ?? earnings.codCashInHand;

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex flex-col pb-20">
      <header className="sticky top-0 z-30 bg-white border-b border-gray-100 px-4 py-3 shadow-xs">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to home"
              className="p-1.5 -ml-1 text-gray-700 hover:text-gray-900 rounded-full hover:bg-gray-100 cursor-pointer"
            >
              <ArrowLeft className="w-6 h-6 stroke-[2.2]" />
            </button>
            <h1 className="text-lg font-extrabold text-gray-900 tracking-tight">Earnings</h1>
          </div>

          <button
            type="button"
            onClick={onOpenHelp}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-gray-300 text-gray-700 hover:text-gray-900 hover:bg-gray-50 text-xs font-bold cursor-pointer"
          >
            <Headphones className="w-4 h-4 text-gray-600" />
            <span>Help</span>
          </button>
        </div>
      </header>

      <div className="bg-white border-b border-gray-200">
        <div className="max-w-lg mx-auto grid grid-cols-2 text-center">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`py-3.5 text-sm font-bold relative cursor-pointer ${
              activeTab === "all" ? "text-blue-900" : "text-gray-500"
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
            className={`py-3.5 text-sm font-bold relative cursor-pointer ${
              activeTab === "wallet" ? "text-blue-900" : "text-gray-500"
            }`}
          >
            Wallet
            {activeTab === "wallet" && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-900 rounded-t-full" />
            )}
          </button>
        </div>
      </div>

      <main className="flex-1 max-w-lg mx-auto w-full p-4 space-y-4">
        {activeTab === "all" ? (
          <>
            <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-2xs text-center">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Today&apos;s Earnings
              </span>
              <div className="text-4xl font-black text-gray-900 my-2 tracking-tight">
                ₹{earnings.todayEarnings.toLocaleString("en-IN")}
              </div>
              <div className="text-xs text-gray-500">
                {earnings.todayCompletedDeliveries}{" "}
                {earnings.todayCompletedDeliveries === 1 ? "delivery" : "deliveries"} today •
                Weekly: ₹{earnings.weeklyEarnings.toLocaleString("en-IN")}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="w-full flex items-center justify-between p-4 bg-white rounded-2xl border border-gray-100 shadow-2xs text-left">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    <Receipt className="w-5 h-5 stroke-[2]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-gray-900">30-Day Earnings</div>
                    <div className="text-xs text-gray-500">
                      ₹{earnings.monthlyEarnings.toLocaleString("en-IN")} credited
                    </div>
                  </div>
                </div>
              </div>

              <div className="w-full flex items-center justify-between p-4 bg-white rounded-2xl border border-gray-100 shadow-2xs text-left">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5 stroke-[2]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-gray-900">Last Order Earnings</div>
                    {earnings.lastOrderEarnings ? (
                      <div className="text-xs text-gray-500 flex items-center gap-1 mt-0.5 flex-wrap">
                        <span className="font-bold text-emerald-700">
                          ₹{earnings.lastOrderEarnings.amount}
                        </span>
                        <span>•</span>
                        <span>{earnings.lastOrderEarnings.orderNumber}</span>
                        <span>•</span>
                        <span>
                          {new Date(earnings.lastOrderEarnings.completedAt).toLocaleDateString(
                            "en-IN"
                          )}
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs text-gray-500 mt-0.5">
                        No completed deliveries yet
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenRateCard}
                className="w-full flex items-center justify-between p-4 bg-white rounded-2xl border border-gray-100 shadow-2xs hover:border-gray-200 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <BadgePercent className="w-5 h-5 stroke-[2]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-gray-900">View Rate Card</div>
                    <div className="text-xs text-gray-500">
                      Base ₹{dispatchSettings.basePayAmount} + ₹{dispatchSettings.perKmRate}/km
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-400" />
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="bg-gradient-to-br from-emerald-600 to-emerald-800 text-white rounded-2xl p-6 shadow-md">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-emerald-100 uppercase tracking-wider">
                  Available Wallet Balance
                </span>
                <Wallet className="w-5 h-5 text-emerald-200" />
              </div>

              <div className="text-4xl font-extrabold my-2 tracking-tight">
                ₹{availableBalance.toLocaleString("en-IN")}
              </div>

              <div className="text-xs text-emerald-100/90 space-y-0.5 mb-4">
                <p>Pending settlement: ₹{pendingBalance.toLocaleString("en-IN")}</p>
                <p>COD cash in hand: ₹{codCashInHand.toLocaleString("en-IN")}</p>
              </div>

              <button
                type="button"
                onClick={onOpenTransferModal}
                disabled={availableBalance < dispatchSettings.minPayoutAmount || !partner.bankAccount}
                className="w-full py-3 px-4 bg-white text-emerald-900 hover:bg-emerald-50 disabled:bg-white/40 disabled:text-white/70 rounded-xl font-bold text-sm shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Request Bank Payout (Min ₹{dispatchSettings.minPayoutAmount})</span>
              </button>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-2xs">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-gray-900">Linked Bank Account</h3>
                {partner.bankAccount?.isVerified && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Verified
                  </span>
                )}
              </div>

              {partner.bankAccount ? (
                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
                  <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-gray-700 shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-gray-900 truncate">
                      {partner.bankAccount.bankName}
                    </div>
                    <div className="text-xs text-gray-500">
                      {partner.bankAccount.maskedAccountNumber} • IFSC:{" "}
                      {partner.bankAccount.ifscCode}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-gray-500">No bank account configured on profile.</p>
              )}
            </div>

            <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-2xs space-y-3">
              <h3 className="text-sm font-bold text-gray-900">Ledger Transactions</h3>
              {!ledger || ledger.transactions.length === 0 ? (
                <p className="text-xs text-gray-400 py-4 text-center">
                  No wallet transactions recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {ledger.transactions.map((tx) => (
                    <div key={tx.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div className="min-w-0 pr-2">
                        <div className="font-bold text-gray-900 truncate">{tx.description}</div>
                        <div className="text-gray-400">
                          {new Date(tx.createdAt).toLocaleString("en-IN")} • {tx.status}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-extrabold ${
                            tx.amount >= 0 ? "text-emerald-700" : "text-red-700"
                          }`}
                        >
                          {tx.amount >= 0 ? `+₹${tx.amount}` : `-₹${Math.abs(tx.amount)}`}
                        </div>
                        <div className="text-[10px] text-gray-400">Bal ₹{tx.balanceAfter}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
