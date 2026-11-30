import Link from "next/link";
import { ConfirmButton } from "@/components/admin/FormBits";
import { AccountForm, TransferForm } from "@/components/admin/FinanceForms";
import { ACCOUNT_TYPES, accountBalances, formatKes, getAccounts, getExpenses, getPayments, getTransfers, shortDate, today } from "@/lib/finance";
import { archiveAccountAction, deleteTransferAction } from "../../../finance-actions";

export const metadata = { title: "Bank & Cash" };

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ edit?: string; saved?: string; moved?: string }> }) {
  const p = await searchParams;
  const [accounts, payments, expenses, transfers] = await Promise.all([getAccounts(true), getPayments(), getExpenses(), getTransfers()]);
  const balances = accountBalances(accounts, payments, expenses, transfers);
  const active = balances.filter((a) => !a.archived);
  const editing = p.edit ? accounts.find((a) => a.id === p.edit) : undefined;
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? "—";

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Bank &amp; Cash</h1>
          <p>Total {formatKes(active.reduce((n, a) => n + a.balance, 0))} across {active.length} accounts</p>
        </div>
      </header>
      {p.saved && <div className="form-status ok">Saved.</div>}
      {p.moved && <div className="form-status ok">Transfer recorded.</div>}
      <div className="admin-grid">
        <div className="admin-main">
          <div className="account-cards">
            {balances.map((a) => (
              <div key={a.id} className={`panel account-card${a.archived ? " archived" : ""}`}>
                <span className="badge">{ACCOUNT_TYPES[a.type]}</span>
                <h2>{a.name}</h2>
                {a.details && <small className="muted">{a.details}</small>}
                <strong className={a.balance < 0 ? "danger-text" : ""}>{formatKes(a.balance)}</strong>
                <small className="muted">
                  Opening {formatKes(a.opening_balance)} on {shortDate(a.opening_date)}
                </small>
                <div className="row-actions" style={{ textAlign: "left" }}>
                  <Link href={`/admin/finance/accounts?edit=${a.id}`} className="btn btn-outline btn-sm">
                    Edit
                  </Link>
                  <form action={archiveAccountAction}>
                    <input type="hidden" name="id" value={a.id} />
                    <input type="hidden" name="archived" value={String(!a.archived)} />
                    <button type="submit" className="btn btn-outline btn-sm">
                      {a.archived ? "Restore" : "Archive"}
                    </button>
                  </form>
                </div>
              </div>
            ))}
            {balances.length === 0 && <div className="panel muted">Add your first account on the right, e.g. your bank account, M-Pesa Paybill and petty cash.</div>}
          </div>

          <div className="panel">
            <h2>Transfers between accounts</h2>
            {active.length >= 2 ? <TransferForm accounts={active.map((a) => ({ id: a.id, name: a.name }))} today={today()} /> : <p className="muted small">Add at least two accounts to record transfers.</p>}
            {transfers.length > 0 && (
              <table className="admin-table compact" style={{ marginTop: 18 }}>
                <tbody>
                  {transfers.slice(0, 20).map((t) => (
                    <tr key={t.id}>
                      <td>{shortDate(t.date)}</td>
                      <td>
                        {name(t.from_account)} → {name(t.to_account)}
                        {t.reference && <small>{t.reference}</small>}
                      </td>
                      <td className="num">{formatKes(t.amount, false)}</td>
                      <td className="row-actions">
                        <form action={deleteTransferAction}>
                          <input type="hidden" name="id" value={t.id} />
                          <ConfirmButton message="Delete this transfer?">×</ConfirmButton>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
        <aside className="admin-side">
          <div className="panel">
            <h2>{editing ? `Edit ${editing.name}` : "Add an account"}</h2>
            <AccountForm key={editing?.id ?? "new"} account={editing} today={today()} />
            {editing && (
              <Link href="/admin/finance/accounts" className="small-link">
                Cancel editing
              </Link>
            )}
          </div>
          <div className="panel small muted">
            Balances = opening balance + payments received into the account − paid expenses from it ± transfers. Set the opening balance to the real balance on
            the day you start using the system.
          </div>
        </aside>
      </div>
    </>
  );
}
