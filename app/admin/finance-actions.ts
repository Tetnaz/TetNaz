"use server";

import { redirect } from "next/navigation";
import { requireFinance } from "@/lib/admin/auth";
import { audit } from "@/lib/audit";
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  balanceDue,
  calcTotals,
  defaultBilling,
  getBilling,
  getInvoice,
  getInvoices,
  getPayments,
  isIssued,
  isLocked,
  nextNumber,
  num,
  saveBilling,
  syncAmountCredited,
  syncAmountPaid,
  today,
  type Billing,
  type LineItem,
  type VatCode,
} from "@/lib/finance";
import { db, deletePrivate, uploadPrivate } from "@/lib/pgrest";
import type { FormState } from "./actions";

const text = (form: FormData, key: string, max = 300) => String(form.get(key) ?? "").trim().slice(0, max);
const date = (form: FormData, key: string) => (/^\d{4}-\d{2}-\d{2}$/.test(text(form, key, 10)) ? text(form, key, 10) : null);
const amount = (form: FormData, key: string) => Math.round(num(text(form, key, 20).replace(/,/g, "")) * 100) / 100;
const id = (form: FormData, key = "id") => text(form, key, 60);
const enc = encodeURIComponent;

function fail(err: unknown): FormState {
  console.error(err);
  const message = err instanceof Error ? err.message : String(err);
  return { error: message.length < 200 ? message : "Something went wrong while saving. Please try again." };
}

