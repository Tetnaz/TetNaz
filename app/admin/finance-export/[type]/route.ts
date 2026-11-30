import { currentAdmin } from "@/lib/admin/auth";
import { PAYMENT_METHODS, getAccounts, getBilling, getContacts, getExpenses, getInvoices, getPayments, invoiceState, isIssued, balanceDue, today } from "@/lib/finance";
import { getAudit } from "@/lib/audit";
import { purchasesScheduleCsv, salesScheduleCsv, vatReturn } from "@/lib/vat";
import { getItemsSafe } from "@/lib/inventory";
import { payablesAging, salesByCustomer, salesByItem, spending } from "@/lib/reports";

// CSV exports for the accountant: invoices, payments and expenses for a date range.

const csv = (rows: (string | number | null | undefined)[][]) =>
  "﻿" + rows.map((r) => r.map((v) => {
    const s = v === null || v === undefined ? "" : String(v);
    // Quote every field; neutralise spreadsheet formulas from user-entered text.
    const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  }).join(",")).join("\r\n");

export async function GET(request: Request, { params }: { params: Promise<{ type: string }> }) {
  const admin = await currentAdmin();
  if (!admin || !admin.finance || admin.mustChangePassword) return new Response("Not allowed", { status: 403 });
  const { type } = await params;
  const url = new URL(request.url);
  const valid = (d: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
  const from = valid(url.searchParams.get("from")) ?? `${today().slice(0, 4)}-01-01`;
  const to = valid(url.searchParams.get("to")) ?? today();
  const range = `&date=gte.${from}&date=lte.${to}`;
  // VAT3 schedules for one month (?month=YYYY-MM), in the iTax template's column order.
  if (type === "vat-sales" || type === "vat-sales-unregistered" || type === "vat-purchases") {
    const month = /^\d{4}-\d{2}$/.test(url.searchParams.get("month") ?? "") ? url.searchParams.get("month")! : today().slice(0, 7);
    const [invoices, expenses, all, billing] = await Promise.all([getInvoices(), getExpenses(), getContacts(), getBilling()]);
    const r = vatReturn({ period: month, invoices, expenses, contacts: all, vatRegistered: billing.vatRegistered });
    const body = type === "vat-purchases" ? purchasesScheduleCsv(r) : salesScheduleCsv(r, type === "vat-sales");
    return new Response(body, {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="vat3-${type.replace("vat-", "")}-${month}.csv"`, "Cache-Control": "no-store" },
    });
  }

  const contacts = await getContacts();
  const name = (id: string | null) => contacts.find((c) => c.id === id)?.name ?? "";
  let rows: (string | number | null)[][] = [];

  if (type === "invoices") {
    const invoices = await getInvoices(`kind=eq.invoice&issue_date=gte.${from}&issue_date=lte.${to}`);
    rows = [
      ["Number", "Date", "Due", "Customer", "Customer KRA PIN", "LPO", "Status", "Subtotal", "Discount", "VAT", "Total", "Paid", "Credited", "Balance", "eTIMS number"],
      ...invoices.map((i) => [
        i.number, i.issue_date, i.due_date, name(i.customer_id), contacts.find((c) => c.id === i.customer_id)?.kra_pin ?? "", i.lpo_number,
        invoiceState(i).label, i.subtotal, i.discount, i.vat_total, i.total, i.amount_paid, i.amount_credited, isIssued(i) ? balanceDue(i) : 0, i.etims_number,
      ]),
    ];
  } else if (type === "credit-notes") {
    const [notes, invoices] = await Promise.all([getInvoices(`kind=eq.credit_note&issue_date=gte.${from}&issue_date=lte.${to}`), getInvoices("kind=eq.invoice")]);
    rows = [
      ["Number", "Date", "Customer", "Customer KRA PIN", "Against invoice", "Reason", "Status", "Subtotal", "Discount", "VAT", "Total", "eTIMS number"],
      ...notes.map((i) => [
        i.number, i.issue_date, name(i.customer_id), contacts.find((c) => c.id === i.customer_id)?.kra_pin ?? "", invoices.find((x) => x.id === i.credit_for)?.number ?? "", i.credit_reason,
        invoiceState(i).label, i.subtotal, i.discount, i.vat_total, i.total, i.etims_number,
      ]),
    ];
  } else if (type === "sales-by-customer") {
    const r = salesByCustomer(await getInvoices(), contacts, from, to);
    rows = [["Customer", "KRA PIN", "Invoices", "Credit notes", "Sales excl. VAT", "VAT", "Share %", "Still owes"], ...r.rows.map((x) => [x.customer?.name ?? "", x.customer?.kra_pin ?? "", x.invoices, x.credits, x.net, x.vat, Math.round(x.share * 1000) / 10, x.owed])];
  } else if (type === "sales-by-item") {
    const items = (await getItemsSafe()).map((i) => ({ id: i.id, name: i.name, cost_price: i.cost_price }));
    const r = salesByItem(await getInvoices(), items, from, to);
    rows = [["Product / service", "Qty", "Sales excl. VAT", "Cost", "Gross profit", "Margin %"], ...r.rows.map((x) => [x.name, x.qty, x.net, x.profit === null ? "" : x.cost, x.profit ?? "", x.margin === null ? "" : Math.round(x.margin * 1000) / 10])];
  } else if (type === "spending") {
    const r = spending(await getExpenses(), contacts, from, to);
    rows = [
      ["By category", "Expenses", "Excl. VAT", "VAT"],
      ...r.byCategory.map((c) => [c.category, c.count, c.net, c.vat]),
      [],
      ["By supplier", "Expenses", "Excl. VAT", "VAT", "Unpaid"],
      ...r.bySupplier.map((x) => [x.supplier?.name ?? "No supplier", x.count, x.net, x.vat, x.unpaid]),
    ];
  } else if (type === "payables") {
    const r = payablesAging(await getExpenses(), contacts);
    rows = [["Supplier", "Not yet due", "1-30 days", "31-60 days", "Over 60 days", "Total"], ...r.map((x) => [x.supplier?.name ?? "No supplier", x.current, x.d30, x.d60, x.d90, x.total])];
  } else if (type === "audit") {
    const entries = await getAudit({ from, to, limit: 5000 });
    rows = [["Time (Nairobi)", "Who", "Action", "Area", "Details"], ...entries.map((e) => [new Date(e.at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" }), e.actor, e.action, e.entity, e.summary])];
  } else if (type === "payments") {
    const [payments, invoices, accounts] = await Promise.all([getPayments(range.slice(1)), getInvoices("kind=eq.invoice"), getAccounts(true)]);
    rows = [
      ["Receipt", "Date", "Customer", "Invoice", "Amount", "Method", "Reference", "Account"],
      ...payments.map((p) => [p.receipt_number, p.date, name(p.customer_id), invoices.find((i) => i.id === p.invoice_id)?.number ?? "", p.amount, PAYMENT_METHODS[p.method], p.reference, accounts.find((a) => a.id === p.account_id)?.name ?? ""]),
    ];
  } else if (type === "expenses") {
    const [expenses, accounts] = await Promise.all([getExpenses(range.slice(1)), getAccounts(true)]);
    rows = [
      ["Date", "Category", "Description", "Supplier", "Amount (incl. VAT)", "VAT", "Amount excl. VAT", "Status", "Due", "Paid from", "Reference"],
      ...expenses.map((e) => [e.date, e.category, e.description, name(e.supplier_id), e.amount, e.vat_amount, Math.round((e.amount - e.vat_amount) * 100) / 100, e.status, e.due_date, accounts.find((a) => a.id === e.account_id)?.name ?? "", e.reference]),
    ];
  } else {
    return new Response("Unknown export", { status: 404 });
  }

  return new Response(csv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tetnaz-${type}-${from}-to-${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
