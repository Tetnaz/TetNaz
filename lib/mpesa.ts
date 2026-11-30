import "server-only";
import { createHash } from "node:crypto";

// Safaricom M-Pesa (Daraja API): payment prompts on the customer's phone (STK push)
// to the Tetnaz till, status checks, and registering the URLs that tell the site
// about payments made straight to the till (C2B).
//
// Environment variables (Vercel → Settings → Environment Variables):
//   MPESA_ENV              "production" for real money; anything else uses the sandbox
//   MPESA_CONSUMER_KEY     from the Daraja app (developer.safaricom.co.ke)
//   MPESA_CONSUMER_SECRET  from the Daraja app
//   MPESA_SHORTCODE        the business (store / head office) number the API key belongs to
//   MPESA_TILL             the Buy Goods till number customers pay. Leave empty for a paybill.
//   MPESA_PASSKEY          Lipa na M-Pesa Online passkey from Safaricom
//   MPESA_CALLBACK_TOKEN   any long random text; part of the callback URLs so others can't post fake results
//   SITE_URL               public address of the site, e.g. https://tetnazgrafix.co.ke

// Safaricom's public sandbox test credentials (not secret; published in the Daraja docs).
const SANDBOX = {
  shortcode: "174379",
  passkey: "bfb279f9aa9bdbcf158e97dd71a467cd2e0c893059b10f78e6b72ada1ed2c919",
};

const env = (k: string) => process.env[k]?.trim() || "";

export const mpesaProduction = () => env("MPESA_ENV") === "production";
const baseUrl = () => (mpesaProduction() ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke");

export function mpesaSettings() {
  const prod = mpesaProduction();
  const shortcode = env("MPESA_SHORTCODE") || (prod ? "" : SANDBOX.shortcode);
  const till = env("MPESA_TILL");
  return {
    production: prod,
    shortcode,
    till,
    // Buy Goods (till) when a till number is set; otherwise a paybill.
    mode: till ? ("till" as const) : ("paybill" as const),
    passkey: env("MPESA_PASSKEY") || (prod ? "" : SANDBOX.passkey),
    consumerKey: env("MPESA_CONSUMER_KEY"),
    consumerSecret: env("MPESA_CONSUMER_SECRET"),
    callbackToken: env("MPESA_CALLBACK_TOKEN"),
    siteUrl: (env("SITE_URL") || env("NEXT_PUBLIC_SITE_URL") || (env("VERCEL_PROJECT_PRODUCTION_URL") ? `https://${env("VERCEL_PROJECT_PRODUCTION_URL")}` : "")).replace(/\/$/, ""),
  };
}

/** Names of the settings that are missing (never their values). */
export function mpesaMissing() {
  const s = mpesaSettings();
  const missing: string[] = [];
  if (!s.consumerKey) missing.push("MPESA_CONSUMER_KEY");
  if (!s.consumerSecret) missing.push("MPESA_CONSUMER_SECRET");
  if (!s.shortcode) missing.push("MPESA_SHORTCODE");
  if (!s.passkey) missing.push("MPESA_PASSKEY");
  if (!s.callbackToken) missing.push("MPESA_CALLBACK_TOKEN");
  if (!s.siteUrl) missing.push("SITE_URL");
  return missing;
}

export const mpesaReady = () => mpesaMissing().length === 0;

/** Callback URL paths include the secret token. */
export function callbackUrls() {
  const s = mpesaSettings();
  const t = encodeURIComponent(s.callbackToken);
  return {
    stk: `${s.siteUrl}/api/mpesa/stk/${t}`,
    confirmation: `${s.siteUrl}/api/mpesa/c2b/confirmation/${t}`,
    validation: `${s.siteUrl}/api/mpesa/c2b/validation/${t}`,
  };
}

/** Constant-time comparison of the token in a callback URL. */
export function validCallbackToken(token: string) {
  const expected = mpesaSettings().callbackToken;
  if (!expected || !token) return false;
  const a = createHash("sha256").update(token).digest();
  const b = createHash("sha256").update(expected).digest();
  return a.equals(b);
}

// --- phone numbers ---------------------------------------------------------------------

/** 0712 345 678, +254712345678, 254712345678, 712345678 → 254712345678. Returns "" if not a Kenyan mobile. */
export function normalizePhone(input: string) {
  let d = String(input ?? "").replace(/\D/g, "");
  if (d.startsWith("254")) d = d.slice(3);
  else if (d.startsWith("0")) d = d.slice(1);
  return /^(7|1)\d{8}$/.test(d) ? `254${d}` : "";
}

export const maskPhone = (p: string) => (p.length >= 12 ? `${p.slice(0, 6)}***${p.slice(-3)}` : p);

// --- API calls ---------------------------------------------------------------------------

let cachedToken: { value: string; expires: number } | null = null;

async function accessToken() {
  if (cachedToken && cachedToken.expires > Date.now() + 60_000) return cachedToken.value;
  const s = mpesaSettings();
  const basic = Buffer.from(`${s.consumerKey}:${s.consumerSecret}`).toString("base64");
  const res = await fetch(`${baseUrl()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${basic}` },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) throw new Error(`M-Pesa sign-in failed (${res.status}). Check MPESA_CONSUMER_KEY and MPESA_CONSUMER_SECRET.`);
  cachedToken = { value: body.access_token, expires: Date.now() + Number(body.expires_in ?? 3599) * 1000 };
  return cachedToken.value;
}

