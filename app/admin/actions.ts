"use server";

import { revalidatePath } from "next/cache";
import { updateQuote } from "@/lib/db";
import { quoteStatuses, type QuoteStatus } from "@/lib/content";

// /admin is protected by proxy.ts (HTTP Basic auth), which also covers
// server-action POSTs to this route.
export async function saveQuote(form: FormData) {
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "") as QuoteStatus;
  const notes = String(form.get("notes") ?? "").trim().slice(0, 2000) || null;
  if (!/^\d+$/.test(id) || !quoteStatuses.includes(status)) return;
  await updateQuote(id, status, notes);
  revalidatePath("/admin");
}
