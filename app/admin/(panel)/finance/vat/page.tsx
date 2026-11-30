import Link from "next/link";
import { ConfirmButton } from "@/components/admin/FormBits";
import { VatFileForm } from "@/components/admin/ComplianceForms";
import { requireFinance } from "@/lib/admin/auth";
import { formatKes, getBilling, getContacts, getExpenses, getInvoices, shortDate, today } from "@/lib/finance";
import { dueDate, getVatReturns, periodLabel, validPin, vatReturn } from "@/lib/vat";
import { unfileVatReturnAction } from "../../../compliance-actions";

export const metadata = { title: "VAT return" };

type Props = { searchParams: Promise<{ month?: string; error?: string }> };

const previousMonth = (t: string) => {
  const [y, m] = t.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

export default async function VatPage({ searchParams }: Props) {
  const p = await searchParams;
  const now = today();
  const period = /^\d{4}-\d{2}$/.test(p.month ?? "") ? p.month! : previousMonth(now);
  const [admin, invoices, expenses, contacts, billing, filedAll] = await Promise.all([
    requireFinance(),
    getInvoices(),
    getExpenses(),
    getContacts(),
    getBilling(),
    getVatReturns().catch(() => null),
  ]);
  const r = vatReturn({ period, invoices, expenses, contacts, vatRegistered: billing.vatRegistered });
  const filed = filedAll?.find((f) => f.period === period);
  const prev = filedAll?.find((f) => f.period === previousMonth(period + "-01"));
  const net = Math.round((r.outputVat - r.inputVat) * 100) / 100;
  const due = dueDate(period);
  const overdue = !filed && now > due;
  const noEtims = r.sales.filter((s) => !s.doc.etims_number);
  const months = Array.from({ length: 18 }, (_, i) => {
    let ym = now.slice(0, 7);
    for (let k = 0; k < i; k++) ym = previousMonth(ym + "-01");
    return ym;
  });
  const t = r.totals;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>VAT return · {periodLabel(period)}</h1>
          <p>
            KRA VAT3, due by {shortDate(due)}{" "}
            {filed ? <span className="badge live">Filed {shortDate(filed.filed_on)}</span> : overdue ? <span className="badge danger">Overdue</span> : <span className="badge warn">Not filed</span>}
          </p>
        </div>
        <form className="admin-search">
          <select name="month" defaultValue={period} aria-label="Month">
            {months.map((m) => (
              <option key={m} value={m}>
                {periodLabel(m)}
                {filedAll?.some((f) => f.period === m) ? " ✓" : ""}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-outline btn-sm">
            Show
          </button>
        </form>
      </header>
      {p.error && <div className="form-status err">{p.error}</div>}
      {filedAll === null && <div className="form-status err">The database is still being updated. Reload in a moment to enable filing records for VAT returns.</div>}
      {!billing.vatRegistered && <div className="form-status err">The company is set as not VAT-registered (Finance → Settings), so no VAT is charged on invoices.</div>}

      <div className="kpi-grid">
        <div className="kpi">
          <span>Output VAT (sales)</span>
          <strong>{formatKes(r.outputVat)}</strong>
          <small>{r.sales.length} documents{t.creditNotes ? `, incl. ${t.creditNotes} credit notes` : ""}</small>
        </div>
        <div className="kpi">
          <span>Input VAT (purchases)</span>
          <strong>{formatKes(r.inputVat)}</strong>
          <small>{r.purchases.filter((x) => x.vat > 0).length} purchases with VAT</small>
        </div>
        <div className={`kpi ${net > 0 ? "neg" : "pos"}`}>
          <span>{net >= 0 ? "VAT payable" : "VAT credit"}</span>
          <strong>{formatKes(Math.abs(net))}</strong>
          <small>before any credit brought forward</small>
        </div>
      </div>

      <div className="admin-grid">
        <div className="admin-main">
          <div className="panel">
            <h2>Sales (output VAT)</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>VAT3 section</th>
                    <th className="num">Taxable value (KES)</th>
                    <th className="num">VAT (KES)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      Standard rated 16% – customers with a KRA PIN <small>Section B · schedule required</small>
                    </td>
                    <td className="num">{formatKes(t.registeredNet, false)}</td>
                    <td className="num">{formatKes(t.registeredVat, false)}</td>
                  </tr>
                  <tr>
                    <td>
                      Standard rated 16% – customers without a PIN <small>Section C · totals only</small>
                    </td>
                    <td className="num">{formatKes(t.unregisteredNet, false)}</td>
                    <td className="num">{formatKes(t.unregisteredVat, false)}</td>
                  </tr>
                  <tr>
                    <td>Zero-rated sales</td>
                    <td className="num">{formatKes(t.zeroNet, false)}</td>
                    <td className="num">0.00</td>
                  </tr>
                  <tr>
                    <td>Exempt sales</td>
                    <td className="num">{formatKes(t.exemptNet, false)}</td>
                    <td className="num">—</td>
                  </tr>
                  <tr className="total-row">
                    <td>Total output VAT</td>
                    <td className="num">{formatKes(t.standardNet + t.zeroNet + t.exemptNet, false)}</td>
                    <td className="num">{formatKes(t.standardVat, false)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="row-actions" style={{ marginTop: 12 }}>
              <a className="btn btn-outline btn-sm" href={`/admin/finance-export/vat-sales?month=${period}`}>
                Download sales schedule (with PIN)
              </a>
              <a className="btn btn-outline btn-sm" href={`/admin/finance-export/vat-sales-unregistered?month=${period}`}>
                Sales without PIN
              </a>
            </div>
          </div>

          <div className="panel">
            <h2>Purchases (input VAT)</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>VAT3 section</th>
                    <th className="num">Taxable value (KES)</th>
                    <th className="num">VAT (KES)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      Local purchases with VAT <small>Section F · schedule required</small>
                    </td>
                    <td className="num">{formatKes(t.purchasesTaxable, false)}</td>
                    <td className="num">{formatKes(t.inputVat, false)}</td>
                  </tr>
                  <tr>
                    <td>Purchases without VAT (exempt, zero-rated or non-VAT suppliers)</td>
                    <td className="num">{formatKes(t.otherPurchases, false)}</td>
                    <td className="num">—</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {t.inputVatNoPin > 0 && (
              <p className="form-status err small">
                {formatKes(t.inputVatNoPin)} of input VAT is from suppliers without a valid KRA PIN. KRA only allows input VAT backed by a valid eTIMS invoice from the
                supplier. Add the supplier&apos;s PIN in Customers &amp; Suppliers.
              </p>
            )}
            <div className="row-actions" style={{ marginTop: 12 }}>
              <a className="btn btn-outline btn-sm" href={`/admin/finance-export/vat-purchases?month=${period}`}>
                Download purchases schedule
              </a>
            </div>
          </div>

          <div className="panel">
            <h2>Documents in this return</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Customer</th>
                    <th className="num">Taxable</th>
                    <th className="num">VAT</th>
                  </tr>
                </thead>
                <tbody>
                  {r.sales.length === 0 && (
                    <tr>
                      <td colSpan={4} className="muted">
                        No issued invoices or credit notes this month.
                      </td>
                    </tr>
                  )}
                  {r.sales.map((x) => {
                    const taxable = x.breakdown.standard.net + x.breakdown.zero.net + x.breakdown.exempt.net;
                    return (
                      <tr key={x.doc.id}>
                        <td>
                          <Link href={`/admin/finance/invoices/${x.doc.id}`} className="row-title">
                            {x.doc.number}
                          </Link>
                          <small>
                            {shortDate(x.doc.issue_date)}
                            {x.doc.etims_number ? ` · eTIMS ${x.doc.etims_number}` : " · no eTIMS no."}
                          </small>
                        </td>
                        <td>
                          {x.customer?.name ?? "—"}
                          <small>{validPin(x.customer?.kra_pin) ? x.customer?.kra_pin : "No valid PIN"}</small>
                        </td>
                        <td className={`num${x.sign < 0 ? " neg" : ""}`}>{formatKes(x.sign * taxable, false)}</td>
                        <td className={`num${x.sign < 0 ? " neg" : ""}`}>{formatKes(x.sign * x.breakdown.standard.vat, false)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <aside className="admin-side">
          <div className="panel">
            <h2>{filed ? "Filed" : "After filing on iTax"}</h2>
            {filed ? (
              <>
                <p className="small">
                  Filed {shortDate(filed.filed_on)} by {filed.filed_by}
                  {filed.acknowledgement && (
                    <>
                      <br />
                      Acknowledgement: <strong>{filed.acknowledgement}</strong>
                    </>
                  )}
                  <br />
                  Net VAT: <strong>{formatKes(filed.net_vat)}</strong>
                  {filed.credit_brought_forward > 0 && ` (after ${formatKes(filed.credit_brought_forward)} credit brought forward)`}
                </p>
                {(Math.abs(filed.output_vat - r.outputVat) > 0.009 || Math.abs(filed.input_vat - r.inputVat) > 0.009) && (
                  <p className="form-status err small">
                    The figures have changed since filing (output {formatKes(filed.output_vat)} → {formatKes(r.outputVat)}, input {formatKes(filed.input_vat)} →{" "}
                    {formatKes(r.inputVat)}). An amended return may be needed.
                  </p>
                )}
                {admin.role === "owner" && (
                  <form action={unfileVatReturnAction}>
                    <input type="hidden" name="period" value={period} />
                    <ConfirmButton message={`Remove the filing record for ${periodLabel(period)}? (The books stay closed until reopened in Settings.)`}>Undo filing record</ConfirmButton>
                  </form>
                )}
              </>
            ) : (
              <VatFileForm period={period} today={now} net={net} suggestedCredit={prev && prev.net_vat < 0 ? Math.abs(prev.net_vat) : 0} />
            )}
          </div>
          <div className="panel small">
            <h2>How to file</h2>
            <ol className="steps-list">
              <li>Check every invoice above has its KRA eTIMS number.</li>
              <li>Download the sales and purchases schedules.</li>
              <li>Paste them into KRA&apos;s VAT3 Excel template (from iTax), validate and upload on iTax by the 20th.</li>
              <li>Pay any VAT due, then record the return here with the acknowledgement number.</li>
            </ol>
            {noEtims.length > 0 && <p className="form-status err small">{noEtims.length} document(s) this month have no eTIMS number yet.</p>}
            <p className="muted">These figures are a guide prepared from the records here. Your accountant should confirm them before filing.</p>
          </div>
        </aside>
      </div>
    </>
  );
}
