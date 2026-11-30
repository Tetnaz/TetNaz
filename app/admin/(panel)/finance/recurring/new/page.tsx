import Link from "next/link";
import { notFound } from "next/navigation";
import { RecurringForm } from "@/components/admin/AutomationForms";
import { formatKes, getAccounts, getContact, getExpenses, getInvoice } from "@/lib/finance";
import { EXPENSE_MODES, FREQUENCIES, INVOICE_MODES, advance } from "@/lib/recurring";

export const metadata = { title: "Repeat" };

export default async function NewRecurring({ searchParams }: { searchParams: Promise<{ invoice?: string; expense?: string }> }) {
  const p = await searchParams;
  if (p.invoice) {
    const inv = await getInvoice(p.invoice);
    if (!inv || inv.kind !== "invoice") notFound();
    const customer = await getContact(inv.customer_id);
    return (
      <>
        <header className="page-head">
          <div>
            <Link href={`/admin/finance/invoices/${inv.id}`} className="back">
              ← {inv.number}
            </Link>
            <h1>Repeat this invoice</h1>
            <p>
              {customer?.name} · {formatKes(inv.total)} · {inv.items.map((i) => i.description).join(", ").slice(0, 120)}
            </p>
          </div>
        </header>
        <div className="panel narrow-panel">
          <RecurringForm
            kind="invoice"
            sourceType="invoice"
            sourceId={inv.id}
            defaultName={`${customer?.name ?? "Customer"} – ${inv.items[0]?.description ?? "invoice"}`.slice(0, 100)}
            defaultNext={advance(inv.issue_date, "monthly")}
            modes={INVOICE_MODES}
            frequencies={FREQUENCIES}
          />
          {!customer?.email && <p className="muted small">To email it automatically, first add {customer?.name ?? "the customer"}&apos;s email in Customers &amp; Suppliers.</p>}
        </div>
      </>
    );
  }
  const [e] = p.expense ? await getExpenses(`id=eq.${encodeURIComponent(p.expense)}`) : [];
  if (!e) notFound();
  const accounts = await getAccounts();
  return (
    <>
      <header className="page-head">
        <div>
          <Link href="/admin/finance/expenses" className="back">
            ← Expenses
          </Link>
          <h1>Repeat this expense</h1>
          <p>
            {e.category}
            {e.description ? ` – ${e.description}` : ""} · {formatKes(e.amount)}
          </p>
        </div>
      </header>
      <div className="panel narrow-panel">
        <RecurringForm
          kind="expense"
          sourceType="expense"
          sourceId={e.id}
          defaultName={`${e.category}${e.description ? ` – ${e.description}` : ""}`.slice(0, 100)}
          defaultNext={advance(e.date, "monthly")}
          modes={EXPENSE_MODES}
          frequencies={FREQUENCIES}
          accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
          defaultAccount={e.account_id}
        />
      </div>
    </>
  );
}
