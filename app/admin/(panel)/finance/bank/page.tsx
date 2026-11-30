import Link from "next/link";
import { ConfirmButton } from "@/components/admin/FormBits";
import { StatementImport } from "@/components/admin/AutomationForms";
import { getBankTransactions, getMatchedIds, getRules, suggestFor, type BankTx } from "@/lib/bank";
import {
  EXPENSE_CATEGORIES,
  accountBalances,
  balanceDue,
  formatKes,
  getAccounts,
  getContacts,
  getExpenses,
  getInvoices,
  getPayments,
  getTransfers,
  isIssued,
  shortDate,
} from "@/lib/finance";
import { db } from "@/lib/pgrest";
import {
  applyRulesAction,
  createExpenseFromTxAction,
  deleteImportAction,
  matchTxAction,
  recordPaymentFromTxAction,
  setTxStatusAction,
  transferFromTxAction,
} from "../../../automation-actions";

export const metadata = { title: "Reconcile" };

type Props = { searchParams: Promise<{ account?: string; show?: string; error?: string; ruled?: string }> };

export default async function BankPage({ searchParams }: Props) {
  const p = await searchParams;
  const accounts = await getAccounts();
  if (!accounts.length) {
    return (
      <>
        <header className="page-head">
          <div>
            <h1>Reconcile</h1>
            <p>Import bank and M-Pesa statements and match them to your records.</p>
          </div>
        </header>
        <div className="panel muted">
          First add your bank and M-Pesa accounts in <Link href="/admin/finance/accounts">Bank &amp; Cash</Link>.
        </div>
      </>
    );
  }
  const account = accounts.find((a) => a.id === p.account) ?? accounts[0];
  const show = p.show === "matched" || p.show === "ignored" ? p.show : "todo";
  let missing = false;
  const [txs, matched, rules, payments, invoices, expenses, transfers, suppliers, imports] = await Promise.all([
    getBankTransactions(account.id).catch(() => {
      missing = true;
      return [] as BankTx[];
    }),
    getMatchedIds().catch(() => new Set<string>()),
    getRules().catch(() => []),
    getPayments(),
    getInvoices("kind=eq.invoice"),
    getExpenses(),
    getTransfers(),
    getContacts("supplier"),
    db<{ id: string; file_name: string; rows: number; added: number; skipped: number; created_at: string; created_by: string }[]>(
      `bank_imports?select=*&account_id=eq.${account.id}&order=created_at.desc&limit=8`
    ).catch(() => []),
  ]);
  const [bal] = accountBalances([account], payments, expenses, transfers);
  const lastWithBalance = txs.find((t) => t.balance !== null);
  const counts = { todo: txs.filter((t) => t.status === "unmatched").length, matched: txs.filter((t) => t.status === "matched").length, ignored: txs.filter((t) => t.status === "ignored").length };
  const list = txs.filter((t) => (show === "todo" ? t.status === "unmatched" : t.status === show));
  const numberOf = (id: string) => invoices.find((i) => i.id === id)?.number ?? "invoice";
  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? "account";
  const ctx = { payments, invoices, expenses, transfers, matched, rules, numberOf, accountName };
  const suggestions = new Map(list.filter((t) => t.status === "unmatched").map((t) => [t.id, suggestFor(t, ctx)]));
  // Lines that only have a rule (no existing record to match) can be recorded in one go.
  const ruleOnly = list.filter((t) => {
    const s = suggestions.get(t.id) ?? [];
    return t.amount < 0 && s.length > 0 && s.every((x) => x.type === "rule");
  });
  const openInvoices = invoices.filter((i) => isIssued(i) && balanceDue(i) > 0);
  const describe = (t: BankTx) => {
    if (t.match_type === "payment") {
      const pay = payments.find((x) => x.id === t.match_id);
      return pay ? (
        <Link href={`/admin/finance/invoices/${pay.invoice_id}`}>
          Payment {pay.receipt_number} on {numberOf(pay.invoice_id)}
        </Link>
      ) : (
        "Payment (deleted)"
      );
    }
    if (t.match_type === "expense") {
      const e = expenses.find((x) => x.id === t.match_id);
      return e ? `Expense: ${e.category}${e.description ? ` – ${e.description}` : ""}` : "Expense (deleted)";
    }
    if (t.match_type === "transfer") {
      const tr = transfers.find((x) => x.id === t.match_id);
      return tr ? `Transfer ${accountName(tr.from_account)} → ${accountName(tr.to_account)}` : "Transfer (deleted)";
    }
    return "";
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Reconcile · {account.name}</h1>
          <p>Import the bank or M-Pesa statement, then match each line to a payment, an expense or a transfer.</p>
        </div>
        <Link href="/admin/finance/bank/rules" className="btn btn-outline">
          Rules ({rules.length})
        </Link>
      </header>
      {missing && <div className="form-status err">The database is still being updated. Reload in a moment to enable statement imports.</div>}
      {p.error && <div className="form-status err">{p.error}</div>}
      {p.ruled && <div className="form-status ok">{p.ruled} expenses recorded from your rules.</div>}

      <nav className="tab-links" aria-label="Account" style={{ marginBottom: 16 }}>
        {accounts.map((a) => (
          <Link key={a.id} href={`/admin/finance/bank?account=${a.id}`} aria-current={a.id === account.id ? "page" : undefined}>
            {a.name}
          </Link>
        ))}
      </nav>

      <div className="kpi-grid">
        <div className="kpi">
          <span>Balance in your records</span>
          <strong>{formatKes(bal.balance)}</strong>
          <small>today, in Bank &amp; Cash</small>
        </div>
        <div className="kpi">
          <span>Statement balance</span>
          <strong>{lastWithBalance?.balance !== null && lastWithBalance ? formatKes(lastWithBalance.balance!) : "—"}</strong>
          <small>{lastWithBalance ? `on ${shortDate(lastWithBalance.date)}, last imported line` : "import a statement with a balance column"}</small>
        </div>
        <div className={`kpi${counts.todo ? " neg" : " pos"}`}>
          <span>To reconcile</span>
          <strong>{counts.todo}</strong>
          <small>
            {counts.matched} matched · {counts.ignored} ignored
          </small>
        </div>
      </div>

      <div className="admin-grid">
        <div className="admin-main">
          <nav className="tab-links" aria-label="Show" style={{ marginBottom: 12 }}>
            {(
              [
                ["todo", `To reconcile (${counts.todo})`],
                ["matched", `Matched (${counts.matched})`],
                ["ignored", `Ignored (${counts.ignored})`],
              ] as const
            ).map(([k, l]) => (
              <Link key={k} href={`/admin/finance/bank?account=${account.id}${k === "todo" ? "" : `&show=${k}`}`} aria-current={show === k ? "page" : undefined}>
                {l}
              </Link>
            ))}
          </nav>

          {show === "todo" && ruleOnly.length > 0 && (
            <form action={applyRulesAction} className="panel rules-bar">
              <input type="hidden" name="account" value={account.id} />
              <input type="hidden" name="txs" value={ruleOnly.map((t) => t.id).join(",")} />
              {ruleOnly.map((t) => {
                const s = suggestions.get(t.id)!.find((x) => x.type === "rule");
                return s && s.type === "rule" ? <input key={t.id} type="hidden" name={`rule-${t.id}`} value={s.rule.id} /> : null;
              })}
              <span>
                <strong>{ruleOnly.length}</strong> line{ruleOnly.length === 1 ? " matches" : "s match"} your rules ({formatKes(Math.abs(ruleOnly.reduce((n, t) => n + t.amount, 0)))}).
              </span>
              <button type="submit" className="btn btn-primary btn-sm">
                Record them as expenses
              </button>
            </form>
          )}

          {list.length === 0 && (
            <div className="panel muted">{show === "todo" ? (txs.length ? "Everything is reconciled. 🎉" : "No statement lines yet. Import a statement on the right.") : "Nothing here."}</div>
          )}

          <div className="tx-list">
            {list.map((t) => {
              const sug = suggestions.get(t.id) ?? [];
              const rule = sug.find((x) => x.type === "rule");
              return (
                <article key={t.id} className="panel tx" id={`tx-${t.id}`}>
                  <header className="tx-head">
                    <div>
                      <span className="tx-date">{shortDate(t.date)}</span>
                      <strong>{t.description || "(no description)"}</strong>
                      {t.reference && <small>Ref {t.reference}</small>}
                    </div>
                    <strong className={`tx-amount ${t.amount < 0 ? "neg" : "pos"}`}>
                      {t.amount < 0 ? "−" : "+"}
                      {formatKes(Math.abs(t.amount), false)}
                    </strong>
                  </header>

                  {t.status === "matched" && (
                    <div className="tx-actions">
                      <span className="badge live">Matched</span> <span className="small">{describe(t)}</span>
                      <form action={setTxStatusAction}>
                        <input type="hidden" name="tx" value={t.id} />
                        <input type="hidden" name="status" value="unmatched" />
                        <input type="hidden" name="show" value="matched" />
                        <ConfirmButton message="Unmatch this line? The payment / expense / transfer itself is kept.">Unmatch</ConfirmButton>
                      </form>
                    </div>
                  )}
                  {t.status === "ignored" && (
                    <form action={setTxStatusAction} className="tx-actions">
                      <input type="hidden" name="tx" value={t.id} />
                      <input type="hidden" name="status" value="unmatched" />
                      <input type="hidden" name="show" value="ignored" />
                      <span className="badge muted">Ignored</span>
                      <button type="submit" className="btn btn-outline btn-sm">
                        Reconcile it
                      </button>
                    </form>
                  )}

                  {t.status === "unmatched" && (
                    <>
                      {sug.filter((x) => x.type !== "rule").length > 0 && (
                        <div className="tx-suggest">
                          <span className="muted small">Suggested:</span>
                          {sug.map((s, i) =>
                            s.type === "invoice" ? (
                              <form key={i} action={recordPaymentFromTxAction}>
                                <input type="hidden" name="tx" value={t.id} />
                                <input type="hidden" name="invoice" value={s.id} />
                                <button type="submit" className="btn btn-primary btn-sm">
                                  Record payment on {s.label}
                                </button>
                              </form>
                            ) : s.type === "rule" ? null : (
                              <form key={i} action={matchTxAction}>
                                <input type="hidden" name="tx" value={t.id} />
                                <input type="hidden" name="type" value={s.type} />
                                <input type="hidden" name="target" value={s.id} />
                                <button type="submit" className="btn btn-primary btn-sm">
                                  Match: {s.label}
                                </button>
                              </form>
                            )
                          )}
                        </div>
                      )}
                      <details className="tx-more" open={sug.length === 0 || (sug.length === 1 && Boolean(rule))}>
                        <summary>{t.amount > 0 ? "Record this money in" : "Record this payment out"}</summary>
                        {t.amount > 0 ? (
                          <form action={recordPaymentFromTxAction} className="tx-form">
                            <input type="hidden" name="tx" value={t.id} />
                            <label className="sr-only" htmlFor={`inv-${t.id}`}>
                              Invoice
                            </label>
                            <select id={`inv-${t.id}`} name="invoice" required defaultValue="">
                              <option value="" disabled>
                                Payment for invoice…
                              </option>
                              {openInvoices.map((i) => (
                                <option key={i.id} value={i.id}>
                                  {i.number} · balance {formatKes(balanceDue(i), false)}
                                </option>
                              ))}
                            </select>
                            <button type="submit" className="btn btn-outline btn-sm">
                              Record payment
                            </button>
                          </form>
                        ) : (
                          <form action={createExpenseFromTxAction} className="tx-form tx-expense">
                            <input type="hidden" name="tx" value={t.id} />
                            <select name="category" required defaultValue={rule && rule.type === "rule" ? rule.rule.category : ""} aria-label="Category">
                              <option value="" disabled>
                                Expense category…
                              </option>
                              {EXPENSE_CATEGORIES.map((c) => (
                                <option key={c}>{c}</option>
                              ))}
                            </select>
                            <select name="supplier_id" defaultValue={rule && rule.type === "rule" ? rule.rule.supplier_id ?? "" : ""} aria-label="Supplier">
                              <option value="">Supplier (optional)</option>
                              {suppliers.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                            <input name="description" placeholder="Description" defaultValue={rule && rule.type === "rule" ? rule.rule.description : ""} aria-label="Description" />
                            <label className="check small">
                              <input type="checkbox" name="has_vat" defaultChecked={rule && rule.type === "rule" ? rule.rule.has_vat : false} /> Includes 16% VAT
                            </label>
                            {!rule && <input name="remember" placeholder="Remember: words to match next time (optional)" aria-label="Create a rule for next time" />}
                            <button type="submit" className="btn btn-outline btn-sm">
                              Record expense
                            </button>
                          </form>
                        )}
                        {accounts.length > 1 && (
                          <form action={transferFromTxAction} className="tx-form">
                            <input type="hidden" name="tx" value={t.id} />
                            <select name="other_account" required defaultValue="" aria-label="Other account">
                              <option value="" disabled>
                                {t.amount < 0 ? "Transfer to…" : "Transfer from…"}
                              </option>
                              {accounts
                                .filter((a) => a.id !== account.id)
                                .map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.name}
                                  </option>
                                ))}
                            </select>
                            <button type="submit" className="btn btn-outline btn-sm">
                              Record transfer
                            </button>
                          </form>
                        )}
                        <form action={setTxStatusAction} className="tx-form">
                          <input type="hidden" name="tx" value={t.id} />
                          <input type="hidden" name="status" value="ignored" />
                          <button type="submit" className="btn btn-outline btn-sm">
                            Ignore (bank charge already recorded, duplicate…)
                          </button>
                        </form>
                      </details>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        </div>

        <aside className="admin-side">
          <div className="panel">
            <h2>Import a statement</h2>
            <StatementImport accountId={account.id} accountName={account.name} />
          </div>
          {imports.length > 0 && (
            <div className="panel">
              <h2>Recent imports</h2>
              <ul className="payment-list">
                {imports.map((im) => (
                  <li key={im.id}>
                    <div>
                      <strong>{im.file_name || "Statement"}</strong>
                      <small>
                        {new Date(im.created_at).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi" })} · {im.added} added
                        {im.skipped ? `, ${im.skipped} already there` : ""}
                      </small>
                    </div>
                    <form action={deleteImportAction}>
                      <input type="hidden" name="import" value={im.id} />
                      <input type="hidden" name="account" value={account.id} />
                      <ConfirmButton message="Remove the lines of this import that are not matched yet?">×</ConfirmButton>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
