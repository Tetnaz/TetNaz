import "server-only";
import { balanceDue, docSign, isIssued, isIssuedCredit, num, today, type Account, type Contact, type Expense, type Invoice, type Payment } from "./finance";
import { money, vatBreakdown, type LineItem } from "./money";
import { advance, type ExpenseTemplate, type InvoiceTemplate, type Recurring } from "./recurring";
import { calcTotals } from "./money";

// Reports for Admin → Finance: cash flow forecast and history, sales by customer
// and by item, spending, money owed to suppliers and the business snapshot.
// Amounts are KES; sales and costs exclude VAT unless stated.

const cents = (n: number) => Math.round((Number(n) || 0) * 100);
const inRange = (d: string, from: string, to: string) => d >= from && d <= to;
const addDays = (d: string, n: number) => {
  const dt = new Date(d + "T00:00:00Z");
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
};
const daysBetween = (a: string, b: string) => Math.round((new Date(b + "T00:00:00Z").getTime() - new Date(a + "T00:00:00Z").getTime()) / 86_400_000);

/** Net (after discount) amount of each line, excluding VAT. */
function lineNets(doc: Invoice) {
  const nets = doc.items.map((l) => Math.round(num(l.qty) * cents(l.unitPrice)));
  const sub = nets.reduce((n, x) => n + x, 0);
  const disc = Math.min(cents(doc.discount), sub);
  return nets.map((x) => (sub ? x - (disc * x) / sub : x) / 100);
}

// --- cash flow ----------------------------------------------------------------------------------

export type FlowItem = { date: string; label: string; amount: number; kind: "invoice" | "recurring-invoice" | "bill" | "recurring-bill" | "vat" | "typical"; href?: string; overdue?: boolean };
export type ForecastWeek = { start: string; end: string; opening: number; inflow: number; outflow: number; closing: number; items: FlowItem[] };

export function cashForecast({
  startBalance,
  invoices,
  expenses,
  recurring,
  contacts,
  weeks = 13,
  includeOverdue = true,
  includeTypical = true,
  vatDue = [],
}: {
  startBalance: number;
  invoices: Invoice[];
  expenses: Expense[];
  recurring: Recurring[];
  contacts: Contact[];
  weeks?: number;
  includeOverdue?: boolean;
  includeTypical?: boolean;
  vatDue?: { date: string; amount: number; label: string }[];
}) {
  const t = today();
  const end = addDays(t, weeks * 7 - 1);
  const name = (id: string | null) => contacts.find((c) => c.id === id)?.name ?? "—";
  const items: FlowItem[] = [];

  // Money customers owe: expected on the due date (overdue ones this week, if included).
  for (const inv of invoices) {
    if (!isIssued(inv)) continue;
    const due = balanceDue(inv);
    if (due <= 0) continue;
    const when = inv.due_date ?? inv.issue_date;
    const overdue = when < t;
    if (overdue && !includeOverdue) continue;
    if (when > end) continue;
    items.push({ date: overdue ? t : when, label: `${inv.number} · ${name(inv.customer_id)}`, amount: due, kind: "invoice", href: `/admin/finance/invoices/${inv.id}`, overdue });
  }
  // Unpaid supplier bills.
  for (const e of expenses) {
    if (e.status !== "unpaid") continue;
    const when = e.due_date ?? e.date;
    if (when > end) continue;
    items.push({ date: when < t ? t : when, label: `${e.category}${e.description ? ` – ${e.description}` : ""}${e.supplier_id ? ` · ${name(e.supplier_id)}` : ""}`, amount: -e.amount, kind: "bill", overdue: when < t });
  }
  // Recurring invoices and bills that will be created in the period (paid on their due date).
  for (const r of recurring) {
    if (!r.active) continue;
    let d = r.next_date;
    for (let i = 0; i < 60 && d <= end; i++) {
      if (r.end_date && d > r.end_date) break;
      if (r.kind === "invoice") {
        const tpl = r.template as InvoiceTemplate;
        const pay = addDays(d, tpl.dueDays ?? 30);
        if (pay >= t && pay <= end) items.push({ date: pay, label: `${r.name} (recurring invoice)`, amount: calcTotals(tpl.items, tpl.discount).total, kind: "recurring-invoice" });
      } else {
        const tpl = r.template as ExpenseTemplate;
        const pay = r.mode === "paid" ? d : addDays(d, tpl.dueDays ?? 14);
        if (pay >= t && pay <= end) items.push({ date: pay, label: `${r.name} (recurring)`, amount: -tpl.amount, kind: "recurring-bill" });
      }
      d = advance(d, r.frequency);
    }
  }
  for (const v of vatDue) if (v.amount > 0 && v.date >= t && v.date <= end) items.push({ date: v.date, label: v.label, amount: -v.amount, kind: "vat" });

  // Everyday spending that isn't a bill or recurring: the average of the last 90 days.
  const from90 = addDays(t, -90);
  const everyday = expenses.filter((e) => e.status === "paid" && !e.recurring_id && e.date >= from90 && e.date < t).reduce((n, e) => n + e.amount, 0);
  const typicalWeekly = money(Math.round((everyday / 90) * 7 * 100));

  const rows: ForecastWeek[] = [];
  let balance = startBalance;
  for (let w = 0; w < weeks; w++) {
    const start = addDays(t, w * 7);
    const stop = addDays(start, 6);
    const its = items.filter((i) => inRange(i.date, start, stop)).sort((a, b) => a.date.localeCompare(b.date));
    if (includeTypical && typicalWeekly > 0) its.push({ date: start, label: "Everyday spending (average of the last 90 days)", amount: -typicalWeekly, kind: "typical" });
    const inflow = money(its.filter((i) => i.amount > 0).reduce((n, i) => n + cents(i.amount), 0));
    const outflow = money(its.filter((i) => i.amount < 0).reduce((n, i) => n - cents(i.amount), 0));
    const opening = balance;
    balance = money(cents(balance) + cents(inflow) - cents(outflow));
    rows.push({ start, end: stop, opening, inflow, outflow, closing: balance, items: its });
  }
  const lowest = rows.reduce((m, r) => (r.closing < m.closing ? r : m), rows[0]);
  return { rows, typicalWeekly, lowest, totalIn: money(rows.reduce((n, r) => n + cents(r.inflow), 0)), totalOut: money(rows.reduce((n, r) => n + cents(r.outflow), 0)) };
}

