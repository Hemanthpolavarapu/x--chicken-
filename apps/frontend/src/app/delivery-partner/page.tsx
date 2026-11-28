"use client";

import React, { useState, useEffect, useCallback } from "react";
import { DeliveryHeader } from "./components/DeliveryHeader";
import { EarningsCollapsible } from "./components/EarningsCollapsible";
import { PartnerGreeting } from "./components/PartnerGreeting";
import { BottomNav } from "./components/BottomNav";
import { SideMenuDrawer } from "./components/SideMenuDrawer";
import { EarningsView } from "./components/EarningsView";
import { IncentivesView } from "./components/IncentivesView";
import { OrdersView } from "./components/OrdersView";
import { RateCardModal } from "./components/RateCardModal";
import { NotificationsModal, type PartnerNotification } from "./components/NotificationsModal";
import { HelpModal } from "./components/HelpModal";
import { ProfileModal } from "./components/ProfileModal";
import { TransferModal } from "./components/TransferModal";
import { OrderHistoryModal } from "./components/OrderHistoryModal";
import type { DeliveryOrder, PartnerEarnings, PartnerIncentive, PartnerProfile } from "./types";
import { Smartphone, Monitor } from "lucide-react";

export default function DeliveryPartnerApp() {
  // Navigation View State
  const [currentView, setCurrentView] = useState<"home" | "orders" | "earnings" | "incentives">("home");

  // Modal / Drawer States
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isRateCardOpen, setIsRateCardOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [isOrderHistoryOpen, setIsOrderHistoryOpen] = useState(false);

  // Desktop Device Frame View Mode
  const [isDesktopFrameMode, setIsDesktopFrameMode] = useState(true);

  // Partner Profile State
  const [profile, setProfile] = useState<PartnerProfile>({
    id: "dp-10294",
    name: "POLAVARAPU",
    phone: "+91 98765 43210",
    rating: 4.9,
    tier: "Super Partner",
    totalDeliveries: 428,
    vehicleType: "Hero Splendor Plus",
    vehicleNumber: "TS 09 EZ 4821",
    joiningDate: "Oct 2025",
    hubName: "Madhapur Fresh Hub",
  });

  // Duty Status (Persisted)
  const [isOnDuty, setIsOnDuty] = useState(false);

  useEffect(() => {
    const savedDuty = localStorage.getItem("xc_partner_on_duty");
    if (savedDuty !== null) {
      setIsOnDuty(savedDuty === "true");
    }
  }, []);

  const handleToggleDuty = useCallback(() => {
    setIsOnDuty((prev) => {
      const next = !prev;
      localStorage.setItem("xc_partner_on_duty", String(next));
      return next;
    });
  }, []);

  // Earnings State
  const [earnings, setEarnings] = useState<PartnerEarnings>({
    todayEarnings: 0,
    todayDeliveries: 0,
    walletBalance: 450,
    lastOrderEarnings: {
      amount: 33,
      orderType: "Express Delivery",
      completedAt: "Nov 27, 2026",
      orderNumber: "XC-8219",
    },
    weeklyEarnings: 2850,
    monthlyEarnings: 14200,
  });

  // Incentives State
  const [incentives, setIncentives] = useState<PartnerIncentive[]>([
    {
      id: "inc-1",
      title: "Daily Express Rush",
      category: "daily",
      targetCount: 8,
      completedCount: 5,
      rewardAmount: 150,
      expiresIn: "Today, 11:59 PM",
      isCompleted: false,
      conditions: [
        "Complete 8 express chicken deliveries within today",
        "Maintain 95%+ order acceptance rate",
        "Zero customer complaints or transit hygiene issues",
      ],
    },
    {
      id: "inc-2",
      title: "Weekend Fresh Peak Bonus",
      category: "weekly",
      targetCount: 25,
      completedCount: 16,
      rewardAmount: 600,
      expiresIn: "Sunday, 11:59 PM",
      isCompleted: false,
      conditions: [
        "Complete 25 orders between Friday 5 PM and Sunday night",
        "At least 10 orders completed during dinner rush (6:30 PM - 9:30 PM)",
      ],
    },
    {
      id: "inc-3",
      title: "Monthly Star Partner Milestone",
      category: "monthly",
      targetCount: 100,
      completedCount: 68,
      rewardAmount: 2500,
      expiresIn: "Nov 30, 2026",
      isCompleted: false,
      conditions: [
        "Deliver 100 fresh cut orders within the calendar month",
        "Maintain minimum 4.8 customer hygiene & speed rating",
      ],
    },
  ]);

  // Notifications
  const [notifications, setNotifications] = useState<PartnerNotification[]>([
    {
      id: "notif-1",
      title: "Dinner Peak Rush Activated!",
      message: "+₹15 surge per delivery enabled across Madhapur & Hitec City hubs.",
      time: "10m ago",
      isRead: false,
      type: "system",
    },
    {
      id: "notif-2",
      title: "Daily Target Progress",
      message: "You have completed 5 of 8 deliveries. 3 more to unlock ₹150 reward!",
      time: "1h ago",
      isRead: false,
      type: "incentive",
    },
    {
      id: "notif-3",
      title: "Bank Settlement Successful",
      message: "₹850 was transferred to your HDFC account. Reference: UTR9028124.",
      time: "Yesterday",
      isRead: true,
      type: "order",
    },
  ]);

  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  // Orders State
  const [orders, setOrders] = useState<DeliveryOrder[]>([
    {
      id: "ord-101",
      orderNumber: "XC-9428",
      storeName: "X-Chicken Madhapur Express Store",
      storeAddress: "Plot 42, Hitec City Main Rd, Madhapur, Hyderabad",
      storePhone: "+91 91234 56789",
      customerName: "Srinivas Rao",
      customerAddress: "Flat 402, Sai Residency, Ayyappa Society, Madhapur",
      customerPhone: "+91 98480 12345",
      distanceKm: 1.4,
      items: [
        { name: "Fresh Chicken Curry Cut (Skinless)", quantity: 1, cutPreference: "Medium Cut" },
        { name: "Chicken Boneless Breast", quantity: 1, cutPreference: "Whole Fillet" },
      ],
      totalAmount: 430,
      paymentMethod: "ONLINE_PAID",
      deliveryFee: 35,
      tip: 20,
      status: "ASSIGNED",
      placedAt: "Just now",
      estimatedDeliveryMins: 14,
    },
  ]);

  const [completedOrders, setCompletedOrders] = useState<DeliveryOrder[]>([
    {
      id: "ord-99",
      orderNumber: "XC-9420",
      storeName: "X-Chicken Madhapur Express Store",
      storeAddress: "Plot 42, Hitec City Main Rd, Madhapur",
      storePhone: "+91 91234 56789",
      customerName: "Ananya Reddy",
      customerAddress: "Villa 12, Rainbow Meadows, Kondapur",
      customerPhone: "+91 98480 99999",
      distanceKm: 2.1,
      items: [{ name: "Biryani Cut Chicken (With Skin)", quantity: 1, cutPreference: "Large Cut" }],
      totalAmount: 310,
      paymentMethod: "COD",
      deliveryFee: 33,
      tip: 0,
      status: "DELIVERED",
      placedAt: "Today, 8:45 PM",
      estimatedDeliveryMins: 12,
    },
  ]);

  // Order status advancement
  const handleUpdateOrderStatus = (orderId: string, nextStatus: DeliveryOrder["status"]) => {
    if (nextStatus === "DELIVERED") {
      const deliveredOrder = orders.find((o) => o.id === orderId);
      if (deliveredOrder) {
        const earningToAdd = deliveredOrder.deliveryFee + (deliveredOrder.tip || 0);

        setOrders((prev) => prev.filter((o) => o.id !== orderId));
        setCompletedOrders((prev) => [
          { ...deliveredOrder, status: "DELIVERED", placedAt: "Just now" },
          ...prev,
        ]);

        // Update partner earnings
        setEarnings((prev) => ({
          ...prev,
          todayEarnings: prev.todayEarnings + earningToAdd,
          todayDeliveries: prev.todayDeliveries + 1,
          walletBalance: prev.walletBalance + earningToAdd,
          lastOrderEarnings: {
            amount: earningToAdd,
            orderType: "Express Delivery",
            completedAt: "Just now",
            orderNumber: deliveredOrder.orderNumber,
          },
        }));

        // Advance incentives
        setIncentives((prev) =>
          prev.map((inc) => {
            const nextCompleted = inc.completedCount + 1;
            return {
              ...inc,
              completedCount: nextCompleted,
              isCompleted: nextCompleted >= inc.targetCount,
            };
          })
        );
      }
    } else {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
      );
    }
  };

  // Bank Transfer handler
  const handleConfirmTransfer = async (amount: number) => {
    await new Promise((res) => setTimeout(res, 800));
    setEarnings((prev) => ({
      ...prev,
      walletBalance: Math.max(0, prev.walletBalance - amount),
    }));
  };

  return (
    <div className="min-h-screen bg-[#E5E7EB] flex flex-col items-center justify-start md:py-6 font-sans antialiased text-[#1C1E21] selection:bg-[#D11243] selection:text-white">
      {/* Desktop Responsive Toolbar */}
      <div className="hidden md:flex items-center justify-between w-full max-w-md mb-2 px-2 text-xs text-gray-600">
        <span className="font-bold flex items-center gap-1.5 text-gray-800">
          <span className="w-2.5 h-2.5 rounded-full bg-[#D11243]" />
          X-Chicken Delivery Partner
        </span>
        <button
          type="button"
          onClick={() => setIsDesktopFrameMode(!isDesktopFrameMode)}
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
              <span>Mobile Phone Frame</span>
            </>
          )}
        </button>
      </div>

      {/* Main Mobile App Container */}
      <div
        className={`w-full bg-[#F8F9FB] transition-all duration-300 relative ${
          isDesktopFrameMode
            ? "max-w-[420px] md:min-h-[860px] md:rounded-[40px] md:shadow-2xl md:border-[8px] md:border-[#1E293B] overflow-hidden"
            : "max-w-xl min-h-screen shadow-lg"
        }`}
      >
        {/* Render Views */}
        {currentView === "earnings" ? (
          <EarningsView
            earnings={earnings}
            onBack={() => setCurrentView("home")}
            onOpenHelp={() => setIsHelpOpen(true)}
            onOpenRateCard={() => setIsRateCardOpen(true)}
            onOpenTransferModal={() => setIsTransferOpen(true)}
            onOpenOrderHistory={() => setIsOrderHistoryOpen(true)}
          />
        ) : currentView === "incentives" ? (
          <IncentivesView
            incentives={incentives}
            onBack={() => setCurrentView("home")}
            onOpenHelp={() => setIsHelpOpen(true)}
          />
        ) : currentView === "orders" ? (
          <>
            <DeliveryHeader
              isOnDuty={isOnDuty}
              onToggleDuty={handleToggleDuty}
              onOpenMenu={() => setIsDrawerOpen(true)}
              onOpenNotifications={() => setIsNotificationsOpen(true)}
              unreadNotificationsCount={unreadNotificationsCount}
            />
            <OrdersView
              orders={orders}
              completedOrders={completedOrders}
              onUpdateOrderStatus={handleUpdateOrderStatus}
              onCallCustomer={(phone) => alert(`Dialing customer: ${phone}`)}
              onNavigateStore={(addr) => alert(`Opening navigation to: ${addr}`)}
              isOnDuty={isOnDuty}
              onGoOnDuty={() => setIsOnDuty(true)}
            />
            <BottomNav
              activeTab="orders"
              onTabChange={(tab) => setCurrentView(tab)}
              activeOrdersCount={orders.length}
            />
          </>
        ) : (
          /* Home Screen */
          <div className="flex flex-col min-h-screen pb-24">
            {/* Top Navigation Bar (Hamburger, ON/OFF Duty Toggle, Location Pin, Bell) */}
            <DeliveryHeader
              isOnDuty={isOnDuty}
              onToggleDuty={handleToggleDuty}
              onOpenMenu={() => setIsDrawerOpen(true)}
              onOpenNotifications={() => setIsNotificationsOpen(true)}
              unreadNotificationsCount={unreadNotificationsCount}
              currentHub={profile.hubName}
            />

            {/* Collapsible Today's Earnings Panel */}
            <EarningsCollapsible
              earnings={earnings}
              onOpenRateCard={() => setIsRateCardOpen(true)}
              onNavigateEarnings={() => setCurrentView("earnings")}
            />

            {/* Personalised Greeting Section */}
            <PartnerGreeting
              partnerName={profile.name}
              isOnDuty={isOnDuty}
              onGoOnDuty={() => setIsOnDuty(true)}
              activeOrdersCount={orders.length}
            />

            {/* Fixed Mobile Bottom Navigation */}
            <BottomNav
              activeTab="home"
              onTabChange={(tab) => setCurrentView(tab)}
              activeOrdersCount={orders.length}
            />
          </div>
        )}

        {/* Side Menu Drawer */}
        <SideMenuDrawer
          isOpen={isDrawerOpen}
          onClose={() => setIsDrawerOpen(false)}
          profile={profile}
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
            alert("Signed out of Delivery Partner app.");
          }}
        />

        {/* Modals & Bottom Sheets */}
        <RateCardModal
          isOpen={isRateCardOpen}
          onClose={() => setIsRateCardOpen(false)}
        />

        <NotificationsModal
          isOpen={isNotificationsOpen}
          onClose={() => setIsNotificationsOpen(false)}
          notifications={notifications}
          onMarkAllAsRead={handleMarkAllNotificationsRead}
        />

        <HelpModal
          isOpen={isHelpOpen}
          onClose={() => setIsHelpOpen(false)}
        />

        <ProfileModal
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          profile={profile}
        />

        <TransferModal
          isOpen={isTransferOpen}
          onClose={() => setIsTransferOpen(false)}
          walletBalance={earnings.walletBalance}
          onConfirmTransfer={handleConfirmTransfer}
        />

        <OrderHistoryModal
          isOpen={isOrderHistoryOpen}
          onClose={() => setIsOrderHistoryOpen(false)}
          completedOrders={completedOrders}
        />
      </div>
    </div>
  );
}
