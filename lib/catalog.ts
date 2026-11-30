import "server-only";
import { getStoreProducts } from "./store";

// Helpers the ported admin pages expect from the Advanced Medical site's content
// module. "Products" here are the online store's products.

export async function getProducts(_opts?: { admin?: boolean }) {
  const products = await getStoreProducts({ includeInactive: true }).catch(() => []);
  return products.map((p) => ({ slug: p.slug, title: p.name, categoryName: p.category }));
}

export const formatDate = (iso: string) =>
  new Date(iso.slice(0, 10) + "T00:00:00").toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" });
