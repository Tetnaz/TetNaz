import "server-only";
import { db } from "./pgrest";
import { cents, money, num, VAT_RATES, type LineItem, type VatCode } from "./money";
import type { Billing, Contact, Invoice } from "./finance";

// KRA eTIMS (electronic Tax Invoice Management System) connection for Admin → Finance.
//
// The request follows the structure of KRA's OSCU / VSCU "save sales transaction"
// API (tax types A–E, receipt type S for sales and R for credit notes, an item list
// and per-tax-type totals). KRA issues the exact base URL, paths and keys when the
// company's integration is approved, so all of those are settings rather than code:
// when KRA's documentation differs, adjust Finance → Settings → KRA eTIMS, or the
// field mapping in buildSaleRequest below. Nothing is sent while the mode is "off".

export type EtimsMode = "off" | "sandbox" | "production";

export type EtimsSettings = {
  mode: EtimsMode;
  unit: "OSCU" | "VSCU";
  baseUrl: string;
  salesPath: string;
  initPath: string;
  tin: string;
  bhfId: string;
  deviceSerial: string;
  cmcKey: string;
  pricesIncludeVat: boolean;
  defaultItemClass: string;
  defaultPkgUnit: string;
  defaultQtyUnit: string;
  initialisedAt: string;
};

export const defaultEtims: EtimsSettings = {
  mode: "off",
  unit: "OSCU",
  baseUrl: "",
  salesPath: "/saveTrnsSalesOsdc",
  initPath: "/selectInitOsdcInfo",
  tin: "",
  bhfId: "00",
  deviceSerial: "",
  cmcKey: "",
  pricesIncludeVat: true,
  defaultItemClass: "",
  defaultPkgUnit: "NT",
  defaultQtyUnit: "U",
  initialisedAt: "",
};

/** KRA tax types: A exempt, B 16% standard, C zero-rated, D non-VAT, E 8%. */
export const TAX_TYPES: Record<string, { label: string; rate: number }> = {
  A: { label: "A – Exempt", rate: 0 },
  B: { label: "B – Standard 16%", rate: 16 },
  C: { label: "C – Zero-rated", rate: 0 },
  D: { label: "D – Non-VAT", rate: 0 },
  E: { label: "E – 8%", rate: 8 },
};

/** Reasons KRA accepts for a credit note (refund reason codes). */
export const CREDIT_REASONS: [string, string][] = [
  ["01", "Missing quantity"],
  ["02", "Missing item"],
  ["03", "Damaged goods"],
  ["04", "Wasted goods"],
  ["05", "Raw material shortage"],
  ["06", "Refund"],
  ["07", "Wrong customer PIN"],
  ["08", "Wrong customer name"],
  ["09", "Wrong amount or price"],
  ["10", "Wrong quantity"],
  ["11", "Wrong item"],
  ["12", "Wrong tax type"],
  ["13", "Other reason"],
];

export const creditReasonCode = (label: string) => CREDIT_REASONS.find(([, l]) => l === label)?.[0] ?? "13";

export const taxType = (vat: VatCode, vatRegistered: boolean) => (!vatRegistered ? "D" : vat === "zero" ? "C" : vat === "exempt" ? "A" : "B");

export async function getEtimsSettings(): Promise<EtimsSettings> {
  const rows = await db<{ value: Partial<EtimsSettings> }[]>("integrations?key=eq.etims&select=value").catch(() => []);
  return { ...defaultEtims, ...rows[0]?.value };
}

export async function saveEtimsSettings(value: EtimsSettings) {
  await db("integrations?on_conflict=key", {
    method: "POST",
    body: { key: "etims", value, updated_at: new Date().toISOString() },
    prefer: "resolution=merge-duplicates,return=minimal",
  });
}

