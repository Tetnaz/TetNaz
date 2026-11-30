import { requireFinance } from "@/lib/admin/auth";
import { runDueRecurring } from "@/lib/recurring";
import FinanceNav from "./FinanceNav";

export default async function FinanceLayout({ children }: { children: React.ReactNode }) {
  await requireFinance();
  // Catch up on recurring invoices / bills in case the daily job hasn't run yet.
  await runDueRecurring().catch(() => {});
  return (
    <>
      <FinanceNav />
      {children}
    </>
  );
}
