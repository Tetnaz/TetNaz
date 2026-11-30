import Link from "next/link";
import { ConfirmButton } from "@/components/admin/FormBits";
import { RecurringForm } from "@/components/admin/AutomationForms";
import { formatKes, getContacts, shortDate } from "@/lib/finance";
import { calcTotals } from "@/lib/money";
import { EXPENSE_MODES, FREQUENCIES, INVOICE_MODES, getRecurring, type ExpenseTemplate, type InvoiceTemplate, type Recurring } from "@/lib/recurring";
import { deleteRecurringAction, runRecurringNowAction } from "../../../automation-actions";

export const metadata = { title: "Recurring" };

type Props = { searchParams: Promise<{ edit?: string; saved?: string; deleted?: string; ran?: string }> };

export default async function RecurringPage({ searchParams }: Props) {
  const p = await searchParams;
  let missing = false;
  const [list, contacts] = await Promise.all([
    getRecurring().catch(() => {
      missing = true;
      return [] as Recurring[];
    }),
    getContacts(),
  ]);
  const editing = list.find((r) => r.id === p.edit);
  const who = (r: Recurring) =>
    r.kind === "invoice" ? contacts.find((c) => c.id === (r.template as InvoiceTemplate).customer_id)?.name : contacts.find((c) => c.id === (r.template as ExpenseTemplate).supplier_id)?.name;
  const amount = (r: Recurring) => (r.kind === "invoice" ? calcTotals((r.template as InvoiceTemplate).items, (r.template as InvoiceTemplate).discount).total : (r.template as ExpenseTemplate).amount);
  const modeLabel = (r: Recurring) => [...INVOICE_MODES, ...EXPENSE_MODES].find(([k]) => k === r.mode)?.[1] ?? r.mode;
  const monthly = list
    .filter((r) => r.active)
    .reduce(
      (acc, r) => {
        const per = r.frequency === "weekly" ? 52 / 12 : r.frequency === "monthly" ? 1 : r.frequency === "quarterly" ? 1 / 3 : 1 / 12;
        acc[r.kind] += amount(r) * per;
        return acc;
      },
      { invoice: 0, expense: 0 }
    );

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Recurring invoices &amp; bills</h1>
          <p>
            Created automatically every morning. To start one, open an invoice or expense and click <strong>Repeat</strong>.
          </p>
        </div>
        <form action={runRecurringNowAction}>
          <button type="submit" className="btn btn-outline">
            Create anything due now
          </button>
        </form>
      </header>
      {missing && <div className="form-status err">The database is still being updated. Reload in a moment to enable recurring invoices and bills.</div>}
      {p.saved && <div className="form-status ok">Saved. Anything already due has been created.</div>}
      {p.deleted && <div className="form-status ok">Stopped and removed. Invoices and expenses already created are kept.</div>}
      {p.ran !== undefined && <div className="form-status ok">{p.ran === "0" ? "Nothing was due." : `${p.ran} created.`}</div>}

      <div className="kpi-grid">
        <div className="kpi pos">
          <span>Recurring income</span>
          <strong>{formatKes(monthly.invoice)}</strong>
          <small>per month, incl. VAT</small>
        </div>
        <div className="kpi neg">
          <span>Recurring costs</span>
          <strong>{formatKes(monthly.expense)}</strong>
          <small>per month</small>
        </div>
      </div>

      <div className="admin-grid">
        <div className="admin-main">
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>How often</th>
                  <th>Next</th>
                  <th className="num">Amount</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      Nothing repeats yet. Good candidates: monthly service contracts, equipment rental, rent, internet, insurance.
                    </td>
                  </tr>
                )}
                {list.map((r) => (
                  <tr key={r.id} className={r.active ? "" : "muted"}>
                    <td>
                      <span className="row-title">{r.name}</span>
                      <small>
                        {r.kind === "invoice" ? "Invoice" : "Expense"}
                        {who(r) ? ` · ${who(r)}` : ""} · {modeLabel(r)}
                      </small>
                      <small>
                        {r.created_count} created{r.last_created ? `, last ${shortDate(r.last_created)}` : ""}
                      </small>
                    </td>
                    <td>
                      {FREQUENCIES[r.frequency]}
                      {r.end_date && <small>until {shortDate(r.end_date)}</small>}
                    </td>
                    <td>{r.active ? shortDate(r.next_date) : <span className="badge muted">Paused</span>}</td>
                    <td className="num">{formatKes(amount(r), false)}</td>
                    <td className="row-actions">
                      <Link href={`/admin/finance/recurring?edit=${r.id}`} className="btn btn-outline btn-sm">
                        Edit
                      </Link>
                      <form action={deleteRecurringAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <ConfirmButton message={`Stop “${r.name}”? Documents already created are kept.`}>×</ConfirmButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <aside className="admin-side">
          {editing ? (
            <div className="panel">
              <h2>Edit “{editing.name}”</h2>
              <RecurringForm
                key={editing.id}
                kind={editing.kind}
                recurring={editing}
                defaultName={editing.name}
                defaultNext={editing.next_date}
                modes={editing.kind === "invoice" ? INVOICE_MODES : EXPENSE_MODES}
                frequencies={FREQUENCIES}
              />
              <Link href="/admin/finance/recurring" className="small-link">
                Cancel
              </Link>
            </div>
          ) : (
            <div className="panel small muted">
              <h2>How it works</h2>
              <p>Each morning, every schedule that is due creates its invoice or expense: as a draft for you to check, issued, or issued and emailed to the customer.</p>
              <p>Change the amount or lines by editing the next draft, or stop the schedule and start a new one from an updated invoice.</p>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
