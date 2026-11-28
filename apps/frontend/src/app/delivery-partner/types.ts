export interface DeliveryOrder {
  id: string;
  orderNumber: string;
  storeName: string;
  storeAddress: string;
  storePhone: string;
  customerName: string;
  customerAddress: string;
  customerPhone: string;
  distanceKm: number;
  items: {
    name: string;
    quantity: number;
    cutPreference?: string;
  }[];
  totalAmount: number;
  paymentMethod: "COD" | "ONLINE_PAID";
  deliveryFee: number;
  tip?: number;
  status: "ASSIGNED" | "PICKED_UP" | "OUT_FOR_DELIVERY" | "DELIVERED";
  placedAt: string;
  estimatedDeliveryMins: number;
}

export interface PartnerEarnings {
  todayEarnings: number;
  todayDeliveries: number;
  walletBalance: number;
  lastOrderEarnings: {
    amount: number;
    orderType: string;
    completedAt: string;
    orderNumber: string;
  };
  weeklyEarnings: number;
  monthlyEarnings: number;
}

export interface PartnerIncentive {
  id: string;
  title: string;
  category: "daily" | "weekly" | "monthly";
  targetCount: number;
  completedCount: number;
  rewardAmount: number;
  expiresIn: string;
  isCompleted: boolean;
  conditions: string[];
}

export interface PartnerProfile {
  id: string;
  name: string;
  phone: string;
  avatarUrl?: string;
  rating: number;
  tier: "Standard" | "Silver" | "Gold" | "Super Partner";
  totalDeliveries: number;
  vehicleType: string;
  vehicleNumber: string;
  joiningDate: string;
  hubName: string;
}

export interface RateCardTier {
  title: string;
  rate: string;
  description: string;
  iconName: string;
}
