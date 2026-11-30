import "server-only";
import { db } from "./pgrest";

// Invoicing and bookkeeping for Admin → Finance. Amounts are KES. Money maths is
// done in cents (integers) so totals never pick up floating-point errors.

export {
  CURRENCY,
  VAT_RATES,
  VAT_LABELS,
  calcTotals,
  formatKes,
  money,
  num,
  vatBreakdown,
  type LineItem,
  type VatBreakdown,
  type VatCode,
} from "./money";
import { calcTotals, money, num, type LineItem } from "./money";

const cents = (n: number) => Math.round((Number(n) || 0) * 100);

export type Contact = {
  id: string;
  type: "customer" | "supplier";
  name: string;
  contact_person: string;
  email: string;
  phone: string;
  kra_pin: string;
  address: string;
  notes: string;
  created_at: string;
};

export type Account = {
  id: string;
  name: string;
  type: "bank" | "mpesa" | "cash";
  details: string;
  opening_balance: number;
  opening_date: string;
  archived: boolean;
};

export type InvoiceStatus = "draft" | "sent" | "void" | "accepted" | "declined" | "converted";

export type DocKind = "quote" | "invoice" | "credit_note";

export type Invoice = {
  id: string;
  kind: DocKind;
  number: string;
  customer_id: string;
  issue_date: string;
  due_date: string | null;
  status: InvoiceStatus;
  lpo_number: string;
  items: LineItem[];
  subtotal: number;
  discount: number;
  vat_total: number;
  total: number;
  amount_paid: number;
  notes: string;
  terms: string;
  etims_number: string;
  etims_control_code: string;
  converted_from: string | null;
  credit_for: string | null;
  credit_reason: string;
  amount_credited: number;
  etims_status: "not_sent" | "sent" | "failed";
  etims_data: Record<string, unknown> | null;
  recurring_id?: string | null;
  emailed_at?: string | null;
  reminder_count?: number;
  last_reminder_at?: string | null;
  created_by: string;
  created_at: string;
};

export type Payment = {
  id: string;
  receipt_number: string;
  invoice_id: string;
  customer_id: string;
  account_id: string | null;
  date: string;
  amount: number;
  method: "mpesa" | "bank" | "cash" | "cheque" | "card";
  reference: string;
  notes: string;
  created_by: string;
};

export type Expense = {
  id: string;
  date: string;
  supplier_id: string | null;
  category: string;
  description: string;
  amount: number;
  vat_amount: number;
  status: "paid" | "unpaid";
  due_date: string | null;
  account_id: string | null;
  reference: string;
  attachment?: string;
  recurring_id?: string | null;
  created_by: string;
};

export type Transfer = { id: string; date: string; from_account: string; to_account: string; amount: number; reference: string };

export type Billing = {
  vatRegistered: boolean;
  kraPin: string;
  bankName: string;
  bankBranch: string;
  bankAccountName: string;
  bankAccountNumber: string;
  mpesaPaybill: string;
  mpesaTill: string;
  paymentDays: number;
  quoteValidityDays: number;
  invoiceTerms: string;
  quoteTerms: string;
  footer: string;
  /** Books are closed up to and including this date (YYYY-MM-DD); "" when open. */
  lockDate: string;
  /** Automatic payment reminders for overdue invoices. */
  remindersOn: boolean;
  reminderFirstDays: number;
  reminderEveryDays: number;
  reminderMax: number;
};

export const defaultBilling: Billing = {
  // Store prices are final prices; switch this on in Finance → Settings if Tetnaz is VAT registered.
  vatRegistered: false,
  kraPin: "",
  bankName: "",
  bankBranch: "",
  bankAccountName: "Tetnaz Grafix",
  bankAccountNumber: "",
  mpesaPaybill: "",
  mpesaTill: process.env.MPESA_TILL ?? "",
  paymentDays: 30,
  quoteValidityDays: 30,
  invoiceTerms: "Payment is due within 30 days of the invoice date. Work starts once the artwork is approved and any deposit is paid.",
  quoteTerms: "Prices are valid for 30 days. Delivery and installation are included only where stated.",
  footer: "Thank you for your business.",
  lockDate: "",
  remindersOn: false,
  reminderFirstDays: 3,
  reminderEveryDays: 7,
  reminderMax: 3,
};

/** True when the date falls in a closed (locked) period. */
export const isLocked = (billing: Pick<Billing, "lockDate">, date: string | null | undefined) => Boolean(billing.lockDate && date && date.slice(0, 10) <= billing.lockDate);

export const EXPENSE_CATEGORIES = [
  "Stock purchases",
  "Transport & delivery",
  "Salaries & wages",
  "Rent",
  "Utilities",
  "Marketing & advertising",
  "Office & supplies",
  "Repairs & maintenance",
  "Bank & M-Pesa charges",
  "Taxes & licences",
  "Professional fees",
  "Travel",
  "Other",
];

