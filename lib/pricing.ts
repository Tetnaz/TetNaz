// Instant pricing for store products. Pure functions shared by the browser (live
// price while the customer picks options) and the server (the price actually
// charged), so a customer can never change what they pay.
//
// How a price is worked out for one product line:
//   unit price = base
//              + Σ price of each chosen option
//              + pages × Σ per-page price of the chosen options × page multiplier
//              + area (m²) × Σ per-m² price of the chosen options
//   line price = unit price × quantity × (1 − quantity discount) + setup fee
// and the result is rounded to whole shillings (M-Pesa takes whole shillings).

export type Choice = {
  label: string;
  /** Added once per item (KES). */
  price?: number;
  /** Added per page (KES), for products with a pages option. */
  perPage?: number;
  /** Multiplies every per-page price, e.g. A4 = 2 × A5. */
  pageMultiplier?: number;
  /** Added per square metre (KES), for products with width and height. */
  perSqm?: number;
};

export type SelectOption = { key: string; label: string; type: "select"; help?: string; choices: Choice[] };
export type NumberOption = {
  key: string;
  label: string;
  type: "number";
  help?: string;
  /** "pages" feeds per-page prices; "width"/"height" (metres) feed per-m² prices. */
  role: "pages" | "width" | "height";
  min: number;
  max: number;
  step: number;
  default: number;
  unit?: string;
};
export type ProductOption = SelectOption | NumberOption;

export type QtyTier = { min: number; discount: number };

export type PricingConfig = {
  base: number;
  options: ProductOption[];
  minQty: number;
  maxQty: number;
  qtyStep: number;
  /** Suggested quantities shown as quick picks. */
  qtyPresets?: number[];
  tiers: QtyTier[];
  /** One-off charge per order line (e.g. setup or design), KES. */
  setup?: number;
  unitLabel?: string;
};

export type Selection = { options: Record<string, string | number>; qty: number };

export type Quote = {
  ok: boolean;
  error?: string;
  unitPrice: number;
  discountPct: number;
  setup: number;
  total: number;
  summary: string[];
  qty: number;
};

const n = (v: unknown, d = 0) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : d;
};

export function defaultSelection(cfg: PricingConfig): Selection {
  const options: Record<string, string | number> = {};
  for (const o of cfg.options) options[o.key] = o.type === "select" ? o.choices[0]?.label ?? "" : o.default;
  return { options, qty: cfg.qtyPresets?.[0] ?? cfg.minQty };
}

export function priceLine(cfg: PricingConfig, sel: Selection): Quote {
  const fail = (error: string): Quote => ({ ok: false, error, unitPrice: 0, discountPct: 0, setup: 0, total: 0, summary: [], qty: 0 });
  const qty = Math.floor(n(sel.qty));
  if (qty < cfg.minQty) return fail(`The minimum quantity is ${cfg.minQty}.`);
  if (qty > cfg.maxQty) return fail(`For more than ${cfg.maxQty}, ask us for a quote.`);
  if (cfg.qtyStep > 1 && (qty - cfg.minQty) % cfg.qtyStep !== 0) return fail(`Quantities go up in steps of ${cfg.qtyStep}.`);

  let fixed = n(cfg.base);
  let perPage = 0;
  let pageMult = 1;
  let perSqm = 0;
  let pages = 0;
  let width = 0;
  let height = 0;
  const summary: string[] = [];

  for (const o of cfg.options) {
    const raw = sel.options[o.key];
    if (o.type === "select") {
      const c = o.choices.find((ch) => ch.label === raw);
      if (!c) return fail(`Choose ${o.label.toLowerCase()}.`);
      fixed += n(c.price);
      perPage += n(c.perPage);
      perSqm += n(c.perSqm);
      if (c.pageMultiplier) pageMult *= n(c.pageMultiplier, 1);
      summary.push(`${o.label}: ${c.label}`);
    } else {
      const v = n(raw, NaN);
      if (!Number.isFinite(v) || v < o.min || v > o.max) return fail(`${o.label} must be between ${o.min} and ${o.max}${o.unit ? ` ${o.unit}` : ""}.`);
      if (o.role === "pages" && o.step > 1 && (v - o.min) % o.step !== 0) return fail(`${o.label} must go up in steps of ${o.step}.`);
      if (o.role === "pages") pages = v;
      if (o.role === "width") width = v;
      if (o.role === "height") height = v;
      summary.push(`${o.label}: ${v}${o.unit ? ` ${o.unit}` : ""}`);
    }
  }

  const unit = fixed + pages * perPage * pageMult + width * height * perSqm;
  const tier = [...cfg.tiers].sort((a, b) => b.min - a.min).find((t) => qty >= t.min);
  const discountPct = tier ? Math.min(Math.max(n(tier.discount), 0), 90) : 0;
  const setup = n(cfg.setup);
  const total = Math.round(unit * qty * (1 - discountPct / 100) + setup);
  if (!(total > 0)) return fail("This combination has no price yet. Ask us for a quote.");
  return { ok: true, unitPrice: Math.round((total - setup) / qty * 100) / 100, discountPct, setup, total, summary, qty };
}

export const formatPrice = (v: number) => `KES ${Math.round(v).toLocaleString("en-KE")}`;

/** Validates a config entered in the admin; returns a list of problems. */
export function validateConfig(cfg: PricingConfig): string[] {
  const errs: string[] = [];
  if (!(cfg.minQty >= 1)) errs.push("Minimum quantity must be at least 1.");
  if (!(cfg.maxQty >= cfg.minQty)) errs.push("Maximum quantity must be at least the minimum.");
  if (!(cfg.qtyStep >= 1)) errs.push("Quantity step must be at least 1.");
  const keys = new Set<string>();
  for (const o of cfg.options) {
    if (!o.key || keys.has(o.key)) errs.push(`Option "${o.label}" needs a unique key.`);
    keys.add(o.key);
    if (o.type === "select" && !o.choices.length) errs.push(`Option "${o.label}" needs at least one choice.`);
    if (o.type === "number" && !(o.max >= o.min)) errs.push(`Option "${o.label}": maximum must be at least the minimum.`);
  }
  return errs;
}
