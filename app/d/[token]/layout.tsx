import type { Metadata } from "next";
import "../../admin/admin.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { robots: { index: false, follow: false } };

// Customer view of a quotation, invoice or credit note, opened from the link in the email.
export default function DocLayout({ children }: { children: React.ReactNode }) {
  return <div className="admin-root print-page">{children}</div>;
}
