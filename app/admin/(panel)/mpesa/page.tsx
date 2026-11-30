import Link from "next/link";
import { MatchForm, RegisterC2bButton } from "@/components/admin/StoreForms";
import { requireFinance } from "@/lib/admin/auth";
import { formatKes } from "@/lib/finance";
import { maskPhone, mpesaMissing, mpesaSettings } from "@/lib/mpesa";
import { getRequests, getTransactions } from "@/lib/payments";
import { query } from "@/lib/pgrest";
import { refreshMpesaAction } from "../../store-actions";

export const metadata = { title: "M-Pesa" };

const at = (iso: string) => new Date(iso).toLocaleString("en-KE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });

const REQ_BADGE: Record<string, string> = { pending: "warn", paid: "live", failed: "danger", cancelled: "muted" };

export default async function MpesaPage({ searchParams }: { searchParams: Promise<{ show?: string; matched?: string }> }) {
  const admin = await requireFinance();
  const { show = "unmatched", matched } = await searchParams;
  const s = mpesaSettings();
  const missing = mpesaMissing();
  const [requests, txs, labels] = await Promise.all([
    getRequests(50),
    getTransactions(show === "unmatched" ? "payment_id=is.null" : ""),
    query<{ id: string; label: string; href: string }>(
      `select o.id, o.number as label, '/admin/orders/' || o.id as href from orders o
       union all select i.id, i.number, '/admin/finance/invoices/' || i.id from invoices i where i.kind = 'invoice'`,
    ),
  ]);
  const target = (id: string | null) => labels.find((l) => l.id === id);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>M-Pesa</h1>
          <p>
            {s.production ? "Live" : "Sandbox (test) mode"} · {s.mode === "till" ? `Till ${s.till || "not set"}` : `Paybill ${s.shortcode || "not set"}`}
          </p>
        </div>
      </header>

      {matched && <div className="form-status ok">Payment recorded against {matched}. The invoice, receipt and order are updated.</div>}
      {missing.length > 0 ? (
        <div className="panel">
          <h2>Not connected yet (optional)</h2>
          <p>
            The site works without it: online orders come in as &ldquo;Awaiting payment&rdquo;, and staff record each payment on the order (cash, bank or an M-Pesa
            code), which creates the invoice and receipt. Connecting M-Pesa adds automatic payment prompts on customers&apos; phones and records till payments for you.
          </p>
          <p>
            To connect it later, create a Daraja account for Tetnaz and
            add these in Vercel → Project → Settings → Environment Variables, then redeploy. The values come from the app on{" "}
            <a href="https://developer.safaricom.co.ke" target="_blank" rel="noopener">
              developer.safaricom.co.ke
            </a>{" "}
            and from Safaricom when they enable Lipa na M-Pesa Online (STK push) for your till.
          </p>
          <ul>
            {missing.map((m) => (
              <li key={m}>
                <code>{m}</code>
              </li>
            ))}
            {!s.till && (
              <li>
                <code>MPESA_TILL</code> (your Buy Goods till number; leave empty only if you use a paybill)
              </li>
            )}
            {!s.production && (
              <li>
                <code>MPESA_ENV</code> = <code>production</code> when you&apos;re ready to take real money
              </li>
            )}
          </ul>
        </div>
      ) : (
        admin.role === "owner" && (
          <div className="panel">
            <h2>Payments made straight to the till</h2>
            <p className="muted small">
              Register once (and again if the website address changes) so Safaricom tells the site about customers who pay the till without a prompt. They appear below for you to match to an order or invoice.
            </p>
            <RegisterC2bButton />
          </div>
        )
      )}

      <div className="panel">
        <div className="panel-head">
          <h2>Money received</h2>
          <nav className="tab-links" aria-label="Filter">
            <Link href="/admin/mpesa?show=unmatched" aria-current={show === "unmatched" ? "page" : undefined}>
              To match
            </Link>
            <Link href="/admin/mpesa?show=all" aria-current={show === "all" ? "page" : undefined}>
              All
            </Link>
          </nav>
        </div>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Received</th>
              <th>From</th>
              <th className="num">Amount</th>
              <th>Recorded against</th>
            </tr>
          </thead>
          <tbody>
            {txs.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  {show === "unmatched" ? "Every payment is matched." : "No M-Pesa payments yet."}
                </td>
              </tr>
            )}
            {txs.map((t) => (
              <tr key={t.id}>
                <td>
                  <span className="row-title">{t.trans_id}</span>
                  <small>
                    {at(t.trans_time)} · {t.source === "stk" ? "Prompt" : "Paid to till"}
                  </small>
                </td>
                <td>
                  {t.payer_name || maskPhone(t.phone) || "–"}
                  {t.bill_ref && <small>Account: {t.bill_ref}</small>}
                </td>
                <td className="num">{formatKes(t.amount, false)}</td>
                <td>{t.payment_id ? target(t.matched_id) ? <Link href={target(t.matched_id)!.href}>{target(t.matched_id)!.label}</Link> : "Recorded" : <MatchForm txId={t.id} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h2>Payment prompts sent</h2>
        <table className="admin-table compact">
          <thead>
            <tr>
              <th>Sent</th>
              <th>For</th>
              <th>Phone</th>
              <th className="num">Amount</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {requests.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  No prompts sent yet.
                </td>
              </tr>
            )}
            {requests.map((r) => {
              const t = target(r.order_id ?? r.invoice_id);
              return (
                <tr key={r.id}>
                  <td>{at(r.created_at)}</td>
                  <td>{t ? <Link href={t.href}>{t.label}</Link> : r.account_ref}</td>
                  <td>{maskPhone(r.phone)}</td>
                  <td className="num">{formatKes(r.amount, false)}</td>
                  <td>
                    <span className={`badge ${REQ_BADGE[r.status]}`}>{r.status}</span>
                    {r.receipt && <small>{r.receipt}</small>}
                    {r.result_desc && r.status !== "paid" && <small className="muted">{r.result_desc}</small>}
                    {r.status === "pending" && (
                      <form action={refreshMpesaAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <button className="small-link" type="submit">
                          Check status
                        </button>
                      </form>
                    )}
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
