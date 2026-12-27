"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Product } from "@/types";
import { useCart } from "@/context/CartContext";
import { Plus, Minus, ShoppingCart } from "lucide-react";

interface ProductCardProps {
  product: Product;
}

export function PackPicker({ product, detailed = false }: ProductCardProps & { detailed?: boolean }) {
  const router = useRouter();
  const { items, addItem, updateQuantity, isMounted } = useCart();
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);

  const activeVariant = product.variants[selectedVariantIdx] || product.variants[0];
  const displayPrice = activeVariant ? activeVariant.price : product.price;
  const displayOriginalPrice = activeVariant ? activeVariant.originalPrice : product.originalPrice;
  const displayDiscount = activeVariant ? activeVariant.discountPercentage : product.discountPercentage;
  const displayWeight = activeVariant ? activeVariant.netWeight : product.netWeight;
  const displayPieces = activeVariant ? activeVariant.pieces : product.pieces;
  const displayServes = activeVariant ? activeVariant.serves : product.serves;

  const cartItem = isMounted
    ? items.find(
        (item) =>
          item.product.id === product.id &&
          (item.selectedVariant?.id || product.variants[0]?.id) === activeVariant?.id
      )
    : undefined;
  const quantity = cartItem ? cartItem.quantity : 0;

  return (
    <div className="xc-pick">
      <div className="xc-options gap-3 flex-wrap">
        {detailed && <b className="text-sm">Weight</b>}
        {product.variants.length > 1 ?
          <select aria-label={`Weight for ${product.name}`} value={selectedVariantIdx} onChange={e=>setSelectedVariantIdx(Number(e.target.value))}>
            {product.variants.map((v,index)=><option key={v.id} value={index}>{v.label}</option>)}
          </select> : <span className="text-sm">{displayWeight}</span>}
        {detailed && <span className="text-sm text-gray-600">{displayPieces} · Serves {displayServes.replace(" People","")}</span>}
      </div>
      <div className="xc-buy">
        <div aria-live="polite">
          <strong className="xc-price">₹{displayPrice}</strong>
          {displayOriginalPrice>displayPrice && <s>₹{displayOriginalPrice}</s>}
          {detailed && displayDiscount>0 && <b className="text-xs text-red-700 ml-2">{displayDiscount}% OFF</b>}
        </div>
        {quantity === 0 ?
          <button className="xc-btn" aria-label={`Add ${product.name}, ${displayWeight}`} onClick={()=>addItem(product,undefined,activeVariant)}>
            <ShoppingCart size={15}/>{detailed?"Add to cart":"Add"}
          </button> :
          <div className="xc-stepper">
            <button aria-label={`Decrease ${product.name}`} onClick={()=>updateQuantity(product.id,-1,activeVariant?.id)}><Minus size={15}/></button>
            <strong aria-live="polite">{quantity}</strong>
            <button aria-label={`Increase ${product.name}`} onClick={()=>updateQuantity(product.id,1,activeVariant?.id)}><Plus size={15}/></button>
          </div>}
        {detailed && <button className="xc-outline" onClick={()=>{
          if (!quantity) addItem(product,undefined,activeVariant);
          router.push("/checkout");
        }}>Buy now</button>}
      </div>
    </div>
  );
}

export function ProductCard({product}: ProductCardProps) {
  return <article className="xc-card">
    <Link href={`/product/${product.id}`}>
      <img src={product.image} alt="" loading="lazy"/>
      <h3>{product.name}</h3>
    </Link>
    <PackPicker product={product}/>
  </article>;
}
