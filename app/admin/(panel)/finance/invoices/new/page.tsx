import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoiceForm } from "@/components/admin/FinanceForms";
import { getProducts } from "@/lib/catalog";
import { CREDIT_REASONS } from "@/lib/etims";
import { getBilling, getContact, getContacts, getInvoice, getInvoices, isIssued, today } from "@/lib/finance";
import { itemsForPicker } from "@/lib/inventory";

export const metadata = { title: "New document" };

export default async function NewInvoice({ searchParams }: { searchParams: Promise<{ kind?: string; customer?: string; for?: string }> }) {
  const { kind: k, customer, for: forId } = await searchParams;
  const kind = k === "quote" ? "quote" : k === "credit_note" ? "credit_note" : "invoice";
  const [customers, products, billing, inventory] = await Promise.all([getContacts("customer"), getProducts({ admin: true }), getBilling(), itemsForPicker()]);

  // Credit notes start from the invoice they correct.
  let creditFor: { id: string; number: string; customerName: string; total: number; left: number } | undefined;
  let start: Parameters<typeof InvoiceForm>[0]["invoice"];
  if (kind === "credit_note") {
    const inv = forId ? await getInvoice(forId) : null;
    if (!inv || !isIssued(inv)) notFound();
    const [cust, notes] = await Promise.all([getContact(inv.customer_id), getInvoices(`kind=eq.credit_note&credit_for=eq.${encodeURIComponent(inv.id)}`)]);
    const credited = notes.filter((n) => n.status !== "draft" && n.status !== "void").reduce((n, c) => n + c.total, 0);
    creditFor = { id: inv.id, number: inv.number, customerName: cust?.name ?? "—", total: inv.total, left: Math.round((inv.total - credited) * 100) / 100 };
    start = { items: inv.items, discount: inv.discount, lpo_number: inv.lpo_number, terms: "", notes: "" };
  }
  const title = kind === "quote" ? "quotation" : kind === "credit_note" ? "credit note" : "invoice";
  return (
    <>
      <header className="page-head">
        <div>
          <Link href={creditFor ? `/admin/finance/invoices/${creditFor.id}` : `/admin/finance/invoices?kind=${kind}`} className="back">
            ← {creditFor ? creditFor.number : kind === "quote" ? "Quotations" : "Invoices"}
          </Link>
          <h1>New {title}</h1>
          <p>The number is given automatically when you save.</p>
        </div>
      </header>
      <InvoiceForm
        today={today()}
        kind={kind}
        invoice={start}
        customers={customers.map((c) => ({ id: c.id, name: c.name }))}
        products={products.map((p) => ({ slug: p.slug, title: p.title }))}
        inventory={inventory}
        vatRegistered={billing.vatRegistered}
        defaultTerms={kind === "quote" ? billing.quoteTerms : kind === "credit_note" ? "" : billing.invoiceTerms}
        defaultCustomer={customer}
        creditFor={creditFor}
        creditReasons={CREDIT_REASONS.map(([, l]) => l)}
      />
    </>
  );
}
