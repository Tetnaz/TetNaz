// Reading bank and M-Pesa statements saved as CSV. Used in the browser (preview
// and column choice) and on the server (to check the rows again before saving).
// Works with the usual Kenyan formats: M-Pesa business portal exports ("Completion
// Time", "Paid In", "Withdrawn"), and bank exports with Debit/Credit or a signed
// Amount column. Dates are read day-first (18/11/2026), as used in Kenya.

export type ColumnMap = { date: number; description: number; reference: number; amount: number; moneyIn: number; moneyOut: number; balance: number };
export type StatementRow = { date: string; description: string; reference: string; amount: number; balance: number | null };

/** Splits CSV text into rows, handling quoted fields, commas, semicolons and line breaks in quotes. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell.trim());
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some((x) => x !== "")) rows.push(row);
  return rows;
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n: number) => String(n).padStart(2, "0");
const valid = (y: number, m: number, d: number) => y > 1990 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Reads a statement date into YYYY-MM-DD, or null. Day-first for numeric dates. */
export function parseDate(raw: string): string | null {
  const s = raw.trim().replace(/\s+\d{1,2}:\d{2}(:\d{2})?(\s*[AP]M)?$/i, "").trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]) ? `${m[1]}-${pad(+m[2])}-${pad(+m[3])}` : null;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return valid(y, +m[2], +m[1]) ? `${y}-${pad(+m[2])}-${pad(+m[1])}` : null;
  }
  m = s.match(/^(\d{1,2})[-\s/]?([A-Za-z]{3,9})[-\s/,]*(\d{2,4})$/);
  if (m) {
    const mon = MONTHS[m[2].toLowerCase().slice(0, m[2].toLowerCase().startsWith("sept") ? 4 : 3)];
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return mon && valid(y, mon, +m[1]) ? `${y}-${pad(mon)}-${pad(+m[1])}` : null;
  }
  m = s.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m) {
    const mon = MONTHS[m[1].toLowerCase().slice(0, 3)];
    return mon && valid(+m[3], mon, +m[2]) ? `${m[3]}-${pad(mon)}-${pad(+m[2])}` : null;
  }
  return null;
}

/** Reads an amount: "1,234.50", "KES 1,234.50", "(1,234.50)", "1,234.50 Dr", "-1234.5". Empty → null. */
export function parseAmount(raw: string): number | null {
  let s = raw.trim();
  if (!s || s === "-" || s === "—") return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  if (/\bdr\.?$/i.test(s)) {
    neg = true;
    s = s.replace(/\bdr\.?$/i, "");
  }
  s = s.replace(/\bcr\.?$/i, "").replace(/(KES|KSH|Ksh|KSh|Kshs)\.?/gi, "").replace(/[\s,]/g, "");
  if (s.startsWith("-")) {
    neg = !neg;
    s = s.slice(1);
  }
  if (s.startsWith("+")) s = s.slice(1);
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.round(Number(s) * 100) / 100;
  return neg ? -n : n;
}

const find = (headers: string[], words: RegExp) => headers.findIndex((h) => words.test(h.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim()));

/** Finds the header row (first row with a date-like and an amount-like heading) and guesses the columns. */
export function detectColumns(rows: string[][]): { headerRow: number; map: ColumnMap } {
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const h = rows[i];
    const date = find(h, /^(transaction |txn |value |posting |trans |book |completion )?(date|time)( time)?$|^date|completion time|tran date/);
    const moneyIn = find(h, /^(paid in|credit|credits|money in|deposit|deposits|credit amount|receipts?|cr|amount in)$/);
    const moneyOut = find(h, /^(withdrawn|withdrawal|withdrawals|debit|debits|money out|debit amount|payments?|dr|amount out)$/);
    const amount = find(h, /^(amount|transaction amount|amount kes|amt|txn amount)$/);
    if (date >= 0 && (amount >= 0 || moneyIn >= 0 || moneyOut >= 0)) {
      return {
        headerRow: i,
        map: {
          date,
          description: find(h, /^(details|description|narration|narrative|particulars|transaction details|remarks|other party info|transaction description)$/),
          reference: find(h, /^(receipt no|receipt|reference|ref|ref no|reference no|cheque no|transaction id|transaction ref|bank reference|tran id|document no)$/),
          amount,
          moneyIn,
          moneyOut,
          balance: find(h, /^(balance|running balance|closing balance|book balance|available balance)$/),
        },
      };
    }
  }
  return { headerRow: 0, map: { date: 0, description: 1, reference: -1, amount: 2, moneyIn: -1, moneyOut: -1, balance: -1 } };
}

/** Turns the rows under the header into statement lines. Rows without a valid date or amount are skipped. */
export function toStatementRows(rows: string[][], headerRow: number, map: ColumnMap) {
  const out: StatementRow[] = [];
  let skipped = 0;
  for (const r of rows.slice(headerRow + 1)) {
    const date = map.date >= 0 ? parseDate(r[map.date] ?? "") : null;
    let amount: number | null = null;
    if (map.moneyIn >= 0 || map.moneyOut >= 0) {
      const inV = map.moneyIn >= 0 ? parseAmount(r[map.moneyIn] ?? "") : null;
      const outV = map.moneyOut >= 0 ? parseAmount(r[map.moneyOut] ?? "") : null;
      // M-Pesa shows withdrawals as negative numbers in "Withdrawn"; banks show them positive in "Debit".
      if (outV) amount = -Math.abs(outV);
      else if (inV) amount = inV;
    }
    if (amount === null && map.amount >= 0) amount = parseAmount(r[map.amount] ?? "");
    if (!date || !amount) {
      skipped++;
      continue;
    }
    out.push({
      date,
      description: (map.description >= 0 ? r[map.description] ?? "" : "").slice(0, 300),
      reference: (map.reference >= 0 ? r[map.reference] ?? "" : "").slice(0, 80),
      amount,
      balance: map.balance >= 0 ? parseAmount(r[map.balance] ?? "") : null,
    });
  }
  return { rows: out, skipped };
}

/** Invoice numbers mentioned in a statement line (M-Pesa "Account no." usually holds it). */
export const invoiceNumbersIn = (text: string) => [...text.toUpperCase().matchAll(/INV[-\s]?(\d{4})[-\s]?(\d{1,5})/g)].map((m) => `INV-${m[1]}-${m[2].padStart(4, "0")}`);
