"use client";

import React, { useEffect } from "react";
import {
  X,
  User,
  Wallet,
  Sparkles,
  HelpCircle,
  ChevronRight,
  ShieldCheck,
  Star,
  PhoneCall,
  LogOut,
} from "lucide-react";
import type { DeliveryPartnerDTO } from "@x-chicken/shared";

interface SideMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  partner: DeliveryPartnerDTO;
  onNavigateEarnings: () => void;
  onNavigateIncentives: () => void;
  onOpenHelp: () => void;
  onOpenProfile: () => void;
  onLogout?: () => void;
}

export function SideMenuDrawer({
  isOpen,
  onClose,
  partner,
  onNavigateEarnings,
  onNavigateIncentives,
  onOpenHelp,
  onOpenProfile,
  onLogout,
}: SideMenuDrawerProps) {
  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div onClick={onClose} className="fixed inset-0 bg-black/50 backdrop-blur-xs" />

      <div className="relative w-full max-w-[320px] bg-white h-full flex flex-col shadow-2xl z-10">
        <div className="bg-gradient-to-r from-emerald-600 to-emerald-700 text-white p-5 pt-7 relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="absolute top-4 right-4 p-1.5 text-white/80 hover:text-white rounded-full hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenProfile();
            }}
            className="flex items-center gap-3.5 text-left w-full group cursor-pointer"
          >
            <div className="w-14 h-14 rounded-full bg-white/20 border-2 border-white/60 flex items-center justify-center text-white shrink-0">
              <User className="w-7 h-7 stroke-[2.2]" />
            </div>

            <div className="flex-1 min-w-0">
              <h3 className="font-bold text-base tracking-tight truncate group-hover:underline">
                {partner.fullName}
              </h3>

              <div className="flex items-center gap-2 mt-1">
                <span className="flex items-center gap-0.5 text-xs font-bold text-yellow-300">
                  <span>
                    {partner.ratingCount > 0 ? partner.ratingAverage.toFixed(1) : "New"}
                  </span>
                  <Star className="w-3.5 h-3.5 fill-yellow-300 text-yellow-300" />
                </span>

                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white border border-white/30">
                  <span>{partner.approvalStatus}</span>
                  <ChevronRight className="w-3 h-3" />
                </span>
              </div>
            </div>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-3 px-3 space-y-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateEarnings();
            }}
            className="w-full flex items-center gap-3.5 p-3 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors text-left group cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-gray-900">Earnings</div>
              <div className="text-xs text-gray-500 truncate">
                Daily, weekly earnings &amp; wallet
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-400" />
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateIncentives();
            }}
            className="w-full flex items-center gap-3.5 p-3 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors text-left group cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-gray-900">Incentives</div>
              <div className="text-xs text-gray-500 truncate">
                Targets, bonuses &amp; progress
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-400" />
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenHelp();
            }}
            className="w-full flex items-center gap-3.5 p-3 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors text-left group cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-gray-900">Safety &amp; Guidelines</div>
              <div className="text-xs text-gray-500 truncate">
                Freshness handling &amp; rider safety
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-400" />
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenHelp();
            }}
            className="w-full flex items-center gap-3.5 p-3 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors text-left group cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-red-50 text-[#D11243] flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-gray-900">Help &amp; Support</div>
              <div className="text-xs text-gray-500 truncate">
                Partner hotline &amp; FAQs
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-400" />
          </button>

          <div className="pt-2 border-t border-gray-100 my-2" />

          <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
            <div className="flex items-center gap-2 text-xs font-semibold text-gray-700 mb-1">
              <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
              <span>Partner Support Line</span>
            </div>
            <p className="text-[11px] text-gray-500 leading-tight">
              Authenticated session active for {partner.phone}.
            </p>
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[#D11243] text-xs font-bold cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
