"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Store, MapPin, Clock, Navigation, Check, X, Loader2, Hexagon } from "lucide-react";
import type { DeliveryOfferDTO, RoadRouteDTO } from "@x-chicken/shared";
import { apiRequest } from "@/lib/apiClient";

const PartnerLiveMap = dynamic(
  () => import("./PartnerLiveMap").then((m) => m.PartnerLiveMap),
  { ssr: false }
);

interface IncomingOfferModalProps {
  offer: DeliveryOfferDTO | null;
  partnerCoords?: { lat: number; lng: number } | null;
  h3CellId?: string;
  submittingOfferId: string | null;
  onAccept: (offerId: string) => void;
  onReject: (offerId: string, reason?: string) => void;
  onOfferExpired: () => void;
}

export function IncomingOfferModal({
  offer,
  partnerCoords,
  h3CellId,
  submittingOfferId,
  onAccept,
  onReject,
  onOfferExpired,
}: IncomingOfferModalProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pickupRoute, setPickupRoute] = useState<RoadRouteDTO | null>(null);

  useEffect(() => {
    if (!offer) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (new Date(offer.expiresAt).getTime() <= current) {
        onOfferExpired();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [offer, onOfferExpired]);

  useEffect(() => {
    if (!offer || !partnerCoords) return;
    let active = true;
    const qs = new URLSearchParams({
      storeId: offer.storeId,
      fromLat: String(partnerCoords.lat),
      fromLng: String(partnerCoords.lng),
    });
    apiRequest<{ route: RoadRouteDTO }>(`/api/v1/delivery/partner/route?${qs.toString()}`)
      .then((res) => {
        if (active) setPickupRoute(res.route);
      })
      .catch(() => {
        if (active) setPickupRoute(null);
      });
    return () => {
      active = false;
    };
  }, [offer, partnerCoords]);

  if (!offer) return null;

  const remainingSec = Math.max(
    0,
    Math.ceil((new Date(offer.expiresAt).getTime() - nowMs) / 1000)
  );
  const totalSec = Math.max(
    1,
    Math.ceil((new Date(offer.expiresAt).getTime() - new Date(offer.offeredAt).getTime()) / 1000)
  );
  const pct = Math.min(100, Math.round((remainingSec / totalSec) * 100));
  const isBusy = submittingOfferId === offer.id;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" />

      <div className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl z-10 overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="bg-emerald-700 text-white px-5 py-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100 block">
              New Delivery Request • {offer.orderNumber}
            </span>
            <div className="text-2xl font-black mt-0.5">₹{offer.estimatedEarnings}</div>
          </div>

          <div className="text-right">
            <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/20 text-xs font-extrabold">
              <Clock className="w-3.5 h-3.5" />
              <span>{remainingSec}s</span>
            </div>
            <div className="text-[11px] text-emerald-100 mt-1">
              Est. {pickupRoute ? `${pickupRoute.durationMins}m pickup` : `${offer.estimatedDurationMins}m total`} • {offer.itemCount} item(s)
            </div>
          </div>
        </div>

        <div className="w-full h-1.5 bg-gray-100">
          <div
            className="h-full bg-[#D11243] transition-all duration-1000"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="p-5 space-y-4">
          {/* Vendor Map */}
          <PartnerLiveMap
            partnerCoords={partnerCoords ?? null}
            pickupCoords={{
              lat: offer.storeCoordinates.lat,
              lng: offer.storeCoordinates.lng,
              label: offer.storeName,
            }}
            h3CellId={offer.storeH3CellId ?? h3CellId}
            routePolyline={pickupRoute?.polyline}
            heightClass="h-36"
          />

          <div className="flex items-center justify-between text-[11px] text-gray-600 bg-gray-50 px-3 py-1.5 rounded-xl border border-gray-100">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Hexagon className="w-3.5 h-3.5 text-blue-700" />
              H3 Ring {offer.h3RingDistance ?? 0}
              {offer.storeH3CellId ? ` • ${offer.storeH3CellId}` : ""}
            </span>
            <span className="font-bold text-gray-800">
              {pickupRoute
                ? `${pickupRoute.distanceKm.toFixed(1)} km road • ~${pickupRoute.durationMins} mins`
                : `${offer.pickupDistanceKm.toFixed(1)} km pickup`}
            </span>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-50 text-[#D11243] flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-gray-400 uppercase">Pickup Store</span>
                <span className="text-xs font-bold text-gray-700">
                  {offer.pickupDistanceKm.toFixed(1)} km
                </span>
              </div>
              <div className="text-sm font-bold text-gray-900 truncate">{offer.storeName}</div>
              <div className="text-xs text-gray-500">{offer.storeAddress}</div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-gray-400 uppercase">Drop Zone</span>
                <span className="text-xs font-bold text-gray-700">
                  {offer.dropDistanceKm.toFixed(1)} km drop
                </span>
              </div>
              <div className="text-sm font-bold text-gray-900">{offer.customerDropArea}</div>
              <div className="text-xs text-gray-500">
                Order Value: ₹{offer.totalAmount} •{" "}
                {offer.paymentMethod === "COD"
                  ? `Collect Cash ₹${offer.totalAmount}`
                  : "Online Paid"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onReject(offer.id, "Declined by partner")}
              className="py-3 px-4 rounded-xl border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
              <span>Reject</span>
            </button>

            <button
              type="button"
              disabled={isBusy || remainingSec <= 0}
              onClick={() => onAccept(offer.id)}
              className="py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>{isBusy ? "Accepting..." : "Accept Order"}</span>
            </button>
          </div>

          <div className="text-center text-[11px] text-gray-400 flex items-center justify-center gap-1">
            <Navigation className="w-3 h-3" />
            <span>Exact customer street address unlocks after vendor handover verification</span>
          </div>
        </div>
      </div>
    </div>
  );
}