const kes = (n: number) => `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Message when a date falls in a period whose books are closed. */
const lockedMessage = (lockDate: string) =>
  `The books are closed up to ${lockDate} (VAT already filed). Change the date, or ask the owner to reopen the period in Finance → Settings.`;

async function closedFor(...dates: (string | null | undefined)[]) {
  const billing = await getBilling();
  return dates.some((d) => isLocked(billing, d)) ? lockedMessage(billing.lockDate) : null;
}

const addDays = (d: string, days: number) => {
  const dt = new Date(d + "T00:00:00Z");
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
};

// --- customers & suppliers ------------------------------------------------------------------

function contactFields(form: FormData, prefix = "") {
  return {
    name: text(form, `${prefix}name`, 160),
    contact_person: text(form, `${prefix}contact_person`, 120),
    email: text(form, `${prefix}email`, 160),
    phone: text(form, `${prefix}phone`, 40),
    kra_pin: text(form, `${prefix}kra_pin`, 20).toUpperCase(),
    address: text(form, `${prefix}address`, 300),
    notes: text(form, `${prefix}notes`, 1000),
  };
}

export async function saveContactAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const type = form.get("type") === "supplier" ? "supplier" : "customer";
  const fields = contactFields(form);
  if (!fields.name) return { error: "Enter a name." };
  const existing = id(form);
  try {
    if (existing) await db(`contacts?id=eq.${enc(existing)}`, { method: "PATCH", body: fields });
    else await db("contacts", { method: "POST", body: { type, ...fields } });
    await audit(admin.email, existing ? "updated" : "created", "contact", existing, `${type === "supplier" ? "Supplier" : "Customer"} ${fields.name}`);
  } catch (err) {
    return fail(err);
  }
  redirect(`/admin/finance/contacts?type=${type}&saved=1`);
}

export async function deleteContactAction(form: FormData) {
  await requireFinance();
  const cid = id(form);
  const type = form.get("type") === "supplier" ? "supplier" : "customer";
  const used =
    (await db<{ id: string }[]>(`invoices?customer_id=eq.${enc(cid)}&select=id&limit=1`)).length +
    (await db<{ id: string }[]>(`expenses?supplier_id=eq.${enc(cid)}&select=id&limit=1`)).length;
  if (used) redirect(`/admin/finance/contacts?type=${type}&error=${enc("This contact has invoices or expenses, so it can't be deleted.")}`);
  await db(`contacts?id=eq.${enc(cid)}`, { method: "DELETE" });
  redirect(`/admin/finance/contacts?type=${type}&deleted=1`);
}

// --- quotes & invoices ------------------------------------------------------------------------

function parseItems(raw: string): LineItem[] {
  let rows: unknown;
  try {
    rows = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(rows)) return [];
  return rows
    .slice(0, 100)
    .map((r: Record<string, unknown>) => ({
      description: String(r.description ?? "").trim().slice(0, 500),
      product: String(r.product ?? "").slice(0, 100) || undefined,
      item: /^[0-9a-f-]{36}$/i.test(String(r.item ?? "")) ? String(r.item) : undefined,
      qty: Math.max(0, Math.min(100000, num(r.qty))),
      unitPrice: Math.max(0, Math.round(num(r.unitPrice) * 100) / 100),
      vat: (["standard", "zero", "exempt"].includes(String(r.vat)) ? r.vat : "standard") as VatCode,
    }))
    .filter((i) => i.description && i.qty > 0);
}

export async function saveInvoiceAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const existingId = id(form);
  const kindRaw = text(form, "kind", 20);
  const kind = kindRaw === "quote" ? "quote" : kindRaw === "credit_note" ? "credit_note" : "invoice";
  const items = parseItems(String(form.get("items") ?? "[]"));
  if (!items.length) return { error: "Add at least one line with a description and quantity." };

  let newId = existingId;
  try {
    const billing = await getBilling();
    let customerId = id(form, "customer_id");
    // Credit notes always belong to the customer of the invoice they correct.
    const creditFor = kind === "credit_note" ? await getInvoice(id(form, "credit_for")) : null;
    if (kind === "credit_note") {
      if (!creditFor || !isIssued(creditFor)) return { error: "A credit note must be made against an issued invoice." };
      customerId = creditFor.customer_id;
    } else if (customerId === "new") {
      const fields = contactFields(form, "new_");
      if (!fields.name) return { error: "Enter the new customer's name." };
      const [created] = await db<{ id: string }[]>("contacts", { method: "POST", body: { type: "customer", ...fields }, prefer: "return=representation" });
      customerId = created.id;
    }
    if (!customerId) return { error: "Choose a customer." };

    const issue = date(form, "issue_date") ?? today();
    const totals = calcTotals(items, amount(form, "discount"), billing.vatRegistered);
    const reason = text(form, "credit_reason", 120);
    if (kind === "credit_note") {
      if (!reason) return { error: "Choose the reason for the credit note." };
      // Other issued credit notes on the same invoice (excluding this one).
      const others = (await getInvoices(`kind=eq.credit_note&credit_for=eq.${enc(creditFor!.id)}`)).filter((c) => c.id !== existingId && c.status !== "draft" && c.status !== "void");
      const room = Math.round((creditFor!.total - others.reduce((n, c) => n + c.total, 0)) * 100) / 100;
      if (totals.total > room + 0.001) return { error: `This credit note (${kes(totals.total)}) is more than what is left to credit on ${creditFor!.number} (${kes(room)}).` };
      if (issue < creditFor!.issue_date) return { error: `The credit note date can't be before the invoice date (${creditFor!.issue_date}).` };
    }
    const row = {
      customer_id: customerId,
      issue_date: issue,
      due_date: kind === "credit_note" ? null : date(form, "due_date") ?? addDays(issue, kind === "quote" ? billing.quoteValidityDays : billing.paymentDays),
      lpo_number: text(form, "lpo_number", 60),
      items,
      subtotal: totals.subtotal,
      discount: totals.discount,
      vat_total: totals.vat,
      total: totals.total,
      notes: text(form, "notes", 2000),
      terms: text(form, "terms", 2000),
      ...(kind === "credit_note" ? { credit_for: creditFor!.id, credit_reason: reason } : {}),
      updated_at: new Date().toISOString(),
    };

    if (existingId) {
      const current = await getInvoice(existingId);
      if (!current) return { error: "This document no longer exists." };
      if (current.status === "void" || current.status === "converted") return { error: "Void or invoiced documents can't be edited." };
      if (current.kind !== "quote" && current.status !== "draft") {
        const closed = await closedFor(current.issue_date, issue);
        if (closed) return { error: closed };
      }
      if (current.etims_status === "sent") return { error: "This document has already been sent to KRA eTIMS and can't be changed. Issue a credit note instead." };
      if (current.amount_paid + current.amount_credited > totals.total) return { error: `Payments and credit notes of ${kes(current.amount_paid + current.amount_credited)} are already recorded, more than the new total.` };
      await db(`invoices?id=eq.${enc(existingId)}`, { method: "PATCH", body: row });
      if (kind === "credit_note") await syncAmountCredited(creditFor!.id);
      await audit(admin.email, "updated", kind, existingId, `${current.number} · ${kes(totals.total)}`);
    } else {
      const status = form.get("intent") === "send" ? "sent" : "draft";
      if (status === "sent" && kind !== "quote") {
        const closed = await closedFor(issue);
        if (closed) return { error: closed };
      }
      const number = await nextNumber(kind);
      const [created] = await db<{ id: string }[]>("invoices", {
        method: "POST",
        body: { kind, number, status, created_by: admin.email, ...row },
        prefer: "return=representation",
      });
      newId = created.id;
      if (kind === "credit_note") await syncAmountCredited(creditFor!.id);
      await audit(admin.email, status === "sent" ? "issued" : "created draft", kind, newId, `${number} · ${kes(totals.total)}${kind === "credit_note" ? ` against ${creditFor!.number} (${reason})` : ""}`);
    }
  } catch (err) {
    return fail(err);
  }
  redirect(`/admin/finance/invoices/${newId}?saved=1`);
}

