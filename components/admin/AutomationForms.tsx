"use client";

import { useMemo, useState } from "react";
import { emailDocAction, importStatementAction, saveRecurringAction, saveRuleAction } from "@/app/admin/automation-actions";
import { formatKes } from "@/lib/money";
import { detectColumns, parseCsv, toStatementRows, type ColumnMap } from "@/lib/statement";
import { FormMessage, SubmitButton, useAdminForm } from "./FormBits";

type Option = { id: string; name: string };

// --- statement import ---------------------------------------------------------------------------

const FIELDS: [keyof ColumnMap, string][] = [
  ["date", "Date *"],
  ["description", "Description"],
  ["reference", "Reference"],
  ["moneyIn", "Money in"],
  ["moneyOut", "Money out"],
  ["amount", "Amount (+/−)"],
  ["balance", "Balance"],
];

export function StatementImport({ accountId, accountName }: { accountId: string; accountName: string }) {
  const { state, pending, onSubmit } = useAdminForm(importStatementAction);
  const [file, setFile] = useState("");
  const [rows, setRows] = useState<string[][]>([]);
  const [headerRow, setHeaderRow] = useState(0);
  const [map, setMap] = useState<ColumnMap | null>(null);
  const [error, setError] = useState("");

  const read = async (f: File | undefined) => {
    setError("");
    setRows([]);
    setMap(null);
    if (!f) return;
    setFile(f.name);
    if (/\.(xlsx?|pdf)$/i.test(f.name)) {
      setError("Please save the statement as CSV first (in Excel: File → Save As → CSV). PDF statements can't be read.");
      return;
    }
    const parsed = parseCsv(await f.text());
    if (parsed.length < 2) {
      setError("This file has no rows.");
      return;
    }
    const d = detectColumns(parsed);
    setRows(parsed);
    setHeaderRow(d.headerRow);
    setMap(d.map);
  };

  const result = useMemo(() => (map ? toStatementRows(rows, headerRow, map) : null), [rows, headerRow, map]);
  const header = rows[headerRow] ?? [];
  const totalIn = result?.rows.filter((r) => r.amount > 0).reduce((n, r) => n + r.amount, 0) ?? 0;
  const totalOut = result?.rows.filter((r) => r.amount < 0).reduce((n, r) => n + r.amount, 0) ?? 0;

  return (
    <form onSubmit={onSubmit} className="admin-form statement-import">
      <input type="hidden" name="account_id" value={accountId} />
      <input type="hidden" name="file_name" value={file} />
      <input type="hidden" name="rows" value={JSON.stringify(result?.rows ?? [])} />
      <div className="field">
        <label htmlFor="st-file">Statement file (CSV) for {accountName}</label>
        <input id="st-file" type="file" accept=".csv,text/csv,.txt" onChange={(e) => read(e.target.files?.[0])} />
        <small>From your bank&apos;s online banking or the M-Pesa business portal (Org portal → statements → export as CSV). Lines already imported are skipped.</small>
      </div>
      {error && <div className="form-status err">{error}</div>}
      {map && result && (
        <>
          <div className="field">
            <label htmlFor="st-header">Header row</label>
            <select id="st-header" value={headerRow} onChange={(e) => setHeaderRow(Number(e.target.value))}>
              {rows.slice(0, 30).map((r, i) => (
                <option key={i} value={i}>
                  Row {i + 1}: {r.join(" | ").slice(0, 80)}
                </option>
              ))}
            </select>
          </div>
          <div className="column-map">
            {FIELDS.map(([k, label]) => (
              <div className="field" key={k}>
                <label htmlFor={`st-${k}`}>{label}</label>
                <select id={`st-${k}`} value={map[k]} onChange={(e) => setMap({ ...map, [k]: Number(e.target.value) })}>
                  <option value={-1}>—</option>
                  {header.map((h, i) => (
                    <option key={i} value={i}>
                      {h || `Column ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <p className="small">
            <strong>{result.rows.length}</strong> lines read · money in {formatKes(totalIn)} · money out {formatKes(Math.abs(totalOut))}
            {result.skipped > 0 && <span className="muted"> · {result.skipped} rows without a date or amount skipped</span>}
          </p>
          {result.rows.length > 0 && (
            <div className="table-wrap">
              <table className="admin-table compact">
                <thead>
                  <tr>
                    <th>First lines</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.slice(0, 6).map((r, i) => (
                    <tr key={i}>
                      <td>
                        {r.description || "—"}
                        <small>
                          {r.date}
                          {r.reference && ` · ${r.reference}`}
                        </small>
                      </td>
                      <td className={`num ${r.amount < 0 ? "neg" : "pos"}`}>{formatKes(r.amount, false)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <FormMessage state={state} />
          <SubmitButton pending={pending} pendingLabel="Importing…">
            Import {result.rows.length} lines
          </SubmitButton>
        </>
      )}
      {!map && <FormMessage state={state} />}
    </form>
  );
}

// --- rules ---------------------------------------------------------------------------------

type RuleInput = { id?: string; name?: string; match_text?: string; direction?: string; category?: string; supplier_id?: string | null; has_vat?: boolean; description?: string };

export function RuleForm({ rule, categories, suppliers }: { rule?: RuleInput; categories: string[]; suppliers: Option[] }) {
  const { state, pending, onSubmit } = useAdminForm(saveRuleAction);
  return (
    <form onSubmit={onSubmit} className="admin-form">
      {rule?.id && <input type="hidden" name="id" value={rule.id} />}
      <div className="field">
        <label htmlFor="r-match">When the description contains *</label>
        <input id="r-match" name="match_text" required defaultValue={rule?.match_text} placeholder="e.g. kplc   (use | for “or”: safaricom|airtel)" />
      </div>
      <div className="field">
        <label htmlFor="r-dir">For</label>
        <select id="r-dir" name="direction" defaultValue={rule?.direction ?? "out"}>
          <option value="out">Money out</option>
          <option value="any">Money in or out</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="r-cat">Record as *</label>
        <select id="r-cat" name="category" required defaultValue={rule?.category ?? ""}>
          <option value="" disabled>
            Choose a category…
          </option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="r-sup">Supplier</label>
        <select id="r-sup" name="supplier_id" defaultValue={rule?.supplier_id ?? ""}>
          <option value="">— None —</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="r-desc">Description for the expense</label>
        <input id="r-desc" name="description" defaultValue={rule?.description} placeholder="Optional, e.g. Electricity tokens" />
      </div>
      <label className="check">
        <input type="checkbox" name="has_vat" defaultChecked={rule?.has_vat} /> Amount includes 16% VAT
      </label>
      <div className="field">
        <label htmlFor="r-name">Rule name</label>
        <input id="r-name" name="name" defaultValue={rule?.name} placeholder="Optional" />
      </div>
      <FormMessage state={state} />
      <SubmitButton pending={pending}>{rule?.id ? "Save rule" : "Add rule"}</SubmitButton>
    </form>
  );
}

// --- recurring ---------------------------------------------------------------------------------

export function RecurringForm({
  kind,
  sourceType,
  sourceId,
  recurring,
  defaultName,
  defaultNext,
  modes,
  frequencies,
  accounts = [],
  defaultAccount,
}: {
  kind: "invoice" | "expense";
  sourceType?: "invoice" | "expense";
  sourceId?: string;
  recurring?: { id: string; name: string; frequency: string; next_date: string; end_date: string | null; mode: string; active: boolean };
  defaultName: string;
  defaultNext: string;
  modes: [string, string][];
  frequencies: Record<string, string>;
  accounts?: Option[];
  defaultAccount?: string | null;
}) {
  const { state, pending, onSubmit } = useAdminForm(saveRecurringAction);
  const [mode, setMode] = useState(recurring?.mode ?? modes[0][0]);
  return (
    <form onSubmit={onSubmit} className="admin-form">
      {recurring && <input type="hidden" name="id" value={recurring.id} />}
      {sourceType && <input type="hidden" name="source_type" value={sourceType} />}
      {sourceId && <input type="hidden" name="source_id" value={sourceId} />}
      <div className="field">
        <label htmlFor="rc-name">Name</label>
        <input id="rc-name" name="name" defaultValue={recurring?.name ?? defaultName} maxLength={100} />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="rc-freq">How often *</label>
          <select id="rc-freq" name="frequency" defaultValue={recurring?.frequency ?? "monthly"}>
            {Object.entries(frequencies).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="rc-next">Next one on *</label>
          <input id="rc-next" name="next_date" type="date" required defaultValue={recurring?.next_date ?? defaultNext} />
        </div>
        <div className="field">
          <label htmlFor="rc-end">Stop after</label>
          <input id="rc-end" name="end_date" type="date" defaultValue={recurring?.end_date ?? ""} />
          <small>Leave empty to continue until you stop it.</small>
        </div>
      </div>
      <div className="field">
        <span className="label">Each time</span>
        {modes.map(([k, v]) => (
          <label className="check" key={k}>
            <input type="radio" name="mode" value={k} checked={mode === k} onChange={() => setMode(k)} /> {v}
          </label>
        ))}
      </div>
      {kind === "expense" && mode === "paid" && !recurring && (
        <div className="field">
          <label htmlFor="rc-acc">Paid from</label>
          <select id="rc-acc" name="account_id" defaultValue={defaultAccount ?? accounts[0]?.id ?? ""}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {recurring && (
        <label className="check">
          <input type="checkbox" name="active" defaultChecked={recurring.active} /> Active
        </label>
      )}
      <FormMessage state={state} />
      <SubmitButton pending={pending}>{recurring ? "Save" : "Start repeating"}</SubmitButton>
    </form>
  );
}

// --- email ---------------------------------------------------------------------------------

export function EmailDocForm({ id, defaultTo, reminder = false, label }: { id: string; defaultTo: string; reminder?: boolean; label: string }) {
  const { state, pending, onSubmit } = useAdminForm(emailDocAction);
  return (
    <form onSubmit={onSubmit} className="admin-form">
      <input type="hidden" name="id" value={id} />
      {reminder && <input type="hidden" name="reminder" value="1" />}
      <div className="field">
        <label htmlFor={`em-to-${reminder ? "r" : "d"}`}>To</label>
        <input id={`em-to-${reminder ? "r" : "d"}`} name="to" defaultValue={defaultTo} placeholder="name@hospital.co.ke (separate several with commas)" required />
      </div>
      <div className="field">
        <label htmlFor={`em-msg-${reminder ? "r" : "d"}`}>Message (optional)</label>
        <textarea id={`em-msg-${reminder ? "r" : "d"}`} name="message" rows={2} />
      </div>
      <FormMessage state={state} />
      <SubmitButton pending={pending} pendingLabel="Sending…" className={reminder ? "btn btn-outline btn-sm" : "btn btn-primary btn-sm"}>
        {label}
      </SubmitButton>
    </form>
  );
}
