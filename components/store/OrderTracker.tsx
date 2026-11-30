"use client";

import { useActionState, useEffect, useState } from "react";
import { retryPaymentAction, type PayState } from "@/app/(site)/order/actions";
import { formatPrice } from "@/lib/pricing";

type Status = { status: string; label: string; total: number; paid: number; payment: { status: string; message: string; receipt: string } | null };

const STEPS = [
  ["paid", "Paid"],
  ["in_design", "Design"],
  ["printing", "Printing"],
  ["ready", "Ready"],
  ["completed", "Completed"],
] as const;

export default function OrderTracker({ token, initial, phone, till, initialError, paymentsReady }: { token: string; initial: Status; phone: string; till: string; initialError?: string; paymentsReady: boolean }) {
  const [s, setS] = useState<Status>(initial);
  const [state, action, pending] = useActionState<PayState, FormData>(retryPaymentAction, undefined);
  const waiting = s.status === "pending_payment";

  useEffect(() => {
    if (!waiting) return;
    let stop = false;
    let delay = 4000;
    const tick = async () => {
      if (stop) return;
      try {
        const r = await fetch(`/api/orders/${token}`, { cache: "no-store" });
        if (r.ok) setS(await r.json());
      } catch {}
      delay = Math.min(delay + 2000, 15000);
      if (!stop) setTimeout(tick, delay);
    };
    const t = setTimeout(tick, delay);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [waiting, token, state]);

  const stepIndex = STEPS.findIndex(([k]) => k === s.status);
  const p = s.payment;

  return (
    <div className="tracker">
      <div className={`tracker__status ${waiting ? "is-waiting" : s.status === "cancelled" ? "is-cancelled" : "is-ok"}`} role="status" aria-live="polite">
        <strong>{waiting && !paymentsReady ? "Order received. We'll be in touch" : s.label}</strong>
        <span>
          {formatPrice(s.paid)} paid of {formatPrice(s.total)}
        </span>
      </div>

      {s.status !== "pending_payment" && s.status !== "cancelled" && (
        <ol className="tracker__steps">
          {STEPS.map(([k, label], i) => (
            <li key={k} className={i <= stepIndex ? "is-done" : ""}>
              {label}
            </li>
          ))}
        </ol>
      )}

      {waiting && !paymentsReady && (
        <div className="tracker__pay">
          <p>
            Thank you! Our team will contact you on <strong>{phone}</strong> to confirm the details and arrange payment. Your job starts once it&apos;s confirmed, and this page will show its progress.
          </p>
        </div>
      )}

      {waiting && paymentsReady && (
        <div className="tracker__pay">
          {initialError && !p && <p className="quote-form__error">The M-Pesa prompt couldn&apos;t be sent: {initialError}</p>}
          {p?.status === "pending" && <p>We&apos;ve sent an M-Pesa prompt to your phone. Enter your PIN to pay. This page updates by itself.</p>}
          {p?.status === "cancelled" && <p className="quote-form__error">The payment was cancelled on your phone. Send the prompt again below.</p>}
          {p?.status === "failed" && <p className="quote-form__error">The payment didn&apos;t go through{p.message ? `: ${p.message}` : ""}. Try again below.</p>}
          {p?.status === "paid" && <p>Payment received. Confirming your order…</p>}
          <form action={action} className="tracker__retry">
            <input type="hidden" name="token" value={token} />
            <label htmlFor="r-phone">M-Pesa number</label>
            <div className="tracker__retry-row">
              <input id="r-phone" name="phone" type="tel" defaultValue={phone} />
              <button className="btn btn--primary" disabled={pending} type="submit">
                {pending ? "Sending…" : "Send M-Pesa prompt"}
              </button>
            </div>
            {state?.error && <p className="quote-form__error">{state.error}</p>}
            {state?.ok && <p className="field__help">{state.ok}</p>}
          </form>
          {till && (
            <p className="field__help">
              Or pay with Lipa na M-Pesa → Buy Goods → Till <strong>{till}</strong>, amount {formatPrice(s.total - s.paid)}, then send us the M-Pesa message on WhatsApp.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
