import Link from "next/link";
import { Navbar } from "@/components/header/Navbar";
import { Footer } from "@/components/footer/Footer";
import { StoreBenefits } from "@/components/products/Store";

export default function About() {
  return <div className="xc-store"><Navbar/>
    <main className="xc-wrap py-10">
      <div className="xc-about">
        <div><h1>About Xchicken</h1><h2>Chicken from your neighbourhood</h2>
          <p>We connect you with nearby chicken stores. Choose a cut and pack size, confirm your delivery pin and follow your order from the store to your door.</p>
          <Link href="/shop" className="xc-btn">Shop chicken →</Link>
        </div>
        <img src="/images/hero/hero-1.jpg" alt="Fresh chicken cuts"/>
      </div>
      <StoreBenefits/>
      <section id="help" className="py-8 space-y-4"><h2>Help & support</h2>
        <h3>How do I check delivery?</h3><p>Open the location selector and adjust the pin to your entrance. Checkout shows the available delivery options.</p>
        <h3>Where is my order?</h3><p>Open <Link className="underline" href="/orders">My orders</Link> and select the order to check its progress.</p>
        <h3>How do I pay?</h3><p>Pay on delivery by cash or UPI at your doorstep.</p>
      </section>
    </main><Footer/></div>;
}
