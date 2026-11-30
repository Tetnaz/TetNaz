"use server";

import { redirect } from "next/navigation";
import { requireFinance } from "@/lib/admin/auth";
import { audit } from "@/lib/audit";
import { fingerprints, type BankRule, type BankTx } from "@/lib/bank";
import {
  EXPENSE_CATEGORIES,
  balanceDue,
  getAccounts,
  getBilling,
  getContact,
  getExpenses,
  getInvoice,
  isIssued,
  isLocked,
  nextNumber,
  num,
  syncAmountPaid,
} from "@/lib/finance";
import { emailDocument, parseEmails } from "@/lib/invoice-mail";
import { runDueRecurring, type ExpenseTemplate, type Frequency, type InvoiceTemplate, type Recurring, type RecurringMode } from "@/lib/recurring";
import { parseDate, type StatementRow } from "@/lib/statement";
import { db } from "@/lib/pgrest";
import type { FormState } from "./actions";

const text = (form: FormData, key: string, max = 300) => String(form.get(key) ?? "").trim().slice(0, max);
const enc = encodeURIComponent;
const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);
const amount = (form: FormData, key: string) => Math.round(num(text(form, key, 20).replace(/,/g, "")) * 100) / 100;
const kes = (n: number) => `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function fail(err: unknown): FormState {
  console.error(err);
  const message = err instanceof Error ? err.message : String(err);
  if (/bank_transactions|bank_rules|bank_imports|recurring_templates|emailed_at|attachment/.test(message) && /does not exist|Could not find/.test(message)) {
    return { error: "The database needs updating. The database is still being set up. Reload in a moment and try again." };
  }
  return { error: message.length < 220 ? message : "Something went wrong. Please try again." };
}

async function closedMessage(date: string) {
  const billing = await getBilling();
  return isLocked(billing, date) ? `The books are closed up to ${billing.lockDate}. This line is dated ${date}.` : null;
}

async function getTx(id: string) {
  if (!isUuid(id)) return null;
  const [tx] = await db<BankTx[]>(`bank_transactions?id=eq.${enc(id)}&select=*`);
  return tx ? { ...tx, amount: num(tx.amount) } : null;
}

const backTo = (accountId: string, extra = "") => redirect(`/admin/finance/bank?account=${accountId}${extra}`);

async function markMatched(tx: BankTx, type: "payment" | "expense" | "transfer", id: string) {
  await db(`bank_transactions?id=eq.${enc(tx.id)}`, { method: "PATCH", body: { status: "matched", match_type: type, match_id: id } });
}

// --- statement import --------------------------------------------------------------------

export async function importStatementAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const accountId = text(form, "account_id", 60);
  const accounts = await getAccounts(true);
  if (!accounts.some((a) => a.id === accountId)) return { error: "Choose the account this statement is for." };
  let rows: StatementRow[];
  try {
    rows = JSON.parse(String(form.get("rows") ?? "[]"));
  } catch {
    return { error: "The statement could not be read. Try saving it again as CSV." };
  }
  // Check every row again on the server.
  rows = (Array.isArray(rows) ? rows : [])
    .slice(0, 5000)
    .map((r) => ({
      date: parseDate(String(r.date ?? "")) ?? "",
      description: String(r.description ?? "").slice(0, 300),
      reference: String(r.reference ?? "").slice(0, 80),
      amount: Math.round(num(r.amount) * 100) / 100,
      balance: r.balance === null || r.balance === undefined || !Number.isFinite(Number(r.balance)) ? null : Math.round(Number(r.balance) * 100) / 100,
    }))
    .filter((r) => r.date && r.amount !== 0);
  if (!rows.length) return { error: "No lines with a date and an amount were found." };
  try {
    const prints = fingerprints(rows);
    const existing = new Set((await db<{ fingerprint: string }[]>(`bank_transactions?select=fingerprint&account_id=eq.${enc(accountId)}`)).map((r) => r.fingerprint));
    const fresh = rows.map((r, i) => ({ ...r, fingerprint: prints[i] })).filter((r) => !existing.has(r.fingerprint));
    const [imp] = await db<{ id: string }[]>("bank_imports", {
      method: "POST",
      body: { account_id: accountId, file_name: text(form, "file_name", 200), rows: rows.length, added: fresh.length, skipped: rows.length - fresh.length, created_by: admin.email },
      prefer: "return=representation",
    });
    for (let i = 0; i < fresh.length; i += 500) {
      await db("bank_transactions?on_conflict=account_id,fingerprint", {
        method: "POST",
        body: fresh.slice(i, i + 500).map((r) => ({ account_id: accountId, import_id: imp.id, ...r })),
        prefer: "resolution=ignore-duplicates,return=minimal",
      });
    }
    await audit(admin.email, "imported statement", "bank", accountId, `${fresh.length} new lines, ${rows.length - fresh.length} already imported (${text(form, "file_name", 100)})`);
    return { ok: `${fresh.length} new line${fresh.length === 1 ? "" : "s"} imported${rows.length - fresh.length ? `, ${rows.length - fresh.length} already there and skipped` : ""}.` };
  } catch (err) {
    return fail(err);
  }
}

// --- reconciling lines -------------------------------------------------------------------

export async function matchTxAction(form: FormData) {
  const admin = await requireFinance();
  const tx = await getTx(text(form, "tx", 60));
  if (!tx) redirect("/admin/finance/bank");
  const type = text(form, "type", 10) as "payment" | "expense" | "transfer";
  const target = text(form, "target", 60);
  if (!["payment", "expense", "transfer"].includes(type) || !isUuid(target)) backTo(tx.account_id);
  const taken = await db<{ id: string }[]>(`bank_transactions?select=id&status=eq.matched&match_type=eq.${type}&match_id=eq.${enc(target)}`);
  if (taken.length) backTo(tx.account_id, `&error=${enc("That record is already matched to another statement line.")}`);
  await markMatched(tx, type, target);
  await audit(admin.email, "matched statement line", "bank", tx.account_id, `${tx.date} ${kes(tx.amount)} → ${type}`);
  backTo(tx.account_id);
}

export async function recordPaymentFromTxAction(form: FormData) {
  const admin = await requireFinance();
  const tx = await getTx(text(form, "tx", 60));
  if (!tx || tx.amount <= 0) redirect("/admin/finance/bank");
  const inv = await getInvoice(text(form, "invoice", 60));
  if (!inv || !isIssued(inv)) backTo(tx.account_id, `&error=${enc("Choose an issued invoice.")}`);
  const closed = await closedMessage(tx.date);
  if (closed) backTo(tx.account_id, `&error=${enc(closed)}`);
  const due = balanceDue(inv!);
  const value = Math.min(tx.amount, due);
  if (value <= 0) backTo(tx.account_id, `&error=${enc(`${inv!.number} is already fully paid.`)}`);
  const accounts = await getAccounts(true);
  const acc = accounts.find((a) => a.id === tx.account_id);
  const [p] = await db<{ id: string }[]>("payments", {
    method: "POST",
    body: {
      receipt_number: await nextNumber("receipt"),
      invoice_id: inv!.id,
      customer_id: inv!.customer_id,
      account_id: tx.account_id,
      date: tx.date,
      amount: value,
      method: acc?.type === "mpesa" ? "mpesa" : acc?.type === "cash" ? "cash" : "bank",
      reference: (tx.reference || tx.description).slice(0, 80).toUpperCase(),
      notes: value < tx.amount ? `Part of a ${kes(tx.amount)} statement line` : "From bank statement",
      created_by: admin.email,
    },
    prefer: "return=representation",
  });
  await syncAmountPaid(inv!.id);
  await markMatched(tx, "payment", p.id);
  await audit(admin.email, "recorded payment", "payment", inv!.id, `${kes(value)} on ${inv!.number} from statement`);
  backTo(tx.account_id, value < tx.amount ? `&error=${enc(`Recorded ${kes(value)} (the full balance of ${inv!.number}); the line was ${kes(tx.amount)}.`)}` : "");
}

export async function createExpenseFromTxAction(form: FormData) {
  const admin = await requireFinance();
  const tx = await getTx(text(form, "tx", 60));
  if (!tx || tx.amount >= 0) redirect("/admin/finance/bank");
  const category = text(form, "category", 60);
  if (!EXPENSE_CATEGORIES.includes(category)) backTo(tx.account_id, `&error=${enc("Choose a category for the expense.")}`);
  const closed = await closedMessage(tx.date);
  if (closed) backTo(tx.account_id, `&error=${enc(closed)}`);
  const value = Math.abs(tx.amount);
  const supplier = text(form, "supplier_id", 60);
  const vat = form.get("has_vat") === "on" ? Math.round(((value * 16) / 116) * 100) / 100 : 0;
  const [e] = await db<{ id: string }[]>("expenses", {
    method: "POST",
    body: {
      date: tx.date,
      supplier_id: isUuid(supplier) ? supplier : null,
      category,
      description: (text(form, "description", 300) || tx.description).slice(0, 500),
      amount: value,
      vat_amount: vat,
      status: "paid",
      account_id: tx.account_id,
      reference: tx.reference.slice(0, 80),
      created_by: admin.email,
    },
    prefer: "return=representation",
  });
  await markMatched(tx, "expense", e.id);
  // "Remember this" turns the choice into a rule for next time.
  const remember = text(form, "remember", 120);
  if (remember) {
    await db("bank_rules", {
      method: "POST",
      body: { name: remember, match_text: remember.toLowerCase(), direction: "out", category, supplier_id: isUuid(supplier) ? supplier : null, has_vat: vat > 0, description: text(form, "description", 300) },
    }).catch(() => {});
  }
  await audit(admin.email, "recorded expense from statement", "expense", e.id, `${category} · ${kes(value)}`);
  backTo(tx.account_id);
}

export async function transferFromTxAction(form: FormData) {
  const admin = await requireFinance();
  const tx = await getTx(text(form, "tx", 60));
  if (!tx) redirect("/admin/finance/bank");
  const other = text(form, "other_account", 60);
  if (!isUuid(other) || other === tx.account_id) backTo(tx.account_id, `&error=${enc("Choose the other account.")}`);
  const closed = await closedMessage(tx.date);
  if (closed) backTo(tx.account_id, `&error=${enc(closed)}`);
  const out = tx.amount < 0;
  const [t] = await db<{ id: string }[]>("account_transfers", {
    method: "POST",
    body: { date: tx.date, from_account: out ? tx.account_id : other, to_account: out ? other : tx.account_id, amount: Math.abs(tx.amount), reference: (tx.reference || tx.description).slice(0, 80), created_by: admin.email },
    prefer: "return=representation",
  });
  await markMatched(tx, "transfer", t.id);
  await audit(admin.email, "recorded transfer from statement", "transfer", t.id, kes(Math.abs(tx.amount)));
  backTo(tx.account_id);
}

export async function setTxStatusAction(form: FormData) {
  const admin = await requireFinance();
  const tx = await getTx(text(form, "tx", 60));
  if (!tx) redirect("/admin/finance/bank");
  const status = text(form, "status", 12);
  if (status === "ignored" || status === "unmatched") {
    await db(`bank_transactions?id=eq.${enc(tx.id)}`, { method: "PATCH", body: { status, match_type: null, match_id: null } });
    await audit(admin.email, status === "ignored" ? "ignored statement line" : "unmatched statement line", "bank", tx.account_id, `${tx.date} ${kes(tx.amount)}`);
  }
  backTo(tx.account_id, `&show=${text(form, "show", 12) || "todo"}`);
}

export async function deleteImportAction(form: FormData) {
  const admin = await requireFinance();
  const id = text(form, "import", 60);
  const account = text(form, "account", 60);
  // Only lines not yet matched are removed; matched ones stay with their records.
  await db(`bank_transactions?import_id=eq.${enc(id)}&status=neq.matched`, { method: "DELETE" });
  await audit(admin.email, "removed imported lines", "bank", account, `Import ${id}`);
  backTo(account);
}

export async function applyRulesAction(form: FormData) {
  const admin = await requireFinance();
  const accountId = text(form, "account", 60);
  const ids = String(form.get("txs") ?? "").split(",").filter(isUuid).slice(0, 500);
  const [rules, billing] = await Promise.all([db<BankRule[]>("bank_rules?select=*"), getBilling()]);
  let made = 0;
  for (const id of ids) {
    const tx = await getTx(id);
    const ruleId = String(form.get(`rule-${id}`) ?? "");
    const rule = rules.find((r) => r.id === ruleId);
    if (!tx || tx.status !== "unmatched" || tx.amount >= 0 || !rule || isLocked(billing, tx.date)) continue;
    const value = Math.abs(tx.amount);
    const [e] = await db<{ id: string }[]>("expenses", {
      method: "POST",
      body: {
        date: tx.date,
        supplier_id: rule.supplier_id,
        category: rule.category,
        description: (rule.description || tx.description).slice(0, 500),
        amount: value,
        vat_amount: rule.has_vat ? Math.round(((value * 16) / 116) * 100) / 100 : 0,
        status: "paid",
        account_id: tx.account_id,
        reference: tx.reference.slice(0, 80),
        created_by: admin.email,
      },
      prefer: "return=representation",
    });
    await markMatched(tx, "expense", e.id);
    made++;
  }
  await audit(admin.email, "applied rules", "bank", accountId, `${made} expenses recorded`);
  backTo(accountId, `&ruled=${made}`);
}

// --- rules ---------------------------------------------------------------------------------

export async function saveRuleAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const match = text(form, "match_text", 200).toLowerCase();
  const category = text(form, "category", 60);
  if (!match) return { error: "Enter the words to look for." };
  if (!EXPENSE_CATEGORIES.includes(category)) return { error: "Choose a category." };
  const direction = text(form, "direction", 4);
  const supplier = text(form, "supplier_id", 60);
  const row = {
    name: text(form, "name", 80) || match,
    match_text: match,
    direction: direction === "in" || direction === "any" ? direction : "out",
    category,
    supplier_id: isUuid(supplier) ? supplier : null,
    has_vat: form.get("has_vat") === "on",
    description: text(form, "description", 200),
  };
  try {
    const id = text(form, "id", 60);
    if (isUuid(id)) await db(`bank_rules?id=eq.${enc(id)}`, { method: "PATCH", body: row });
    else await db("bank_rules", { method: "POST", body: row });
    await audit(admin.email, isUuid(id) ? "updated rule" : "added rule", "bank", "", `“${match}” → ${category}`);
  } catch (err) {
    return fail(err);
  }
  redirect("/admin/finance/bank/rules?saved=1");
}

export async function deleteRuleAction(form: FormData) {
  const admin = await requireFinance();
  const id = text(form, "id", 60);
  if (isUuid(id)) await db(`bank_rules?id=eq.${enc(id)}`, { method: "DELETE" });
  await audit(admin.email, "deleted rule", "bank", "", id);
  redirect("/admin/finance/bank/rules");
}

// --- recurring -------------------------------------------------------------------------------

const FREQS = ["weekly", "monthly", "quarterly", "yearly"];

export async function saveRecurringAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const frequency = text(form, "frequency", 10) as Frequency;
  const nextDate = parseDate(text(form, "next_date", 10));
  const endDate = text(form, "end_date", 10) ? parseDate(text(form, "end_date", 10)) : null;
  const mode = text(form, "mode", 8) as RecurringMode;
  const name = text(form, "name", 100);
  if (!FREQS.includes(frequency)) return { error: "Choose how often." };
  if (!nextDate) return { error: "Choose the date of the next one." };
  if (endDate && endDate < nextDate) return { error: "The end date is before the next date." };
  const id = text(form, "id", 60);
  try {
    if (isUuid(id)) {
      const [cur] = await db<Recurring[]>(`recurring_templates?id=eq.${enc(id)}&select=*`);
      if (!cur) return { error: "Not found." };
      const modes = cur.kind === "invoice" ? ["draft", "issue", "email"] : ["unpaid", "paid"];
      await db(`recurring_templates?id=eq.${enc(id)}`, {
        method: "PATCH",
        body: { name: name || cur.name, frequency, next_date: nextDate, end_date: endDate, mode: modes.includes(mode) ? mode : cur.mode, active: form.get("active") === "on" },
      });
      await audit(admin.email, "updated recurring", cur.kind, id, `${name || cur.name}: ${frequency}, next ${nextDate}`);
      return { ok: "Saved." };
    }
    // New, from an existing invoice or expense.
    const sourceType = text(form, "source_type", 10);
    const sourceId = text(form, "source_id", 60);
    let kind: "invoice" | "expense";
    let template: InvoiceTemplate | ExpenseTemplate;
    let label: string;
    if (sourceType === "invoice") {
      const inv = await getInvoice(sourceId);
      if (!inv || inv.kind !== "invoice") return { error: "Invoice not found." };
      const customer = await getContact(inv.customer_id);
      const billing = await getBilling();
      const dueDays = inv.due_date ? Math.max(0, Math.round((new Date(inv.due_date).getTime() - new Date(inv.issue_date).getTime()) / 86_400_000)) : billing.paymentDays;
      template = { customer_id: inv.customer_id, items: inv.items, discount: inv.discount, notes: inv.notes, terms: inv.terms, lpo_number: inv.lpo_number, dueDays };
      kind = "invoice";
      label = name || `${customer?.name ?? "Customer"} – ${inv.items[0]?.description ?? "invoice"}`.slice(0, 100);
      if (!["draft", "issue", "email"].includes(mode)) return { error: "Choose what should happen each time." };
      if (mode === "email" && !customer?.email) return { error: `${customer?.name ?? "This customer"} has no email address. Add it in Customers & Suppliers, or choose another option.` };
    } else {
      const [e] = await getExpenses(`id=eq.${enc(sourceId)}`);
      if (!e) return { error: "Expense not found." };
      const account = text(form, "account_id", 60);
      template = { category: e.category, supplier_id: e.supplier_id, description: e.description, amount: e.amount, vat_amount: e.vat_amount, account_id: isUuid(account) ? account : e.account_id, reference: e.reference, dueDays: 14 };
      kind = "expense";
      label = name || `${e.category}${e.description ? ` – ${e.description}` : ""}`.slice(0, 100);
      if (!["unpaid", "paid"].includes(mode)) return { error: "Choose what should happen each time." };
      if (mode === "paid" && !(template as ExpenseTemplate).account_id) return { error: "Choose the account it is paid from." };
    }
    await db("recurring_templates", {
      method: "POST",
      body: { kind, name: label, frequency, next_date: nextDate, end_date: endDate, mode, template, created_by: admin.email },
    });
    await audit(admin.email, "set up recurring", kind, sourceId, `${label}: ${frequency} from ${nextDate}`);
  } catch (err) {
    return fail(err);
  }
  // Anything due today is created straight away.
  await runDueRecurring().catch(() => {});
  redirect("/admin/finance/recurring?saved=1");
}

export async function deleteRecurringAction(form: FormData) {
  const admin = await requireFinance();
  const id = text(form, "id", 60);
  if (isUuid(id)) await db(`recurring_templates?id=eq.${enc(id)}`, { method: "DELETE" });
  await audit(admin.email, "deleted recurring", "settings", id, "Already created documents are kept");
  redirect("/admin/finance/recurring?deleted=1");
}

export async function runRecurringNowAction() {
  await requireFinance();
  const r = await runDueRecurring();
  redirect(`/admin/finance/recurring?ran=${r.created}`);
}

// --- emailing documents ------------------------------------------------------------------------

export async function emailDocAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const inv = await getInvoice(text(form, "id", 60));
  if (!inv) return { error: "Document not found." };
  if (inv.status === "draft") return { error: "Issue the document before emailing it." };
  if (inv.status === "void") return { error: "This document is void." };
  const reminder = form.get("reminder") === "1";
  if (reminder && (inv.kind !== "invoice" || balanceDue(inv) <= 0)) return { error: "There is nothing left to pay on this invoice." };
  try {
    const customer = await getContact(inv.customer_id);
    const to = parseEmails(text(form, "to", 500));
    await emailDocument({ inv, customer, to, message: text(form, "message", 2000), reminder, actor: admin.email });
    // Save a new address on the customer for next time.
    if (customer && !customer.email && to[0]) await db(`contacts?id=eq.${enc(customer.id)}`, { method: "PATCH", body: { email: to.join(", ") } }).catch(() => {});
    return { ok: reminder ? `Reminder sent to ${to.join(", ")}.` : `Sent to ${to.join(", ")}.` };
  } catch (err) {
    return fail(err);
  }
}
