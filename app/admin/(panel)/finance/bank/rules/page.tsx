import Link from "next/link";
import { ConfirmButton } from "@/components/admin/FormBits";
import { RuleForm } from "@/components/admin/AutomationForms";
import { getRules } from "@/lib/bank";
import { EXPENSE_CATEGORIES, getContacts } from "@/lib/finance";
import { deleteRuleAction } from "../../../../automation-actions";

export const metadata = { title: "Bank rules" };

export default async function RulesPage({ searchParams }: { searchParams: Promise<{ edit?: string; saved?: string }> }) {
  const p = await searchParams;
  const [rules, suppliers] = await Promise.all([getRules().catch(() => []), getContacts("supplier")]);
  const editing = rules.find((r) => r.id === p.edit);
  const supplierName = (id: string | null) => suppliers.find((s) => s.id === id)?.name;
  return (
    <>
      <header className="page-head">
        <div>
          <Link href="/admin/finance/bank" className="back">
            ← Reconcile
          </Link>
          <h1>Bank rules</h1>
          <p>Statement lines whose description contains these words are recorded as the chosen expense, one at a time or all at once.</p>
        </div>
      </header>
      {p.saved && <div className="form-status ok">Saved.</div>}
      <div className="admin-grid">
        <div className="admin-main">
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>When the description contains</th>
                  <th>Record as</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rules.length === 0 && (
                  <tr>
                    <td colSpan={3} className="muted">
                      No rules yet. Examples: “kplc” → Utilities, “safaricom|internet” → Utilities, “charge|ledger fee” → Bank &amp; M-Pesa charges.
                    </td>
                  </tr>
                )}
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="row-title">{r.match_text.split("|").join(" or ")}</span>
                      <small>{r.direction === "out" ? "Money out" : "Money in or out"}</small>
                    </td>
                    <td>
                      {r.category}
                      <small>{[supplierName(r.supplier_id), r.has_vat ? "incl. VAT" : "", r.description].filter(Boolean).join(" · ")}</small>
                    </td>
                    <td className="row-actions">
                      <Link href={`/admin/finance/bank/rules?edit=${r.id}`} className="btn btn-outline btn-sm">
                        Edit
                      </Link>
                      <form action={deleteRuleAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <ConfirmButton message="Delete this rule?">×</ConfirmButton>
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
            <h2>{editing ? "Edit rule" : "Add a rule"}</h2>
            <RuleForm key={editing?.id ?? "new"} rule={editing} categories={EXPENSE_CATEGORIES} suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))} />
          </div>
        </aside>
      </div>
    </>
  );
}