/** Money actually received and paid out per month (cash basis), oldest first. */
export function cashHistory(payments: Payment[], expenses: Expense[], months = 12) {
  const t = today();
  const out: { month: string; in: number; out: number; net: number }[] = [];
  let [y, m] = t.split("-").map(Number);
  for (let i = 0; i < months; i++) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    const cin = payments.filter((p) => p.date.startsWith(key)).reduce((n, p) => n + cents(p.amount), 0);
    const cout = expenses.filter((e) => e.status === "paid" && e.date.startsWith(key)).reduce((n, e) => n + cents(e.amount), 0);
    out.unshift({ month: key, in: money(cin), out: money(cout), net: money(cin - cout) });
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return out;
}

// --- sales ---------------------------------------------------------------------------------------

export function salesByCustomer(invoices: Invoice[], contacts: Contact[], from: string, to: string) {
  const map = new Map<string, { customer: Contact | undefined; invoices: number; credits: number; net: number; vat: number; owed: number }>();
  for (const d of invoices) {
    const sign = docSign(d);
    if (!sign || !inRange(d.issue_date, from, to)) continue;
    const row = map.get(d.customer_id) ?? { customer: contacts.find((c) => c.id === d.customer_id), invoices: 0, credits: 0, net: 0, vat: 0, owed: 0 };
    if (sign > 0) row.invoices++;
    else row.credits++;
    row.net = money(cents(row.net) + sign * (cents(d.subtotal) - cents(d.discount)));
    row.vat = money(cents(row.vat) + sign * cents(d.vat_total));
    map.set(d.customer_id, row);
  }
  for (const d of invoices) if (isIssued(d) && map.has(d.customer_id)) map.get(d.customer_id)!.owed = money(cents(map.get(d.customer_id)!.owed) + cents(Math.max(0, balanceDue(d))));
  const rows = [...map.values()].sort((a, b) => b.net - a.net);
  const total = rows.reduce((n, r) => n + r.net, 0);
  return { rows: rows.map((r) => ({ ...r, share: total ? r.net / total : 0 })), total: money(Math.round(total * 100)) };
}