const allowed: Record<string, string[]> = {
  invoice: ["draft", "sent", "void"],
  quote: ["draft", "sent", "accepted", "declined", "void"],
  credit_note: ["sent", "void"],
};

const STATUS_WORDS: Record<string, string> = { sent: "issued", void: "voided", accepted: "marked accepted", declined: "marked declined", draft: "set to draft" };

export async function invoiceStatusAction(form: FormData) {
  const admin = await requireFinance();
  const inv = await getInvoice(id(form));
  const status = text(form, "status", 20);
  const back = (msg: string) => redirect(`/admin/finance/invoices/${id(form)}?error=${enc(msg)}`);
  if (inv && allowed[inv.kind].includes(status) && inv.status !== "converted") {
    if (inv.kind !== "quote") {
      const closed = await closedFor(inv.issue_date);
      if (closed) back(closed);
    }
    if (status === "void" && inv.amount_paid > 0) back("Delete the payments on this invoice before voiding it.");
    if (status === "void" && inv.amount_credited > 0) back("Void the credit notes on this invoice first.");
    if (status === "void" && inv.etims_status === "sent") back("This document is already registered with KRA eTIMS. Issue a credit note instead of voiding it.");
    if (inv.kind === "credit_note" && status === "sent") {
      const parent = inv.credit_for ? await getInvoice(inv.credit_for) : null;
      if (!parent || !isIssued(parent)) back("The invoice this credit note is for is no longer issued.");
    }
    await db(`invoices?id=eq.${enc(inv.id)}`, { method: "PATCH", body: { status, updated_at: new Date().toISOString() } });
    if (inv.kind === "credit_note" && inv.credit_for) await syncAmountCredited(inv.credit_for);
    await audit(admin.email, STATUS_WORDS[status] ?? status, inv.kind, inv.id, `${inv.number} · ${kes(inv.total)}`);
  }
  redirect(`/admin/finance/invoices/${id(form)}`);
}

