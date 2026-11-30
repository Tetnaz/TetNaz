import Link from "next/link";
import {
  accountBalances,
  balanceDue,
  formatKes,
  getAccounts,
  getContacts,
  getExpenses,
  getInvoices,
  getPayments,
  getTransfers,
  invoiceState,
  isIssued,
  period,
  profitAndLoss,
  receivablesAging,
  shortDate,
  vatSummary,
} from "@/lib/finance";

export const metadata = { title: "Finance" };

export default async function FinanceOverview() {
  const [invoices, payments, expenses, accounts, transfers, customers] = await Promise.all([
    getInvoices(),
    getPayments(),
    getExpenses(),
    getAccounts(),
    getTransfers(),
    getContacts("customer"),
  ]);
  const month = period("this-month");
  const pl = profitAndLoss(invoices, expenses, month.from, month.to);
  const vat = vatSummary(invoices, expenses, month.from, month.to);
  const received = payments.filter((p) => p.date >= month.from && p.date <= month.to).reduce((n, p) => n + p.amount, 0);
  const aging = receivablesAging(invoices, customers);
  const owed = aging.reduce((n, r) => n + r.total, 0);
  const overdue = aging.reduce((n, r) => n + r.d30 + r.d60 + r.d90, 0);
  const bills = expenses.filter((e) => e.status === "unpaid");
  const balances = accountBalances(accounts, payments, expenses, transfers);
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? "—";
  const recent = invoices.filter((i) => i.kind === "invoice").slice(0, 6);
  const openQuotes = invoices.filter((i) => i.kind === "quote" && (i.status === "sent" || i.status === "draft"));

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Finance</h1>
          <p>
            {month.label}: {shortDate(month.from)} – {shortDate(month.to)}
          </p>
        </div>
        <div className="row-actions">
          <Link href="/admin/finance/invoices/new?kind=quote" className="btn btn-outline">
            + Quotation
          </Link>
          <Link href="/admin/finance/invoices/new?kind=invoice" className="btn btn-primary">
            + Invoice
          </Link>
          <Link href="/admin/finance/expenses" className="btn btn-outline">
            + Expense
          </Link>
        </div>
      </header>

      {accounts.length === 0 && (
        <div className="panel import-panel">
          <h2>Getting started</h2>
          <ol className="setup-steps">
            <li>
              Fill in your KRA PIN, bank and M-Pesa details in <Link href="/admin/finance/settings">Settings</Link>. They are printed on invoices.
            </li>
            <li>
              Add your bank, M-Pesa and cash accounts with their current balances in <Link href="/admin/finance/accounts">Bank &amp; Cash</Link>.
            </li>
            <li>
              Create your first <Link href="/admin/finance/invoices/new?kind=quote">quotation</Link> or <Link href="/admin/finance/invoices/new?kind=invoice">invoice</Link>.
            </li>
          </ol>
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi">
          <span>Invoiced this month</span>
          <strong>{formatKes(pl.income)}</strong>
          <small>{pl.invoices} invoices · excl. VAT</small>
        </div>
        <div className="kpi">
          <span>Received this month</span>
          <strong>{formatKes(received)}</strong>
          <small>payments recorded</small>
        </div>
        <div className="kpi">
          <span>Expenses this month</span>
          <strong>{formatKes(pl.costs)}</strong>
          <small>excl. VAT</small>
        </div>
        <div className={`kpi ${pl.net < 0 ? "neg" : "pos"}`}>
          <span>Profit this month</span>
          <strong>{formatKes(pl.net)}</strong>
          <small>invoiced − expenses</small>
        </div>
        <Link href="/admin/finance/reports?view=customers" className="kpi">
          <span>Customers owe</span>
          <strong>{formatKes(owed)}</strong>
          <small className={overdue > 0 ? "danger-text" : ""}>{formatKes(overdue)} overdue</small>
        </Link>
        <Link href="/admin/finance/expenses?show=unpaid" className="kpi">
          <span>Bills to pay</span>
          <strong>{formatKes(bills.reduce((n, e) => n + e.amount, 0))}</strong>
          <small>{bills.length} unpaid</small>
        </Link>
        <Link href={`/admin/finance/vat?month=${month.from.slice(0, 7)}`} className="kpi">
          <span>VAT this month</span>
          <strong>{formatKes(vat.net)}</strong>
          <small>
            {formatKes(vat.output, false)} out − {formatKes(vat.input, false)} in
          </small>
        </Link>
        <Link href="/admin/finance/invoices?kind=quote" className="kpi">
          <span>Open quotations</span>
          <strong>{openQuotes.length}</strong>
          <small>{formatKes(openQuotes.reduce((n, q) => n + q.total, 0))}</small>
        </Link>
      </div>

      <div className="admin-grid">
        <div className="admin-main">
          <div className="panel">
            <div className="panel-head">
              <h2>Recent invoices</h2>
              <Link href="/admin/finance/invoices?kind=invoice" className="small-link" style={{ marginTop: 0 }}>
                All invoices →
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="muted">No invoices yet.</p>
            ) : (
              <table className="admin-table compact">
                <tbody>
                  {recent.map((inv) => {
                    const st = invoiceState(inv);
                    return (
                      <tr key={inv.id}>
                        <td>
                          <Link href={`/admin/finance/invoices/${inv.id}`} className="row-title">
                            {inv.number}
                          </Link>
                          <small>{name(inv.customer_id)}</small>
                        </td>
                        <td>{shortDate(inv.issue_date)}</td>
                        <td>
                          <span className={`badge ${st.tone}`}>{st.label}</span>
                        </td>
                        <td className="num">{formatKes(isIssued(inv) && balanceDue(inv) > 0 ? balanceDue(inv) : inv.total)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
        <aside className="admin-side">
          <div className="panel">
            <div className="panel-head">
              <h2>Bank &amp; cash</h2>
              <Link href="/admin/finance/accounts" className="small-link" style={{ marginTop: 0 }}>
                Manage →
              </Link>
            </div>
            {balances.length === 0 ? (
              <p className="muted small">No accounts yet.</p>
            ) : (
              <ul className="balance-list">
                {balances.map((a) => (
                  <li key={a.id}>
                    <span>{a.name}</span>
                    <strong className={a.balance < 0 ? "danger-text" : ""}>{formatKes(a.balance)}</strong>
                  </li>
                ))}
                <li className="total">
                  <span>Total</span>
                  <strong>{formatKes(balances.reduce((n, a) => n + a.balance, 0))}</strong>
                </li>
              </ul>
            )}
            <Link href="/admin/finance/cashflow" className="small-link">
              Cash flow forecast →
            </Link>
          </div>
          {aging.length > 0 && (
            <div className="panel">
              <h2>Who owes the most</h2>
              <ul className="balance-list">
                {aging.slice(0, 5).map((r) => (
                  <li key={r.customer?.id}>
                    <Link href={`/admin/finance/contacts/${r.customer?.id}`}>{r.customer?.name}</Link>
                    <strong>{formatKes(r.total)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
