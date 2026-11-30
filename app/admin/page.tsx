import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { dbConfigured, listQuotes, quoteCounts } from "@/lib/db";
import { quoteStatuses, type QuoteStatus } from "@/lib/content";
import { saveQuote } from "./actions";

export const metadata: Metadata = { title: "Quote requests", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ status?: string }> };

export default async function AdminPage({ searchParams }: Props) {
  await connection();
  const { status: s } = await searchParams;
  const status = quoteStatuses.includes(s as QuoteStatus) ? (s as QuoteStatus) : undefined;

  if (!dbConfigured) {
    return (
      <section className="section admin">
        <div className="container">
          <h1>Quote requests</h1>
          <p className="section__sub">The database isn&apos;t connected. Add DATABASE_URL in Vercel (the Neon integration sets it automatically) and redeploy.</p>
        </div>
      </section>
    );
  }

  const [quotes, counts] = await Promise.all([listQuotes(status), quoteCounts()]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const fmt = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" });

  return (
    <section className="section admin">
      <div className="container">
        <h1>Quote requests</h1>
        <div className="filters">
          <Link className={`chip ${!status ? "is-active" : ""}`} href="/admin">All ({total})</Link>
          {quoteStatuses.map((q) => (
            <Link key={q} className={`chip ${status === q ? "is-active" : ""}`} href={`/admin?status=${q}`}>
              {q} ({counts[q] ?? 0})
            </Link>
          ))}
        </div>

        {quotes.length === 0 ? (
          <p className="section__sub">No quote requests yet.</p>
        ) : (
          <ul className="admin__list">
            {quotes.map((q) => {
              const ref = `TG-${String(q.id).padStart(4, "0")}`;
              const digits = q.phone.replace(/\D/g, "").replace(/^0/, "254");
              return (
                <li key={q.id} className="admin__item">
                  <div className="admin__head">
                    <div>
                      <strong>{q.name}</strong> <span className={`badge badge--${q.status}`}>{q.status}</span>
                      <div className="admin__meta">
                        {ref} · {fmt.format(new Date(q.created_at))} · {q.service}
                        {q.quantity && ` · ${q.quantity}`}
                        {q.needed_by && ` · needed by ${String(q.needed_by).slice(0, 10)}`}
                      </div>
                    </div>
                    <div className="admin__contact">
                      <a href={`tel:${q.phone}`}>{q.phone}</a>
                      <a href={`https://wa.me/${digits}?text=${encodeURIComponent(`Hi ${q.name}, this is Tetnaz Grafix about your quote request ${ref}.`)}`} target="_blank" rel="noopener">WhatsApp</a>
                      {q.email && <a href={`mailto:${q.email}?subject=Your quote ${ref}`}>{q.email}</a>}
                    </div>
                  </div>
                  {q.details && <p className="admin__details">{q.details}</p>}
                  <form action={saveQuote} className="admin__form">
                    <input type="hidden" name="id" value={q.id} />
                    <select name="status" defaultValue={q.status} aria-label="Status">
                      {quoteStatuses.map((st) => (
                        <option key={st}>{st}</option>
                      ))}
                    </select>
                    <input name="notes" defaultValue={q.notes ?? ""} placeholder="Internal notes" aria-label="Notes" />
                    <button className="btn btn--primary btn--sm" type="submit">Save</button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
