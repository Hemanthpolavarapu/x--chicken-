"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/apiClient";
import { PRODUCTS } from "@/data/products";
import type { ChickenCategory, Product, ProductVariant } from "@/types";

export interface BackendCatalogProduct {
  id: string;
  name: string;
  category: string;
  image: string;
  basePrice: number;
  netWeight: string;
  variants?: Array<{
    id: string;
    label: string;
    netWeight: string;
    price: number;
    originalPrice: number;
  }>;
  isActive: boolean;
}

const VALID_CATEGORIES = new Set<Exclude<ChickenCategory, "all">>([
  "curry-cut",
  "boneless-mince",
  "speciality-cuts",
  "offals",
  "combos",
]);

function normalizeCategory(raw: string): Exclude<ChickenCategory, "all"> {
  const lower = raw.trim().toLowerCase();
  if (VALID_CATEGORIES.has(lower as Exclude<ChickenCategory, "all">)) {
    return lower as Exclude<ChickenCategory, "all">;
  }
  if (lower.includes("boneless") || lower.includes("mince") || lower.includes("keema")) {
    return "boneless-mince";
  }
  if (lower.includes("special") || lower.includes("lollipop") || lower.includes("wing") || lower.includes("leg") || lower.includes("drumstick") || lower.includes("tangdi")) {
    return "speciality-cuts";
  }
  if (lower.includes("offal") || lower.includes("liver") || lower.includes("gizzard")) {
    return "offals";
  }
  if (lower.includes("combo")) {
    return "combos";
  }
  return "curry-cut";
}

function inferPackSizeGroup(netWeight: string): Product["packSizeGroup"] {
  const lower = netWeight.toLowerCase();
  if (lower.includes("kg")) {
    const num = parseFloat(lower);
    if (!Number.isNaN(num) && num > 1) return "Above 1 kg";
    return "500g – 1 kg";
  }
  const grams = parseFloat(lower);
  if (!Number.isNaN(grams) && grams < 500) return "Under 500g";
  return "500g – 1 kg";
}

export function mapBackendProductsToCatalog(backendProducts: BackendCatalogProduct[]): Product[] {
  const staticById = new Map(PRODUCTS.map((p) => [p.id, p]));

  return backendProducts
    .filter((bp) => bp.isActive !== false)
    .map((bp) => {
      const existing = staticById.get(bp.id);
      const category = normalizeCategory(bp.category);
      const originalPrice = Math.round(bp.basePrice * 1.15);
      const discountPercentage =
        originalPrice > bp.basePrice
          ? Math.round(((originalPrice - bp.basePrice) / originalPrice) * 100)
          : 0;

      const mappedVariants: ProductVariant[] =
        bp.variants && bp.variants.length > 0
          ? bp.variants.map((v, idx) => {
              const existingVariant = existing?.variants?.[idx];
              const orig = v.originalPrice || Math.round(v.price * 1.15);
              const disc = orig > v.price ? Math.round(((orig - v.price) / orig) * 100) : 0;
              return {
                id: v.id,
                label: v.label,
                netWeight: v.netWeight,
                grossWeight: existingVariant?.grossWeight || v.netWeight,
                pieces: existingVariant?.pieces || "Fresh Cut Pack",
                serves: existingVariant?.serves || "Serves 2–3",
                price: v.price,
                originalPrice: orig,
                discountPercentage: disc,
              };
            })
          : [
              {
                id: bp.netWeight.replace(/\s+/g, "").toLowerCase() || "default",
                label: bp.netWeight,
                netWeight: bp.netWeight,
                grossWeight: bp.netWeight,
                pieces: "Fresh Cut Pack",
                serves: "Serves 2–3",
                price: bp.basePrice,
                originalPrice,
                discountPercentage,
              },
            ];

      if (existing) {
        return {
          ...existing,
          name: bp.name,
          category,
          image: bp.image || existing.image,
          price: bp.basePrice,
          originalPrice,
          discountPercentage,
          netWeight: bp.netWeight,
          inStock: bp.isActive,
          variants: mappedVariants,
        };
      }

      return {
        id: bp.id,
        name: bp.name,
        category,
        shortDescription: `100% fresh, cut-to-order ${bp.name} (${bp.netWeight}) with zero frozen storage.`,
        fullDescription: `Prepared fresh at your nearest X-Chicken store hub upon order. ${bp.name} is chilled between 0°C–4°C and never blast-frozen, ensuring tender texture and natural juiciness.`,
        price: bp.basePrice,
        originalPrice,
        discountPercentage,
        netWeight: bp.netWeight,
        grossWeight: bp.netWeight,
        pieces: "Fresh Store Cut",
        serves: "Serves 2–3",
        rating: 4.8,
        reviewsCount: 120,
        badge: "Store Special",
        image: bp.image || "/images/products/prod-2.jpg",
        inStock: bp.isActive,
        idealFor: ["Curry", "Fry", "Biryani"],
        freshnessBatch: "Morning Farm Batch",
        temperatureAtStore: "0°C – 4°C",
        variants: mappedVariants,
        chickenType: "Broiler",
        boneType: category === "boneless-mince" ? "Boneless" : "Bone-in",
        cutType: category === "boneless-mince" ? "Keema / Mince" : "Curry Cut",
        packSizeGroup: inferPackSizeGroup(bp.netWeight),
      };
    });
}

let cachedCatalog: Product[] | null = null;

export function useCatalogProducts() {
  const [products, setProducts] = useState<Product[]>(() => cachedCatalog ?? PRODUCTS);
  const [loading, setLoading] = useState<boolean>(!cachedCatalog);

  useEffect(() => {
    let active = true;
    apiRequest<{ products: BackendCatalogProduct[] }>("/api/v1/products")
      .then((res) => {
        if (!active) return;
        if (Array.isArray(res.products) && res.products.length > 0) {
          const mapped = mapBackendProductsToCatalog(res.products);
          cachedCatalog = mapped;
          setProducts(mapped);
        }
      })
      .catch(() => {
        // Fallback to bundled catalog if backend is unavailable
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { products, loading };
}
