// Money helpers shared by the server and the browser (invoice editor). Amounts
// are KES; maths is done in cents so totals never pick up rounding errors.

export const CURRENCY = "KES";

export type VatCode = "standard" | "zero" | "exempt";
export const VAT_RATES: Record<VatCode, number> = { standard: 16, zero: 0, exempt: 0 };
export const VAT_LABELS: Record<VatCode, string> = { standard: "VAT 16%", zero: "Zero-rated 0%", exempt: "Exempt" };

/** `item` links the line to an inventory item (its stock goes down when the invoice is issued). */
export type LineItem = { description: string; product?: string; item?: string; qty: number; unitPrice: number; vat: VatCode };

export const cents = (n: number) => Math.round((Number(n) || 0) * 100);
export const money = (c: number) => Math.round(c) / 100;
export const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function formatKes(n: number, withCurrency = true) {
  const s = (Number(n) || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return withCurrency ? `${CURRENCY} ${s}` : s;
}

/** Line and document totals. Prices are entered excluding VAT; the discount is taken off before VAT. */
export function calcTotals(items: LineItem[], discount = 0, vatRegistered = true) {
  const lines = items.map((i) => {
    const net = Math.round(num(i.qty) * cents(i.unitPrice));
    return { net, rate: vatRegistered ? VAT_RATES[i.vat] ?? 0 : 0 };
  });
  const subtotal = lines.reduce((n, l) => n + l.net, 0);
  const disc = Math.min(cents(discount), subtotal);
  // Spread the discount over the lines in proportion, so VAT is charged on the discounted amounts.
  const vat = lines.reduce((n, l) => n + Math.round(((l.net - (subtotal ? (disc * l.net) / subtotal : 0)) * l.rate) / 100), 0);
  return { subtotal: money(subtotal), discount: money(disc), vat: money(vat), total: money(subtotal - disc + vat), lineTotal: (i: LineItem) => money(Math.round(num(i.qty) * cents(i.unitPrice))) };
}


export type VatBreakdown = Record<VatCode, { net: number; vat: number }>;

/** Net (after discount) and VAT per rate, matching calcTotals line by line. Used for VAT returns and KRA eTIMS. */
export function vatBreakdown(items: LineItem[], discount = 0, vatRegistered = true): VatBreakdown {
  const lines = items.map((i) => ({ code: i.vat, net: Math.round(num(i.qty) * cents(i.unitPrice)) }));
  const subtotal = lines.reduce((n, l) => n + l.net, 0);
  const disc = Math.min(cents(discount), subtotal);
  const out: Record<VatCode, { net: number; vat: number }> = { standard: { net: 0, vat: 0 }, zero: { net: 0, vat: 0 }, exempt: { net: 0, vat: 0 } };
  for (const l of lines) {
    const after = l.net - (subtotal ? (disc * l.net) / subtotal : 0);
    const rate = vatRegistered ? VAT_RATES[l.code] ?? 0 : 0;
    const bucket = out[l.code] ?? out.standard;
    bucket.net += after;
    bucket.vat += Math.round((after * rate) / 100);
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { net: money(Math.round(v.net)), vat: money(v.vat) }])) as VatBreakdown;
}
