import "server-only";
import { headers } from "next/headers";
import { signDocToken } from "./admin/auth";
import { audit } from "./audit";
import { balanceDue, formatKes, getBilling, getContact, getInvoice, shortDate, type Billing, type Contact, type Invoice } from "./finance";
import { emailConfigured, escapeHtml, sendMail } from "./mailer";
import { site } from "./site";
import { db } from "./pgrest";

// Emailing quotations, invoices and credit notes to customers, and payment
// reminders for overdue invoices. The email carries a private link where the
// customer can view, print or save the document as PDF without signing in.

/** The website's address for links in emails (works before the custom domain is connected). */
export async function baseUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (host) return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
  } catch {
    /* not in a request (cron) */
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return site.url;
}

export const docLink = async (id: string) => `${await baseUrl()}/d/${signDocToken(id)}`;

const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
export const parseEmails = (raw: string) =>
  raw
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

function payBlock(inv: Invoice, billing: Billing) {
  if (inv.kind !== "invoice") return "";
  const lines: string[] = [];
  if (billing.bankAccountNumber)
    lines.push(`<b>Bank:</b> ${escapeHtml(billing.bankName)}${billing.bankBranch ? `, ${escapeHtml(billing.bankBranch)}` : ""} · ${escapeHtml(billing.bankAccountName)} · A/c ${escapeHtml(billing.bankAccountNumber)}`);
  if (billing.mpesaPaybill) lines.push(`<b>M-Pesa Paybill:</b> ${escapeHtml(billing.mpesaPaybill)}, Account no. ${escapeHtml(inv.number)}`);
  if (billing.mpesaTill) lines.push(`<b>M-Pesa Till:</b> ${escapeHtml(billing.mpesaTill)}`);
  return lines.length ? `<p style="margin:16px 0 6px;font-weight:700">How to pay</p><p style="margin:0;line-height:1.7">${lines.join("<br>")}</p>` : "";
}

function layout(body: string) {
  return `<!doctype html><html><body style="margin:0;background:#f3f6f4;font-family:Arial,Helvetica,sans-serif;color:#1d2a24">
<div style="max-width:600px;margin:0 auto;padding:24px">
<div style="background:#00793E;color:#fff;padding:18px 22px;border-radius:10px 10px 0 0;font-weight:700;font-size:18px">${escapeHtml(site.name)}</div>
<div style="background:#fff;padding:22px;border-radius:0 0 10px 10px;line-height:1.6;font-size:15px">${body}</div>
<p style="color:#6b7a72;font-size:12px;text-align:center;margin-top:14px">${escapeHtml(site.address.lines.join(", "))} · ${escapeHtml(site.phone)} · ${escapeHtml(site.email)}</p>
</div></body></html>`;
}

const DOC_NAME = { invoice: "invoice", quote: "quotation", credit_note: "credit note" } as const;

