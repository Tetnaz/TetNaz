"use server";

import { dbConfigured, insertQuote } from "@/lib/db";
import { business, whatsappLink } from "@/lib/content";

export type QuoteState =
  | { status: "idle" }
  | { status: "error"; message: string; fields?: Record<string, string> }
  | { status: "success"; reference: string | null; whatsappUrl: string };

const clean = (v: FormDataEntryValue | null, max: number) => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  return s.length ? s : null;
};

export async function submitQuote(_prev: QuoteState, form: FormData): Promise<QuoteState> {
  // Honeypot: real visitors never see or fill this field.
  if (clean(form.get("company_website"), 200)) {
    return { status: "success", reference: null, whatsappUrl: whatsappLink("Hi Tetnaz Grafix") };
  }

  const name = clean(form.get("name"), 120);
  const phone = clean(form.get("phone"), 40);
  const email = clean(form.get("email"), 200);
  const service = clean(form.get("service"), 80) ?? "Not sure";
  const quantity = clean(form.get("quantity"), 80);
  const neededByRaw = clean(form.get("neededBy"), 10);
  const details = clean(form.get("details"), 2000);
  const sourcePage = clean(form.get("sourcePage"), 200);

  const fields: Record<string, string> = {};
  if (!name) fields.name = "Please enter your name.";
  if (!phone || phone.replace(/\D/g, "").length < 9) fields.phone = "Please enter a valid phone number.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = "That email doesn't look right.";
  const neededBy = neededByRaw && /^\d{4}-\d{2}-\d{2}$/.test(neededByRaw) ? neededByRaw : null;
  if (Object.keys(fields).length) return { status: "error", message: "Please check the highlighted fields.", fields };

  const message = [
    `Hi ${business.name}, I'd like a quote.`,
    `Name: ${name}`,
    `Phone: ${phone}`,
    `Service: ${service}`,
    quantity && `Quantity: ${quantity}`,
    neededBy && `Needed by: ${neededBy}`,
    details && `Details: ${details}`,
  ]
    .filter(Boolean)
    .join("\n");

  let reference: string | null = null;
  if (dbConfigured) {
    try {
      const id = await insertQuote({ name: name!, phone: phone!, email, service, quantity, neededBy, details, sourcePage });
      reference = `TG-${id.padStart(4, "0")}`;
    } catch (err) {
      console.error("Failed to save quote request", err);
      // Fall through: the customer can still send the request on WhatsApp.
    }
  } else {
    console.warn("DATABASE_URL not set; quote request was not stored");
  }

  const waText = reference ? `${message}\nReference: ${reference}` : message;
  return { status: "success", reference, whatsappUrl: whatsappLink(waText) };
}
