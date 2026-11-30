import "server-only";
import { db } from "./pgrest";
import { money, num, type VatCode } from "./money";
import type { Invoice } from "./finance";

// Inventory for Admin → Inventory: items that can be picked on quotations and
// invoices. Prices are KES excluding VAT. Stock on hand is worked out from the
// stock movements (opening stock, deliveries, returns, corrections) minus the
// quantities on issued invoices, so editing or voiding an invoice always puts
// the stock right without any extra bookkeeping.

export type InventoryItem = {
  id: string;
  sku: string;
  name: string;
  description: string;
  category: string;
  unit: string;
  unit_price: number;
  cost_price: number;
  vat: VatCode;
  track_stock: boolean;
  reorder_level: number;
  product_slug: string;
  kra_item_class?: string;
  kra_pkg_unit?: string;
  kra_qty_unit?: string;
  archived: boolean;
  created_at: string;
  updated_at: string;
};

export type MovementReason = "opening" | "received" | "returned" | "adjustment";

export type Movement = {
  id: string;
  item_id: string;
  date: string;
  quantity: number;
  reason: MovementReason;
  supplier_id: string | null;
  unit_cost: number | null;
  reference: string;
  notes: string;
  created_by: string;
  created_at: string;
};

export const MOVEMENT_REASONS: Record<MovementReason, string> = {
  opening: "Opening stock",
  received: "Stock received",
  returned: "Returned by customer",
  adjustment: "Stock count correction",
};

export const UNITS = ["pcs", "set", "box", "pack", "pair", "roll", "unit", "kit", "litre", "metre", "hour", "day", "service"];

const cents = (n: number) => Math.round((Number(n) || 0) * 100);
const qty = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export async function getItems(includeArchived = false) {
  const rows = await db<InventoryItem[]>(`inventory_items?select=*${includeArchived ? "" : "&archived=eq.false"}&order=name.asc`);
  return rows.map((r) => ({ ...r, unit_price: num(r.unit_price), cost_price: num(r.cost_price), reorder_level: num(r.reorder_level) }));
}

/** Like getItems, but returns [] when the inventory tables don't exist yet (setup.sql not re-run). */
export async function getItemsSafe() {
  return getItems().catch(() => [] as InventoryItem[]);
}

export async function getItem(id: string) {
  const [r] = await db<InventoryItem[]>(`inventory_items?id=eq.${encodeURIComponent(id)}&select=*`);
  return r ? { ...r, unit_price: num(r.unit_price), cost_price: num(r.cost_price), reorder_level: num(r.reorder_level) } : null;
}

export async function getMovements(itemId?: string) {
  const rows = await db<Movement[]>(`inventory_movements?select=*${itemId ? `&item_id=eq.${encodeURIComponent(itemId)}` : ""}&order=date.desc,created_at.desc`);
  return rows.map((r) => ({ ...r, quantity: num(r.quantity), unit_cost: r.unit_cost === null ? null : num(r.unit_cost) }));
}

/** Issued invoices and credit notes (not drafts, quotations or void ones) that use inventory items. */
export async function getIssuedInvoicesWithItems() {
  const rows = await db<Pick<Invoice, "id" | "number" | "kind" | "status" | "issue_date" | "customer_id" | "items">[]>(
    "invoices?select=id,number,kind,status,issue_date,customer_id,items&kind=in.(invoice,credit_note)&status=not.in.(draft,void)&order=issue_date.desc"
  );
  return rows.filter((r) => Array.isArray(r.items) && r.items.some((i) => i.item));
}

export type StockLevel = { inStock: number; received: number; sold: number };

/** Stock per item: movements in, minus quantities on issued invoices. */
export function stockLevels(movements: Pick<Movement, "item_id" | "quantity">[], invoices: { kind?: string; items: { item?: string; qty: number }[] }[]) {
  const map = new Map<string, StockLevel>();
  const get = (id: string) => map.get(id) ?? { inStock: 0, received: 0, sold: 0 };
  for (const m of movements) {
    const s = get(m.item_id);
    s.received = qty(s.received + m.quantity);
    s.inStock = qty(s.inStock + m.quantity);
    map.set(m.item_id, s);
  }
  for (const inv of invoices) {
    // Credit notes bring the goods back into stock.
    const sign = inv.kind === "credit_note" ? -1 : 1;
    for (const line of inv.items) {
      if (!line.item) continue;
      const s = get(line.item);
      s.sold = qty(s.sold + sign * num(line.qty));
      s.inStock = qty(s.inStock - sign * num(line.qty));
      map.set(line.item, s);
    }
  }
  return (id: string): StockLevel => map.get(id) ?? { inStock: 0, received: 0, sold: 0 };
}

export const isLow = (item: Pick<InventoryItem, "track_stock" | "reorder_level">, inStock: number) => item.track_stock && inStock <= item.reorder_level;

export const stockValue = (item: Pick<InventoryItem, "cost_price" | "track_stock">, inStock: number) => (item.track_stock && inStock > 0 ? money(Math.round(inStock * cents(item.cost_price))) : 0);

/** Items with their stock, for the quotation / invoice editor. */
export async function itemsForPicker() {
  const items = await getItemsSafe();
  if (!items.length) return [];
  const [movements, invoices] = await Promise.all([getMovements().catch(() => []), getIssuedInvoicesWithItems().catch(() => [])]);
  const level = stockLevels(movements, invoices);
  return items.map((i) => ({
    id: i.id,
    name: i.name,
    sku: i.sku,
    unit: i.unit,
    unitPrice: i.unit_price,
    vat: i.vat,
    trackStock: i.track_stock,
    inStock: level(i.id).inStock,
  }));
}

export type PickerItem = Awaited<ReturnType<typeof itemsForPicker>>[number];
