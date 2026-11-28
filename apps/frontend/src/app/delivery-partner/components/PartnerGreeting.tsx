"use client";

import React from "react";
import { Sparkles, ShieldCheck, Flame, Bike } from "lucide-react";

interface PartnerGreetingProps {
  partnerName: string;
  isOnDuty: boolean;
  onGoOnDuty: () => void;
  activeOrdersCount: number;
}

export function PartnerGreeting({
  partnerName,
  isOnDuty,
  onGoOnDuty,
  activeOrdersCount,
}: PartnerGreetingProps) {
  // Determine greeting based on current local time
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 4 && hour < 12) {
      return { text: "Good Morning", emoji: "☀️" };
    }
    if (hour >= 12 && hour < 17) {
      return { text: "Good Afternoon", emoji: "🌤️" };
    }
    return { text: "Good Evening", emoji: "🌙" };
  };

  const { text: timeGreeting, emoji: timeEmoji } = getGreeting();

  return (
    <section className="px-5 py-6 flex flex-col items-center text-center max-w-lg mx-auto">
      {/* Clean Custom Illustration: Hand holding Delivery Partner Phone with Live Duty Status */}
      <div className="relative w-44 h-44 mb-3 flex items-center justify-center">
        {/* Soft background aura circles */}
        <div className="absolute inset-0 bg-gradient-to-b from-red-50/80 to-blue-50/50 rounded-full blur-xl opacity-70" />
        <div className="absolute w-36 h-36 bg-blue-50/60 rounded-full" />

        {/* Vector Illustration */}
        <svg
          viewBox="0 0 200 200"
          className="w-full h-full relative z-10 drop-shadow-sm select-none"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Subtle cloud puffs behind */}
          <path
            d="M50 120 C35 120, 25 105, 38 90 C30 75, 45 60, 60 65 C70 50, 95 50, 105 65 C120 58, 140 70, 135 88 C148 95, 145 118, 130 120 Z"
            fill="#EAF2FD"
            opacity="0.8"
          />

          {/* Smartphone Body */}
          <rect
            x="72"
            y="35"
            width="56"
            height="100"
            rx="10"
            fill="#1E293B"
            stroke="#CBD5E1"
            strokeWidth="2"
          />
          {/* Screen */}
          <rect x="76" y="42" width="48" height="84" rx="6" fill="#F8FAFC" />

          {/* Screen Notch */}
          <rect x="91" y="44" width="18" height="3" rx="1.5" fill="#334155" />

          {/* Screen Interface: Status Card */}
          <rect
            x="81"
            y="54"
            width="38"
            height="22"
            rx="4"
            fill={isOnDuty ? "#DCFCE7" : "#F1F5F9"}
          />
          {/* Duty Switch on phone screen */}
          <rect
            x="86"
            y="61"
            width="28"
            height="9"
            rx="4.5"
            fill={isOnDuty ? "#16A34A" : "#CBD5E1"}
          />
          <circle
            cx={isOnDuty ? "108" : "91"}
            cy="65.5"
            r="3.5"
            fill="#FFFFFF"
          />

          {/* X-Chicken emblem on screen */}
          <rect x="85" y="82" width="30" height="4" rx="2" fill="#D11243" />
          <rect x="85" y="89" width="22" height="3" rx="1.5" fill="#94A3B8" />
          <rect x="85" y="94" width="16" height="3" rx="1.5" fill="#CBD5E1" />

          {/* Left Hand Holding Phone */}
          <path
            d="M62 95 C62 88, 70 85, 75 88 L75 110 C70 114, 62 108, 62 95 Z"
            fill="#F6AD55"
          />
          <path
            d="M58 115 C52 105, 60 92, 74 98 L75 125 C65 128, 55 125, 58 115 Z"
            fill="#ED8936"
          />

          {/* Right Hand Holding & Finger Tapping */}
          <path
            d="M106 65 C108 55, 114 55, 115 65 L118 90 C125 90, 132 98, 130 115 L125 150 C120 160, 105 160, 100 148 L98 120 Z"
            fill="#F6AD55"
          />
          {/* Watch on Wrist */}
          <rect
            x="110"
            y="130"
            width="22"
            height="7"
            rx="2"
            transform="rotate(12 110 130)"
            fill="#0F172A"
          />
          <circle cx="122" cy="134" r="3.5" fill="#64748B" />
        </svg>

        {/* Pulse badge on bottom-right of illustration */}
        <div
          className={`absolute bottom-2 right-4 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-xs flex items-center gap-1.5 border ${
            isOnDuty
              ? "bg-emerald-500 text-white border-emerald-400 animate-pulse"
              : "bg-gray-800 text-gray-200 border-gray-700"
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isOnDuty ? "bg-white" : "bg-gray-400"
            }`}
          />
          {isOnDuty ? "Ready for Orders" : "Offline"}
        </div>
      </div>

      {/* Greeting Typography */}
      <div className="space-y-1">
        <p className="text-sm font-semibold tracking-wide text-gray-500 uppercase">
          Hi {partnerName || "Partner"}
        </p>
        <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight flex items-center justify-center gap-2">
          <span>{timeGreeting}</span>
          <span className="text-xl" role="img" aria-label="greeting icon">
            {timeEmoji}
          </span>
        </h1>
      </div>

      {/* Helpful Status Info / Call to Action */}
      <div className="mt-4 w-full">
        {!isOnDuty ? (
          <div className="bg-gray-50 border border-gray-200/80 rounded-2xl p-4 text-left shadow-2xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-gray-200 flex items-center justify-center shrink-0 text-gray-600">
                <Bike className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h2 className="text-sm font-bold text-gray-900">You are currently Off Duty</h2>
                <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                  Go on duty to receive express chicken delivery requests from nearby X-Chicken stores.
                </p>
                <button
                  type="button"
                  onClick={onGoOnDuty}
                  className="mt-3 w-full py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs active:scale-98 flex items-center justify-center gap-1.5"
                >
                  <span>Go On Duty Now</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 text-left shadow-2xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-emerald-950">You are On Duty</h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-200 text-emerald-900">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping" />
                    LIVE
                  </span>
                </div>
                <p className="text-xs text-emerald-800 mt-0.5 leading-relaxed">
                  {activeOrdersCount > 0
                    ? `You have ${activeOrdersCount} active ${activeOrdersCount === 1 ? "order" : "orders"} in progress.`
                    : "Standing by for express cut-to-order deliveries in your service area."}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* X-Chicken Partner Trust Badges */}
      <div className="grid grid-cols-2 gap-2.5 w-full mt-3">
        <div className="flex items-center gap-2 p-2.5 bg-white rounded-xl border border-gray-100 shadow-2xs">
          <div className="w-7 h-7 rounded-lg bg-red-50 text-[#D11243] flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4" />
          </div>
          <div className="text-left">
            <div className="text-[11px] font-bold text-gray-800">15-Min Express</div>
            <div className="text-[10px] text-gray-500">Fast 3km delivery zone</div>
          </div>
        </div>

        <div className="flex items-center gap-2 p-2.5 bg-white rounded-xl border border-gray-100 shadow-2xs">
          <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="text-left">
            <div className="text-[11px] font-bold text-gray-800">Instant Payouts</div>
            <div className="text-[10px] text-gray-500">Daily bank transfers</div>
          </div>
        </div>
      </div>
    </section>
  );
}
