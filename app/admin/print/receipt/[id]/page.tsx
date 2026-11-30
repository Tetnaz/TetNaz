import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { PAYMENT_METHODS, balanceDue, formatKes, getAccounts, getBilling, getContact, getInvoice, getPayments, shortDate } from "@/lib/finance";
import { site } from "@/lib/site";

type Props = { params: Promise<{ id: string }> };

async function load(id: string) {
  const [payment] = await getPayments(`id=eq.${encodeURIComponent(id)}`);
  return payment ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).id);
  return { title: { absolute: p ? `${p.receipt_number} – Tetnaz Grafix` : "Receipt" } };
}

export default async function PrintReceipt({ params }: Props) {
  const payment = await load((await params).id);
  if (!payment) notFound();
  const [invoice, customer, billing, accounts] = await Promise.all([getInvoice(payment.invoice_id), getContact(payment.customer_id), getBilling(), getAccounts(true)]);
  const account = accounts.find((a) => a.id === payment.account_id);
  return (
    <article className="doc receipt">
      <header className="doc-head">
        <div>
          <Image src="/brand/logo-dark.png" alt={site.name} width={600} height={221} className="doc-logo" />
          <div className="doc-company">
            <strong>{site.name}</strong>
            <br />
            {site.address.lines.join(", ")}
            <br />
            {site.phone} · {site.email}
            {billing.kraPin && (
              <>
                <br />
                KRA PIN: {billing.kraPin}
              </>
            )}
          </div>
        </div>
        <div className="doc-title">
          <h2>Payment Receipt</h2>
          <table>
            <tbody>
              <tr>
                <th>Receipt no.</th>
                <td>{payment.receipt_number}</td>
              </tr>
              <tr>
                <th>Date</th>
                <td>{shortDate(payment.date)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </header>
      <section className="doc-to">
        <span>Received from</span>
        <strong>{customer?.name}</strong>
        {customer?.kra_pin && <div>KRA PIN: {customer.kra_pin}</div>}
      </section>
      <div className="receipt-amount">
        <span>Amount received</span>
        <strong>{formatKes(payment.amount)}</strong>
      </div>
      <table className="doc-items">
        <tbody>
          <tr>
            <th>For invoice</th>
            <td>{invoice?.number}</td>
          </tr>
          <tr>
            <th>Payment method</th>
            <td>
              {PAYMENT_METHODS[payment.method]}
              {payment.reference && ` – ${payment.reference}`}
            </td>
          </tr>
          {account && (
            <tr>
              <th>Received into</th>
              <td>{account.name}</td>
            </tr>
          )}
          {invoice && (
            <>
              <tr>
                <th>Invoice total</th>
                <td>{formatKes(invoice.total)}</td>
              </tr>
              <tr>
                <th>Balance remaining</th>
                <td>
                  <strong>{formatKes(balanceDue(invoice))}</strong>
                </td>
              </tr>
            </>
          )}
          {payment.notes && (
            <tr>
              <th>Notes</th>
              <td>{payment.notes}</td>
            </tr>
          )}
        </tbody>
      </table>
      <footer className="doc-foot">
        {billing.footer}
        <div className="doc-stripes" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </footer>
    </article>
  );
}
