import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { QuoteStatus } from "./content";

// Vercel's Neon integration sets DATABASE_URL (and POSTGRES_URL on older setups).
const connectionString = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;

export const dbConfigured = Boolean(connectionString);

let client: NeonQueryFunction<false, false> | null = null;
let schemaReady: Promise<void> | null = null;

function sql() {
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  client ??= neon(connectionString);
  return client;
}

// Creates the table on first use so a fresh Neon database works without a manual migration.
function ensureSchema() {
  schemaReady ??= (async () => {
    const q = sql();
    await q`CREATE TABLE IF NOT EXISTS quote_requests (
      id          BIGSERIAL PRIMARY KEY,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      name        TEXT        NOT NULL,
      phone       TEXT        NOT NULL,
      email       TEXT,
      service     TEXT        NOT NULL,
      quantity    TEXT,
      needed_by   DATE,
      details     TEXT,
      source_page TEXT,
      status      TEXT        NOT NULL DEFAULT 'new'
                  CHECK (status IN ('new', 'contacted', 'quoted', 'won', 'lost')),
      notes       TEXT
    )`;
    await q`CREATE INDEX IF NOT EXISTS quote_requests_created_at_idx ON quote_requests (created_at DESC)`;
    await q`CREATE INDEX IF NOT EXISTS quote_requests_status_idx ON quote_requests (status)`;
  })().catch((err) => {
    schemaReady = null; // retry on the next request
    throw err;
  });
  return schemaReady;
}

export type QuoteInput = {
  name: string;
  phone: string;
  email: string | null;
  service: string;
  quantity: string | null;
  neededBy: string | null;
  details: string | null;
  sourcePage: string | null;
};

export type QuoteRow = {
  id: string;
  created_at: string;
  name: string;
  phone: string;
  email: string | null;
  service: string;
  quantity: string | null;
  needed_by: string | null;
  details: string | null;
  source_page: string | null;
  status: QuoteStatus;
  notes: string | null;
};

export async function insertQuote(q: QuoteInput): Promise<string> {
  await ensureSchema();
  const rows = await sql()`
    INSERT INTO quote_requests (name, phone, email, service, quantity, needed_by, details, source_page)
    VALUES (${q.name}, ${q.phone}, ${q.email}, ${q.service}, ${q.quantity}, ${q.neededBy}, ${q.details}, ${q.sourcePage})
    RETURNING id`;
  return String(rows[0].id);
}

export async function listQuotes(status?: QuoteStatus): Promise<QuoteRow[]> {
  await ensureSchema();
  const rows = status
    ? await sql()`SELECT * FROM quote_requests WHERE status = ${status} ORDER BY created_at DESC LIMIT 500`
    : await sql()`SELECT * FROM quote_requests ORDER BY created_at DESC LIMIT 500`;
  return rows as QuoteRow[];
}

export async function quoteCounts(): Promise<Record<string, number>> {
  await ensureSchema();
  const rows = await sql()`SELECT status, count(*)::int AS n FROM quote_requests GROUP BY status`;
  return Object.fromEntries(rows.map((r) => [r.status as string, r.n as number]));
}

export async function updateQuote(id: string, status: QuoteStatus, notes: string | null) {
  await ensureSchema();
  await sql()`UPDATE quote_requests SET status = ${status}, notes = ${notes} WHERE id = ${id}`;
}
