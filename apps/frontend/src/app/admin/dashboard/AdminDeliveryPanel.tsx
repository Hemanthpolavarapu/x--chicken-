"use client";

import React, { useCallback, useEffect, useState } from "react";
import type {
  DeliveryPartnerDTO,
  DispatchSettingsDTO,
  IncentiveCampaignDTO,
  PartnerAuditLogDTO,
  PayoutRequestDTO,
  SupportTicketDTO,
  WalletTransactionDTO,
} from "@x-chicken/shared";
import { apiRequest } from "@/lib/apiClient";
import { RefreshCw, MapPin, ShieldAlert, Settings, RotateCcw, Trophy, Hexagon, Layers } from "lucide-react";
import { AdminH3HexMap, type H3MonitoringCell, type HexMapLayer } from "./AdminH3HexMap";

interface H3MonitoringResponse {
  overview: {
    totalOnlinePartners: number;
    availablePartners: number;
    busyPartners: number;
    activeDeliveries: number;
    ordersWaitingForPartner: number;
    ordersAwaitingPickup: number;
    ordersOutForDelivery: number;
    completedDeliveriesToday: number;
    failedDeliveries: number;
    dispatchFailures: number;
  };
  config: {
    dispatchResolution: number;
    analyticsResolution: number;
    activeResolution: number;
    dispatchMetrics: { resolution: number; avgEdgeLengthKm: number; avgAreaKm2: number };
    analyticsMetrics: { resolution: number; avgEdgeLengthKm: number; avgAreaKm2: number };
  };
  cells: H3MonitoringCell[];
  staleGpsAlerts?: Array<{
    partnerId: string;
    name: string;
    phone: string;
    h3CellId: string | null;
    lastLocationAt: string | null;
    staleSeconds: number | null;
  }>;
  dispatchAttempts?: Array<{
    id: string;
    orderNumber: string;
    storeH3CellId: string;
    h3Resolution: number;
    ring: number;
    searchedCellsCount: number;
    eligibleCount: number;
    selectedCount: number;
    status: string;
    createdAt: string;
  }>;
  activeTimelines?: Array<{
    assignmentId: string;
    orderId: string;
    orderNumber: string;
    status: string;
    partnerName: string;
    partnerLastLocationAt: string | null;
    partnerLocation: { lat: number; lng: number } | null;
    storeName: string;
    storeLocation: { lat: number; lng: number } | null;
    customerLocation: { lat: number; lng: number } | null;
    assignedAt: string;
    acceptedAt: string | null;
    arrivedAtStoreAt: string | null;
    pickedUpAt: string | null;
    outForDeliveryAt: string | null;
    arrivedAtCustomerAt: string | null;
  }>;
}

interface AdminDeliveryOverview {
  summary: {
    totalPartners: number;
    onlinePartnersCount: number;
    offlinePartnersCount: number;
    activeDeliveriesCount: number;
    openTicketsCount: number;
  };
  partners: DeliveryPartnerDTO[];
  activeAssignments: Array<{
    id: string;
    orderId: string;
    orderNumber: string;
    partnerId: string;
    status: string;
    estimatedEarnings: number;
    codCollected: boolean;
    assignedAt: string;
  }>;
  attentionOrders: Array<{
    id: string;
    orderNumber: string;
    storeName?: string;
    status: string;
    deliveryDispatchStatus?: string;
    partnerName?: string;
    failedDeliveryReason?: string;
    updatedAt: string;
  }>;
  transactions: WalletTransactionDTO[];
  payouts: PayoutRequestDTO[];
  incentives: IncentiveCampaignDTO[];
  supportTickets: SupportTicketDTO[];
  auditLogs: PartnerAuditLogDTO[];
  dispatchSettings: DispatchSettingsDTO;
}

