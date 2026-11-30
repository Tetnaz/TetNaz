import Link from "next/link";
import {
  accountBalances,
  formatKes,
  getAccounts,
  getContacts,
  getExpenses,
  getInvoices,
  getPayments,
  getTransfers,
  period,
  profitAndLoss,
  receivablesAging,
  shortDate,
  vatSummary,
} from "@/lib/finance";
import { getItemsSafe } from "@/lib/inventory";
import { salesByCustomer, totalCash } from "@/lib/reports";
import {
  CustomersView,
  ItemsView,
  PayablesView,
  SnapshotView,
  SpendingView,
} from "./views";

export const metadata = { title: "Reports" };

const PERIODS = [
  ["this-month", "This month"],
  ["last-month", "Last month"],
  ["this-year", "This year"],
  ["last-year", "Last year"],
  ["custom", "Custom"],
] as const;

const monthName = (m: string) =>
  new Date(m + "-01T00:00:00").toLocaleDateString("en-KE", {
    month: "long",
    year: "numeric",
  });

const VIEWS = [
  ["overview", "Overview"],
  ["snapshot", "Snapshot"],
  ["customers", "Sales by customer"],
  ["items", "Sales by item"],
  ["spending", "Spending"],
  ["payables", "Bills to pay"],
] as const;

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    p?: string;
    from?: string;
    to?: string;
    view?: string;
  }>;
}) {
  const q = await searchParams;
  const view = VIEWS.some(([k]) => k === q.view) ? q.view! : "overview";
  const key = PERIODS.some(([k]) => k === q.p) ? q.p! : "this-month";
  const range = period(key, q.from, q.to);
  const [invoices, expenses, payments, customers, allContacts] =
    await Promise.all([
      getInvoices(),
      getExpenses(),
      getPayments(),
      getContacts("customer"),
      getContacts(),
    ]);
  const pl = profitAndLoss(invoices, expenses, range.from, range.to);
  const vat = vatSummary(invoices, expenses, range.from, range.to);
  const aging = receivablesAging(invoices, customers);
  const cashIn = payments
    .filter((p) => p.date >= range.from && p.date <= range.to)
    .reduce((n, p) => n + p.amount, 0);
  const cashOut = expenses
    .filter(
      (e) => e.status === "paid" && e.date >= range.from && e.date <= range.to,
    )
    .reduce((n, e) => n + e.amount, 0);
  const top = salesByCustomer(invoices, customers, range.from, range.to)
    .rows.filter((r) => r.net > 0 && r.customer)
    .slice(0, 8)
    .map((r) => ({ c: r.customer!, total: r.net }));
  const viewQs = view === "overview" ? "" : `&view=${view}`;
  const data = {
    invoices,
    expenses,
    payments,
    contacts: allContacts,
    from: range.from,
    to: range.to,
    qs: `from=${range.from}&to=${range.to}`,
  };
  let extra: React.ReactNode = null;
  if (view === "snapshot") {
    const [accounts, transfers] = await Promise.all([
      getAccounts(true),
      getTransfers(),
    ]);
    const cash = totalCash(
      accountBalances(accounts, payments, expenses, transfers),
    );
    const owedNow = aging.reduce((n, r) => n + r.total, 0);
    const overdueNow = aging.reduce((n, r) => n + r.d30 + r.d60 + r.d90, 0);
    extra = (
      <SnapshotView
        {...data}
        cash={cash}
        owed={owedNow}
        overdue={overdueNow}
        monthNow={period("this-month")}
        monthBefore={period("last-month")}
        yearRange={period("this-year")}
      />
    );
  } else if (view === "customers") extra = <CustomersView {...data} />;
  else if (view === "items")
    extra = (
      <ItemsView
        {...data}
        items={(await getItemsSafe()).map((i) => ({
          id: i.id,
          name: i.name,
          cost_price: i.cost_price,
        }))}
      />
    );
  else if (view === "spending") extra = <SpendingView {...data} />;
  else if (view === "payables") extra = <PayablesView {...data} />;
  const qs = `from=${range.from}&to=${range.to}`;
  const agingTotal = (k: "current" | "d30" | "d60" | "d90" | "total") =>
    aging.reduce((n, r) => n + r[k], 0);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Reports</h1>
          <p>
            {view === "snapshot"
              ? "This month, right now and this year so far"
              : view === "payables"
                ? "Unpaid supplier bills as of today"
                : `${range.label}: ${shortDate(range.from)} – ${shortDate(range.to)}`}
          </p>
        </div>
      </header>
      <nav className="tab-links report-tabs" aria-label="Report">
        {VIEWS.map(([k, label]) => (
          <Link
            key={k}
            href={`/admin/finance/reports?p=${key}${key === "custom" ? `&from=${range.from}&to=${range.to}` : ""}${k === "overview" ? "" : `&view=${k}`}`}
            aria-current={view === k ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {view !== "snapshot" && view !== "payables" && (
        <div className="list-tools">
          <nav className="tab-links" aria-label="Period">
            {PERIODS.filter(([k]) => k !== "custom").map(([k, label]) => (
              <Link
                key={k}
                href={`/admin/finance/reports?p=${k}${viewQs}`}
                aria-current={key === k ? "page" : undefined}
              >
                {label}
              </Link>
            ))}
          </nav>
          <form className="admin-search date-range">
            <input type="hidden" name="p" value="custom" />
            {view !== "overview" && (
              <input type="hidden" name="view" value={view} />
            )}
            <input
              type="date"
              name="from"
              defaultValue={range.from}
              aria-label="From"
            />
            <input
              type="date"
              name="to"
              defaultValue={range.to}
              aria-label="To"
            />
            <button type="submit" className="btn btn-outline btn-sm">
              Apply
            </button>
          </form>
        </div>
      )}
      {view !== "overview" ? (
        extra
      ) : (
        <>
          <div className="kpi-grid">
            <div className="kpi">
              <span>Income (excl. VAT)</span>
              <strong>{formatKes(pl.income)}</strong>
            </div>
            <div className="kpi">
              <span>Expenses (excl. VAT)</span>
              <strong>{formatKes(pl.costs)}</strong>
            </div>
            <div className={`kpi ${pl.net < 0 ? "neg" : "pos"}`}>
              <span>Net profit</span>
              <strong>{formatKes(pl.net)}</strong>
            </div>
            <div className="kpi">
              <span>Cash in / out</span>
              <strong>{formatKes(cashIn - cashOut)}</strong>
              <small>
                {formatKes(cashIn, false)} in · {formatKes(cashOut, false)} out
              </small>
            </div>
          </div>

          <div className="report-grid">
            <section className="panel">
              <h2>Profit &amp; loss</h2>
              <table className="admin-table compact report">
                <tbody>
                  <tr className="section-row">
                    <th colSpan={2}>Income</th>
                  </tr>
                  <tr>
                    <td>Sales ({pl.invoices} invoices)</td>
                    <td className="num">{formatKes(pl.income, false)}</td>
                  </tr>
                  <tr className="section-row">
                    <th colSpan={2}>Expenses</th>
                  </tr>
                  {pl.byCategory.length === 0 && (
                    <tr>
                      <td className="muted">No expenses</td>
                      <td />
                    </tr>
                  )}
                  {pl.byCategory.map((r) => (
                    <tr key={r.category}>
                      <td>{r.category}</td>
                      <td className="num">{formatKes(r.amount, false)}</td>
                    </tr>
                  ))}
                  <tr className="sum-row">
                    <th>Total expenses</th>
                    <td className="num">{formatKes(pl.costs, false)}</td>
                  </tr>
                  <tr className="sum-row grand">
                    <th>Net profit</th>
                    <td className="num">{formatKes(pl.net, false)}</td>
                  </tr>
                </tbody>
              </table>
              <p className="muted small">
                Income is counted when invoices are issued (accrual basis);
                amounts exclude VAT.
              </p>
            </section>

            <section className="panel" id="vat">
              <h2>VAT summary</h2>
              <table className="admin-table compact report">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th className="num">Output (sales)</th>
                    <th className="num">Input (purchases)</th>
                    <th className="num">Payable</th>
                  </tr>
                </thead>
                <tbody>
                  {vat.rows.length === 0 && (
                    <tr>
                      <td colSpan={4} className="muted">
                        No VAT in this period.
                      </td>
                    </tr>
                  )}
                  {vat.rows.map((r) => (
                    <tr key={r.month}>
                      <td>{monthName(r.month)}</td>
                      <td className="num">{formatKes(r.output, false)}</td>
                      <td className="num">{formatKes(r.input, false)}</td>
                      <td className="num">{formatKes(r.net, false)}</td>
                    </tr>
                  ))}
                  <tr className="sum-row grand">
                    <th>Total</th>
                    <td className="num">{formatKes(vat.output, false)}</td>
                    <td className="num">{formatKes(vat.input, false)}</td>
                    <td className="num">{formatKes(vat.net, false)}</td>
                  </tr>
                </tbody>
              </table>
              <p className="muted small">
                A guide for your VAT return (due by the 20th of the following
                month). Check figures against eTIMS before filing.
              </p>
            </section>

            <section className="panel wide" id="owed">
              <h2>Money owed to us (by days overdue)</h2>
              <div className="table-wrap">
                <table className="admin-table compact report">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th className="num">Not yet due</th>
                      <th className="num">1–30 days</th>
                      <th className="num">31–60 days</th>
                      <th className="num">Over 60 days</th>
                      <th className="num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {aging.length === 0 && (
                      <tr>
                        <td colSpan={6} className="muted">
                          Nobody owes anything. 🎉
                        </td>
                      </tr>
                    )}
                    {aging.map((r) => (
                      <tr key={r.customer?.id}>
                        <td>
                          <Link
                            href={`/admin/finance/contacts/${r.customer?.id}`}
                          >
                            {r.customer?.name}
                          </Link>
                        </td>
                        <td className="num">{formatKes(r.current, false)}</td>
                        <td className="num">{formatKes(r.d30, false)}</td>
                        <td className="num">{formatKes(r.d60, false)}</td>
                        <td className={`num${r.d90 > 0 ? " danger-text" : ""}`}>
                          {formatKes(r.d90, false)}
                        </td>
                        <td className="num">
                          <strong>{formatKes(r.total, false)}</strong>
                        </td>
                      </tr>
                    ))}
                    {aging.length > 0 && (
                      <tr className="sum-row grand">
                        <th>Total</th>
                        <td className="num">
                          {formatKes(agingTotal("current"), false)}
                        </td>
                        <td className="num">
                          {formatKes(agingTotal("d30"), false)}
                        </td>
                        <td className="num">
                          {formatKes(agingTotal("d60"), false)}
                        </td>
                        <td className="num">
                          {formatKes(agingTotal("d90"), false)}
                        </td>
                        <td className="num">
                          {formatKes(agingTotal("total"), false)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="muted small">
                As of today, whatever period is selected.
              </p>
            </section>

            <section className="panel">
              <h2>Top customers</h2>
              {top.length === 0 ? (
                <p className="muted small">No sales in this period.</p>
              ) : (
                <ul className="balance-list">
                  {top.map((r) => (
                    <li key={r.c.id}>
                      <Link href={`/admin/finance/contacts/${r.c.id}`}>
                        {r.c.name}
                      </Link>
                      <strong>{formatKes(r.total)}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel">
              <h2>Export for your accountant</h2>
              <p className="muted small">
                CSV files open in Excel or Google Sheets. They cover the
                selected period.
              </p>
              <div className="export-links">
                <a
                  href={`/admin/finance-export/invoices?${qs}`}
                  className="btn btn-outline btn-sm"
                >
                  Invoices (CSV)
                </a>
                <a
                  href={`/admin/finance-export/payments?${qs}`}
                  className="btn btn-outline btn-sm"
                >
                  Payments (CSV)
                </a>
                <a
                  href={`/admin/finance-export/expenses?${qs}`}
                  className="btn btn-outline btn-sm"
                >
                  Expenses (CSV)
                </a>
                <a
                  href={`/admin/finance-export/credit-notes?${qs}`}
                  className="btn btn-outline btn-sm"
                >
                  Credit notes (CSV)
                </a>
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
