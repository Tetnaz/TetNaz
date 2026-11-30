"use server";

import { redirect } from "next/navigation";
import { requireInventory } from "@/lib/admin/auth";
import { getItem, type MovementReason } from "@/lib/inventory";
import { num, type VatCode } from "@/lib/money";
import { db } from "@/lib/pgrest";
import { audit } from "@/lib/audit";
import type { FormState } from "./actions";

const text = (form: FormData, key: string, max = 300) => String(form.get(key) ?? "").trim().slice(0, max);
const amount = (form: FormData, key: string) => Math.round(num(text(form, key, 20).replace(/,/g, "")) * 100) / 100;
const date = (form: FormData, key: string) => (/^\d{4}-\d{2}-\d{2}$/.test(text(form, key, 10)) ? text(form, key, 10) : new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" }));
const enc = encodeURIComponent;
const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

function fail(err: unknown): FormState {
  console.error(err);
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes("inventory_items_sku_idx")) return { error: "Another item already uses that item code (SKU)." };
  if (message.includes("inventory_items") && message.includes("does not exist")) return { error: "The inventory tables are missing. The database is still being set up. Reload in a moment and try again." };
  return { error: message.length < 200 ? message : "Something went wrong while saving. Please try again." };
}

export async function saveItemAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireInventory();
  const existing = text(form, "id", 60);
  const name = text(form, "name", 200);
  if (!name) return { error: "Enter the item name." };
  const vat = text(form, "vat", 10);
  const fields = {
    name,
    sku: text(form, "sku", 60),
    description: text(form, "description", 1000),
    category: text(form, "category", 80),
    unit: text(form, "unit", 20) || "pcs",
    unit_price: Math.max(0, amount(form, "unit_price")),
    cost_price: Math.max(0, amount(form, "cost_price")),
    vat: (["standard", "zero", "exempt"].includes(vat) ? vat : "standard") as VatCode,
    track_stock: form.get("track_stock") === "on",
    reorder_level: Math.max(0, amount(form, "reorder_level")),
    product_slug: text(form, "product_slug", 100),
    updated_at: new Date().toISOString(),
  };
  // KRA eTIMS codes are optional; only sent when the form has them (older databases lack the columns).
  const kra = form.has("kra_item_class")
    ? { kra_item_class: text(form, "kra_item_class", 20), kra_pkg_unit: text(form, "kra_pkg_unit", 6).toUpperCase(), kra_qty_unit: text(form, "kra_qty_unit", 6).toUpperCase() }
    : {};
  let itemId = existing;
  try {
    if (existing) {
      await db(`inventory_items?id=eq.${enc(existing)}`, { method: "PATCH", body: { ...fields, ...kra } });
    } else {
      const [created] = await db<{ id: string }[]>("inventory_items", { method: "POST", body: { ...fields, ...kra }, prefer: "return=representation" });
      itemId = created.id;
      const opening = amount(form, "opening_stock");
      if (fields.track_stock && opening > 0) {
        await db("inventory_movements", {
          method: "POST",
          body: { item_id: itemId, quantity: opening, reason: "opening", unit_cost: fields.cost_price || null, notes: "Opening stock", created_by: admin.email },
        });
      }
    }
  } catch (err) {
    return fail(err);
  }
  await audit(admin.email, existing ? "updated item" : "added item", "inventory", itemId, `${name} · KES ${fields.unit_price}`);
  redirect(`/admin/inventory/${itemId}?saved=1`);
}

export async function addMovementAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireInventory();
  const itemId = text(form, "item_id", 60);
  const item = isUuid(itemId) ? await getItem(itemId).catch(() => null) : null;
  if (!item) return { error: "This item no longer exists." };
  const reasonRaw = text(form, "reason", 20);
  const reason: MovementReason = (["received", "returned", "adjustment", "opening"].includes(reasonRaw) ? reasonRaw : "received") as MovementReason;
  let quantity = amount(form, "quantity");
  if (reason === "adjustment" && form.get("direction") === "remove") quantity = -Math.abs(quantity);
  else if (reason !== "adjustment") quantity = Math.abs(quantity);
  if (!quantity) return { error: "Enter a quantity." };
  const supplier = text(form, "supplier_id", 60);
  const cost = amount(form, "unit_cost");
  try {
    await db("inventory_movements", {
      method: "POST",
      body: {
        item_id: item.id,
        date: date(form, "date"),
        quantity,
        reason,
        supplier_id: isUuid(supplier) ? supplier : null,
        unit_cost: cost > 0 ? cost : null,
        reference: text(form, "reference", 80),
        notes: text(form, "notes", 500),
        created_by: admin.email,
      },
    });
    // Receiving stock at a new cost updates the item's cost price (used for stock value).
    if (reason === "received" && cost > 0 && cost !== item.cost_price) {
      await db(`inventory_items?id=eq.${enc(item.id)}`, { method: "PATCH", body: { cost_price: cost, updated_at: new Date().toISOString() } });
    }
  } catch (err) {
    return fail(err);
  }
  await audit(admin.email, "recorded stock", "inventory", item.id, `${item.name}: ${quantity > 0 ? "+" : ""}${quantity} (${reason})`);
  redirect(`/admin/inventory/${item.id}?stock=1`);
}

export async function deleteMovementAction(form: FormData) {
  const admin = await requireInventory();
  const mid = text(form, "id", 60);
  const itemId = text(form, "item_id", 60);
  if (isUuid(mid)) {
    await db(`inventory_movements?id=eq.${enc(mid)}`, { method: "DELETE" });
    await audit(admin.email, "deleted stock entry", "inventory", itemId, mid);
  }
  redirect(`/admin/inventory/${itemId}?stock=1`);
}

export async function archiveItemAction(form: FormData) {
  const admin = await requireInventory();
  const itemId = text(form, "id", 60);
  const archived = form.get("archived") === "1";
  await db(`inventory_items?id=eq.${enc(itemId)}`, { method: "PATCH", body: { archived, updated_at: new Date().toISOString() } });
  await audit(admin.email, archived ? "archived item" : "restored item", "inventory", itemId, "");
  redirect(`/admin/inventory/${itemId}?${archived ? "archived" : "restored"}=1`);
}

export async function deleteItemAction(form: FormData) {
  const admin = await requireInventory();
  const itemId = text(form, "id", 60);
  // Items already on quotations or invoices are kept for the records; archive them instead.
  const docs = await db<{ id: string; items: { item?: string }[] }[]>("invoices?select=id,items");
  const used = docs.some((d) => Array.isArray(d.items) && d.items.some((i) => i.item === itemId));
  if (used) redirect(`/admin/inventory/${itemId}?error=${enc("This item is on quotations or invoices, so it can't be deleted. Archive it instead to hide it from new documents.")}`);
  await db(`inventory_items?id=eq.${enc(itemId)}`, { method: "DELETE" });
  await audit(admin.email, "deleted item", "inventory", itemId, "");
  redirect("/admin/inventory?deleted=1");
}
