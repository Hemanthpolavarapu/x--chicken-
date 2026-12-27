"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  ShoppingBag,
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
    totalItems,
    setIsCartOpen,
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
