import "server-only";
import { audit } from "./audit";
import { getInvoice, nextNumber, syncAmountPaid, balanceDue } from "./finance";
import { normalizePhone, parseStkCallback, stkPush, stkQuery, type C2bConfirmation, type StkCallback, parseDarajaTime } from "./mpesa";
import { db, query } from "./pgrest";
import { applyOrderPayment, getOrder, mpesaAccountId } from "./store";

// Connects M-Pesa money to orders and invoices: sends payment prompts, handles
// Safaricom's callbacks, and records each payment in Finance exactly once.

export type MpesaRequest = {
  id: string;
  checkout_request_id: string | null;
  merchant_request_id: string;
  phone: string;
  amount: number;
  account_ref: string;
  description: string;
  order_id: string | null;
  invoice_id: string | null;
  status: "pending" | "paid" | "failed" | "cancelled";
  result_code: number | null;
  result_desc: string;
  receipt: string;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type MpesaTransaction = {
  id: string;
  trans_id: string;
  source: "stk" | "c2b";
  trans_time: string;
  amount: number;
  phone: string;
  payer_name: string;
  bill_ref: string;
  short_code: string;
  matched_type: "order" | "invoice" | null;
  matched_id: string | null;
  payment_id: string | null;
  created_at: string;
};

const enc = encodeURIComponent;

/** Sends a payment prompt for an order or an invoice and records the request. */
export async function requestPayment(opts: { orderId?: string; invoiceId?: string; phone: string; amount?: number; actor: string }) {
  const phone = normalizePhone(opts.phone);
  if (!phone) throw new Error("Enter a valid Safaricom number, e.g. 0712 345 678.");
  let amount = 0;
  let ref = "";
  let desc = "";
  if (opts.orderId) {
    const order = await getOrder(opts.orderId);
    if (!order) throw new Error("Order not found.");
    if (order.status === "cancelled") throw new Error("This order was cancelled.");
    amount = Math.round(Number(order.total) - Number(order.amount_paid));
    ref = order.number;
    desc = "Tetnaz order";
  } else if (opts.invoiceId) {
    const inv = await getInvoice(opts.invoiceId);
    if (!inv || inv.kind !== "invoice" || inv.status === "void") throw new Error("Invoice not found.");
    const due = balanceDue(inv);
    amount = Math.round(opts.amount && opts.amount > 0 ? Math.min(opts.amount, due) : due);
    ref = inv.number;
    desc = "Tetnaz invoice";
  } else throw new Error("Nothing to pay for.");
  if (amount < 1) throw new Error("Nothing is left to pay.");

  const res = await stkPush({ phone, amount, accountRef: ref, description: desc });
  const [row] = await db<MpesaRequest[]>("mpesa_requests", {
    method: "POST",
    body: {
      checkout_request_id: res.checkoutRequestId,
      merchant_request_id: res.merchantRequestId,
      phone,
      amount,
      account_ref: ref,
      description: desc,
      order_id: opts.orderId ?? null,
      invoice_id: opts.invoiceId ?? null,
      created_by: opts.actor,
    },
    prefer: "return=representation",
  });
  return row;
}

/** Records an M-Pesa payment against an invoice (once per receipt). */
export async function applyInvoicePayment(invoiceId: string, p: { amount: number; receipt: string; date: string; phone: string }, actor = "M-Pesa") {
  const inv = await getInvoice(invoiceId);
  if (!inv || inv.kind !== "invoice") throw new Error("Invoice not found.");
  const existing = await db<{ id: string }[]>(`payments?reference=eq.${enc(p.receipt.toUpperCase())}&select=id`);
  if (existing.length) return existing[0].id;
  const amount = Math.min(p.amount, Math.max(balanceDue(inv), 0)) || p.amount;
  const [pay] = await db<{ id: string }[]>("payments", {
    method: "POST",
    body: {
      receipt_number: await nextNumber("receipt"),
      invoice_id: inv.id,
      customer_id: inv.customer_id,
      account_id: await mpesaAccountId(),
      date: p.date.slice(0, 10),
      amount,
      method: "mpesa",
      reference: p.receipt.toUpperCase(),
      notes: `M-Pesa from ${p.phone}`,
      created_by: actor,
    },
    prefer: "return=representation",
  });
  await syncAmountPaid(inv.id);
  if (inv.status === "draft") await db(`invoices?id=eq.${enc(inv.id)}`, { method: "PATCH", body: { status: "sent" } });
  await audit(actor, "recorded payment", "payment", inv.id, `KES ${amount} M-Pesa ${p.receipt} on ${inv.number}`);
  return pay.id;
}

async function applyToTarget(tx: { id: string; amount: number; trans_id: string; trans_time: string; phone: string }, type: "order" | "invoice", targetId: string, actor: string) {
  const payment = { amount: Number(tx.amount), receipt: tx.trans_id, date: tx.trans_time, phone: tx.phone };
  const paymentId = type === "order" ? (await applyOrderPayment(targetId, payment, actor)).paymentId : await applyInvoicePayment(targetId, payment, actor);
  await db(`mpesa_transactions?id=eq.${enc(tx.id)}`, { method: "PATCH", body: { matched_type: type, matched_id: targetId, payment_id: paymentId } });
}

/** Saves a confirmed transaction (ignores repeats) and returns it. */
async function saveTransaction(row: Omit<MpesaTransaction, "id" | "created_at" | "matched_type" | "matched_id" | "payment_id"> & { raw: unknown }) {
  await db("mpesa_transactions?on_conflict=trans_id", { method: "POST", body: row, prefer: "resolution=ignore-duplicates,return=minimal" });
  const [tx] = await db<MpesaTransaction[]>(`mpesa_transactions?trans_id=eq.${enc(row.trans_id)}&select=*`);
  return tx;
}

/** Handles Safaricom's result for a payment prompt. */
export async function handleStkCallback(body: StkCallback) {
  const cb = parseStkCallback(body);
  if (!cb) return { ok: false, reason: "unrecognised" };
  const [req] = await db<MpesaRequest[]>(`mpesa_requests?checkout_request_id=eq.${enc(cb.checkoutRequestId)}&select=*`);
  if (!req) return { ok: false, reason: "unknown request" };
  if (cb.resultCode !== 0) {
    if (req.status === "pending") {
      await db(`mpesa_requests?id=eq.${enc(req.id)}`, {
        method: "PATCH",
        body: { status: cb.resultCode === 1032 ? "cancelled" : "failed", result_code: cb.resultCode, result_desc: cb.resultDesc, raw: body, updated_at: new Date().toISOString() },
      });
    }
    return { ok: true };
  }
  // Paid. Check the amount matches what we asked for.
  if (Math.round(cb.amount) !== Math.round(Number(req.amount))) {
    await db(`mpesa_requests?id=eq.${enc(req.id)}`, { method: "PATCH", body: { result_desc: `Amount mismatch: paid ${cb.amount}`, raw: body } });
  }
  const tx = await saveTransaction({
    trans_id: cb.receipt,
    source: "stk",
    trans_time: cb.time,
    amount: cb.amount,
    phone: cb.phone,
    payer_name: "",
    bill_ref: req.account_ref,
    short_code: "",
    raw: body,
  });
  await db(`mpesa_requests?id=eq.${enc(req.id)}`, {
    method: "PATCH",
    body: { status: "paid", result_code: 0, result_desc: cb.resultDesc, receipt: cb.receipt, raw: body, updated_at: new Date().toISOString() },
  });
  if (!tx.payment_id) {
    if (req.order_id) await applyToTarget(tx, "order", req.order_id, "M-Pesa");
    else if (req.invoice_id) await applyToTarget(tx, "invoice", req.invoice_id, "M-Pesa");
  }
  return { ok: true };
}

/** Handles a payment made straight to the till (C2B confirmation). */
export async function handleC2bConfirmation(body: C2bConfirmation) {
  if (!body?.TransID) return { ok: false };
  const name = [body.FirstName, body.MiddleName, body.LastName].filter(Boolean).join(" ");
  const tx = await saveTransaction({
    trans_id: String(body.TransID),
    source: "c2b",
    trans_time: parseDarajaTime(String(body.TransTime ?? "")),
    amount: Number(body.TransAmount ?? 0),
    phone: String(body.MSISDN ?? ""),
    payer_name: name,
    bill_ref: String(body.BillRefNumber ?? "").trim(),
    short_code: String(body.BusinessShortCode ?? ""),
    raw: body,
  });
  if (tx.payment_id || !tx.bill_ref) return { ok: true };
  // Customers paying a paybill can type the order or invoice number as the account.
  const ref = tx.bill_ref.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const orders = await query<{ id: string }>("select id from orders where replace(number, '-', '') = $1 limit 1", [ref]);
  if (orders[0]) return applyToTarget(tx, "order", orders[0].id, "M-Pesa").then(() => ({ ok: true }));
  const invoices = await query<{ id: string }>("select id from invoices where kind = 'invoice' and replace(number, '-', '') = $1 limit 1", [ref]);
  if (invoices[0]) return applyToTarget(tx, "invoice", invoices[0].id, "M-Pesa").then(() => ({ ok: true }));
  return { ok: true };
}

/** Staff link an unmatched till payment to an order or invoice. */
export async function matchTransaction(txId: string, type: "order" | "invoice", targetId: string, actor: string) {
  const [tx] = await db<MpesaTransaction[]>(`mpesa_transactions?id=eq.${enc(txId)}&select=*`);
  if (!tx) throw new Error("Payment not found.");
  if (tx.payment_id) throw new Error("This payment is already recorded.");
  await applyToTarget(tx, type, targetId, actor);
}

/**
 * Checks a pending prompt with Daraja when the callback hasn't arrived. A prompt
 * confirmed this way is marked paid; the money is recorded when the callback (with
 * the M-Pesa receipt number) arrives, or staff can match the till payment.
 */
export async function refreshRequest(req: MpesaRequest) {
  if (req.status !== "pending" || !req.checkout_request_id) return req;
  if (Date.now() - new Date(req.created_at).getTime() < 20_000) return req;
  // At most one status check every 25 seconds per prompt (Daraja rate-limits queries).
  if (req.updated_at !== req.created_at && Date.now() - new Date(req.updated_at).getTime() < 25_000) return req;
  await db(`mpesa_requests?id=eq.${enc(req.id)}`, { method: "PATCH", body: { updated_at: new Date().toISOString() } });
  const st = await stkQuery(req.checkout_request_id).catch(() => null);
  if (!st || st.state === "pending") return req;
  const status = st.state === "paid" ? "paid" : st.state;
  const [updated] = await db<MpesaRequest[]>(`mpesa_requests?id=eq.${enc(req.id)}&status=eq.pending`, {
    method: "PATCH",
    body: { status, result_code: st.resultCode, result_desc: st.resultDesc, updated_at: new Date().toISOString() },
    prefer: "return=representation",
  });
  return updated ?? req;
}

export async function latestRequestFor(orderId: string) {
  const [req] = await db<MpesaRequest[]>(`mpesa_requests?order_id=eq.${enc(orderId)}&select=*&order=created_at.desc&limit=1`);
  return req ?? null;
}

export async function getRequests(limit = 100) {
  return db<MpesaRequest[]>(`mpesa_requests?select=*&order=created_at.desc&limit=${limit}`);
}

export async function getTransactions(filter = "", limit = 200) {
  return db<MpesaTransaction[]>(`mpesa_transactions?select=*${filter ? `&${filter}` : ""}&order=trans_time.desc&limit=${limit}`);
}
