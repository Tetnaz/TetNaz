import { NextResponse } from "next/server";
import { validCallbackToken } from "@/lib/mpesa";

// Safaricom asks here whether to accept a till payment. Tetnaz accepts every payment;
// matching to orders and invoices happens on confirmation.
export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!validCallbackToken((await params).token)) return NextResponse.json({ ResultCode: "C2B00016", ResultDesc: "Rejected" }, { status: 403 });
  return NextResponse.json({ ResultCode: "0", ResultDesc: "Accepted" });
}
