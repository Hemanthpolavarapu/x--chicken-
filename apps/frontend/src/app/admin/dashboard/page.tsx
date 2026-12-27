"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthUser, OrderDTO, StoreDTO, VendorDTO } from "@x-chicken/shared";
import { apiRequest, ApiClientError } from "@/lib/apiClient";
import { PRODUCTS } from "@/data/products";
import { AdminDeliveryPanel } from "./AdminDeliveryPanel";
import {
  LayoutGrid,
  ClipboardList,
  Package,
  Users,
  TrendingUp,
  Truck,
  Store,
  Search,
  Bell,
  HelpCircle,
  Calendar,
  ShoppingBag,
  Coins,
  ChefHat,
  CheckCircle2,
  ArrowRight,
  Info,
  ChevronDown,
  LogOut,
  Menu,
  Flame,
  RefreshCw,
  MapPin,
  MessageSquare,
  Plus,
  Copy,
  Pencil,
  Trash2,
  X,
} from "lucide-react";

interface AdminProductItem {
  id: string;
  name: string;
  category: string;
  image?: string;
  basePrice: number;
  netWeight: string;
  variantsCount: number;
  isActive?: boolean;
}

interface AdminOverviewData {
  admin: AuthUser;
  metrics: {
    totalCustomers: number;
    totalAdmins: number;
    activeSessions: number;
    totalProducts?: number;
  };
  recentCustomers: AuthUser[];
  products?: AdminProductItem[];
}

interface AdminVendorItem {
  vendor: VendorDTO;
  store: StoreDTO | null;
}

interface AdminOrderItem {
  order: OrderDTO;
  dispatch: {
    status: string;
    attemptCount: number;
    attemptedVendorCount: number;
    failureReason?: string;
  } | null;
}

type AdminNav =
  | "overview"
  | "orders"
  | "products"
  | "customers"
  | "sales"
  | "delivery"
  | "vendors";
type TimeRange = "7d" | "30d" | "all";
type OrderFilterTab =
  | "all"
  | "new"
  | "preparing"
  | "ready"
  | "dispatched"
  | "delivered"
  | "cancelled";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

