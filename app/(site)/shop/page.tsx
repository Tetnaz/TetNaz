import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CtaBand, PageHero } from "@/components/Blocks";
import { ArrowIcon } from "@/components/Icons";
import { formatPrice, priceLine, defaultSelection } from "@/lib/pricing";
import { dbConfigured } from "@/lib/pgrest";
import { getStoreProducts, type StoreProduct } from "@/lib/store";

export const metadata: Metadata = {
  title: "Order online",
  description: "Get an instant price for book printing, business cards, flyers, banners and branded T-shirts, and pay with M-Pesa.",
  alternates: { canonical: "/shop" },
};

// Prices come from the database, so the page is rendered on each request.
export const dynamic = "force-dynamic";

export default async function ShopPage() {
  const products: StoreProduct[] = dbConfigured() ? await getStoreProducts().catch(() => []) : [];
  return (
    <>
      <PageHero
        eyebrow="Order online"
        title={<>Instant prices. <span className="hl">Pay with M-Pesa.</span></>}
        intro="Choose a product, pick your options and see the price straight away. Upload your artwork, pay on your phone, and we start on your job."
      />
      <section className="section section--tight">
        <div className="container">
          {products.length === 0 ? (
            <div className="empty-store">
              <h2>Online ordering is coming soon.</h2>
              <p className="section__sub">In the meantime, request a quote and we&apos;ll get back to you with a price.</p>
              <Link className="btn btn--primary btn--lg" href="/contact#quote">Request a quote</Link>
            </div>
          ) : (
            <ul className="shop-grid">
              {products.map((p) => {
                const from = priceLine(p.config, defaultSelection(p.config));
                return (
                  <li key={p.id} className="service">
                    <Link href={`/shop/${p.slug}`} className="service__img">
                      {p.image && <Image src={p.image} alt={p.name} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" />}
                    </Link>
                    <div className="service__body">
                      <small className="shop-cat">{p.category}</small>
                      <h3>
                        <Link href={`/shop/${p.slug}`}>{p.name}</Link>
                      </h3>
                      <p className="shop-summary">{p.summary}</p>
                      {from.ok && <p className="shop-from">From <strong>{formatPrice(from.total)}</strong></p>}
                      <Link href={`/shop/${p.slug}`} className="service__link">
                        Get your price <ArrowIcon size={16} />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
      <CtaBand title="Need something not listed?" body="Tell us what you need and we'll send you a custom quote." />
    </>
  );
}
