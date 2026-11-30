import "server-only";
import nodemailer from "nodemailer";
import { site } from "./site";

// Sends email through an SMTP account (e.g. a Gmail address with an App
// Password) or, alternatively, Resend. Configure one of them in Vercel:
//
//   SMTP_USER, SMTP_PASS            required for SMTP (Gmail: the address + a 16-letter App Password)
//   SMTP_HOST, SMTP_PORT            optional; default smtp.gmail.com:465
//   RESEND_API_KEY                  alternative to SMTP
//   INQUIRY_NOTIFY_EMAIL            where enquiries go (default info@tetnazgrafix.co.ke)

const env = (name: string) => process.env[name]?.trim().replace(/^["']+|["']+$/g, "") || undefined;

export const notifyAddresses = () => (env("INQUIRY_NOTIFY_EMAIL") ?? site.email).split(/[,;]/).map((s) => s.trim()).filter(Boolean);

export function mailProvider(): "smtp" | "resend" | null {
  if (env("SMTP_USER") && env("SMTP_PASS")) return "smtp";
  if (env("RESEND_API_KEY")) return "resend";
  return null;
}

export const emailConfigured = () => mailProvider() !== null;

type Mail = { to: string[]; subject: string; html: string; text?: string; replyTo?: string };

let transport: nodemailer.Transporter | null = null;

function smtp() {
  if (!transport) {
    const port = Number(env("SMTP_PORT") ?? 465);
    transport = nodemailer.createTransport({
      host: env("SMTP_HOST") ?? "smtp.gmail.com",
      port,
      secure: port === 465,
      // App Passwords are shown with spaces ("abcd efgh ijkl mnop"); Gmail wants them without.
      auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS")!.replace(/\s+/g, "") },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }
  return transport;
}

/** Sends an email. Throws with a readable message if it fails or nothing is configured. */
export async function sendMail({ to, subject, html, text, replyTo }: Mail) {
  const provider = mailProvider();
  if (!provider) throw new Error("Email is not set up (add SMTP_USER and SMTP_PASS in Vercel).");

  if (provider === "smtp") {
    const user = env("SMTP_USER")!;
    // Gmail only sends as the signed-in address, so use it as the sender.
    const from = env("INQUIRY_FROM_EMAIL") ?? `"${site.shortName} Website" <${user}>`;
    try {
      await smtp().sendMail({ from, to, subject, html, text, replyTo });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (/Invalid login|Username and Password not accepted|BadCredentials|535/i.test(message)) {
        throw new Error("The email account rejected the login. Check SMTP_USER and use a Gmail App Password (not the normal password) in SMTP_PASS.");
      }
      throw new Error(`Could not send email: ${message}`);
    }
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env("INQUIRY_FROM_EMAIL") ?? `${site.shortName} Website <onboarding@resend.dev>`,
      to,
      reply_to: replyTo,
      subject,
      html,
      text,
    }),
  });
  if (!res.ok) throw new Error(`Could not send email (${res.status}): ${await res.text()}`);
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
