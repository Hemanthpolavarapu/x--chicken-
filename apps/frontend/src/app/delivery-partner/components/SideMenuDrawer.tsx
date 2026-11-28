"use client";

import React, { useEffect } from "react";
import {
  X,
  User,
  Wallet,
  Sparkles,
  HelpCircle,
  ChevronRight,
  LogOut,
  ShieldCheck,
  Star,
  FileText,
  PhoneCall,
} from "lucide-react";
import type { PartnerProfile } from "../types";

interface SideMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  profile: PartnerProfile;
  onNavigateEarnings: () => void;
  onNavigateIncentives: () => void;
  onOpenHelp: () => void;
  onOpenProfile: () => void;
  onLogout: () => void;
}

export function SideMenuDrawer({
  isOpen,
  onClose,
  profile,
  onNavigateEarnings,
  onNavigateIncentives,
  onOpenHelp,
  onOpenProfile,
  onLogout,
}: SideMenuDrawerProps) {
  // Prevent body scroll when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity duration-300 animate-in fade-in"
      />

      {/* Drawer Container */}
      <div className="relative w-full max-w-[320px] bg-white h-full flex flex-col shadow-2xl z-10 animate-in slide-in-from-left duration-300">
        {/* Top Header Card (Inspired by Screenshot 3) */}
        <div className="bg-gradient-to-r from-emerald-600 to-emerald-700 text-white p-5 pt-7 relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="absolute top-4 right-4 p-1.5 text-white/80 hover:text-white rounded-full hover:bg-white/10 active:scale-95 transition-all"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Profile Row */}
          <div
            onClick={() => {
              onClose();
              onOpenProfile();
            }}
            className="flex items-center gap-3.5 cursor-pointer group"
          >
            {/* Avatar Circle */}
            <div className="w-14 h-14 rounded-full bg-white/20 border-2 border-white/60 flex items-center justify-center text-white shrink-0 shadow-inner group-hover:scale-105 transition-transform">
              {profile.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                <User className="w-7 h-7 stroke-[2.2]" />
              )}
            </div>

            {/* Profile Info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-bold text-base tracking-tight truncate group-hover:underline">
                  {profile.name || "My Profile"}
                </h3>
              </div>

              {/* Rating & Tier Pill */}
              <div className="flex items-center gap-2 mt-1">
                <span className="flex items-center gap-0.5 text-xs font-bold text-yellow-300">
                  <span>{profile.rating.toFixed(1)}</span>
                  <Star className="w-3.5 h-3.5 fill-yellow-300 text-yellow-300" />
                </span>

                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 hover:bg-white/30 text-white border border-white/30 transition-colors">
                  <span>{profile.tier}</span>
                  <ChevronRight className="w-3 h-3" />
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Menu Items (Screenshot 3 cleaned of Rapido bloat) */}
        <div className="flex-1 overflow-y-auto py-3 px-3 space-y-1">
          {/* Item 1: Earnings */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateEarnings();
            }}
            className="w-full flex items-center gap-3.5 p-3 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors text-left group"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 group-hover:bg-blue-100 transition-colors">
              <Wallet className="w-5 h-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-gray-900 group-hover:text-blue-700 transition-colors">
                Earnings
              </div>
              <div className="text-xs text-gray-500 truncate">
                Transfer Money to Bank, History
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-gray-700 transition-colors" />
          </button>

          {/* Item 2: Incentives and More */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateIncentives();
            }}
            className="w-full flex items-center gap-3.5 p-3 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors text-left group"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 group-hover:bg-emerald-100 transition-colors">
              <Sparkles className="w-5 h-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-gray-900 group-hover:text-emerald-700 transition-colors">
                Incentives and Bonuses
              </div>
              <div className="text-xs text-gray-500 truncate">
                View available delivery targets and bonuses
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-gray-700 transition-colors" />
          </button>

          {/* Item 3: Partner Safety & Delivery Protocols */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenHelp();
            }}
            className="w-full flex items-center gap-3.5 p-3 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors text-left group"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 group-hover:bg-amber-100 transition-colors">
              <ShieldCheck className="w-5 h-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-gray-900 group-hover:text-amber-700 transition-colors">
                Safety &amp; Insurance
              </div>
              <div className="text-xs text-gray-500 truncate">
                Accident coverage &amp; fresh delivery safety
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-gray-700 transition-colors" />
          </button>

          {/* Item 4: Help & Support */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenHelp();
            }}
            className="w-full flex items-center gap-3.5 p-3 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors text-left group"
          >
            <div className="w-10 h-10 rounded-xl bg-red-50 text-[#D11243] flex items-center justify-center shrink-0 group-hover:bg-red-100 transition-colors">
              <HelpCircle className="w-5 h-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-gray-900 group-hover:text-[#D11243] transition-colors">
                Help &amp; Support
              </div>
              <div className="text-xs text-gray-500 truncate">
                Partner hotline, payout queries &amp; FAQs
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-gray-700 transition-colors" />
          </button>

          <div className="pt-2 border-t border-gray-100 my-2" />

          {/* Quick Support Hotline Banner */}
          <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
            <div className="flex items-center gap-2 text-xs font-semibold text-gray-700 mb-1">
              <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
              <span>Partner Hotline: 1800-X-CHICKEN</span>
            </div>
            <p className="text-[11px] text-gray-500 leading-tight">
              24/7 dedicated dispatch &amp; emergency support for on-duty riders.
            </p>
          </div>
        </div>

        {/* Footer with App Info & Logout */}
        <div className="p-4 border-t border-gray-100 bg-gray-50/70">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors active:scale-98"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>

          <div className="text-center text-[11px] text-gray-400 mt-2">
            X-Chicken Delivery Partner App • v1.0.0
          </div>
        </div>
      </div>
    </div>
  );
}
