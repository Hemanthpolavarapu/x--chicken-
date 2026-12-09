"use client";

import React, { useState } from "react";
import { ArrowLeft, Trophy, CheckCircle2, Clock, Target, HelpCircle } from "lucide-react";
import type { PartnerDashboardDTO } from "@x-chicken/shared";

interface IncentivesViewProps {
  incentives: PartnerDashboardDTO["incentives"];
  onBack: () => void;
  onOpenHelp: () => void;
}

export function IncentivesView({ incentives, onBack, onOpenHelp }: IncentivesViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<
    "all" | "DAILY" | "WEEKLY" | "MONTHLY"
  >("all");

  const filtered = incentives.filter((item) =>
    selectedCategory === "all" ? true : item.campaign.period === selectedCategory
  );

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex flex-col pb-20">
      <header className="sticky top-0 z-30 bg-white border-b border-gray-100 px-4 py-3 shadow-xs">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to home"
              className="p-1.5 -ml-1 text-gray-700 hover:text-gray-900 rounded-full hover:bg-gray-100 cursor-pointer"
            >
              <ArrowLeft className="w-6 h-6 stroke-[2.2]" />
            </button>
            <h1 className="text-lg font-extrabold text-gray-900 tracking-tight">Incentives</h1>
          </div>

          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="Help with incentives"
            className="p-1.5 text-gray-600 hover:text-gray-900 rounded-full hover:bg-gray-100 cursor-pointer"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-lg mx-auto w-full p-4 space-y-4">
        <div className="bg-gradient-to-r from-emerald-700 to-teal-800 text-white rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-200 uppercase tracking-wider">
              Active Campaigns
            </span>
            <Trophy className="w-6 h-6 text-yellow-300" />
          </div>
          <h2 className="text-xl font-extrabold mt-1">Delivery Target Bonuses</h2>
          <p className="text-xs text-emerald-100 mt-1 leading-relaxed">
            Progress updates automatically from verified completed deliveries.
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {(
            [
              { id: "all", label: "All" },
              { id: "DAILY", label: "Daily" },
              { id: "WEEKLY", label: "Weekly" },
              { id: "MONTHLY", label: "Monthly" },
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

        {filtered.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-gray-100 text-xs text-gray-500">
            No active incentive campaigns in this category right now.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const target = Math.max(1, item.campaign.targetDeliveries);
              const progressPct = Math.min(
                100,
                Math.round((item.completedDeliveries / target) * 100)
              );

              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl p-4 border border-gray-100 shadow-2xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                          {item.campaign.period}
                        </span>
                        {item.isCompleted && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                            <CheckCircle2 className="w-3 h-3" />
                            {item.rewardCredited ? "Credited" : "Completed"}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-gray-900 mt-1.5">
                        {item.campaign.title}
                      </h3>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs text-gray-400 block font-medium">Reward</span>
                      <span className="text-lg font-black text-emerald-700">
                        +₹{item.campaign.rewardAmount}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-gray-600">
                      <span>
                        {item.completedDeliveries} / {item.campaign.targetDeliveries} deliveries
                      </span>
                      <span className="text-blue-900 font-bold">{progressPct}%</span>
                    </div>

                    <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          item.isCompleted ? "bg-emerald-600" : "bg-blue-600"
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 space-y-1 text-[11px] text-gray-600">
                    <div className="font-bold text-gray-800 flex items-center gap-1">
                      <Target className="w-3.5 h-3.5 text-gray-500" />
                      <span>{item.campaign.description}</span>
                    </div>
                    {item.campaign.minAcceptanceRatePct !== undefined && (
                      <p>Min acceptance rate: {item.campaign.minAcceptanceRatePct}%</p>
                    )}
                    <div className="text-[10px] text-gray-400 pt-1 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>
                        Ends {new Date(item.campaign.endAt).toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
