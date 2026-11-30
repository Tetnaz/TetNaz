import "server-only";
import { db } from "./pgrest";
import { cents, money, num, vatBreakdown, type VatBreakdown } from "./money";
import { isIssued, isIssuedCredit, type Contact, type Expense, type Invoice } from "./finance";

// Monthly VAT return (KRA VAT3) worked out from issued invoices, credit notes and
// expenses. Sales are split by rate (16%, zero-rated, exempt) and by whether the
// customer gave a KRA PIN, which is how the iTax VAT3 form asks for them. The
// schedules can be downloaded as CSV and pasted into KRA's VAT3 Excel template.

export type VatReturnRow = {
  period: string;
  output_vat: number;
  input_vat: number;
  credit_brought_forward: number;
  net_vat: number;
  acknowledgement: string;
  filed_on: string;
  filed_by: string;
  summary: unknown;
};

export type SaleLine = {
  doc: Invoice;
  customer: Contact | undefined;
  registered: boolean;
  sign: 1 | -1;
  related: Invoice | undefined;
  breakdown: VatBreakdown;
};

export type PurchaseLine = { expense: Expense; supplier: Contact | undefined; taxable: number; vat: number };

const validPin = (pin?: string) => /^[AP]\d{9}[A-Z]$/i.test((pin ?? "").trim());

export const monthRange = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${period}-01`, to: `${period}-${String(last).padStart(2, "0")}` };
};

/** VAT3 returns are due on the 20th of the following month. */
export const dueDate = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, "0")}-20`;
};

export const periodLabel = (period: string) => new Date(period + "-01T00:00:00").toLocaleDateString("en-KE", { month: "long", year: "numeric" });

export function vatReturn({ period, invoices, expenses, contacts, vatRegistered }: { period: string; invoices: Invoice[]; expenses: Expense[]; contacts: Contact[]; vatRegistered: boolean }) {
  const { from, to } = monthRange(period);
  const contact = (id: string | null) => contacts.find((c) => c.id === id);
  const inMonth = (d: string) => d >= from && d <= to;

  const sales: SaleLine[] = invoices
    .filter((i) => (isIssued(i) || isIssuedCredit(i)) && inMonth(i.issue_date))
    .sort((a, b) => a.issue_date.localeCompare(b.issue_date) || a.number.localeCompare(b.number))
    .map((doc) => {
      const customer = contact(doc.customer_id);
      return {
        doc,
        customer,
        registered: validPin(customer?.kra_pin),
        sign: isIssuedCredit(doc) ? -1 : 1,
        related: doc.credit_for ? invoices.find((i) => i.id === doc.credit_for) : undefined,
        breakdown: vatBreakdown(doc.items, doc.discount, vatRegistered),
      };
    });

  const purchases: PurchaseLine[] = expenses
    .filter((e) => inMonth(e.date))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ expense: e, supplier: contact(e.supplier_id), taxable: money(cents(e.amount) - cents(e.vat_amount)), vat: num(e.vat_amount) }));

  const add = (rows: SaleLine[], f: (b: VatBreakdown) => number) => money(rows.reduce((n, r) => n + r.sign * cents(f(r.breakdown)), 0));
  const reg = sales.filter((s) => s.registered);
  const unreg = sales.filter((s) => !s.registered);
  const totals = {
    standardNet: add(sales, (b) => b.standard.net),
    standardVat: add(sales, (b) => b.standard.vat),
    zeroNet: add(sales, (b) => b.zero.net),
    exemptNet: add(sales, (b) => b.exempt.net),
    registeredNet: add(reg, (b) => b.standard.net),
    registeredVat: add(reg, (b) => b.standard.vat),
    unregisteredNet: add(unreg, (b) => b.standard.net),
    unregisteredVat: add(unreg, (b) => b.standard.vat),
    creditNotes: sales.filter((s) => s.sign === -1).length,
    purchasesTaxable: money(purchases.filter((p) => p.vat > 0).reduce((n, p) => n + cents(p.taxable), 0)),
    inputVat: money(purchases.reduce((n, p) => n + cents(p.vat), 0)),
    inputVatNoPin: money(purchases.filter((p) => p.vat > 0 && !validPin(p.supplier?.kra_pin)).reduce((n, p) => n + cents(p.vat), 0)),
    otherPurchases: money(purchases.filter((p) => p.vat <= 0).reduce((n, p) => n + cents(p.taxable), 0)),
  };
  return { period, from, to, sales, purchases, totals, outputVat: totals.standardVat, inputVat: totals.inputVat };
}

export async function getVatReturns() {
  return db<VatReturnRow[]>("vat_returns?select=*&order=period.desc").then((rows) =>
    rows.map((r) => ({ ...r, output_vat: num(r.output_vat), input_vat: num(r.input_vat), credit_brought_forward: num(r.credit_brought_forward), net_vat: num(r.net_vat) }))
  );
}

const ddmmyyyy = (d: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "");

const csv = (rows: (string | number)[][]) =>
  "﻿" + rows.map((r) => r.map((v) => (typeof v === "number" ? v.toFixed(2) : /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(",")).join("\r\n") + "\r\n";

/** Sales schedule in the column order of the iTax VAT3 template (sales to registered customers, Section B). */
export function salesScheduleCsv(r: ReturnType<typeof vatReturn>, registeredOnly: boolean) {
  const rows: (string | number)[][] = [
    ["PIN of Purchaser", "Name of Purchaser", "ETR Serial Number", "Invoice Date", "Invoice Number", "Description of Goods / Services", "Taxable Value (Ksh)", "Amount of VAT (Ksh)", "Relevant Invoice Number", "Relevant Invoice Date"],
  ];
  for (const s of r.sales.filter((x) => x.registered === registeredOnly)) {
    if (!s.breakdown.standard.net) continue;
    rows.push([
      (s.customer?.kra_pin ?? "").toUpperCase(),
      s.customer?.name ?? "",
      s.doc.etims_number || "",
      ddmmyyyy(s.doc.issue_date),
      s.doc.number,
      s.doc.items.map((i) => i.description).join("; ").slice(0, 200),
      s.sign * s.breakdown.standard.net,
      s.sign * s.breakdown.standard.vat,
      s.related?.number ?? "",
      ddmmyyyy(s.related?.issue_date ?? ""),
    ]);
  }
  return csv(rows);
}

/** Purchases schedule in the column order of the iTax VAT3 template (Section F). */
export function purchasesScheduleCsv(r: ReturnType<typeof vatReturn>) {
  const rows: (string | number)[][] = [
    ["Type of Purchases", "PIN of Supplier", "Name of Supplier", "Invoice Date", "Invoice Number", "Description of Goods / Services", "Custom Entry Number", "Taxable Value (Ksh)", "Amount of VAT (Ksh)", "Relevant Invoice Number", "Relevant Invoice Date"],
  ];
  for (const p of r.purchases.filter((x) => x.vat > 0)) {
    rows.push(["Local", (p.supplier?.kra_pin ?? "").toUpperCase(), p.supplier?.name ?? "", ddmmyyyy(p.expense.date), p.expense.reference, `${p.expense.category}${p.expense.description ? ` – ${p.expense.description}` : ""}`.slice(0, 200), "", p.taxable, p.vat, "", ""]);
  }
  return csv(rows);
}

export { validPin };
