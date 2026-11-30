import { BillingForm } from "@/components/admin/FinanceForms";
import { EtimsSettingsForm } from "@/components/admin/ComplianceForms";
import { requireFinance } from "@/lib/admin/auth";
import { etimsMissing, getEtimsSettings } from "@/lib/etims";
import { getBilling } from "@/lib/finance";

export const metadata = { title: "Finance settings" };

export default async function FinanceSettings() {
  const [admin, billing, etims] = await Promise.all([requireFinance(), getBilling(), getEtimsSettings()]);
  // The communication key never leaves the server.
  const { cmcKey, ...rest } = etims;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Finance settings</h1>
          <p>Printed on quotations, invoices and receipts, plus the KRA eTIMS connection.</p>
        </div>
      </header>
      <BillingForm billing={billing} isOwner={admin.role === "owner"} />
      <EtimsSettingsForm etims={{ ...rest, tin: rest.tin || billing.kraPin, hasKey: Boolean(cmcKey) }} missing={etimsMissing(etims)} />
    </>
  );
}
