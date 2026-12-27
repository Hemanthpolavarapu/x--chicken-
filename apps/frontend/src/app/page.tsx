"use client";
import { useCart } from "@/context/CartContext";
import { Suspense } from "react";
import { ProductGrid } from "@/components/products/ProductGrid";
import { Navbar } from "@/components/header/Navbar";
import { StoreHome } from "@/components/products/Store";
import { Footer } from "@/components/footer/Footer";
import { BottomMobileNav } from "@/components/navigation/BottomMobileNav";
import { MobileFloatingCart } from "@/components/cart/MobileFloatingCart";

export default function HomePage() {
  const {searchQuery} = useCart();
  return <div className="xc-store">
    <Navbar/>{searchQuery ? <Suspense><ProductGrid/></Suspense> : <StoreHome/>}<Footer/><MobileFloatingCart/><BottomMobileNav/>
  </div>;
}
