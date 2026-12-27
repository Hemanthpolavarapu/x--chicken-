"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  User,
  X,

  MapPin,
  ChevronDown,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { locateCustomer, MAX_AUTO_ACCURACY } from "./customerGps";
import { reverseGeocode } from "@/lib/geolocation";
import { LocationModal } from "./LocationModal";
import "./store.css";

export function Navbar({ hideSearch = false }: { hideSearch?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const shouldHideSearch = hideSearch;
  const {
    searchQuery,
    setSearchQuery,
    isMounted,
    deliveryLocation,
    setDeliveryLocation,

    isLocationModalOpen,
    setIsLocationModalOpen,
  } = useCart();
  const { customer } = useAuth();
  const [currentArea, setCurrentArea] = useState("");

  const [gpsNotice, setGpsNotice] = useState("Locating…");
  const useGps = !deliveryLocation || deliveryLocation.source === "gps";

  useEffect(() => {
    if (!isMounted || isLocationModalOpen) return;
    let generation = 0;
    let cancel: (() => void) | undefined;

    async function refresh() {
      const request = ++generation;
      cancel?.();
      if (document.hidden) return;
      // Let the browser handle permission for guests and signed-in customers alike.
      await Promise.resolve();
      if (request !== generation) return;
      setGpsNotice("Locating…");
      let latest: GeolocationCoordinates | undefined;
      let lookup: ReturnType<typeof reverseGeocode> | undefined;
      const display = async (result: GeolocationCoordinates, final = false) => {
        if (request !== generation) return;
        if (latest !== result) lookup = reverseGeocode(result.latitude, result.longitude);
        latest = result;
        const { latitude: lat, longitude: lng } = result;
        const address = await lookup;
        if (!address || request !== generation || latest !== result) return;
        setGpsNotice("");
        const approximate = result.accuracy > MAX_AUTO_ACCURACY;
        setCurrentArea(approximate ? "Approx. " + address.area : address.addressLine || address.area);
        if (final && useGps && !approximate) {
          setDeliveryLocation({ ...address, lat, lng, source: "gps" });
        }
      };
      cancel = locateCustomer(result => {
        if (request !== generation) return;
        if (typeof result === "string") {
          latest = undefined;
          setCurrentArea("");
          setGpsNotice("Select Location");
          return;
        }
        void display(result, true);
      }, display);
    }
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      generation++;
      cancel?.();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [isMounted, useGps, isLocationModalOpen, customer?.id, setDeliveryLocation]);
  return (
<<<<<<< HEAD
    <header className="xc-top">
      <div className="xc-wrap">
        <div className="xc-line"><Link href="/orders">Track order</Link><Link href="/about#help">Help & support</Link></div>
        <div className="xc-head">
          <Link className="xc-brand" href="/" aria-label="Xchicken home">
            <svg width="38" height="44" viewBox="0 0 42 48" fill="currentColor" aria-hidden>
              <path d="M2 43C4 29 10 20 20 16 12 11 17 3 22 9 21 0 30 0 29 9 35 2 40 10 34 15 38 18 38 21 38 21L42 25 34 26C33 33 28 33 27 27 23 33 26 39 32 43Z"/>
              <circle cx="31" cy="19" r="2" fill="white"/><path fill="white" d="M6 38Q9 26 21 23Q12 30 6 38"/>
            </svg>
            <div>Xchicken<small>Fresh chicken cuts</small></div>
          </Link>
          <button type="button" className="xc-location" title={currentArea || gpsNotice} onClick={()=>setIsLocationModalOpen(true)}>
            <MapPin size={19} className="text-red-700 shrink-0"/>
            <span className="truncate"><small>Current location</small>{currentArea || gpsNotice}</span><ChevronDown size={15} className="shrink-0"/>
          </button>
          {!shouldHideSearch && <form className="xc-search" onSubmit={e=>{
            e.preventDefault();
            router.push("/shop");
          }}>
            <Search size={18}/>
            <input aria-label="Search chicken cuts" placeholder="Search for chicken cuts, dishes or combos" value={searchQuery}
              onChange={e=>{setSearchQuery(e.target.value); if(pathname !== "/shop" && pathname !== "/") router.push("/shop");}}/>
            {searchQuery && <button type="button" aria-label="Clear search" onClick={()=>setSearchQuery("")}><X size={17}/></button>}
          </form>}
          <Link href={customer?"/account":"/login"} className="xc-user flex items-center gap-2 font-semibold text-sm ml-auto" aria-label={customer?"My account":"Sign in"}>
            <User size={21}/><span className="hidden md:block">{customer?"Account":"Sign in"}</span>
          </Link>
          <button className="xc-bag relative" onClick={()=>setIsCartOpen(true)} aria-label="Cart"><ShoppingBag size={23}/>
            <span className="absolute -top-2 -right-2 rounded-full bg-red-700 text-white text-xs min-w-4 px-1">{isMounted?totalItems:0}</span>
          </button>
=======
    <header className="sticky top-0 z-40 bg-white transition-all">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-3">
          {/* Left: Logo + Zomato-style Location Selector + Verified Express 15 min indicator */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <Link href="/" className="flex items-center shrink-0">
              <img
                src="/images/logo.png"
                alt="Logo"
                className="h-10 sm:h-12 w-auto object-contain"
              />
            </Link>

            <button
              type="button"
              onClick={() => {
                setIsFirstVisitPrompt(false);
                setIsLocationModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gray-100/80 hover:bg-[#FFF0F2] border border-gray-200/80 hover:border-[#F9C4CE] text-left min-w-0 max-w-[180px] sm:max-w-[230px] cursor-pointer transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-[#D11243] shrink-0" />
              <span className="text-xs font-bold text-gray-800 truncate">
                {isMounted && deliveryLocation
                  ? deliveryLocation.area || deliveryLocation.addressLine
                  : "Select Location"}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            </button>

            {isMounted && deliveryEligibility.checked && deliveryEligibility.express15MinEligible ? (
              <span className="hidden sm:inline-flex items-center gap-1 bg-[#D11243] text-white font-bold px-2.5 py-1 rounded-full text-[11px] uppercase tracking-wider shrink-0 shadow-sm shadow-[#D11243]/30">
                <Zap className="w-3 h-3 fill-current" /> Express 15-min delivery
              </span>
            ) : isMounted && deliveryEligibility.checked && deliveryEligibility.eligible ? (
              <span className="hidden sm:inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold px-2.5 py-1 rounded-full text-[11px] shrink-0">
                ~{deliveryEligibility.estimatedMins} min delivery
              </span>
            ) : isMounted && deliveryEligibility.checked && deliveryLocation?.lat != null ? (
              <span className="hidden sm:inline-flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200 font-bold px-2.5 py-1 rounded-full text-[11px] shrink-0">
                Outside Express Zone
              </span>
            ) : null}
          </div>

          {/* Right: Search Bar + Account */}
          <div className="flex items-center gap-2.5 sm:gap-3 ml-auto">
            {/* Desktop Search Bar on right side */}
            {!shouldHideSearch && (
              <div className="hidden md:block w-64 lg:w-80">
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    suppressHydrationWarning
                    type="text"
                    placeholder="Search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-9 py-2 rounded-full bg-gray-100/80 focus:bg-white border border-transparent focus:border-[#D11243] text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-3 focus:ring-[#D11243]/15 transition-all"
                  />
                  {searchQuery && (
                    <button
                      suppressHydrationWarning
                      onClick={() => setSearchQuery("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-700 cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Install App Button */}
            <InstallAppButton />

            {/* Account Icon Link (Login / Profile) */}
            <Link
              href={customer ? "/account" : "/login"}
              className="relative w-10 h-10 rounded-xl bg-gray-100/80 hover:bg-[#FFF0F2] text-gray-700 hover:text-[#D11243] border border-gray-200/80 hover:border-[#F9C4CE] flex items-center justify-center transition-all shrink-0"
              aria-label={customer ? "My Account" : "Sign In"}
              title={customer ? `Signed in as ${customer.name}` : "Sign In"}
            >
              <User className="w-5 h-5" />
              {customer && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
              )}
            </Link>
          </div>
>>>>>>> 70a405955cb5169dba1ecdfdb2adcf6e82a29604
        </div>
      </div>
      <nav className="xc-nav" aria-label="Shop">
        {[["Home","/"],["Fresh chicken","/shop"],["Curry cuts","/shop?category=curry-cut"],["Boneless & mince","/shop?category=boneless-mince"],["Combos","/shop?category=combos"]].map(([name,url])=>
          <Link href={url} key={name} onClick={()=>setSearchQuery("")} aria-current={pathname===url?"page":undefined}>{name}</Link>)}
      </nav>
      <LocationModal autoLocate isOpen={isLocationModalOpen} onClose={()=>setIsLocationModalOpen(false)}/>
    </header>
  );
}
