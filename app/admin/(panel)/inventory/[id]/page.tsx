import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/admin/FormBits";
import { ItemForm, MovementForm } from "@/components/admin/InventoryForms";
import { getProducts } from "@/lib/catalog";
import { getContacts, shortDate, today } from "@/lib/finance";
import { MOVEMENT_REASONS, UNITS, getIssuedInvoicesWithItems, getItem, getItemsSafe, getMovements, isLow, stockLevels, stockValue } from "@/lib/inventory";
import { VAT_LABELS, formatKes } from "@/lib/money";
import { archiveItemAction, deleteItemAction, deleteMovementAction } from "../../../inventory-actions";

export const metadata = { title: "Inventory item" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; stock?: string; archived?: string; restored?: string; error?: string }> };

const qtyText = (n: number) => n.toLocaleString("en-KE", { maximumFractionDigits: 2 });

export default async function ItemPage({ params, searchParams }: Props) {
  const { id } = await params;
  const p = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const item = await getItem(id).catch(() => null);
  if (!item) notFound();
  const [movements, invoices, contacts, products, allItems] = await Promise.all([
    getMovements(id),
    getIssuedInvoicesWithItems(),
    getContacts().catch(() => []),
    getProducts({ admin: true }),
    getItemsSafe(),
  ]);
  const s = stockLevels(movements, invoices)(id);
  const low = isLow(item, s.inStock);
  const contactName = (cid: string | null) => contacts.find((c) => c.id === cid)?.name ?? "";
  const suppliers = contacts.filter((c) => c.type === "supplier").map((c) => ({ id: c.id, name: c.name }));
  const categories = [...new Set([...allItems.map((i) => i.category), ...products.map((pr) => pr.categoryName ?? "")].filter(Boolean))].sort();
  const product = products.find((pr) => pr.slug === item.product_slug);

  const history = [
    ...movements.map((m) => ({
      key: m.id,
      date: m.date,
      what: MOVEMENT_REASONS[m.reason],
      detail: [contactName(m.supplier_id), m.reference, m.notes].filter(Boolean).join(" · "),
      qty: m.quantity,
      href: null as string | null,
      movementId: m.id,
    })),
    ...invoices.flatMap((inv) => {
      const sold = inv.items.filter((l) => l.item === id).reduce((n, l) => n + Number(l.qty), 0);
      const credit = inv.kind === "credit_note";
      return sold ? [{ key: inv.id, date: inv.issue_date, what: credit ? `Returned on ${inv.number}` : `Sold on ${inv.number}`, detail: contactName(inv.customer_id), qty: credit ? sold : -sold, href: `/admin/finance/invoices/${inv.id}`, movementId: null }] : [];
    }),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <header className="page-head">
        <div>
          <Link href="/admin/inventory" className="back">
            ← Inventory
          </Link>
          <h1>{item.name}</h1>
          <p>
            {item.sku || "No item code"}
            {item.category ? ` · ${item.category}` : ""} · per {item.unit}
            {item.archived && (
              <>
                {" "}
                <span className="badge muted">Archived</span>
              </>
            )}
            {!item.track_stock && (
              <>
                {" "}
                <span className="badge muted">Service</span>
              </>
            )}
          </p>
        </div>
      </header>
      {p.saved && <div className="form-status ok">Saved.</div>}
      {p.stock && <div className="form-status ok">Stock updated.</div>}
      {p.archived && <div className="form-status ok">Archived. It no longer appears when creating quotations and invoices.</div>}
      {p.restored && <div className="form-status ok">Restored.</div>}
      {p.error && <div className="form-status err">{p.error}</div>}

      <div className="kpi-grid">
        <div className={`kpi${low ? " neg" : ""}`}>
          <span>In stock</span>
          <strong>{item.track_stock ? `${qtyText(s.inStock)} ${item.unit}` : "Not tracked"}</strong>
          <small>{item.track_stock ? (low ? (s.inStock <= 0 ? "Out of stock" : `Low: alert at ${qtyText(item.reorder_level)}`) : `${qtyText(s.received)} in · ${qtyText(s.sold)} sold`) : "Service"}</small>
        </div>
        <div className="kpi">
          <span>Selling price</span>
          <strong>{formatKes(item.unit_price)}</strong>
          <small>excl. VAT · {VAT_LABELS[item.vat]}</small>
        </div>
        <div className="kpi">
          <span>Cost price</span>
          <strong>{item.cost_price ? formatKes(item.cost_price) : "—"}</strong>
          <small>{item.cost_price && item.unit_price ? `Margin ${Math.round(((item.unit_price - item.cost_price) / item.unit_price) * 1000) / 10}%` : "Not set"}</small>
        </div>
        {item.track_stock && (
          <div className="kpi">
            <span>Stock value</span>
            <strong>{formatKes(stockValue(item, s.inStock))}</strong>
            <small>at cost price</small>
          </div>
        )}
      </div>

      <div className="admin-grid">
        <div className="admin-main">
          {item.track_stock && (
            <div className="panel">
              <h2>Stock history</h2>
              {history.length === 0 ? (
                <p className="muted">No stock recorded yet. Use “Record stock” to add a delivery.</p>
              ) : (
                <div className="table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>What happened</th>
                        <th className="num">Qty</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((h) => (
                        <tr key={h.key}>
                          <td>{shortDate(h.date)}</td>
                          <td>
                            {h.href ? (
                              <Link href={h.href} className="row-title">
                                {h.what}
                              </Link>
                            ) : (
                              <span className="row-title">{h.what}</span>
                            )}
                            {h.detail && <small>{h.detail}</small>}
                          </td>
                          <td className={`num ${h.qty < 0 ? "neg" : "pos"}`}>
                            {h.qty > 0 ? "+" : "−"}
                            {qtyText(Math.abs(h.qty))}
                          </td>
                          <td className="row-actions">
                            {h.movementId && (
                              <form action={deleteMovementAction}>
                                <input type="hidden" name="id" value={h.movementId} />
                                <input type="hidden" name="item_id" value={id} />
                                <ConfirmButton message="Delete this stock entry? The stock level will be recalculated.">Delete</ConfirmButton>
                              </form>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="muted small">Sales come from issued invoices and returns from credit notes automatically. Editing or voiding them updates the stock.</p>
            </div>
          )}

          <div className="panel">
            <h2>Item details</h2>
            {product && (
              <p className="muted small">
                Linked to the website product{" "}
                <Link href={`/admin/products/${product.slug}`}>{product.title}</Link>.
              </p>
            )}
            <ItemForm key={item.updated_at} item={item} categories={categories} units={UNITS} products={products.map((pr) => ({ slug: pr.slug, title: pr.title }))} />
          </div>
        </div>

        <aside className="admin-side">
          {item.track_stock && !item.archived && (
            <div className="panel">
              <h2>Record stock</h2>
              <MovementForm itemId={id} unit={item.unit} cost={item.cost_price} suppliers={suppliers} today={today()} />
            </div>
          )}
          <div className="panel">
            <h2>{item.archived ? "Archived item" : "Remove item"}</h2>
            <p className="muted small">
              {item.archived
                ? "Restore it to use it on new quotations and invoices again."
                : "Archive hides the item from new quotations and invoices but keeps its history. Delete is only possible if it has never been used on a document."}
            </p>
            <div className="row-actions">
              <form action={archiveItemAction}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="archived" value={item.archived ? "0" : "1"} />
                <button type="submit" className="btn btn-outline btn-sm">
                  {item.archived ? "Restore" : "Archive"}
                </button>
              </form>
              <form action={deleteItemAction}>
                <input type="hidden" name="id" value={id} />
                <ConfirmButton message={`Delete ${item.name}? This can't be undone.`}>Delete</ConfirmButton>
              </form>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
