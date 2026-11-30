"use client";

import { useMemo, useState } from "react";
import { invoiceStkAction, matchMpesaAction, orderManualPaymentAction, orderStkAction, registerC2bAction, saveStoreProductAction } from "@/app/admin/store-actions";
import { defaultSelection, formatPrice, priceLine, type Choice, type PricingConfig, type ProductOption, type QtyTier } from "@/lib/pricing";
import { FormMessage, SubmitButton, useAdminForm } from "./FormBits";

// --- M-Pesa and payments ---------------------------------------------------------------------

export function OrderStkForm({ orderId, phone, amount }: { orderId: string; phone: string; amount: number }) {
  const { state, pending, onSubmit } = useAdminForm(orderStkAction);
  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="id" value={orderId} />
      <div className="field">
        <label htmlFor="stk-phone">Customer&apos;s M-Pesa number</label>
        <input id="stk-phone" name="phone" defaultValue={phone} required />
      </div>
      <SubmitButton pending={pending} pendingLabel="Sending…" className="btn btn-primary btn-block">
        Send prompt for {formatPrice(amount)}
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function ManualPaymentForm({ orderId, balance, accounts, today }: { orderId: string; balance: number; accounts: { id: string; name: string }[]; today: string }) {
  const { state, pending, onSubmit } = useAdminForm(orderManualPaymentAction);
  const [method, setMethod] = useState("mpesa");
  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="id" value={orderId} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="mp-method">Paid by</label>
          <select id="mp-method" name="method" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="mpesa">M-Pesa (to the till)</option>
            <option value="cash">Cash</option>
            <option value="bank">Bank transfer</option>
            <option value="card">Card</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="mp-amount">Amount (KES)</label>
          <input id="mp-amount" name="amount" inputMode="decimal" defaultValue={balance > 0 ? String(balance) : ""} required />
        </div>
        <div className="field">
          <label htmlFor="mp-ref">{method === "mpesa" ? "M-Pesa receipt code" : "Reference (optional)"}</label>
          <input id="mp-ref" name="reference" required={method === "mpesa"} placeholder={method === "mpesa" ? "e.g. SKL2ABC3DE" : ""} />
        </div>
        <div className="field">
          <label htmlFor="mp-date">Date</label>
          <input id="mp-date" name="date" type="date" defaultValue={today} />
        </div>
        {method !== "mpesa" && (
          <div className="field full">
            <label htmlFor="mp-account">Received into</label>
            <select id="mp-account" name="account_id" defaultValue="">
              <option value="">Not specified</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <SubmitButton pending={pending} className="btn btn-outline btn-block">
        Record payment
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function InvoiceStkForm({ invoiceId, balance, phone }: { invoiceId: string; balance: number; phone: string }) {
  const { state, pending, onSubmit } = useAdminForm(invoiceStkAction);
  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="istk-phone">M-Pesa number</label>
          <input id="istk-phone" name="phone" defaultValue={phone} required />
        </div>
        <div className="field">
          <label htmlFor="istk-amount">Amount (KES)</label>
          <input id="istk-amount" name="amount" inputMode="numeric" defaultValue={String(Math.round(balance))} />
        </div>
      </div>
      <SubmitButton pending={pending} pendingLabel="Sending…" className="btn btn-primary btn-block">
        Send M-Pesa prompt
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function MatchForm({ txId }: { txId: string }) {
  const { state, pending, onSubmit } = useAdminForm(matchMpesaAction);
  return (
    <form onSubmit={onSubmit} className="role-form">
      <input type="hidden" name="tx_id" value={txId} />
      <input name="number" placeholder="ORD-… or INV-…" aria-label="Order or invoice number" required />
      <SubmitButton pending={pending} pendingLabel="…" className="btn btn-primary btn-sm">
        Match
      </SubmitButton>
      {state?.error && <small className="err-text">{state.error}</small>}
      {state?.ok && <small className="ok-text">{state.ok}</small>}
    </form>
  );
}

export function RegisterC2bButton() {
  const { state, pending, onSubmit } = useAdminForm(registerC2bAction);
  return (
    <form onSubmit={onSubmit}>
      <SubmitButton pending={pending} pendingLabel="Registering…" className="btn btn-outline btn-sm">
        Register till payment URLs with Safaricom
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

// --- store product editor ----------------------------------------------------------------------

type ProductInput = {
  id?: string;
  slug: string;
  name: string;
  summary: string;
  description: string;
  image: string;
  category: string;
  turnaround: string;
  active: boolean;
  sort_order: number;
  config: PricingConfig;
};

const num = (v: string) => (v.trim() === "" ? undefined : Number(v));
const listNums = (s: string) =>
  s
    .split(/[,\s]+/)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0);

const emptyChoice = (): Choice => ({ label: "" });

export function StoreProductForm({ product, images }: { product: ProductInput; images: string[] }) {
  const { state, pending, onSubmit } = useAdminForm(saveStoreProductAction);
  const [cfg, setCfg] = useState<PricingConfig>(product.config);
  const [presets, setPresets] = useState((product.config.qtyPresets ?? []).join(", "));
  const [tiers, setTiers] = useState(product.config.tiers.map((t) => `${t.min}:${t.discount}`).join(", "));

  const parsedTiers: QtyTier[] = tiers
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      const [min, discount] = t.split(":").map((x) => Number(x.trim()));
      return { min, discount };
    })
    .filter((t) => Number.isFinite(t.min) && Number.isFinite(t.discount));
  const full: PricingConfig = { ...cfg, qtyPresets: listNums(presets), tiers: parsedTiers };
  const preview = useMemo(() => priceLine(full, defaultSelection(full)), [full]);

  const setOption = (i: number, o: ProductOption) => setCfg((c) => ({ ...c, options: c.options.map((x, j) => (j === i ? o : x)) }));
  const removeOption = (i: number) => setCfg((c) => ({ ...c, options: c.options.filter((_, j) => j !== i) }));
  const move = (i: number, d: -1 | 1) =>
    setCfg((c) => {
      const o = [...c.options];
      const j = i + d;
      if (j < 0 || j >= o.length) return c;
      [o[i], o[j]] = [o[j], o[i]];
      return { ...c, options: o };
    });

  return (
    <form onSubmit={onSubmit} className="store-editor">
      <input type="hidden" name="id" value={product.id ?? ""} />
      <input type="hidden" name="config" value={JSON.stringify(full)} />

      <div className="panel">
        <h2>Product</h2>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="p-name">Name</label>
            <input id="p-name" name="name" defaultValue={product.name} required />
          </div>
          <div className="field">
            <label htmlFor="p-slug">Web address</label>
            <input id="p-slug" name="slug" defaultValue={product.slug} placeholder="made from the name" />
            <small>tetnazgrafix.co.ke/shop/…</small>
          </div>
          <div className="field">
            <label htmlFor="p-cat">Category</label>
            <input id="p-cat" name="category" defaultValue={product.category} />
          </div>
          <div className="field">
            <label htmlFor="p-turn">Turnaround</label>
            <input id="p-turn" name="turnaround" defaultValue={product.turnaround} placeholder="e.g. 3–5 working days" />
          </div>
          <div className="field full">
            <label htmlFor="p-summary">Short description</label>
            <input id="p-summary" name="summary" defaultValue={product.summary} />
          </div>
          <div className="field full">
            <label htmlFor="p-desc">Details shown on the product page</label>
            <textarea id="p-desc" name="description" defaultValue={product.description} rows={3} />
          </div>
          <div className="field">
            <label htmlFor="p-image">Photo</label>
            <select id="p-image" name="image" defaultValue={product.image}>
              <option value="">No photo</option>
              {images.map((src) => (
                <option key={src} value={src}>
                  {src.replace("/work/", "").replace(".webp", "").replace(/-/g, " ")}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="p-sort">Order in the shop</label>
            <input id="p-sort" name="sort_order" type="number" defaultValue={product.sort_order} />
          </div>
          <label className="check-row full">
            <input type="checkbox" name="active" defaultChecked={product.active} /> Show in the online shop
          </label>
        </div>
      </div>

      <div className="panel">
        <h2>Price</h2>
        <p className="muted small">
          Price per item = base price + the price of each chosen option + pages × per-page prices + m² × per-m² prices. Prices are in KES and are what the customer pays.
        </p>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="c-base">Base price per item</label>
            <input id="c-base" inputMode="decimal" value={String(cfg.base)} onChange={(e) => setCfg({ ...cfg, base: Number(e.target.value) || 0 })} />
          </div>
          <div className="field">
            <label htmlFor="c-setup">One-off fee per order line</label>
            <input id="c-setup" inputMode="decimal" value={String(cfg.setup ?? 0)} onChange={(e) => setCfg({ ...cfg, setup: Number(e.target.value) || 0 })} />
            <small>Setup or design fee; 0 for none.</small>
          </div>
          <div className="field">
            <label htmlFor="c-min">Minimum quantity</label>
            <input id="c-min" type="number" value={cfg.minQty} onChange={(e) => setCfg({ ...cfg, minQty: Number(e.target.value) || 1 })} />
          </div>
          <div className="field">
            <label htmlFor="c-max">Maximum quantity</label>
            <input id="c-max" type="number" value={cfg.maxQty} onChange={(e) => setCfg({ ...cfg, maxQty: Number(e.target.value) || 1 })} />
          </div>
          <div className="field">
            <label htmlFor="c-step">Quantity goes up in steps of</label>
            <input id="c-step" type="number" value={cfg.qtyStep} onChange={(e) => setCfg({ ...cfg, qtyStep: Number(e.target.value) || 1 })} />
          </div>
          <div className="field">
            <label htmlFor="c-unit">Unit name</label>
            <input id="c-unit" value={cfg.unitLabel ?? ""} placeholder="copies, cards, pieces…" onChange={(e) => setCfg({ ...cfg, unitLabel: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="c-presets">Quick quantity buttons</label>
            <input id="c-presets" value={presets} onChange={(e) => setPresets(e.target.value)} placeholder="1, 10, 50, 100" />
          </div>
          <div className="field">
            <label htmlFor="c-tiers">Bulk discounts (quantity:percent)</label>
            <input id="c-tiers" value={tiers} onChange={(e) => setTiers(e.target.value)} placeholder="50:5, 100:10, 500:15" />
          </div>
        </div>
      </div>

      {cfg.options.map((o, i) => (
        <div className="panel option-editor" key={i}>
          <div className="panel-head">
            <h2>{o.label || "New option"}</h2>
            <div className="row-actions">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => move(i, -1)} aria-label="Move up">
                ↑
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => move(i, 1)} aria-label="Move down">
                ↓
              </button>
              <button type="button" className="btn btn-outline btn-sm danger" onClick={() => removeOption(i)}>
                Remove option
              </button>
            </div>
          </div>
          <div className="form-grid">
            <div className="field">
              <label>Option name</label>
              <input value={o.label} onChange={(e) => setOption(i, { ...o, label: e.target.value, key: o.key || e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 30) })} />
            </div>
            <div className="field">
              <label>Help text (optional)</label>
              <input value={o.help ?? ""} onChange={(e) => setOption(i, { ...o, help: e.target.value })} />
            </div>
          </div>
          {o.type === "select" ? (
            <table className="admin-table compact choice-table">
              <thead>
                <tr>
                  <th>Choice</th>
                  <th className="num">+ per item</th>
                  <th className="num">+ per page</th>
                  <th className="num">Page ×</th>
                  <th className="num">+ per m²</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {o.choices.map((c, ci) => {
                  const set = (patch: Partial<Choice>) => setOption(i, { ...o, choices: o.choices.map((x, k) => (k === ci ? { ...x, ...patch } : x)) });
                  return (
                    <tr key={ci}>
                      <td>
                        <input value={c.label} onChange={(e) => set({ label: e.target.value })} aria-label="Choice" />
                      </td>
                      <td className="num">
                        <input inputMode="decimal" value={c.price ?? ""} onChange={(e) => set({ price: num(e.target.value) })} aria-label="Price per item" />
                      </td>
                      <td className="num">
                        <input inputMode="decimal" value={c.perPage ?? ""} onChange={(e) => set({ perPage: num(e.target.value) })} aria-label="Price per page" />
                      </td>
                      <td className="num">
                        <input inputMode="decimal" value={c.pageMultiplier ?? ""} onChange={(e) => set({ pageMultiplier: num(e.target.value) })} aria-label="Page multiplier" />
                      </td>
                      <td className="num">
                        <input inputMode="decimal" value={c.perSqm ?? ""} onChange={(e) => set({ perSqm: num(e.target.value) })} aria-label="Price per square metre" />
                      </td>
                      <td>
                        <button type="button" className="btn btn-outline btn-sm danger" onClick={() => setOption(i, { ...o, choices: o.choices.filter((_, k) => k !== ci) })} aria-label="Remove choice">
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="form-grid">
              <div className="field">
                <label>Used for</label>
                <select value={o.role} onChange={(e) => setOption(i, { ...o, role: e.target.value as "pages" | "width" | "height" })}>
                  <option value="pages">Number of pages (per-page prices)</option>
                  <option value="width">Width in metres (per-m² prices)</option>
                  <option value="height">Height in metres (per-m² prices)</option>
                </select>
              </div>
              <div className="field">
                <label>Unit shown (optional)</label>
                <input value={o.unit ?? ""} onChange={(e) => setOption(i, { ...o, unit: e.target.value })} placeholder="m, pages" />
              </div>
              {(["min", "max", "step", "default"] as const).map((k) => (
                <div className="field" key={k}>
                  <label>{k === "default" ? "Starting value" : k[0].toUpperCase() + k.slice(1)}</label>
                  <input inputMode="decimal" value={String(o[k])} onChange={(e) => setOption(i, { ...o, [k]: Number(e.target.value) || 0 })} />
                </div>
              ))}
            </div>
          )}
          {o.type === "select" && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setOption(i, { ...o, choices: [...o.choices, emptyChoice()] })}>
              + Add choice
            </button>
          )}
        </div>
      ))}

      <div className="row-actions" style={{ marginBottom: 20 }}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setCfg((c) => ({ ...c, options: [...c.options, { key: `option_${c.options.length + 1}`, label: "", type: "select", choices: [emptyChoice()] }] }))}
        >
          + Add a choice option
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() =>
            setCfg((c) => ({ ...c, options: [...c.options, { key: `number_${c.options.length + 1}`, label: "Number of pages", type: "number", role: "pages", min: 1, max: 500, step: 1, default: 10 }] }))
          }
        >
          + Add a number option (pages / size)
        </button>
      </div>

      <div className="panel store-preview">
        <h2>Price check</h2>
        <p className="muted small">With the first choice of every option and the first quick quantity:</p>
        {preview.ok ? (
          <p>
            <strong>{formatPrice(preview.total)}</strong> for {preview.qty} ({formatPrice(preview.unitPrice)} each{preview.discountPct ? `, ${preview.discountPct}% off` : ""})
          </p>
        ) : (
          <p className="err-text">{preview.error}</p>
        )}
      </div>

      <SubmitButton pending={pending} className="btn btn-primary">
        Save product
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
