"use client";

import { fileVatReturnAction, initEtimsAction, saveEtimsAction } from "@/app/admin/compliance-actions";
import { formatKes } from "@/lib/money";
import { FormMessage, SubmitButton, useAdminForm } from "./FormBits";

type EtimsInput = {
  mode: string;
  unit: string;
  baseUrl: string;
  salesPath: string;
  initPath: string;
  tin: string;
  bhfId: string;
  deviceSerial: string;
  hasKey: boolean;
  pricesIncludeVat: boolean;
  defaultItemClass: string;
  defaultPkgUnit: string;
  defaultQtyUnit: string;
  initialisedAt: string;
};

export function EtimsSettingsForm({ etims, missing }: { etims: EtimsInput; missing: string[] }) {
  const { state, pending, onSubmit } = useAdminForm(saveEtimsAction);
  const init = useAdminForm(initEtimsAction);
  return (
    <div className="panel" id="etims">
      <h2>KRA eTIMS connection</h2>
      <p className="muted small">
        Sends issued invoices and credit notes straight to KRA. KRA gives the API address and device details when the company&apos;s eTIMS integration (OSCU or VSCU) is
        approved. Test in <strong>sandbox</strong> first. While the connection is off, nothing is sent and invoices work as before.
      </p>
      <p className="small">
        Status:{" "}
        {missing.length === 0 ? (
          <span className="badge live">Ready ({etims.mode})</span>
        ) : (
          <>
            <span className="badge muted">Not connected</span> <span className="muted">Missing: {missing.join(", ")}.</span>
          </>
        )}
      </p>
      <form onSubmit={onSubmit} className="admin-form">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="e-mode">Connection</label>
            <select id="e-mode" name="mode" defaultValue={etims.mode}>
              <option value="off">Off (nothing is sent)</option>
              <option value="sandbox">Sandbox (KRA test system)</option>
              <option value="production">Production (live)</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="e-unit">Integration type</label>
            <select id="e-unit" name="unit" defaultValue={etims.unit}>
              <option value="OSCU">OSCU (online)</option>
              <option value="VSCU">VSCU (virtual, on your own server)</option>
            </select>
          </div>
          <div className="field full">
            <label htmlFor="e-url">API address (from KRA)</label>
            <input id="e-url" name="baseUrl" defaultValue={etims.baseUrl} placeholder="https://…" />
          </div>
          <div className="field">
            <label htmlFor="e-tin">Company KRA PIN</label>
            <input id="e-tin" name="tin" defaultValue={etims.tin} placeholder="P051234567X" />
          </div>
          <div className="field">
            <label htmlFor="e-bhf">Branch ID</label>
            <input id="e-bhf" name="bhfId" defaultValue={etims.bhfId} placeholder="00" />
          </div>
          <div className="field">
            <label htmlFor="e-serial">Device serial number</label>
            <input id="e-serial" name="deviceSerial" defaultValue={etims.deviceSerial} placeholder="From KRA" />
          </div>
          <div className="field">
            <label htmlFor="e-key">Communication key</label>
            <input id="e-key" name="cmcKey" type="password" autoComplete="off" placeholder={etims.hasKey ? "Saved (leave empty to keep)" : "Filled in by “Initialise device”"} />
            {etims.hasKey && (
              <label className="check small">
                <input type="checkbox" name="clearKey" /> Remove the saved key
              </label>
            )}
          </div>
          <div className="field full">
            <label className="check">
              <input type="checkbox" name="pricesIncludeVat" defaultChecked={etims.pricesIncludeVat} /> Send prices including VAT (KRA&apos;s usual format)
            </label>
          </div>
        </div>
        <details className="kra-codes">
          <summary>Advanced: API paths and default codes</summary>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="e-sales">Sales path</label>
              <input id="e-sales" name="salesPath" defaultValue={etims.salesPath} />
            </div>
            <div className="field">
              <label htmlFor="e-init">Device initialisation path</label>
              <input id="e-init" name="initPath" defaultValue={etims.initPath} />
            </div>
            <div className="field">
              <label htmlFor="e-cls">Default item classification code</label>
              <input id="e-cls" name="defaultItemClass" defaultValue={etims.defaultItemClass} placeholder="Used for custom lines" />
            </div>
            <div className="field">
              <label htmlFor="e-qty">Default quantity unit</label>
              <input id="e-qty" name="defaultQtyUnit" defaultValue={etims.defaultQtyUnit} />
            </div>
            <div className="field">
              <label htmlFor="e-pkg">Default packaging unit</label>
              <input id="e-pkg" name="defaultPkgUnit" defaultValue={etims.defaultPkgUnit} />
            </div>
          </div>
        </details>
        <FormMessage state={state} />
        <SubmitButton pending={pending}>Save eTIMS settings</SubmitButton>
      </form>
      <form onSubmit={init.onSubmit} className="admin-form etims-init">
        <p className="muted small">
          After saving the address, PIN, branch and device serial, initialise the device once. KRA answers with the communication key, which is saved automatically.
          {etims.initialisedAt && ` Last initialised ${new Date(etims.initialisedAt).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })}.`}
        </p>
        <FormMessage state={init.state} />
        <SubmitButton pending={init.pending} pendingLabel="Contacting KRA…" className="btn btn-outline">
          Initialise device
        </SubmitButton>
      </form>
    </div>
  );
}

export function VatFileForm({ period, today, net, suggestedCredit }: { period: string; today: string; net: number; suggestedCredit: number }) {
  const { state, pending, onSubmit } = useAdminForm(fileVatReturnAction);
  return (
    <form onSubmit={onSubmit} className="admin-form">
      <input type="hidden" name="period" value={period} />
      <div className="field">
        <label htmlFor="v-ack">KRA acknowledgement number</label>
        <input id="v-ack" name="acknowledgement" placeholder="From the iTax receipt" />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="v-date">Filed on</label>
          <input id="v-date" name="filed_on" type="date" defaultValue={today} />
        </div>
        <div className="field">
          <label htmlFor="v-bf">Credit brought forward</label>
          <input id="v-bf" name="credit_brought_forward" type="number" min="0" step="0.01" defaultValue={suggestedCredit || ""} placeholder="0.00" />
        </div>
      </div>
      <label className="check">
        <input type="checkbox" name="lock" defaultChecked /> Close the books for this month
      </label>
      <p className="muted small">VAT payable before any credit brought forward: {formatKes(net)}.</p>
      <FormMessage state={state} />
      <SubmitButton pending={pending}>Record as filed</SubmitButton>
    </form>
  );
}
