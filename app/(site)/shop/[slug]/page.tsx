import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Configurator from "@/components/store/Configurator";
import { PageHero } from "@/components/Blocks";
import { dbConfigured } from "@/lib/pgrest";
import { getStoreProduct } from "@/lib/store";

type Props = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!dbConfigured()) return {};
  const p = await getStoreProduct((await params).slug).catch(() => null);
  return p ? { title: `${p.name}: instant price`, description: p.summary, alternates: { canonical: `/shop/${p.slug}` } } : {};
}

export default async function ProductPage({ params }: Props) {
  if (!dbConfigured()) notFound();
  const p = await getStoreProduct((await params).slug);
  if (!p) notFound();
  return (
    <>
      <PageHero eyebrow={`Order online / ${p.category}`} title={p.name} intro={p.summary} />
      <section className="section section--tight">
        <div className="container product-layout">
          <div className="product-info">
            {p.image && (
              <div className="product-info__img">
                <Image src={p.image} alt={p.name} fill priority sizes="(max-width: 900px) 100vw, 35vw" />
              </div>
            )}
            {p.description && <p>{p.description}</p>}
            {p.turnaround && (
              <p className="product-info__meta">
                <strong>Turnaround:</strong> {p.turnaround}
              </p>
            )}
            <Link href="/shop" className="text-link">← All products</Link>
          </div>
          <Configurator slug={p.slug} name={p.name} config={p.config} />
        </div>
      </section>
    </>
  );
}
