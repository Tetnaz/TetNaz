import "server-only";
import { audit } from "./audit";
import { calcTotals, getBilling, getContact, getInvoice, isLocked, nextNumber, today, type LineItem } from "./finance";
import { emailDocument, parseEmails } from "./invoice-mail";
import { db } from "./pgrest";

// Recurring invoices (service contracts, rentals) and recurring expenses (rent,
// internet, subscriptions). runDueRecurring() creates whatever is due; it runs
// from the daily cron job and whenever someone opens Finance, so nothing is
// missed even if one of them doesn't run.

export type Frequency = "weekly" | "monthly" | "quarterly" | "yearly";
export type RecurringMode = "draft" | "issue" | "email" | "unpaid" | "paid";

export type InvoiceTemplate = { customer_id: string; items: LineItem[]; discount: number; notes: string; terms: string; lpo_number: string; dueDays: number };
export type ExpenseTemplate = { category: string; supplier_id: string | null; description: string; amount: number; vat_amount: number; account_id: string | null; reference: string; dueDays: number };

export type Recurring = {
  id: string;
  kind: "invoice" | "expense";
  name: string;
  frequency: Frequency;
  next_date: string;
  end_date: string | null;
  active: boolean;
  mode: RecurringMode;
  template: InvoiceTemplate | ExpenseTemplate;
  last_created: string | null;
  created_count: number;
  created_by: string;
  created_at: string;
};

export const FREQUENCIES: Record<Frequency, string> = { weekly: "Every week", monthly: "Every month", quarterly: "Every 3 months", yearly: "Every year" };
export const INVOICE_MODES: [RecurringMode, string][] = [
  ["draft", "Create a draft to check and issue"],
  ["issue", "Issue it automatically"],
  ["email", "Issue and email it to the customer"],
];
export const EXPENSE_MODES: [RecurringMode, string][] = [
  ["unpaid", "Record as an unpaid bill"],
  ["paid", "Record as paid from the chosen account"],
];

/** Next date after `d` for the frequency. Month ends stay sensible (31 Jan → 28/29 Feb → 31 Mar is not kept; it becomes the 28th/29th onwards). */
export function advance(d: string, f: Frequency) {
  const [y, m, day] = d.split("-").map(Number);
  if (f === "weekly") {
    const dt = new Date(Date.UTC(y, m - 1, day + 7));
    return dt.toISOString().slice(0, 10);
  }
  const months = f === "monthly" ? 1 : f === "quarterly" ? 3 : 12;
  const total = m - 1 + months;
  const ny = y + Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

const addDays = (d: string, n: number) => {
  const dt = new Date(d + "T00:00:00Z");
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
};

export async function getRecurring() {
  return db<Recurring[]>("recurring_templates?select=*&order=next_date.asc");
}

async function createInvoiceFrom(r: Recurring, date: string) {
  const t = r.template as InvoiceTemplate;
  const billing = await getBilling();
  const totals = calcTotals(t.items, t.discount, billing.vatRegistered);
  const status = r.mode === "draft" ? "draft" : "sent";
  const number = await nextNumber("invoice");
  const [created] = await db<{ id: string }[]>("invoices", {
    method: "POST",
    body: {
      kind: "invoice",
      number,
      status,
      customer_id: t.customer_id,
      issue_date: date,
      due_date: addDays(date, t.dueDays ?? billing.paymentDays),
      lpo_number: t.lpo_number ?? "",
      items: t.items,
      subtotal: totals.subtotal,
      discount: totals.discount,
      vat_total: totals.vat,
      total: totals.total,
      notes: t.notes ?? "",
      terms: t.terms || billing.invoiceTerms,
      recurring_id: r.id,
      created_by: `recurring: ${r.name}`,
    },
    prefer: "return=representation",
  });
  await audit("recurring", status === "draft" ? "created draft" : "issued", "invoice", created.id, `${number} from “${r.name}”`);
  if (r.mode === "email") {
    const [inv, customer] = await Promise.all([getInvoice(created.id), getContact(t.customer_id)]);
    if (inv && customer?.email) {
      await emailDocument({ inv, customer, to: parseEmails(customer.email), actor: "recurring" }).catch((err) => console.error("recurring email failed", err));
    }
  }
}

async function createExpenseFrom(r: Recurring, date: string) {
  const t = r.template as ExpenseTemplate;
  const paid = r.mode === "paid";
  await db("expenses", {
    method: "POST",
    body: {
      date,
      supplier_id: t.supplier_id,
      category: t.category,
      description: t.description,
      amount: t.amount,
      vat_amount: t.vat_amount,
      status: paid ? "paid" : "unpaid",
      due_date: paid ? null : addDays(date, t.dueDays ?? 14),
      account_id: paid ? t.account_id : null,
      reference: t.reference,
      recurring_id: r.id,
      created_by: `recurring: ${r.name}`,
    },
  });
  await audit("recurring", "recorded", "expense", r.id, `${t.category} · KES ${t.amount} from “${r.name}”`);
}

/** Creates every recurring invoice / expense that is due (catching up at most 12 per template per run). */
export async function runDueRecurring() {
  const now = today();
  const due = await db<Recurring[]>(`recurring_templates?select=*&active=eq.true&next_date=lte.${now}`).catch(() => [] as Recurring[]);
  const billing = await getBilling();
  let created = 0;
  for (const r of due) {
    let date = r.next_date;
    let count = r.created_count;
    for (let i = 0; i < 12 && date <= now; i++) {
      if (r.end_date && date > r.end_date) {
        await db(`recurring_templates?id=eq.${r.id}`, { method: "PATCH", body: { active: false } });
        break;
      }
      const next = advance(date, r.frequency);
      // Claim this occurrence first, so two runs at the same time can't both create it.
      const claimed = await db<Recurring[]>(`recurring_templates?id=eq.${r.id}&next_date=eq.${date}`, {
        method: "PATCH",
        body: { next_date: next, last_created: date, created_count: ++count },
        prefer: "return=representation",
      });
      if (!claimed.length) break;
      // A closed period can't receive new documents; date them today instead.
      const docDate = isLocked(billing, date) ? now : date;
      try {
        if (r.kind === "invoice") await createInvoiceFrom(r, docDate);
        else await createExpenseFrom(r, docDate);
        created++;
      } catch (err) {
        console.error("recurring failed", r.name, err);
        await audit("recurring", "failed", r.kind, r.id, `“${r.name}” for ${date}: ${err instanceof Error ? err.message : String(err)}`);
      }
      date = next;
    }
  }
  return { created };
}
