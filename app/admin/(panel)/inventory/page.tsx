import Link from "next/link";
import Icon from "@/components/Icon";
import { formatKes } from "@/lib/money";
import { getIssuedInvoicesWithItems, getItems, getMovements, isLow, stockLevels, stockValue } from "@/lib/inventory";

export const metadata = { title: "Inventory" };

type Props = { searchParams: Promise<{ q?: string; show?: string; category?: string; deleted?: string }> };

const qtyText = (n: number) => n.toLocaleString("en-KE", { maximumFractionDigits: 2 });

export default async function InventoryPage({ searchParams }: Props) {
  const p = await searchParams;
  let setupMissing = false;
  const [items, movements, invoices] = await Promise.all([
    getItems(true).catch(() => {
      setupMissing = true;
      return [];
    }),
    getMovements().catch(() => []),
    getIssuedInvoicesWithItems().catch(() => []),
  ]);
  const level = stockLevels(movements, invoices);
  const active = items.filter((i) => !i.archived);
  const lowItems = active.filter((i) => isLow(i, level(i.id).inStock));
  const totalValue = active.reduce((n, i) => n + stockValue(i, level(i.id).inStock), 0);
  const categories = [...new Set(items.map((i) => i.category).filter(Boolean))].sort();

  const show = p.show === "low" || p.show === "services" || p.show === "archived" ? p.show : "all";
  const term = (p.q ?? "").trim().toLowerCase();
  const list = items
    .filter((i) => (show === "archived" ? i.archived : !i.archived))
    .filter((i) => show !== "low" || isLow(i, level(i.id).inStock))
    .filter((i) => show !== "services" || !i.track_stock)
    .filter((i) => !p.category || i.category === p.category)
    .filter((i) => !term || [i.name, i.sku, i.category, i.description].some((v) => v.toLowerCase().includes(term)));
  const link = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ q: p.q, show: show === "all" ? undefined : show, category: p.category, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/admin/inventory${q.size ? `?${q}` : ""}`;
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Inventory</h1>
          <p>Items and services you sell. Pick them on quotations and invoices; stock goes down when an invoice is issued.</p>
        </div>
        <Link href="/admin/inventory/new" className="btn btn-primary">
          + Add item
        </Link>
      </header>
      {setupMissing && (
        <div className="form-status err">
          The inventory tables aren&apos;t in the database yet. The database is still being set up. Reload this page in a moment.
        </div>
      )}
      {p.deleted && <div className="form-status ok">Item deleted.</div>}

      <div className="stat-tiles">
        <Link href={link({ show: undefined })} className="stat-tile">
          <span className="stat-icon">
            <Icon name="boxes" size={22} />
          </span>
          <span className="stat-text">
            <b>{active.length}</b>
            <strong>Items</strong>
            <small>
              {(() => {
                const n = active.filter((i) => !i.track_stock).length;
                return `${n} ${n === 1 ? "service" : "services"} (no stock)`;
              })()}
            </small>
          </span>
        </Link>
        <div className="stat-tile">
          <span className="stat-icon">
            <Icon name="wallet" size={22} />
          </span>
          <span className="stat-text">
            <b className="kes">{formatKes(totalValue)}</b>
            <strong>Stock value</strong>
            <small>at cost price</small>
          </span>
        </div>
        <Link href={link({ show: "low" })} className={`stat-tile${lowItems.length ? " alert" : ""}`}>
          <span className="stat-icon">
            <Icon name="inbox" size={22} />
          </span>
          <span className="stat-text">
            <b>{lowItems.length}</b>
            <strong>Low on stock</strong>
            <small>at or below the alert level</small>
          </span>
        </Link>
      </div>

      <div className="list-tools">
        <nav className="tab-links" aria-label="Show">
          {[
            ["all", "All items"],
            ["low", "Low stock"],
            ["services", "Services"],
            ["archived", "Archived"],
          ].map(([k, label]) => (
            <Link key={k} href={link({ show: k === "all" ? undefined : k })} aria-current={show === k ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <form className="admin-search">
          {show !== "all" && <input type="hidden" name="show" value={show} />}
          {categories.length > 0 && (
            <select name="category" defaultValue={p.category ?? ""} aria-label="Category">
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          <input name="q" type="search" defaultValue={p.q} placeholder="Search name, code…" aria-label="Search" />
          <button type="submit" className="btn btn-outline btn-sm">
            Filter
          </button>
        </form>
      </div>

      <div className="table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Category</th>
              <th className="num">Price (KES)</th>
              <th className="num">In stock</th>
              <th className="num">Value (KES)</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  {items.length === 0 ? "No items yet. Click “+ Add item” to add your first product or service." : "No items match."}
                </td>
              </tr>
            )}
            {list.map((i) => {
              const s = level(i.id);
              return (
                <tr key={i.id}>
                  <td>
                    <Link href={`/admin/inventory/${i.id}`} className="row-title">
                      {i.name}
                    </Link>
                    <small>
                      {i.sku || "No code"} · per {i.unit}
                    </small>
                  </td>
                  <td>{i.category || "—"}</td>
                  <td className="num">{formatKes(i.unit_price, false)}</td>
                  <td className="num">
                    {!i.track_stock ? (
                      <span className="badge muted">Service</span>
                    ) : (
                      <>
                        {qtyText(s.inStock)} {isLow(i, s.inStock) && <span className="badge danger">{s.inStock <= 0 ? "Out" : "Low"}</span>}
                      </>
                    )}
                  </td>
                  <td className="num">{i.track_stock ? formatKes(stockValue(i, s.inStock), false) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
