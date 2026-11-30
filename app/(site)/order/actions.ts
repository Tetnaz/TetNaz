"use server";

import { mpesaReady } from "@/lib/mpesa";
import { requestPayment } from "@/lib/payments";
import { getOrder, orderIdFromToken } from "@/lib/store";

export type PayState = { error?: string; ok?: string } | undefined;

export async function retryPaymentAction(_: PayState, form: FormData): Promise<PayState> {
  const id = orderIdFromToken(String(form.get("token") ?? ""));
  const order = id ? await getOrder(id) : null;
  if (!order) return { error: "Order not found." };
  if (order.status !== "pending_payment") return { error: "This order is already paid." };
  if (!mpesaReady()) return { error: "Online payment isn't available yet. We'll contact you about payment." };
  try {
    await requestPayment({ orderId: order.id, phone: String(form.get("phone") ?? order.phone), actor: "customer" });
    return { ok: "Check your phone and enter your M-Pesa PIN." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "The M-Pesa prompt couldn't be sent." };
  }
}
