"use server";

import { redirect } from "next/navigation";
import { requireFinance } from "@/lib/admin/auth";
import { audit } from "@/lib/audit";
import {
  buildSaleRequest,
  defaultEtims,
  etimsMissing,
  getEtimsSettings,
  initialiseDevice,
  nextEtimsNumber,
  saveEtimsSettings,
  sendSale,
  type EtimsSettings,
} from "@/lib/etims";
import { getBilling, getContact, getContacts, getExpenses, getInvoice, getInvoices, isIssued, isIssuedCredit, num, saveBilling } from "@/lib/finance";
import { getItems } from "@/lib/inventory";
import { db } from "@/lib/pgrest";
import { monthRange, vatReturn } from "@/lib/vat";
import type { FormState } from "./actions";

const text = (form: FormData, key: string, max = 300) => String(form.get(key) ?? "").trim().slice(0, max);
const enc = encodeURIComponent;

function fail(err: unknown): FormState {
  console.error(err);
  const message = err instanceof Error ? err.message : String(err);
  if (/etims_submissions|vat_returns|audit_log|credit_for|amount_credited/.test(message) && /does not exist|Could not find/.test(message)) {
    return { error: "The database needs updating. The database is still being set up. Reload in a moment and try again." };
  }
  return { error: message.length < 220 ? message : "Something went wrong. Please try again." };
}

// --- KRA eTIMS settings ---------------------------------------------------------------------

export async function saveEtimsAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const current = await getEtimsSettings();
  const mode = text(form, "mode", 12);
  const value: EtimsSettings = {
    ...current,
    mode: mode === "sandbox" || mode === "production" ? mode : "off",
    unit: text(form, "unit", 6) === "VSCU" ? "VSCU" : "OSCU",
    baseUrl: text(form, "baseUrl", 200).replace(/\/$/, ""),
    salesPath: text(form, "salesPath", 120) || defaultEtims.salesPath,
    initPath: text(form, "initPath", 120) || defaultEtims.initPath,
    tin: text(form, "tin", 20).toUpperCase(),
    bhfId: text(form, "bhfId", 10) || "00",
    deviceSerial: text(form, "deviceSerial", 60),
    // The key is never shown again; an empty box keeps the saved one.
    cmcKey: text(form, "cmcKey", 300) || (form.get("clearKey") === "on" ? "" : current.cmcKey),
    pricesIncludeVat: form.get("pricesIncludeVat") === "on",
    defaultItemClass: text(form, "defaultItemClass", 20),
    defaultPkgUnit: text(form, "defaultPkgUnit", 6).toUpperCase() || defaultEtims.defaultPkgUnit,
    defaultQtyUnit: text(form, "defaultQtyUnit", 6).toUpperCase() || defaultEtims.defaultQtyUnit,
  };
  if (value.baseUrl && !/^https?:\/\//.test(value.baseUrl)) return { error: "The API address must start with https:// (or http:// for a VSCU on your own network)." };
  try {
    await saveEtimsSettings(value);
    await audit(admin.email, "updated", "etims", "settings", `Mode ${value.mode}, ${value.unit}, branch ${value.bhfId}`);
  } catch (err) {
    return fail(err);
  }
  return { ok: value.mode === "off" ? "Saved. The eTIMS connection is off, so nothing is sent to KRA." : "Saved." };
}

export async function initEtimsAction(_: FormState, form: FormData): Promise<FormState> {
  void form;
  const admin = await requireFinance();
  const s = await getEtimsSettings();
  if (s.mode === "off") return { error: "Turn the connection on (sandbox first) before initialising." };
  if (!s.baseUrl || !s.tin || !s.deviceSerial) return { error: "Enter the API address, KRA PIN and device serial number first, and save." };
  const r = await initialiseDevice(s);
  await audit(admin.email, r.ok ? "initialised device" : "device initialisation failed", "etims", "settings", r.ok ? `Branch ${s.bhfId}` : r.error);
  if (!r.ok) return { error: r.error };
  if (!r.cmcKey) return { error: "KRA answered, but without a communication key. Check the response in KRA's portal or enter the key by hand." };
  await saveEtimsSettings({ ...s, cmcKey: r.cmcKey, initialisedAt: new Date().toISOString() });
  return { ok: "Device initialised. The communication key from KRA is saved." };
}

// --- sending documents to eTIMS ----------------------------------------------------------------