export async function convertQuoteAction(form: FormData) {
  const admin = await requireFinance();
  const quote = await getInvoice(id(form));
  if (!quote || quote.kind !== "quote" || quote.status === "converted" || quote.status === "void") redirect(`/admin/finance/invoices/${id(form)}`);
  const billing = await getBilling();
  const issue = today();
  const [created] = await db<{ id: string }[]>("invoices", {
    method: "POST",
    body: {
      kind: "invoice",
      number: await nextNumber("invoice"),
      status: "draft",
      customer_id: quote.customer_id,
      issue_date: issue,
      due_date: addDays(issue, billing.paymentDays),
      lpo_number: quote.lpo_number,
      items: quote.items,
      subtotal: quote.subtotal,
      discount: quote.discount,
      vat_total: quote.vat_total,
      total: quote.total,
      notes: quote.notes,
      terms: billing.invoiceTerms,
      converted_from: quote.id,
      created_by: admin.email,
    },
    prefer: "return=representation",
  });
  await db(`invoices?id=eq.${enc(quote.id)}`, { method: "PATCH", body: { status: "converted", updated_at: new Date().toISOString() } });
  await audit(admin.email, "converted to invoice", "quote", quote.id, quote.number);
  redirect(`/admin/finance/invoices/${created.id}?converted=1`);
}

export async function duplicateInvoiceAction(form: FormData) {
  const admin = await requireFinance();
  const src = await getInvoice(id(form));
  if (!src || src.kind === "credit_note") redirect("/admin/finance/invoices");
  const billing = await getBilling();
  const issue = today();
  const [created] = await db<{ id: string }[]>("invoices", {
    method: "POST",
    body: {
      kind: src.kind,
      number: await nextNumber(src.kind),
      status: "draft",
      customer_id: src.customer_id,
      issue_date: issue,
      due_date: addDays(issue, src.kind === "quote" ? billing.quoteValidityDays : billing.paymentDays),
      lpo_number: "",
      items: src.items,
      subtotal: src.subtotal,
      discount: src.discount,
      vat_total: src.vat_total,
      total: src.total,
      notes: src.notes,
      terms: src.terms,
      created_by: admin.email,
    },
    prefer: "return=representation",
  });
  redirect(`/admin/finance/invoices/${created.id}?saved=1`);
}

export async function deleteInvoiceAction(form: FormData) {
  const admin = await requireFinance();
  const inv = await getInvoice(id(form));
  if (!inv) redirect("/admin/finance/invoices");
  if (inv.status !== "draft" || inv.amount_paid > 0) {
    redirect(`/admin/finance/invoices/${inv.id}?error=${enc("Only drafts without payments can be deleted. Void it instead, so the number stays on record.")}`);
  }
  await db(`invoices?converted_from=eq.${enc(inv.id)}`, { method: "PATCH", body: { converted_from: null } }).catch(() => {});
  await db(`invoices?id=eq.${enc(inv.id)}`, { method: "DELETE" });
  if (inv.kind === "credit_note" && inv.credit_for) await syncAmountCredited(inv.credit_for);
  await audit(admin.email, "deleted draft", inv.kind, inv.id, inv.number);
  redirect(`/admin/finance/invoices?kind=${inv.kind}&deleted=1`);
}

export async function etimsAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  try {
    await audit(admin.email, "recorded eTIMS number", "etims", id(form), text(form, "etims_number", 60));
    await db(`invoices?id=eq.${enc(id(form))}`, {
      method: "PATCH",
      body: { etims_number: text(form, "etims_number", 60), etims_control_code: text(form, "etims_control_code", 120), updated_at: new Date().toISOString() },
    });
  } catch (err) {
    return fail(err);
  }
  return { ok: "eTIMS details saved." };
}

// --- payments -----------------------------------------------------------------------------------

