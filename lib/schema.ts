import "server-only";
import { Pool as NeonPool } from "@neondatabase/serverless";
import { SCHEMA_SQL, SCHEMA_VERSION } from "./schema-sql";

// Applies db/setup.sql the first time the site talks to a database, and again
// whenever the schema changes. A Postgres advisory lock stops two servers that
// start at the same moment from running it twice.

let ready: Promise<void> | null = null;

export function ensureSchema() {
  ready ??= apply().catch((err) => {
    ready = null; // retry on the next request
    throw err;
  });
  return ready;
}

async function apply() {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  // A session connection is needed to run many statements at once.
  const local = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url) || url.includes("host=/");
  type Client = { query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>; release: () => void };
  const pool: { connect: () => Promise<Client>; end: () => Promise<void> } = local
    ? (new (await import("pg")).Pool({ connectionString: url, max: 1 }) as never)
    : (new NeonPool({ connectionString: url }) as never);
  const client = await pool.connect();
  try {
    const current = await client
      .query("select value->>'version' as v from public.integrations where key = 'schema'")
      .then((r) => r.rows[0]?.v as string | undefined)
      .catch(() => undefined);
    if (current === SCHEMA_VERSION) return;
    await client.query("select pg_advisory_lock(727274)");
    try {
      await client.query(SCHEMA_SQL);
      await client.query(
        "insert into public.integrations (key, value) values ('schema', $1::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()",
        [JSON.stringify({ version: SCHEMA_VERSION, applied_at: new Date().toISOString() })],
      );
    } finally {
      await client.query("select pg_advisory_unlock(727274)");
    }
  } finally {
    client.release();
    await pool.end();
  }
}
