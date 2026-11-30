import type { Metadata } from "next";
import { notFound } from "next/navigation";
import OrderTracker from "@/components/store/OrderTracker";
import { PageHero } from "@/components/Blocks";
import { WhatsAppIcon } from "@/components/Icons";
import { whatsappLink } from "@/lib/content";
import { mpesaReady, mpesaSettings } from "@/lib/mpesa";
import { formatPrice } from "@/lib/pricing";
import { latestRequestFor } from "@/lib/payments";
import { getOrder, orderIdFromToken, ORDER_STATUSES } from "@/lib/store";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ payment?: string }> };

export default async function OrderPage({ params, searchParams }: Props) {
  const { token } = await params;
  const id = orderIdFromToken(token);
  const order = id ? await getOrder(id) : null;
  if (!order) notFound();
  const req = await latestRequestFor(order.id);
  const { payment } = await searchParams;
  const initial = {
    status: order.status,
    label: ORDER_STATUSES[order.status].customer,
    total: Number(order.total),
    paid: Number(order.amount_paid),
    payment: req ? { status: req.status, message: req.result_desc, receipt: req.receipt } : null,
  };
  return (
    <>
      <PageHero eyebrow={`Order ${order.number}`} title={`Thanks, ${order.customer_name.split(" ")[0]}.`} intro="Keep this page: it shows your payment and the progress of your job." />
      <section className="section section--tight">
        <div className="container order-layout">
          <OrderTracker token={token} initial={initial} phone={`0${order.phone.slice(3)}`} till={mpesaReady() ? mpesaSettings().till : ""} initialError={payment} paymentsReady={mpesaReady()} />
          <div className="order-summary">
            <h2>Order {order.number}</h2>
            <ul className="cart-list">
              {order.items.map((i, n) => (
                <li key={n}>
                  <div>
                    <strong>{i.name}</strong>
                    <small>{i.summary.join(" · ")} · Qty {i.qty.toLocaleString("en-KE")}</small>
                  </div>
                  <div className="cart-list__right">
                    <span>{formatPrice(i.total)}</span>
                  </div>
                </li>
              ))}
            </ul>
            <div className="cart-total">
              <span>Total</span>
              <strong>{formatPrice(Number(order.total))}</strong>
            </div>
            <p className="field__help">
              {order.fulfilment === "delivery" ? `Delivery to: ${order.delivery_address}` : "Collection from our studio on Kweria Road, Nairobi."}
              {order.artwork.length > 0 && ` · ${order.artwork.length} artwork file${order.artwork.length === 1 ? "" : "s"} received.`}
            </p>
            <a className="btn btn--ghost" href={whatsappLink(`Hi Tetnaz Grafix, about my order ${order.number}.`)} target="_blank" rel="noopener">
              <WhatsAppIcon /> Questions? WhatsApp us
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
