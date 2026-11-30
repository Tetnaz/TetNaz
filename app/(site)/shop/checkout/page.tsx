import type { Metadata } from "next";
import Checkout from "@/components/store/Checkout";
import { PageHero } from "@/components/Blocks";
import { mpesaReady } from "@/lib/mpesa";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };
export const dynamic = "force-dynamic";

export default function CheckoutPage() {
  return (
    <>
      <PageHero eyebrow="Order online / Checkout" title="Checkout" />
      <section className="section section--tight">
        <div className="container">
          <Checkout paymentsReady={mpesaReady()} />
        </div>
      </section>
    </>
  );
}
