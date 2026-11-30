import { NextResponse } from "next/server";
import { latestRequestFor, refreshRequest } from "@/lib/payments";
import { getOrder, orderIdFromToken, ORDER_STATUSES } from "@/lib/store";

// Order status for the customer's order page (polled while waiting for M-Pesa).
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const id = orderIdFromToken((await params).token);
  const order = id ? await getOrder(id) : null;
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });
  let req = await latestRequestFor(order.id);
  if (req) req = await refreshRequest(req);
  return NextResponse.json({
    status: order.status,
    label: ORDER_STATUSES[order.status].customer,
    total: Number(order.total),
    paid: Number(order.amount_paid),
    payment: req ? { status: req.status, message: req.result_desc, receipt: req.receipt } : null,
  });
}
