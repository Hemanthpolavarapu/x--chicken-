"use client";

import React, { useEffect, useEffectEvent, useRef, useState } from "react";
import { MapPin, X, Navigation, AlertCircle } from "lucide-react";
import { useCart } from "@/context/CartContext";

import { reverseGeocode } from "@/lib/geolocation";
import { locateCustomer, MAX_AUTO_ACCURACY } from "./customerGps";
import { InteractivePinMap } from "./InteractivePinMap";

interface LocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  autoLocate?: boolean;
}

export function LocationModal(props: LocationModalProps) {
  return props.isOpen ? <LocationPicker {...props} /> : null;
}

function LocationPicker({
  autoLocate = false,
  onClose,
}: LocationModalProps) {
  const { deliveryLocation, setDeliveryLocation } = useCart();

  const [detecting, setDetecting] = useState(autoLocate);
  const requestId = useRef(0);
  const cancelGps = useRef<(() => void) | undefined>(undefined);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [resolving, setResolving] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const [pinCoords, setPinCoords] = useState<{ lat: number; lng: number }>(() =>
    !autoLocate && deliveryLocation?.lat != null && deliveryLocation?.lng != null
      ? { lat: deliveryLocation.lat, lng: deliveryLocation.lng }
      : { lat: 22.5, lng: 79 }
  );
  const [hasChosenCoords, setHasChosenCoords] = useState<boolean>(
    !autoLocate && deliveryLocation?.lat != null && deliveryLocation?.lng != null
  );
  const [addressLine, setAddressLine] = useState(autoLocate ? "" : deliveryLocation?.addressLine || "");
  const [area, setArea] = useState(autoLocate ? "" : deliveryLocation?.area || "");
  const [city, setCity] = useState(autoLocate ? "" : deliveryLocation?.city || "");
  const [pincode, setPincode] = useState(autoLocate ? "" : deliveryLocation?.pincode || "");
  const [source, setSource] = useState<"gps" | "pin" | "manual">(
    autoLocate ? "manual" : deliveryLocation?.source || "manual"
  );
  const needsPin = accuracy !== null && accuracy > MAX_AUTO_ACCURACY;
  const cancelLookup = () => {
    requestId.current++;
    cancelGps.current?.();
    setDetecting(false);
    setResolving(false);
  };

  const selectPoint = async (coords: { lat: number; lng: number }, metres?: number) => {
    cancelLookup();
    const request = requestId.current;
    setHasChosenCoords(true);
    setPinCoords(coords);
    setAccuracy(metres ?? null);
    setSource(metres === undefined ? "pin" : "gps");
    setGeoError(null);
    setResolving(true);
    setAddressLine("");
    setArea("");
    setCity("");
    setPincode("");
    const geo = await reverseGeocode(coords.lat, coords.lng);
    if (request !== requestId.current) return;
    setAddressLine(geo.addressLine);
    setArea(geo.area);
    setCity(geo.city);
    setPincode(geo.pincode);
    setResolving(false);
  };

  const startGps = () => {
    const request = requestId.current;
    cancelGps.current = locateCustomer(result => {
      if (request !== requestId.current) return;
      setDetecting(false);
      if (typeof result === "string") {
        setAccuracy(null);
        setHasChosenCoords(false);
        setGeoError(result === "denied"
          ? "Location permission denied. Choose a delivery pin on the map."
          : "No fresh reading available. Please choose a delivery pin.");
        return;
      }
      void selectPoint({ lat: result.latitude, lng: result.longitude }, result.accuracy);
    }, coords => {
      if (request !== requestId.current) return;
      setPinCoords({ lat: coords.latitude, lng: coords.longitude });
      setAccuracy(coords.accuracy);
      setHasChosenCoords(true);
    });
  };

  const handleRequestBrowserLocation = () => {
    cancelLookup();
    setGeoError(null);
    setDetecting(true);
    setAccuracy(null);
    setHasChosenCoords(false);
    startGps();
  };

  const requestInitialPosition = useEffectEvent(startGps);
  useEffect(() => {
    if (autoLocate) requestInitialPosition();
    return () => {
      requestId.current++;
      cancelGps.current?.();
    };
  }, [autoLocate]);

  const handleConfirmLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (detecting || resolving || needsPin) return;
    if (!addressLine.trim() && !area.trim()) {
      setGeoError("Please enter your delivery address or select a pin on the map.");
      return;
    }
    setDeliveryLocation({
      addressLine: addressLine.trim() || area.trim(),
      area: area.trim() || addressLine.trim(),
      city: city.trim(),
      pincode: pincode.trim(),
      lat: hasChosenCoords ? pinCoords.lat : null,
      lng: hasChosenCoords ? pinCoords.lng : null,
      source,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full overflow-hidden border border-gray-100 max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-[#FFF0F2]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#D11243] flex items-center justify-center text-white">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-gray-900 text-base">
                Select Delivery Location
              </h3>
              <p className="text-[11px] text-gray-600">
                Check the pin before confirming your delivery address.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-200/50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

          <form onSubmit={handleConfirmLocation} className="p-5 space-y-4 overflow-y-auto">
            {geoError && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{geoError}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleRequestBrowserLocation}
                disabled={detecting}
                className="px-3.5 py-2 rounded-xl bg-[#FFF0F2] hover:bg-[#FFE0E5] text-[#D11243] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{detecting ? "Detecting..." : "Use Current GPS Location"}</span>
              </button>
              <span className="text-[11px] text-gray-400">
                Click or drag pin on map to adjust
              </span>
            </div>

            <p role="status" className="text-xs text-gray-700">
              {detecting ? (accuracy === null ? "Finding your current location…" : "Refining the pin… You can adjust it now.") : resolving ? "Finding the address…" : accuracy != null
                ? `Estimated accuracy ±${Math.ceil(accuracy)} m. ${needsPin ? "Approximate only. Move the pin to your entrance before confirming." : "Check the pin before confirming."}`
                : !hasChosenCoords ? "Map preview only. Tap your delivery point or use GPS." : ""}
            </p>
            {(!detecting || accuracy !== null) && <InteractivePinMap
              key={hasChosenCoords ? "pin" : "overview"}
              overview={!hasChosenCoords}
              lat={pinCoords.lat}
              lng={pinCoords.lng}
              onChange={coords => void selectPoint(coords)}
              heightClass="h-52"
            />}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-bold text-gray-700 mb-1">
                  Street / Area / Landmark
                </label>
                <input
                  type="text"
                  required
                  disabled={detecting || resolving}
                  value={addressLine}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAddressLine(val);
                    setArea(val.split(",")[0]?.trim() || val);
                    setSource("manual");
                  }}
                  placeholder="Enter street, area or building name"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#D11243]"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">City</label>
                <input
                  type="text"
                  disabled={detecting || resolving}
                  value={city}
                  onChange={(e) => { setCity(e.target.value); setSource("manual"); }}
                  placeholder="City"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#D11243]"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Pincode</label>
                <input
                  type="text"
                  maxLength={6}
                  disabled={detecting || resolving}
                  value={pincode}
                  onChange={(e) => { setPincode(e.target.value.replace(/\D/g, "")); setSource("manual"); }}
                  placeholder="6-digit pincode"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#D11243]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={detecting || resolving || needsPin}
              className="disabled:opacity-50 w-full bg-[#D11243] hover:bg-[#B00E37] text-white py-3 rounded-xl font-bold text-xs cursor-pointer"
            >
              {needsPin ? "Adjust the pin to continue" : "Confirm Delivery Location"}
            </button>
          </form>
      </div>
    </div>
  );
}
