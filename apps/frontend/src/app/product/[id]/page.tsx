"use client";

import {useState} from "react";
import Link from "next/link";
import {useParams} from "next/navigation";
import { Navbar } from "@/components/header/Navbar";
import { Footer } from "@/components/footer/Footer";
import { BottomMobileNav } from "@/components/navigation/BottomMobileNav";
import { MobileFloatingCart } from "@/components/cart/MobileFloatingCart";
import { PackPicker, ProductCard } from "@/components/products/ProductCard";
import { StoreBenefits, useStoreCuts } from "@/components/products/Store";
import { CATEGORIES } from "@/data/categories";

export default function ProductDetailPage() {
  const {id} = useParams();
  const {cuts,loading} = useStoreCuts();
  const product = cuts.find(p=>p.id===id);
  const [tab,setTab] = useState(0);
  if(!product) return <div className="xc-store"><Navbar/><main className="xc-wrap py-12"><h2>{loading?"Loading cut…":"This cut is unavailable"}</h2><Link href="/shop">View all cuts →</Link></main></div>;
  const related = cuts.filter(p=>p.id!==id).sort((a,b)=>Number(b.category===product.category)-Number(a.category===product.category));
  return <div className="xc-store"><Navbar/>
    <main className="xc-wrap pb-10">
      <nav className="xc-crumb"><Link href="/">Home</Link> / <Link href="/shop">Shop</Link> / <Link href={"/shop?category="+product.category}>{CATEGORIES.find(c=>c.id===product.category)?.name}</Link></nav>
      <section className="xc-detail">
        <img src={product.image} alt={product.name}/>
        <div>
          <h1>{product.name}</h1><p>{product.shortDescription}</p>
          <PackPicker key={product.id} product={product} detailed/>
        </div>
      </section>
      <StoreBenefits/>
      <div className="xc-tabs">{["Description","Cut details","Best for"].map((name,index)=>
        <button key={name} aria-pressed={index===tab} onClick={()=>setTab(index)}>{name}</button>)}</div>
      <p className="xc-tabtext">{[product.fullDescription,[product.chickenType,product.boneType,product.cutType].join(" · "),product.idealFor.join(" · ")][tab]}</p>
      <div className="xc-heading" id="cuts-catalog"><h2>You may also like</h2><Link href="/shop">View all →</Link></div>
      <div className="xc-cards">{related.map(p=><ProductCard key={p.id} product={p}/>)}</div>
    </main>
    <Footer/><MobileFloatingCart/><BottomMobileNav/>
  </div>;
}
