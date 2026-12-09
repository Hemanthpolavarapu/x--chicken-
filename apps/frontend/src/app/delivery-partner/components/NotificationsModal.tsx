"use client";

import React from "react";
import { X, Bell, CheckCircle2, PackageCheck } from "lucide-react";
import type { PartnerDashboardDTO } from "@x-chicken/shared";

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: PartnerDashboardDTO["recentNotifications"];
  onMarkAllRead: () => void;
}

export function NotificationsModal({
  isOpen,
  onClose,
  notifications,
  onMarkAllRead,
}: NotificationsModalProps) {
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
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-gray-800" />
            <h3 className="font-extrabold text-base text-gray-900 tracking-tight">Notifications</h3>
          </div>

          <div className="flex items-center gap-2">
            {notifications.some((n) => !n.isRead) && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="text-xs font-bold text-blue-700 hover:underline px-2 py-1 cursor-pointer"
              >
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-1.5 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5">
          {notifications.length === 0 ? (
            <div className="py-12 text-center text-gray-400 text-xs">
              No notifications yet. Live order offers and earnings alerts will appear here.
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                className={`p-3.5 rounded-2xl border transition-all ${
                  item.isRead
                    ? "bg-white border-gray-100 text-gray-700"
                    : "bg-blue-50/50 border-blue-100 text-gray-900"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        item.type.includes("ORDER") || item.type.includes("OFFER")
                          ? "bg-emerald-100 text-emerald-800"
                          : item.type.includes("INCENTIVE")
                          ? "bg-amber-100 text-amber-800"
                          : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {item.type.includes("ORDER") || item.type.includes("OFFER") ? (
                        <PackageCheck className="w-4 h-4" />
                      ) : item.type.includes("INCENTIVE") ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Bell className="w-4 h-4" />
                      )}
                    </div>

                    <div>
                      <h4 className="text-xs font-bold">{item.title}</h4>
                      <p className="text-[11px] text-gray-600 mt-0.5 leading-snug">
                        {item.message}
                      </p>
                    </div>
                  </div>

                  <span className="text-[10px] text-gray-400 whitespace-nowrap">
                    {new Date(item.createdAt).toLocaleTimeString("en-IN", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
