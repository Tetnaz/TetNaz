// Embeds db/setup.sql into lib/schema-sql.ts so the server can apply it without
// reading files at runtime. Runs automatically before `pnpm build` and `pnpm dev`.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const sql = readFileSync(new URL("../db/setup.sql", import.meta.url), "utf8");
if (sql.includes("`") || sql.includes("${")) throw new Error("db/setup.sql must not contain backticks or ${");
const hash = createHash("sha256").update(sql).digest("hex").slice(0, 16);
const out = `// Generated from db/setup.sql by scripts/gen-schema.mjs. Do not edit by hand.\nexport const SCHEMA_VERSION = "${hash}";\nexport const SCHEMA_SQL = String.raw\`${sql}\`;\n`;
writeFileSync(new URL("../lib/schema-sql.ts", import.meta.url), out);
console.log(`schema ${hash}`);
