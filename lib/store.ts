import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { audit } from "./audit";
import { calcTotals, getBilling, nextNumber, syncAmountPaid, type LineItem } from "./finance";
import { db, dbSecret, query } from "./pgrest";
import { priceLine, type PricingConfig, type Selection } from "./pricing";
import { DEFAULT_PRODUCTS } from "./store-defaults";

// Online store: products with instant pricing, orders, and what happens when an
// order is paid (customer record, invoice, receipt, production job).

export type StoreProduct = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  description: string;
  image: string;
  category: string;
  turnaround: string;
  config: PricingConfig;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type OrderStatus = "pending_payment" | "paid" | "in_design" | "printing" | "ready" | "completed" | "cancelled";

export const ORDER_STATUSES: Record<OrderStatus, { label: string; customer: string; tone: "warn" | "live" | "muted" | "danger" }> = {
  pending_payment: { label: "Awaiting payment", customer: "Waiting for your M-Pesa payment", tone: "warn" },
  paid: { label: "Paid · new job", customer: "Paid. Your job is in the queue", tone: "live" },
  in_design: { label: "In design", customer: "Our designers are preparing your artwork", tone: "live" },
  printing: { label: "Printing", customer: "Your job is being printed", tone: "live" },
  ready: { label: "Ready", customer: "Ready for collection / delivery", tone: "live" },
  completed: { label: "Completed", customer: "Completed. Thank you!", tone: "muted" },
  cancelled: { label: "Cancelled", customer: "Cancelled", tone: "danger" },
};

export type OrderItem = {
  slug: string;
  name: string;
  qty: number;
  options: Record<string, string | number>;
  summary: string[];
  unitPrice: number;
  total: number;
};

export type Order = {
  id: string;
  number: string;
  status: OrderStatus;
  customer_name: string;
  phone: string;
  email: string;
  fulfilment: "collect" | "delivery";
  delivery_address: string;
  notes: string;
  items: OrderItem[];
  total: number;
  amount_paid: number;
  artwork: { path: string; name: string; size: number }[];
  contact_id: string | null;
  invoice_id: string | null;
  production_notes: string;
  due_date: string | null;
  created_at: string;
  updated_at: string;
};

export type OrderEvent = { id: number; order_id: string; at: string; status: string; note: string; actor: string };

// --- products --------------------------------------------------------------------------

let seeded = false;

/** Adds the starter products once, switched off, so the owner can set prices first. */
async function seedProducts() {
  if (seeded) return;
  const done = await db<{ key: string }[]>("integrations?key=eq.store_seeded&select=key");
  if (!done.length) {
    await db("store_products?on_conflict=slug", {
      method: "POST",
      body: DEFAULT_PRODUCTS.map((p, i) => ({ ...p, active: false, sort_order: i })),
      prefer: "resolution=ignore-duplicates,return=minimal",
    });
    await db("integrations?on_conflict=key", { method: "POST", body: { key: "store_seeded", value: { at: new Date().toISOString() } }, prefer: "resolution=ignore-duplicates,return=minimal" });
  }
  seeded = true;
}

export async function getStoreProducts({ includeInactive = false } = {}) {
  await seedProducts();
  return db<StoreProduct[]>(`store_products?select=*${includeInactive ? "" : "&active=eq.true"}&order=sort_order.asc,name.asc`);
}

export async function getStoreProduct(slug: string, { includeInactive = false } = {}) {
  await seedProducts();
  const [p] = await db<StoreProduct[]>(`store_products?slug=eq.${encodeURIComponent(slug)}${includeInactive ? "" : "&active=eq.true"}&select=*`);
  return p ?? null;
}

export async function getStoreProductById(id: string) {
  const [p] = await db<StoreProduct[]>(`store_products?id=eq.${encodeURIComponent(id)}&select=*`);
  return p ?? null;
}

// --- order links -------------------------------------------------------------------------

function secret() {
  const s = dbSecret();
  if (!s) throw new Error("DATABASE_URL must be set.");
  return `order:${s}`;
}

/** Link token that lets a customer follow one order without an account. */
export function orderToken(id: string) {
  const mac = createHmac("sha256", secret()).update(id).digest("base64url").slice(0, 22);
  return `${id}.${mac}`;
}