export const PAYMENT_METHODS: Record<Payment["method"], string> = { mpesa: "M-Pesa", bank: "Bank transfer", cash: "Cash", cheque: "Cheque", card: "Card" };
export const ACCOUNT_TYPES: Record<Account["type"], string> = { bank: "Bank", mpesa: "M-Pesa", cash: "Cash" };

export const balanceDue = (inv: Pick<Invoice, "total" | "amount_paid"> & { amount_credited?: number }) => money(cents(inv.total) - cents(inv.amount_paid) - cents(inv.amount_credited ?? 0));

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });
export { today };

/** What the invoice's status means right now, including payment state and overdue. */
export function invoiceState(inv: Invoice): { key: string; label: string; tone: "live" | "warn" | "muted" | "danger" } {
  if (inv.kind === "credit_note") {
    if (inv.status === "void") return { key: "void", label: "Void", tone: "danger" };
    if (inv.status === "draft") return { key: "draft", label: "Draft", tone: "muted" };
    return { key: "issued", label: "Issued", tone: "live" };
  }
  if (inv.kind === "quote") {
    const map: Record<string, [string, "live" | "warn" | "muted" | "danger"]> = {
      draft: ["Draft", "muted"],
      sent: ["Sent", "warn"],
      accepted: ["Accepted", "live"],
      declined: ["Declined", "danger"],
      converted: ["Invoiced", "live"],
      void: ["Void", "danger"],
    };
    const [label, tone] = map[inv.status] ?? ["Draft", "muted"];
    return { key: inv.status, label, tone };
  }
  if (inv.status === "void") return { key: "void", label: "Void", tone: "danger" };
  if (inv.status === "draft") return { key: "draft", label: "Draft", tone: "muted" };
  const due = balanceDue(inv);
  if (due <= 0) return inv.amount_credited > 0 && inv.amount_paid < inv.total ? { key: "paid", label: inv.amount_paid > 0 ? "Paid / credited" : "Credited", tone: "live" } : { key: "paid", label: "Paid", tone: "live" };
  if (inv.due_date && inv.due_date < today()) return { key: "overdue", label: inv.amount_paid > 0 ? "Part paid · overdue" : "Overdue", tone: "danger" };
  if (inv.amount_paid > 0) return { key: "partial", label: "Part paid", tone: "warn" };
  return { key: "unpaid", label: "Unpaid", tone: "warn" };
}

/** Invoices that count as issued (affect income, VAT and amounts owed). */
export const isIssued = (inv: Invoice) => inv.kind === "invoice" && inv.status !== "draft" && inv.status !== "void";

/** Credit notes that count (reduce income, VAT and what the customer owes). */
export const isIssuedCredit = (inv: Invoice) => inv.kind === "credit_note" && inv.status !== "draft" && inv.status !== "void";

/** Issued invoices count +1, issued credit notes −1, everything else 0. */
export const docSign = (inv: Invoice) => (isIssued(inv) ? 1 : isIssuedCredit(inv) ? -1 : 0);

export const DOC_LABELS: Record<DocKind, { one: string; many: string; prefix: string }> = {
  invoice: { one: "Invoice", many: "Invoices", prefix: "INV" },
  quote: { one: "Quotation", many: "Quotations", prefix: "QT" },
  credit_note: { one: "Credit note", many: "Credit notes", prefix: "CN" },
};

// --- data ------------------------------------------------------------------------------

const toNum = <T extends object>(rows: T[], keys: (keyof T)[]) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, keys.includes(k as keyof T) ? num(v) : v])) as T);

export async function getContacts(type?: Contact["type"]) {
  return db<Contact[]>(`contacts?select=*${type ? `&type=eq.${type}` : ""}&order=name.asc`);
}

export async function getContact(id: string) {
  const [c] = await db<Contact[]>(`contacts?id=eq.${encodeURIComponent(id)}&select=*`);
  return c ?? null;
}

export async function getAccounts(includeArchived = false) {
  const rows = await db<Account[]>(`finance_accounts?select=*${includeArchived ? "" : "&archived=eq.false"}&order=created_at.asc`);
  return toNum(rows, ["opening_balance"]);
}

const invoiceNums: (keyof Invoice)[] = ["subtotal", "discount", "vat_total", "total", "amount_paid", "amount_credited"];

export async function getInvoices(filter = "") {
  const rows = await db<Invoice[]>(`invoices?select=*${filter ? `&${filter}` : ""}&order=issue_date.desc,created_at.desc`);
  return toNum(rows, invoiceNums);
}