/** Builds and sends the document email (or a reminder). Records it on the document and in the audit trail. */
export async function emailDocument({
  inv,
  customer,
  to,
  message,
  reminder = false,
  actor,
}: {
  inv: Invoice;
  customer: Contact | null;
  to: string[];
  message?: string;
  reminder?: boolean;
  actor: string;
}) {
  if (!emailConfigured()) throw new Error("Email isn't set up yet (SMTP_USER and SMTP_PASS in Vercel).");
  const recipients = to.filter(validEmail);
  if (!recipients.length) throw new Error("Enter at least one valid email address.");
  const billing = await getBilling();
  const link = await docLink(inv.id);
  const due = balanceDue(inv);
  const name = DOC_NAME[inv.kind];
  const greeting = customer?.contact_person ? `Dear ${escapeHtml(customer.contact_person)},` : `Dear ${escapeHtml(customer?.name ?? "customer")},`;
  const overdueDays = inv.due_date ? Math.floor((Date.now() - new Date(inv.due_date + "T00:00:00+03:00").getTime()) / 86_400_000) : 0;

  const subject = reminder
    ? `Payment reminder: invoice ${inv.number} – ${formatKes(due)} ${overdueDays > 0 ? "overdue" : "due"}`
    : `${name[0].toUpperCase()}${name.slice(1)} ${inv.number} from ${site.shortName}`;
  const intro = reminder
    ? `<p>This is a friendly reminder that invoice <b>${escapeHtml(inv.number)}</b> dated ${shortDate(inv.issue_date)} has a balance of <b>${formatKes(due)}</b>${
        inv.due_date ? `, which was due on ${shortDate(inv.due_date)}${overdueDays > 0 ? ` (${overdueDays} days ago)` : ""}` : ""
      }. If you have already paid, thank you, and please ignore this message or send us the payment reference.</p>`
    : inv.kind === "quote"
      ? `<p>Thank you for your enquiry. Please find our quotation <b>${escapeHtml(inv.number)}</b> for <b>${formatKes(inv.total)}</b>${inv.due_date ? `, valid until ${shortDate(inv.due_date)}` : ""}.</p>`
      : inv.kind === "credit_note"
        ? `<p>Please find credit note <b>${escapeHtml(inv.number)}</b> for <b>${formatKes(inv.total)}</b>${inv.credit_reason ? ` (${escapeHtml(inv.credit_reason)})` : ""}.</p>`
        : `<p>Please find invoice <b>${escapeHtml(inv.number)}</b> for <b>${formatKes(inv.total)}</b>${inv.due_date ? `, due on ${shortDate(inv.due_date)}` : ""}.</p>`;
  const html = layout(`<p>${greeting}</p>${intro}
${message ? `<p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>` : ""}
<p style="margin:22px 0"><a href="${link}" style="background:#EE2C34;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:700;display:inline-block">View ${name}</a></p>
<p style="color:#6b7a72;font-size:13px">You can print it or save it as PDF from that page.</p>
${reminder || inv.kind === "invoice" ? payBlock(inv, billing) : ""}
<p style="margin-top:22px">Kind regards,<br>${escapeHtml(site.name)}</p>`);
  const text = `${subject}\n\nView the ${name}: ${link}\n\n${site.name} · ${site.phone} · ${site.email}`;

  await sendMail({ to: recipients, subject, html, text, replyTo: site.email });
  const now = new Date().toISOString();
  await db(`invoices?id=eq.${encodeURIComponent(inv.id)}`, {
    method: "PATCH",
    body: reminder ? { last_reminder_at: now, reminder_count: (inv.reminder_count ?? 0) + 1 } : { emailed_at: now },
  }).catch(() => {});
  await audit(actor, reminder ? "sent payment reminder" : `emailed ${name}`, inv.kind, inv.id, `${inv.number} to ${recipients.join(", ")}`);
}

/** Automatic reminders for overdue invoices, per the settings in Finance → Settings. Run daily. */
export async function sendDueReminders() {
  const billing = await getBilling();
  if (!billing.remindersOn || !emailConfigured()) return { sent: 0, skipped: "off" };
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });
  const rows = await db<Invoice[]>(`invoices?select=*&kind=eq.invoice&status=eq.sent&due_date=lt.${today}`);
  // Without the reminder columns (setup.sql not re-run) reminders can't be counted, so none are sent.
  if (rows.length && !("reminder_count" in rows[0])) return { sent: 0, skipped: "database needs setup.sql" };
  let sent = 0;
  for (const raw of rows) {
    const inv = (await getInvoice(raw.id))!;
    if (balanceDue(inv) <= 0 || (inv.reminder_count ?? 0) >= billing.reminderMax) continue;
    const daysOver = Math.floor((new Date(today).getTime() - new Date(inv.due_date!).getTime()) / 86_400_000);
    if (daysOver < billing.reminderFirstDays) continue;
    if (inv.last_reminder_at && (Date.now() - new Date(inv.last_reminder_at).getTime()) / 86_400_000 < billing.reminderEveryDays - 0.1) continue;
    const customer = await getContact(inv.customer_id);
    if (!customer?.email) continue;
    try {
      await emailDocument({ inv, customer, to: parseEmails(customer.email), reminder: true, actor: "automatic reminder" });
      sent++;
    } catch (err) {
      console.error("reminder failed", inv.number, err);
    }
  }
  return { sent };
}