/** What is missing before documents can be sent. Empty when ready. */
export function etimsMissing(s: EtimsSettings) {
  const missing: string[] = [];
  if (s.mode === "off") missing.push("Turn the connection on (sandbox or production)");
  if (!s.baseUrl) missing.push("API address from KRA");
  if (!/^[AP]\d{9}[A-Z]$/i.test(s.tin)) missing.push("Company KRA PIN");
  if (!s.bhfId) missing.push("Branch ID");
  if (!s.cmcKey) missing.push("Communication key (from device initialisation)");
  return missing;
}

const stamp = (d = new Date()) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
      .formatToParts(d)
      .map((x) => [x.type, x.value])
  );
  return `${p.year}${p.month}${p.day}${p.hour === "24" ? "00" : p.hour}${p.minute}${p.second}`;
};

type ItemCodes = Record<string, { code: string; itemClass: string; pkgUnit: string; qtyUnit: string }>;

/** Builds the eTIMS sales request for an invoice or credit note. */
export function buildSaleRequest({
  doc,
  customer,
  original,
  settings,
  billing,
  invcNo,
  codes,
  user,
}: {
  doc: Invoice;
  customer: Contact | null;
  original?: Invoice | null;
  settings: EtimsSettings;
  billing: Billing;
  invcNo: number;
  codes: ItemCodes;
  user: string;
}) {
  const credit = doc.kind === "credit_note";
  const lines = doc.items as LineItem[];
  const subtotal = lines.reduce((n, l) => n + Math.round(num(l.qty) * cents(l.unitPrice)), 0);
  const disc = Math.min(cents(doc.discount), subtotal);
  const dcRt = subtotal ? Math.round((disc / subtotal) * 10000) / 100 : 0;
  const totals: Record<string, { taxbl: number; tax: number }> = Object.fromEntries(Object.keys(TAX_TYPES).map((k) => [k, { taxbl: 0, tax: 0 }]));

  const itemList = lines.map((l, i) => {
    const ty = taxType(l.vat, billing.vatRegistered);
    const rate = billing.vatRegistered ? VAT_RATES[l.vat] ?? 0 : 0;
    const codesFor = (l.item && codes[l.item]) || null;
    const priceEx = cents(l.unitPrice);
    const prc = settings.pricesIncludeVat ? Math.round((priceEx * (100 + rate)) / 100) : priceEx;
    const sply = Math.round(num(l.qty) * prc);
    const dcAmt = Math.round((sply * dcRt) / 100);
    const taxbl = sply - dcAmt;
    const tax = settings.pricesIncludeVat ? Math.round((taxbl * rate) / (100 + rate)) : Math.round((taxbl * rate) / 100);
    totals[ty].taxbl += taxbl;
    totals[ty].tax += tax;
    return {
      itemSeq: i + 1,
      itemCd: codesFor?.code || `${settings.tin || "KE"}-SVC`,
      itemClsCd: codesFor?.itemClass || settings.defaultItemClass,
      itemNm: l.description.slice(0, 200),
      bcd: null,
      pkgUnitCd: codesFor?.pkgUnit || settings.defaultPkgUnit,
      pkg: num(l.qty),
      qtyUnitCd: codesFor?.qtyUnit || settings.defaultQtyUnit,
      qty: num(l.qty),
      prc: money(prc),
      splyAmt: money(sply),
      dcRt,
      dcAmt: money(dcAmt),
      isrccCd: null,
      isrccNm: null,
      isrcRt: null,
      isrcAmt: null,
      taxTyCd: ty,
      taxblAmt: money(taxbl),
      taxAmt: money(tax),
      totAmt: money(settings.pricesIncludeVat ? taxbl : taxbl + tax),
    };
  });

  const totTaxbl = Object.values(totals).reduce((n, t) => n + t.taxbl, 0);
  const totTax = Object.values(totals).reduce((n, t) => n + t.tax, 0);
  const now = stamp();
  const salesDt = doc.issue_date.replace(/-/g, "");
  const originalNo = Number((original?.etims_data as { invcNo?: number } | null)?.invcNo ?? 0);

  return {
    tin: settings.tin.toUpperCase(),
    bhfId: settings.bhfId,
    invcNo,
    orgInvcNo: credit ? originalNo : 0,
    custTin: customer?.kra_pin || null,
    custNm: customer?.name || null,
    salesTyCd: "N",
    rcptTyCd: credit ? "R" : "S",
    pmtTyCd: "02",
    salesSttsCd: "02",
    cfmDt: now,
    salesDt,
    stockRlsDt: now,
    cnclReqDt: null,
    cnclDt: null,
    rfdDt: credit ? now : null,
    rfdRsnCd: credit ? creditReasonCode(doc.credit_reason) : null,
    totItemCnt: itemList.length,
    ...Object.fromEntries(Object.keys(TAX_TYPES).flatMap((k) => [[`taxblAmt${k}`, money(totals[k].taxbl)], [`taxRt${k}`, TAX_TYPES[k].rate], [`taxAmt${k}`, money(totals[k].tax)]])),
    totTaxblAmt: money(totTaxbl),
    totTaxAmt: money(totTax),
    totAmt: money(settings.pricesIncludeVat ? totTaxbl : totTaxbl + totTax),
    prchrAcptcYn: "N",
    remark: `${doc.number}${credit && original ? ` against ${original.number}` : ""}`.slice(0, 400),
    regrId: user.slice(0, 20),
    regrNm: user.slice(0, 60),
    modrId: user.slice(0, 20),
    modrNm: user.slice(0, 60),
    receipt: {
      custTin: customer?.kra_pin || null,
      custMblNo: customer?.phone || null,
      rptNo: invcNo,
      trdeNm: "",
      adrs: customer?.address || "",
      topMsg: "Tetnaz Grafix",
      btmMsg: billing.footer || "Thank you",
      prchrAcptcYn: "N",
    },
    itemList,
  };
}

