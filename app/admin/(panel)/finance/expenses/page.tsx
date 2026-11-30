import Link from "next/link";
import { ConfirmButton } from "@/components/admin/FormBits";
import { ExpenseForm } from "@/components/admin/FinanceForms";
import { EXPENSE_CATEGORIES, formatKes, getAccounts, getBilling, getContacts, getExpenses, shortDate, today } from "@/lib/finance";
import { deleteExpenseAction, payExpenseAction } from "../../../finance-actions";

export const metadata = { title: "Expenses" };

type Props = { searchParams: Promise<{ show?: string; category?: string; edit?: string; saved?: string; deleted?: string; error?: string }> };

export default async function ExpensesPage({ searchParams }: Props) {
  const p = await searchParams;
  const [expenses, suppliers, accounts, billing] = await Promise.all([getExpenses(), getContacts("supplier"), getAccounts(), getBilling()]);
  const show = p.show === "unpaid" ? "unpaid" : "all";
  const list = expenses.filter((e) => (show === "all" || e.status === "unpaid") && (!p.category || e.category === p.category));
  const editing = p.edit ? expenses.find((e) => e.id === p.edit) : undefined;
  const supplier = (id: string | null) => suppliers.find((s) => s.id === id)?.name;
  const account = (id: string | null) => accounts.find((a) => a.id === id)?.name;
  const opts = (rows: { id: string; name: string }[]) => rows.map((r) => ({ id: r.id, name: r.name }));
  const t = today();

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Expenses &amp; bills</h1>
          <p>
            {list.length} shown · {formatKes(list.reduce((n, e) => n + e.amount, 0))}
          </p>
        </div>
      </header>
      {p.saved && <div className="form-status ok">Saved.</div>}
      {p.deleted && <div className="form-status ok">Deleted.</div>}
      {p.error && <div className="form-status err">{p.error}</div>}
      <div className="list-tools">
        <nav className="tab-links" aria-label="Filter">
          <Link href="/admin/finance/expenses" aria-current={show === "all" ? "page" : undefined}>
            All
          </Link>
          <Link href="/admin/finance/expenses?show=unpaid" aria-current={show === "unpaid" ? "page" : undefined}>
            Unpaid bills <span>{expenses.filter((e) => e.status === "unpaid").length}</span>
          </Link>
        </nav>
        <form className="admin-search">
          <input type="hidden" name="show" value={show} />
          <select name="category" defaultValue={p.category ?? ""} aria-label="Category" className="inline-select">
            <option value="">All categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button type="submit" className="btn btn-outline btn-sm">
            Filter
          </button>
        </form>
      </div>
      <div className="admin-grid">
        <div className="admin-main">
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Expense</th>
                  <th>Status</th>
                  <th className="num">Amount</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      No expenses yet.
                    </td>
                  </tr>
                )}
                {list.map((e) => (
                  <tr key={e.id}>
                    <td>{shortDate(e.date)}</td>
                    <td>
                      <span className="row-title">{e.description || e.category}</span>
                      <small>
                        {e.category}
                        {supplier(e.supplier_id) && ` · ${supplier(e.supplier_id)}`}
                        {e.reference && ` · ${e.reference}`}
                      </small>
                      {e.attachment && (
                        <a href={`/admin/finance-file/${e.attachment}`} target="_blank" className="attach-link">
                          📎 Receipt
                        </a>
                      )}
                      {e.recurring_id && <small className="muted">Repeats automatically</small>}
                    </td>
                    <td>
                      {e.status === "paid" ? (
                        <span className="badge live">Paid{account(e.account_id) ? ` · ${account(e.account_id)}` : ""}</span>
                      ) : (
                        <span className={`badge ${e.due_date && e.due_date < t ? "danger" : "warn"}`}>Unpaid{e.due_date ? ` · due ${shortDate(e.due_date)}` : ""}</span>
                      )}
                    </td>
                    <td className="num">
                      {formatKes(e.amount, false)}
                      {e.vat_amount > 0 && <small>VAT {formatKes(e.vat_amount, false)}</small>}
                    </td>
                    <td className="row-actions">
                      {e.status === "unpaid" && (
                        <form action={payExpenseAction} className="role-form">
                          <input type="hidden" name="id" value={e.id} />
                          <select name="account_id" defaultValue={accounts[0]?.id ?? ""} aria-label="Paid from">
                            <option value="">Paid from…</option>
                            {accounts.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name}
                              </option>
                            ))}
                          </select>
                          <button type="submit" className="btn btn-primary btn-sm">
                            Mark paid
                          </button>
                        </form>
                      )}
                      <Link href={`/admin/finance/expenses?edit=${e.id}`} className="btn btn-outline btn-sm">
                        Edit
                      </Link>
                      {!e.recurring_id && (
                        <Link href={`/admin/finance/recurring/new?expense=${e.id}`} className="btn btn-outline btn-sm" title="Record this expense automatically every week, month, quarter or year">
                          Repeat
                        </Link>
                      )}
                      <form action={deleteExpenseAction}>
                        <input type="hidden" name="id" value={e.id} />
                        <ConfirmButton message="Delete this expense?">×</ConfirmButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <aside className="admin-side">
          <div className="panel">
            <h2>{editing ? "Edit expense" : "Add an expense"}</h2>
            <ExpenseForm
              key={editing?.id ?? "new"}
              expense={editing}
              suppliers={opts(suppliers)}
              accounts={opts(accounts)}
              categories={EXPENSE_CATEGORIES}
              today={t}
              vatRegistered={billing.vatRegistered}
            />
            {editing && (
              <Link href="/admin/finance/expenses" className="small-link">
                Cancel editing
              </Link>
            )}
            <p className="muted small" style={{ marginTop: 12 }}>
              New supplier? Add it under <Link href="/admin/finance/contacts?type=supplier">Customers &amp; Suppliers</Link>.
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
