import "server-only";
import { db } from "./pgrest";

// Audit trail for Finance and Inventory: who did what, and when. Writing the log
// never blocks the action itself (if the table is missing, the action still works).

export type AuditEntry = { id: number; at: string; actor: string; action: string; entity: string; entity_id: string; summary: string };

export async function audit(actor: string, action: string, entity: string, entityId: string, summary: string) {
  try {
    await db("audit_log", { method: "POST", body: { actor, action, entity, entity_id: entityId, summary: summary.slice(0, 500) } });
  } catch (err) {
    console.error("audit log failed", err);
  }
}

export async function getAudit({ entity, actor, from, to, limit = 300 }: { entity?: string; actor?: string; from?: string; to?: string; limit?: number } = {}) {
  const q = [
    "select=*",
    entity ? `entity=eq.${encodeURIComponent(entity)}` : "",
    actor ? `actor=eq.${encodeURIComponent(actor)}` : "",
    from ? `at=gte.${from}T00:00:00%2B03:00` : "",
    to ? `at=lte.${to}T23:59:59%2B03:00` : "",
    "order=at.desc",
    `limit=${limit}`,
  ].filter(Boolean);
  return db<AuditEntry[]>(`audit_log?${q.join("&")}`);
}

export const AUDIT_ENTITIES: Record<string, string> = {
  invoice: "Invoices",
  quote: "Quotations",
  credit_note: "Credit notes",
  payment: "Payments",
  expense: "Expenses",
  contact: "Customers & suppliers",
  account: "Bank & cash",
  transfer: "Transfers",
  bank: "Bank statements",
  vat: "VAT returns",
  etims: "KRA eTIMS",
  settings: "Settings",
  inventory: "Inventory",
};
