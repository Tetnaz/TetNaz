"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireFinance, requireOwner } from "@/lib/admin/auth";
import { audit } from "@/lib/audit";
import { registerC2bUrls } from "@/lib/mpesa";
import { matchTransaction, refreshRequest, requestPayment, type MpesaRequest } from "@/lib/payments";
import { db, query } from "@/lib/pgrest";
import { validateConfig, type PricingConfig } from "@/lib/pricing";
import { addOrderEvent, applyOrderPayment, getOrder, ORDER_STATUSES, type OrderStatus } from "@/lib/store";
import type { FormState } from "./actions";

const text = (form: FormData, key: string, max = 300) => String(form.get(key) ?? "").trim().slice(0, max);
const enc = encodeURIComponent;
const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);
const msg = (err: unknown) => (err instanceof Error && err.message.length < 300 ? err.message : "Something went wrong. Please try again.");

// --- orders --------------------------------------------------------------------------------

export async function orderStatusAction(form: FormData) {
  const admin = await requireAdmin();
  const id = text(form, "id", 60);
  const status = text(form, "status", 30) as OrderStatus;
  if (!isUuid(id) || !(status in ORDER_STATUSES)) redirect("/admin/orders");
  const order = await getOrder(id);
  if (!order) redirect("/admin/orders");
  if (status !== order.status) {
    await db(`orders?id=eq.${enc(id)}`, { method: "PATCH", body: { status, updated_at: new Date().toISOString() } });
    await addOrderEvent(id, status, text(form, "note", 500) || `Status changed to ${ORDER_STATUSES[status].label}`, admin.email);
    await audit(admin.email, "updated", "order", id, `${order.number} → ${ORDER_STATUSES[status].label}`);
  }
  redirect(`/admin/orders/${id}?saved=1`);
}

export async function orderNotesAction(form: FormData) {
  const admin = await requireAdmin();
  const id = text(form, "id", 60);
  if (!isUuid(id)) redirect("/admin/orders");
  const due = text(form, "due_date", 10);
  await db(`orders?id=eq.${enc(id)}`, {
    method: "PATCH",
    body: { production_notes: text(form, "production_notes", 4000), due_date: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null, updated_at: new Date().toISOString() },
  });
  const note = text(form, "event_note", 500);
  if (note) await addOrderEvent(id, "", note, admin.email);
  redirect(`/admin/orders/${id}?saved=1`);
}

export async function orderStkAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = text(form, "id", 60);
  try {
    await requestPayment({ orderId: id, phone: text(form, "phone", 30), actor: admin.email });
  } catch (err) {
    return { error: msg(err) };
  }
  revalidatePath(`/admin/orders/${id}`);
  return { ok: "Payment prompt sent. The order updates when the customer pays." };
}

export async function orderManualPaymentAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const id = text(form, "id", 60);
  const method = text(form, "method", 10) as "mpesa" | "cash" | "bank" | "card";
  const amount = Math.round(Number(text(form, "amount", 20).replace(/,/g, "")) * 100) / 100;
  const reference = text(form, "reference", 40).toUpperCase();
  if (!["mpesa", "cash", "bank", "card"].includes(method)) return { error: "Choose how it was paid." };
  if (method === "mpesa" && !/^[A-Z0-9]{8,12}$/.test(reference)) return { error: "Enter the M-Pesa receipt code, e.g. SKL2ABC3DE." };
  try {
    const res = await applyOrderPayment(
      id,
      { amount, receipt: reference, date: text(form, "date", 10) || new Date().toISOString(), phone: "", method, accountId: text(form, "account_id", 60) || null },
      admin.email,
    );
    if (res.duplicate) return { error: "That M-Pesa receipt is already recorded." };
  } catch (err) {
    return { error: msg(err) };
  }
  revalidatePath(`/admin/orders/${id}`);
  return { ok: "Payment recorded. The invoice and receipt are in Finance." };
}

// --- store products ----------------------------------------------------------------------------

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

