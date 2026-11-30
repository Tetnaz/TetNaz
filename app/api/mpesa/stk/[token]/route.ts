import { NextResponse } from "next/server";
import { validCallbackToken, type StkCallback } from "@/lib/mpesa";
import { handleStkCallback } from "@/lib/payments";

// Safaricom posts the result of every payment prompt (STK push) here.
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!validCallbackToken((await params).token)) return NextResponse.json({ ResultCode: 1, ResultDesc: "Rejected" }, { status: 403 });
  try {
    const body = (await request.json()) as StkCallback;
    await handleStkCallback(body);
  } catch (err) {
    console.error("M-Pesa STK callback failed", err);
    // A non-2xx response makes Safaricom retry; the handler is safe to repeat.
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Error" }, { status: 500 });
  }
  return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
}
