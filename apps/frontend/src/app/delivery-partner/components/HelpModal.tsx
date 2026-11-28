"use client";

import React from "react";
import { X, Headphones, PhoneCall, ShieldAlert, FileQuestion, HelpCircle, AlertTriangle } from "lucide-react";

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HelpModal({ isOpen, onClose }: HelpModalProps) {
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
          <div className="flex items-center gap-2">
            <Headphones className="w-5 h-5 text-gray-800" />
            <h3 className="font-extrabold text-base text-gray-900 tracking-tight">Partner Support &amp; Help</h3>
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
          {/* Emergency SOS Hotline */}
          <div className="p-4 bg-red-50 rounded-2xl border border-red-200">
            <div className="flex items-center gap-2 text-red-900 font-bold text-xs mb-1">
              <AlertTriangle className="w-4 h-4 text-red-600" />
              <span>Accident &amp; Emergency SOS</span>
            </div>
            <p className="text-xs text-red-800 leading-snug">
              Immediate on-road medical or emergency assistance while on duty.
            </p>
            <a
              href="tel:18009244253"
              className="mt-3 w-full py-2.5 px-4 bg-[#D11243] hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-colors"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Call Emergency Line (1800-X-CHICKEN)</span>
            </a>
          </div>

          {/* Partner Dispatch Support */}
          <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100 space-y-2">
            <h4 className="text-xs font-bold text-gray-900">Live Order Dispatch Support</h4>
            <p className="text-xs text-gray-500">
              Assistance with store pickups, customer unreachable, address changes, or cut verification.
            </p>
            <div className="flex gap-2 pt-1">
              <a
                href="tel:04060002000"
                className="flex-1 py-2 px-3 bg-white border border-gray-200 hover:bg-gray-100 text-gray-800 rounded-xl text-xs font-semibold text-center"
              >
                Call Dispatch
              </a>
              <button
                type="button"
                onClick={() => alert("Connecting to Partner Live Chat...")}
                className="flex-1 py-2 px-3 bg-blue-900 hover:bg-blue-950 text-white rounded-xl text-xs font-semibold text-center"
              >
                Chat Support
              </button>
            </div>
          </div>

          {/* Frequently Asked Questions */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
              <FileQuestion className="w-4 h-4 text-gray-500" />
              <span>Common Questions</span>
            </h4>

            <details className="p-3 bg-white border border-gray-100 rounded-xl text-xs">
              <summary className="font-semibold text-gray-800 cursor-pointer">
                When are daily incentives transferred to my bank?
              </summary>
              <p className="mt-2 text-gray-600 leading-relaxed">
                Daily earnings are automatically transferred to your verified bank account every night at 11:30 PM with zero transfer fees.
              </p>
            </details>

            <details className="p-3 bg-white border border-gray-100 rounded-xl text-xs">
              <summary className="font-semibold text-gray-800 cursor-pointer">
                What if a customer is not answering at drop-off?
              </summary>
              <p className="mt-2 text-gray-600 leading-relaxed">
                Please ring the doorbell and call through the app twice. If unanswered after 5 minutes, contact Live Dispatch to cancel or return the fresh meat parcel to the pickup store.
              </p>
            </details>

            <details className="p-3 bg-white border border-gray-100 rounded-xl text-xs">
              <summary className="font-semibold text-gray-800 cursor-pointer">
                How is meat hygiene and cold-chain maintained?
              </summary>
              <p className="mt-2 text-gray-600 leading-relaxed">
                Always carry the insulated thermal delivery bag provided during onboarding. Never open sealed freshness pouches.
              </p>
            </details>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 bg-gray-900 text-white rounded-xl text-xs font-bold hover:bg-black active:scale-98 transition-all"
          >
            Close Support
          </button>
        </div>
      </div>
    </div>
  );
}
