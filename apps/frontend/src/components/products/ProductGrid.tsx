"use client";

import React, { useState, useMemo } from "react";
import { useCart } from "@/context/CartContext";
import { useStoreCuts } from "./Store";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { CATEGORIES } from "@/data/categories";
import { ProductCard } from "./ProductCard";
import { SlidersHorizontal } from "lucide-react";

const FILTER_SECTIONS = [
  {
    key: "chickenType",
    label: "Chicken type",
    options: ["Broiler", "Country"],
  },
  {
    key: "boneType",
    label: "Bone type",
    options: ["Bone-in", "Boneless", "Partly Boneless"],
  },
  {
    key: "cutType",
    label: "Cut type",
    options: ["Curry Cut", "Biryani Cut", "Strips", "Keema / Mince", "Whole"],
  },
  {
    key: "bestFor",
    label: "Best suited for",
    options: ["Biryani", "Curry", "Fry", "Grill", "Kebab", "Soup / Stock"],
  },
  {
    key: "packSize",
    label: "Pack size",
    options: ["Under 500g", "500g – 1 kg", "Above 1 kg"],
  },
];

export function ProductGrid() {
  const { searchQuery, setSearchQuery } = useCart();
  const { cuts: catalogProducts } = useStoreCuts();
  const router = useRouter();
  const params = useSearchParams();
  const selectedCategory = CATEGORIES.find(c=>c.id===params.get("category"))?.id || "all";
  const [sort,setSort] = useState("Popular");
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const [selectedFilters, setSelectedFilters] = useState<Record<string, string[]>>({});

  const filteredProducts = useMemo(() => {
    return catalogProducts.filter((p) => {
      const matchesCategory = selectedCategory === "all" || p.category === selectedCategory;

      const query = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !query ||
        p.name.toLowerCase().includes(query) ||
        p.shortDescription.toLowerCase().includes(query) ||
        (p.hindiName && p.hindiName.includes(query)) ||
        p.idealFor.some((dish) => dish.toLowerCase().includes(query));

      const chickenTypes = selectedFilters.chickenType || [];
      const matchesChickenType =
        chickenTypes.length === 0 || chickenTypes.includes(p.chickenType);

      const boneTypes = selectedFilters.boneType || [];
      const matchesBoneType =
        boneTypes.length === 0 || boneTypes.includes(p.boneType);

      const cutTypes = selectedFilters.cutType || [];
      const matchesCutType =
        cutTypes.length === 0 || cutTypes.includes(p.cutType);

      const bestFors = selectedFilters.bestFor || [];
      const matchesBestFor =
        bestFors.length === 0 ||
        bestFors.some((bf) =>
          p.idealFor.some((ideal) => ideal.toLowerCase().includes(bf.toLowerCase()))
        );

      const packSizes = selectedFilters.packSize || [];
      const matchesPackSize =
        packSizes.length === 0 || packSizes.includes(p.packSizeGroup);

      return (
        matchesCategory &&
        matchesSearch &&
        matchesChickenType &&
        matchesBoneType &&
        matchesCutType &&
        matchesBestFor &&
        matchesPackSize
      );
    }).sort((a, b) => sort==="Popular"? b.reviewsCount - a.reviewsCount : (sort==="Price: low first"?1:-1)*(a.price-b.price));
  }, [catalogProducts, selectedCategory, searchQuery, selectedFilters, sort]);

  const activeCategoryName =
    CATEGORIES.find((c) => c.id === selectedCategory)?.name || "All Fresh Cuts";

  const totalActiveFilters = Object.values(selectedFilters).flat().length;

  const toggleFilter = (section: string, value: string) => {
    setSelectedFilters((prev) => {
      const existing = prev[section] || [];
      return {
        ...prev,
        [section]: existing.includes(value)
          ? existing.filter((v) => v !== value)
          : [...existing, value],
      };
    });
  };

  const clearFilters = () => setSelectedFilters({});

  function reset() {
    setSearchQuery("");
    clearFilters();
    router.replace("/shop");
  }
  return <div className="xc-wrap">
    <div className="xc-crumb"><Link href="/">Home</Link> / Fresh chicken</div>
    <div className="xc-shop" id="cuts-catalog">
      <button className="xc-outline mb-3 md:hidden" aria-expanded={isFilterOpen} onClick={()=>setIsFilterOpen(!isFilterOpen)}>
        <SlidersHorizontal size={16} className="inline mr-2"/>Filters ({totalActiveFilters})
      </button>
      <aside className={isFilterOpen?"xc-filters open":"xc-filters"}>
        <div className="flex justify-between"><b>Filters</b><button onClick={reset} className="text-sm text-red-700">Reset</button></div>
        <fieldset><legend>Categories</legend>
          {CATEGORIES.map(c=><label key={c.id}>
            <input type="radio" name="category" checked={selectedCategory===c.id} onChange={()=>router.replace("/shop?category="+c.id,{scroll:false})}/>
            {c.name} <span className="ml-auto text-xs">({catalogProducts.filter(p=>c.id==="all"||p.category===c.id).length})</span>
          </label>)}
        </fieldset>
        {FILTER_SECTIONS.map(section=><fieldset key={section.key}><legend>{section.label}</legend>
          {section.options.map(value=><label key={value}><input type="checkbox" checked={selectedFilters[section.key]?.includes(value)??false} onChange={()=>toggleFilter(section.key,value)}/>{value}</label>)}
        </fieldset>)}
        <button className="xc-btn md:!hidden mt-3" onClick={()=>setIsFilterOpen(false)}>View {filteredProducts.length} cuts</button>
      </aside>
      <main>
        <div className="flex items-end justify-between gap-3 flex-wrap mb-5">
          <div><h1 className="text-2xl md:text-3xl tracking-tight font-bold break-words">{searchQuery ? "Results for “"+searchQuery+"”" : selectedCategory==="all"?"Fresh chicken":activeCategoryName}</h1>
          <p className="text-sm text-gray-600" aria-live="polite">{filteredProducts.length} products</p></div>
          <label className="text-sm">Sort by <select className="ml-1 border border-gray-200 rounded-md p-2" value={sort} onChange={e=>setSort(e.target.value)}>
            <option>Popular</option><option>Price: low first</option><option>Price: high first</option>
          </select></label>
        </div>
        <div className="xc-cards">{filteredProducts.map(p=><ProductCard key={p.id} product={p}/>)}</div>
        {!filteredProducts.length && <div className="py-12 space-y-4"><h2>No matching cuts</h2><button className="xc-btn" onClick={reset}>Clear filters and search</button></div>}
      </main>
    </div>
  </div>;
}