export async function submitEtimsAction(form: FormData) {
  const admin = await requireFinance();
  const docId = text(form, "id", 60);
  const back = (msg: string, ok = false) => redirect(`/admin/finance/invoices/${docId}?${ok ? "etims=1" : `error=${enc(msg)}`}`);
  const doc = await getInvoice(docId);
  if (!doc) return back("Document not found.");
  if (!isIssued(doc) && !isIssuedCredit(doc)) return back("Issue the document first. Drafts, quotations and void documents are not sent to KRA.");
  if (doc.etims_status === "sent") return back("This document is already registered with KRA eTIMS.");
  const settings = await getEtimsSettings();
  const missing = etimsMissing(settings);
  if (missing.length) return back(`eTIMS is not ready: ${missing.join(", ")}. See Finance → Settings → KRA eTIMS.`);
  const original = doc.credit_for ? await getInvoice(doc.credit_for) : null;
  if (doc.kind === "credit_note" && original?.etims_status !== "sent") return back(`Send ${original?.number ?? "the original invoice"} to eTIMS first, then this credit note.`);

  const [customer, billing, items] = await Promise.all([getContact(doc.customer_id), getBilling(), getItems(true).catch(() => [])]);
  const codes = Object.fromEntries(
    items.map((i) => [i.id, { code: i.sku || i.id.slice(0, 20), itemClass: (i as { kra_item_class?: string }).kra_item_class ?? "", pkgUnit: (i as { kra_pkg_unit?: string }).kra_pkg_unit ?? "", qtyUnit: (i as { kra_qty_unit?: string }).kra_qty_unit ?? "" }])
  );
  // A failed attempt keeps its eTIMS number so the retry doesn't leave a gap in the sequence.
  const pending = Number((doc.etims_data as { invcNo?: number } | null)?.invcNo ?? 0);
  let invcNo = pending;
  try {
    if (!invcNo) invcNo = await nextEtimsNumber();
  } catch (err) {
    return back(fail(err)?.error ?? "Could not get the next eTIMS number.");
  }
  const request = buildSaleRequest({ doc, customer, original, settings, billing, invcNo, codes, user: admin.email });
  const result = await sendSale(settings, request);
  await db("etims_submissions", {
    method: "POST",
    body: { invoice_id: doc.id, kind: doc.kind === "credit_note" ? "credit_note" : "sale", etims_invoice_no: invcNo, status: result.ok ? "success" : "failed", request, response: result.response, error: result.error, created_by: admin.email },
  }).catch((e) => console.error(e));

  if (result.ok) {
    const d = result.data ?? {};
    await db(`invoices?id=eq.${enc(doc.id)}`, {
      method: "PATCH",
      body: {
        etims_status: "sent",
        etims_number: String(d.curRcptNo ?? d.rcptNo ?? invcNo),
        etims_control_code: String(d.rcptSign ?? d.intrlData ?? ""),
        etims_data: { invcNo, mode: settings.mode, ...d },
        updated_at: new Date().toISOString(),
      },
    });
    await audit(admin.email, "sent to eTIMS", "etims", doc.id, `${doc.number} (eTIMS no. ${invcNo}, ${settings.mode})`);
    return back("", true);
  }
  await db(`invoices?id=eq.${enc(doc.id)}`, { method: "PATCH", body: { etims_status: "failed", etims_data: { invcNo }, updated_at: new Date().toISOString() } });
  await audit(admin.email, "eTIMS rejected", "etims", doc.id, `${doc.number}: ${result.error}`);
  return back(`KRA eTIMS did not accept ${doc.number}: ${result.error}`);
}

// --- VAT returns -------------------------------------------------------------------------------

export async function fileVatReturnAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireFinance();
  const period = text(form, "period", 7);
  if (!/^\d{4}-\d{2}$/.test(period)) return { error: "Choose the month." };
  const { to } = monthRange(period);
  try {
    const [invoices, expenses, contacts, billing] = await Promise.all([getInvoices(), getExpenses(), getContacts(), getBilling()]);
    const r = vatReturn({ period, invoices, expenses, contacts, vatRegistered: billing.vatRegistered });
    const bf = Math.max(0, Math.round(num(text(form, "credit_brought_forward", 20).replace(/,/g, "")) * 100) / 100);
    const net = Math.round((r.outputVat - r.inputVat - bf) * 100) / 100;
    await db("vat_returns?on_conflict=period", {
      method: "POST",
      body: {
        period,
        output_vat: r.outputVat,
        input_vat: r.inputVat,
        credit_brought_forward: bf,
        net_vat: net,
        acknowledgement: text(form, "acknowledgement", 60),
        filed_on: /^\d{4}-\d{2}-\d{2}$/.test(text(form, "filed_on", 10)) ? text(form, "filed_on", 10) : new Date().toISOString().slice(0, 10),
        filed_by: admin.email,
        summary: r.totals,
      },
      prefer: "resolution=merge-duplicates,return=minimal",
    });
    let locked = "";
    if (form.get("lock") === "on" && (!billing.lockDate || billing.lockDate < to)) {
      await saveBilling({ ...billing, lockDate: to });
      locked = ` Books are now closed up to ${to}.`;
    }
    await audit(admin.email, "filed VAT return", "vat", period, `Output ${r.outputVat}, input ${r.inputVat}, net ${net}${locked}`);
    return { ok: `VAT return for ${period} recorded as filed.${locked}` };
  } catch (err) {
    return fail(err);
  }
}

export async function unfileVatReturnAction(form: FormData) {
  const admin = await requireFinance();
  const period = text(form, "period", 7);
  if (admin.role !== "owner") redirect(`/admin/finance/vat?month=${period}&error=${enc("Only an owner can undo a filed VAT return.")}`);
  await db(`vat_returns?period=eq.${enc(period)}`, { method: "DELETE" });
  await audit(admin.email, "removed filed VAT return", "vat", period, "Filing record removed (books stay locked until reopened in Settings)");
  redirect(`/admin/finance/vat?month=${period}`);
}
