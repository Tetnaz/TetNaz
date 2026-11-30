import Link from "next/link";
import { BalanceLine, FlowColumns } from "@/components/admin/Charts";
import { accountBalances, formatKes, getAccounts, getBilling, getContacts, getExpenses, getInvoices, getPayments, getTransfers, shortDate } from "@/lib/finance";
import { getRecurring, type Recurring } from "@/lib/recurring";
import { cashForecast, cashHistory, totalCash, vatDueSoon } from "@/lib/reports";
import { getVatReturns } from "@/lib/vat";

export const metadata = { title: "Cash flow" };

type Props = { searchParams: Promise<{ weeks?: string; overdue?: string; typical?: string; applied?: string }> };

const short = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-KE", { day: "numeric", month: "short" });
const monthShort = (m: string) => new Date(m + "-01T00:00:00").toLocaleDateString("en-KE", { month: "short" });

export default async function CashflowPage({ searchParams }: Props) {
  const p = await searchParams;
  const weeks = p.weeks === "4" ? 4 : p.weeks === "26" ? 26 : 13;
  // Checkboxes: on by default; once the form is applied, only what is ticked.
  const includeOverdue = p.applied ? p.overdue === "1" : true;
  const includeTypical = p.applied ? p.typical === "1" : true;
  const [accounts, payments, expenses, transfers, invoices, contacts, billing, recurring, filed] = await Promise.all([
    getAccounts(true),
    getPayments(),
    getExpenses(),
    getTransfers(),
    getInvoices(),
    getContacts(),
    getBilling(),
    getRecurring().catch(() => [] as Recurring[]),
    getVatReturns().catch(() => []),
  ]);
  const balances = accountBalances(accounts, payments, expenses, transfers);
  const cash = totalCash(balances);
  const vatDue = vatDueSoon(invoices, expenses, billing.vatRegistered, new Set(filed.map((f) => f.period)));
  const f = cashForecast({ startBalance: cash, invoices, expenses, recurring, contacts, weeks, includeOverdue, includeTypical, vatDue });
  const firstNegative = f.rows.find((r) => r.closing < 0);
  const history = cashHistory(payments, expenses, 12);
  const overdueIn = f.rows[0]?.items.filter((i) => i.overdue && i.amount > 0).reduce((n, i) => n + i.amount, 0) ?? 0;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Cash flow</h1>
          <p>Where your cash is heading over the next {weeks} weeks, from what customers owe, bills to pay, recurring invoices and bills, and VAT.</p>
        </div>
      </header>

      <form className="admin-search date-range filter-row">
        <input type="hidden" name="applied" value="1" />
        <select name="weeks" defaultValue={String(weeks)} aria-label="Period">
          <option value="4">Next 4 weeks</option>
          <option value="13">Next 3 months</option>
          <option value="26">Next 6 months</option>
        </select>
        <label className="check small">
          <input type="checkbox" name="overdue" value="1" defaultChecked={includeOverdue} /> Expect overdue invoices to be paid this week
        </label>
        <label className="check small">
          <input type="checkbox" name="typical" value="1" defaultChecked={includeTypical} /> Include everyday spending ({formatKes(f.typicalWeekly)}/week)
        </label>
        <button type="submit" className="btn btn-outline btn-sm">
          Update
        </button>
      </form>

      <div className="kpi-grid">
        <div className="kpi">
          <span>Cash today</span>
          <strong>{formatKes(cash)}</strong>
          <small>
            all accounts in <Link href="/admin/finance/accounts">Bank &amp; Cash</Link>
          </small>
        </div>
        <div className="kpi pos">
          <span>Expected in</span>
          <strong>{formatKes(f.totalIn)}</strong>
          <small>{overdueIn > 0 ? `incl. ${formatKes(overdueIn)} overdue` : "from invoices and recurring invoices"}</small>
        </div>
        <div className="kpi">
          <span>Expected out</span>
          <strong>{formatKes(f.totalOut)}</strong>
          <small>bills, recurring costs, VAT{includeTypical ? ", everyday spending" : ""}</small>
        </div>
        <div className={`kpi${f.lowest.closing < 0 ? " neg" : ""}`}>
          <span>Lowest point</span>
          <strong>{formatKes(f.lowest.closing)}</strong>
          <small>
            week of {short(f.lowest.start)}
            {f.lowest.closing < 0 ? " · below zero" : ""}
          </small>
        </div>
      </div>

      {firstNegative && (
        <div className="form-status err">
          ⚠ Cash is projected to go below zero in the week of {shortDate(firstNegative.start)} ({formatKes(firstNegative.closing)}). Chase what customers owe, or plan when to pay
          bills.
        </div>
      )}

      <section className="panel">
        <h2>Projected cash balance</h2>
        <BalanceLine
          title={`Projected cash balance for the next ${weeks} weeks`}
          data={f.rows.map((r) => ({ label: short(r.start), sub: `Week of ${short(r.start)} – ${short(r.end)}`, value: r.closing, inflow: r.inflow, outflow: r.outflow }))}
        />
        <div className="table-wrap">
          <table className="admin-table compact report">
            <thead>
              <tr>
                <th>Week</th>
                <th className="num">Coming in</th>
                <th className="num">Going out</th>
                <th className="num">Closing balance</th>
              </tr>
            </thead>
            <tbody>
              {f.rows.map((r) => (
                <tr key={r.start}>
                  <td>
                    <details className="week-details">
                      <summary>
                        {short(r.start)} – {short(r.end)} <small>({r.items.length})</small>
                      </summary>
                      {r.items.length === 0 ? (
                        <p className="muted small">Nothing expected.</p>
                      ) : (
                        <ul>
                          {r.items.map((it, i) => (
                            <li key={i}>
                              <span>
                                {it.href ? <Link href={it.href}>{it.label}</Link> : it.label}
                                {it.overdue && <em className="neg"> overdue</em>}
                              </span>
                              <strong className={it.amount < 0 ? "neg" : "pos"}>
                                {it.amount < 0 ? "−" : "+"}
                                {formatKes(Math.abs(it.amount), false)}
                              </strong>
                            </li>
                          ))}
                        </ul>
                      )}
                    </details>
                  </td>
                  <td className="num pos">{formatKes(r.inflow, false)}</td>
                  <td className="num">{formatKes(r.outflow, false)}</td>
                  <td className={`num${r.closing < 0 ? " neg" : ""}`}>
                    <strong>{formatKes(r.closing, false)}</strong>
                    {r.closing < 0 && <small>below zero</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <h2>Cash in and out, last 12 months</h2>
        <FlowColumns title="Money received and paid out per month, last 12 months" data={history.map((h) => ({ label: monthShort(h.month), in: h.in, out: h.out }))} />
        <div className="table-wrap">
          <table className="admin-table compact report">
            <thead>
              <tr>
                <th>Month</th>
                <th className="num">Money in</th>
                <th className="num">Money out</th>
                <th className="num">Net</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.month}>
                  <td>{new Date(h.month + "-01T00:00:00").toLocaleDateString("en-KE", { month: "long", year: "numeric" })}</td>
                  <td className="num">{formatKes(h.in, false)}</td>
                  <td className="num">{formatKes(h.out, false)}</td>
                  <td className={`num${h.net < 0 ? " neg" : ""}`}>{formatKes(h.net, false)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">Money in = payments recorded on invoices. Money out = paid expenses and bills. Transfers between your own accounts are left out.</p>
      </section>

      <p className="muted small">
        How the forecast works: customers are expected to pay on the invoice due date and bills are paid on theirs; recurring invoices are paid by their due date and recurring
        bills when due; VAT for months not yet filed is estimated and due on the 20th. Everyday spending is the average of paid expenses (not bills or recurring) over the last
        90 days.
      </p>
    </>
  );
}
