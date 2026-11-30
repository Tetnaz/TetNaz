import { NextResponse } from "next/server";
import { validCallbackToken, type C2bConfirmation } from "@/lib/mpesa";
import { handleC2bConfirmation } from "@/lib/payments";

// Safaricom posts every payment made directly to the till here (C2B confirmation).
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!validCallbackToken((await params).token)) return NextResponse.json({ ResultCode: 1, ResultDesc: "Rejected" }, { status: 403 });
  try {
    await handleC2bConfirmation((await request.json()) as C2bConfirmation);
  } catch (err) {
    console.error("M-Pesa C2B confirmation failed", err);
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Error" }, { status: 500 });
  }
  return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
}
