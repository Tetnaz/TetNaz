import Image from "next/image";
import { VAT_LABELS, balanceDue, calcTotals, formatKes, isIssued, shortDate, type Billing, type Contact, type Invoice } from "@/lib/finance";
import { site } from "@/lib/site";

/** The quotation / invoice as the customer sees it (on screen and when printed to PDF). */
export default function InvoiceDocument({ invoice, customer, billing, related }: { invoice: Invoice; customer: Contact | null; billing: Billing; related?: Invoice | null }) {
  const quote = invoice.kind === "quote";
  const credit = invoice.kind === "credit_note";
  const title = quote ? "Quotation" : credit ? "Credit Note" : billing.vatRegistered && invoice.etims_number ? "Tax Invoice" : "Invoice";
  const totals = calcTotals(invoice.items, invoice.discount, billing.vatRegistered);
  const due = balanceDue(invoice);
  const showVat = billing.vatRegistered;

  return (
    <article className="doc">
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
          <h2>{title}</h2>
          <table>
            <tbody>
              <tr>
                <th>{quote ? "Quotation no." : credit ? "Credit note no." : "Invoice no."}</th>
                <td>{invoice.number}</td>
              </tr>
              <tr>
                <th>Date</th>
                <td>{shortDate(invoice.issue_date)}</td>
              </tr>
              {credit ? (
                <>
                  {related && (
                    <tr>
                      <th>Against invoice</th>
                      <td>
                        {related.number} ({shortDate(related.issue_date)})
                      </td>
                    </tr>
                  )}
                  <tr>
                    <th>Reason</th>
                    <td>{invoice.credit_reason}</td>
                  </tr>
                </>
              ) : (
                <tr>
                  <th>{quote ? "Valid until" : "Due date"}</th>
                  <td>{shortDate(invoice.due_date)}</td>
                </tr>
              )}
              {invoice.lpo_number && (
                <tr>
                  <th>Your ref / LPO</th>
                  <td>{invoice.lpo_number}</td>
                </tr>
              )}
              {!quote && invoice.etims_number && (
                <tr>
                  <th>{credit ? "eTIMS credit note" : "eTIMS invoice"}</th>
                  <td>{invoice.etims_number}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </header>

      <section className="doc-to">
        <span>{quote ? "Prepared for" : credit ? "Credit to" : "Bill to"}</span>
        <strong>{customer?.name ?? "—"}</strong>
        {customer?.contact_person && <div>Attn: {customer.contact_person}</div>}
        {customer?.address && <div>{customer.address}</div>}
        {(customer?.phone || customer?.email) && <div>{[customer?.phone, customer?.email].filter(Boolean).join(" · ")}</div>}
        {customer?.kra_pin && <div>KRA PIN: {customer.kra_pin}</div>}
      </section>

      <table className="doc-items">
        <thead>
          <tr>
            <th>#</th>
            <th>Description</th>
            <th className="num">Qty</th>
            <th className="num">Unit price</th>
            {showVat && <th>VAT</th>}
            <th className="num">Amount (KES)</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              <td>{item.description}</td>
              <td className="num">{item.qty}</td>
              <td className="num">{formatKes(item.unitPrice, false)}</td>
              {showVat && <td>{VAT_LABELS[item.vat].replace("Zero-rated ", "")}</td>}
              <td className="num">{formatKes(totals.lineTotal(item), false)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="doc-bottom">
        <div className="doc-pay">
          {!quote && !credit && (billing.bankAccountNumber || billing.mpesaPaybill || billing.mpesaTill) && (
            <>
              <h3>How to pay</h3>
              {billing.bankAccountNumber && (
                <p>
                  <strong>Bank:</strong> {billing.bankName}
                  {billing.bankBranch && `, ${billing.bankBranch}`}
                  <br />
                  Account name: {billing.bankAccountName}
                  <br />
                  Account no.: {billing.bankAccountNumber}
                </p>
              )}
              {billing.mpesaPaybill && (
                <p>
                  <strong>M-Pesa Paybill:</strong> {billing.mpesaPaybill}, Account no.: {invoice.number}
                </p>
              )}
              {billing.mpesaTill && (
                <p>
                  <strong>M-Pesa Till (Buy Goods):</strong> {billing.mpesaTill}
                </p>
              )}
            </>
          )}
          {invoice.notes && (
            <>
              <h3>Notes</h3>
              <p className="pre">{invoice.notes}</p>
            </>
          )}
        </div>
        <table className="doc-totals">
          <tbody>
            <tr>
              <th>Subtotal</th>
              <td>{formatKes(invoice.subtotal, false)}</td>
            </tr>
            {invoice.discount > 0 && (
              <tr>
                <th>Discount</th>
                <td>−{formatKes(invoice.discount, false)}</td>
              </tr>
            )}
            {showVat && (
              <tr>
                <th>VAT (16%)</th>
                <td>{formatKes(invoice.vat_total, false)}</td>
              </tr>
            )}
            <tr className="grand">
              <th>{credit ? "Total credited (KES)" : "Total (KES)"}</th>
              <td>{formatKes(invoice.total, false)}</td>
            </tr>
            {isIssued(invoice) && (invoice.amount_paid > 0 || invoice.amount_credited > 0) && (
              <>
                {invoice.amount_paid > 0 && (
                  <tr>
                    <th>Paid</th>
                    <td>−{formatKes(invoice.amount_paid, false)}</td>
                  </tr>
                )}
                {invoice.amount_credited > 0 && (
                  <tr>
                    <th>Credit notes</th>
                    <td>−{formatKes(invoice.amount_credited, false)}</td>
                  </tr>
                )}
                <tr className="grand">
                  <th>Balance due</th>
                  <td>{formatKes(due, false)}</td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>

      {invoice.terms && (
        <section className="doc-terms">
          <h3>Terms</h3>
          <p className="pre">{invoice.terms}</p>
        </section>
      )}
      <footer className="doc-foot">
        {billing.footer}
        {!quote && billing.vatRegistered && !invoice.etims_number && <div className="doc-note">Official KRA eTIMS {credit ? "credit note" : "tax invoice"} issued separately.</div>}
        {!quote && invoice.etims_control_code && invoice.etims_status === "sent" && (
          <div className="doc-note">
            KRA eTIMS no. {invoice.etims_number} · Signature {invoice.etims_control_code}
          </div>
        )}
        <div className="doc-stripes" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </footer>
    </article>
  );
}
