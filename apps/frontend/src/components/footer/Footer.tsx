import Link from "next/link";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";

export function Footer() {
  return <footer className="xc-foot"><div className="xc-wrap">
    <div><b>Xchicken</b><p>Fresh chicken from nearby stores.</p><InstallAppButton/></div>
    <div><b>Shop</b><Link href="/shop">Fresh chicken</Link><Link href="/shop?category=combos">Combos</Link></div>
    <div><b>Help</b><Link href="/orders">Track order</Link><Link href="/about#help">Delivery & payment</Link></div>
    <div><b>About</b><Link href="/about">Our store</Link><Link href="/account">My account</Link></div>
  </div></footer>;
}
