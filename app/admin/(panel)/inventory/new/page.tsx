import Link from "next/link";
import { ItemForm } from "@/components/admin/InventoryForms";
import { getProducts } from "@/lib/catalog";
import { getItemsSafe, UNITS } from "@/lib/inventory";

export const metadata = { title: "Add inventory item" };

export default async function NewItem() {
  const [items, products] = await Promise.all([getItemsSafe(), getProducts({ admin: true })]);
  const categories = [...new Set([...items.map((i) => i.category), ...products.map((p) => p.categoryName ?? "")].filter(Boolean))].sort();
  return (
    <>
      <header className="page-head">
        <div>
          <Link href="/admin/inventory" className="back">
            ← Inventory
          </Link>
          <h1>Add an item</h1>
          <p>A product you stock, or a service you charge for (installation, training, delivery). Prices are in KES.</p>
        </div>
      </header>
      <div className="panel">
        <ItemForm categories={categories} units={UNITS} products={products.map((p) => ({ slug: p.slug, title: p.title }))} />
      </div>
    </>
  );
}
