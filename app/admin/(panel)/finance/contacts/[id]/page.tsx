import Link from "next/link";
import { notFound } from "next/navigation";
import { PAYMENT_METHODS, balanceDue, formatKes, getContact, getInvoices, getPayments, invoiceState, isIssued, shortDate } from "@/lib/finance";

export const metadata = { title: "Customer" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const customer = await getContact(id);
  if (!customer) notFound();
  const [docs, payments] = await Promise.all([getInvoices(`customer_id=eq.${encodeURIComponent(id)}`), getPayments(`customer_id=eq.${encodeURIComponent(id)}`)]);
  const invoices = docs.filter((d) => d.kind === "invoice");
  const quotes = docs.filter((d) => d.kind === "quote");
  const billed = invoices.filter(isIssued).reduce((n, i) => n + i.total, 0);
  const paid = payments.reduce((n, p) => n + p.amount, 0);
  const owes = invoices.filter(isIssued).reduce((n, i) => n + balanceDue(i), 0);

  return (
    <>
      <header className="page-head">
        <div>
          <Link href="/admin/finance/contacts?type=customer" className="back">
            ← Customers
          </Link>
          <h1>{customer.name}</h1>
          <p>{[customer.contact_person, customer.phone, customer.email, customer.kra_pin && `KRA PIN ${customer.kra_pin}`].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="row-actions">
          <a href={`/admin/print/statement/${customer.id}`} target="_blank" className="btn btn-outline btn-sm">
            Print statement
          </a>
          <Link href={`/admin/finance/invoices/new?kind=quote&customer=${customer.id}`} className="btn btn-outline btn-sm">
            + Quotation
          </Link>
          <Link href={`/admin/finance/invoices/new?kind=invoice&customer=${customer.id}`} className="btn btn-primary btn-sm">
            + Invoice
          </Link>
        </div>
      </header>
      <div className="kpi-grid">
        <div className="kpi">
          <span>Total invoiced</span>
          <strong>{formatKes(billed)}</strong>
        </div>
        <div className="kpi">
          <span>Total paid</span>
          <strong>{formatKes(paid)}</strong>
        </div>
        <div className={`kpi ${owes > 0 ? "neg" : ""}`}>
          <span>Balance owed</span>
          <strong>{formatKes(owes)}</strong>
        </div>
      </div>
      <div className="admin-grid">
        <div className="admin-main">
          <div className="panel">
            <h2>Invoices &amp; quotations</h2>
            <table className="admin-table compact">
              <tbody>
                {docs.length === 0 && (
                  <tr>
                    <td className="muted">None yet.</td>
                  </tr>
                )}
                {[...invoices, ...quotes].map((d) => {
                  const st = invoiceState(d);
                  return (
                    <tr key={d.id}>
                      <td>
                        <Link href={`/admin/finance/invoices/${d.id}`} className="row-title">
                          {d.number}
                        </Link>
                        <small>{d.kind === "quote" ? "Quotation" : "Invoice"}</small>
                      </td>
                      <td>{shortDate(d.issue_date)}</td>
                      <td>
                        <span className={`badge ${st.tone}`}>{st.label}</span>
                      </td>
                      <td className="num">{formatKes(d.total, false)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <aside className="admin-side">
          <div className="panel">
            <h2>Payments</h2>
            {payments.length === 0 ? (
              <p className="muted small">None yet.</p>
            ) : (
              <ul className="payment-list">
                {payments.map((p) => (
                  <li key={p.id}>
                    <div>
                      <strong>{formatKes(p.amount)}</strong>
                      <small>
                        {shortDate(p.date)} · {PAYMENT_METHODS[p.method]} · {p.receipt_number}
                      </small>
                    </div>
                    <a href={`/admin/print/receipt/${p.id}`} target="_blank" className="btn btn-outline btn-sm">
                      Receipt
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {customer.address && <div className="panel small">{customer.address}</div>}
        </aside>
      </div>
    </>
  );
}