export async function addPaymentAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const inv = await getInvoice(id(form, "invoice_id"));
  if (!inv || inv.kind !== "invoice") return { error: "Invoice not found." };
  if (inv.status === "void") return { error: "This invoice is void." };
  const value = amount(form, "amount");
  const due = balanceDue(inv);
  if (value <= 0) return { error: "Enter the amount received." };
  if (value > due + 0.001) return { error: `That is more than the balance due (${due.toLocaleString("en-KE", { minimumFractionDigits: 2 })}).` };
  const payDate = date(form, "date") ?? today();
  const closedPay = await closedFor(payDate);
  if (closedPay) return { error: closedPay };
  const method = text(form, "method", 10) as keyof typeof PAYMENT_METHODS;
  try {
    await db("payments", {
      method: "POST",
      body: {
        receipt_number: await nextNumber("receipt"),
        invoice_id: inv.id,
        customer_id: inv.customer_id,
        account_id: id(form, "account_id") || null,
        date: payDate,
        amount: value,
        method: method in PAYMENT_METHODS ? method : "bank",
        reference: text(form, "reference", 80).toUpperCase(),
        notes: text(form, "notes", 500),
        created_by: admin.email,
      },
    });
    await syncAmountPaid(inv.id);
    if (inv.status === "draft") await db(`invoices?id=eq.${enc(inv.id)}`, { method: "PATCH", body: { status: "sent" } });
    await audit(admin.email, "recorded payment", "payment", inv.id, `${kes(value)} on ${inv.number}`);
  } catch (err) {
    return fail(err);
  }
  redirect(`/admin/finance/invoices/${inv.id}?paid=1`);
}

export async function deletePaymentAction(form: FormData) {
  const admin = await requireFinance();
  const [p] = await getPayments(`id=eq.${enc(id(form))}`);
  if (p) {
    const closed = await closedFor(p.date);
    if (closed) redirect(`/admin/finance/invoices/${p.invoice_id}?error=${enc(closed)}`);
    await db(`payments?id=eq.${enc(p.id)}`, { method: "DELETE" });
    await syncAmountPaid(p.invoice_id);
    await db(`bank_transactions?match_type=eq.payment&match_id=eq.${enc(p.id)}`, { method: "PATCH", body: { status: "unmatched", match_type: null, match_id: null } }).catch(() => {});
    await audit(admin.email, "deleted payment", "payment", p.invoice_id, `${p.receipt_number} · ${kes(p.amount)}`);
  }
  redirect(`/admin/finance/invoices/${p?.invoice_id ?? ""}`);
}

// --- expenses -------------------------------------------------------------------------------------

export async function saveExpenseAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const category = text(form, "category", 60);
  const value = amount(form, "amount");
  const vat = form.get("has_vat") === "on" ? (amount(form, "vat_amount") || Math.round((value * 16) / 116 * 100) / 100) : 0;
  if (!EXPENSE_CATEGORIES.includes(category)) return { error: "Choose a category." };
  if (value <= 0) return { error: "Enter the amount (including VAT)." };
  if (vat >= value) return { error: "VAT must be less than the total amount." };
  const status = form.get("status") === "unpaid" ? "unpaid" : "paid";
  const row = {
    date: date(form, "date") ?? today(),
    supplier_id: id(form, "supplier_id") || null,
    category,
    description: text(form, "description", 500),
    amount: value,
    vat_amount: vat,
    status,
    due_date: status === "unpaid" ? date(form, "due_date") : null,
    account_id: status === "paid" ? id(form, "account_id") || null : null,
    reference: text(form, "reference", 80),
  };
  try {
    const existing = id(form);
    const [before] = existing ? await db<{ date: string }[]>(`expenses?id=eq.${enc(existing)}&select=date`) : [];
    const closed = await closedFor(row.date, before?.date);
    if (closed) return { error: closed };
    // Receipt or supplier invoice (photo or PDF), kept in private storage.
    const file = form.get("attachment");
    let attachment: string | undefined;
    if (file instanceof File && file.size > 0) {
      if (file.size > 5 * 1024 * 1024) return { error: "The receipt file is larger than 5 MB. Take a smaller photo or compress the PDF." };
      if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type)) return { error: "Attach a photo (JPG, PNG, WEBP) or a PDF." };
      attachment = await uploadPrivate(file, `receipts/${row.date.slice(0, 7)}`);
    }
    if (form.get("remove_attachment") === "on") attachment = "";
    if (existing && attachment !== undefined) {
      const [old] = await db<{ attachment?: string }[]>(`expenses?id=eq.${enc(existing)}&select=attachment`);
      if (old?.attachment) await deletePrivate(old.attachment);
    }
    const withFile = attachment !== undefined ? { ...row, attachment } : row;
    if (existing) await db(`expenses?id=eq.${enc(existing)}`, { method: "PATCH", body: withFile });
    else await db("expenses", { method: "POST", body: { ...withFile, created_by: admin.email } });
    await audit(admin.email, existing ? "updated" : "recorded", "expense", existing, `${category}${row.description ? ` · ${row.description}` : ""} · ${kes(value)}`);
  } catch (err) {
    return fail(err);
  }
  redirect("/admin/finance/expenses?saved=1");
}

