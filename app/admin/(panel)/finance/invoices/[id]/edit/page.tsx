import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { InvoiceForm } from "@/components/admin/FinanceForms";
import { getProducts } from "@/lib/catalog";
import { itemsForPicker } from "@/lib/inventory";
import { CREDIT_REASONS } from "@/lib/etims";
import { today, getBilling, getContact, getContacts, getInvoice, getInvoices } from "@/lib/finance";

export const metadata = { title: "Edit document" };

export default async function EditInvoice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const inv = await getInvoice(id);
  if (!inv) notFound();
  if (inv.status === "void" || inv.status === "converted" || inv.etims_status === "sent") redirect(`/admin/finance/invoices/${id}`);
  const [customers, products, billing, inventory] = await Promise.all([getContacts("customer"), getProducts({ admin: true }), getBilling(), itemsForPicker()]);
  let creditFor: { id: string; number: string; customerName: string; total: number; left: number } | undefined;
  if (inv.kind === "credit_note" && inv.credit_for) {
    const parent = await getInvoice(inv.credit_for);
    if (parent) {
      const [cust, notes] = await Promise.all([getContact(parent.customer_id), getInvoices(`kind=eq.credit_note&credit_for=eq.${encodeURIComponent(parent.id)}`)]);
      const others = notes.filter((n) => n.id !== inv.id && n.status !== "draft" && n.status !== "void").reduce((n, c) => n + c.total, 0);
      creditFor = { id: parent.id, number: parent.number, customerName: cust?.name ?? "—", total: parent.total, left: Math.round((parent.total - others) * 100) / 100 };
    }
  }
  return (
    <>
      <header className="page-head">
        <div>
          <Link href={`/admin/finance/invoices/${id}`} className="back">
            ← {inv.number}
          </Link>
          <h1>Edit {inv.number}</h1>
        </div>
      </header>
      <InvoiceForm
        today={today()}
        kind={inv.kind}
        invoice={inv}
        customers={customers.map((c) => ({ id: c.id, name: c.name }))}
        products={products.map((p) => ({ slug: p.slug, title: p.title }))}
        inventory={inventory}
        vatRegistered={billing.vatRegistered}
        defaultTerms={inv.terms}
        creditFor={creditFor}
        creditReasons={CREDIT_REASONS.map(([, l]) => l)}
      />
    </>
  );
}
