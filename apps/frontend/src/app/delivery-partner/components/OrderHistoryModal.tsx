"use client";

import React from "react";
import { X, Receipt, CheckCircle2, Calendar, MapPin, Store } from "lucide-react";
import type { DeliveryOrder } from "../types";

interface OrderHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  completedOrders: DeliveryOrder[];
}

export function OrderHistoryModal({
  isOpen,
  onClose,
  completedOrders,
}: OrderHistoryModalProps) {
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
            <Receipt className="w-5 h-5 text-gray-800" />
            <h3 className="font-extrabold text-base text-gray-900 tracking-tight">Order Earnings History</h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Orders list */}
        <div className="p-4 overflow-y-auto space-y-3">
          {completedOrders.length === 0 ? (
            <div className="py-12 text-center text-gray-400 text-xs">
              No completed delivery records found.
            </div>
          ) : (
            completedOrders.map((order) => (
              <div
                key={order.id}
                className="p-3.5 bg-gray-50 rounded-2xl border border-gray-100 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-gray-900">{order.orderNumber}</span>
                  <span className="font-black text-emerald-700 text-sm">
                    +₹{order.deliveryFee + (order.tip || 0)}
                  </span>
                </div>

                <div className="text-gray-600">
                  <div className="font-semibold text-gray-800">{order.customerName}</div>
                  <div className="text-gray-500 text-[11px] truncate">{order.customerAddress}</div>
                </div>

                <div className="border-t border-gray-200/60 pt-2 flex items-center justify-between text-[11px] text-gray-500">
                  <span>Store: {order.storeName}</span>
                  <span>{order.placedAt}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 bg-gray-900 text-white rounded-xl text-xs font-bold hover:bg-black active:scale-98 transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
