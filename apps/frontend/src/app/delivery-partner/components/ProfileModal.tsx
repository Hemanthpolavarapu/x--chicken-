"use client";

import React from "react";
import { X, User, Phone, Bike, Calendar, Star, ShieldCheck, MapPin, Award, CheckCircle2 } from "lucide-react";
import type { PartnerProfile } from "../types";

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: PartnerProfile;
}

export function ProfileModal({ isOpen, onClose, profile }: ProfileModalProps) {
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
          <h3 className="font-extrabold text-base text-gray-900 tracking-tight">Delivery Partner Profile</h3>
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
          {/* Avatar & Rating Header */}
          <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100">
            <div className="w-16 h-16 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xl font-black shadow-inner shrink-0">
              {profile.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                profile.name.charAt(0) || "P"
              )}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-base font-extrabold text-gray-900">{profile.name}</h4>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                  <ShieldCheck className="w-3 h-3 text-emerald-700" />
                  Verified
                </span>
              </div>

              <div className="flex items-center gap-2 mt-1 text-xs text-gray-600">
                <span className="flex items-center gap-1 font-bold text-yellow-600 bg-yellow-50 px-2 py-0.5 rounded">
                  <Star className="w-3.5 h-3.5 fill-yellow-500 text-yellow-500" />
                  {profile.rating.toFixed(1)} / 5.0
                </span>
                <span>•</span>
                <span className="font-semibold text-blue-900">{profile.tier}</span>
              </div>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 bg-white rounded-xl border border-gray-100 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">
                Total Deliveries
              </span>
              <div className="text-lg font-bold text-gray-900">
                {profile.totalDeliveries}
              </div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-gray-100 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">
                Primary Hub
              </span>
              <div className="text-sm font-bold text-gray-900 truncate">
                {profile.hubName}
              </div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-gray-100 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">
                Registered Vehicle
              </span>
              <div className="text-sm font-bold text-gray-900 truncate">
                {profile.vehicleType}
              </div>
              <div className="text-[11px] text-gray-500 font-mono">
                {profile.vehicleNumber}
              </div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-gray-100 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">
                Partner Since
              </span>
              <div className="text-sm font-bold text-gray-900">
                {profile.joiningDate}
              </div>
            </div>
          </div>

          {/* Verification Badges */}
          <div className="p-3.5 bg-emerald-50 rounded-2xl border border-emerald-100 space-y-2">
            <h5 className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-emerald-700" />
              <span>Compliance &amp; Freshness Certified</span>
            </h5>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-emerald-800">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Driving License (Verified)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Thermal Bag Issued</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>FSSAI Food Safety Trained</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Bank Mandate Active</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 bg-gray-900 text-white rounded-xl text-xs font-bold hover:bg-black active:scale-98 transition-all"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
