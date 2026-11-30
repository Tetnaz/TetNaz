import Link from "next/link";
import { AUDIT_ENTITIES, getAudit } from "@/lib/audit";
import { period } from "@/lib/finance";

export const metadata = { title: "Audit trail" };

type Props = { searchParams: Promise<{ area?: string; who?: string; from?: string; to?: string }> };

export default async function AuditPage({ searchParams }: Props) {
  const p = await searchParams;
  const range = period(p.from || p.to ? "custom" : "this-year", p.from, p.to);
  const area = p.area && AUDIT_ENTITIES[p.area] ? p.area : undefined;
  let missing = false;
  const entries = await getAudit({ entity: area, from: range.from, to: range.to, limit: 500 }).catch(() => {
    missing = true;
    return [];
  });
  const who = (p.who ?? "").trim().toLowerCase();
  const list = who ? entries.filter((e) => e.actor.toLowerCase().includes(who)) : entries;
  const people = [...new Set(entries.map((e) => e.actor))].sort();

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Audit trail</h1>
          <p>Every change in Finance and Inventory: who did it and when. Entries can&apos;t be edited or deleted from the admin.</p>
        </div>
        <a href={`/admin/finance-export/audit?from=${range.from}&to=${range.to}`} className="btn btn-outline">
          Download CSV
        </a>
      </header>
      {missing && <div className="form-status err">The database is still being updated. Reload in a moment to start recording the audit trail.</div>}
      <form className="admin-search date-range audit-filters">
        <select name="area" defaultValue={area ?? ""} aria-label="Area">
          <option value="">All areas</option>
          {Object.entries(AUDIT_ENTITIES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select name="who" defaultValue={p.who ?? ""} aria-label="Who">
          <option value="">Everyone</option>
          {people.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
        <input type="date" name="from" defaultValue={range.from} aria-label="From" />
        <input type="date" name="to" defaultValue={range.to} aria-label="To" />
        <button type="submit" className="btn btn-outline btn-sm">
          Filter
        </button>
      </form>
      <div className="table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>What</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  Nothing recorded for this filter.
                </td>
              </tr>
            )}
            {list.map((e) => {
              const docLink = ["invoice", "quote", "credit_note", "etims", "payment"].includes(e.entity) && /^[0-9a-f-]{36}$/.test(e.entity_id);
              return (
                <tr key={e.id}>
                  <td>{new Date(e.at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                  <td>{e.actor}</td>
                  <td>
                    <span className="row-title">{e.action}</span>
                    <small>{AUDIT_ENTITIES[e.entity] ?? e.entity}</small>
                  </td>
                  <td>
                    {docLink ? <Link href={`/admin/finance/invoices/${e.entity_id}`}>{e.summary || "Open"}</Link> : e.entity === "inventory" && /^[0-9a-f-]{36}$/.test(e.entity_id) ? <Link href={`/admin/inventory/${e.entity_id}`}>{e.summary || "Open"}</Link> : e.summary}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