export async function getInvoice(id: string) {
  const [row] = await db<Invoice[]>(`invoices?id=eq.${encodeURIComponent(id)}&select=*`);
  return row ? toNum([row], invoiceNums)[0] : null;
}

export async function getPayments(filter = "") {
  const rows = await db<Payment[]>(`payments?select=*${filter ? `&${filter}` : ""}&order=date.desc,created_at.desc`);
  return toNum(rows, ["amount"]);
}

export async function getExpenses(filter = "") {
  const rows = await db<Expense[]>(`expenses?select=*${filter ? `&${filter}` : ""}&order=date.desc,created_at.desc`);
  return toNum(rows, ["amount", "vat_amount"]);
}

export async function getTransfers() {
  const rows = await db<Transfer[]>("account_transfers?select=*&order=date.desc,created_at.desc");
  return toNum(rows, ["amount"]);
}

export async function getBilling(): Promise<Billing> {
  const rows = await db<{ value: Partial<Billing> }[]>("integrations?key=eq.billing&select=value").catch(() => []);
  return { ...defaultBilling, ...rows[0]?.value };
}

export async function saveBilling(value: Billing) {
  await db("integrations?on_conflict=key", {
    method: "POST",
    body: { key: "billing", value, updated_at: new Date().toISOString() },
    prefer: "resolution=merge-duplicates,return=minimal",
  });
}

/** Next number in a gap-free yearly sequence (database function next_doc_number). */
export async function nextNumber(kind: DocKind | "receipt") {
  return db<string>("rpc/next_doc_number", { method: "POST", body: { p_kind: kind } });
}

/** Recalculates an invoice's amount paid from its payments. */
export async function syncAmountPaid(invoiceId: string) {
  const payments = await getPayments(`invoice_id=eq.${encodeURIComponent(invoiceId)}`);
  const paid = money(payments.reduce((n, p) => n + cents(p.amount), 0));
  await db(`invoices?id=eq.${encodeURIComponent(invoiceId)}`, { method: "PATCH", body: { amount_paid: paid, updated_at: new Date().toISOString() } });
  return paid;
}

/** Recalculates how much of an invoice has been cancelled by issued credit notes. */
export async function syncAmountCredited(invoiceId: string) {
  const notes = await getInvoices(`kind=eq.credit_note&credit_for=eq.${encodeURIComponent(invoiceId)}`);
  const credited = money(notes.filter(isIssuedCredit).reduce((n, c) => n + cents(c.total), 0));
  await db(`invoices?id=eq.${encodeURIComponent(invoiceId)}`, { method: "PATCH", body: { amount_credited: credited, updated_at: new Date().toISOString() } });
  return credited;
}

// --- reports -----------------------------------------------------------------------------

export function accountBalances(accounts: Account[], payments: Payment[], expenses: Expense[], transfers: Transfer[]) {
  return accounts.map((a) => {
    let c = cents(a.opening_balance);
    for (const p of payments) if (p.account_id === a.id && p.date >= a.opening_date) c += cents(p.amount);
    for (const e of expenses) if (e.account_id === a.id && e.status === "paid" && e.date >= a.opening_date) c -= cents(e.amount);
    for (const t of transfers) {
      if (t.date < a.opening_date) continue;
      if (t.to_account === a.id) c += cents(t.amount);
      if (t.from_account === a.id) c -= cents(t.amount);
    }
    return { ...a, balance: money(c) };
  });
}

const inRange = (d: string, from: string, to: string) => d >= from && d <= to;
const sum = <T,>(rows: T[], f: (r: T) => number) => money(rows.reduce((n, r) => n + cents(f(r)), 0));

/** Profit & loss on an accrual basis: income from issued invoices (excluding VAT) minus expenses (excluding VAT). */
export function profitAndLoss(invoices: Invoice[], expenses: Expense[], from: string, to: string) {
  const sales = invoices.filter((i) => isIssued(i) && inRange(i.issue_date, from, to));
  const credits = invoices.filter((i) => isIssuedCredit(i) && inRange(i.issue_date, from, to));
  const spent = expenses.filter((e) => inRange(e.date, from, to));
  const income = money(cents(sum(sales, (i) => i.subtotal - i.discount)) - cents(sum(credits, (i) => i.subtotal - i.discount)));
  const byCategory = EXPENSE_CATEGORIES.map((category) => ({ category, amount: sum(spent.filter((e) => e.category === category), (e) => e.amount - e.vat_amount) })).filter((r) => r.amount);
  const costs = sum(byCategory, (r) => r.amount);
  return { income, invoices: sales.length, byCategory, costs, net: money(cents(income) - cents(costs)) };
}

