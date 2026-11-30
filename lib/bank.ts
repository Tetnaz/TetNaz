import "server-only";
import { createHash } from "node:crypto";
import { db } from "./pgrest";
import { balanceDue, isIssued, num, type Expense, type Invoice, type Payment, type Transfer } from "./finance";
import { invoiceNumbersIn, type StatementRow } from "./statement";

// Imported bank / M-Pesa statement lines and reconciling them with the books:
// each line is matched to a payment, an expense or a transfer, or ignored.

export type BankTx = {
  id: string;
  account_id: string;
  date: string;
  description: string;
  reference: string;
  amount: number;
  balance: number | null;
  fingerprint: string;
  status: "unmatched" | "matched" | "ignored";
  match_type: "payment" | "expense" | "transfer" | null;
  match_id: string | null;
  import_id: string | null;
  created_at: string;
};

export type BankRule = {
  id: string;
  name: string;
  match_text: string;
  direction: "in" | "out" | "any";
  category: string;
  supplier_id: string | null;
  has_vat: boolean;
  description: string;
  sort_order: number;
};

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Stable fingerprints so importing the same statement twice adds nothing. Identical lines on the same day are numbered. */
export function fingerprints(rows: StatementRow[]) {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const key = `${r.date}|${r.amount.toFixed(2)}|${norm(r.reference)}|${norm(r.description)}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return createHash("sha256").update(`${key}#${n}`).digest("hex").slice(0, 40);
  });
}

export async function getBankTransactions(accountId: string) {
  const rows = await db<BankTx[]>(`bank_transactions?select=*&account_id=eq.${encodeURIComponent(accountId)}&order=date.desc,created_at.desc`);
  return rows.map((r) => ({ ...r, amount: num(r.amount), balance: r.balance === null ? null : num(r.balance) }));
}

export async function getMatchedIds() {
  const rows = await db<{ match_type: string; match_id: string }[]>("bank_transactions?select=match_type,match_id&status=eq.matched");
  return new Set(rows.map((r) => `${r.match_type}:${r.match_id}`));
}

export async function getRules() {
  return db<BankRule[]>("bank_rules?select=*&order=sort_order.asc,created_at.asc");
}

/** First rule whose words appear in the line. "a|b" means a or b. */
export function ruleFor(tx: Pick<BankTx, "description" | "reference" | "amount">, rules: BankRule[]) {
  const text = norm(`${tx.description} ${tx.reference}`);
  return rules.find((r) => {
    if (r.direction === "in" && tx.amount < 0) return false;
    if (r.direction === "out" && tx.amount > 0) return false;
    return r.match_text
      .split("|")
      .map(norm)
      .filter(Boolean)
      .some((w) => text.includes(w));
  });
}

const days = (a: string, b: string) => Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 86_400_000;
const same = (a: number, b: number) => Math.abs(Math.abs(a) - Math.abs(b)) < 0.005;

export type Suggestion =
  | { type: "payment"; id: string; label: string }
  | { type: "invoice"; id: string; label: string; balance: number }
  | { type: "expense"; id: string; label: string }
  | { type: "transfer"; id: string; label: string }
  | { type: "rule"; rule: BankRule; label: string };

/** Best guesses for an unmatched line, most likely first. */
export function suggestFor(
  tx: BankTx,
  ctx: { payments: Payment[]; invoices: Invoice[]; expenses: Expense[]; transfers: Transfer[]; matched: Set<string>; rules: BankRule[]; numberOf: (id: string) => string; accountName: (id: string) => string }
): Suggestion[] {
  const out: Suggestion[] = [];
  const free = (type: string, id: string) => !ctx.matched.has(`${type}:${id}`);
  if (tx.amount > 0) {
    for (const p of ctx.payments)
      if (free("payment", p.id) && same(p.amount, tx.amount) && days(p.date, tx.date) <= 7 && (!p.account_id || p.account_id === tx.account_id))
        out.push({ type: "payment", id: p.id, label: `Payment ${p.receipt_number} on ${ctx.numberOf(p.invoice_id)} (${p.date})` });
    const mentioned = invoiceNumbersIn(`${tx.description} ${tx.reference}`);
    const open = ctx.invoices.filter((i) => isIssued(i) && balanceDue(i) > 0);
    for (const i of open.filter((i) => mentioned.includes(i.number))) out.push({ type: "invoice", id: i.id, label: `${i.number} (balance ${balanceDue(i).toLocaleString("en-KE")})`, balance: balanceDue(i) });
    for (const i of open.filter((i) => !mentioned.includes(i.number) && same(balanceDue(i), tx.amount)))
      out.push({ type: "invoice", id: i.id, label: `${i.number} (balance ${balanceDue(i).toLocaleString("en-KE")})`, balance: balanceDue(i) });
    for (const t of ctx.transfers)
      if (free("transfer", t.id) && t.to_account === tx.account_id && same(t.amount, tx.amount) && days(t.date, tx.date) <= 5)
        out.push({ type: "transfer", id: t.id, label: `Transfer from ${ctx.accountName(t.from_account)} (${t.date})` });
  } else {
    for (const e of ctx.expenses)
      if (free("expense", e.id) && e.status === "paid" && same(e.amount, tx.amount) && days(e.date, tx.date) <= 7 && (!e.account_id || e.account_id === tx.account_id))
        out.push({ type: "expense", id: e.id, label: `${e.category}${e.description ? ` – ${e.description}` : ""} (${e.date})` });
    for (const t of ctx.transfers)
      if (free("transfer", t.id) && t.from_account === tx.account_id && same(t.amount, tx.amount) && days(t.date, tx.date) <= 5)
        out.push({ type: "transfer", id: t.id, label: `Transfer to ${ctx.accountName(t.to_account)} (${t.date})` });
  }
  const rule = ruleFor(tx, ctx.rules);
  if (rule && rule.category) out.push({ type: "rule", rule, label: `Rule “${rule.name || rule.match_text}”: ${rule.category}` });
  return out;
}
