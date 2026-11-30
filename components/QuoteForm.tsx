"use client";

import { useState } from "react";
import { services, whatsappLink, business } from "@/lib/content";
import { WhatsAppIcon } from "./Icons";

export default function QuoteForm() {
  const [f, setF] = useState({ name: "", phone: "", service: services[0].title, quantity: "", deadline: "", details: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const msg = [
      `Hi ${business.name}, I'd like a quote.`,
      `Name: ${f.name}`,
      `Phone: ${f.phone}`,
      `Service: ${f.service}`,
      f.quantity && `Quantity: ${f.quantity}`,
      f.deadline && `Needed by: ${f.deadline}`,
      f.details && `Details: ${f.details}`,
    ]
      .filter(Boolean)
      .join("\n");
    window.open(whatsappLink(msg), "_blank", "noopener");
  }

  return (
    <form className="quote-form" onSubmit={submit}>
      <div className="field">
        <label htmlFor="q-name">Your name</label>
        <input id="q-name" required value={f.name} onChange={set("name")} autoComplete="name" />
      </div>
      <div className="field">
        <label htmlFor="q-phone">Phone</label>
        <input id="q-phone" required type="tel" value={f.phone} onChange={set("phone")} autoComplete="tel" placeholder="07xx xxx xxx" />
      </div>
      <div className="field">
        <label htmlFor="q-service">What do you need?</label>
        <select id="q-service" value={f.service} onChange={set("service")}>
          {services.map((s) => (
            <option key={s.title}>{s.title}</option>
          ))}
          <option>Something else</option>
        </select>
      </div>
      <div className="field field--half">
        <label htmlFor="q-qty">Quantity</label>
        <input id="q-qty" value={f.quantity} onChange={set("quantity")} placeholder="e.g. 100 pcs" />
      </div>
      <div className="field field--half">
        <label htmlFor="q-date">Needed by</label>
        <input id="q-date" type="date" value={f.deadline} onChange={set("deadline")} />
      </div>
      <div className="field field--full">
        <label htmlFor="q-details">Details</label>
        <textarea id="q-details" rows={3} value={f.details} onChange={set("details")} placeholder="Sizes, colours, whether you have a design ready…" />
      </div>
      <button className="btn btn--primary btn--lg field--full" type="submit">
        <WhatsAppIcon /> Send request on WhatsApp
      </button>
      <p className="quote-form__note field--full">
        Prefer email? Write to <a href={`mailto:${business.email}`}>{business.email}</a>
      </p>
    </form>
  );
}