export async function payExpenseAction(form: FormData) {
  const admin = await requireFinance();
  const [e] = await db<{ date: string; amount: number; category: string }[]>(`expenses?id=eq.${enc(id(form))}&select=date,amount,category`);
  const closed = e ? await closedFor(e.date, today()) : null;
  if (closed) redirect(`/admin/finance/expenses?error=${enc(closed)}`);
  await db(`expenses?id=eq.${enc(id(form))}`, { method: "PATCH", body: { status: "paid", account_id: id(form, "account_id") || null, date: today() } });
  await audit(admin.email, "marked bill paid", "expense", id(form), e ? `${e.category} · ${kes(num(e.amount))}` : "");
  redirect("/admin/finance/expenses?saved=1");
}

export async function deleteExpenseAction(form: FormData) {
  const admin = await requireFinance();
  const [e] = await db<{ date: string; amount: number; category: string; attachment?: string }[]>(`expenses?id=eq.${enc(id(form))}&select=*`);
  const closed = e ? await closedFor(e.date) : null;
  if (closed) redirect(`/admin/finance/expenses?error=${enc(closed)}`);
  const matched = await db<{ id: string }[]>(`bank_transactions?select=id&match_type=eq.expense&match_id=eq.${enc(id(form))}`).catch(() => []);
  await db(`expenses?id=eq.${enc(id(form))}`, { method: "DELETE" });
  if (e?.attachment) await deletePrivate(e.attachment);
  // A statement line matched to this expense goes back to "to reconcile".
  for (const m of matched) await db(`bank_transactions?id=eq.${m.id}`, { method: "PATCH", body: { status: "unmatched", match_type: null, match_id: null } });
  await audit(admin.email, "deleted", "expense", id(form), e ? `${e.category} · ${kes(num(e.amount))} (${e.date})` : "");
  redirect("/admin/finance/expenses?deleted=1");
}

// --- accounts & transfers ------------------------------------------------------------------------------

export async function saveAccountAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const type = text(form, "type", 10);
  const row = {
    name: text(form, "name", 80),
    type: ["bank", "mpesa", "cash"].includes(type) ? type : "bank",
    details: text(form, "details", 200),
    opening_balance: amount(form, "opening_balance"),
    opening_date: date(form, "opening_date") ?? today(),
  };
  if (!row.name) return { error: "Name the account, e.g. “Equity Bank” or “M-Pesa Paybill”." };
  try {
    const existing = id(form);
    if (existing) await db(`finance_accounts?id=eq.${enc(existing)}`, { method: "PATCH", body: row });
    else await db("finance_accounts", { method: "POST", body: row });
    await audit(admin.email, existing ? "updated" : "created", "account", existing, `${row.name} · opening ${kes(row.opening_balance)}`);
  } catch (err) {
    return fail(err);
  }
  redirect("/admin/finance/accounts?saved=1");
}

export async function archiveAccountAction(form: FormData) {
  await requireFinance();
  await db(`finance_accounts?id=eq.${enc(id(form))}`, { method: "PATCH", body: { archived: form.get("archived") === "true" } });
  redirect("/admin/finance/accounts");
}