type ItemInfo = { id: string; name: string; cost_price: number };

export function salesByItem(invoices: Invoice[], items: ItemInfo[], from: string, to: string) {
  const map = new Map<string, { key: string; name: string; itemId?: string; qty: number; net: number; cost: number; costKnown: boolean }>();
  for (const d of invoices) {
    const sign = docSign(d);
    if (!sign || !inRange(d.issue_date, from, to)) continue;
    const nets = lineNets(d);
    d.items.forEach((l: LineItem, i) => {
      const inv = l.item ? items.find((x) => x.id === l.item) : undefined;
      const key = inv ? `item:${inv.id}` : `text:${l.description.trim().toLowerCase()}`;
      const row = map.get(key) ?? { key, name: inv?.name ?? l.description.trim(), itemId: inv?.id, qty: 0, net: 0, cost: 0, costKnown: Boolean(inv && inv.cost_price > 0) };
      row.qty += sign * num(l.qty);
      row.net += sign * nets[i];
      if (inv && inv.cost_price > 0) row.cost += sign * num(l.qty) * inv.cost_price;
      map.set(key, row);
    });
  }
  const rows = [...map.values()]
    .map((r) => ({ ...r, qty: Math.round(r.qty * 100) / 100, net: money(Math.round(r.net * 100)), cost: money(Math.round(r.cost * 100)), profit: r.costKnown ? money(Math.round((r.net - r.cost) * 100)) : null }))
    .filter((r) => r.net !== 0 || r.qty !== 0)
    .sort((a, b) => b.net - a.net);
  const total = rows.reduce((n, r) => n + r.net, 0);
  const known = rows.filter((r) => r.profit !== null);
  return {
    rows: rows.map((r) => ({ ...r, margin: r.profit !== null && r.net ? r.profit / r.net : null, share: total ? r.net / total : 0 })),
    total: money(Math.round(total * 100)),
    knownProfit: money(Math.round(known.reduce((n, r) => n + (r.profit ?? 0), 0) * 100)),
    knownNet: money(Math.round(known.reduce((n, r) => n + r.net, 0) * 100)),
  };
}

// --- spending ------------------------------------------------------------------------------------

export function spending(expenses: Expense[], contacts: Contact[], from: string, to: string) {
  const rows = expenses.filter((e) => inRange(e.date, from, to));
  const net = (e: Expense) => e.amount - e.vat_amount;
  const bySupplier = new Map<string, { supplier: Contact | undefined; count: number; net: number; vat: number; unpaid: number }>();
  const byCategory = new Map<string, { category: string; count: number; net: number; vat: number }>();
  for (const e of rows) {
    const k = e.supplier_id ?? "none";
    const s = bySupplier.get(k) ?? { supplier: contacts.find((c) => c.id === e.supplier_id), count: 0, net: 0, vat: 0, unpaid: 0 };
    s.count++;
    s.net = money(cents(s.net) + cents(net(e)));
    s.vat = money(cents(s.vat) + cents(e.vat_amount));
    if (e.status === "unpaid") s.unpaid = money(cents(s.unpaid) + cents(e.amount));
    bySupplier.set(k, s);
    const c = byCategory.get(e.category) ?? { category: e.category, count: 0, net: 0, vat: 0 };
    c.count++;
    c.net = money(cents(c.net) + cents(net(e)));
    c.vat = money(cents(c.vat) + cents(e.vat_amount));
    byCategory.set(e.category, c);
  }
  const total = money(rows.reduce((n, e) => n + cents(net(e)), 0));
  return {
    bySupplier: [...bySupplier.values()].sort((a, b) => b.net - a.net),
    byCategory: [...byCategory.values()].sort((a, b) => b.net - a.net).map((c) => ({ ...c, share: total ? c.net / total : 0 })),
    total,
  };
}

