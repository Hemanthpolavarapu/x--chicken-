"use client";

import React, { useState } from "react";
import { X, Building2, CheckCircle2, ArrowRight, AlertCircle, Loader2 } from "lucide-react";

interface TransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  walletBalance: number;
  onConfirmTransfer: (amount: number) => Promise<void>;
}

export function TransferModal({
  isOpen,
  onClose,
  walletBalance,
  onConfirmTransfer,
}: TransferModalProps) {
  const [amount, setAmount] = useState<string>(walletBalance.toString());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  const handleTransfer = async () => {
    const num = Number(amount);
    if (isNaN(num) || num < 100 || num > walletBalance) return;
    setIsSubmitting(true);
    try {
      await onConfirmTransfer(num);
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1500);
    } catch {
      // Handled
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity animate-in fade-in"
      />

      <div className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl z-10 flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-300">
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-extrabold text-base text-gray-900 tracking-tight">Transfer to Bank</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          {success ? (
            <div className="py-8 text-center space-y-2">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h4 className="text-base font-bold text-gray-900">Transfer Initiated!</h4>
              <p className="text-xs text-gray-500 max-w-xs mx-auto">
                ₹{amount} will be credited to your HDFC bank account within 30 minutes.
              </p>
            </div>
          ) : (
            <>
              {/* Account summary */}
              <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-100 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-gray-700 shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                    DESTINATION ACCOUNT
                  </span>
                  <div className="text-sm font-bold text-gray-900 truncate">
                    HDFC Bank •••••••• 4892
                  </div>
                </div>
              </div>

              {/* Amount input */}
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
                    min={100}
                    className="w-full pl-8 pr-4 py-3 rounded-xl border border-gray-300 font-bold text-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    placeholder="Enter amount"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-gray-500 pt-0.5">
                  <span>Available: ₹{walletBalance}</span>
                  <button
                    type="button"
                    onClick={() => setAmount(walletBalance.toString())}
                    className="text-emerald-700 font-bold hover:underline"
                  >
                    Withdraw All
                  </button>
                </div>
              </div>

              <div className="p-3 bg-blue-50/80 rounded-xl border border-blue-100 flex items-start gap-2 text-xs text-blue-900">
                <AlertCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>Zero transaction fees. Daily automatic settlement runs at 11:30 PM.</span>
              </div>

              <button
                type="button"
                onClick={handleTransfer}
                disabled={isSubmitting || Number(amount) < 100 || Number(amount) > walletBalance}
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 disabled:text-gray-500 text-white font-bold text-sm rounded-xl shadow-xs transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Processing Transfer...</span>
                  </>
                ) : (
                  <>
                    <span>Confirm Bank Transfer</span>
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
