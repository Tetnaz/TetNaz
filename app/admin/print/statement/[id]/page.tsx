import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { formatKes, getBilling, getContact, getInvoices, getPayments, shortDate, statement, today } from "@/lib/finance";
import { site } from "@/lib/site";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string; to?: string }> };

export const metadata: Metadata = { title: { absolute: "Statement – Tetnaz Grafix" } };

export default async function PrintStatement({ params, searchParams }: Props) {
  const { id } = await params;
  const q = await searchParams;
  const customer = await getContact(id);
  if (!customer) notFound();
  const t = today();
  const from = q.from && /^\d{4}-\d{2}-\d{2}$/.test(q.from) ? q.from : `${t.slice(0, 4)}-01-01`;
  const to = q.to && /^\d{4}-\d{2}-\d{2}$/.test(q.to) ? q.to : t;
  const [invoices, payments, billing] = await Promise.all([
    getInvoices(`customer_id=eq.${encodeURIComponent(id)}&kind=eq.invoice`),
    getPayments(`customer_id=eq.${encodeURIComponent(id)}`),
    getBilling(),
  ]);
  const s = statement(invoices, payments, from, to);

  return (
    <article className="doc">
      <form className="statement-range no-print">
        From <input type="date" name="from" defaultValue={from} /> to <input type="date" name="to" defaultValue={to} />{" "}
        <button type="submit" className="btn btn-outline btn-sm">
          Update
        </button>
      </form>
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
          <h2>Statement of Account</h2>
          <table>
            <tbody>
              <tr>
                <th>Period</th>
                <td>
                  {shortDate(from)} – {shortDate(to)}
                </td>
              </tr>
              <tr>
                <th>Balance due</th>
                <td>
                  <strong>{formatKes(s.closing)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </header>
      <section className="doc-to">
        <span>Customer</span>
        <strong>{customer.name}</strong>
        {customer.address && <div>{customer.address}</div>}
        {customer.kra_pin && <div>KRA PIN: {customer.kra_pin}</div>}
      </section>
      <table className="doc-items">
        <thead>
          <tr>
            <th>Date</th>
            <th>Reference</th>
            <th>Details</th>
            <th className="num">Invoiced</th>
            <th className="num">Paid</th>
            <th className="num">Balance</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{shortDate(from)}</td>
            <td />
            <td>Opening balance</td>
            <td />
            <td />
            <td className="num">{formatKes(s.opening, false)}</td>
          </tr>
          {s.lines.map((l, i) => (
            <tr key={i}>
              <td>{shortDate(l.date)}</td>
              <td>{l.ref}</td>
              <td>{l.description}</td>
              <td className="num">{l.debit ? formatKes(l.debit, false) : ""}</td>
              <td className="num">{l.credit ? formatKes(l.credit, false) : ""}</td>
              <td className="num">{formatKes(l.balance, false)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="doc-totals" style={{ marginLeft: "auto" }}>
        <tbody>
          <tr className="grand">
            <th>Balance due (KES)</th>
            <td>{formatKes(s.closing, false)}</td>
          </tr>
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
