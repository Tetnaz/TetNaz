import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/admin/FormBits";
import { EtimsForm, PaymentForm } from "@/components/admin/FinanceForms";
import { InvoiceStkForm } from "@/components/admin/StoreForms";
import { mpesaReady } from "@/lib/mpesa";
import InvoiceDocument from "@/components/admin/InvoiceDocument";
import { EmailDocForm } from "@/components/admin/AutomationForms";
import { docLink } from "@/lib/invoice-mail";
import { emailConfigured } from "@/lib/mailer";
import { buildSaleRequest, etimsMissing, getEtimsSettings, getSubmissions } from "@/lib/etims";
import { getItems } from "@/lib/inventory";
import { submitEtimsAction } from "../../../../compliance-actions";
import {
  DOC_LABELS,
  PAYMENT_METHODS,
  balanceDue,
  formatKes,
  getAccounts,
  getBilling,
  getContact,
  getInvoice,
  getInvoices,
  getPayments,
  invoiceState,
  isIssued,
  isIssuedCredit,
  shortDate,
  today,
} from "@/lib/finance";
import { convertQuoteAction, deleteInvoiceAction, deletePaymentAction, duplicateInvoiceAction, invoiceStatusAction } from "../../../../finance-actions";

export const metadata = { title: "Document" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; paid?: string; converted?: string; etims?: string; error?: string }> };

