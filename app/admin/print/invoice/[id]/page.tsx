import type { Metadata } from "next";
import { notFound } from "next/navigation";
import InvoiceDocument from "@/components/admin/InvoiceDocument";
import { getBilling, getContact, getInvoice } from "@/lib/finance";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const inv = await getInvoice((await params).id);
  // The title becomes the default PDF file name.
  return { title: { absolute: inv ? `${inv.number} – Tetnaz Grafix` : "Document" } };
}

export default async function PrintInvoice({ params }: Props) {
  const inv = await getInvoice((await params).id);
  if (!inv) notFound();
  const [customer, billing, related] = await Promise.all([getContact(inv.customer_id), getBilling(), inv.credit_for ? getInvoice(inv.credit_for) : Promise.resolve(null)]);
  return <InvoiceDocument invoice={inv} customer={customer} billing={billing} related={related} />;
}
