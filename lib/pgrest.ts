import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { ensureSchema } from "./schema";

// Database access for the admin, finance, inventory, store and M-Pesa code.
//
// The admin and finance modules were ported from the Advanced Medical site, which
// talks to Supabase's REST API with paths such as
//   db("invoices?id=eq.123&select=*")
//   db("payments", { method: "POST", body: {...}, prefer: "return=representation" })
// This file accepts the same calls and turns them into parameterised SQL on Neon,
// so the ported code runs unchanged. Only the subset of the REST syntax that the
// code uses is supported; anything else throws instead of guessing.

const connectionString = () => process.env.DATABASE_URL ?? process.env.POSTGRES_URL;

export const dbConfigured = () => Boolean(connectionString());

/** Plain-language list of what is wrong with the database settings (names only, never values). */
export function dbProblems() {
  return dbConfigured() ? [] : ["DATABASE_URL is not set. Connect the Neon database to this project in Vercel (Storage → Neon), then redeploy."];
}

/** Server-only secret used to sign admin sessions and customer links. */
export function dbSecret() {
  return process.env.ADMIN_SESSION_SECRET || connectionString();
}

// Text values for the column types the code relies on, matching what Supabase returned:
// numbers as numbers, dates as "YYYY-MM-DD", timestamps as ISO strings.
const parsers: Record<number, (v: string) => unknown> = {
  16: (v) => v === "t",
  20: Number,
  21: Number,
  23: Number,
  700: Number,
  701: Number,
  1700: Number,
  114: (v) => JSON.parse(v),
  3802: (v) => JSON.parse(v),
  1082: (v) => v,
  1114: (v) => v.replace(" ", "T"),
  1184: (v) => v.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"),
};
export const types = { getTypeParser: (oid: number) => parsers[oid] ?? ((v: string) => v) };

/** True for a local Postgres (development and tests), which uses node-postgres instead of Neon's HTTP driver. */
export const isLocalDb = (url = connectionString() ?? "") => /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url) || url.includes("host=/");

type Runner = (text: string, params: unknown[]) => Promise<{ rows: unknown[] }>;
let runner: Runner | null = null;

async function getRunner(): Promise<Runner> {
  if (runner) return runner;
  const url = connectionString();
  if (!url) throw new Error(`Database is not configured: ${dbProblems().join(" ")}`);
  if (isLocalDb(url)) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: url, max: 5 });
    runner = (text, params) => pool.query({ text, values: params as unknown[], types } as never) as never;
  } else {
    const sql = neon(url, { fullResults: true, types } as never) as unknown as NeonQueryFunction<false, true>;
    runner = (text, params) => sql.query(text, params as never[]) as never;
  }
  return runner;
}

/** Runs a parameterised SQL statement and returns its rows. */
export async function query<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  await ensureSchema();
  const run = await getRunner();
  return (await run(text, params)).rows as T[];
}

// --- REST-style path → SQL ---------------------------------------------------------------

const IDENT = /^[a-z_][a-z0-9_]*$/;
const ident = (s: string) => {
  if (!IDENT.test(s)) throw new Error(`Invalid identifier: ${s}`);
  return `"${s}"`;
};

type Parsed = { table: string; select: string; where: string[]; order: string; limit: string; onConflict: string[]; params: unknown[] };

const decode = (s: string) => decodeURIComponent(s);

function splitList(inner: string) {
  // in.(a,b,"c,d") → ["a","b","c,d"]
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (const ch of inner) {
    if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur !== "" || inner.endsWith(",")) out.push(cur);
  return out;
}

const OPS: Record<string, string> = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "LIKE", ilike: "ILIKE" };

