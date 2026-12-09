"use client";

import React, { useEffect, useRef } from "react";
import type LType from "leaflet";
import { cellToBoundary, isValidCell } from "h3-js";

interface PartnerLiveMapProps {
  partnerCoords: { lat: number; lng: number; accuracyMeters?: number } | null;
  pickupCoords?: { lat: number; lng: number; label: string } | null;
  dropCoords?: { lat: number; lng: number; label: string } | null;
  h3CellId?: string;
  routePolyline?: Array<[number, number]>;
  heightClass?: string;
}

export function PartnerLiveMap({
  partnerCoords,
  pickupCoords,
  dropCoords,
  h3CellId,
  routePolyline,
  heightClass = "h-48",
}: PartnerLiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const layerGroupRef = useRef<LType.LayerGroup | null>(null);

  const centerLat = partnerCoords?.lat ?? pickupCoords?.lat ?? 17.4435;
  const centerLng = partnerCoords?.lng ?? pickupCoords?.lng ?? 78.3772;

  useEffect(() => {
    let active = true;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      if (!active || !containerRef.current) return;

      if (!document.getElementById("leaflet-css")) {
        const link = document.createElement("link");
        link.id = "leaflet-css";
        link.rel = "stylesheet";
        link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
        document.head.appendChild(link);
      }

      const map = L.map(containerRef.current, {
        center: [centerLat, centerLng],
        zoom: 15,
        zoomControl: true,
        attributionControl: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
      }).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;
    }

    void initMap();

    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
    // Initialize map once; marker & H3 layers update in separate effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;

    async function updateLayers() {
      if (!mapRef.current || !layerGroupRef.current) return;
      const L = (await import("leaflet")).default;
      if (!active || !mapRef.current || !layerGroupRef.current) return;

      const group = layerGroupRef.current;
      group.clearLayers();
      const boundsPoints: Array<[number, number]> = [];

      // Render active H3 hexagonal boundary (never circular delivery zones)
      if (h3CellId && isValidCell(h3CellId)) {
        const hexBoundary = cellToBoundary(h3CellId).map(
          ([lat, lng]) => [lat, lng] as [number, number]
        );
        L.polygon(hexBoundary, {
          color: "#1D4ED8",
          weight: 2,
          fillColor: "#3B82F6",
          fillOpacity: 0.12,
        })
          .bindPopup(`H3 Zone: ${h3CellId}`)
          .addTo(group);
      }

      if (partnerCoords) {
        const riderIcon = L.divIcon({
          className: "xc-rider-pin",
          html: `<div style="width:18px;height:18px;border-radius:9999px;background:#059669;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.4);"></div>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        });
        L.marker([partnerCoords.lat, partnerCoords.lng], { icon: riderIcon })
          .bindPopup(
            h3CellId ? `Your Live GPS • H3 ${h3CellId}` : "Your Live GPS Location"
          )
          .addTo(group);
        boundsPoints.push([partnerCoords.lat, partnerCoords.lng]);
      }

      if (pickupCoords && pickupCoords.lat !== 0 && pickupCoords.lng !== 0) {
        const storeIcon = L.divIcon({
          className: "xc-store-pin",
          html: `<div style="width:20px;height:20px;border-radius:6px;background:#D11243;border:2px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>`,
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        });
        L.marker([pickupCoords.lat, pickupCoords.lng], { icon: storeIcon })
          .bindPopup(pickupCoords.label)
          .addTo(group);
        boundsPoints.push([pickupCoords.lat, pickupCoords.lng]);
      }

      if (dropCoords && dropCoords.lat !== 0 && dropCoords.lng !== 0) {
        const dropIcon = L.divIcon({
          className: "xc-drop-pin",
          html: `<div style="width:20px;height:20px;border-radius:9999px;background:#1D4ED8;border:2px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>`,
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        });
        L.marker([dropCoords.lat, dropCoords.lng], { icon: dropIcon })
          .bindPopup(dropCoords.label)
          .addTo(group);
        boundsPoints.push([dropCoords.lat, dropCoords.lng]);
      }

      if (routePolyline && routePolyline.length >= 2) {
        L.polyline(routePolyline, {
          color: "#D11243",
          weight: 4,
          opacity: 0.9,
        }).addTo(group);
        for (const pt of routePolyline) {
          boundsPoints.push(pt);
        }
      } else if (boundsPoints.length >= 2) {
        L.polyline(boundsPoints, {
          color: "#D11243",
          weight: 3,
          dashArray: "6 6",
        }).addTo(group);
      }

      if (boundsPoints.length >= 2) {
        mapRef.current.fitBounds(boundsPoints, { padding: [26, 26], maxZoom: 16 });
      } else if (boundsPoints.length === 1) {
        mapRef.current.setView(boundsPoints[0], 15, { animate: true });
      }
    }

    void updateLayers();

    return () => {
      active = false;
    };
  }, [partnerCoords, pickupCoords, dropCoords, h3CellId, routePolyline]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-gray-200 bg-gray-100 z-0`}
    />
  );
}