export function AdminDeliveryPanel() {
  const [data, setData] = useState<AdminDeliveryOverview | null>(null);
  const [h3Data, setH3Data] = useState<H3MonitoringResponse | null>(null);
  const [hexResolution, setHexResolution] = useState<number>(8);
  const [activeLayer, setActiveLayer] = useState<HexMapLayer>("serviceability");
  const [selectedCellId, setSelectedCellId] = useState<string | null>(null);
  const [togglingCell, setTogglingCell] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [configDraft, setConfigDraft] = useState<DispatchSettingsDTO | null>(null);
  const [campaignForm, setCampaignForm] = useState({
    title: "",
    description: "",
    period: "DAILY" as IncentiveCampaignDTO["period"],
    targetDeliveries: "5",
    rewardAmount: "100",
    endAt: "",
  });

  const loadOverview = useCallback(async (resOverride?: number) => {
    setError(null);
    const targetRes = resOverride ?? hexResolution;
    try {
      const [res, h3Res] = await Promise.all([
        apiRequest<AdminDeliveryOverview>("/api/v1/admin/delivery/overview"),
        apiRequest<H3MonitoringResponse>(
          `/api/v1/admin/delivery/h3-monitoring?resolution=${targetRes}`
        ),
      ]);
      setData(res);
      setConfigDraft(res.dispatchSettings);
      setH3Data(h3Res);
      setSelectedCellId((prev) =>
        prev && h3Res.cells.some((c) => c.h3CellId === prev)
          ? prev
          : h3Res.cells[0]?.h3CellId ?? null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load delivery operations.");
    } finally {
      setLoading(false);
    }
  }, [hexResolution]);

  useEffect(() => {
    void loadOverview(hexResolution);
    const timer = setInterval(() => {
      void loadOverview(hexResolution);
    }, 10000);
    return () => clearInterval(timer);
  }, [hexResolution, loadOverview]);

  const handleToggleCellServiceability = async (cell: H3MonitoringCell) => {
    setTogglingCell(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/api/v1/admin/delivery/h3-monitoring", {
        method: "PATCH",
        body: JSON.stringify({
          h3CellId: cell.h3CellId,
          isServiceable: !cell.isServiceable,
        }),
      });
      setNotice(
        `H3 cell ${cell.h3CellId} marked ${!cell.isServiceable ? "Serviceable" : "Disabled"}.`
      );
      await loadOverview(hexResolution);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update H3 cell status.");
    } finally {
      setTogglingCell(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configDraft) return;
    setNotice(null);
    setError(null);
    try {
      await apiRequest("/api/v1/admin/delivery/config", {
        method: "PATCH",
        body: JSON.stringify({
          riderSearchRadiusKm: Number(configDraft.riderSearchRadiusKm),
          offerExpirySec: Number(configDraft.offerExpirySec),
          maxOfferAttempts: Number(configDraft.maxOfferAttempts),
          basePayAmount: Number(configDraft.basePayAmount),
          perKmRate: Number(configDraft.perKmRate),
          baseDistanceKm: Number(configDraft.baseDistanceKm),
          minPayoutAmount: Number(configDraft.minPayoutAmount),
          locationRetentionDays: Number(configDraft.locationRetentionDays),
        }),
      });
      setNotice("Dispatch configuration saved.");
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save dispatch settings.");
    }
  };

  const handleReassignOrder = async (orderId: string) => {
    setNotice(null);
    setError(null);
    try {
      await apiRequest("/api/v1/admin/delivery/reassign", {
        method: "POST",
        body: JSON.stringify({ orderId, reason: "Reassigned from Admin dashboard" }),
      });
      setNotice("Order re-dispatched to available online partners.");
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reassignment failed.");
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      const endIso = campaignForm.endAt
        ? new Date(campaignForm.endAt).toISOString()
        : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      await apiRequest("/api/v1/admin/delivery/incentives", {
        method: "POST",
        body: JSON.stringify({
          title: campaignForm.title,
          description: campaignForm.description,
          period: campaignForm.period,
          targetDeliveries: Number(campaignForm.targetDeliveries),
          rewardAmount: Number(campaignForm.rewardAmount),
          endAt: endIso,
        }),
      });
      setCampaignForm({
        title: "",
        description: "",
        period: "DAILY",
        targetDeliveries: "5",
        rewardAmount: "100",
        endAt: "",
      });
      setNotice("Incentive campaign created.");
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create campaign.");
    }
  };

  const handleUpdateTicket = async (
    ticketId: string,
    status: SupportTicketDTO["status"],
    adminResponse?: string
  ) => {
    setNotice(null);
    try {
      await apiRequest(`/api/v1/admin/delivery/support/${ticketId}`, {
        method: "PATCH",
        body: JSON.stringify({ status, adminResponse }),
      });
      setNotice(`Support ticket marked ${status}.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update ticket.");
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-6 text-xs text-gray-500">
        Loading delivery partner operations...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="font-black text-base text-gray-900">
            Delivery Partner Operations
          </h4>
          <p className="text-xs text-gray-500">
            Online partners, live GPS monitoring, dispatch settings, wallet ledger &amp; support
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
          {notice}
        </div>
      )}

      {h3Data && (
        <div className="space-y-5">
          {/* 1. ADMIN OVERVIEW (10 Real Backend Metrics) */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="bg-white p-3.5 rounded-2xl border border-gray-200">
              <p className="text-gray-500">Total Online Partners</p>
              <p className="text-xl font-black text-gray-900">
                {h3Data.overview.totalOnlinePartners}
              </p>
            </div>
            <div className="bg-emerald-50 p-3.5 rounded-2xl border border-emerald-200">
              <p className="text-emerald-800">Available Partners</p>
              <p className="text-xl font-black text-emerald-900">
                {h3Data.overview.availablePartners}
              </p>
            </div>
            <div className="bg-amber-50 p-3.5 rounded-2xl border border-amber-200">
              <p className="text-amber-800">Busy Partners</p>
              <p className="text-xl font-black text-amber-900">
                {h3Data.overview.busyPartners}
              </p>
            </div>
            <div className="bg-blue-50 p-3.5 rounded-2xl border border-blue-200">
              <p className="text-blue-800">Active Deliveries</p>
              <p className="text-xl font-black text-blue-900">
                {h3Data.overview.activeDeliveries}
              </p>
            </div>
            <div className="bg-rose-50 p-3.5 rounded-2xl border border-rose-200">
              <p className="text-rose-800">Waiting for Partner</p>
              <p className="text-xl font-black text-rose-900">
                {h3Data.overview.ordersWaitingForPartner}
              </p>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-gray-200">
              <p className="text-gray-500">Awaiting Pickup</p>
              <p className="text-xl font-black text-gray-900">
                {h3Data.overview.ordersAwaitingPickup}
              </p>
            </div>
            <div className="bg-indigo-50 p-3.5 rounded-2xl border border-indigo-200">
              <p className="text-indigo-800">Out for Delivery</p>
              <p className="text-xl font-black text-indigo-900">
                {h3Data.overview.ordersOutForDelivery}
              </p>
            </div>
            <div className="bg-emerald-50 p-3.5 rounded-2xl border border-emerald-200">
              <p className="text-emerald-800">Completed Today</p>
              <p className="text-xl font-black text-emerald-900">
                {h3Data.overview.completedDeliveriesToday}
              </p>
            </div>
            <div className="bg-red-50 p-3.5 rounded-2xl border border-red-200">
              <p className="text-red-800">Failed Deliveries</p>
              <p className="text-xl font-black text-red-900">
                {h3Data.overview.failedDeliveries}
              </p>
            </div>
            <div className="bg-red-50 p-3.5 rounded-2xl border border-red-200">
              <p className="text-red-800">Dispatch Failures</p>
              <p className="text-xl font-black text-red-900">
                {h3Data.overview.dispatchFailures}
              </p>
            </div>
          </div>

          {/* 2. H3 HEXAGONAL LIVE MAP + 3. HEXAGON DETAIL PANEL */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h5 className="font-black text-sm text-gray-900 flex items-center gap-1.5">
                    <Hexagon className="w-4 h-4 text-[#D11243]" />
                    H3 Hexagonal Live Monitoring Map
                  </h5>
                  <p className="text-[11px] text-gray-500">
                    Active Resolution: Res {h3Data.config.activeResolution} (
                    {h3Data.config.activeResolution === h3Data.config.dispatchResolution
                      ? `${h3Data.config.dispatchMetrics.avgEdgeLengthKm} km edge • ${h3Data.config.dispatchMetrics.avgAreaKm2} km²`
                      : `${h3Data.config.analyticsMetrics.avgEdgeLengthKm} km edge • ${h3Data.config.analyticsMetrics.avgAreaKm2} km²`}
                    ) • {h3Data.cells.length} active H3 cells
                  </p>
                </div>

                {/* Resolution Switcher (Dispatch Res 8 vs Analytics Res 7) */}
                <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setHexResolution(h3Data.config.dispatchResolution)}
                    className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                      hexResolution === h3Data.config.dispatchResolution
                        ? "bg-white text-gray-900 shadow-xs"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    Dispatch (Res {h3Data.config.dispatchResolution})
                  </button>
                  <button
                    type="button"
                    onClick={() => setHexResolution(h3Data.config.analyticsResolution)}
                    className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                      hexResolution === h3Data.config.analyticsResolution
                        ? "bg-white text-gray-900 shadow-xs"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    Analytics (Res {h3Data.config.analyticsResolution})
                  </button>
                </div>
              </div>

              {/* Map Layer Controls */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-bold text-gray-500 flex items-center gap-1 mr-1">
                  <Layers className="w-3.5 h-3.5" /> Layer:
                </span>
                {(
                  [
                    ["serviceability", "Serviceability"],
                    ["available_riders", "Available Riders"],
                    ["busy_riders", "Busy Riders"],
                    ["pending_orders", "Pending Orders"],
                    ["active_deliveries", "Active Deliveries"],
                  ] as Array<[HexMapLayer, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveLayer(key)}
                    className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer transition-colors ${
                      activeLayer === key
                        ? "bg-[#D11243] text-white border-[#D11243]"
                        : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <AdminH3HexMap
                cells={h3Data.cells}
                activeLayer={activeLayer}
                selectedCellId={selectedCellId}
                onSelectCell={setSelectedCellId}
              />

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-gray-600 pt-1">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-emerald-500/50 border border-slate-700 inline-block" />
                  Serviceable / Low Density
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-amber-400/70 border border-slate-700 inline-block" />
                  Medium Density
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-rose-600/75 border border-slate-700 inline-block" />
                  High Density
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-slate-400/60 border border-dashed border-slate-600 inline-block" />
                  Disabled Cell
                </span>
              </div>
            </div>

            {/* 3. HEXAGON DETAIL PANEL */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 space-y-4">
              <h5 className="font-black text-sm text-gray-900">Hexagon Detail Panel</h5>
              {(() => {
                const selectedCell =
                  h3Data.cells.find((c) => c.h3CellId === selectedCellId) ||
                  h3Data.cells[0] ||
                  null;
                if (!selectedCell) {
                  return (
                    <p className="text-xs text-gray-400">
                      No active H3 hexagonal cells found yet. Cells appear automatically when stores, partners, or orders report coordinates.
                    </p>
                  );
                }
                return (
                  <div className="space-y-4 text-xs">
                    <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-gray-500">H3 Cell ID</span>
                        <span className="font-mono font-bold text-gray-900">
                          {selectedCell.h3CellId}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-gray-500">H3 Resolution</span>
                        <span className="font-bold text-gray-900">
                          Resolution {selectedCell.resolution}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-gray-500">Analytics Parent (Res 7)</span>
                        <span className="font-mono text-[11px] text-gray-700">
                          {selectedCell.analyticsParentCellId}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-gray-500">Serviceability Status</span>
                        <span
                          className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                            selectedCell.isServiceable
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {selectedCell.isServiceable ? "SERVICEABLE" : "DISABLED"}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={togglingCell}
                      onClick={() => void handleToggleCellServiceability(selectedCell)}
                      className={`w-full py-2 rounded-xl font-bold text-xs cursor-pointer transition-colors ${
                        selectedCell.isServiceable
                          ? "bg-slate-100 hover:bg-slate-200 text-slate-800"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white"
                      }`}
                    >
                      {togglingCell
                        ? "Updating..."
                        : selectedCell.isServiceable
                        ? "Disable H3 Cell"
                        : "Enable H3 Cell"}
                    </button>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="p-2.5 rounded-xl border border-gray-200">
                        <p className="text-[11px] text-gray-500">Online Partners</p>
                        <p className="text-base font-black text-gray-900">
                          {selectedCell.onlinePartnerCount}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50">
                        <p className="text-[11px] text-emerald-800">Available Partners</p>
                        <p className="text-base font-black text-emerald-900">
                          {selectedCell.availablePartnerCount}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl border border-amber-200 bg-amber-50">
                        <p className="text-[11px] text-amber-800">Busy Partners</p>
                        <p className="text-base font-black text-amber-900">
                          {selectedCell.busyPartnerCount}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl border border-blue-200 bg-blue-50">
                        <p className="text-[11px] text-blue-800">Active Orders</p>
                        <p className="text-base font-black text-blue-900">
                          {selectedCell.activeOrderCount}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-bold text-gray-700">
                        Orders in Cell ({selectedCell.orders.length})
                      </p>
                      {selectedCell.orders.length === 0 ? (
                        <p className="text-[11px] text-gray-400">No active/pending orders in this cell.</p>
                      ) : (
                        <div className="space-y-1 max-h-28 overflow-y-auto">
                          {selectedCell.orders.map((o) => (
                            <div
                              key={o.id}
                              className="p-2 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="font-bold text-gray-900">{o.orderNumber}</span>
                              <span className="text-gray-600">{o.status}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-bold text-gray-700">
                        Partners in Cell ({selectedCell.partners.length})
                      </p>
                      {selectedCell.partners.length === 0 ? (
                        <p className="text-[11px] text-gray-400">No delivery partners in this cell.</p>
                      ) : (
                        <div className="space-y-1 max-h-28 overflow-y-auto">
                          {selectedCell.partners.map((p) => (
                            <div
                              key={p.id}
                              className="p-2 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="font-bold text-gray-900">{p.name}</span>
                              <span
                                className={`font-semibold ${
                                  !p.isOnline
                                    ? "text-gray-400"
                                    : p.isBusy
                                    ? "text-amber-700"
                                    : "text-emerald-700"
                                }`}
                              >
                                {!p.isOnline ? "Offline" : p.isBusy ? "Busy" : "Available"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Stale GPS Alerts, Active Timelines & H3 Dispatch Attempts */}
          {(h3Data.staleGpsAlerts?.length ?? 0) > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2 text-xs">
              <h5 className="font-black text-amber-900">
                Stale GPS Alerts ({h3Data.staleGpsAlerts!.length} online rider(s) &gt; 60s without GPS update)
              </h5>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {h3Data.staleGpsAlerts!.map((alert) => (
                  <div
                    key={alert.partnerId}
                    className="p-2.5 rounded-xl bg-white border border-amber-200 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold text-gray-900">
                        {alert.name} ({alert.phone})
                      </p>
                      <p className="text-[11px] text-gray-500">
                        H3: {alert.h3CellId || "Unindexed"} • Last GPS:{" "}
                        {alert.lastLocationAt
                          ? new Date(alert.lastLocationAt).toLocaleString()
                          : "Never"}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-bold text-[10px]">
                      {alert.staleSeconds != null ? `${alert.staleSeconds}s stale` : "No GPS"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 space-y-3">
              <h5 className="font-black text-sm text-gray-900">
                Active Delivery Timelines &amp; Locations ({h3Data.activeTimelines?.length ?? 0})
              </h5>
              {!h3Data.activeTimelines || h3Data.activeTimelines.length === 0 ? (
                <p className="text-xs text-gray-400">No active delivery timelines.</p>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto text-xs">
                  {h3Data.activeTimelines.map((tl) => (
                    <div
                      key={tl.assignmentId}
                      className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-gray-900">
                          {tl.orderNumber} • {tl.partnerName}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-bold text-[10px]">
                          {tl.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-600">
                        Store: {tl.storeName}
                        {tl.storeLocation
                          ? ` (${tl.storeLocation.lat.toFixed(4)}, ${tl.storeLocation.lng.toFixed(4)})`
                          : ""}
                        {tl.customerLocation
                          ? ` → Customer (${tl.customerLocation.lat.toFixed(4)}, ${tl.customerLocation.lng.toFixed(4)})`
                          : ""}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        Rider GPS:{" "}
                        {tl.partnerLocation
                          ? `${tl.partnerLocation.lat.toFixed(4)}, ${tl.partnerLocation.lng.toFixed(4)}`
                          : "—"}{" "}
                        • Updated:{" "}
                        {tl.partnerLastLocationAt
                          ? new Date(tl.partnerLastLocationAt).toLocaleTimeString()
                          : "—"}
                      </p>
                      <div className="flex flex-wrap gap-2 text-[10px] text-gray-500 pt-0.5">
                        <span>Assigned: {new Date(tl.assignedAt).toLocaleTimeString()}</span>
                        {tl.pickedUpAt && (
                          <span>• Picked Up: {new Date(tl.pickedUpAt).toLocaleTimeString()}</span>
                        )}
                        {tl.outForDeliveryAt && (
                          <span>
                            • Out: {new Date(tl.outForDeliveryAt).toLocaleTimeString()}
                          </span>
                        )}
                        {tl.arrivedAtCustomerAt && (
                          <span>
                            • Arrived: {new Date(tl.arrivedAtCustomerAt).toLocaleTimeString()}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 space-y-3">
              <h5 className="font-black text-sm text-gray-900">
                Recent H3 Dispatch Attempts ({h3Data.dispatchAttempts?.length ?? 0})
              </h5>
              {!h3Data.dispatchAttempts || h3Data.dispatchAttempts.length === 0 ? (
                <p className="text-xs text-gray-400">No H3 dispatch attempts logged yet.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                  {h3Data.dispatchAttempts.map((att) => (
                    <div
                      key={att.id}
                      className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-bold text-gray-900">
                          {att.orderNumber} • Ring {att.ring} (Res {att.h3Resolution})
                        </p>
                        <p className="text-[11px] text-gray-500">
                          Cell: <span className="font-mono">{att.storeH3CellId}</span> • Searched{" "}
                          {att.searchedCellsCount} cells • Eligible {att.eligibleCount} • Offered{" "}
                          {att.selectedCount}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                          att.status === "OFFERED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {att.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {data && (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="bg-white p-4 rounded-2xl border border-gray-200">
              <p className="text-gray-500">Total Partners</p>
              <p className="text-xl font-black">{data.summary.totalPartners}</p>
            </div>
            <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-200">
              <p className="text-emerald-800">Online Partners</p>
              <p className="text-xl font-black text-emerald-900">
                {data.summary.onlinePartnersCount}
              </p>
            </div>
            <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200">
              <p className="text-gray-600">Offline Partners</p>
              <p className="text-xl font-black">{data.summary.offlinePartnersCount}</p>
            </div>
            <div className="bg-blue-50 p-4 rounded-2xl border border-blue-200">
              <p className="text-blue-800">Active Deliveries</p>
              <p className="text-xl font-black text-blue-900">
                {data.summary.activeDeliveriesCount}
              </p>
            </div>
            <div className="bg-red-50 p-4 rounded-2xl border border-red-200">
              <p className="text-red-800">Open / SOS Tickets</p>
              <p className="text-xl font-black text-[#D11243]">
                {data.summary.openTicketsCount}
              </p>
            </div>
          </div>

          {/* Partners Online/Offline & Live Locations */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3 text-xs">
            <h5 className="font-black text-sm text-gray-900 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#D11243]" />
              <span>Delivery Partners ({data.partners.length})</span>
            </h5>
            {data.partners.length === 0 ? (
              <p className="text-gray-400 py-4">No delivery partners recorded.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {data.partners.map((p) => (
                  <div
                    key={p.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-gray-900">{p.fullName}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            p.isOnline
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {p.isOnline ? "ONLINE" : "OFFLINE"}
                        </span>
                      </div>
                      <p className="text-gray-500">
                        {p.phone} • {p.totalDeliveries} deliveries • Rating{" "}
                        {p.ratingCount > 0 ? p.ratingAverage.toFixed(1) : "—"}
                      </p>
                    </div>
                    <div className="text-gray-500 text-right">
                      {p.lastLocation ? (
                        <span>
                          GPS: {p.lastLocation.lat.toFixed(4)}, {p.lastLocation.lng.toFixed(4)}
                        </span>
                      ) : (
                        <span>No live GPS</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Orders Requiring Attention / Reassignment */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3 text-xs">
            <h5 className="font-black text-sm text-gray-900 flex items-center gap-1.5">
              <RotateCcw className="w-4 h-4 text-blue-700" />
              <span>Ready / Failed / Return Orders ({data.attentionOrders.length})</span>
            </h5>
            {data.attentionOrders.length === 0 ? (
              <p className="text-gray-400">No orders currently awaiting rider reassignment.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {data.attentionOrders.map((ord) => (
                  <div key={ord.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-bold text-gray-900">{ord.orderNumber}</span>{" "}
                      <span className="text-gray-500">({ord.status})</span>
                      {ord.failedDeliveryReason && (
                        <p className="text-red-600">{ord.failedDeliveryReason}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleReassignOrder(ord.id)}
                      className="px-3 py-1.5 rounded-xl bg-blue-900 text-white font-bold cursor-pointer"
                    >
                      Reassign / Dispatch
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Dispatch Configuration */}
          {configDraft && (
            <form
              onSubmit={handleSaveConfig}
              className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3 text-xs"
            >
              <h5 className="font-black text-sm text-gray-900 flex items-center gap-1.5">
                <Settings className="w-4 h-4 text-gray-700" />
                <span>Dispatch &amp; Rate Configuration</span>
              </h5>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-gray-600 font-semibold block">Radius (km)</span>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={configDraft.riderSearchRadiusKm}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        riderSearchRadiusKm: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-gray-600 font-semibold block">Offer Expiry (sec)</span>
                  <input
                    type="number"
                    min={15}
                    max={180}
                    value={configDraft.offerExpirySec}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        offerExpirySec: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-gray-600 font-semibold block">Base Pay (₹)</span>
                  <input
                    type="number"
                    min={10}
                    value={configDraft.basePayAmount}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        basePayAmount: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-gray-600 font-semibold block">Per Extra km (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={configDraft.perKmRate}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        perKmRate: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-gray-900 text-white font-bold cursor-pointer"
              >
                Save Dispatch Config
              </button>
            </form>
          )}

          {/* Incentives Manager */}
          <form
            onSubmit={handleCreateCampaign}
            className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3 text-xs"
          >
            <h5 className="font-black text-sm text-gray-900 flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-600" />
              <span>Incentive Campaigns ({data.incentives.length})</span>
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                required
                value={campaignForm.title}
                onChange={(e) => setCampaignForm({ ...campaignForm, title: e.target.value })}
                placeholder="Campaign Title"
                className="px-3 py-2 rounded-xl border border-gray-200"
              />
              <input
                required
                value={campaignForm.description}
                onChange={(e) =>
                  setCampaignForm({ ...campaignForm, description: e.target.value })
                }
                placeholder="Rules / Description"
                className="px-3 py-2 rounded-xl border border-gray-200"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={campaignForm.targetDeliveries}
                  onChange={(e) =>
                    setCampaignForm({ ...campaignForm, targetDeliveries: e.target.value })
                  }
                  placeholder="Orders"
                  className="w-20 px-2 py-2 rounded-xl border border-gray-200"
                />
                <input
                  type="number"
                  min={1}
                  value={campaignForm.rewardAmount}
                  onChange={(e) =>
                    setCampaignForm({ ...campaignForm, rewardAmount: e.target.value })
                  }
                  placeholder="₹"
                  className="w-20 px-2 py-2 rounded-xl border border-gray-200"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          </form>

          {/* Support & SOS Tickets */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3 text-xs">
            <h5 className="font-black text-sm text-gray-900 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-[#D11243]" />
              <span>Support &amp; SOS Tickets ({data.supportTickets.length})</span>
            </h5>
            {data.supportTickets.length === 0 ? (
              <p className="text-gray-400">No support tickets logged.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {data.supportTickets.map((t) => (
                  <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-bold text-gray-900">{t.subject}</span>{" "}
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-50 text-[#D11243]">
                        {t.priority} • {t.status}
                      </span>
                      <p className="text-gray-500 mt-0.5">{t.description}</p>
                    </div>
                    {t.status !== "RESOLVED" && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateTicket(
                            t.id,
                            "RESOLVED",
                            "Resolved by X-Chicken Operations."
                          )
                        }
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer shrink-0"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