function StatusButton({ id, status, label, className = "btn btn-outline btn-sm", confirm }: { id: string; status: string; label: string; className?: string; confirm?: string }) {
  return (
    <form action={invoiceStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      {confirm ? (
        <ConfirmButton message={confirm} className={className}>
          {label}
        </ConfirmButton>
      ) : (
        <button type="submit" className={className}>
          {label}
        </button>
      )}
    </form>
  );
}

export default async function InvoiceView({ params, searchParams }: Props) {
  const { id } = await params;
  const q = await searchParams;
  const inv = await getInvoice(id);
  if (!inv) notFound();
  const [customer, payments, accounts, billing, source, parent, credits, etims, submissions] = await Promise.all([
    getContact(inv.customer_id),
    inv.kind === "invoice" ? getPayments(`invoice_id=eq.${encodeURIComponent(id)}`) : Promise.resolve([]),
    getAccounts(),
    getBilling(),
    inv.converted_from ? getInvoice(inv.converted_from) : Promise.resolve(null),
    inv.credit_for ? getInvoice(inv.credit_for) : Promise.resolve(null),
    inv.kind === "invoice" ? getInvoices(`kind=eq.credit_note&credit_for=eq.${encodeURIComponent(id)}`).catch(() => []) : Promise.resolve([]),
    getEtimsSettings(),
    getSubmissions(id),
  ]);
  const st = invoiceState(inv);
  const quote = inv.kind === "quote";
  const credit = inv.kind === "credit_note";
  const counts = isIssued(inv) || isIssuedCredit(inv);
  const etimsReady = etimsMissing(etims).length === 0;
  const preview =
    counts && inv.etims_status !== "sent"
      ? buildSaleRequest({
          doc: inv,
          customer,
          original: parent,
          settings: etims,
          billing,
          invcNo: Number((inv.etims_data as { invcNo?: number } | null)?.invcNo ?? 0) || 0,
          codes: Object.fromEntries(
            (await getItems(true).catch(() => [])).map((i) => [i.id, { code: i.sku || i.id.slice(0, 20), itemClass: i.kra_item_class ?? "", pkgUnit: i.kra_pkg_unit ?? "", qtyUnit: i.kra_qty_unit ?? "" }])
          ),
          user: inv.created_by || "admin",
        })
      : null;
  const shareable = inv.status !== "draft" && inv.status !== "void";
  const link = shareable ? await docLink(inv.id) : "";
  const docName = quote ? "quotation" : credit ? "credit note" : "invoice";
  const creditLeft = Math.round((inv.total - credits.filter((c) => c.status !== "draft" && c.status !== "void").reduce((n, c) => n + c.total, 0)) * 100) / 100;
  const editable = inv.status !== "void" && inv.status !== "converted" && inv.etims_status !== "sent";
  const due = balanceDue(inv);
  const accountName = (aid: string | null) => accounts.find((a) => a.id === aid)?.name ?? "—";

  return (
    <>
      <header className="page-head">
        <div>
          <Link href={parent ? `/admin/finance/invoices/${parent.id}` : `/admin/finance/invoices?kind=${inv.kind}`} className="back">
            ← {parent ? parent.number : DOC_LABELS[inv.kind].many}
          </Link>
          <h1>
            {inv.number} <span className={`badge ${st.tone}`}>{st.label}</span>
          </h1>
          <p>
            {customer?.name} · {formatKes(inv.total)}
            {!quote && isIssued(inv) && due > 0 && <> · {formatKes(due)} due</>}
            {source && (
              <>
                {" "}
                · from <Link href={`/admin/finance/invoices/${source.id}`}>{source.number}</Link>
              </>
            )}
            {parent && (
              <>
                {" "}
                · credits <Link href={`/admin/finance/invoices/${parent.id}`}>{parent.number}</Link> ({inv.credit_reason})
              </>
            )}
            {inv.amount_credited > 0 && <> · {formatKes(inv.amount_credited)} credited</>}
          </p>
        </div>
        <div className="row-actions doc-actions">
          <a href={`/admin/print/invoice/${inv.id}`} target="_blank" className="btn btn-primary btn-sm">
            Print / PDF
          </a>
          {editable && (
            <Link href={`/admin/finance/invoices/${inv.id}/edit`} className="btn btn-outline btn-sm">
              Edit
            </Link>
          )}
          {inv.status === "draft" && <StatusButton id={inv.id} status="sent" label={quote ? "Mark as sent" : credit ? "Issue credit note" : "Issue invoice"} />}
          {isIssued(inv) && creditLeft > 0 && (
            <Link href={`/admin/finance/invoices/new?kind=credit_note&for=${inv.id}`} className="btn btn-outline btn-sm">
              Credit note
            </Link>
          )}
          {quote && (inv.status === "draft" || inv.status === "sent") && <StatusButton id={inv.id} status="accepted" label="Accepted" />}
          {quote && (inv.status === "draft" || inv.status === "sent") && <StatusButton id={inv.id} status="declined" label="Declined" />}
          {quote && editable && inv.status !== "declined" && (
            <form action={convertQuoteAction}>
              <input type="hidden" name="id" value={inv.id} />
              <button type="submit" className="btn btn-primary btn-sm">
                Convert to invoice
              </button>
            </form>
          )}
          {inv.kind === "invoice" && inv.status !== "void" && !inv.recurring_id && (
            <Link href={`/admin/finance/recurring/new?invoice=${inv.id}`} className="btn btn-outline btn-sm" title="Create this invoice automatically every week, month, quarter or year">
              Repeat
            </Link>
          )}
          {!credit && (
            <form action={duplicateInvoiceAction}>
              <input type="hidden" name="id" value={inv.id} />
              <button type="submit" className="btn btn-outline btn-sm">
                Duplicate
              </button>
            </form>
          )}
          {inv.status === "draft" && inv.amount_paid === 0 ? (
            <form action={deleteInvoiceAction}>
              <input type="hidden" name="id" value={inv.id} />
              <ConfirmButton message={`Delete draft ${inv.number}?`}>Delete</ConfirmButton>
            </form>
          ) : (
            inv.status !== "void" &&
            inv.status !== "converted" &&
            inv.etims_status !== "sent" && <StatusButton id={inv.id} status="void" label="Void" className="btn btn-outline btn-sm danger" confirm={`Void ${inv.number}? It stays on record but no longer counts.`} />
          )}
        </div>
      </header>

      {q.saved && <div className="form-status ok">Saved.</div>}
      {q.paid && <div className="form-status ok">Payment recorded. A receipt is ready below.</div>}
      {q.converted && <div className="form-status ok">Invoice created from the quotation. Check it, then click &ldquo;Issue invoice&rdquo;.</div>}
      {q.etims && <div className="form-status ok">Accepted by KRA eTIMS. The eTIMS details now print on the document.</div>}
      {q.error && <div className="form-status err">{q.error}</div>}

      <div className="admin-grid">
        <div className="admin-main">
          <div className="panel doc-panel">
            <InvoiceDocument invoice={inv} customer={customer} billing={billing} related={parent} />
          </div>
        </div>
        <aside className="admin-side">
          {!quote && isIssued(inv) && due > 0 && (
            <>
            <div className="panel">
              <h2>Record a payment</h2>
              <PaymentForm invoiceId={inv.id} balance={due} accounts={accounts.map((a) => ({ id: a.id, name: a.name }))} today={today()} />
            </div>
            {mpesaReady() && (
              <div className="panel">
                <h2>Request M-Pesa payment</h2>
                <p className="muted small">Sends a prompt to the customer&apos;s phone. The payment is recorded here automatically.</p>
                <InvoiceStkForm invoiceId={inv.id} balance={due} phone={customer?.phone ?? ""} />
              </div>
            )}
            </>
          )}
          {!quote && inv.status === "draft" && (
            <div className="panel muted small">Issue the invoice to record payments. Recording a payment on a draft issues it automatically.</div>
          )}
          {!quote && payments.length > 0 && (
            <div className="panel">
              <h2>Payments</h2>
              <ul className="payment-list">
                {payments.map((p) => (
                  <li key={p.id}>
                    <div>
                      <strong>{formatKes(p.amount)}</strong>
                      <small>
                        {shortDate(p.date)} · {PAYMENT_METHODS[p.method]}
                        {p.reference && ` · ${p.reference}`}
                        <br />
                        {p.receipt_number} · {accountName(p.account_id)}
                      </small>
                    </div>
                    <div className="row-actions">
                      <a href={`/admin/print/receipt/${p.id}`} target="_blank" className="btn btn-outline btn-sm">
                        Receipt
                      </a>
                      <form action={deletePaymentAction}>
                        <input type="hidden" name="id" value={p.id} />
                        <ConfirmButton message={`Delete payment ${p.receipt_number}?`}>×</ConfirmButton>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {shareable && (
            <div className="panel">
              <h2>Send to the customer</h2>
              {emailConfigured() ? (
                <>
                  {inv.emailed_at && <p className="muted small">Last emailed {new Date(inv.emailed_at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi", dateStyle: "medium", timeStyle: "short" })}.</p>}
                  <EmailDocForm id={inv.id} defaultTo={customer?.email ?? ""} label={`Email ${docName}`} />
                  {isIssued(inv) && due > 0 && (
                    <details className="etims-preview">
                      <summary>
                        Payment reminder{(inv.reminder_count ?? 0) > 0 ? ` (${inv.reminder_count} sent${inv.last_reminder_at ? `, last ${shortDate(inv.last_reminder_at.slice(0, 10))}` : ""})` : ""}
                      </summary>
                      <EmailDocForm id={inv.id} defaultTo={customer?.email ?? ""} reminder label="Send reminder" />
                    </details>
                  )}
                </>
              ) : (
                <p className="muted small">Email isn&apos;t set up on the website yet (SMTP_USER and SMTP_PASS in Vercel). You can still share the link below.</p>
              )}
              <div className="field share-link">
                <label htmlFor="share-link">Link for WhatsApp or SMS</label>
                <input id="share-link" readOnly value={link} />
                <small>The customer can view, print or save it as PDF; no sign-in needed.</small>
              </div>
            </div>
          )}
          {credits.length > 0 && (
            <div className="panel">
              <h2>Credit notes</h2>
              <ul className="payment-list">
                {credits.map((c) => (
                  <li key={c.id}>
                    <div>
                      <Link href={`/admin/finance/invoices/${c.id}`}>
                        <strong>{c.number}</strong>
                      </Link>
                      <small>
                        {shortDate(c.issue_date)} · {c.credit_reason} · {invoiceState(c).label}
                      </small>
                    </div>
                    <strong>−{formatKes(c.total, false)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {counts && (
            <div className="panel etims-panel">
              <h2>KRA eTIMS</h2>
              {inv.etims_status === "sent" ? (
                <>
                  <p>
                    <span className="badge live">Registered with KRA</span>
                  </p>
                  <p className="small">
                    eTIMS no. <strong>{inv.etims_number}</strong>
                    {inv.etims_control_code && (
                      <>
                        <br />
                        Signature: <code>{inv.etims_control_code}</code>
                      </>
                    )}
                  </p>
                </>
              ) : etimsReady ? (
                <>
                  {inv.etims_status === "failed" && <p className="form-status err small">The last attempt failed. Check the details below and try again.</p>}
                  <p className="muted small">
                    Sends this {credit ? "credit note" : "invoice"} to KRA ({etims.mode === "sandbox" ? "sandbox – test only" : "production"}). Once accepted it can no longer be edited or voided.
                  </p>
                  <form action={submitEtimsAction}>
                    <input type="hidden" name="id" value={inv.id} />
                    <ConfirmButton message={`Send ${inv.number} to KRA eTIMS (${etims.mode})?`} className="btn btn-primary btn-sm">
                      Send to eTIMS
                    </ConfirmButton>
                  </form>
                </>
              ) : (
                <>
                  <p className="muted small">
                    The KRA eTIMS connection isn&apos;t set up yet ({etimsMissing(etims).join(", ").toLowerCase()}).{" "}
                    <Link href="/admin/finance/settings#etims">Set it up</Link> when KRA gives the API details. Until then, issue the tax invoice in KRA&apos;s eTIMS app or portal
                    and record its number here.
                  </p>
                  <EtimsForm invoiceId={inv.id} number={inv.etims_number} code={inv.etims_control_code} />
                </>
              )}
              {preview && (
                <details className="etims-preview">
                  <summary>Data that will be sent</summary>
                  <pre>{JSON.stringify(preview, null, 2)}</pre>
                </details>
              )}
              {submissions.length > 0 && (
                <details className="etims-preview">
                  <summary>Attempts ({submissions.length})</summary>
                  <ul className="payment-list">
                    {submissions.map((sub) => (
                      <li key={sub.id}>
                        <div>
                          <strong className={sub.status === "success" ? "" : "neg"}>{sub.status === "success" ? "Accepted" : "Failed"}</strong>
                          <small>
                            {new Date(sub.created_at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })} · {sub.created_by}
                            {sub.error && (
                              <>
                                <br />
                                {sub.error}
                              </>
                            )}
                          </small>
                        </div>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
          <div className="panel small muted">
            Created {shortDate(inv.created_at)}
            {inv.created_by && ` by ${inv.created_by}`}
            {customer && (
              <>
                <br />
                <Link href={`/admin/finance/contacts/${customer.id}`}>View {customer.name}&apos;s account →</Link>
              </>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
