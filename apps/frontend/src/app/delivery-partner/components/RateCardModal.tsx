"use client";

import React from "react";
import { X, Bike, ShieldCheck, BadgePercent, MapPin } from "lucide-react";
import type { DispatchSettingsDTO } from "@x-chicken/shared";

interface RateCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: DispatchSettingsDTO;
}

export function RateCardModal({ isOpen, onClose, settings }: RateCardModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div onClick={onClose} className="fixed inset-0 bg-black/50 backdrop-blur-xs" />

      <div className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl z-10 max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <BadgePercent className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-gray-900 tracking-tight">
                Delivery Rate Card
              </h3>
              <p className="text-[11px] text-gray-500">Live Platform Payout Configuration</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close rate card"
            className="p-1.5 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3">
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-100/70 text-blue-800 flex items-center justify-center shrink-0">
              <Bike className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-gray-900">Base Delivery Pay</h4>
                <span className="text-sm font-black text-blue-900">₹{settings.basePayAmount}</span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Standard pay for deliveries up to {settings.baseDistanceKm} km total trip distance.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-100/70 text-emerald-800 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-gray-900">Extra Distance Pay</h4>
                <span className="text-sm font-black text-emerald-700">
                  +₹{settings.perKmRate} / km
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Applied automatically for each kilometer beyond {settings.baseDistanceKm} km.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-50 text-[#D11243] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-gray-900">Dispatch Radius &amp; Minimum Payout</h4>
                <span className="text-xs font-black text-gray-800">
                  {settings.riderSearchRadiusKm} km • ₹{settings.minPayoutAmount}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Offer acceptance window: {settings.offerExpirySec}s. Minimum wallet withdrawal: ₹
                {settings.minPayoutAmount}.
              </p>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-gray-100 bg-gray-50">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 bg-gray-900 text-white rounded-xl text-xs font-bold hover:bg-black cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
