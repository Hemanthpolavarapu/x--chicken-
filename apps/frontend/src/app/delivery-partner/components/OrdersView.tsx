"use client";

import React, { useState } from "react";
import {
  Package,
  Store,
  MapPin,
  Phone,
  Navigation,
  CheckCircle2,
  Clock,
  Bike,
  ShieldCheck,
  ChevronRight,
  Receipt,
  ArrowRight,
  Flame,
} from "lucide-react";
import type { DeliveryOrder } from "../types";

interface OrdersViewProps {
  orders: DeliveryOrder[];
  completedOrders: DeliveryOrder[];
  onUpdateOrderStatus: (orderId: string, nextStatus: DeliveryOrder["status"]) => void;
  onCallCustomer: (phone: string) => void;
  onNavigateStore: (address: string) => void;
  isOnDuty: boolean;
  onGoOnDuty: () => void;
}

export function OrdersView({
  orders,
  completedOrders,
  onUpdateOrderStatus,
  onCallCustomer,
  onNavigateStore,
  isOnDuty,
  onGoOnDuty,
}: OrdersViewProps) {
  const [activeTab, setActiveTab] = useState<"active" | "history">("active");

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex flex-col pb-24">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-gray-100 px-4 py-3 shadow-xs">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <h1 className="text-lg font-extrabold text-gray-900 tracking-tight">Delivery Orders</h1>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-red-50 text-[#D11243]">
            {orders.length} Active
          </span>
        </div>
      </header>

      {/* Segmented Switcher */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-lg mx-auto grid grid-cols-2 text-center">
          <button
            type="button"
            onClick={() => setActiveTab("active")}
            className={`py-3 text-sm font-bold transition-all relative ${
              activeTab === "active"
                ? "text-blue-900"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Active Orders ({orders.length})
            {activeTab === "active" && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-900 rounded-t-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`py-3 text-sm font-bold transition-all relative ${
              activeTab === "history"
                ? "text-blue-900"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Delivered ({completedOrders.length})
            {activeTab === "history" && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-900 rounded-t-full" />
            )}
          </button>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-lg mx-auto w-full p-4 space-y-4">
        {activeTab === "active" ? (
          orders.length === 0 ? (
            /* Clean Empty State */
            <div className="bg-white rounded-3xl p-8 border border-gray-100 shadow-2xs text-center my-6 flex flex-col items-center">
              <div className="w-20 h-20 rounded-full bg-red-50 text-[#D11243] flex items-center justify-center mb-4">
                <Bike className="w-10 h-10" />
              </div>
              <h3 className="text-base font-extrabold text-gray-900">
                {isOnDuty ? "No active deliveries right now" : "You are currently OFF DUTY"}
              </h3>
              <p className="text-xs text-gray-500 max-w-xs mt-1.5 leading-relaxed">
                {isOnDuty
                  ? "Standing by for express orders. Stay close to X-Chicken store hubs in your zone to receive orders faster."
                  : "Switch to ON DUTY above to start receiving fresh poultry express delivery requests."}
              </p>

              {!isOnDuty && (
                <button
                  type="button"
                  onClick={onGoOnDuty}
                  className="mt-5 py-2.5 px-6 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs active:scale-98"
                >
                  Go On Duty Now
                </button>
              )}
            </div>
          ) : (
            /* Active Orders List */
            <div className="space-y-4">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-gray-200/90 shadow-sm overflow-hidden"
                >
                  {/* Order Top Banner */}
                  <div className="bg-gray-50 px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">
                        Order ID
                      </span>
                      <span className="text-sm font-extrabold text-gray-900">
                        {order.orderNumber}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900">
                        <Clock className="w-3 h-3" />
                        {order.status === "ASSIGNED"
                          ? "Pick up from Store"
                          : order.status === "PICKED_UP"
                          ? "Picked Up"
                          : "Out for Delivery"}
                      </span>
                    </div>
                  </div>

                  {/* Pickup & Drop Points */}
                  <div className="p-4 space-y-4">
                    {/* Pickup: Store */}
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-red-50 text-[#D11243] flex items-center justify-center shrink-0 mt-0.5">
                        <Store className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                            PICKUP STORE
                          </span>
                          <span className="text-xs font-bold text-gray-600">
                            {order.distanceKm} km away
                          </span>
                        </div>
                        <div className="text-sm font-bold text-gray-900 truncate">
                          {order.storeName}
                        </div>
                        <div className="text-xs text-gray-500 line-clamp-1">
                          {order.storeAddress}
                        </div>
                      </div>
                    </div>

                    {/* Divider Line */}
                    <div className="border-l-2 border-dashed border-gray-200 ml-4 h-4 -my-2" />

                    {/* Dropoff: Customer */}
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                        <MapPin className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
                          DELIVER TO
                        </span>
                        <div className="text-sm font-bold text-gray-900">
                          {order.customerName}
                        </div>
                        <div className="text-xs text-gray-500 leading-snug">
                          {order.customerAddress}
                        </div>
                      </div>
                    </div>

                    {/* Items Breakdown */}
                    <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                      <div className="text-xs font-bold text-gray-700 mb-1 flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-[#D11243]" />
                        <span>Fresh Items ({order.items.length})</span>
                      </div>
                      <div className="space-y-1">
                        {order.items.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between text-xs text-gray-700"
                          >
                            <span>
                              {item.quantity}x {item.name}
                            </span>
                            {item.cutPreference && (
                              <span className="text-[11px] text-gray-500 bg-white px-1.5 py-0.5 rounded border border-gray-200">
                                {item.cutPreference}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="border-t border-gray-200/80 my-2 pt-1.5 flex items-center justify-between text-xs font-bold">
                        <span className="text-gray-600">Payment:</span>
                        <span
                          className={
                            order.paymentMethod === "COD"
                              ? "text-amber-800 bg-amber-50 px-2 py-0.5 rounded"
                              : "text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded"
                          }
                        >
                          {order.paymentMethod === "COD"
                            ? `Collect Cash ₹${order.totalAmount}`
                            : `Paid Online (₹${order.totalAmount})`}
                        </span>
                      </div>
                    </div>

                    {/* Earning for Partner */}
                    <div className="flex items-center justify-between px-2 py-1 text-xs">
                      <span className="text-gray-500">Your Delivery Earning:</span>
                      <span className="font-extrabold text-emerald-700 text-sm">
                        +₹{order.deliveryFee + (order.tip || 0)}
                      </span>
                    </div>

                    {/* Action Buttons */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onCallCustomer(order.customerPhone)}
                        className="py-2.5 px-3 rounded-xl border border-gray-300 hover:bg-gray-50 active:bg-gray-100 text-gray-700 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5 text-gray-500" />
                        <span>Call Customer</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onNavigateStore(order.storeAddress)}
                        className="py-2.5 px-3 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-900 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                      >
                        <Navigation className="w-3.5 h-3.5 text-blue-700" />
                        <span>Map Route</span>
                      </button>
                    </div>

                    {/* Primary Status Advance Button */}
                    <div className="pt-1">
                      {order.status === "ASSIGNED" && (
                        <button
                          type="button"
                          onClick={() => onUpdateOrderStatus(order.id, "PICKED_UP")}
                          className="w-full py-3 px-4 rounded-xl bg-blue-900 hover:bg-blue-950 text-white font-bold text-xs shadow-xs active:scale-98 transition-all flex items-center justify-center gap-2"
                        >
                          <Package className="w-4 h-4" />
                          <span>Confirm Pickup from Store</span>
                        </button>
                      )}

                      {order.status === "PICKED_UP" && (
                        <button
                          type="button"
                          onClick={() => onUpdateOrderStatus(order.id, "OUT_FOR_DELIVERY")}
                          className="w-full py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs active:scale-98 transition-all flex items-center justify-center gap-2"
                        >
                          <Bike className="w-4 h-4" />
                          <span>Start Express Delivery</span>
                        </button>
                      )}

                      {order.status === "OUT_FOR_DELIVERY" && (
                        <button
                          type="button"
                          onClick={() => onUpdateOrderStatus(order.id, "DELIVERED")}
                          className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs active:scale-98 transition-all flex items-center justify-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Complete Delivery &amp; Collect Payment</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          /* Completed Orders History */
          <div className="space-y-3">
            {completedOrders.length === 0 ? (
              <div className="bg-white rounded-2xl p-6 text-center text-gray-500 border border-gray-100">
                No past deliveries yet today.
              </div>
            ) : (
              completedOrders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl p-4 border border-gray-100 shadow-2xs space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-gray-900">{order.orderNumber}</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-full text-[10px]">
                      <CheckCircle2 className="w-3 h-3" />
                      Delivered
                    </span>
                  </div>

                  <div className="text-xs text-gray-600">
                    <span className="font-semibold">{order.customerName}</span> • {order.customerAddress}
                  </div>

                  <div className="border-t border-gray-100 pt-2 flex items-center justify-between text-xs">
                    <span className="text-gray-400">{order.placedAt}</span>
                    <span className="font-extrabold text-emerald-700">
                      Earned +₹{order.deliveryFee + (order.tip || 0)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
