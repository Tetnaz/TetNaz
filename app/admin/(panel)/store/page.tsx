import Image from "next/image";
import Link from "next/link";
import { ConfirmButton } from "@/components/admin/FormBits";
import { requireOwner } from "@/lib/admin/auth";
import { defaultSelection, formatPrice, priceLine } from "@/lib/pricing";
import { getStoreProducts } from "@/lib/store";
import { deleteStoreProductAction, toggleStoreProductAction } from "../../store-actions";

export const metadata = { title: "Online Store" };

export default async function StorePage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  await requireOwner();
  const products = await getStoreProducts({ includeInactive: true });
  const { deleted } = await searchParams;
  const live = products.filter((p) => p.active).length;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Online Store</h1>
          <p>
            {live} of {products.length} products are in the shop. Customers get an instant price, pay with M-Pesa, and the job lands in Orders.
          </p>
        </div>
        <div className="head-actions">
          <Link href="/admin/store/new" className="btn btn-primary btn-sm">
            + New product
          </Link>
          <a href="/shop" target="_blank" className="btn btn-outline btn-sm">
            View shop
          </a>
        </div>
      </header>
      {deleted && <div className="form-status ok">Product deleted.</div>}
      {live === 0 && (
        <div className="form-status err">
          The starter products have <strong>sample prices</strong> and are hidden. Open each one, set your real prices, tick &ldquo;Show in the online shop&rdquo; and save.
        </div>
      )}
      <div className="table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Starting price</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {products.map((p) => {
              const q = priceLine(p.config, defaultSelection(p.config));
              return (
                <tr key={p.id}>
                  <td>
                    <div className="product-cell">
                      {p.image && <Image src={p.image} alt="" width={48} height={48} />}
                      <span>
                        <Link href={`/admin/store/${p.id}`} className="row-title">
                          {p.name}
                        </Link>
                        <small>{p.category}</small>
                      </span>
                    </div>
                  </td>
                  <td>{q.ok ? formatPrice(q.total) : <span className="err-text">{q.error}</span>}</td>
                  <td>
                    <span className={`badge ${p.active ? "live" : "muted"}`}>{p.active ? "In shop" : "Hidden"}</span>
                  </td>
                  <td className="row-actions">
                    <Link href={`/admin/store/${p.id}`} className="btn btn-outline btn-sm">
                      Edit prices
                    </Link>
                    <form action={toggleStoreProductAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="active" value={String(!p.active)} />
                      <button type="submit" className="btn btn-outline btn-sm">
                        {p.active ? "Hide" : "Show in shop"}
                      </button>
                    </form>
                    <form action={deleteStoreProductAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <ConfirmButton message={`Delete ${p.name}? Past orders are kept.`}>×</ConfirmButton>
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
