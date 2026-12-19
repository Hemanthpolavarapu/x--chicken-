"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { loginSchema } from "@x-chicken/shared";
import type {
  DeliveryAssignmentDTO,
  DeliveryPartnerDTO,
  PartnerDashboardDTO,
} from "@x-chicken/shared";
import { apiRequest, ApiClientError, getApiBaseUrl } from "@/lib/apiClient";
import { DeliveryHeader } from "./components/DeliveryHeader";
import { EarningsCollapsible } from "./components/EarningsCollapsible";
import { PartnerGreeting } from "./components/PartnerGreeting";
import { BottomNav } from "./components/BottomNav";
import { SideMenuDrawer } from "./components/SideMenuDrawer";
import { usePartnerGpsTracker } from "./hooks/usePartnerGpsTracker";
import { AlertCircle, Lock, LogIn, Mail, RefreshCw, Smartphone, Monitor, WifiOff } from "lucide-react";

const EarningsView = dynamic(
  () => import("./components/EarningsView").then((m) => m.EarningsView),
  { ssr: false }
);
const IncentivesView = dynamic(
  () => import("./components/IncentivesView").then((m) => m.IncentivesView),
  { ssr: false }
);
const OrdersView = dynamic(
  () => import("./components/OrdersView").then((m) => m.OrdersView),
  { ssr: false }
);
const RateCardModal = dynamic(
  () => import("./components/RateCardModal").then((m) => m.RateCardModal),
  { ssr: false }
);
const NotificationsModal = dynamic(
  () => import("./components/NotificationsModal").then((m) => m.NotificationsModal),
  { ssr: false }
);
const HelpModal = dynamic(
  () => import("./components/HelpModal").then((m) => m.HelpModal),
  { ssr: false }
);
const ProfileModal = dynamic(
  () => import("./components/ProfileModal").then((m) => m.ProfileModal),
  { ssr: false }
);
const IncomingOfferModal = dynamic(
  () => import("./components/IncomingOfferModal").then((m) => m.IncomingOfferModal),
  { ssr: false }
);
const TransferModal = dynamic(
  () => import("./components/TransferModal").then((m) => m.TransferModal),
  { ssr: false }
);

