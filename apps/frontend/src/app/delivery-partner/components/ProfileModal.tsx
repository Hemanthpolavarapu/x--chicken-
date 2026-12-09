"use client";

import React from "react";
import { X, Star, ShieldCheck, Award, CheckCircle2 } from "lucide-react";
import type { DeliveryPartnerDTO } from "@x-chicken/shared";

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  partner: DeliveryPartnerDTO;
}

export function ProfileModal({ isOpen, onClose, partner }: ProfileModalProps) {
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
          <h3 className="font-extrabold text-base text-gray-900 tracking-tight">
            Delivery Partner Profile
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="p-1.5 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100">
            <div className="w-16 h-16 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xl font-black shrink-0">
              {partner.fullName.charAt(0).toUpperCase() || "P"}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-base font-extrabold text-gray-900 truncate">
                  {partner.fullName}
                </h4>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                  <ShieldCheck className="w-3 h-3 text-emerald-700" />
                  {partner.approvalStatus}
                </span>
              </div>

              <div className="flex items-center gap-2 mt-1 text-xs text-gray-600">
                <span className="flex items-center gap-1 font-bold text-yellow-700 bg-yellow-50 px-2 py-0.5 rounded">
                  <Star className="w-3.5 h-3.5 fill-yellow-500 text-yellow-500" />
                  {partner.ratingCount > 0
                    ? `${partner.ratingAverage.toFixed(1)} (${partner.ratingCount})`
                    : "No ratings yet"}
                </span>
                <span>•</span>
                <span>{partner.phone}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 bg-white rounded-xl border border-gray-100 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">
                Total Deliveries
              </span>
              <div className="text-lg font-bold text-gray-900">{partner.totalDeliveries}</div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-gray-100 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">
                City / Hub
              </span>
              <div className="text-sm font-bold text-gray-900 truncate">
                {partner.city || "Unassigned"}
              </div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-gray-100 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">
                Vehicle
              </span>
              <div className="text-sm font-bold text-gray-900 truncate">
                {partner.vehicleType || "Not set"}
              </div>
              <div className="text-[11px] text-gray-500 font-mono">
                {partner.vehicleRegistrationNumber || "—"}
              </div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-gray-100 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">
                Partner Since
              </span>
              <div className="text-sm font-bold text-gray-900">
                {new Date(partner.createdAt).toLocaleDateString("en-IN", {
                  month: "short",
                  year: "numeric",
                })}
              </div>
            </div>
          </div>

          <div className="p-3.5 bg-emerald-50 rounded-2xl border border-emerald-100 space-y-2">
            <h5 className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-emerald-700" />
              <span>Account Status ({partner.kycCompletionPercent}% Profile Complete)</span>
            </h5>
            <div className="flex items-center gap-2 text-[11px] text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                Capacity: {partner.activeDeliveryCount} / {partner.maxConcurrentDeliveries} active
                deliveries
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-gray-100 bg-gray-50">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 bg-gray-900 text-white rounded-xl text-xs font-bold hover:bg-black cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
