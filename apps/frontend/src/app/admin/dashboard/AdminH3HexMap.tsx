"use client";

import React, { useEffect, useRef } from "react";
import type LType from "leaflet";

export type HexMapLayer =
  | "serviceability"
  | "available_riders"
  | "busy_riders"
  | "pending_orders"
  | "active_deliveries";

export interface H3MonitoringCell {
  h3CellId: string;
  resolution: number;
  analyticsParentCellId: string;
  areaLabel?: string;
  isServiceable: boolean;
  onlinePartnerCount: number;
  availablePartnerCount: number;
  busyPartnerCount: number;
  pendingOrderCount: number;
  activeOrderCount: number;
  storeCount: number;
  center: { lat: number; lng: number };
  boundary: Array<[number, number]>;
  partners: Array<{
    id: string;
    name: string;
    phone: string;
    isOnline: boolean;
    activeDeliveryCount: number;
    maxConcurrentDeliveries: number;
    isBusy: boolean;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    deliveryDispatchStatus?: string;
    storeName?: string;
    totalAmount: number;
  }>;
}

interface AdminH3HexMapProps {
  cells: H3MonitoringCell[];
  activeLayer: HexMapLayer;
  selectedCellId: string | null;
  onSelectCell: (cellId: string) => void;
}

function getPolygonStyle(
  cell: H3MonitoringCell,
  layer: HexMapLayer,
  isSelected: boolean
): LType.PathOptions {
  if (!cell.isServiceable) {
    return {
      color: isSelected ? "#111827" : "#64748b",
      weight: isSelected ? 3 : 1.5,
      dashArray: "5 4",
      fillColor: "#94a3b8",
      fillOpacity: isSelected ? 0.55 : 0.4,
    };
  }

  let fillColor = "#10b981";
  let fillOpacity = 0.25;

  if (layer === "serviceability") {
    fillColor = "#10b981";
    fillOpacity = cell.onlinePartnerCount > 0 || cell.activeOrderCount > 0 ? 0.4 : 0.22;
  } else if (layer === "available_riders") {
    const n = cell.availablePartnerCount;
    fillColor = n === 0 ? "#cbd5e1" : n === 1 ? "#6ee7b7" : n <= 3 ? "#10b981" : "#047857";
    fillOpacity = n === 0 ? 0.2 : 0.52;
  } else if (layer === "busy_riders") {
    const n = cell.busyPartnerCount;
    fillColor = n === 0 ? "#cbd5e1" : n === 1 ? "#fcd34d" : n <= 3 ? "#f97316" : "#c2410c";
    fillOpacity = n === 0 ? 0.2 : 0.52;
  } else if (layer === "pending_orders") {
    const n = cell.pendingOrderCount;
    fillColor = n === 0 ? "#cbd5e1" : n === 1 ? "#fda4af" : n <= 3 ? "#e11d48" : "#881337";
    fillOpacity = n === 0 ? 0.2 : 0.55;
  } else if (layer === "active_deliveries") {
    const n = cell.activeOrderCount;
    fillColor = n === 0 ? "#cbd5e1" : n === 1 ? "#93c5fd" : n <= 3 ? "#2563eb" : "#1e3a8a";
    fillOpacity = n === 0 ? 0.2 : 0.52;
  }

  return {
    color: isSelected ? "#111827" : "#0f172a",
    weight: isSelected ? 3 : 1.25,
    fillColor,
    fillOpacity: isSelected ? Math.min(0.75, fillOpacity + 0.2) : fillOpacity,
  };
}

export function AdminH3HexMap({
  cells,
  activeLayer,
  selectedCellId,
  onSelectCell,
}: AdminH3HexMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const layerGroupRef = useRef<LType.LayerGroup | null>(null);
  const hasFittedBoundsRef = useRef(false);
  const onSelectRef = useRef(onSelectCell);
  onSelectRef.current = onSelectCell;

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

      const defaultCenter: [number, number] =
        cells.length > 0 ? [cells[0].center.lat, cells[0].center.lng] : [17.4435, 78.3772];

      const mapInstance = L.map(containerRef.current, {
        center: defaultCenter,
        zoom: 13,
        zoomControl: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(mapInstance);

      const group = L.layerGroup().addTo(mapInstance);
      mapRef.current = mapInstance;
      layerGroupRef.current = group;
    }

    initMap();

    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
        hasFittedBoundsRef.current = false;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function drawHexagons() {
      const map = mapRef.current;
      const group = layerGroupRef.current;
      if (!map || !group) return;
      const L = (await import("leaflet")).default;
      if (!active) return;

      group.clearLayers();
      const allPoints: LType.LatLngTuple[] = [];

      for (const cell of cells) {
        if (!cell.boundary || cell.boundary.length < 3) continue;
        const isSelected = cell.h3CellId === selectedCellId;
        const polygon = L.polygon(cell.boundary, getPolygonStyle(cell, activeLayer, isSelected));

        polygon.bindTooltip(
          `<div style="font-size:11px;line-height:1.4">
            <strong>${cell.h3CellId}</strong> (Res ${cell.resolution})<br/>
            Status: ${cell.isServiceable ? "Serviceable" : "Disabled"}<br/>
            Available Riders: ${cell.availablePartnerCount} • Busy: ${cell.busyPartnerCount}<br/>
            Pending Orders: ${cell.pendingOrderCount} • Active: ${cell.activeOrderCount}
          </div>`,
          { sticky: true }
        );

        polygon.on("click", () => {
          onSelectRef.current(cell.h3CellId);
        });

        polygon.addTo(group);
        for (const pt of cell.boundary) {
          allPoints.push(pt);
        }
      }

      if (!hasFittedBoundsRef.current && allPoints.length > 0) {
        map.fitBounds(L.latLngBounds(allPoints), { padding: [24, 24], maxZoom: 14 });
        hasFittedBoundsRef.current = true;
      }
    }

    drawHexagons();

    return () => {
      active = false;
    };
  }, [cells, activeLayer, selectedCellId]);

  return (
    <div
      ref={containerRef}
      className="w-full h-[430px] rounded-xl overflow-hidden border border-gray-200 bg-gray-100 z-0"
    />
  );
}