export async function addTransferAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const from = id(form, "from_account");
  const to = id(form, "to_account");
  const value = amount(form, "amount");
  if (!from || !to || from === to) return { error: "Choose two different accounts." };
  if (value <= 0) return { error: "Enter the amount moved." };
  const moveDate = date(form, "date") ?? today();
  const closedMove = await closedFor(moveDate);
  if (closedMove) return { error: closedMove };
  try {
    await db("account_transfers", {
      method: "POST",
      body: { date: moveDate, from_account: from, to_account: to, amount: value, reference: text(form, "reference", 80), created_by: admin.email },
    });
    await audit(admin.email, "moved money", "transfer", "", kes(value));
  } catch (err) {
    return fail(err);
  }
  redirect("/admin/finance/accounts?moved=1");
}

export async function deleteTransferAction(form: FormData) {
  const admin = await requireFinance();
  const [t] = await db<{ date: string; amount: number }[]>(`account_transfers?id=eq.${enc(id(form))}&select=date,amount`);
  const closed = t ? await closedFor(t.date) : null;
  if (closed) redirect(`/admin/finance/accounts?error=${enc(closed)}`);
  await db(`account_transfers?id=eq.${enc(id(form))}`, { method: "DELETE" });
  await db(`bank_transactions?match_type=eq.transfer&match_id=eq.${enc(id(form))}`, { method: "PATCH", body: { status: "unmatched", match_type: null, match_id: null } }).catch(() => {});
  await audit(admin.email, "deleted transfer", "transfer", id(form), t ? kes(num(t.amount)) : "");
  redirect("/admin/finance/accounts");
}

// --- settings ----------------------------------------------------------------------------------------

export async function saveBillingAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const current = await getBilling();
  const value: Billing = {
    vatRegistered: form.get("vatRegistered") === "on",
    kraPin: text(form, "kraPin", 20).toUpperCase(),
    bankName: text(form, "bankName", 80),
    bankBranch: text(form, "bankBranch", 80),
    bankAccountName: text(form, "bankAccountName", 120),
    bankAccountNumber: text(form, "bankAccountNumber", 40),
    mpesaPaybill: text(form, "mpesaPaybill", 20),
    mpesaTill: text(form, "mpesaTill", 20),
    paymentDays: Math.max(0, Math.min(365, Math.round(num(form.get("paymentDays")) || defaultBilling.paymentDays))),
    quoteValidityDays: Math.max(1, Math.min(365, Math.round(num(form.get("quoteValidityDays")) || defaultBilling.quoteValidityDays))),
    invoiceTerms: text(form, "invoiceTerms", 2000),
    quoteTerms: text(form, "quoteTerms", 2000),
    footer: text(form, "footer", 300),
    remindersOn: form.get("remindersOn") === "on",
    reminderFirstDays: Math.max(0, Math.min(90, Math.round(num(form.get("reminderFirstDays")) || defaultBilling.reminderFirstDays))),
    reminderEveryDays: Math.max(1, Math.min(90, Math.round(num(form.get("reminderEveryDays")) || defaultBilling.reminderEveryDays))),
    reminderMax: Math.max(1, Math.min(10, Math.round(num(form.get("reminderMax")) || defaultBilling.reminderMax))),
    // Only owners may reopen a closed period; anyone with finance access may close one.
    lockDate: (() => {
      const wanted = date(form, "lockDate") ?? "";
      if (admin.role !== "owner" && (!wanted || wanted < current.lockDate)) return current.lockDate;
      return wanted;
    })(),
  };
  try {
    await saveBilling(value);
    await audit(admin.email, "updated", "settings", "billing", value.lockDate !== current.lockDate ? `Books locked up to ${value.lockDate || "(open)"}` : "Invoice settings");
  } catch (err) {
    return fail(err);
  }
  return { ok: "Settings saved. New quotes and invoices will use them." };
}