export default function DeliveryPartnerApp() {
  const [currentView, setCurrentView] = useState<"home" | "orders" | "earnings" | "incentives">(
    "home"
  );
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isRateCardOpen, setIsRateCardOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [sosOrderId, setSosOrderId] = useState<string | undefined>(undefined);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [isDesktopFrameMode, setIsDesktopFrameMode] = useState(true);

  const [dashboard, setDashboard] = useState<PartnerDashboardDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<{ status: number; message: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isTogglingDuty, setIsTogglingDuty] = useState(false);
  const [submittingOfferId, setSubmittingOfferId] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const loadDashboard = useCallback(async () => {
    setActionError(null);
    try {
      const data = await apiRequest<PartnerDashboardDTO>("/api/v1/delivery/partner/dashboard");
      setDashboard(data);
      setAuthError(null);
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403 || err.status === 404)) {
        setAuthError({ status: err.status, message: err.message });
      } else {
        setActionError(
          err instanceof Error
            ? err.message
            : "Unable to load partner dashboard. Check your connection."
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<PartnerDashboardDTO>("/api/v1/delivery/partner/dashboard")
      .then((data) => {
        if (!active) return;
        setDashboard(data);
        setAuthError(null);
        setActionError(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403 || err.status === 404)) {
          setAuthError({ status: err.status, message: err.message });
        } else {
          setActionError(
            err instanceof Error
              ? err.message
              : "Unable to load partner dashboard. Check your connection."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const syncNetwork = () => setIsOffline(!navigator.onLine);
    window.addEventListener("online", syncNetwork);
    window.addEventListener("offline", syncNetwork);
    return () => {
      window.removeEventListener("online", syncNetwork);
      window.removeEventListener("offline", syncNetwork);
    };
  }, []);

  const isPartnerAuthenticated = Boolean(dashboard && !authError);

  // Real-time SSE notification & incoming offer stream with automatic reconnect
  useEffect(() => {
    if (!isPartnerAuthenticated) return;
    let closed = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connect = () => {
      if (closed) return;
      es = new EventSource(`${getApiBaseUrl()}/api/v1/delivery/partner/notifications/stream`, {
        withCredentials: true,
      });

      es.addEventListener("connected", () => {
        attempt = 0;
      });

      es.addEventListener("notification", (event) => {
        try {
          const parsed = JSON.parse((event as MessageEvent).data) as {
            type?: string;
            title?: string;
            message?: string;
          };
          if (
            parsed.type === "NEW_DELIVERY_OFFER" &&
            typeof Notification !== "undefined" &&
            Notification.permission === "granted" &&
            document.hidden
          ) {
            new Notification(parsed.title || "New X-Chicken Delivery Offer", {
              body: parsed.message || "Open app to accept before timer expires.",
            });
          }
        } catch {
          // ignore parse error
        }
        void loadDashboard();
      });

      es.onerror = () => {
        es?.close();
        if (closed) return;
        const delayMs = Math.min(30_000, 2000 * Math.pow(2, attempt));
        attempt += 1;
        reconnectTimer = setTimeout(connect, delayMs);
      };
    };

    connect();
    const fallbackPollTimer = setInterval(() => {
      void loadDashboard();
    }, 12_000);

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(fallbackPollTimer);
      es?.close();
    };
  }, [isPartnerAuthenticated, loadDashboard]);

  const handleAcceptOffer = useCallback(
    async (offerId: string) => {
      if (submittingOfferId) return;
      setActionError(null);
      setSubmittingOfferId(offerId);
      try {
        const res = await apiRequest<{ assignment: DeliveryAssignmentDTO }>(
          `/api/v1/delivery/partner/offers/${offerId}/accept`,
          { method: "POST" }
        );
        setDashboard((prev) =>
          prev
            ? {
                ...prev,
                pendingOffers: prev.pendingOffers.filter((o) => o.id !== offerId),
                activeAssignment: res.assignment,
              }
            : prev
        );
        setCurrentView("orders");
      } catch (err) {
        setActionError(err instanceof Error ? err.message : "Could not accept offer.");
        void loadDashboard();
      } finally {
        setSubmittingOfferId(null);
      }
    },
    [loadDashboard, submittingOfferId]
  );

  const handleRejectOffer = useCallback(
    async (offerId: string, reason?: string) => {
      if (submittingOfferId) return;
      setActionError(null);
      setSubmittingOfferId(offerId);
      try {
        await apiRequest(`/api/v1/delivery/partner/offers/${offerId}/reject`, {
          method: "POST",
          body: JSON.stringify({ reason: reason || "Declined by partner" }),
        });
        setDashboard((prev) =>
          prev
            ? {
                ...prev,
                pendingOffers: prev.pendingOffers.filter((o) => o.id !== offerId),
              }
            : prev
        );
      } catch (err) {
        setActionError(err instanceof Error ? err.message : "Could not decline offer.");
        void loadDashboard();
      } finally {
        setSubmittingOfferId(null);
      }
    },
    [loadDashboard, submittingOfferId]
  );

  const trackingEnabled = Boolean(
    dashboard && (dashboard.partner.isOnline || dashboard.activeAssignment)
  );

  const gps = usePartnerGpsTracker({
    enabled: trackingEnabled,
    hasActiveDelivery: Boolean(dashboard?.activeAssignment),
    activeOrderId: dashboard?.activeAssignment?.orderId,
    initialLocation: dashboard?.partner.lastLocation,
    initialH3CellId: dashboard?.partner.h3CellId,
    initialH3Resolution: dashboard?.partner.h3Resolution,
  });

  const handleToggleDuty = useCallback(async () => {
    if (!dashboard || isTogglingDuty) return;
    setActionError(null);
    setIsTogglingDuty(true);

    const nextOnline = !dashboard.partner.isOnline;
    try {
      let coordinates: { lat: number; lng: number } | undefined;
      let accuracyMeters: number | undefined;

      if (nextOnline) {
        if (
          typeof Notification !== "undefined" &&
          Notification.permission === "default"
        ) {
          void Notification.requestPermission().catch(() => {});
        }
        const fix = await gps.requestSingleFix();
        if (fix) {
          coordinates = { lat: fix.lat, lng: fix.lng };
          accuracyMeters = fix.accuracyMeters;
        }
      }

      const res = await apiRequest<{
        partner: DeliveryPartnerDTO;
        isOnline: boolean;
        onlineDurationMinutesToday: number;
      }>("/api/v1/delivery/partner/availability", {
        method: "PATCH",
        body: JSON.stringify({
          isOnline: nextOnline,
          ...(coordinates ? { coordinates, accuracyMeters } : {}),
        }),
      });

      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              partner: res.partner,
              onlineDurationMinutesToday: res.onlineDurationMinutesToday,
            }
          : prev
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update duty availability."
      );
    } finally {
      setIsTogglingDuty(false);
    }
  }, [dashboard, gps, isTogglingDuty]);

  return (
    <div className="min-h-screen bg-[#E5E7EB] flex flex-col items-center justify-start md:py-6 font-sans antialiased text-[#1C1E21] selection:bg-[#D11243] selection:text-white">
      <div className="hidden md:flex items-center justify-between w-full max-w-md mb-2 px-2 text-xs text-gray-600">
        <span className="font-bold flex items-center gap-1.5 text-gray-800">
          <span className="w-2.5 h-2.5 rounded-full bg-[#D11243]" />
          X-Chicken Delivery Partner
        </span>
        <button
          type="button"
          onClick={() => setIsDesktopFrameMode((v) => !v)}
          className="flex items-center gap-1 bg-white hover:bg-gray-100 px-2.5 py-1 rounded-md border border-gray-300 shadow-2xs font-medium cursor-pointer"
        >
          {isDesktopFrameMode ? (
            <>
              <Monitor className="w-3.5 h-3.5" />
              <span>Full Screen</span>
            </>
          ) : (
            <>
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile Frame</span>
            </>
          )}
        </button>
      </div>

      <div
        className={`w-full bg-[#F8F9FB] transition-all duration-200 relative ${
          isDesktopFrameMode
            ? "max-w-[420px] md:min-h-[860px] md:rounded-[40px] md:shadow-2xl md:border-[8px] md:border-[#1E293B] overflow-hidden"
            : "max-w-xl min-h-screen shadow-lg"
        }`}
      >
        {loading ? (
          <div className="p-4 space-y-4 animate-pulse">
            <div className="h-14 bg-white rounded-2xl border border-gray-100" />
            <div className="h-28 bg-blue-50 rounded-2xl" />
            <div className="h-32 bg-white rounded-2xl border border-gray-100" />
            <div className="h-44 bg-white rounded-2xl border border-gray-100" />
          </div>
        ) : authError ? (
          <div className="min-h-[70vh] flex items-center justify-center p-6">
            <div className="w-full max-w-sm bg-white rounded-3xl border border-gray-200 p-6 space-y-4 shadow-xs">
              <div className="w-14 h-14 rounded-2xl bg-red-50 text-[#D11243] flex items-center justify-center mx-auto">
                <Lock className="w-7 h-7" />
              </div>
              <div className="text-center space-y-1">
                <h1 className="text-lg font-extrabold text-gray-900">
                  {authError.status === 401 ||
                  (authError.status === 403 &&
                    authError.message === "Insufficient permissions")
                    ? "Delivery Partner Sign In"
                    : "Partner Access Unavailable"}
                </h1>
                <p className="text-xs text-gray-500 leading-relaxed">
                  {authError.status === 403 &&
                  authError.message === "Insufficient permissions"
                    ? "Sign in with your delivery partner account to continue."
                    : authError.message}
                </p>
              </div>

              {(authError.status === 401 ||
                (authError.status === 403 &&
                  authError.message === "Insufficient permissions")) && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setLoginError(null);
                    const parsed = loginSchema.safeParse({
                      email: loginEmail,
                      password: loginPassword,
                    });
                    if (!parsed.success) {
                      setLoginError(parsed.error.issues[0]?.message || "Invalid credentials");
                      return;
                    }
                    setLoggingIn(true);
                    try {
                      await apiRequest("/api/v1/delivery/partner/auth/login", {
                        method: "POST",
                        body: JSON.stringify(parsed.data),
                      });
                      setLoginPassword("");
                      setLoading(true);
                      await loadDashboard();
                    } catch (err) {
                      setLoginError(
                        err instanceof ApiClientError ? err.message : "Sign in failed"
                      );
                    } finally {
                      setLoggingIn(false);
                    }
                  }}
                  className="space-y-3 text-left"
                >
                  {loginError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-[#D11243]">
                      {loginError}
                    </div>
                  )}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-gray-700">Email</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="partner@xchicken.com"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:border-[#D11243]"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-gray-700">Password</label>
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:border-[#D11243]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loggingIn}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#D11243] hover:bg-[#B00E37] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>{loggingIn ? "Signing in..." : "Sign In"}</span>
                  </button>
                </form>
              )}

              {authError.status === 401 ||
              (authError.status === 403 &&
                authError.message === "Insufficient permissions") ? (
                <p className="text-center text-xs text-gray-500">
                  New delivery partner?{" "}
                  <Link
                    href="/delivery-partner/signup"
                    className="font-bold text-[#D11243] hover:underline"
                  >
                    Create an account
                  </Link>
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    void loadDashboard();
                  }}
                  className="w-full py-2 px-4 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Session Check</span>
                </button>
              )}
            </div>
          </div>
        ) : !dashboard ? (
          <div className="min-h-[70vh] flex items-center justify-center p-6">
            <div className="w-full max-w-sm bg-white rounded-3xl border border-gray-200 p-6 text-center space-y-4 shadow-xs">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
                <WifiOff className="w-7 h-7" />
              </div>
              <h1 className="text-lg font-extrabold text-gray-900">Connection Issue</h1>
              <p className="text-xs text-gray-500 leading-relaxed">
                {actionError || "Unable to connect to the X-Chicken server."}
              </p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  void loadDashboard();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {actionError && (
              <div className="bg-red-50 border-b border-red-200 px-4 py-2.5 text-xs text-red-800 font-semibold flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-[#D11243]" />
                  {actionError}
                </span>
                <button
                  type="button"
                  onClick={() => setActionError(null)}
                  className="text-[11px] font-bold underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {currentView === "earnings" ? (
              <EarningsView
                dashboard={dashboard}
                partner={dashboard.partner}
                onBack={() => setCurrentView("home")}
                onOpenHelp={() => {
                  setSosOrderId(undefined);
                  setIsHelpOpen(true);
                }}
                onOpenRateCard={() => setIsRateCardOpen(true)}
                onOpenTransferModal={() => setIsTransferOpen(true)}
              />
            ) : currentView === "incentives" ? (
              <IncentivesView
                incentives={dashboard.incentives}
                onBack={() => setCurrentView("home")}
                onOpenHelp={() => {
                  setSosOrderId(undefined);
                  setIsHelpOpen(true);
                }}
              />
            ) : currentView === "orders" ? (
              <>
                <DeliveryHeader
                  isOnDuty={dashboard.partner.isOnline}
                  isTogglingDuty={isTogglingDuty}
                  onToggleDuty={handleToggleDuty}
                  onOpenMenu={() => setIsDrawerOpen(true)}
                  onOpenNotifications={() => setIsNotificationsOpen(true)}
                  unreadNotificationsCount={dashboard.unreadNotificationsCount}
                  currentHub={dashboard.partner.city || "Service Zone"}
                  gpsStatus={gps.gpsStatus}
                  isOffline={isOffline}
                />
                <OrdersView
                  activeAssignment={dashboard.activeAssignment}
                  isOnDuty={dashboard.partner.isOnline}
                  isTogglingDuty={isTogglingDuty}
                  partnerCoords={gps.currentCoords}
                  h3CellId={gps.currentH3CellId}
                  isGpsStale={gps.isGpsStale}
                  gpsError={gps.gpsError}
                  onGoOnDuty={handleToggleDuty}
                  onAssignmentUpdated={() => void loadDashboard()}
                  onTriggerSos={(orderId) => {
                    setSosOrderId(orderId);
                    setIsHelpOpen(true);
                  }}
                />
                <BottomNav
                  activeTab="orders"
                  onTabChange={(tab) => setCurrentView(tab)}
                  activeOrdersCount={dashboard.activeAssignment ? 1 : 0}
                />
              </>
            ) : (
              <div className="flex flex-col min-h-screen pb-24">
                <DeliveryHeader
                  isOnDuty={dashboard.partner.isOnline}
                  isTogglingDuty={isTogglingDuty}
                  onToggleDuty={handleToggleDuty}
                  onOpenMenu={() => setIsDrawerOpen(true)}
                  onOpenNotifications={() => setIsNotificationsOpen(true)}
                  unreadNotificationsCount={dashboard.unreadNotificationsCount}
                  currentHub={dashboard.partner.city || "Service Zone"}
                  gpsStatus={gps.gpsStatus}
                  isOffline={isOffline}
                />

                <EarningsCollapsible
                  earnings={dashboard.earnings}
                  primaryIncentive={dashboard.incentives[0] ?? null}
                  onOpenRateCard={() => setIsRateCardOpen(true)}
                  onNavigateEarnings={() => setCurrentView("earnings")}
                />

                <PartnerGreeting
                  dashboard={dashboard}
                  isTogglingDuty={isTogglingDuty}
                  onToggleDuty={handleToggleDuty}
                  gpsStatus={gps.gpsStatus}
                  gpsError={gps.gpsError}
                  currentCoords={gps.currentCoords}
                  h3CellId={gps.currentH3CellId}
                  isGpsStale={gps.isGpsStale}
                  lastSyncedAt={gps.lastSyncedAt}
                  pendingBufferCount={gps.pendingBufferCount}
                  onRefreshGps={() => void gps.requestSingleFix()}
                  onOpenOrders={() => setCurrentView("orders")}
                  onRefreshDashboard={() => void loadDashboard()}
                />

                <BottomNav
                  activeTab="home"
                  onTabChange={(tab) => setCurrentView(tab)}
                  activeOrdersCount={dashboard.activeAssignment ? 1 : 0}
                />
              </div>
            )}

            <SideMenuDrawer
              isOpen={isDrawerOpen}
              onClose={() => setIsDrawerOpen(false)}
              partner={dashboard.partner}
              onNavigateEarnings={() => {
                setIsDrawerOpen(false);
                setCurrentView("earnings");
              }}
              onNavigateIncentives={() => {
                setIsDrawerOpen(false);
                setCurrentView("incentives");
              }}
              onOpenHelp={() => {
                setIsDrawerOpen(false);
                setIsHelpOpen(true);
              }}
              onOpenProfile={() => {
                setIsDrawerOpen(false);
                setIsProfileOpen(true);
              }}
              onLogout={() => {
                setIsDrawerOpen(false);
                void apiRequest("/api/v1/delivery/partner/auth/logout", { method: "POST" })
                  .catch(() => {})
                  .finally(() => {
                    setDashboard(null);
                    setAuthError({
                      status: 401,
                      message: "Signed out. Please sign in to continue.",
                    });
                  });
              }}
            />

            <RateCardModal
              isOpen={isRateCardOpen}
              onClose={() => setIsRateCardOpen(false)}
              settings={dashboard.dispatchSettings}
            />

            <NotificationsModal
              isOpen={isNotificationsOpen}
              onClose={() => setIsNotificationsOpen(false)}
              notifications={dashboard.recentNotifications}
              onMarkAllRead={() => {
                void apiRequest("/api/v1/delivery/partner/notifications", {
                  method: "PATCH",
                  body: JSON.stringify({}),
                }).then(() => loadDashboard());
              }}
            />

            <HelpModal
              isOpen={isHelpOpen}
              onClose={() => setIsHelpOpen(false)}
              defaultSosOrderId={sosOrderId}
            />

            <ProfileModal
              isOpen={isProfileOpen}
              onClose={() => setIsProfileOpen(false)}
              partner={dashboard.partner}
            />

            <TransferModal
              isOpen={isTransferOpen}
              onClose={() => setIsTransferOpen(false)}
              walletBalance={dashboard.earnings.walletBalance}
              minPayoutAmount={dashboard.dispatchSettings.minPayoutAmount}
              partner={dashboard.partner}
              onPayoutRequested={() => void loadDashboard()}
            />

            <IncomingOfferModal
              offer={dashboard.pendingOffers[0] ?? null}
              partnerCoords={gps.currentCoords}
              h3CellId={gps.currentH3CellId}
              submittingOfferId={submittingOfferId}
              onAccept={(id) => void handleAcceptOffer(id)}
              onReject={(id, reason) => void handleRejectOffer(id, reason)}
              onOfferExpired={() => void loadDashboard()}
            />
          </>
        )}
      </div>
    </div>
  );
}
