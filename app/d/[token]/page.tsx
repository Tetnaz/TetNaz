import type { Metadata } from "next";
import InvoiceDocument from "@/components/admin/InvoiceDocument";
import { verifyDocToken } from "@/lib/admin/auth";
import { getBilling, getContact, getInvoice } from "@/lib/finance";
import { site } from "@/lib/site";
import PrintButton from "./PrintButton";

type Props = { params: Promise<{ token: string }> };

async function load(token: string) {
  const id = verifyDocToken(token);
  if (!id) return null;
  const inv = await getInvoice(id).catch(() => null);
  // Drafts are never shown to customers.
  return inv && inv.status !== "draft" ? inv : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const inv = await load((await params).token);
  return { title: { absolute: inv ? `${inv.number} – ${site.name}` : site.name } };
}

export default async function CustomerDocument({ params }: Props) {
  const inv = await load((await params).token);
  if (!inv) {
    return (
      <div className="print-sheet doc-missing">
        <h1>Document not available</h1>
        <p>
          This link is no longer valid. Please contact {site.name} on {site.phone} or {site.email} for a copy.
        </p>
      </div>
    );
  }
  const [customer, billing, related] = await Promise.all([getContact(inv.customer_id), getBilling(), inv.credit_for ? getInvoice(inv.credit_for) : Promise.resolve(null)]);
  return (
    <>
      <div className="print-bar no-print">
        <span>
          {site.name} · {site.phone}
        </span>
        <PrintButton />
      </div>
      {inv.status === "void" && <div className="print-sheet form-status err no-print">This document has been cancelled (void).</div>}
      <div className="print-sheet">
        <InvoiceDocument invoice={inv} customer={customer} billing={billing} related={related} />
      </div>
    </>
  );
}
