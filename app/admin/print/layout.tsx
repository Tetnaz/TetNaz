import { requireFinance } from "@/lib/admin/auth";
import PrintBar from "./PrintBar";

export const dynamic = "force-dynamic";

// Clean pages for printing or "Save as PDF", without the admin menu.
export default async function PrintLayout({ children }: { children: React.ReactNode }) {
  await requireFinance();
  return (
    <div className="print-page">
      <PrintBar />
      <div className="print-sheet">{children}</div>
    </div>
  );
}