function getStatusBadgeStyle(status: string): { label: string; className: string } {
  switch (status) {
    case "DELIVERED":
      return { label: "Delivered", className: "bg-emerald-50 text-emerald-700" };
    case "OUT_FOR_DELIVERY":
      return { label: "Dispatched", className: "bg-sky-50 text-sky-700" };
    case "READY_FOR_PICKUP":
      return { label: "Ready", className: "bg-purple-50 text-purple-700" };
    case "ASSIGNED":
    case "PREPARING":
      return { label: "Preparing", className: "bg-amber-50 text-amber-700" };
    case "PENDING":
    case "SEARCHING":
    case "OFFERED":
      return { label: "New", className: "bg-rose-50 text-[#D11243]" };
    default:
      return { label: status.replace(/_/g, " "), className: "bg-gray-100 text-gray-600" };
  }
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [vendors, setVendors] = useState<AdminVendorItem[]>([]);
  const [orders, setOrders] = useState<AdminOrderItem[]>([]);
  const [customers, setCustomers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeNav, setActiveNav] = useState<AdminNav>("overview");
  const [timeRange, setTimeRange] = useState<TimeRange>("7d");
  const [trendMode, setTrendMode] = useState<"orders" | "sales">("sales");
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderFilterTab>("all");
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState("");
  const [productModalMode, setProductModalMode] = useState<"add" | "edit" | null>(null);
  const [productForm, setProductForm] = useState({
    productId: "",
    name: "",
    category: "curry-cut",
    basePrice: "",
    netWeight: "500g",
    image: "/images/products/prod-2.jpg",
    isActive: true,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const productImages = useMemo(
    () => new Map(PRODUCTS.map((p) => [p.id, p.image])),
    []
  );

  const loadAll = useCallback(async () => {
    try {
      const [overviewRes, vendorsRes, ordersRes, customersRes] = await Promise.all([
        apiRequest<AdminOverviewData>("/api/v1/admin/overview"),
        apiRequest<{ vendors: AdminVendorItem[] }>("/api/v1/admin/vendors"),
        apiRequest<{ orders: AdminOrderItem[] }>("/api/v1/admin/orders"),
        apiRequest<{ customers: AuthUser[] }>("/api/v1/admin/customers"),
      ]);
      setData(overviewRes);
      setVendors(vendorsRes.vendors);
      setOrders(ordersRes.orders);
      setCustomers(customersRes.customers);
      setLoading(false);
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
        router.replace("/admin/login");
      } else {
        setLoading(false);
        setActionMsg("Temporary network error — please refresh.");
      }
    }
  }, [router]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleLogout = async () => {
    try {
      await apiRequest<{ loggedOut: boolean }>("/api/v1/admin/auth/logout", {
        method: "POST",
      });
    } finally {
      router.replace("/admin/login");
    }
  };

  const handleVendorStatus = async (
    vendorId: string,
    approvalStatus: "APPROVED" | "REJECTED" | "SUSPENDED"
  ) => {
    try {
      await apiRequest(`/api/v1/admin/vendors/${vendorId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ approvalStatus }),
      });
      setActionMsg(`Vendor marked as ${approvalStatus}.`);
      await loadAll();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Failed to update vendor status.");
    }
  };

  const handleRetryDispatch = async (orderId: string) => {
    try {
      await apiRequest(`/api/v1/admin/dispatches/${orderId}/retry`, { method: "POST" });
      setActionMsg("Dispatch retried from nearest eligible vendor.");
      await loadAll();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Failed to retry dispatch.");
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/api/v1/admin/products", {
        method: productModalMode === "edit" ? "PATCH" : "POST",
        body: JSON.stringify({
          productId: productForm.productId,
          name: productForm.name,
          category: productForm.category,
          basePrice: Number(productForm.basePrice),
          netWeight: productForm.netWeight,
          image: productForm.image,
          isActive: productForm.isActive,
        }),
      });
      setActionMsg(
        productModalMode === "edit" ? "Product updated in MongoDB." : "Product added to catalog."
      );
      setProductModalMode(null);
      await loadAll();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Failed to save product.");
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      await apiRequest(`/api/v1/admin/products?productId=${encodeURIComponent(productId)}`, {
        method: "DELETE",
      });
      setActionMsg(`Deleted product ${productId}.`);
      await loadAll();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Failed to delete product.");
    }
  };

  const handleUpdateUserRole = async (
    userId: string,
    role: "CUSTOMER" | "VENDOR" | "ADMIN"
  ) => {
    try {
      await apiRequest("/api/v1/admin/customers", {
        method: "PATCH",
        body: JSON.stringify({ userId, role }),
      });
      setActionMsg(`Updated account role to ${role}.`);
      await loadAll();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Failed to update role.");
    }
  };

  const filteredOrders = useMemo(() => {
    const now = Date.now();
    const cutoff =
      timeRange === "7d"
        ? now - 7 * 24 * 60 * 60 * 1000
        : timeRange === "30d"
        ? now - 30 * 24 * 60 * 60 * 1000
        : 0;
    const q = searchQuery.trim().toLowerCase();

    return orders.filter(({ order }) => {
      if (cutoff > 0 && new Date(order.createdAt).getTime() < cutoff) return false;
      if (!q) return true;
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.status.toLowerCase().includes(q) ||
        (order.storeName || "").toLowerCase().includes(q)
      );
    });
  }, [orders, timeRange, searchQuery]);

  const metrics = useMemo(() => {
    const totalOrders = filteredOrders.length;
    const grossSales = filteredOrders
      .filter(({ order }) => order.status === "DELIVERED")
      .reduce((sum, { order }) => sum + order.totalAmount, 0);

    const newCount = filteredOrders.filter(({ order }) =>
      ["PENDING", "SEARCHING", "OFFERED"].includes(order.status)
    ).length;
    const preparingCount = filteredOrders.filter(({ order }) =>
      ["ASSIGNED", "PREPARING"].includes(order.status)
    ).length;
    const readyCount = filteredOrders.filter(
      ({ order }) => order.status === "READY_FOR_PICKUP"
    ).length;
    const dispatchedCount = filteredOrders.filter(
      ({ order }) => order.status === "OUT_FOR_DELIVERY"
    ).length;
    const deliveredCount = filteredOrders.filter(
      ({ order }) => order.status === "DELIVERED"
    ).length;
    const othersCount = Math.max(
      0,
      totalOrders - (newCount + preparingCount + readyCount + dispatchedCount + deliveredCount)
    );

    const pct = (count: number) =>
      totalOrders > 0 ? `${((count / totalOrders) * 100).toFixed(1)}%` : "0.0%";

    return {
      totalOrders,
      grossSales,
      totalProducts: data?.metrics.totalProducts ?? 0,
      newCount,
      preparingCount,
      readyCount,
      dispatchedCount,
      deliveredCount,
      othersCount,
      pct,
    };
  }, [filteredOrders, data]);

  // Build 7-day trend buckets from actual orders
  const trendPoints = useMemo(() => {
    const days: { label: string; dateKey: string; orders: number; sales: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const dateKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      days.push({ label, dateKey, orders: 0, sales: 0 });
    }
    const dayMap = new Map(days.map((d) => [d.dateKey, d]));
    for (const { order } of filteredOrders) {
      const key = new Date(order.createdAt).toISOString().slice(0, 10);
      const bucket = dayMap.get(key);
      if (bucket) {
        bucket.orders += 1;
        if (order.status === "DELIVERED") {
          bucket.sales += order.totalAmount;
        }
      }
    }
    return days;
  }, [filteredOrders]);

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-8">
        <p className="text-sm font-semibold text-gray-500">
          Loading X-Chicken Admin Console...
        </p>
      </div>
    );
  }

  const adminInitial = (data.admin.name || "A").charAt(0).toUpperCase();
  const pendingVendorsCount = vendors.filter(
    (v) => v.vendor.approvalStatus === "PENDING"
  ).length;

  const navItems: {
    id: AdminNav;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: "overview", label: "Overview", icon: LayoutGrid },
    {
      id: "orders",
      label: "Orders",
      icon: ClipboardList,
      badge: metrics.newCount > 0 ? metrics.newCount : undefined,
    },
    { id: "products", label: "Products", icon: Package },
    { id: "customers", label: "Customers", icon: Users },
    { id: "sales", label: "Sales", icon: TrendingUp },
    { id: "delivery", label: "Delivery", icon: Truck },
    {
      id: "vendors",
      label: "Vendors",
      icon: Store,
      badge: pendingVendorsCount > 0 ? pendingVendorsCount : undefined,
    },
  ];

  // SVG Donut calculation
  const donutCircumference = 2 * Math.PI * 52;
  const donutSegments = [
    { count: metrics.deliveredCount, color: "#16A34A" },
    { count: metrics.dispatchedCount, color: "#0EA5E9" },
    { count: metrics.preparingCount, color: "#F59E0B" },
    { count: metrics.newCount, color: "#E11D48" },
    { count: metrics.othersCount, color: "#D1D5DB" },
  ];

  const maxTrendValue = Math.max(
    1,
    ...trendPoints.map((p) => (trendMode === "sales" ? p.sales : p.orders))
  );

  const navTitleMap: Record<AdminNav, string> = {
    overview: "Overview",
    orders: "Orders",
    products: "Products",
    customers: "Customers",
    sales: "Sales",
    delivery: "Delivery",
    vendors: "Vendors",
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-gray-900 flex">
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Left Dark Maroon Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-[#5B0B1C] text-white flex flex-col justify-between transition-transform duration-200 shrink-0 ${
          isMobileSidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div>
          {/* Branding */}
          <div className="px-5 py-5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white text-[#D11243] flex items-center justify-center shadow-sm shrink-0">
              <Flame className="w-5 h-5 fill-current" />
            </div>
            <div>
              <p className="font-black text-base leading-tight">X-Chicken</p>
              <p className="text-[11px] text-rose-200/80 font-medium">Admin Console</p>
            </div>
          </div>

          {/* Navigation */}
          <nav className="px-3 py-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveNav(item.id);
                    setIsMobileSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#9E1C36] text-white shadow-xs"
                      : "text-rose-100/80 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className="px-2 py-0.5 rounded-full bg-[#E11D48] text-white text-[10px] font-black">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Super Admin Profile */}
        <div className="p-3 border-t border-white/10 space-y-2">
          <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-black/20">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#9E1C36] text-white font-black text-xs flex items-center justify-center shrink-0">
                {adminInitial}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{data.admin.name}</p>
                <p className="text-[10px] text-rose-200/70">Super Admin</p>
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-rose-200/70 shrink-0" />
          </div>
          <button
            onClick={handleLogout}
            className="w-full px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col lg:pl-60">
        {/* Top White Header */}
        <header className="bg-white border-b border-gray-200 px-4 sm:px-7 py-3.5 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-gray-200 text-gray-700 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h2 className="text-base sm:text-lg font-black text-gray-900">
              {navTitleMap[activeNav]}
            </h2>
          </div>

          {/* Search */}
          <div className="hidden md:flex items-center flex-1 max-w-md mx-4">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search orders, products..."
                className="w-full pl-10 pr-16 py-2 rounded-xl bg-[#F7F8FA] border border-gray-200 text-xs focus:outline-none focus:border-[#9E1C36]"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-white border border-gray-200 text-[10px] font-semibold text-gray-400">
                Ctrl K
              </span>
            </div>
          </div>

          {/* Right Icons */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={loadAll}
              className="p-2 rounded-full hover:bg-gray-100 text-gray-600 cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActiveNav("vendors")}
              className="relative p-2 rounded-full hover:bg-gray-100 text-gray-600 cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {pendingVendorsCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E11D48]" />
              )}
            </button>
            <button
              type="button"
              className="p-2 rounded-full hover:bg-gray-100 text-gray-600 cursor-pointer"
              title="Admin Console Help"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <div className="w-8 h-8 rounded-full bg-[#5B0B1C] text-white text-xs font-black flex items-center justify-center">
              {adminInitial}
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-7 space-y-6 max-w-7xl w-full mx-auto">
          {actionMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              {actionMsg}
            </div>
          )}

          {/* OVERVIEW VIEW */}
          {activeNav === "overview" && (
            <div className="space-y-5">
              {/* Greeting + Date Filter */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-gray-900">
                    {getGreeting()}, {data.admin.name} 👋
                  </h1>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Here&apos;s your platform performance at a glance.
                  </p>
                </div>

                <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-700">
                  <Calendar className="w-3.5 h-3.5 text-gray-400" />
                  <select
                    value={timeRange}
                    onChange={(e) => setTimeRange(e.target.value as TimeRange)}
                    className="bg-transparent focus:outline-none cursor-pointer font-semibold"
                  >
                    <option value="7d">Last 7 Days</option>
                    <option value="30d">Last 30 Days</option>
                    <option value="all">All Time</option>
                  </select>
                </div>
              </div>

              {/* Row 1: 3 KPI Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Total Orders */}
                <div className="bg-white rounded-2xl border border-gray-200/80 p-5 flex items-center justify-between gap-3 shadow-2xs">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-rose-50 text-[#D11243] flex items-center justify-center shrink-0">
                      <ShoppingBag className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-gray-500">Total Orders</p>
                      <p className="text-2xl font-black text-gray-950 mt-0.5">
                        {metrics.totalOrders}
                      </p>
                      <p className="text-[11px] font-semibold text-gray-400 mt-0.5">
                        {metrics.totalOrders === 0 ? "No records yet" : "Persisted in MongoDB"}
                      </p>
                    </div>
                  </div>
                  <svg width="72" height="32" viewBox="0 0 72 32" className="shrink-0">
                    <path
                      d={
                        metrics.totalOrders > 0
                          ? "M2 26 L18 22 L34 24 L50 14 L70 8"
                          : "M2 26 L70 26"
                      }
                      fill="none"
                      stroke="#D11243"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                {/* Gross Sales */}
                <div className="bg-white rounded-2xl border border-gray-200/80 p-5 flex items-center justify-between gap-3 shadow-2xs">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <Coins className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-gray-500">Gross Sales</p>
                      <p className="text-2xl font-black text-gray-950 mt-0.5">
                        ₹{metrics.grossSales.toLocaleString("en-IN")}
                      </p>
                      <p className="text-[11px] font-semibold text-gray-400 mt-0.5">
                        {metrics.grossSales === 0 ? "No completed sales" : "Delivered orders"}
                      </p>
                    </div>
                  </div>
                  <svg width="72" height="32" viewBox="0 0 72 32" className="shrink-0">
                    <path
                      d={
                        metrics.grossSales > 0
                          ? "M2 26 L20 20 L38 23 L54 12 L70 6"
                          : "M2 26 L70 26"
                      }
                      fill="none"
                      stroke="#D97706"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                {/* Total Products */}
                <div className="bg-white rounded-2xl border border-gray-200/80 p-5 flex items-center justify-between gap-3 shadow-2xs">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                      <Package className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-gray-500">Total Products</p>
                      <p className="text-2xl font-black text-gray-950 mt-0.5">
                        {metrics.totalProducts}
                      </p>
                      <p className="text-[11px] font-semibold text-gray-400 mt-0.5">
                        {metrics.totalProducts === 0 ? "Empty catalog" : "Active catalog items"}
                      </p>
                    </div>
                  </div>
                  <svg width="72" height="32" viewBox="0 0 72 32" className="shrink-0">
                    <path
                      d={
                        metrics.totalProducts > 0
                          ? "M2 24 L20 18 L36 22 L52 12 L70 10"
                          : "M2 26 L70 26"
                      }
                      fill="none"
                      stroke="#7C3AED"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>

              {/* Row 2: Order Pipeline & Delivery Status */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Order Pipeline */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-gray-200/80 p-5 space-y-4 shadow-2xs">
                  <div className="flex items-center gap-2">
                    <h3 className="font-black text-sm text-gray-900">Order Pipeline</h3>
                    <Info className="w-3.5 h-3.5 text-gray-400" />
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                    {[
                      {
                        label: "New",
                        count: metrics.newCount,
                        icon: ShoppingBag,
                        bg: "bg-[#FFF1F3] border-[#FFE0E5]",
                        iconColor: "text-[#D11243]",
                      },
                      {
                        label: "Preparing",
                        count: metrics.preparingCount,
                        icon: ChefHat,
                        bg: "bg-[#F5F3FF] border-[#E9E4FF]",
                        iconColor: "text-indigo-600",
                      },
                      {
                        label: "Ready",
                        count: metrics.readyCount,
                        icon: Package,
                        bg: "bg-[#FFFBEB] border-[#FEF3C7]",
                        iconColor: "text-amber-600",
                      },
                      {
                        label: "Dispatched",
                        count: metrics.dispatchedCount,
                        icon: Truck,
                        bg: "bg-[#EFF6FF] border-[#DBEAFE]",
                        iconColor: "text-sky-600",
                      },
                      {
                        label: "Delivered",
                        count: metrics.deliveredCount,
                        icon: CheckCircle2,
                        bg: "bg-[#ECFDF5] border-[#D1FAE5]",
                        iconColor: "text-emerald-600",
                      },
                    ].map((stage, idx, arr) => {
                      const Icon = stage.icon;
                      return (
                        <React.Fragment key={stage.label}>
                          <div
                            className={`flex-1 min-w-[92px] rounded-xl border p-3.5 space-y-2 ${stage.bg}`}
                          >
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-700">
                              <Icon className={`w-3.5 h-3.5 ${stage.iconColor}`} />
                              <span>{stage.label}</span>
                            </div>
                            <p className="text-xl font-black text-gray-950">{stage.count}</p>
                          </div>
                          {idx < arr.length - 1 && (
                            <ArrowRight className="hidden sm:block w-3.5 h-3.5 text-gray-300 shrink-0" />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>

                {/* Delivery Status */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-gray-200/80 p-5 space-y-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-gray-700" />
                      <h3 className="font-black text-sm text-gray-900">Delivery Status</h3>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Live
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                      <svg width="128" height="128" viewBox="0 0 128 128" className="-rotate-90">
                        <circle
                          cx="64"
                          cy="64"
                          r="52"
                          fill="none"
                          stroke="#E5E7EB"
                          strokeWidth="14"
                        />
                        {metrics.totalOrders > 0 &&
                          (() => {
                            let offset = 0;
                            return donutSegments.map((seg, i) => {
                              if (seg.count === 0) return null;
                              const length =
                                (seg.count / metrics.totalOrders) * donutCircumference;
                              const el = (
                                <circle
                                  key={i}
                                  cx="64"
                                  cy="64"
                                  r="52"
                                  fill="none"
                                  stroke={seg.color}
                                  strokeWidth="14"
                                  strokeDasharray={`${length} ${donutCircumference - length}`}
                                  strokeDashoffset={-offset}
                                />
                              );
                              offset += length;
                              return el;
                            });
                          })()}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-lg font-black text-gray-900">
                          {metrics.totalOrders}
                        </span>
                        <span className="text-[10px] font-semibold text-gray-500">Orders</span>
                      </div>
                    </div>

                    <div className="flex-1 space-y-2 text-xs">
                      {[
                        { label: "Delivered", color: "bg-emerald-600", count: metrics.deliveredCount },
                        { label: "Dispatched", color: "bg-sky-500", count: metrics.dispatchedCount },
                        { label: "Preparing", color: "bg-amber-400", count: metrics.preparingCount },
                        { label: "New", color: "bg-[#E11D48]", count: metrics.newCount },
                        { label: "Others", color: "bg-gray-300", count: metrics.othersCount },
                      ].map((row) => (
                        <div key={row.label} className="flex items-center justify-between">
                          <span className="flex items-center gap-2 text-gray-600 font-medium">
                            <span className={`w-2 h-2 rounded-full ${row.color}`} />
                            {row.label}
                          </span>
                          <span className="font-bold text-gray-900">{metrics.pct(row.count)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 3: Sales Trend & Recent Orders */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Sales Trend */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-gray-200/80 p-5 space-y-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h3 className="font-black text-sm text-gray-900">Sales Trend</h3>
                      <Info className="w-3.5 h-3.5 text-gray-400" />
                    </div>
                    <div className="inline-flex rounded-full bg-gray-100 p-0.5 text-[11px] font-bold">
                      <button
                        onClick={() => setTrendMode("orders")}
                        className={`px-3 py-1 rounded-full cursor-pointer ${
                          trendMode === "orders" ? "bg-[#630D20] text-white" : "text-gray-600"
                        }`}
                      >
                        Orders
                      </button>
                      <button
                        onClick={() => setTrendMode("sales")}
                        className={`px-3 py-1 rounded-full cursor-pointer ${
                          trendMode === "sales" ? "bg-[#630D20] text-white" : "text-gray-600"
                        }`}
                      >
                        Sales
                      </button>
                    </div>
                  </div>

                  <div className="pt-2">
                    <svg viewBox="0 0 520 170" className="w-full h-44">
                      {[30, 65, 100, 135].map((y) => (
                        <line
                          key={y}
                          x1="40"
                          y1={y}
                          x2="500"
                          y2={y}
                          stroke="#F1F5F9"
                          strokeWidth="1"
                        />
                      ))}
                      {(() => {
                        const coords = trendPoints.map((pt, idx) => {
                          const val = trendMode === "sales" ? pt.sales : pt.orders;
                          const x = 50 + idx * 72;
                          const y = 135 - (val / maxTrendValue) * 95;
                          return { x, y, val, label: pt.label };
                        });
                        const linePath = coords
                          .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x} ${c.y}`)
                          .join(" ");
                        return (
                          <>
                            <path
                              d={linePath}
                              fill="none"
                              stroke="#9E1C36"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                            />
                            {coords.map((c, i) => (
                              <g key={i}>
                                <circle
                                  cx={c.x}
                                  cy={c.y}
                                  r="3.5"
                                  fill="#ffffff"
                                  stroke="#9E1C36"
                                  strokeWidth="2"
                                />
                                <text
                                  x={c.x}
                                  y="156"
                                  textAnchor="middle"
                                  fontSize="10"
                                  fill="#6B7280"
                                >
                                  {c.label}
                                </text>
                              </g>
                            ))}
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                </div>

                {/* Recent Orders */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-gray-200/80 p-5 space-y-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-sm text-gray-900">Recent Orders</h3>
                    <button
                      onClick={() => setActiveNav("orders")}
                      className="text-xs font-bold text-[#9E1C36] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      View All Orders <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="text-gray-500 border-b border-gray-100">
                          <th className="py-2 font-bold">Order ID</th>
                          <th className="py-2 font-bold">Amount</th>
                          <th className="py-2 font-bold">Status</th>
                          <th className="py-2 font-bold text-right">Placed At</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {filteredOrders.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-10 text-center text-gray-400">
                              No orders placed yet.
                            </td>
                          </tr>
                        ) : (
                          filteredOrders.slice(0, 5).map(({ order }) => {
                            const badge = getStatusBadgeStyle(order.status);
                            return (
                              <tr key={order.id}>
                                <td className="py-2.5 font-bold text-[#9E1C36]">
                                  {order.orderNumber}
                                </td>
                                <td className="py-2.5 font-bold text-gray-900">
                                  ₹{order.totalAmount}
                                </td>
                                <td className="py-2.5">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.className}`}
                                  >
                                    {badge.label}
                                  </span>
                                </td>
                                <td className="py-2.5 text-right text-gray-500">
                                  {formatRelativeTime(order.createdAt)}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ORDERS TAB */}
          {activeNav === "orders" && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 space-y-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-black text-base text-gray-900">All Orders</h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: "all" as const, label: "All" },
                    { id: "new" as const, label: "New" },
                    { id: "preparing" as const, label: "Preparing" },
                    { id: "ready" as const, label: "Ready" },
                    { id: "dispatched" as const, label: "Dispatched" },
                    { id: "delivered" as const, label: "Delivered" },
                    { id: "cancelled" as const, label: "Cancelled" },
                  ].map((pill) => (
                    <button
                      key={pill.id}
                      onClick={() => setOrderStatusFilter(pill.id)}
                      className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                        orderStatusFilter === pill.id
                          ? "bg-[#5B0B1C] text-white border-[#5B0B1C]"
                          : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const statusFiltered = filteredOrders.filter(({ order }) => {
                  if (orderStatusFilter === "all") return true;
                  if (orderStatusFilter === "new")
                    return ["PENDING", "SEARCHING", "OFFERED"].includes(order.status);
                  if (orderStatusFilter === "preparing")
                    return ["ASSIGNED", "PREPARING"].includes(order.status);
                  if (orderStatusFilter === "ready") return order.status === "READY_FOR_PICKUP";
                  if (orderStatusFilter === "dispatched")
                    return order.status === "OUT_FOR_DELIVERY";
                  if (orderStatusFilter === "delivered") return order.status === "DELIVERED";
                  if (orderStatusFilter === "cancelled")
                    return ["CANCELLED", "NO_VENDOR_AVAILABLE"].includes(order.status);
                  return true;
                });

                if (statusFiltered.length === 0) {
                  return (
                    <p className="py-12 text-center text-xs text-gray-400">
                      No orders found.
                    </p>
                  );
                }

                return (
                  <div className="space-y-4">
                    {statusFiltered.map(({ order, dispatch }) => {
                      const badge = getStatusBadgeStyle(order.status);
                      const isExpanded = expandedOrderId === order.id;
                      const paymentStatus =
                        order.status === "DELIVERED" ? "collected" : "pending";
                      return (
                        <div
                          key={order.id}
                          className="rounded-2xl border border-gray-200 bg-[#FAFAFB] p-4 sm:p-5 space-y-4"
                        >
                          {/* Upper Row */}
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                            {/* Left: Customer + Order ID + Store */}
                            <div className="md:col-span-3 space-y-1.5">
                              <p className="font-black text-sm text-gray-900">
                                {order.customerName}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-block px-2 py-0.5 rounded-md bg-gray-200/70 text-gray-700 font-bold text-[11px]">
                                  #{order.orderNumber}
                                </span>
                                {order.storeName && (
                                  <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                                    {order.storeName}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Middle: Products + Payment + Time */}
                            <div className="md:col-span-6 space-y-2.5">
                              <div className="space-y-2">
                                {order.items.map((item, idx) => {
                                  const imgSrc =
                                    productImages.get(item.productId) ||
                                    "/images/products/prod-2.jpg";
                                  return (
                                    <div key={idx} className="flex items-center gap-3">
                                      <img
                                        src={imgSrc}
                                        alt={item.name}
                                        className="w-10 h-10 rounded-lg object-cover border border-gray-200 shrink-0"
                                      />
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-gray-900 truncate">
                                          {item.name}
                                        </p>
                                        <p className="text-[11px] text-gray-500">
                                          Qty: {item.quantity} • {item.variantLabel}
                                          {item.cutPreference ? ` • ${item.cutPreference}` : ""} • ₹
                                          {item.lineTotal}
                                        </p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1 border-t border-gray-200/70">
                                <span className="font-bold text-amber-700 uppercase">
                                  {order.paymentMethod === "COD" ? "COD" : "ONLINE"}
                                </span>
                                <span className="text-gray-400">•</span>
                                <span
                                  className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                    paymentStatus === "collected"
                                      ? "bg-emerald-100 text-emerald-700"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {paymentStatus}
                                </span>
                                <span className="text-gray-400">•</span>
                                <span className="text-gray-500">
                                  {new Date(order.createdAt).toLocaleString("en-IN", {
                                    day: "numeric",
                                    month: "short",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </div>
                            </div>

                            {/* Right: Total + Status + Actions */}
                            <div className="md:col-span-3 flex md:flex-col items-center md:items-end justify-between gap-2">
                              <p className="font-black text-base text-gray-950">
                                ₹{order.totalAmount.toLocaleString("en-IN")}
                              </p>
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedOrderId(isExpanded ? null : order.id)
                                  }
                                  className="px-2.5 py-1 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-[11px] font-bold text-gray-700 cursor-pointer"
                                >
                                  {isExpanded ? "Hide" : "Details"}
                                </button>
                                {(order.status === "NO_VENDOR_AVAILABLE" ||
                                  order.status === "OFFERED") && (
                                  <button
                                    type="button"
                                    onClick={() => handleRetryDispatch(order.id)}
                                    className="px-2.5 py-1 rounded-lg bg-[#5B0B1C] hover:bg-[#420713] text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Retry
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Lower Row: Address & Notes */}
                          <div className="pt-3 border-t border-gray-200/80 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
                            <div className="md:col-span-8 flex items-start gap-2">
                              <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
                              <div className="space-y-0.5">
                                <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">
                                  Address
                                </p>
                                <p className="font-bold text-gray-800">
                                  {order.deliveryAddress.recipientName} ·{" "}
                                  {order.deliveryAddress.phone}
                                </p>
                                <p className="text-gray-600">
                                  {order.deliveryAddress.addressLine}, {order.deliveryAddress.city},{" "}
                                  {order.deliveryAddress.pincode}
                                </p>
                              </div>
                            </div>

                            {(order.customerNotes || dispatch) && (
                              <div className="md:col-span-4 flex items-start gap-2 md:justify-end">
                                <MessageSquare className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
                                <div className="space-y-0.5">
                                  <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">
                                    Notes &amp; Dispatch
                                  </p>
                                  {order.customerNotes && (
                                    <p className="italic text-gray-700">
                                      &ldquo;{order.customerNotes}&rdquo;
                                    </p>
                                  )}
                                  <p className="text-[11px] text-gray-500">
                                    Dispatch: {dispatch?.status || order.dispatchStatus} (
                                    {dispatch?.attemptCount ?? 0} attempt
                                    {(dispatch?.attemptCount ?? 0) === 1 ? "" : "s"})
                                  </p>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Expandable Price & Coordinates Breakdown */}
                          {isExpanded && (
                            <div className="pt-3 border-t border-dashed border-gray-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] text-gray-600">
                              <div>
                                <span className="text-gray-400 block">Subtotal</span>
                                <span className="font-bold text-gray-900">₹{order.subtotal}</span>
                              </div>
                              <div>
                                <span className="text-gray-400 block">Delivery Fee</span>
                                <span className="font-bold text-gray-900">
                                  ₹{order.deliveryFee}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-400 block">Discount</span>
                                <span className="font-bold text-emerald-700">
                                  -₹{order.discount}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-400 block">Pin Coordinates</span>
                                <span className="font-bold text-gray-900">
                                  {order.deliveryAddress.coordinates.lat.toFixed(4)},{" "}
                                  {order.deliveryAddress.coordinates.lng.toFixed(4)}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* PRODUCTS TAB */}
          {activeNav === "products" && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 space-y-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-base text-gray-900">Products Management</h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Total Items: {data.products?.length ?? 0}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                  <div className="relative flex-1 sm:flex-initial min-w-0">
                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search product by name or ID..."
                      className="pl-8 pr-3 py-2 rounded-xl border border-gray-200 bg-[#F7F8FA] text-xs w-full sm:w-64 focus:outline-none focus:border-[#9E1C36]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProductForm({
                        productId: "",
                        name: "",
                        category: "curry-cut",
                        basePrice: "",
                        netWeight: "500g",
                        image: "/images/products/prod-2.jpg",
                        isActive: true,
                      });
                      setProductModalMode("add");
                    }}
                    className="px-4 py-2 rounded-xl bg-[#5B0B1C] hover:bg-[#420713] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Product
                  </button>
                </div>
              </div>

              {(() => {
                const pq = (productSearch || searchQuery).trim().toLowerCase();
                const list = (data.products ?? []).filter(
                  (p) =>
                    !pq ||
                    p.name.toLowerCase().includes(pq) ||
                    p.id.toLowerCase().includes(pq) ||
                    p.category.toLowerCase().includes(pq)
                );
                if (list.length === 0) {
                  return (
                    <p className="py-12 text-center text-xs text-gray-400">
                      No products in catalog.
                    </p>
                  );
                }
                return (
                  <>
                    {/* Mobile Card List (no horizontal scroll) */}
                    <div className="space-y-3 md:hidden">
                      {list.map((p) => {
                        const imgSrc =
                          p.image || productImages.get(p.id) || "/images/products/prod-2.jpg";
                        const active = p.isActive !== false;
                        return (
                          <div
                            key={p.id}
                            className="p-3.5 rounded-xl border border-gray-200 bg-[#FAFAFC] space-y-3 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <img
                                  src={imgSrc}
                                  alt={p.name}
                                  className="w-11 h-11 rounded-lg object-cover border border-gray-200 shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="font-bold text-gray-900 truncate">{p.name}</p>
                                  <p className="text-[11px] text-gray-400 truncate">{p.id}</p>
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                  active
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-gray-100 text-gray-600"
                                }`}
                              >
                                {active ? "In Stock" : "Inactive"}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 text-[11px] bg-white rounded-lg border border-gray-100 px-2.5 py-2">
                              <div className="min-w-0">
                                <span className="text-gray-400 block">Category</span>
                                <span className="font-semibold text-gray-800 truncate block">
                                  {p.category}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <span className="text-gray-400 block">Cut / Weight</span>
                                <span className="font-semibold text-gray-800 truncate block">
                                  {p.netWeight}
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="text-gray-400 block">Price</span>
                                <span className="font-black text-gray-900">
                                  ₹{p.basePrice.toLocaleString("en-IN")}
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(p.id);
                                  setActionMsg(`Copied product ID ${p.id}`);
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-amber-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Copy className="w-3 h-3" /> Copy
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setProductForm({
                                    productId: p.id,
                                    name: p.name,
                                    category: p.category,
                                    basePrice: String(p.basePrice),
                                    netWeight: p.netWeight,
                                    image: imgSrc,
                                    isActive: active,
                                  });
                                  setProductModalMode("edit");
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(p.id)}
                                className="px-2.5 py-1.5 rounded-lg border border-red-100 bg-white hover:bg-red-50 text-red-600 font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" /> Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-400 border-b border-gray-100">
                          <th className="py-3 pr-4">Product</th>
                          <th className="py-3 pr-4">Category</th>
                          <th className="py-3 pr-4">Cut / Weight</th>
                          <th className="py-3 pr-4">Price</th>
                          <th className="py-3 pr-4">Stock</th>
                          <th className="py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {list.map((p) => {
                          const imgSrc =
                            p.image || productImages.get(p.id) || "/images/products/prod-2.jpg";
                          const active = p.isActive !== false;
                          return (
                            <tr key={p.id} className="hover:bg-gray-50/70">
                              <td className="py-3 pr-4">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={imgSrc}
                                    alt={p.name}
                                    className="w-10 h-10 rounded-lg object-cover border border-gray-200 shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <p className="font-bold text-gray-900 truncate max-w-[210px]">
                                      {p.name}
                                    </p>
                                    <p className="text-[11px] text-gray-400 truncate max-w-[210px]">
                                      {p.id}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 pr-4">
                                <p className="font-semibold text-gray-800">{p.category}</p>
                                <p className="text-[11px] text-gray-400">
                                  {p.variantsCount} variant{p.variantsCount === 1 ? "" : "s"}
                                </p>
                              </td>
                              <td className="py-3 pr-4 font-semibold text-gray-700">
                                {p.netWeight}
                              </td>
                              <td className="py-3 pr-4 font-black text-gray-900">
                                ₹{p.basePrice.toLocaleString("en-IN")}
                              </td>
                              <td className="py-3 pr-4">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                    active
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-gray-100 text-gray-600"
                                  }`}
                                >
                                  {active ? "In Stock" : "Inactive"}
                                </span>
                              </td>
                              <td className="py-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(p.id);
                                      setActionMsg(`Copied product ID ${p.id}`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg border border-gray-200 hover:bg-gray-100 text-amber-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Copy className="w-3 h-3" /> Copy
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setProductForm({
                                        productId: p.id,
                                        name: p.name,
                                        category: p.category,
                                        basePrice: String(p.basePrice),
                                        netWeight: p.netWeight,
                                        image: imgSrc,
                                        isActive: active,
                                      });
                                      setProductModalMode("edit");
                                    }}
                                    className="px-2.5 py-1 rounded-lg border border-gray-200 hover:bg-gray-100 text-gray-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" /> Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteProduct(p.id)}
                                    className="px-2.5 py-1 rounded-lg border border-red-100 hover:bg-red-50 text-red-600 font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" /> Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    </div>
                  </>
                );
              })()}

              {/* Add / Edit Product Modal */}
              {productModalMode && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
                  <form
                    onSubmit={handleSaveProduct}
                    className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                      <h4 className="font-black text-base text-gray-900">
                        {productModalMode === "edit" ? "Edit Product" : "Add Product"}
                      </h4>
                      <button
                        type="button"
                        onClick={() => setProductModalMode(null)}
                        className="p-1.5 rounded-full text-gray-400 hover:bg-gray-100 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Product ID</label>
                      <input
                        required
                        disabled={productModalMode === "edit"}
                        value={productForm.productId}
                        onChange={(e) =>
                          setProductForm({ ...productForm, productId: e.target.value })
                        }
                        placeholder="xc-chicken-wings"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 disabled:bg-gray-50"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Product Name</label>
                      <input
                        required
                        value={productForm.name}
                        onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                        placeholder="Fresh Chicken Wings"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">Category</label>
                        <input
                          required
                          value={productForm.category}
                          onChange={(e) =>
                            setProductForm({ ...productForm, category: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-gray-200"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">Cut / Weight</label>
                        <input
                          required
                          value={productForm.netWeight}
                          onChange={(e) =>
                            setProductForm({ ...productForm, netWeight: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-gray-200"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">Price (₹)</label>
                        <input
                          type="number"
                          required
                          min={1}
                          value={productForm.basePrice}
                          onChange={(e) =>
                            setProductForm({ ...productForm, basePrice: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-gray-200"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">Status</label>
                        <select
                          value={productForm.isActive ? "active" : "inactive"}
                          onChange={(e) =>
                            setProductForm({
                              ...productForm,
                              isActive: e.target.value === "active",
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-gray-200"
                        >
                          <option value="active">In Stock</option>
                          <option value="inactive">Inactive</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setProductModalMode(null)}
                        className="px-4 py-2 rounded-xl border border-gray-200 font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-xl bg-[#5B0B1C] text-white font-bold cursor-pointer"
                      >
                        Save Product
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* CUSTOMERS TAB */}
          {activeNav === "customers" && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 space-y-5 shadow-2xs">
              <div>
                <h3 className="font-black text-base text-gray-900">Customers List</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Registered accounts: {customers.length}
                </p>
              </div>

              {(() => {
                const cq = searchQuery.trim().toLowerCase();
                const list = customers.filter(
                  (c) =>
                    !cq ||
                    c.name.toLowerCase().includes(cq) ||
                    c.email.toLowerCase().includes(cq) ||
                    (c.phone || "").toLowerCase().includes(cq)
                );

                if (list.length === 0) {
                  return (
                    <p className="py-12 text-center text-xs text-gray-400">
                      No registered accounts found.
                    </p>
                  );
                }

                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-400 border-b border-gray-100">
                          <th className="py-3 pr-4">Name</th>
                          <th className="py-3 pr-4">Email</th>
                          <th className="py-3 pr-4">Phone</th>
                          <th className="py-3 pr-4">Joined Date</th>
                          <th className="py-3 text-right">Role</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {list.map((c) => (
                          <tr key={c.id} className="hover:bg-gray-50/70">
                            <td className="py-3.5 pr-4 font-bold text-gray-900">{c.name}</td>
                            <td className="py-3.5 pr-4 text-gray-600">{c.email}</td>
                            <td className="py-3.5 pr-4 text-gray-600">{c.phone || "—"}</td>
                            <td className="py-3.5 pr-4 text-gray-500">
                              {new Date(c.createdAt).toLocaleString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </td>
                            <td className="py-3.5 text-right">
                              <select
                                value={c.role}
                                onChange={(e) =>
                                  handleUpdateUserRole(
                                    c.id,
                                    e.target.value as "CUSTOMER" | "VENDOR" | "ADMIN"
                                  )
                                }
                                className="px-3 py-1 rounded-full border border-gray-200 bg-[#F7F8FA] text-xs font-bold text-gray-700 cursor-pointer focus:outline-none focus:border-[#9E1C36]"
                              >
                                <option value="CUSTOMER">Customer</option>
                                <option value="VENDOR">Vendor</option>
                                <option value="ADMIN">Admin</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          )}

          {/* SALES TAB */}
          {activeNav === "sales" && (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
              <h3 className="font-black text-base">Sales Summary</h3>
              <p className="text-2xl font-black text-[#D11243]">
                ₹{metrics.grossSales.toLocaleString("en-IN")}
              </p>
              <p className="text-xs text-gray-500">
                Computed from {metrics.deliveredCount} delivered order(s).
              </p>
            </div>
          )}

          {/* DELIVERY TAB */}
          {activeNav === "delivery" && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
                <h3 className="font-black text-base">Live Delivery &amp; Dispatch Status</h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-gray-50">
                    <p className="text-gray-500">New</p>
                    <p className="text-lg font-black">{metrics.newCount}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-gray-50">
                    <p className="text-gray-500">Preparing</p>
                    <p className="text-lg font-black">{metrics.preparingCount}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-gray-50">
                    <p className="text-gray-500">Ready</p>
                    <p className="text-lg font-black">{metrics.readyCount}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-gray-50">
                    <p className="text-gray-500">Dispatched</p>
                    <p className="text-lg font-black">{metrics.dispatchedCount}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-gray-50">
                    <p className="text-gray-500">Delivered</p>
                    <p className="text-lg font-black">{metrics.deliveredCount}</p>
                  </div>
                </div>
              </div>

              <AdminDeliveryPanel />
            </div>
          )}

          {/* VENDORS TAB */}
          {activeNav === "vendors" && (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
              <h3 className="font-black text-base">
                Vendor Partner Approvals ({vendors.length})
              </h3>
              {vendors.length === 0 ? (
                <p className="py-10 text-center text-xs text-gray-400">
                  No vendors registered yet.
                </p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {vendors.map(({ vendor, store }) => (
                    <div
                      key={vendor.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-gray-900">
                            {store?.storeName || vendor.ownerName}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              vendor.approvalStatus === "APPROVED"
                                ? "bg-emerald-100 text-emerald-800"
                                : vendor.approvalStatus === "PENDING"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-red-100 text-red-800"
                            }`}
                          >
                            {vendor.approvalStatus}
                          </span>
                        </div>
                        <p className="text-gray-500">
                          {vendor.ownerName} • {vendor.email} • FSSAI: {vendor.fssaiLicense}
                        </p>
                        {store && (
                          <p className="text-gray-400">
                            {store.addressLine}, {store.city} • Radius {store.serviceRadiusKm} km
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {vendor.approvalStatus !== "APPROVED" && (
                          <button
                            onClick={() => handleVendorStatus(vendor.id, "APPROVED")}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        {vendor.approvalStatus === "PENDING" && (
                          <button
                            onClick={() => handleVendorStatus(vendor.id, "REJECTED")}
                            className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold cursor-pointer"
                          >
                            Reject
                          </button>
                        )}
                        {vendor.approvalStatus === "APPROVED" && (
                          <button
                            onClick={() => handleVendorStatus(vendor.id, "SUSPENDED")}
                            className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold cursor-pointer"
                          >
                            Suspend
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
