import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { formatKes, shortDate } from "@/lib/finance";
import { getOrders, ORDER_STATUSES, type OrderStatus } from "@/lib/store";

export const metadata = { title: "Orders & Jobs" };

const TABS: { key: string; label: string; statuses: OrderStatus[] }[] = [
  { key: "active", label: "In production", statuses: ["paid", "in_design", "printing", "ready"] },
  { key: "unpaid", label: "Awaiting payment", statuses: ["pending_payment"] },
  { key: "done", label: "Completed", statuses: ["completed"] },
  { key: "cancelled", label: "Cancelled", statuses: ["cancelled"] },
  { key: "all", label: "All", statuses: [] },
];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ show?: string; q?: string }> }) {
  await requireAdmin();
  const { show = "active", q = "" } = await searchParams;
  const tab = TABS.find((t) => t.key === show) ?? TABS[0];
  const all = await getOrders();
  const term = q.trim().toLowerCase();
  const list = all.filter(
    (o) => (!tab.statuses.length || tab.statuses.includes(o.status)) && (!term || `${o.number} ${o.customer_name} ${o.phone}`.toLowerCase().includes(term)),
  );
  const count = (t: (typeof TABS)[number]) => (t.statuses.length ? all.filter((o) => t.statuses.includes(o.status)).length : all.length);
  const board = (["paid", "in_design", "printing", "ready"] as OrderStatus[]).map((s) => ({ s, n: all.filter((o) => o.status === s).length }));

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Orders &amp; Jobs</h1>
          <p>Online orders and their production progress. Paid orders get an invoice and receipt in Finance automatically.</p>
        </div>
      </header>

      <div className="board-strip">
        {board.map(({ s, n }) => (
          <div key={s} className="board-cell">
            <b>{n}</b>
            <span>{ORDER_STATUSES[s].label}</span>
          </div>
        ))}
      </div>

      <div className="list-tools">
        <nav className="tab-links" aria-label="Filter">
          {TABS.map((t) => (
            <Link key={t.key} href={`/admin/orders?show=${t.key}`} aria-current={t.key === tab.key ? "page" : undefined}>
              {t.label} <span>{count(t)}</span>
            </Link>
          ))}
        </nav>
        <form className="admin-search">
          <input type="hidden" name="show" value={tab.key} />
          <input name="q" defaultValue={q} placeholder="Order number, name or phone" aria-label="Search orders" />
        </form>
      </div>

      <div className="table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Items</th>
              <th>Status</th>
              <th className="num">Total</th>
              <th>Due</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  No orders here yet.
                </td>
              </tr>
            )}
            {list.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link href={`/admin/orders/${o.id}`} className="row-title">
                    {o.number}
                  </Link>
                  <small>
                    {o.customer_name} · {shortDate(o.created_at.slice(0, 10))}
                  </small>
                </td>
                <td>
                  <small>{o.items.map((i) => `${i.qty.toLocaleString("en-KE")} × ${i.name}`).join(", ")}</small>
                  {o.artwork.length > 0 && <small className="muted">📎 {o.artwork.length} file{o.artwork.length === 1 ? "" : "s"}</small>}
                </td>
                <td>
                  <span className={`badge ${ORDER_STATUSES[o.status].tone}`}>{ORDER_STATUSES[o.status].label}</span>
                </td>
                <td className="num">
                  {formatKes(o.total, false)}
                  {o.amount_paid > 0 && o.amount_paid < o.total && <small>paid {formatKes(o.amount_paid, false)}</small>}
                </td>
                <td>{o.due_date ? shortDate(o.due_date) : <span className="muted">–</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
