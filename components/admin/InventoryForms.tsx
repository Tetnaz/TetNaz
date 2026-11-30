"use client";

import { useState } from "react";
import { addMovementAction, saveItemAction } from "@/app/admin/inventory-actions";
import { VAT_LABELS, formatKes, num } from "@/lib/money";
import { FormMessage, SubmitButton, useAdminForm } from "./FormBits";

type ItemInput = {
  id?: string;
  sku?: string;
  name?: string;
  description?: string;
  category?: string;
  unit?: string;
  unit_price?: number;
  cost_price?: number;
  vat?: string;
  track_stock?: boolean;
  reorder_level?: number;
  product_slug?: string;
  kra_item_class?: string;
  kra_pkg_unit?: string;
  kra_qty_unit?: string;
};

export function ItemForm({
  item,
  categories,
  units,
  products,
  compact = false,
}: {
  item?: ItemInput;
  categories: string[];
  units: string[];
  products: { slug: string; title: string }[];
  compact?: boolean;
}) {
  const { state, pending, onSubmit } = useAdminForm(saveItemAction);
  const [track, setTrack] = useState(item?.track_stock ?? true);
  const [price, setPrice] = useState(String(item?.unit_price ?? ""));
  const [cost, setCost] = useState(String(item?.cost_price ?? ""));
  const margin = num(price) > 0 && num(cost) > 0 ? Math.round(((num(price) - num(cost)) / num(price)) * 1000) / 10 : null;

  return (
    <form onSubmit={onSubmit} className="admin-form">
      {item?.id && <input type="hidden" name="id" value={item.id} />}
      <datalist id="inv-categories">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <div className={compact ? "" : "form-grid"}>
        <div className="field full">
          <label htmlFor="inv-name">Item name *</label>
          <input id="inv-name" name="name" required maxLength={200} defaultValue={item?.name} placeholder="e.g. Patient Monitor, 7-parameter" />
        </div>
        <div className="field">
          <label htmlFor="inv-sku">Item code (SKU)</label>
          <input id="inv-sku" name="sku" maxLength={60} defaultValue={item?.sku} placeholder="Optional, e.g. PM-007" />
        </div>
        <div className="field">
          <label htmlFor="inv-category">Category</label>
          <input id="inv-category" name="category" list="inv-categories" maxLength={80} defaultValue={item?.category} placeholder="e.g. Medical Equipment" />
        </div>
        <div className="field">
          <label htmlFor="inv-price">Selling price (KES, excl. VAT) *</label>
          <input id="inv-price" name="unit_price" type="number" min="0" step="0.01" required value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" />
        </div>
        <div className="field">
          <label htmlFor="inv-cost">Cost price (KES)</label>
          <input id="inv-cost" name="cost_price" type="number" min="0" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="What you pay the supplier" />
          {margin !== null && <small>Margin: {margin}% · {formatKes(num(price) - num(cost))} per unit</small>}
        </div>
        <div className="field">
          <label htmlFor="inv-vat">VAT</label>
          <select id="inv-vat" name="vat" defaultValue={item?.vat ?? "standard"}>
            {Object.entries(VAT_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="inv-unit">Unit</label>
          <select id="inv-unit" name="unit" defaultValue={item?.unit ?? "pcs"}>
            {[...new Set([...(item?.unit ? [item.unit] : []), ...units])].map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
        <div className="field full">
          <label className="check">
            <input type="checkbox" name="track_stock" checked={track} onChange={(e) => setTrack(e.target.checked)} /> Track stock for this item
          </label>
          <small>Untick for services (installation, training, delivery) that have no stock.</small>
        </div>
        {track && (
          <>
            {!item?.id && (
              <div className="field">
                <label htmlFor="inv-opening">Opening stock</label>
                <input id="inv-opening" name="opening_stock" type="number" min="0" step="any" placeholder="How many you have now" />
              </div>
            )}
            <div className="field">
              <label htmlFor="inv-reorder">Low-stock alert at</label>
              <input id="inv-reorder" name="reorder_level" type="number" min="0" step="any" defaultValue={item?.reorder_level || ""} placeholder="e.g. 2" />
            </div>
          </>
        )}
        <div className="field full">
          <label htmlFor="inv-product">Website product (optional)</label>
          <select id="inv-product" name="product_slug" defaultValue={item?.product_slug ?? ""}>
            <option value="">Not linked</option>
            {products.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
        <details className="field full kra-codes" open={Boolean(item?.kra_item_class)}>
          <summary>KRA eTIMS codes (optional)</summary>
          <p className="muted small">From KRA&apos;s eTIMS code lists. Leave empty to use the defaults in Finance → Settings → KRA eTIMS.</p>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="inv-kra-class">Item classification code</label>
              <input id="inv-kra-class" name="kra_item_class" maxLength={20} defaultValue={item?.kra_item_class} placeholder="e.g. 42190000" />
            </div>
            <div className="field">
              <label htmlFor="inv-kra-qty">Quantity unit code</label>
              <input id="inv-kra-qty" name="kra_qty_unit" maxLength={6} defaultValue={item?.kra_qty_unit} placeholder="e.g. U" />
            </div>
            <div className="field">
              <label htmlFor="inv-kra-pkg">Packaging unit code</label>
              <input id="inv-kra-pkg" name="kra_pkg_unit" maxLength={6} defaultValue={item?.kra_pkg_unit} placeholder="e.g. NT" />
            </div>
          </div>
        </details>
        <div className="field full">
          <label htmlFor="inv-desc">Description</label>
          <textarea id="inv-desc" name="description" rows={3} maxLength={1000} defaultValue={item?.description} placeholder="Model, specifications or what the service includes (for your reference)" />
        </div>
      </div>
      <FormMessage state={state} />
      <SubmitButton pending={pending}>{item?.id ? "Save changes" : "Add item"}</SubmitButton>
    </form>
  );
}

export function MovementForm({ itemId, unit, cost, suppliers, today }: { itemId: string; unit: string; cost: number; suppliers: { id: string; name: string }[]; today: string }) {
  const { state, pending, onSubmit } = useAdminForm(addMovementAction);
  const [reason, setReason] = useState("received");
  return (
    <form onSubmit={onSubmit} className="admin-form">
      <input type="hidden" name="item_id" value={itemId} />
      <div className="field">
        <label htmlFor="mv-reason">What happened?</label>
        <select id="mv-reason" name="reason" value={reason} onChange={(e) => setReason(e.target.value)}>
          <option value="received">Stock received (delivery from supplier)</option>
          <option value="returned">Returned by a customer</option>
          <option value="adjustment">Stock count correction</option>
        </select>
      </div>
      {reason === "adjustment" && (
        <div className="field">
          <label htmlFor="mv-direction">Correction</label>
          <select id="mv-direction" name="direction" defaultValue="remove">
            <option value="remove">Remove stock (damaged, lost, used)</option>
            <option value="add">Add stock (found more)</option>
          </select>
        </div>
      )}
      <div className="form-grid">
        <div className="field">
          <label htmlFor="mv-qty">Quantity *</label>
          <input id="mv-qty" name="quantity" type="number" min="0" step="any" required placeholder={unit} />
        </div>
        <div className="field">
          <label htmlFor="mv-date">Date</label>
          <input id="mv-date" name="date" type="date" defaultValue={today} />
        </div>
      </div>
      {reason === "received" && (
        <div className="form-grid">
          <div className="field">
            <label htmlFor="mv-supplier">Supplier</label>
            <select id="mv-supplier" name="supplier_id" defaultValue="">
              <option value="">—</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="mv-cost">Cost per {unit} (KES)</label>
            <input id="mv-cost" name="unit_cost" type="number" min="0" step="0.01" defaultValue={cost || ""} />
          </div>
        </div>
      )}
      <div className="field">
        <label htmlFor="mv-ref">Reference</label>
        <input id="mv-ref" name="reference" maxLength={80} placeholder={reason === "received" ? "Delivery note / supplier invoice no." : "Optional"} />
      </div>
      <div className="field">
        <label htmlFor="mv-notes">Notes</label>
        <input id="mv-notes" name="notes" maxLength={500} placeholder="Optional" />
      </div>
      <FormMessage state={state} />
      <SubmitButton pending={pending}>Record</SubmitButton>
    </form>
  );
}
