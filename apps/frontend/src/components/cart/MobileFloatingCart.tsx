"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { ShoppingBag, ArrowRight, Zap } from "lucide-react";

export function MobileFloatingCart() {
  const router = useRouter();
  const { items, totalItems, subtotal, setIsCartOpen, isMounted } = useCart();
  const { customer } = useAuth();

  if (!isMounted || totalItems === 0) return null;

  const firstItemName = items[0]?.product?.name;
  const extraCount = items.length > 1 ? ` + ${items.length - 1} more` : "";

  const handleCheckout = () => {
    if (!customer) {
      router.push("/login?next=/checkout");
      return;
    }
    router.push("/checkout");
  };

  return (
    <div className="fixed bottom-16 md:bottom-4 left-3 right-3 md:left-1/2 md:-translate-x-1/2 md:w-full md:max-w-2xl z-40 animate-in slide-in-from-bottom duration-300">
      <div className="w-full bg-[#D11243] text-white p-2.5 sm:p-3 rounded-2xl shadow-2xl flex items-center justify-between gap-2 border border-white/20">
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center font-black text-xs shrink-0">
            {totalItems}
          </div>
          <div className="min-w-0 leading-tight">
            <span className="text-xs sm:text-sm font-black block truncate">
              {totalItems} {totalItems === 1 ? "Item" : "Items"} Added • ₹{subtotal}
            </span>
            <span className="text-[10px] sm:text-[11px] text-white/85 font-medium flex items-center gap-1 truncate">
              <Zap className="w-2.5 h-2.5 fill-current text-amber-300 shrink-0" />
              <span className="truncate">
                {firstItemName ? `${firstItemName}${extraCount}` : "15 min Store Express"}
              </span>
            </span>
          </div>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="flex items-center gap-1 text-xs font-bold bg-white/15 hover:bg-white/25 px-3 py-2 rounded-xl transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Cart</span>
          </button>
          <button
            type="button"
            onClick={handleCheckout}
            className="flex items-center gap-1 text-xs font-black bg-white text-[#D11243] hover:bg-gray-100 px-3 sm:px-4 py-2 rounded-xl transition-colors cursor-pointer"
          >
            <span>{customer ? "Checkout" : "Login & Checkout"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
