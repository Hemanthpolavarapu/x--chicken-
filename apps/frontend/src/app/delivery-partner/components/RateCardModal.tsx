"use client";

import React from "react";
import { X, ShieldCheck, Bike, CloudRain, Clock, BadgePercent } from "lucide-react";

interface RateCardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function RateCardModal({ isOpen, onClose }: RateCardModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity animate-in fade-in"
      />

      <div className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl z-10 max-h-[85vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-300">
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <BadgePercent className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-gray-900 tracking-tight">Delivery Rate Card</h3>
              <p className="text-[11px] text-gray-500">X-Chicken Partner Payout Structure</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Base Fare */}
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-100/70 text-blue-800 flex items-center justify-center shrink-0">
              <Bike className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-gray-900">Base Express Delivery</h4>
                <span className="text-sm font-black text-blue-900">₹30.00</span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Standard base pay for all deliveries up to 3.0 km from the partner store.
              </p>
            </div>
          </div>

          {/* Distance Surge */}
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-100/70 text-emerald-800 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-gray-900">Distance Surge</h4>
                <span className="text-sm font-black text-emerald-700">+₹10.00 / km</span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Additional distance pay for any delivery kilometer beyond 3.0 km.
              </p>
            </div>
          </div>

          {/* Peak Hours Bonus */}
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100/70 text-amber-800 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-gray-900">Peak Hours Rush</h4>
                <span className="text-sm font-black text-amber-800">+₹15.00 / order</span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Active between 11:30 AM – 2:30 PM (Lunch) &amp; 6:30 PM – 9:30 PM (Dinner &amp; Biryani rush).
              </p>
            </div>
          </div>

          {/* Weather Allowance */}
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-100/70 text-purple-800 flex items-center justify-center shrink-0">
              <CloudRain className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-gray-900">Rain / Heavy Weather Surge</h4>
                <span className="text-sm font-black text-purple-800">+₹20.00 / order</span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Automatic hazard surge enabled during rainstorms or adverse road weather conditions.
              </p>
            </div>
          </div>

          {/* Customer Tips */}
          <div className="p-3 bg-red-50/70 rounded-xl border border-red-100 text-xs text-red-900">
            <span className="font-bold">100% Tips Policy:</span> Every rupee given by customers as a delivery tip is 100% credited to your wallet with zero commission deduction.
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 bg-gray-900 text-white rounded-xl text-xs font-bold hover:bg-black active:scale-98 transition-all"
          >
            Understood
          </button>
        </div>
      </div>
    </div>
  );
}
