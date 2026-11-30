"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const tabs = [
  { href: "/admin/finance", label: "Overview" },
  { href: "/admin/finance/invoices?kind=invoice", label: "Invoices" },
  { href: "/admin/finance/invoices?kind=quote", label: "Quotations" },
  { href: "/admin/finance/invoices?kind=credit_note", label: "Credit notes" },
  { href: "/admin/finance/recurring", label: "Recurring" },
  { href: "/admin/finance/expenses", label: "Expenses" },
  { href: "/admin/finance/contacts?type=customer", label: "Customers & Suppliers" },
  { href: "/admin/finance/accounts", label: "Bank & Cash" },
  { href: "/admin/finance/bank", label: "Reconcile" },
  { href: "/admin/finance/cashflow", label: "Cash flow" },
  { href: "/admin/finance/vat", label: "VAT return" },
  { href: "/admin/finance/reports", label: "Reports" },
  { href: "/admin/finance/audit", label: "Audit trail" },
  { href: "/admin/finance/settings", label: "Settings" },
];

export default function FinanceNav() {
  const path = usePathname();
  const params = useSearchParams();
  const isActive = (href: string) => {
    const [p, q] = href.split("?");
    if (p === "/admin/finance") return path === p;
    if (!path.startsWith(p)) return false;
    if (p === "/admin/finance/invoices" && q) return (params.get("kind") ?? "invoice") === new URLSearchParams(q).get("kind");
    return true;
  };
  return (
    <nav className="finance-nav" aria-label="Finance">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={isActive(t.href) ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
