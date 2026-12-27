"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, MapPin, ShieldCheck, Truck, Scale } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useCatalogProducts } from "@/lib/catalog";
import { PRODUCTS } from "@/data/products";
import { CATEGORIES } from "@/data/categories";
import { ProductCard } from "./ProductCard";

export function useStoreCuts() {
  const { products, loading } = useCatalogProducts();
  const cuts = PRODUCTS.flatMap(original => {
    const live = products.find(p => p.id === original.id);
    return live ? [{ ...live, image: original.image, category: original.category }] : [];
  });
  return { cuts, loading };
}

export function StoreBenefits() {
  return <div className="xc-benefits">
    <span><MapPin/>Nearby stores</span>
    <span><Scale/>Choice of packs</span>
    <span><Truck/>Doorstep delivery</span>
  </div>;
}

export function StoreHome() {
  const {cuts} = useStoreCuts();
  const {setIsLocationModalOpen, deliveryLocation} = useCart();
  const router = useRouter();
  const popular = [...cuts].sort((a,b) => b.reviewsCount-a.reviewsCount).slice(0,5);
  return <main className="xc-wrap xc-home">
    <div className="xc-hero">
      <div>
        <b>Fresh chicken from nearby stores</b>
        <h1>Fresh, tender cuts<br/>for every meal</h1>
        <p>From a quick chicken fry to Sunday biryani, find the right cut for your kitchen.</p>
        <Link className="xc-btn" href="/shop">Shop now <ArrowRight size={17}/></Link>
      </div>
      <StoreBenefits/>
    </div>
    <div className="xc-heading" id="cuts-catalog"><h2>Shop by category</h2><Link href="/shop">View all →</Link></div>
    <div className="xc-categories">
      {CATEGORIES.slice(1).map(c=><Link key={c.id} href={"/shop?category="+c.id}>
        <img src={c.image} alt=""/>{c.name}
      </Link>)}
    </div>
    <div className="xc-heading"><h2>Popular cuts</h2><Link href="/shop">View all →</Link></div>
    <div className="xc-cards">{popular.map(p=><ProductCard key={p.id} product={p}/>)}</div>
    <div className="xc-promos">
      <Link href="/shop?category=combos"><div><h2>Chicken combos</h2><p>Pair curry cuts with legs or liver.</p><b>Explore combos →</b></div><img src="/images/products/prod-8.jpg" alt=""/></Link>
      <Link href="/shop?category=boneless-mince"><div><h2>Boneless & mince</h2><p>For stir-fries, kebabs and more.</p><b>Browse cuts →</b></div><img src="/images/products/prod-3.png" alt=""/></Link>
    </div>
    <div className="xc-check">
      <ShieldCheck/><div><h3>Check delivery availability</h3><p>Choose a pin to check nearby stores.</p></div>
      <button className="xc-btn" onClick={()=>setIsLocationModalOpen(true)}>{deliveryLocation?"Change pin":"Set location"}</button>
      <button onClick={()=>router.push("/about")} className="text-sm font-semibold underline">About us</button>
    </div>
  </main>;
}
