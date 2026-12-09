"use client";

import React, { useState } from "react";
import { X, Building2, CheckCircle2, ArrowRight, AlertCircle, Loader2 } from "lucide-react";
import type { DeliveryPartnerDTO } from "@x-chicken/shared";
import { apiRequest } from "@/lib/apiClient";

interface TransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  walletBalance: number;
  minPayoutAmount: number;
  partner: DeliveryPartnerDTO;
  onPayoutRequested: () => void;
}

export function TransferModal({
  isOpen,
  onClose,
  walletBalance,
  minPayoutAmount,
  partner,
  onPayoutRequested,
}: TransferModalProps) {
  const [amount, setAmount] = useState<string>(String(Math.max(0, walletBalance)));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleTransfer = async () => {
    const num = Math.round(Number(amount));
    if (!Number.isFinite(num) || num < minPayoutAmount || num > walletBalance) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await apiRequest("/api/v1/delivery/partner/wallet/payout", {
        method: "POST",
        headers: {
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({ amount: num }),
      });
      setSuccessMsg(`Payout request for ₹${num} submitted and marked REQUESTED.`);
      onPayoutRequested();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit payout request.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div onClick={onClose} className="fixed inset-0 bg-black/50 backdrop-blur-xs" />

      <div className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl z-10 flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-extrabold text-base text-gray-900 tracking-tight">
            Request Bank Payout
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payout modal"
            className="p-1.5 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {successMsg ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h4 className="text-base font-bold text-gray-900">Payout Requested</h4>
              <p className="text-xs text-gray-500 max-w-xs mx-auto">{successMsg}</p>
              <button
                type="button"
                onClick={() => {
                  setSuccessMsg(null);
                  onClose();
                }}
                className="w-full py-2.5 px-4 bg-gray-900 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-semibold">
                  {error}
                </div>
              )}

              <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-100 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-gray-700 shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                    DESTINATION ACCOUNT
                  </span>
                  <div className="text-sm font-bold text-gray-900 truncate">
                    {partner.bankAccount
                      ? `${partner.bankAccount.bankName} ${partner.bankAccount.maskedAccountNumber}`
                      : "No bank account linked"}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-700">Withdrawal Amount (₹)</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-gray-500 text-base">
                    ₹
                  </span>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    max={walletBalance}
                    min={minPayoutAmount}
                    className="w-full pl-8 pr-4 py-3 rounded-xl border border-gray-300 font-bold text-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    placeholder="Enter amount"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-gray-500 pt-0.5">
                  <span>
                    Available: ₹{walletBalance} (Min ₹{minPayoutAmount})
                  </span>
                  <button
                    type="button"
                    onClick={() => setAmount(String(walletBalance))}
                    className="text-emerald-700 font-bold hover:underline cursor-pointer"
                  >
                    Withdraw All
                  </button>
                </div>
              </div>

              <div className="p-3 bg-blue-50/80 rounded-xl border border-blue-100 flex items-start gap-2 text-xs text-blue-900">
                <AlertCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>
                  Amount moves to Pending Balance until settlement confirmation by operations.
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handleTransfer()}
                disabled={
                  isSubmitting ||
                  !partner.bankAccount ||
                  Number(amount) < minPayoutAmount ||
                  Number(amount) > walletBalance
                }
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 disabled:text-gray-500 text-white font-bold text-sm rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting Request...</span>
                  </>
                ) : (
                  <>
                    <span>Submit Payout Request</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
