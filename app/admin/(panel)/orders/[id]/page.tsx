import Link from "next/link";
import { notFound } from "next/navigation";
import { ManualPaymentForm, OrderStkForm } from "@/components/admin/StoreForms";
import { requireAdmin } from "@/lib/admin/auth";
import { formatKes, getAccounts, getInvoice, today } from "@/lib/finance";
import { mpesaReady } from "@/lib/mpesa";
import { getOrder, getOrderEvents, ORDER_STATUSES, orderToken, type OrderStatus } from "@/lib/store";
import { orderNotesAction, orderStatusAction } from "../../../store-actions";

export const metadata = { title: "Order" };

const FLOW: OrderStatus[] = ["paid", "in_design", "printing", "ready", "completed"];

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; paid?: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const order = await getOrder(id);
  if (!order) notFound();
  const [events, invoice, accounts] = await Promise.all([getOrderEvents(id), order.invoice_id ? getInvoice(order.invoice_id) : null, admin.finance ? getAccounts() : []]);
  const { saved, paid } = await searchParams;
  const balance = Math.round((order.total - order.amount_paid) * 100) / 100;
  const at = (iso: string) => new Date(iso).toLocaleString("en-KE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });
  const waPhone = order.phone.replace(/\D/g, "");

  return (
    <>
      <header className="page-head">
        <div>
          <p className="crumbs">
            <Link href="/admin/orders">Orders</Link> / {order.number}
          </p>
          <h1>
            {order.number} <span className={`badge ${ORDER_STATUSES[order.status].tone}`}>{ORDER_STATUSES[order.status].label}</span>
          </h1>
          <p>
            {order.customer_name} · <a href={`tel:+${waPhone}`}>+{waPhone}</a>
            {order.email && (
              <>
                {" · "}
                <a href={`mailto:${order.email}`}>{order.email}</a>
              </>
            )}{" "}
            · placed {at(order.created_at)}
          </p>
        </div>
        <div className="head-actions">
          <a className="btn btn-outline btn-sm" href={`https://wa.me/${waPhone}?text=${encodeURIComponent(`Hi ${order.customer_name.split(" ")[0]}, this is Tetnaz Grafix about your order ${order.number}.`)}`} target="_blank" rel="noopener">
            WhatsApp customer
          </a>
          <a className="btn btn-outline btn-sm" href={`/order/${orderToken(order.id)}`} target="_blank">
            Customer&apos;s order page
          </a>
        </div>
      </header>
      {saved && <div className="form-status ok">Saved.</div>}
      {paid && <div className="form-status ok">Payment recorded. The invoice and receipt are in Finance{order.status === "paid" ? ", and the job is in the production queue" : ""}.</div>}

      <div className="admin-grid">
        <div className="admin-main">
          <div className="panel">
            <h2>Items</h2>
            <table className="admin-table">
              <tbody>
                {order.items.map((i, n) => (
                  <tr key={n}>
                    <td>
                      <span className="row-title">
                        {i.qty.toLocaleString("en-KE")} × {i.name}
                      </span>
                      <small>{i.summary.join(" · ")}</small>
                    </td>
                    <td className="num">{formatKes(i.total, false)}</td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <strong>Total</strong>
                  </td>
                  <td className="num">
                    <strong>{formatKes(order.total)}</strong>
                    <small>paid {formatKes(order.amount_paid, false)}</small>
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="muted small">
              {order.fulfilment === "delivery" ? `Deliver to: ${order.delivery_address}` : "Customer collects from the studio."}
              {invoice && (
                <>
                  {" · Invoice "}
                  <Link href={`/admin/finance/invoices/${invoice.id}`}>{invoice.number}</Link>
                </>
              )}
            </p>
            {order.notes && (
              <div className="message-box">
                <strong>Customer notes</strong>
                <p>{order.notes}</p>
              </div>
            )}
          </div>

          <div className="panel">
            <h2>Artwork</h2>
            {order.artwork.length === 0 ? (
              <p className="muted">No files uploaded. The customer may send artwork on WhatsApp or email.</p>
            ) : (
              <ul className="file-list">
                {order.artwork.map((f) => (
                  <li key={f.path}>
                    <a href={`/admin/artwork/${f.path}`}>📎 {f.name}</a> <small className="muted">{Math.round(f.size / 1024)} KB</small>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="panel">
            <h2>Production</h2>
            <form action={orderStatusAction} className="status-form">
              <input type="hidden" name="id" value={order.id} />
              <span>Move to:</span>
              {FLOW.map((s) => (
                <button key={s} type="submit" name="status" value={s} className={`chip-btn${order.status === s ? " current" : ""}`} aria-pressed={order.status === s}>
                  {ORDER_STATUSES[s].label.replace(" · new job", "")}
                </button>
              ))}
              {order.status !== "cancelled" && (
                <button type="submit" name="status" value="cancelled" className="chip-btn danger">
                  Cancel order
                </button>
              )}
            </form>
            <form action={orderNotesAction} style={{ marginTop: 16 }}>
              <input type="hidden" name="id" value={order.id} />
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="due">Due date</label>
                  <input id="due" name="due_date" type="date" defaultValue={order.due_date ?? ""} />
                </div>
                <div className="field">
                  <label htmlFor="ev">Add to history (optional)</label>
                  <input id="ev" name="event_note" placeholder="e.g. Proof sent to customer" />
                </div>
                <div className="field full">
                  <label htmlFor="pn">Production notes (staff only)</label>
                  <textarea id="pn" name="production_notes" defaultValue={order.production_notes} rows={3} />
                </div>
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                Save
              </button>
            </form>
          </div>

          <div className="panel">
            <h2>History</h2>
            <ol className="timeline">
              {events.map((e) => (
                <li key={e.id}>
                  <time>{at(e.at)}</time>
                  <span>{e.note}</span>
                  <small className="muted">{e.actor}</small>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <aside className="admin-side">
          {mpesaReady() && balance > 0 && order.status !== "cancelled" && (
            <div className="panel">
              <h2>Ask for payment</h2>
              <p className="muted small">Balance {formatKes(balance)}. Sends an M-Pesa prompt to the customer&apos;s phone.</p>
              <OrderStkForm orderId={order.id} phone={`0${order.phone.slice(3)}`} amount={balance} />
            </div>
          )}
          {balance > 0 && admin.finance && order.status !== "cancelled" && (
            <div className="panel">
              <h2>Record a payment</h2>
              <p className="muted small">{mpesaReady() ? "For cash, bank, or an M-Pesa payment the system didn\u2019t pick up." : "When the customer pays (cash, bank or M-Pesa), record it here. The invoice and receipt are created automatically."}</p>
              <ManualPaymentForm orderId={order.id} balance={balance} accounts={accounts.map((a) => ({ id: a.id, name: a.name }))} today={today()} />
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
