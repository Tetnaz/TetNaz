import { readdir } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StoreProductForm } from "@/components/admin/StoreForms";
import { requireOwner } from "@/lib/admin/auth";
import { getStoreProductById } from "@/lib/store";

export const metadata = { title: "Store product" };

async function workImages() {
  try {
    const files = await readdir(path.join(process.cwd(), "public", "work"));
    return files.filter((f) => /\.(webp|jpe?g|png)$/i.test(f)).sort().map((f) => `/work/${f}`);
  } catch {
    return [];
  }
}

export default async function StoreProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requireOwner();
  const { id } = await params;
  const { saved } = await searchParams;
  const isNew = id === "new";
  const product = isNew ? null : /^[0-9a-f-]{36}$/i.test(id) ? await getStoreProductById(id) : null;
  if (!isNew && !product) notFound();
  const images = await workImages();
  const input = product
    ? { ...product, config: product.config }
    : {
        slug: "",
        name: "",
        summary: "",
        description: "",
        image: "",
        category: "",
        turnaround: "",
        active: false,
        sort_order: 100,
        config: { base: 0, options: [], minQty: 1, maxQty: 1000, qtyStep: 1, qtyPresets: [1, 10, 50], tiers: [], unitLabel: "pieces" },
      };
  return (
    <>
      <header className="page-head">
        <div>
          <p className="crumbs">
            <Link href="/admin/store">Online Store</Link> / {isNew ? "New product" : product!.name}
          </p>
          <h1>{isNew ? "New product" : product!.name}</h1>
        </div>
        {!isNew && product!.active && (
          <div className="head-actions">
            <a href={`/shop/${product!.slug}`} target="_blank" className="btn btn-outline btn-sm">
              View in shop
            </a>
          </div>
        )}
      </header>
      {saved && <div className="form-status ok">Saved.{product?.active ? " The shop shows the new prices now." : " This product is hidden from the shop."}</div>}
      <StoreProductForm key={product?.updated_at ?? "new"} product={input} images={images} />
    </>
  );
}