export function orderIdFromToken(token: string) {
  const [id, mac] = String(token).split(".");
  if (!id || !mac || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const expected = createHmac("sha256", secret()).update(id).digest("base64url").slice(0, 22);
  return mac.length === expected.length && timingSafeEqual(Buffer.from(mac), Buffer.from(expected)) ? id : null;
}

// --- orders --------------------------------------------------------------------------------

export async function getOrder(id: string) {
  const [o] = await db<Order[]>(`orders?id=eq.${encodeURIComponent(id)}&select=*`);
  return o ?? null;
}

export async function getOrders(filter = "") {
  return db<Order[]>(`orders?select=*${filter ? `&${filter}` : ""}&order=created_at.desc&limit=500`);
}

export async function getOrderEvents(orderId: string) {
  return db<OrderEvent[]>(`order_events?order_id=eq.${encodeURIComponent(orderId)}&select=*&order=at.asc`);
}

export async function addOrderEvent(orderId: string, status: string, note: string, actor: string) {
  await db("order_events", { method: "POST", body: { order_id: orderId, status, note: note.slice(0, 1000), actor } });
}

export type CartLine = { slug: string; selection: Selection };

/** Re-prices every line from the database; never trusts prices sent by the browser. */
export async function priceCart(lines: CartLine[]) {
  const items: OrderItem[] = [];
  for (const line of lines.slice(0, 20)) {
    const product = await getStoreProduct(line.slug);
    if (!product) throw new Error("One of the products is no longer available. Remove it and try again.");
    const q = priceLine(product.config, line.selection);
    if (!q.ok) throw new Error(`${product.name}: ${q.error}`);
    items.push({ slug: product.slug, name: product.name, qty: q.qty, options: line.selection.options, summary: q.summary, unitPrice: q.unitPrice, total: q.total });
  }
  if (!items.length) throw new Error("Your order is empty.");
  return { items, total: items.reduce((n, i) => n + i.total, 0) };
}

export async function createOrder(input: {
  lines: CartLine[];
  customerName: string;
  phone: string;
  email: string;
  fulfilment: "collect" | "delivery";
  deliveryAddress: string;
  notes: string;
  artwork: Order["artwork"];
}) {
  const { items, total } = await priceCart(input.lines);
  const number = await nextNumber("order" as never);
  const [order] = await db<Order[]>("orders", {
    method: "POST",
    body: {
      number,
      customer_name: input.customerName,
      phone: input.phone,
      email: input.email,
      fulfilment: input.fulfilment,
      delivery_address: input.deliveryAddress,
      notes: input.notes,
      items,
      total,
      artwork: input.artwork,
    },
    prefer: "return=representation",
  });
  await addOrderEvent(order.id, "pending_payment", `Order placed online · ${items.length} item${items.length === 1 ? "" : "s"}`, "customer");
  return order;
}

// --- payment → invoice → production -------------------------------------------------------

/** The finance account M-Pesa receipts go into (created on first use). */
export async function mpesaAccountId() {
  const [saved] = await db<{ value: { id: string } }[]>("integrations?key=eq.mpesa_account&select=value");
  if (saved?.value?.id) {
    const [acc] = await db<{ id: string }[]>(`finance_accounts?id=eq.${encodeURIComponent(saved.value.id)}&select=id`);
    if (acc) return acc.id;
  }
  const [created] = await db<{ id: string }[]>("finance_accounts", {
    method: "POST",
    body: { name: "M-Pesa Till", type: "mpesa", details: process.env.MPESA_TILL ? `Till ${process.env.MPESA_TILL}` : "Lipa na M-Pesa" },
    prefer: "return=representation",
  });
  await db("integrations?on_conflict=key", { method: "POST", body: { key: "mpesa_account", value: { id: created.id }, updated_at: new Date().toISOString() }, prefer: "resolution=merge-duplicates,return=minimal" });
  return created.id;
}

async function findOrCreateCustomer(order: Order) {
  if (order.contact_id) return order.contact_id;
  const digits = order.phone.replace(/\D/g, "").slice(-9);
  const rows = await query<{ id: string }>(
    "select id from contacts where type = 'customer' and right(regexp_replace(phone, '\\D', '', 'g'), 9) = $1 order by created_at limit 1",
    [digits],
  );
  if (rows[0]) return rows[0].id;
  const [c] = await db<{ id: string }[]>("contacts", {
    method: "POST",
    body: { type: "customer", name: order.customer_name, phone: order.phone, email: order.email, address: order.delivery_address, notes: `Created from online order ${order.number}` },
    prefer: "return=representation",
  });
  return c.id;
}

/** Invoice lines whose total equals what the customer paid (store prices include any VAT). */
function invoiceLines(order: Order, vatRegistered: boolean): LineItem[] {
  const lines: LineItem[] = order.items.map((i) => ({
    description: `${i.name}${i.summary.length ? ` (${i.summary.join(", ")})` : ""}`.slice(0, 500),
    product: i.slug,
    qty: 1,
    unitPrice: vatRegistered ? Math.round((i.total / 1.16) * 100) / 100 : i.total,
    vat: vatRegistered ? ("standard" as const) : ("exempt" as const),
  }));
  const diff = Math.round((order.total - calcTotals(lines, 0, vatRegistered).total) * 100) / 100;
  if (Math.abs(diff) >= 0.01) lines.push({ description: "Rounding", qty: 1, unitPrice: diff, vat: "exempt" });
  return lines;
}

/**
 * Records an M-Pesa payment against an order. Safe to call more than once for the
 * same receipt: the second call does nothing. When the order is fully paid it gets
 * an issued invoice, a receipt in Finance, and moves to the production queue.
 */
export async function applyOrderPayment(
  orderId: string,
  payment: { amount: number; receipt: string; date: string; phone: string; method?: "mpesa" | "cash" | "bank" | "card"; accountId?: string | null },
  actor = "M-Pesa",
) {
  const order = await getOrder(orderId);
  if (!order) throw new Error("Order not found");
  const method = payment.method ?? "mpesa";
  if (method === "mpesa" && payment.receipt) {
    const existing = await db<{ id: string }[]>(`payments?reference=eq.${encodeURIComponent(payment.receipt.toUpperCase())}&method=eq.mpesa&select=id`);
    if (existing.length) return { order, paymentId: existing[0].id, duplicate: true };
  }
  if (!(payment.amount > 0)) throw new Error("Enter the amount received.");

  const billing = await getBilling();
  const contactId = await findOrCreateCustomer(order);
  let invoiceId = order.invoice_id;
  if (!invoiceId) {
    const items = invoiceLines(order, billing.vatRegistered);
    const totals = calcTotals(items, 0, billing.vatRegistered);
    const day = payment.date.slice(0, 10);
    const [inv] = await db<{ id: string; number: string }[]>("invoices", {
      method: "POST",
      body: {
        kind: "invoice",
        number: await nextNumber("invoice"),
        status: "sent",
        customer_id: contactId,
        issue_date: day,
        due_date: day,
        lpo_number: order.number,
        items,
        subtotal: totals.subtotal,
        discount: totals.discount,
        vat_total: totals.vat,
        total: totals.total,
        notes: `Online order ${order.number}`,
        terms: billing.invoiceTerms,
        created_by: "online store",
      },
      prefer: "return=representation",
    });
    invoiceId = inv.id;
    await audit("online store", "issued", "invoice", inv.id, `${inv.number} for order ${order.number}`);
  }

  const [pay] = await db<{ id: string }[]>("payments", {
    method: "POST",
    body: {
      receipt_number: await nextNumber("receipt"),
      invoice_id: invoiceId,
      customer_id: contactId,
      account_id: method === "mpesa" ? await mpesaAccountId() : payment.accountId ?? null,
      date: payment.date.slice(0, 10),
      amount: payment.amount,
      method,
      reference: payment.receipt.toUpperCase(),
      notes: method === "mpesa" ? `M-Pesa from ${payment.phone} for order ${order.number}` : `Payment for order ${order.number}`,
      created_by: actor,
    },
    prefer: "return=representation",
  });
  await syncAmountPaid(invoiceId);

  const paid = Math.round((Number(order.amount_paid) + payment.amount) * 100) / 100;
  const fullyPaid = paid + 0.001 >= Number(order.total);
  await db(`orders?id=eq.${encodeURIComponent(order.id)}`, {
    method: "PATCH",
    body: {
      amount_paid: paid,
      contact_id: contactId,
      invoice_id: invoiceId,
      ...(fullyPaid && order.status === "pending_payment" ? { status: "paid" } : {}),
      updated_at: new Date().toISOString(),
    },
  });
  const label = method === "mpesa" ? "M-Pesa" : method === "cash" ? "Cash" : method === "card" ? "Card" : "Bank";
  await addOrderEvent(order.id, fullyPaid ? "paid" : order.status, `${label} payment${payment.receipt ? ` ${payment.receipt}` : ""} · KES ${payment.amount.toLocaleString("en-KE")}`, actor);
  await audit(actor, "recorded payment", "payment", invoiceId, `KES ${payment.amount} ${label}${payment.receipt ? ` ${payment.receipt}` : ""} for order ${order.number}`);
  return { order: { ...order, amount_paid: paid }, paymentId: pay.id, duplicate: false };
}