function condition(col: string, expr: string, params: unknown[]): string {
  let negate = false;
  if (expr.startsWith("not.")) {
    negate = true;
    expr = expr.slice(4);
  }
  const dot = expr.indexOf(".");
  if (dot < 0) throw new Error(`Unsupported filter: ${col}=${expr}`);
  const op = expr.slice(0, dot);
  const raw = expr.slice(dot + 1);
  let sqlExpr: string;
  if (op === "is") {
    const v = raw.toLowerCase();
    if (!["null", "true", "false"].includes(v)) throw new Error(`Unsupported is.${raw}`);
    sqlExpr = `${ident(col)} IS ${v.toUpperCase()}`;
  } else if (op === "in") {
    const m = raw.match(/^\((.*)\)$/s);
    if (!m) throw new Error(`Unsupported in filter: ${raw}`);
    params.push(splitList(decode(m[1])));
    sqlExpr = `${ident(col)}::text = ANY($${params.length}::text[])`;
  } else if (OPS[op]) {
    params.push(decode(raw).replace(/\*/g, op.endsWith("like") ? "%" : "*"));
    sqlExpr = `${ident(col)} ${OPS[op]} $${params.length}`;
  } else {
    throw new Error(`Unsupported filter operator: ${op}`);
  }
  return negate ? `NOT (${sqlExpr})` : sqlExpr;
}

function parse(path: string): Parsed {
  const q = path.indexOf("?");
  const table = q < 0 ? path : path.slice(0, q);
  const qs = q < 0 ? "" : path.slice(q + 1);
  const p: Parsed = { table, select: "*", where: [], order: "", limit: "", onConflict: [], params: [] };
  ident(table);
  for (const part of qs.split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    const key = decode(eq < 0 ? part : part.slice(0, eq));
    const val = eq < 0 ? "" : part.slice(eq + 1);
    if (key === "select") {
      const cols = decode(val).split(",").map((c) => c.trim()).filter(Boolean);
      p.select = cols.includes("*") ? "*" : cols.map(ident).join(", ");
    } else if (key === "order") {
      p.order = decode(val)
        .split(",")
        .map((o) => {
          const [col, dir = "asc", nulls] = o.split(".");
          const d = dir.toLowerCase() === "desc" ? "DESC" : "ASC";
          return `${ident(col)} ${d}${nulls === "nullsfirst" ? " NULLS FIRST" : nulls === "nullslast" ? " NULLS LAST" : ""}`;
        })
        .join(", ");
    } else if (key === "limit") {
      const n = Number(val);
      if (!Number.isInteger(n) || n < 0) throw new Error(`Invalid limit: ${val}`);
      p.limit = ` LIMIT ${n}`;
    } else if (key === "offset") {
      const n = Number(val);
      if (!Number.isInteger(n) || n < 0) throw new Error(`Invalid offset: ${val}`);
      p.limit += ` OFFSET ${n}`;
    } else if (key === "on_conflict") {
      p.onConflict = decode(val).split(",").map((c) => c.trim());
      p.onConflict.forEach(ident);
    } else {
      p.where.push(condition(key, val, p.params));
    }
  }
  return p;
}

const toParam = (v: unknown) => (v !== null && typeof v === "object" && !(v instanceof Date) ? JSON.stringify(v) : v);

type Options = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  /** Kept for compatibility with the ported code; responses are never cached. */
  cache?: boolean;
  prefer?: string;
};

