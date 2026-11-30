import { NextResponse } from "next/server";
import { sendDueReminders } from "@/lib/invoice-mail";
import { runDueRecurring } from "@/lib/recurring";
import { dbConfigured, query } from "@/lib/pgrest";

// Daily job (vercel.json cron): creates recurring invoices / bills that are due,
// sends automatic payment reminders, and keeps the database warm. When CRON_SECRET
// is set in Vercel, Vercel sends it automatically and other callers are refused.

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  if (!dbConfigured()) return NextResponse.json({ ok: false, error: "The database is not configured." }, { status: 500 });
  try {
    await query("select 1");
    const recurring = await runDueRecurring().catch((e) => ({ error: String(e) }));
    const reminders = await sendDueReminders().catch((e) => ({ error: String(e) }));
    return NextResponse.json({ ok: true, checkedAt: new Date().toISOString(), recurring, reminders });
  } catch (e) {
    console.error("Daily job failed:", e);
    return NextResponse.json({ ok: false, error: "Database check failed." }, { status: 502 });
  }
}
