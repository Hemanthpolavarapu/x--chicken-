"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  Sparkles,
  Trophy,
  CheckCircle2,
  Clock,
  Target,
  AlertCircle,
  HelpCircle,
  ChevronRight,
  ShieldAlert,
} from "lucide-react";
import type { PartnerIncentive } from "../types";

interface IncentivesViewProps {
  incentives: PartnerIncentive[];
  onBack: () => void;
  onOpenHelp: () => void;
}

export function IncentivesView({
  incentives,
  onBack,
  onOpenHelp,
}: IncentivesViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<"all" | "daily" | "weekly" | "monthly">("all");

  const filteredIncentives = incentives.filter((item) =>
    selectedCategory === "all" ? true : item.category === selectedCategory
  );

  const completedIncentives = incentives.filter((i) => i.isCompleted);
  const pendingIncentives = incentives.filter((i) => !i.isCompleted);

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex flex-col pb-20">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-gray-100 px-4 py-3 shadow-xs">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to home"
              className="p-1.5 -ml-1 text-gray-700 hover:text-gray-900 rounded-full hover:bg-gray-100 active:scale-95 transition-all"
            >
              <ArrowLeft className="w-6 h-6 stroke-[2.2]" />
            </button>
            <h1 className="text-lg font-extrabold text-gray-900 tracking-tight">Incentives</h1>
          </div>

          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="Help with incentives"
            className="p-1.5 text-gray-600 hover:text-gray-900 rounded-full hover:bg-gray-100"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-lg mx-auto w-full p-4 space-y-4">
        {/* Banner */}
        <div className="bg-gradient-to-r from-emerald-700 to-teal-800 text-white rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-200 uppercase tracking-wider">
              Partner Bonus Hub
            </span>
            <Trophy className="w-6 h-6 text-yellow-300" />
          </div>
          <h2 className="text-xl font-extrabold mt-1">Earn Extra with Every Delivery</h2>
          <p className="text-xs text-emerald-100 mt-1 leading-relaxed">
            Hit daily and weekly order targets to unlock instant cash rewards credited straight to your wallet.
          </p>
        </div>

        {/* Category Filter Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {(
            [
              { id: "all", label: "All Incentives" },
              { id: "daily", label: "Daily Rush" },
              { id: "weekly", label: "Weekly Targets" },
              { id: "monthly", label: "Monthly Star" },
            ] as const
          ).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all shrink-0 cursor-pointer ${
                selectedCategory === cat.id
                  ? "bg-gray-900 text-white shadow-2xs"
                  : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-200"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Incentives List */}
        <div className="space-y-3">
          {filteredIncentives.map((item) => {
            const progressPercent = Math.min(
              100,
              Math.round((item.completedCount / item.targetCount) * 100)
            );

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl p-4 border border-gray-100 shadow-2xs space-y-3"
              >
                {/* Header row */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                          item.category === "daily"
                            ? "bg-blue-50 text-blue-700"
                            : item.category === "weekly"
                            ? "bg-purple-50 text-purple-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {item.category}
                      </span>

                      {item.isCompleted && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                          <CheckCircle2 className="w-3 h-3" />
                          Unlocked
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-gray-900 mt-1.5">
                      {item.title}
                    </h3>
                  </div>

                  {/* Reward Badge */}
                  <div className="text-right shrink-0">
                    <span className="text-xs text-gray-400 block font-medium">Reward</span>
                    <span className="text-lg font-black text-emerald-700">
                      +₹{item.rewardAmount}
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-gray-600">
                    <span>
                      {item.completedCount} / {item.targetCount} deliveries completed
                    </span>
                    <span className="text-blue-900 font-bold">{progressPercent}%</span>
                  </div>

                  <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        item.isCompleted ? "bg-emerald-600" : "bg-blue-600"
                      }`}
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Conditions / Rules */}
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 space-y-1 text-[11px] text-gray-600">
                  <div className="font-bold text-gray-800 flex items-center gap-1">
                    <Target className="w-3.5 h-3.5 text-gray-500" />
                    <span>Earning Conditions:</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 pl-1">
                    {item.conditions.map((cond, idx) => (
                      <li key={idx} className="leading-tight">
                        {cond}
                      </li>
                    ))}
                  </ul>
                  <div className="text-[10px] text-gray-400 pt-1 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Valid until {item.expiresIn}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Informative Note */}
        <div className="p-3 bg-blue-50/70 border border-blue-200/60 rounded-xl flex items-start gap-2.5 text-xs text-blue-900">
          <AlertCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Incentives are audited and automatically credited into your Wallet at the end of each payout cycle (midnight daily for Daily Rush, Sunday midnight for Weekly targets).
          </p>
        </div>
      </main>
    </div>
  );
}