export async function saveStoreProductAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireOwner();
  const id = text(form, "id", 60);
  const name = text(form, "name", 120);
  if (!name) return { error: "Enter the product name." };
  const slug = slugify(text(form, "slug", 80) || name);
  let config: PricingConfig;
  try {
    config = JSON.parse(String(form.get("config") ?? "{}"));
  } catch {
    return { error: "The pricing couldn't be read. Reload the page and try again." };
  }
  const problems = validateConfig(config);
  if (problems.length) return { error: problems.join(" ") };
  const row = {
    slug,
    name,
    summary: text(form, "summary", 400),
    description: text(form, "description", 3000),
    image: text(form, "image", 300),
    category: text(form, "category", 80),
    turnaround: text(form, "turnaround", 120),
    config,
    active: form.get("active") === "on",
    sort_order: Math.round(Number(text(form, "sort_order", 6)) || 0),
    updated_at: new Date().toISOString(),
  };
  let savedId = id;
  try {
    if (isUuid(id)) await db(`store_products?id=eq.${enc(id)}`, { method: "PATCH", body: row });
    else {
      const [created] = await db<{ id: string }[]>("store_products", { method: "POST", body: row, prefer: "return=representation" });
      savedId = created.id;
    }
    await audit(admin.email, isUuid(id) ? "updated" : "created", "store product", savedId, `${name}${row.active ? "" : " (hidden)"}`);
  } catch (err) {
    if (/duplicate key|23505/.test(String(err))) return { error: "Another product already uses that web address (slug)." };
    return { error: msg(err) };
  }
  revalidatePath("/shop");
  redirect(`/admin/store/${savedId}?saved=1`);
}

export async function toggleStoreProductAction(form: FormData) {
  const admin = await requireOwner();
  const id = text(form, "id", 60);
  if (!isUuid(id)) redirect("/admin/store");
  const active = text(form, "active", 5) === "true";
  await db(`store_products?id=eq.${enc(id)}`, { method: "PATCH", body: { active, updated_at: new Date().toISOString() } });
  await audit(admin.email, active ? "published" : "hid", "store product", id, "");
  revalidatePath("/shop");
  redirect("/admin/store");
}

export async function deleteStoreProductAction(form: FormData) {
  const admin = await requireOwner();
  const id = text(form, "id", 60);
  if (isUuid(id)) {
    await db(`store_products?id=eq.${enc(id)}`, { method: "DELETE" });
    await audit(admin.email, "deleted", "store product", id, "");
  }
  revalidatePath("/shop");
  redirect("/admin/store?deleted=1");
}

// --- M-Pesa ------------------------------------------------------------------------------------

export async function invoiceStkAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const id = text(form, "invoice_id", 60);
  const amount = Number(text(form, "amount", 20).replace(/,/g, "")) || undefined;
  try {
    await requestPayment({ invoiceId: id, phone: text(form, "phone", 30), amount, actor: admin.email });
  } catch (err) {
    return { error: msg(err) };
  }
  return { ok: "Payment prompt sent. The payment is recorded on this invoice when the customer pays." };
}

export async function matchMpesaAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const txId = text(form, "tx_id", 60);
  const number = text(form, "number", 40).toUpperCase().replace(/\s/g, "");
  if (!number) return { error: "Enter an order number (ORD-…) or invoice number (INV-…)." };
  try {
    const plain = number.replace(/-/g, "");
    const [order] = await query<{ id: string }>("select id from orders where replace(number, '-', '') = $1", [plain]);
    if (order) await matchTransaction(txId, "order", order.id, admin.email);
    else {
      const [inv] = await query<{ id: string }>("select id from invoices where kind = 'invoice' and replace(number, '-', '') = $1", [plain]);
      if (!inv) return { error: `No order or invoice ${number} found.` };
      await matchTransaction(txId, "invoice", inv.id, admin.email);
    }
  } catch (err) {
    return { error: msg(err) };
  }
  redirect(`/admin/mpesa?show=all&matched=${enc(number)}`);
}

export async function registerC2bAction(_: FormState): Promise<FormState> {
  const admin = await requireOwner();
  try {
    const res = await registerC2bUrls();
    await audit(admin.email, "registered", "M-Pesa", "", "C2B confirmation URLs");
    return { ok: `Safaricom says: ${res.ResponseDescription ?? "registered"}.` };
  } catch (err) {
    return { error: msg(err) };
  }
}

export async function refreshMpesaAction(form: FormData) {
  await requireFinance();
  const id = text(form, "id", 60);
  const [req] = await db<MpesaRequest[]>(`mpesa_requests?id=eq.${enc(id)}&select=*`);
  if (req) await refreshRequest({ ...req, created_at: new Date(0).toISOString(), updated_at: new Date(0).toISOString() });
  redirect("/admin/mpesa");
}
