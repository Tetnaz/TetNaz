"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { placeOrderAction, type CheckoutState } from "@/app/(site)/shop/actions";
import { formatPrice } from "@/lib/pricing";
import { cart, useCart } from "./cart";

export default function Checkout({ paymentsReady }: { paymentsReady: boolean }) {
  const entries = useCart();
  const router = useRouter();
  const [state, action, pending] = useActionState<CheckoutState, FormData>(placeOrderAction, undefined);
  const [fulfilment, setFulfilment] = useState("collect");
  const total = entries.reduce((n, e) => n + e.total, 0);

  useEffect(() => {
    if (state?.token) {
      cart.clear();
      router.push(`/order/${state.token}${state.paymentError ? `?payment=${encodeURIComponent(state.paymentError)}` : ""}`);
    }
  }, [state, router]);

  if (!entries.length && !state?.token) {
    return (
      <div className="empty-store">
        <h2>Your order is empty.</h2>
        <p className="section__sub">Choose a product, pick your options and add it to your order.</p>
        <Link className="btn btn--primary btn--lg" href="/shop">Browse products</Link>
      </div>
    );
  }

  return (
    <div className="checkout">
      <div className="checkout__items">
        <h2>Your order</h2>
        <ul className="cart-list">
          {entries.map((e) => (
            <li key={e.id}>
              <div>
                <strong>{e.name}</strong>
                <small>{e.summary.join(" · ")} · Qty {e.selection.qty.toLocaleString("en-KE")}</small>
              </div>
              <div className="cart-list__right">
                <span>{formatPrice(e.total)}</span>
                <button type="button" onClick={() => cart.remove(e.id)} aria-label={`Remove ${e.name}`}>
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
        <div className="cart-total">
          <span>Total</span>
          <strong>{formatPrice(total)}</strong>
        </div>
        <Link href="/shop" className="text-link">+ Add another product</Link>
      </div>

      <form className="quote-form" action={action}>
        <input type="hidden" name="cart" value={JSON.stringify(entries.map((e) => ({ slug: e.slug, selection: e.selection })))} />
        <div className="hp" aria-hidden="true">
          <input name="company_website" tabIndex={-1} autoComplete="off" />
        </div>
        <div className="field field--full">
          <label htmlFor="c-name">Your name</label>
          <input id="c-name" name="name" required autoComplete="name" />
        </div>
        <div className="field field--half">
          <label htmlFor="c-phone">{paymentsReady ? "M-Pesa number" : "Phone / WhatsApp"}</label>
          <input id="c-phone" name="phone" type="tel" required autoComplete="tel" placeholder="07xx xxx xxx" />
        </div>
        <div className="field field--half">
          <label htmlFor="c-email">Email (optional)</label>
          <input id="c-email" name="email" type="email" autoComplete="email" />
        </div>
        <div className="field field--full">
          <label>Collection or delivery</label>
          <div className="choice-row">
            {[
              ["collect", "Collect from our studio"],
              ["delivery", "Deliver to me"],
            ].map(([v, l]) => (
              <label key={v} className={`choice ${fulfilment === v ? "is-active" : ""}`}>
                <input type="radio" name="fulfilment" value={v} checked={fulfilment === v} onChange={() => setFulfilment(v)} className="sr-only" />
                {l}
              </label>
            ))}
          </div>
          {fulfilment === "delivery" && <small className="field__help">Delivery cost is confirmed separately before dispatch.</small>}
        </div>
        {fulfilment === "delivery" && (
          <div className="field field--full">
            <label htmlFor="c-address">Delivery address</label>
            <textarea id="c-address" name="address" rows={2} required />
          </div>
        )}
        <div className="field field--full">
          <label htmlFor="c-files">Artwork (optional)</label>
          <input id="c-files" name="artwork" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.ai,.psd,.eps,.svg,.zip,.doc,.docx,.tif,.tiff" />
          <small className="field__help">Up to 5 files, 4 MB in total. Send bigger files on WhatsApp after ordering.</small>
        </div>
        <div className="field field--full">
          <label htmlFor="c-notes">Notes for our team</label>
          <textarea id="c-notes" name="notes" rows={3} placeholder="Sizes and colours, design help needed, deadline…" />
        </div>
        {state?.error && <p className="quote-form__error field--full">{state.error}</p>}
        <button className="btn btn--primary btn--lg field--full" type="submit" disabled={pending}>
          {pending ? "Placing order…" : paymentsReady ? `Pay ${formatPrice(total)} with M-Pesa` : `Place order · ${formatPrice(total)}`}
        </button>
        <p className="quote-form__note field--full">
          {paymentsReady
            ? "You'll get a prompt on your phone. Enter your M-Pesa PIN to pay."
            : "No payment is taken now. We'll contact you to confirm your order and arrange payment."}
        </p>
      </form>
    </div>
  );
}
