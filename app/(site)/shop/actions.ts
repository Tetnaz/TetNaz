"use server";

import { headers } from "next/headers";
import { mpesaReady, normalizePhone } from "@/lib/mpesa";
import { requestPayment } from "@/lib/payments";
import { uploadPrivate } from "@/lib/pgrest";
import { createOrder, orderToken, type CartLine } from "@/lib/store";

export type CheckoutState = { error?: string; token?: string; paymentError?: string } | undefined;

const text = (form: FormData, key: string, max = 300) => String(form.get(key) ?? "").trim().slice(0, max);
const ALLOWED = /\.(pdf|png|jpe?g|webp|ai|psd|eps|svg|zip|docx?|tiff?)$/i;

// Very small in-memory limiter: at most 5 orders per IP per 10 minutes per server.
const recent = new Map<string, number[]>();
function tooMany(ip: string) {
  const now = Date.now();
  const list = (recent.get(ip) ?? []).filter((t) => now - t < 600_000);
  list.push(now);
  recent.set(ip, list);
  return list.length > 5;
}

export async function placeOrderAction(_: CheckoutState, form: FormData): Promise<CheckoutState> {
  if (text(form, "company_website")) return { error: "Something went wrong. Please try again." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (tooMany(ip)) return { error: "Too many orders from this connection. Please wait a few minutes or contact us." };

  let lines: CartLine[];
  try {
    lines = (JSON.parse(String(form.get("cart") ?? "[]")) as CartLine[]).map((l) => ({ slug: String(l.slug), selection: { options: l.selection?.options ?? {}, qty: Number(l.selection?.qty) } }));
  } catch {
    return { error: "Your order couldn't be read. Refresh the page and try again." };
  }
  const name = text(form, "name", 120);
  const phone = normalizePhone(text(form, "phone", 30));
  const email = text(form, "email", 200);
  const fulfilment = text(form, "fulfilment", 10) === "delivery" ? "delivery" : "collect";
  const address = text(form, "address", 500);
  if (!name) return { error: "Enter your name." };
  if (!phone) return { error: "Enter a valid Kenyan mobile number, e.g. 0712 345 678." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That email doesn't look right." };
  if (fulfilment === "delivery" && !address) return { error: "Enter the delivery address." };

  const files = form.getAll("artwork").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.reduce((n, f) => n + f.size, 0) > 4 * 1024 * 1024) return { error: "Artwork files must add up to 4 MB or less. Send bigger files on WhatsApp or by email after ordering." };
  if (files.some((f) => !ALLOWED.test(f.name))) return { error: "Artwork must be PDF, image, AI, PSD, EPS, SVG, Word or ZIP files." };

  let token: string;
  let orderId: string;
  try {
    const artwork = [];
    for (const f of files.slice(0, 5)) artwork.push({ path: await uploadPrivate(f, "artwork"), name: f.name.slice(0, 120), size: f.size });
    const order = await createOrder({ lines, customerName: name, phone, email, fulfilment, deliveryAddress: address, notes: text(form, "notes", 2000), artwork });
    token = orderToken(order.id);
    orderId = order.id;
  } catch (err) {
    console.error("placeOrder failed", err);
    return { error: err instanceof Error && err.message.length < 200 ? err.message : "Your order couldn't be placed. Please try again." };
  }

  // Without M-Pesa connected, the team contacts the customer about payment.
  if (!mpesaReady()) return { token };
  // The order exists now; if the payment prompt fails the customer can retry from the order page.
  try {
    await requestPayment({ orderId, phone, actor: "customer" });
    return { token };
  } catch (err) {
    console.error("STK push failed", err);
    return { token, paymentError: err instanceof Error ? err.message : "The M-Pesa prompt couldn't be sent." };
  }
}
