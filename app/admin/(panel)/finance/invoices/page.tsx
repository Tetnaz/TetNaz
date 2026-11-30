import Link from "next/link";
import { balanceDue, formatKes, getContacts, getInvoices, invoiceState, isIssued, shortDate } from "@/lib/finance";

export const metadata = { title: "Invoices" };

type Props = { searchParams: Promise<{ kind?: string; show?: string; q?: string; deleted?: string }> };

const FILTERS = {
  invoice: [
    ["all", "All"],
    ["unpaid", "Unpaid"],
    ["overdue", "Overdue"],
    ["paid", "Paid"],
    ["draft", "Drafts"],
    ["void", "Void"],
  ],
  quote: [
    ["all", "All"],
    ["open", "Open"],
    ["accepted", "Accepted"],
    ["converted", "Invoiced"],
    ["declined", "Declined"],
  ],
  credit_note: [
    ["all", "All"],
    ["issued", "Issued"],
    ["draft", "Drafts"],
    ["void", "Void"],
  ],
} as const;

export default async function InvoicesPage({ searchParams }: Props) {
  const { kind: kindParam, show = "all", q = "", deleted } = await searchParams;
  const kind = kindParam === "quote" ? "quote" : kindParam === "credit_note" ? "credit_note" : "invoice";
  const [all, customers, invoicesForCredits] = await Promise.all([
    getInvoices(`kind=eq.${kind}`).catch(() => []),
    getContacts("customer"),
    kind === "credit_note" ? getInvoices("kind=eq.invoice") : Promise.resolve([]),
  ]);
  const numberOf = (id: string | null) => invoicesForCredits.find((i) => i.id === id)?.number ?? "—";
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? "—";
  const term = q.trim().toLowerCase();

  const list = all.filter((inv) => {
    const st = invoiceState(inv).key;
    const match =
      show === "all" ||
      (kind === "invoice" && show === "unpaid" && (st === "unpaid" || st === "partial" || st === "overdue")) ||
      (kind === "quote" && show === "open" && (st === "draft" || st === "sent")) ||
      st === show;
    return match && (!term || inv.number.toLowerCase().includes(term) || name(inv.customer_id).toLowerCase().includes(term) || inv.lpo_number.toLowerCase().includes(term));
  });
  const totalShown = list.reduce((n, i) => n + i.total, 0);
  const dueShown = list.filter(isIssued).reduce((n, i) => n + balanceDue(i), 0);
  const label = kind === "quote" ? "Quotations" : kind === "credit_note" ? "Credit notes" : "Invoices";

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{label}</h1>
          <p>
            {list.length} shown · {formatKes(totalShown)}
            {kind === "invoice" && <> · {formatKes(dueShown)} still to be paid</>}
          </p>
        </div>
        {kind === "credit_note" ? (
          <p className="muted small" style={{ maxWidth: 320 }}>
            To make a credit note, open the issued invoice and click <strong>Credit note</strong>.
          </p>
        ) : (
          <Link href={`/admin/finance/invoices/new?kind=${kind}`} className="btn btn-primary">
            + New {kind === "quote" ? "quotation" : "invoice"}
          </Link>
        )}
      </header>
      {deleted && <div className="form-status ok">Draft deleted.</div>}
      <div className="list-tools">
        <nav className="tab-links" aria-label="Filter">
          {FILTERS[kind].map(([key, text]) => (
            <Link key={key} href={`/admin/finance/invoices?kind=${kind}&show=${key}${q ? `&q=${encodeURIComponent(q)}` : ""}`} aria-current={show === key ? "page" : undefined}>
              {text}
            </Link>
          ))}
        </nav>
        <form className="admin-search">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="show" value={show} />
          <input name="q" type="search" defaultValue={q} placeholder="Search number, customer or LPO…" aria-label="Search" />
        </form>
      </div>
      <div className="table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Number</th>
              <th>Customer</th>
              <th>Date</th>
              <th>{kind === "quote" ? "Valid until" : kind === "credit_note" ? "Against" : "Due"}</th>
              <th>Status</th>
              <th className="num">Total</th>
              {kind === "invoice" && <th className="num">Balance</th>}
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  Nothing here yet.
                </td>
              </tr>
            )}
            {list.map((inv) => {
              const st = invoiceState(inv);
              return (
                <tr key={inv.id}>
                  <td>
                    <Link href={`/admin/finance/invoices/${inv.id}`} className="row-title">
                      {inv.number}
                    </Link>
                    {inv.etims_number && <small>eTIMS {inv.etims_number}</small>}
                    {inv.etims_status === "failed" && <small className="neg">eTIMS failed</small>}
                  </td>
                  <td>{name(inv.customer_id)}</td>
                  <td>{shortDate(inv.issue_date)}</td>
                  <td>
                    {kind === "credit_note" ? (
                      <>
                        {numberOf(inv.credit_for)}
                        <small>{inv.credit_reason}</small>
                      </>
                    ) : (
                      shortDate(inv.due_date)
                    )}
                  </td>
                  <td>
                    <span className={`badge ${st.tone}`}>{st.label}</span>
                  </td>
                  <td className="num">{formatKes(inv.total, false)}</td>
                  {kind === "invoice" && <td className="num">{isIssued(inv) ? formatKes(balanceDue(inv), false) : "—"}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
