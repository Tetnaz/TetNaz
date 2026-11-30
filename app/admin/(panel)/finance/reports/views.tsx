import Link from "next/link";
import { ShareBars } from "@/components/admin/Charts";
import { formatKes, shortDate, type Contact, type Expense, type Invoice, type Payment } from "@/lib/finance";
import { creditTotals, daysToGetPaid, payablesAging, periodFigures, salesByCustomer, salesByItem, spending } from "@/lib/reports";

const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 1000) / 10}%`);
/** Last month's figure, shown as-is (percentages mislead when figures are small or negative). */
const delta = (now: number, before: number) => (now === before ? "same as last month" : `last month ${formatKes(before)}`);

type Data = { invoices: Invoice[]; expenses: Expense[]; payments: Payment[]; contacts: Contact[]; from: string; to: string; qs: string };

export function SnapshotView({
  invoices,
  expenses,
  payments,
  contacts,
  cash,
  owed,
  overdue,
  monthNow,
  monthBefore,
  yearRange,
}: Data & { cash: number; owed: number; overdue: number; monthNow: { from: string; to: string }; monthBefore: { from: string; to: string }; yearRange: { from: string; to: string } }) {
  const now = periodFigures(invoices, expenses, payments, monthNow.from, monthNow.to);
  const before = periodFigures(invoices, expenses, payments, monthBefore.from, monthBefore.to);
  const ytd = periodFigures(invoices, expenses, payments, yearRange.from, yearRange.to);
  const bills = expenses.filter((e) => e.status === "unpaid").reduce((n, e) => n + e.amount, 0);
  const dso = daysToGetPaid(invoices, payments);
  const credits = creditTotals(invoices, yearRange.from, yearRange.to);
  const topC = salesByCustomer(invoices, contacts, yearRange.from, yearRange.to).rows[0];
  const tile = (label: string, value: number, note: string | null, good?: boolean) => (
    <div className={`kpi${good === undefined ? "" : good ? " pos" : " neg"}`}>
      <span>{label}</span>
      <strong>{formatKes(value)}</strong>
      {note && <small>{note}</small>}
    </div>
  );
  return (
    <>
      <h2 className="dash-subhead">This month</h2>
      <div className="kpi-grid">
        {tile("Sales (excl. VAT)", now.sales, delta(now.sales, before.sales))}
        {tile("Expenses (excl. VAT)", now.costs, delta(now.costs, before.costs))}
        {tile("Profit", now.profit, delta(now.profit, before.profit), now.profit >= 0)}
        {tile("Cash received", now.cashIn, delta(now.cashIn, before.cashIn))}
      </div>
      <h2 className="dash-subhead">Right now</h2>
      <div className="kpi-grid">
        {tile("Cash in all accounts", cash, null)}
        {tile("Customers owe us", owed, overdue > 0 ? `${formatKes(overdue)} overdue` : "nothing overdue", overdue === 0)}
        {tile("We owe suppliers", bills, "unpaid bills")}
        <div className="kpi">
          <span>Average time to get paid</span>
          <strong>{dso === null ? "—" : `${dso} days`}</strong>
          <small>from invoice to payment, last 6 months</small>
        </div>
      </div>
      <h2 className="dash-subhead">This year so far</h2>
      <div className="kpi-grid">
        {tile("Sales (excl. VAT)", ytd.sales, credits.count ? `after ${credits.count} credit notes (${formatKes(credits.total)})` : null)}
        {tile("Expenses (excl. VAT)", ytd.costs, null)}
        {tile("Profit", ytd.profit, ytd.profit >= 0 && ytd.sales > 0 ? `${pct(ytd.profit / ytd.sales)} of sales` : ytd.profit < 0 ? "loss so far this year" : null, ytd.profit >= 0)}
        <div className="kpi">
          <span>Biggest customer</span>
          <strong>{topC?.customer?.name ?? "—"}</strong>
          <small>{topC ? `${formatKes(topC.net)} · ${pct(topC.share)} of sales` : "no sales yet"}</small>
        </div>
      </div>
    </>
  );
}

export function CustomersView({ invoices, contacts, from, to, qs }: Data) {
  const r = salesByCustomer(invoices, contacts, from, to);
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Sales by customer</h2>
        <a href={`/admin/finance-export/sales-by-customer?${qs}`} className="btn btn-outline btn-sm">
          Download CSV
        </a>
      </div>
      {r.rows.length > 0 && <ShareBars rows={r.rows.slice(0, 10).map((x) => ({ label: x.customer?.name ?? "—", value: x.net, note: pct(x.share) }))} />}
      <div className="table-wrap">
        <table className="admin-table compact report">
          <thead>
            <tr>
              <th>Customer</th>
              <th className="num">Invoices</th>
              <th className="num">Sales (excl. VAT)</th>
              <th className="num">Share</th>
              <th className="num">Still owes</th>
            </tr>
          </thead>
          <tbody>
            {r.rows.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  No sales in this period.
                </td>
              </tr>
            )}
            {r.rows.map((x) => (
              <tr key={x.customer?.id ?? "x"}>
                <td>
                  {x.customer ? <Link href={`/admin/finance/contacts/${x.customer.id}`}>{x.customer.name}</Link> : "—"}
                  {x.credits > 0 && <small>{x.credits} credit note(s) deducted</small>}
                </td>
                <td className="num">{x.invoices}</td>
                <td className="num">{formatKes(x.net, false)}</td>
                <td className="num">{pct(x.share)}</td>
                <td className="num">{formatKes(x.owed, false)}</td>
              </tr>
            ))}
            {r.rows.length > 0 && (
              <tr className="sum-row grand">
                <th>Total</th>
                <td className="num">{r.rows.reduce((n, x) => n + x.invoices, 0)}</td>
                <td className="num">{formatKes(r.total, false)}</td>
                <td className="num">100%</td>
                <td className="num">{formatKes(r.rows.reduce((n, x) => n + x.owed, 0), false)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ItemsView({ invoices, from, to, qs, items }: Data & { items: { id: string; name: string; cost_price: number }[] }) {
  const r = salesByItem(invoices, items, from, to);
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Sales by product or service</h2>
        <a href={`/admin/finance-export/sales-by-item?${qs}`} className="btn btn-outline btn-sm">
          Download CSV
        </a>
      </div>
      {r.knownNet > 0 && (
        <p className="small">
          Gross profit on items with a cost price in Inventory: <strong>{formatKes(r.knownProfit)}</strong> on {formatKes(r.knownNet)} of sales ({pct(r.knownProfit / r.knownNet)}).
        </p>
      )}
      {r.rows.length > 0 && <ShareBars rows={r.rows.slice(0, 10).map((x) => ({ label: x.name, value: x.net, note: `${x.qty} sold` }))} />}
      <div className="table-wrap">
        <table className="admin-table compact report">
          <thead>
            <tr>
              <th>Product / service</th>
              <th className="num">Qty</th>
              <th className="num">Sales (excl. VAT)</th>
              <th className="num">Cost</th>
              <th className="num">Gross profit</th>
              <th className="num">Margin</th>
            </tr>
          </thead>
          <tbody>
            {r.rows.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  No sales in this period.
                </td>
              </tr>
            )}
            {r.rows.map((x) => (
              <tr key={x.key}>
                <td>{x.itemId ? <Link href={`/admin/inventory/${x.itemId}`}>{x.name}</Link> : x.name}</td>
                <td className="num">{x.qty}</td>
                <td className="num">{formatKes(x.net, false)}</td>
                <td className="num">{x.profit === null ? "—" : formatKes(x.cost, false)}</td>
                <td className={`num${x.profit !== null && x.profit < 0 ? " neg" : ""}`}>{x.profit === null ? "—" : formatKes(x.profit, false)}</td>
                <td className="num">{pct(x.margin)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">Cost and profit show for inventory items with a cost price. Custom lines and services without a cost show “—”. Credit notes are deducted.</p>
    </section>
  );
}

export function SpendingView({ expenses, contacts, from, to, qs }: Data) {
  const r = spending(expenses, contacts, from, to);
  return (
    <div className="report-grid">
      <section className="panel">
        <div className="panel-head">
          <h2>Spending by category</h2>
          <a href={`/admin/finance-export/spending?${qs}`} className="btn btn-outline btn-sm">
            Download CSV
          </a>
        </div>
        {r.byCategory.length > 0 && <ShareBars color="#d97706" rows={r.byCategory.map((c) => ({ label: c.category, value: c.net, note: pct(c.share) }))} />}
        <table className="admin-table compact report">
          <tbody>
            {r.byCategory.length === 0 && (
              <tr>
                <td className="muted">No expenses in this period.</td>
              </tr>
            )}
            {r.byCategory.map((c) => (
              <tr key={c.category}>
                <td>
                  {c.category}
                  <small>{c.count} expenses</small>
                </td>
                <td className="num">{formatKes(c.net, false)}</td>
              </tr>
            ))}
            <tr className="sum-row grand">
              <th>Total (excl. VAT)</th>
              <td className="num">{formatKes(r.total, false)}</td>
            </tr>
          </tbody>
        </table>
      </section>
      <section className="panel">
        <h2>Spending by supplier</h2>
        <table className="admin-table compact report">
          <thead>
            <tr>
              <th>Supplier</th>
              <th className="num">Excl. VAT</th>
              <th className="num">VAT</th>
              <th className="num">Unpaid</th>
            </tr>
          </thead>
          <tbody>
            {r.bySupplier.map((s) => (
              <tr key={s.supplier?.id ?? "none"}>
                <td>
                  {s.supplier?.name ?? <span className="muted">No supplier</span>}
                  <small>{s.count} expenses</small>
                </td>
                <td className="num">{formatKes(s.net, false)}</td>
                <td className="num">{formatKes(s.vat, false)}</td>
                <td className="num">{s.unpaid ? formatKes(s.unpaid, false) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

export function PayablesView({ expenses, contacts }: Data) {
  const rows = payablesAging(expenses, contacts);
  const sum = (k: "current" | "d30" | "d60" | "d90" | "total") => rows.reduce((n, r) => n + r[k], 0);
  const bills = expenses.filter((e) => e.status === "unpaid").sort((a, b) => (a.due_date ?? a.date).localeCompare(b.due_date ?? b.date));
  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <h2>Money we owe suppliers (by days overdue)</h2>
          <a href="/admin/finance-export/payables" className="btn btn-outline btn-sm">
            Download CSV
          </a>
        </div>
        <div className="table-wrap">
          <table className="admin-table compact report">
            <thead>
              <tr>
                <th>Supplier</th>
                <th className="num">Not yet due</th>
                <th className="num">1–30 days</th>
                <th className="num">31–60 days</th>
                <th className="num">Over 60 days</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted">
                    No unpaid bills. 🎉
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.supplier?.id ?? "none"}>
                  <td>{r.supplier?.name ?? "No supplier"}</td>
                  <td className="num">{formatKes(r.current, false)}</td>
                  <td className="num">{formatKes(r.d30, false)}</td>
                  <td className="num">{formatKes(r.d60, false)}</td>
                  <td className={`num${r.d90 > 0 ? " danger-text" : ""}`}>{formatKes(r.d90, false)}</td>
                  <td className="num">
                    <strong>{formatKes(r.total, false)}</strong>
                  </td>
                </tr>
              ))}
              {rows.length > 0 && (
                <tr className="sum-row grand">
                  <th>Total</th>
                  <td className="num">{formatKes(sum("current"), false)}</td>
                  <td className="num">{formatKes(sum("d30"), false)}</td>
                  <td className="num">{formatKes(sum("d60"), false)}</td>
                  <td className="num">{formatKes(sum("d90"), false)}</td>
                  <td className="num">{formatKes(sum("total"), false)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      {bills.length > 0 && (
        <section className="panel">
          <h2>Bills by due date</h2>
          <table className="admin-table compact report">
            <tbody>
              {bills.map((e) => (
                <tr key={e.id}>
                  <td>
                    {e.category}
                    {e.description ? ` – ${e.description}` : ""}
                    <small>{contacts.find((c) => c.id === e.supplier_id)?.name ?? ""}</small>
                  </td>
                  <td>{e.due_date ? shortDate(e.due_date) : "No due date"}</td>
                  <td className="num">{formatKes(e.amount, false)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Link href="/admin/finance/expenses?show=unpaid" className="small-link">
            Mark bills as paid →
          </Link>
        </section>
      )}
    </>
  );
}
