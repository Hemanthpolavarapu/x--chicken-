import { Suspense } from "react";
import { Navbar } from "@/components/header/Navbar";
import { ProductGrid } from "@/components/products/ProductGrid";
import { Footer } from "@/components/footer/Footer";
import { BottomMobileNav } from "@/components/navigation/BottomMobileNav";
import { MobileFloatingCart } from "@/components/cart/MobileFloatingCart";

export default function Shop() {
  return <div className="xc-store">
    <Navbar/>
    <Suspense fallback={<p className="xc-wrap">Loading cuts…</p>}><ProductGrid/></Suspense>
    <Footer/><MobileFloatingCart/><BottomMobileNav/>
  </div>;
}
