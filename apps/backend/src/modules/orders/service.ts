import type {
  CreateOrderInput,
  DeliveryAssignmentStatus,
  DeliverySlotDTO,
  OrderDTO,
  OrderItemDTO,
  VendorOrderDTO,
} from "@x-chicken/shared";
import { getCollection } from "@/database/client";
import {
  OrderDocument,
  PHASE3_COLLECTIONS,
  ProductDocument,
} from "@/database/phase3Collections";
import { ApiError } from "@/lib/apiResponse";
import { LRUCache } from "@/lib/cache";
import { ensureCanonicalProductsSeeded } from "@/modules/catalog/productsCatalog";

const productLookupCache = new LRUCache<string, ProductDocument>(200, 60_000);

export const FREE_DELIVERY_THRESHOLD = 299;
export const STANDARD_DELIVERY_FEE = 29;

const SLOT_START_HOUR_MAP: Record<string, number> = {
  "6AM - 8AM": 6,
  "8AM - 10AM": 8,
  "10AM - 12PM": 10,
  "12PM - 2PM": 12,
  "2PM - 4PM": 14,
  "3PM - 5PM": 15,
  "5PM - 7PM": 17,
  "7PM - 9PM": 19,
  "8PM - 10PM": 20,
};

export function computeScheduledDispatchAt(deliverySlot?: DeliverySlotDTO): Date | undefined {
  if (!deliverySlot || deliverySlot.mode !== "LATER" || !deliverySlot.date || !deliverySlot.timeSlot) {
    return undefined;
  }
  const startHour = SLOT_START_HOUR_MAP[deliverySlot.timeSlot.trim()];
  if (startHour === undefined) return undefined;
  const hh = String(startHour).padStart(2, "0");
  const parsed = new Date(`${deliverySlot.date.trim()}T${hh}:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed;
}

export function toOrderDTO(doc: OrderDocument): OrderDTO {
  return {
    id: doc._id!.toHexString(),
    orderNumber: doc.orderNumber,
    customerId: doc.customerId.toHexString(),
    customerName: doc.customerName,
    customerPhone: doc.customerPhone,
    vendorId: doc.vendorId?.toHexString(),
    storeId: doc.storeId?.toHexString(),
    storeName: doc.storeName,
    partnerId: doc.partnerId?.toHexString(),
    partnerName: doc.partnerName,
    deliveryDispatchStatus: doc.deliveryDispatchStatus,
    status: doc.status,
    dispatchStatus: doc.dispatchStatus,
    items: doc.items,
    subtotal: doc.subtotal,
    deliveryFee: doc.deliveryFee,
    discount: doc.discount,
    promoCode: doc.promoCode,
    totalAmount: doc.totalAmount,
    paymentMethod: doc.paymentMethod,
    deliveryAddress: {
      label: doc.deliveryAddress.label,
      recipientName: doc.deliveryAddress.recipientName,
      phone: doc.deliveryAddress.phone,
      addressLine: doc.deliveryAddress.addressLine,
      landmark: doc.deliveryAddress.landmark,
      city: doc.deliveryAddress.city,
      pincode: doc.deliveryAddress.pincode,
      coordinates: {
        lat: doc.deliveryAddress.location.coordinates[1],
        lng: doc.deliveryAddress.location.coordinates[0],
      },
    },
    customerNotes: doc.customerNotes,
    deliverySlot: doc.deliverySlot,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function toVendorOrderDTO(
  doc: OrderDocument,
  partnerAssignmentStatus?: DeliveryAssignmentStatus
): VendorOrderDTO {
  return {
    id: doc._id!.toHexString(),
    orderNumber: doc.orderNumber,
    vendorId: doc.vendorId?.toHexString(),
    storeId: doc.storeId?.toHexString(),
    storeName: doc.storeName,
    storeH3CellId: doc.storeH3CellId,
    partnerId: doc.partnerId?.toHexString(),
    partnerName: doc.partnerName,
    partnerPhone: doc.partnerPhone,
    ...(partnerAssignmentStatus ? { partnerAssignmentStatus } : {}),
    vendorPickupVerified: Boolean(doc.vendorPickupVerified),
    vendorPickupVerifiedAt: doc.vendorPickupVerifiedAt?.toISOString(),
    deliveryDispatchStatus: doc.deliveryDispatchStatus,
    status: doc.status,
    dispatchStatus: doc.dispatchStatus,
    items: doc.items,
    subtotal: doc.subtotal,
    totalAmount: doc.totalAmount,
    deliverySlot: doc.deliverySlot,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function calculateOrderPricing(input: CreateOrderInput): Promise<{
  items: OrderItemDTO[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  promoCode?: string;
  totalAmount: number;
}> {
  await ensureCanonicalProductsSeeded();
  const productIds = Array.from(new Set(input.items.map((i) => i.productId)));
  const productMap = new Map<string, ProductDocument>();
  const missingIds: string[] = [];

  for (const pid of productIds) {
    const cached = productLookupCache.get(pid);
    if (cached) productMap.set(pid, cached);
    else missingIds.push(pid);
  }

  if (missingIds.length > 0) {
    const productCol = await getCollection<ProductDocument>(PHASE3_COLLECTIONS.PRODUCTS);
    const fetched = await productCol
      .find({ productId: { $in: missingIds }, isActive: true })
      .toArray();
    for (const p of fetched) {
      productLookupCache.set(p.productId, p);
      productMap.set(p.productId, p);
    }
  }

  const resolvedItems: OrderItemDTO[] = [];
  let subtotal = 0;

  for (const item of input.items) {
    const product = productMap.get(item.productId);
    if (!product) {
      throw new ApiError("BAD_REQUEST", `Product '${item.productId}' is unavailable.`, 400);
    }
    const matchedVariant =
      product.variants.find((v) => v.id === item.variantId) || product.variants[0];
    const unitPrice = matchedVariant ? matchedVariant.price : product.basePrice;
    const variantId = matchedVariant ? matchedVariant.id : "default";
    const variantLabel = matchedVariant ? matchedVariant.label : product.netWeight;
    const lineTotal = unitPrice * item.quantity;
    subtotal += lineTotal;

    resolvedItems.push({
      productId: product.productId,
      variantId,
      name: product.name,
      variantLabel,
      quantity: item.quantity,
      unitPrice,
      lineTotal,
      cutPreference: item.cutPreference,
    });
  }

  const deliveryFee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : STANDARD_DELIVERY_FEE;
  const normalizedPromo = input.promoCode?.trim().toUpperCase();
  let discount = 0;
  let appliedPromo: string | undefined;

  if (normalizedPromo === "EXPRESS50") {
    if (subtotal < 200) {
      throw new ApiError("BAD_REQUEST", "Cart subtotal must be at least ₹200 for EXPRESS50.", 400);
    }
    discount = 50;
    appliedPromo = "EXPRESS50";
  } else if (normalizedPromo === "FRESH10") {
    discount = Math.round(subtotal * 0.1);
    appliedPromo = "FRESH10";
  } else if (normalizedPromo) {
    throw new ApiError("BAD_REQUEST", "Invalid promo code.", 400);
  }

  const totalAmount = Math.max(0, subtotal + deliveryFee - discount);
  return {
    items: resolvedItems,
    subtotal,
    deliveryFee,
    discount,
    promoCode: appliedPromo,
    totalAmount,
  };
}
