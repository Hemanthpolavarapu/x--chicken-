"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { OrderDTO } from "@x-chicken/shared";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, ApiClientError } from "@/lib/apiClient";
import { LocationModal } from "@/components/header/LocationModal";
import { InteractivePinMap } from "@/components/header/InteractivePinMap";
import {
  ArrowLeft,
  MapPin,
  ShoppingBag,
  CreditCard,
  CheckCircle2,
  Zap,
  AlertCircle,
  Edit3,
  ShieldCheck,
  Plus,
  Minus,
  Trash2,
  RefreshCw,
  Clock,
  ChevronDown,
} from "lucide-react";

const TIME_SLOTS = [
  { label: "6AM - 8AM", endHour: 8 },
  { label: "8AM - 10AM", endHour: 10 },
  { label: "10AM - 12PM", endHour: 12 },
  { label: "12PM - 2PM", endHour: 14 },
  { label: "2PM - 4PM", endHour: 16 },
  { label: "3PM - 5PM", endHour: 17 },
  { label: "5PM - 7PM", endHour: 19 },
  { label: "7PM - 9PM", endHour: 21 },
  { label: "8PM - 10PM", endHour: 22 },
];

export default function CheckoutPage() {
  const router = useRouter();
  const {
    items,
    updateQuantity,
    removeItem,
    subtotal,
    deliveryFee,
    promoCode,
    appliedDiscount,
    clearCart,
    deliveryLocation,
    setDeliveryLocation,
    deliveryEligibility,
    isMounted,
  } = useCart();
  const { customer, isLoading: authLoading, refreshCustomer, setCustomer } = useAuth();

  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState("");
  const [houseFlat, setHouseFlat] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [refreshingOrder, setRefreshingOrder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<OrderDTO | null>(null);

  const [slotMode, setSlotMode] = useState<"NOW" | "LATER">("NOW");
  const [isSlotPickerOpen, setIsSlotPickerOpen] = useState(false);
  const [selectedDateIdx, setSelectedDateIdx] = useState(1);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState("6AM - 8AM");

  const upcomingDates = useMemo(() => {
    const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    const weekdays = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    const base = new Date();
    return [0, 1, 2, 3].map((offset) => {
      const d = new Date(base);
      d.setDate(base.getDate() + offset);
      const dayNum = d.getDate();
      const monthName = months[d.getMonth()];
      const prefix = offset === 0 ? "TODAY" : offset === 1 ? "TOMORROW" : weekdays[d.getDay()];
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
      return {
        offset,
        iso,
        label: `${prefix}, ${dayNum} ${monthName}`,
        shortLabel: offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : `${dayNum} ${monthName}`,
      };
    });
  }, []);

  const activeDate = upcomingDates[selectedDateIdx] || upcomingDates[1];
  const currentHour = new Date().getHours();

  useEffect(() => {
    if (isMounted) {
      void refreshCustomer();
    }
  }, [isMounted, refreshCustomer]);

  useEffect(() => {
    if (isMounted && !authLoading && !customer && !placedOrder) {
      router.replace("/login?next=/checkout");
    }
  }, [isMounted, authLoading, customer, placedOrder, router]);

  useEffect(() => {
    if (customer) {
      setRecipientName((prev) => prev || customer.name || "");
      setPhone((prev) => prev || customer.phone || "");
    }
  }, [customer]);

  useEffect(() => {
    if (deliveryLocation) {
      setStreetAddress(deliveryLocation.addressLine || "");
      setCity(deliveryLocation.city || "");
      setPincode(deliveryLocation.pincode || "");
    }
  }, [deliveryLocation]);

  const finalTotal = Math.max(0, subtotal + deliveryFee - appliedDiscount);

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (items.length === 0) {
      setError("Your cart is empty.");
      return;
    }
    if (!customer) {
      setError("Please sign in to your customer account before confirming your order.");
      return;
    }
    if (!deliveryLocation || deliveryLocation.lat == null || deliveryLocation.lng == null) {
      setError("Please select your delivery location on the map before confirming your order.");
      setIsLocationModalOpen(true);
      return;
    }
    if (!recipientName.trim() || recipientName.trim().length < 2) {
      setError("Please enter a valid recipient name.");
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      setError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }
    const combinedAddress = [houseFlat.trim(), streetAddress.trim()].filter(Boolean).join(", ");
    if (combinedAddress.length < 5) {
      setError("Please enter your complete house/flat number and street address.");
      return;
    }
    if (!city.trim() || city.trim().length < 2) {
      setError("Please enter your delivery city.");
      return;
    }
    if (!/^\d{6}$/.test(pincode.trim())) {
      setError("Please enter a valid 6-digit pincode.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest<{ order: OrderDTO }>("/api/v1/orders", {
        method: "POST",
        headers: {
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          items: items.map((item) => ({
            productId: item.product.id,
            variantId: item.selectedVariant?.id || item.product.variants?.[0]?.id || "default",
            quantity: item.quantity,
            cutPreference: item.selectedCutPreference,
          })),
          deliveryAddress: {
            label: "Home",
            recipientName: recipientName.trim(),
            phone: phone.trim(),
            addressLine: combinedAddress,
            city: city.trim(),
            pincode: pincode.trim(),
            coordinates: {
              lat: deliveryLocation.lat,
              lng: deliveryLocation.lng,
            },
          },
          promoCode: appliedDiscount > 0 ? promoCode.trim().toUpperCase() : undefined,
          paymentMethod: "COD",
          customerNotes: customerNotes.trim() || undefined,
          deliverySlot:
            slotMode === "NOW"
              ? { mode: "NOW" }
              : {
                  mode: "LATER",
                  date: activeDate.iso,
                  dateLabel: activeDate.label,
                  timeSlot: selectedTimeSlot,
                },
        }),
      });
      setPlacedOrder(res.order);
      clearCart();
      window.scrollTo({ top: 0, behavior: "smooth" });
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setCustomer(null);
        setError("Your session expired. Please sign in again to place your order.");
      } else {
        setError(err instanceof Error ? err.message : "Failed to confirm order.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRefreshConfirmedOrder = async () => {
    if (!placedOrder) return;
    setRefreshingOrder(true);
    try {
      const res = await apiRequest<{ order: OrderDTO }>(`/api/v1/orders/${placedOrder.id}`);
      setPlacedOrder(res.order);
    } catch {
      // ignore transient refresh failure
    } finally {
      setRefreshingOrder(false);
    }
  };

  if (!isMounted || authLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-8">
        <p className="text-sm font-semibold text-gray-500">Loading checkout...</p>
      </div>
    );
  }

  if (!customer && !placedOrder) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 shadow-sm p-6 text-center space-y-4">
          <h1 className="text-lg font-black text-gray-900">Sign In Required</h1>
          <p className="text-xs text-gray-500">
            Please sign in to your customer account before proceeding to checkout.
          </p>
          <Link
            href="/login?next=/checkout"
            className="inline-block w-full py-3 rounded-xl bg-[#D11243] hover:bg-[#B00E37] text-white text-xs font-bold"
          >
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

  if (placedOrder) {
    return (
      <div className="min-h-screen bg-gray-50 py-12 px-4 flex items-center justify-center">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-gray-200 shadow-lg p-6 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold text-xs">
              Order {placedOrder.orderNumber} Confirmed
            </span>
            <h1 className="text-2xl font-black text-gray-900">
              {placedOrder.deliverySlot?.mode === "LATER" && placedOrder.status === "PENDING"
                ? `Scheduled for ${placedOrder.deliverySlot.dateLabel} (${placedOrder.deliverySlot.timeSlot})`
                : "Dispatching to Nearest Fresh Store"}
            </h1>
            <p className="text-xs text-gray-500">
              Current status: <strong>{placedOrder.status.replace(/_/g, " ")}</strong>
            </p>
          </div>

          <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-left text-xs space-y-2.5">
            {placedOrder.items?.length > 0 && (
              <div className="space-y-1.5 pb-2 border-b border-gray-200">
                <p className="font-bold text-gray-700">Confirmed Items</p>
                {placedOrder.items.map((item, idx) => (
                  <div key={`${item.productId}-${idx}`} className="flex justify-between gap-3">
                    <span className="text-gray-700">
                      {item.name} ({item.variantLabel}) × {item.quantity}
                    </span>
                    <span className="font-bold text-gray-900 shrink-0">₹{item.lineTotal}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-between gap-4">
              <span className="text-gray-500">Delivery Address</span>
              <span className="font-bold text-gray-900 text-right">
                {placedOrder.deliveryAddress.addressLine}, {placedOrder.deliveryAddress.city} -{" "}
                {placedOrder.deliveryAddress.pincode}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Delivery Slot</span>
              <span className="font-bold text-gray-900">
                {placedOrder.deliverySlot?.mode === "LATER"
                  ? `${placedOrder.deliverySlot.dateLabel} • ${placedOrder.deliverySlot.timeSlot}`
                  : "Now (15-min Express)"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Payment Method</span>
              <span className="font-bold text-gray-900">Pay on Delivery (COD)</span>
            </div>
            <div className="flex justify-between border-t border-gray-200 pt-2 font-black text-sm">
              <span>Payable Amount</span>
              <span className="text-[#D11243]">₹{placedOrder.totalAmount}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleRefreshConfirmedOrder}
              disabled={refreshingOrder}
              className="px-4 py-3 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingOrder ? "animate-spin" : ""}`} />
              <span>Refresh Status</span>
            </button>
            <Link
              href="/orders"
              className="flex-1 bg-[#D11243] hover:bg-[#B00E37] text-white font-bold py-3 rounded-xl text-xs text-center"
            >
              Track Live Order Status
            </Link>
            <Link
              href="/"
              className="flex-1 bg-gray-900 hover:bg-black text-white font-bold py-3 rounded-xl text-xs text-center"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-gray-900 py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="p-2.5 rounded-xl bg-white border border-gray-200 hover:bg-gray-100"
              aria-label="Back to storefront"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-gray-900">Checkout</h1>
              <p className="text-xs text-gray-500">
                Verify delivery location, order summary and payment before confirming
              </p>
            </div>
          </div>

          {deliveryEligibility.checked && deliveryEligibility.express15MinEligible && (
            <span className="inline-flex items-center gap-1 bg-[#D11243] text-white font-bold px-3 py-1.5 rounded-full text-xs">
              <Zap className="w-3.5 h-3.5 fill-current" /> Express 15-min delivery
            </span>
          )}
        </div>

        {items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-4">
            <ShoppingBag className="w-10 h-10 text-gray-300 mx-auto" />
            <p className="text-sm font-bold text-gray-700">Your cart is currently empty.</p>
            <Link
              href="/"
              className="inline-block px-6 py-2.5 rounded-xl bg-[#D11243] text-white text-xs font-bold"
            >
              Browse Fresh Chicken Cuts
            </Link>
          </div>
        ) : (
          <form onSubmit={handleConfirmOrder} className="space-y-6">
            {/* 1. DELIVERY LOCATION */}
            <section className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#FFF0F2] text-[#D11243] flex items-center justify-center font-black text-xs">
                    1
                  </div>
                  <div>
                    <h2 className="font-black text-base text-gray-900">Delivery Location</h2>
                    <p className="text-xs text-gray-500">
                      Orders are dispatched to the nearest eligible store from this pin
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsLocationModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#FFF0F2] hover:bg-[#FFE0E5] text-[#D11243] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{deliveryLocation ? "Change Pin / Location" : "Select Location"}</span>
                </button>
              </div>

              {deliveryLocation && deliveryLocation.lat != null && deliveryLocation.lng != null ? (
                <div className="space-y-3">
                  <InteractivePinMap
                    lat={deliveryLocation.lat}
                    lng={deliveryLocation.lng}
                    onChange={(coords) =>
                      setDeliveryLocation({
                        ...deliveryLocation,
                        lat: coords.lat,
                        lng: coords.lng,
                        source: "pin",
                      })
                    }
                    heightClass="h-44"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5">
                    <span className="flex items-center gap-1.5 font-semibold text-gray-800">
                      <MapPin className="w-4 h-4 text-[#D11243] shrink-0" />
                      <span>
                        Selected Pin: {deliveryLocation.lat.toFixed(5)},{" "}
                        {deliveryLocation.lng.toFixed(5)}
                      </span>
                    </span>
                    {deliveryEligibility.checked && (
                      <span
                        className={`font-bold ${
                          deliveryEligibility.express15MinEligible
                            ? "text-emerald-700"
                            : deliveryEligibility.eligible
                            ? "text-blue-700"
                            : "text-red-600"
                        }`}
                      >
                        {deliveryEligibility.express15MinEligible
                          ? `Express 15-min delivery (${deliveryEligibility.nearestDistanceKm} km)`
                          : deliveryEligibility.eligible
                          ? `Estimated ${deliveryEligibility.estimatedMins} mins (${deliveryEligibility.nearestDistanceKm} km)`
                          : "Outside current open store radius"}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center justify-between gap-3">
                  <span>
                    No delivery pin selected yet. Please choose your location on the map so we can
                    dispatch to the nearest store.
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsLocationModalOpen(true)}
                    className="px-3 py-1.5 rounded-lg bg-[#D11243] text-white font-bold shrink-0 cursor-pointer"
                  >
                    Pick Location
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Recipient Name *</label>
                  <input
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#D11243]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Mobile Number (10 digits) *
                  </label>
                  <input
                    required
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                    placeholder="9876543210"
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#D11243]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    House / Flat / Floor No.
                  </label>
                  <input
                    value={houseFlat}
                    onChange={(e) => setHouseFlat(e.target.value)}
                    placeholder="Flat 204, Sai Residency"
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#D11243]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Street / Area Address *
                  </label>
                  <input
                    required
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    placeholder="Street, Colony, Landmark"
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#D11243]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">City *</label>
                  <input
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City"
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#D11243]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Pincode *</label>
                  <input
                    required
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                    placeholder="6-digit pincode"
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#D11243]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-gray-700 mb-1">
                    Cooking / Delivery Instructions (Optional)
                  </label>
                  <input
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="e.g. Ring doorbell once, medium curry pieces"
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#D11243]"
                  />
                </div>
              </div>
            </section>

            {/* 2. ORDER SUMMARY */}
            <section className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#FFF0F2] text-[#D11243] flex items-center justify-center font-black text-xs">
                    2
                  </div>
                  <h2 className="font-black text-base text-gray-900">
                    Order Summary ({items.length} {items.length === 1 ? "item" : "items"})
                  </h2>
                </div>
                <Link
                  href="/#cuts-catalog"
                  className="px-3 py-1.5 rounded-xl bg-[#FFF0F2] hover:bg-[#FFE0E5] text-[#D11243] text-xs font-bold"
                >
                  + Add More Products
                </Link>
              </div>

              <div className="divide-y divide-gray-100">
                {items.map(({ product, quantity, selectedCutPreference, selectedVariant }) => {
                  const unitPrice = selectedVariant?.price ?? product.price;
                  const unitWeight = selectedVariant?.netWeight ?? product.netWeight;
                  const variantId = selectedVariant?.id;
                  return (
                    <div
                      key={`${product.id}-${variantId || "default"}`}
                      className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <img
                          src={product.image}
                          alt={product.name}
                          className="w-12 h-12 rounded-xl object-cover border border-gray-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-gray-900 truncate">{product.name}</p>
                          <p className="text-gray-500">
                            {unitWeight} • {selectedCutPreference || "Store Master Cut"} • ₹
                            {unitPrice} each
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateQuantity(product.id, -1, variantId)}
                            className="px-2 py-1.5 hover:bg-gray-100 text-gray-700 cursor-pointer"
                            aria-label={`Decrease quantity of ${product.name}`}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2.5 font-black text-gray-900">{quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(product.id, 1, variantId)}
                            className="px-2 py-1.5 hover:bg-gray-100 text-gray-700 cursor-pointer"
                            aria-label={`Increase quantity of ${product.name}`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <span className="font-black text-gray-900 w-14 text-right">
                          ₹{unitPrice * quantity}
                        </span>

                        <button
                          type="button"
                          onClick={() => removeItem(product.id, variantId)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          aria-label={`Remove ${product.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-gray-100 space-y-1.5 text-xs">
                <div className="flex justify-between text-gray-600">
                  <span>Item Subtotal</span>
                  <span>₹{subtotal}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Delivery Charges</span>
                  <span>{deliveryFee === 0 ? "FREE (₹0)" : `₹${deliveryFee}`}</span>
                </div>
                {appliedDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Promo Discount ({promoCode.toUpperCase()})</span>
                    <span>-₹{appliedDiscount}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-black text-gray-950 pt-2 border-t border-gray-200">
                  <span>Final Payable Amount</span>
                  <span className="text-[#D11243]">₹{finalTotal}</span>
                </div>
              </div>
            </section>

            {/* 3. DELIVERY SLOT & PAYMENT METHOD */}
            <section className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#FFF0F2] text-[#D11243] flex items-center justify-center font-black text-xs">
                  3
                </div>
                <div>
                  <h2 className="font-black text-base text-gray-900">
                    Delivery Slot &amp; Payment Method
                  </h2>
                  <p className="text-xs text-gray-500">
                    Choose Express Now or schedule a future delivery slot (1+ days ahead)
                  </p>
                </div>
              </div>

              {/* Now vs Later Pill Toggle (Image 2 style) */}
              <div className="bg-gray-100 p-1.5 rounded-full flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSlotMode("NOW");
                    setIsSlotPickerOpen(false);
                  }}
                  className={`flex-1 py-2.5 px-4 rounded-full text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    slotMode === "NOW"
                      ? "bg-emerald-800 text-white shadow-sm"
                      : "text-gray-700 hover:bg-gray-200/70"
                  }`}
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  <span>Now</span>
                  <span
                    className={`text-[10px] font-bold ${
                      slotMode === "NOW" ? "text-emerald-200" : "text-gray-500"
                    }`}
                  >
                    15 MINS
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSlotMode("LATER");
                    setIsSlotPickerOpen((prev) => (slotMode === "LATER" ? !prev : true));
                  }}
                  className={`flex-1 py-2.5 px-4 rounded-full text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    slotMode === "LATER"
                      ? "bg-emerald-800 text-white shadow-sm"
                      : "text-gray-700 hover:bg-gray-200/70"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Later</span>
                  <span
                    className={`text-[10px] font-bold ${
                      slotMode === "LATER" ? "text-emerald-200" : "text-gray-500"
                    }`}
                  >
                    {slotMode === "LATER" ? activeDate.shortLabel : "SCHEDULE"}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      isSlotPickerOpen && slotMode === "LATER" ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </div>

              {/* Selected Later Slot Dropdown Trigger + Change Delivery Slot Panel (Image 1 style) */}
              {slotMode === "LATER" && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setIsSlotPickerOpen((prev) => !prev)}
                    className="w-full px-4 py-3 rounded-xl bg-gray-50 hover:bg-gray-100 border border-gray-200 flex items-center justify-between text-xs font-bold text-gray-900 cursor-pointer transition-colors"
                  >
                    <span>
                      {activeDate.shortLabel}, {selectedTimeSlot}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-500 transition-transform ${
                        isSlotPickerOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isSlotPickerOpen && (
                    <div className="p-4 sm:p-5 rounded-2xl border border-gray-200 bg-white space-y-4 shadow-sm">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-black text-gray-900">
                          Change Delivery Slot
                        </h3>
                        <button
                          type="button"
                          onClick={() => setIsSlotPickerOpen(false)}
                          className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                        >
                          Done
                        </button>
                      </div>

                      {/* ITEMS IN THE DELIVERY */}
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
                          Items in the Delivery
                        </p>
                        <div className="space-y-1 text-xs text-gray-700">
                          {items.map(({ product, quantity, selectedVariant }) => (
                            <p key={`${product.id}-${selectedVariant?.id || "default"}`}>
                              {quantity} × {product.name} (
                              {selectedVariant?.netWeight ?? product.netWeight})
                            </p>
                          ))}
                        </div>
                      </div>

                      {/* Date Tabs (Today, Tomorrow, +2 days) */}
                      <div className="flex flex-wrap gap-2 pt-1">
                        {upcomingDates.map((d, idx) => (
                          <button
                            key={d.iso}
                            type="button"
                            onClick={() => {
                              setSelectedDateIdx(idx);
                              if (idx === 0) {
                                const firstAvail = TIME_SLOTS.find((s) => s.endHour > currentHour);
                                if (firstAvail) setSelectedTimeSlot(firstAvail.label);
                              }
                            }}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-black tracking-wide uppercase border transition-colors cursor-pointer ${
                              selectedDateIdx === idx
                                ? "bg-emerald-50 border-emerald-500 text-emerald-800"
                                : "bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100"
                            }`}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>

                      {/* Selected Date Header */}
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] font-black tracking-wider text-gray-500 uppercase">
                          {activeDate.label}
                        </span>
                        <div className="h-px flex-1 bg-gray-200" />
                      </div>

                      {/* 3-Column Time Slots Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {TIME_SLOTS.map((slot) => {
                          const isPastToday =
                            activeDate.offset === 0 && slot.endHour <= currentHour;
                          const isSelected = selectedTimeSlot === slot.label;
                          return (
                            <button
                              key={slot.label}
                              type="button"
                              disabled={isPastToday}
                              onClick={() => setSelectedTimeSlot(slot.label)}
                              className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                                isPastToday
                                  ? "bg-gray-50 border-gray-100 text-gray-300 cursor-not-allowed"
                                  : isSelected
                                  ? "bg-emerald-50 border-emerald-500 text-emerald-900 shadow-2xs cursor-pointer"
                                  : "bg-white border-gray-200 text-gray-700 hover:border-gray-300 hover:bg-gray-50 cursor-pointer"
                              }`}
                            >
                              {slot.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <label className="flex items-start gap-3 p-4 rounded-xl border-2 border-[#D11243] bg-[#FFF5F7] cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked
                  readOnly
                  className="mt-1 accent-[#D11243]"
                />
                <div className="flex-1 text-xs">
                  <div className="flex items-center gap-2 font-black text-gray-900">
                    <CreditCard className="w-4 h-4 text-[#D11243]" />
                    <span>Pay on Delivery (Cash / UPI at Doorstep)</span>
                  </div>
                  <p className="text-gray-600 mt-0.5">
                    Pay directly upon fresh delivery. Orders are not marked paid prior to delivery.
                  </p>
                </div>
              </label>
            </section>

            {/* 4. ORDER CONFIRMATION */}
            <section className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 space-y-4 shadow-2xs">
              {!customer && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center justify-between gap-3">
                  <span>Please sign in to your Customer account to confirm this order.</span>
                  <Link
                    href="/login"
                    className="px-3.5 py-1.5 rounded-lg bg-[#D11243] text-white font-bold shrink-0"
                  >
                    Sign In
                  </Link>
                </div>
              )}

              {error && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-gray-500 font-semibold flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" /> Final Payable Amount
                  </p>
                  <p className="text-2xl font-black text-[#D11243]">₹{finalTotal}</p>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-[#D11243] hover:bg-[#B00E37] disabled:opacity-50 text-white font-black text-sm shadow-lg shadow-[#D11243]/25 cursor-pointer"
                >
                  {isSubmitting ? "Confirming Order..." : "Confirm Order"}
                </button>
              </div>
            </section>
          </form>
        )}
      </div>

      <LocationModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
      />
    </div>
  );
}