/** Unpaid supplier bills by supplier, bucketed by days past the due date. */
export function payablesAging(expenses: Expense[], contacts: Contact[]) {
  const t = today();
  const rows = new Map<string, { supplier: Contact | undefined; current: number; d30: number; d60: number; d90: number; total: number }>();
  for (const e of expenses) {
    if (e.status !== "unpaid") continue;
    const k = e.supplier_id ?? "none";
    const days = e.due_date ? daysBetween(e.due_date, t) : 0;
    const bucket = days <= 0 ? "current" : days <= 30 ? "d30" : days <= 60 ? "d60" : "d90";
    const row = rows.get(k) ?? { supplier: contacts.find((c) => c.id === e.supplier_id), current: 0, d30: 0, d60: 0, d90: 0, total: 0 };
    row[bucket] = money(cents(row[bucket]) + cents(e.amount));
    row.total = money(cents(row.total) + cents(e.amount));
    rows.set(k, row);
  }
  return [...rows.values()].sort((a, b) => b.total - a.total);
}

// --- snapshot ------------------------------------------------------------------------------------

/** Sales excl. VAT net of credit notes, expenses excl. VAT, profit and cash for a period. */
export function periodFigures(invoices: Invoice[], expenses: Expense[], payments: Payment[], from: string, to: string) {
  const sales = invoices.filter((d) => docSign(d) && inRange(d.issue_date, from, to)).reduce((n, d) => n + docSign(d) * (cents(d.subtotal) - cents(d.discount)), 0);
  const costs = expenses.filter((e) => inRange(e.date, from, to)).reduce((n, e) => n + cents(e.amount) - cents(e.vat_amount), 0);
  const cashIn = payments.filter((p) => inRange(p.date, from, to)).reduce((n, p) => n + cents(p.amount), 0);
  const cashOut = expenses.filter((e) => e.status === "paid" && inRange(e.date, from, to)).reduce((n, e) => n + cents(e.amount), 0);
  return { sales: money(sales), costs: money(costs), profit: money(sales - costs), cashIn: money(cashIn), cashOut: money(cashOut) };
}

/** Average days between invoice date and payment, weighted by amount, over the last 180 days. */
export function daysToGetPaid(invoices: Invoice[], payments: Payment[]) {
  const since = addDays(today(), -180);
  let w = 0;
  let sum = 0;
  for (const p of payments) {
    if (p.date < since) continue;
    const inv = invoices.find((i) => i.id === p.invoice_id);
    if (!inv) continue;
    sum += Math.max(0, daysBetween(inv.issue_date, p.date)) * p.amount;
    w += p.amount;
  }
  return w ? Math.round(sum / w) : null;
}

export const totalCash = (balances: (Account & { balance: number })[]) => money(balances.filter((a) => !a.archived).reduce((n, a) => n + cents(a.balance), 0));

/** Credit notes issued in a period (count and value). */
export function creditTotals(invoices: Invoice[], from: string, to: string) {
  const list = invoices.filter((d) => isIssuedCredit(d) && inRange(d.issue_date, from, to));
  return { count: list.length, total: money(list.reduce((n, d) => n + cents(d.total), 0)) };
}

/** VAT still to pay for the previous and current month (unfiled), due on the 20th of the next month. */
export function vatDueSoon(invoices: Invoice[], expenses: Expense[], vatRegistered: boolean, filed: Set<string>) {
  if (!vatRegistered) return [];
  const t = today();
  const months: string[] = [];
  const [y, m] = t.split("-").map(Number);
  months.push(m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`, t.slice(0, 7));
  return months
    .filter((p) => !filed.has(p))
    .map((p) => {
      const [py, pm] = p.split("-").map(Number);
      const due = pm === 12 ? `${py + 1}-01-20` : `${py}-${String(pm + 1).padStart(2, "0")}-20`;
      const out = invoices.filter((d) => docSign(d) && d.issue_date.startsWith(p)).reduce((n, d) => n + docSign(d) * cents(vatBreakdown(d.items, d.discount, true).standard.vat), 0);
      const inp = expenses.filter((e) => e.date.startsWith(p)).reduce((n, e) => n + cents(e.vat_amount), 0);
      return { date: due, amount: money(out - inp), label: `VAT for ${new Date(p + "-01T00:00:00").toLocaleDateString("en-KE", { month: "long", year: "numeric" })} (estimate)` };
    });
}