async function call<T>(path: string, payload: object): Promise<T> {
  const token = await accessToken();
  const res = await fetch(`${baseUrl()}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as T & { errorMessage?: string; errorCode?: string };
  if (!res.ok) throw new Error(body.errorMessage ? `M-Pesa: ${body.errorMessage}` : `M-Pesa request failed (${res.status}).`);
  return body;
}

/** yyyyMMddHHmmss in Nairobi time, as Daraja expects. */
function timestamp(d = new Date()) {
  const eat = new Date(d.getTime() + 3 * 3_600_000);
  return eat.toISOString().replace(/[-:T]/g, "").slice(0, 14);
}

function password(ts: string) {
  const s = mpesaSettings();
  return Buffer.from(`${s.shortcode}${s.passkey}${ts}`).toString("base64");
}

export type StkResult = { merchantRequestId: string; checkoutRequestId: string; customerMessage: string };

/** Sends a payment prompt to the customer's phone. Amount is whole shillings. */
export async function stkPush(opts: { phone: string; amount: number; accountRef: string; description: string }): Promise<StkResult> {
  const missing = mpesaMissing();
  if (missing.length) throw new Error(`M-Pesa is not set up yet. Missing: ${missing.join(", ")}.`);
  const s = mpesaSettings();
  const phone = normalizePhone(opts.phone);
  if (!phone) throw new Error("Enter a valid Safaricom number, e.g. 0712 345 678.");
  const amount = Math.round(opts.amount);
  if (!(amount >= 1)) throw new Error("The amount must be at least KES 1.");
  const ts = timestamp();
  const till = s.mode === "till";
  const res = await call<{ MerchantRequestID: string; CheckoutRequestID: string; ResponseCode: string; ResponseDescription: string; CustomerMessage: string }>(
    "/mpesa/stkpush/v1/processrequest",
    {
      BusinessShortCode: s.shortcode,
      Password: password(ts),
      Timestamp: ts,
      TransactionType: till ? "CustomerBuyGoodsOnline" : "CustomerPayBillOnline",
      Amount: amount,
      PartyA: phone,
      PartyB: till ? s.till : s.shortcode,
      PhoneNumber: phone,
      CallBackURL: callbackUrls().stk,
      // Daraja limits: account reference 12 characters, description 13.
      AccountReference: opts.accountRef.replace(/[^A-Za-z0-9]/g, "").slice(0, 12) || "Tetnaz",
      TransactionDesc: opts.description.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 13) || "Payment",
    },
  );
  if (res.ResponseCode !== "0") throw new Error(res.ResponseDescription || "M-Pesa did not accept the request.");
  return { merchantRequestId: res.MerchantRequestID, checkoutRequestId: res.CheckoutRequestID, customerMessage: res.CustomerMessage };
}

export type StkStatus = { state: "paid" | "failed" | "cancelled" | "pending"; resultCode: number | null; resultDesc: string };

/** Interprets a Daraja result code. */
export function stkState(code: number | null | undefined): StkStatus["state"] {
  if (code === 0) return "paid";
  if (code === 1032) return "cancelled"; // request cancelled by user
  if (code === null || code === undefined) return "pending";
  return "failed";
}

/** Asks Daraja for the result of a payment prompt (used when the callback is late or missing). */
export async function stkQuery(checkoutRequestId: string): Promise<StkStatus> {
  const s = mpesaSettings();
  const ts = timestamp();
  try {
    const res = await call<{ ResultCode?: string; ResultDesc?: string }>("/mpesa/stkpushquery/v1/query", {
      BusinessShortCode: s.shortcode,
      Password: password(ts),
      Timestamp: ts,
      CheckoutRequestID: checkoutRequestId,
    });
    const code = res.ResultCode === undefined ? null : Number(res.ResultCode);
    return { state: stkState(code), resultCode: code, resultDesc: res.ResultDesc ?? "" };
  } catch (err) {
    // "The transaction is being processed" comes back as an error while the customer is still deciding.
    const msg = err instanceof Error ? err.message : String(err);
    if (/being processed/i.test(msg)) return { state: "pending", resultCode: null, resultDesc: "Waiting for the customer" };
    throw err;
  }
}

/** Registers the confirmation and validation URLs for payments made directly to the till. */
export async function registerC2bUrls() {
  const missing = mpesaMissing();
  if (missing.length) throw new Error(`M-Pesa is not set up yet. Missing: ${missing.join(", ")}.`);
  const s = mpesaSettings();
  const urls = callbackUrls();
  return call<{ ResponseDescription?: string }>(mpesaProduction() ? "/mpesa/c2b/v2/registerurl" : "/mpesa/c2b/v1/registerurl", {
    ShortCode: s.shortcode,
    ResponseType: "Completed",
    ConfirmationURL: urls.confirmation,
    ValidationURL: urls.validation,
  });
}

// --- callback payloads -------------------------------------------------------------------

export type StkCallback = {
  Body?: {
    stkCallback?: {
      MerchantRequestID?: string;
      CheckoutRequestID?: string;
      ResultCode?: number;
      ResultDesc?: string;
      CallbackMetadata?: { Item?: { Name: string; Value?: string | number }[] };
    };
  };
};

export function parseStkCallback(body: StkCallback) {
  const cb = body?.Body?.stkCallback;
  if (!cb?.CheckoutRequestID) return null;
  const meta = Object.fromEntries((cb.CallbackMetadata?.Item ?? []).map((i) => [i.Name, i.Value]));
  return {
    checkoutRequestId: cb.CheckoutRequestID,
    resultCode: Number(cb.ResultCode),
    resultDesc: cb.ResultDesc ?? "",
    amount: Number(meta.Amount ?? 0),
    receipt: String(meta.MpesaReceiptNumber ?? ""),
    phone: String(meta.PhoneNumber ?? ""),
    // TransactionDate is yyyyMMddHHmmss in Nairobi time.
    time: parseDarajaTime(String(meta.TransactionDate ?? "")),
  };
}

export type C2bConfirmation = {
  TransactionType?: string;
  TransID?: string;
  TransTime?: string;
  TransAmount?: string | number;
  BusinessShortCode?: string;
  BillRefNumber?: string;
  MSISDN?: string;
  FirstName?: string;
  MiddleName?: string;
  LastName?: string;
};

/** yyyyMMddHHmmss (Nairobi) → ISO timestamp. */
export function parseDarajaTime(v: string) {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/);
  return m ? new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+03:00`).toISOString() : new Date().toISOString();
}
