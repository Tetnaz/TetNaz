"use client";

import { useActionState } from "react";
import { usePathname } from "next/navigation";
import { submitQuote, type QuoteState } from "@/app/actions";
import { services, business } from "@/lib/content";
import { WhatsAppIcon } from "./Icons";

const initial: QuoteState = { status: "idle" };

export default function QuoteForm({ defaultService }: { defaultService?: string }) {
  const pathname = usePathname();
  const [state, action, pending] = useActionState(submitQuote, initial);
  const err = state.status === "error" ? state.fields ?? {} : {};

  if (state.status === "success") {
    return (
      <div className="quote-form quote-form--done" role="status">
        <div className="quote-form__tick" aria-hidden="true">✓</div>
        <h3>Thanks, we&apos;ve got your request.</h3>
        {state.reference && (
          <p>
            Your reference is <strong>{state.reference}</strong>.
          </p>
        )}
        <p>We&apos;ll get back to you shortly. For a faster reply, send it to us on WhatsApp too.</p>
        <a className="btn btn--primary btn--lg" href={state.whatsappUrl} target="_blank" rel="noopener">
          <WhatsAppIcon /> Continue on WhatsApp
        </a>
      </div>
    );
  }

  return (
    <form className="quote-form" action={action} noValidate>
      <input type="hidden" name="sourcePage" value={pathname} />
      <div className="hp" aria-hidden="true">
        <label>
          Leave this empty
          <input name="company_website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <Field id="name" label="Your name" error={err.name}>
        <input id="name" name="name" required autoComplete="name" aria-invalid={!!err.name} />
      </Field>
      <Field id="phone" label="Phone / WhatsApp" error={err.phone}>
        <input id="phone" name="phone" required type="tel" autoComplete="tel" placeholder="07xx xxx xxx" aria-invalid={!!err.phone} />
      </Field>
      <Field id="email" label="Email (optional)" error={err.email} full>
        <input id="email" name="email" type="email" autoComplete="email" aria-invalid={!!err.email} />
      </Field>
      <Field id="service" label="What do you need?" full>
        <select id="service" name="service" defaultValue={defaultService ?? services[0].title}>
          {services.map((s) => (
            <option key={s.slug}>{s.title}</option>
          ))}
          <option>Something else</option>
        </select>
      </Field>
      <Field id="quantity" label="Quantity">
        <input id="quantity" name="quantity" placeholder="e.g. 100 pcs" />
      </Field>
      <Field id="neededBy" label="Needed by">
        <input id="neededBy" name="neededBy" type="date" />
      </Field>
      <Field id="details" label="Details" full>
        <textarea id="details" name="details" rows={4} placeholder="Sizes, colours, whether you have a design ready…" />
      </Field>

      {state.status === "error" && <p className="quote-form__error field--full">{state.message}</p>}

      <button className="btn btn--primary btn--lg field--full" type="submit" disabled={pending}>
        {pending ? "Sending…" : "Request a quote"}
      </button>
      <p className="quote-form__note field--full">
        Or email <a href={`mailto:${business.email}`}>{business.email}</a>
      </p>
    </form>
  );
}

function Field({ id, label, error, full, children }: { id: string; label: string; error?: string; full?: boolean; children: React.ReactNode }) {
  return (
    <div className={`field ${full ? "field--full" : "field--half"}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <span className="field__error">{error}</span>}
    </div>
  );
}