/** VAT charged on sales (output) and paid on purchases (input), by month. */
export function vatSummary(invoices: Invoice[], expenses: Expense[], from: string, to: string) {
  const months = new Map<string, { output: number; input: number }>();
  const add = (d: string, key: "output" | "input", v: number) => {
    const m = d.slice(0, 7);
    const row = months.get(m) ?? { output: 0, input: 0 };
    row[key] = money(cents(row[key]) + cents(v));
    months.set(m, row);
  };
  for (const i of invoices) if (docSign(i) && inRange(i.issue_date, from, to)) add(i.issue_date, "output", docSign(i) * i.vat_total);
  for (const e of expenses) if (e.vat_amount && inRange(e.date, from, to)) add(e.date, "input", e.vat_amount);
  const rows = [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ month, ...v, net: money(cents(v.output) - cents(v.input)) }));
  return { rows, output: sum(rows, (r) => r.output), input: sum(rows, (r) => r.input), net: sum(rows, (r) => r.net) };
}

/** Unpaid invoice balances per customer, bucketed by days past the due date. */
export function receivablesAging(invoices: Invoice[], contacts: Contact[]) {
  const now = new Date(today() + "T00:00:00").getTime();
  const rows = new Map<string, { customer: Contact | undefined; current: number; d30: number; d60: number; d90: number; total: number }>();
  for (const inv of invoices) {
    if (!isIssued(inv)) continue;
    const due = balanceDue(inv);
    if (due <= 0) continue;
    const days = inv.due_date ? Math.floor((now - new Date(inv.due_date + "T00:00:00").getTime()) / 86_400_000) : 0;
    const bucket = days <= 0 ? "current" : days <= 30 ? "d30" : days <= 60 ? "d60" : "d90";
    const row = rows.get(inv.customer_id) ?? { customer: contacts.find((c) => c.id === inv.customer_id), current: 0, d30: 0, d60: 0, d90: 0, total: 0 };
    row[bucket] = money(cents(row[bucket]) + cents(due));
    row.total = money(cents(row.total) + cents(due));
    rows.set(inv.customer_id, row);
  }
  return [...rows.values()].sort((a, b) => b.total - a.total);
}

/** A customer's invoices and payments with a running balance. */
export function statement(invoices: Invoice[], payments: Payment[], from: string, to: string) {
  const opening = money(
    invoices.filter((i) => docSign(i) && i.issue_date < from).reduce((n, i) => n + docSign(i) * cents(i.total), 0) - payments.filter((p) => p.date < from).reduce((n, p) => n + cents(p.amount), 0)
  );
  const lines = [
    ...invoices.filter((i) => isIssued(i) && inRange(i.issue_date, from, to)).map((i) => ({ date: i.issue_date, ref: i.number, description: `Invoice ${i.number}`, debit: i.total, credit: 0 })),
    ...invoices.filter((i) => isIssuedCredit(i) && inRange(i.issue_date, from, to)).map((i) => ({ date: i.issue_date, ref: i.number, description: `Credit note ${i.number}${i.credit_reason ? ` (${i.credit_reason})` : ""}`, debit: 0, credit: i.total })),
    ...payments.filter((p) => inRange(p.date, from, to)).map((p) => ({ date: p.date, ref: p.receipt_number, description: `Payment (${PAYMENT_METHODS[p.method]}${p.reference ? ` ${p.reference}` : ""})`, debit: 0, credit: p.amount })),
  ].sort((a, b) => a.date.localeCompare(b.date) || b.debit - a.debit);
  let running = cents(opening);
  const withBalance = lines.map((l) => {
    running += cents(l.debit) - cents(l.credit);
    return { ...l, balance: money(running) };
  });
  return { opening, lines: withBalance, closing: money(running) };
}

/** First and last day of common periods, as YYYY-MM-DD. */
export function period(key: string, fromParam?: string, toParam?: string) {
  const t = today();
  const [y, m] = t.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const lastDay = (yy: number, mm: number) => new Date(yy, mm, 0).getDate();
  switch (key) {
    case "last-month": {
      const yy = m === 1 ? y - 1 : y;
      const mm = m === 1 ? 12 : m - 1;
      return { from: `${yy}-${pad(mm)}-01`, to: `${yy}-${pad(mm)}-${lastDay(yy, mm)}`, label: "Last month" };
    }
    case "this-year":
      return { from: `${y}-01-01`, to: `${y}-12-31`, label: `${y}` };
    case "last-year":
      return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31`, label: `${y - 1}` };
    case "custom":
      return { from: fromParam && /^\d{4}-\d{2}-\d{2}$/.test(fromParam) ? fromParam : `${y}-01-01`, to: toParam && /^\d{4}-\d{2}-\d{2}$/.test(toParam) ? toParam : t, label: "Custom" };
    default:
      return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${lastDay(y, m)}`, label: "This month" };
  }
}

export const shortDate = (d: string | null | undefined) =>
  d ? new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—";