/** Supabase-REST-compatible call: `db("table?filters", options)` or `db("rpc/fn", { body })`. */
export async function db<T = unknown>(path: string, { method = "GET", body, prefer = "" }: Options = {}): Promise<T> {
  if (path.startsWith("rpc/")) {
    const fn = path.slice(4);
    const args = Object.entries((body ?? {}) as Record<string, unknown>);
    const params = args.map(([, v]) => toParam(v));
    const call = `${ident(fn)}(${args.map(([k], i) => `${ident(k)} => $${i + 1}`).join(", ")})`;
    const rows = await query<Record<string, unknown>>(`SELECT ${call} AS result`, params);
    return rows[0]?.result as T;
  }

  const p = parse(path);
  const where = p.where.length ? ` WHERE ${p.where.join(" AND ")}` : "";
  const returning = prefer.includes("return=representation") ? " RETURNING *" : "";

  if (method === "GET") {
    const rows = await query(`SELECT ${p.select} FROM ${ident(p.table)}${where}${p.order ? ` ORDER BY ${p.order}` : ""}${p.limit}`, p.params);
    return rows as T;
  }

  if (method === "DELETE") {
    const rows = await query(`DELETE FROM ${ident(p.table)}${where}${returning}`, p.params);
    return (returning ? rows : null) as T;
  }

  if (method === "PATCH") {
    const entries = Object.entries((body ?? {}) as Record<string, unknown>).filter(([, v]) => v !== undefined);
    if (!entries.length) return (returning ? [] : null) as T;
    const params = [...p.params];
    const sets = entries.map(([k, v]) => {
      params.push(toParam(v));
      return `${ident(k)} = $${params.length}`;
    });
    // Filters were numbered from $1; shift the SET placeholders after them.
    const rows = await query(`UPDATE ${ident(p.table)} SET ${sets.join(", ")}${where}${returning}`, params);
    return (returning ? rows : null) as T;
  }

  // POST: insert one row or many, optionally upserting on a conflict target.
  const list = (Array.isArray(body) ? body : [body]).filter(Boolean) as Record<string, unknown>[];
  if (!list.length) return (returning ? [] : null) as T;
  const cols = [...new Set(list.flatMap((r) => Object.keys(r).filter((k) => r[k] !== undefined)))];
  const params: unknown[] = [];
  const values = list
    .map((r) => `(${cols.map((c) => (c in r && r[c] !== undefined ? (params.push(toParam(r[c])), `$${params.length}`) : "DEFAULT")).join(", ")})`)
    .join(", ");
  let conflict = "";
  if (prefer.includes("resolution=ignore-duplicates")) {
    conflict = ` ON CONFLICT${p.onConflict.length ? ` (${p.onConflict.map(ident).join(", ")})` : ""} DO NOTHING`;
  } else if (prefer.includes("resolution=merge-duplicates")) {
    if (!p.onConflict.length) throw new Error("merge-duplicates needs on_conflict");
    const updates = cols.filter((c) => !p.onConflict.includes(c)).map((c) => `${ident(c)} = EXCLUDED.${ident(c)}`);
    conflict = ` ON CONFLICT (${p.onConflict.map(ident).join(", ")}) ${updates.length ? `DO UPDATE SET ${updates.join(", ")}` : "DO NOTHING"}`;
  }
  const rows = await query(`INSERT INTO ${ident(p.table)} (${cols.map(ident).join(", ")}) VALUES ${values}${conflict}${returning}`, params);
  return (returning ? rows : null) as T;
}

// --- private files (expense receipts, customer artwork) --------------------------------

export const FILES_BUCKET = "files";
const MAX_FILE_BYTES = 4 * 1024 * 1024;

const safeName = (name: string, fallback: string) =>
  name
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50) || fallback;

/** Stores a file in the database and returns its path. */
export async function uploadPrivate(file: File, folder: string): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Files must be 4 MB or smaller.");
  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
  const path = `${folder}/${Date.now().toString(36)}-${safeName(file.name, "file")}.${ext}`;
  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  await query(`INSERT INTO files (path, content_type, size, data) VALUES ($1, $2, $3, decode($4, 'base64'))`, [path, file.type || "application/octet-stream", file.size, data]);
  return path;
}

/** Reads a stored file as a Response (server only). */
export async function downloadPrivate(path: string): Promise<Response> {
  const rows = await query<{ content_type: string; data: string }>(`SELECT content_type, encode(data, 'base64') AS data FROM files WHERE path = $1`, [path]);
  if (!rows[0]) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(rows[0].data, "base64"), { headers: { "Content-Type": rows[0].content_type } });
}

export async function deletePrivate(path: string) {
  if (!path) return;
  await query(`DELETE FROM files WHERE path = $1`, [path]).catch(() => {});
}