export type EtimsResult = { ok: boolean; response: unknown; error: string; data?: Record<string, unknown> };

async function post(settings: EtimsSettings, path: string, body: unknown): Promise<EtimsResult> {
  const url = settings.baseUrl.replace(/\/$/, "") + (path.startsWith("/") ? path : `/${path}`);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", tin: settings.tin.toUpperCase(), bhfId: settings.bhfId, cmcKey: settings.cmcKey },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    if (!res.ok) return { ok: false, response: json ?? text.slice(0, 2000), error: `KRA eTIMS answered ${res.status}.` };
    const code = String(json?.resultCd ?? "");
    if (code !== "000" && code !== "001") return { ok: false, response: json ?? text.slice(0, 2000), error: `${json?.resultMsg ?? "eTIMS rejected the request"}${code ? ` (code ${code})` : ""}` };
    return { ok: true, response: json, error: "", data: (json?.data as Record<string, unknown>) ?? {} };
  } catch (err) {
    return { ok: false, response: null, error: err instanceof Error ? `Could not reach eTIMS: ${err.message}` : "Could not reach eTIMS." };
  }
}

export const sendSale = (settings: EtimsSettings, request: unknown) => post(settings, settings.salesPath, request);

/** Device initialisation: KRA answers with the communication key (cmcKey) used on every later request. */
export async function initialiseDevice(settings: EtimsSettings) {
  const result = await post(settings, settings.initPath, { tin: settings.tin.toUpperCase(), bhfId: settings.bhfId, dvcSrlNo: settings.deviceSerial });
  const info = (result.data?.info as Record<string, unknown> | undefined) ?? result.data;
  const cmcKey = typeof info?.cmcKey === "string" ? info.cmcKey : "";
  return { ...result, cmcKey };
}

export async function nextEtimsNumber() {
  return db<number>("rpc/next_etims_number", { method: "POST", body: {} });
}

export type Submission = { id: string; invoice_id: string; kind: string; etims_invoice_no: number | null; status: "success" | "failed"; request: unknown; response: unknown; error: string; created_by: string; created_at: string };

export async function getSubmissions(invoiceId: string) {
  return db<Submission[]>(`etims_submissions?invoice_id=eq.${encodeURIComponent(invoiceId)}&select=*&order=created_at.desc`).catch(() => [] as Submission[]);
}
