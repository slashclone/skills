#!/usr/bin/env node
// Clean a messy spreadsheet saved as CSV: trims stray spaces, puts every date in one format,
// turns "$1,234.50" style numbers into plain numbers, unifies capitalization of repeated
// values, removes blank rows, finds duplicate rows, and can split or merge columns.
// Writes a cleaned CSV, a change log CSV (one line per change), and a JSON report.
//
// Usage: node scripts/clean-csv.mjs <messy.csv> [out-folder] [options]
//   --dates iso|us|eu        date format to write: 2026-03-05 (default), 03/05/2026, 05/03/2026
//   --day-first              when every slash date could be read either way, read 03/05 as 3 May
//   --decimal-comma          numbers use a comma for decimals (1.234,50). Default for ; files
//   --drop-duplicates        remove exact duplicate rows (keeps the first). Default: only list them
//   --key "Email"            also list rows that share this column's value (comma-separate several)
//   --keep-case              do not unify capitalization ("new york" vs "New York")
//   --keep-blank-rows        do not remove empty rows
//   --split "Full name" --into "First name,Last name" [--on " "]
//   --merge "City,State" --as "Location" [--with ", "]
// Only Node built-ins. Reads and writes local files only. Never changes the input file.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, basename, extname, join } from "node:path";

const USAGE = "Usage: node scripts/clean-csv.mjs <messy.csv> [out-folder] [--dates iso|us|eu] [--drop-duplicates] [--key Col] [--split Col --into A,B] [--merge A,B --as New]";
function fail(message) {
  console.error(`clean-csv: ${message}`);
  console.error(USAGE);
  process.exit(1);
}

// ---------- CSV reading and writing (no libraries) ----------
// Handles a byte order mark, quoted fields, doubled quotes inside quotes, commas and
// line breaks inside quotes, CRLF or LF line endings, and comma, semicolon, or tab
// delimiters (Excel in many European locales saves CSV with semicolons).

function detectDelimiter(text) {
  const counts = { ",": 0, ";": 0, "\t": 0 };
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') inQ = !inQ;
    else if (!inQ && (c === "\n" || c === "\r")) break;
    else if (!inQ && c in counts) counts[c]++;
  }
  let best = ",";
  for (const d of [";", "\t"]) if (counts[d] > counts[best]) best = d;
  return best;
}

function parseCsv(text, delimiter) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const delim = delimiter ?? detectDelimiter(text);
  const rows = [];
  let row = [];
  let field = "";
  let inQ = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQ = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"' && field.trim() === "") {
      field = "";
      inQ = true;
      i++;
    } else if (c === delim) {
      row.push(field);
      field = "";
      i++;
    } else if (c === "\r" || c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += c === "\r" && text[i + 1] === "\n" ? 2 : 1;
    } else {
      field += c;
      i++;
    }
  }
  if (inQ) throw new Error("a quoted field never closes (an opening \" has no matching closing \").");
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return { rows, delimiter: delim };
}

// Reads a CSV file into { header, records, delimiter }. Header names are trimmed;
// blank names become "Column N" and repeated names get " (2)", " (3)".
function readTable(path) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (e) {
    throw new Error(`cannot read ${path}: ${e.code === "ENOENT" ? "file not found" : e.message}`);
  }
  const { rows, delimiter } = parseCsv(text);
  while (rows.length && rows[0].every((v) => v.trim() === "")) rows.shift();
  if (!rows.length) throw new Error(`${path} is empty.`);
  const seen = new Map();
  const header = rows[0].map((h, i) => {
    let name = h.replace(/\s+/g, " ").trim() || `Column ${i + 1}`;
    const n = (seen.get(name.toLowerCase()) ?? 0) + 1;
    seen.set(name.toLowerCase(), n);
    if (n > 1) name = `${name} (${n})`;
    return name;
  });
  // Row numbers match the spreadsheet: the header is row 1, the first data row is row 2.
  const records = rows.slice(1).map((cells, i) => ({ row: i + 2, cells }));
  return { header, records, delimiter };
}

function csvField(v) {
  const s = v == null ? "" : String(v);
  return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Writes CSV with a byte order mark so Excel opens accented letters correctly.
function writeCsv(path, header, rows) {
  mkdirSync(dirname(path) || ".", { recursive: true });
  const lines = [header, ...rows].map((r) => r.map(csvField).join(","));
  writeFileSync(path, "\ufeff" + lines.join("\r\n") + "\r\n");
}

// Parses numbers the way people type them in spreadsheets: "$1,234.50", "(45)", "12%",
// "1 200", "-3.5", "45-". With decimalComma, "1.234,50" is 1234.5. Returns null if not a number.
function parseNumber(raw, decimalComma = false) {
  let s = String(raw).replace(/[\u00a0\u202f]/g, " ").trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1).trim();
  }
  if (/-$/.test(s) && !/^-/.test(s)) {
    neg = true;
    s = s.slice(0, -1).trim();
  }
  let percent = false;
  if (/%$/.test(s)) {
    percent = true;
    s = s.slice(0, -1).trim();
  }
  s = s.replace(/^(?:[$€£¥]|USD|EUR|GBP)\s*/i, "").replace(/\s*(?:[$€£¥]|USD|EUR|GBP)$/i, "");
  if (/^[-+]/.test(s)) {
    if (s[0] === "-") neg = !neg;
    s = s.slice(1).trim();
    s = s.replace(/^(?:[$€£¥])\s*/, "");
  }
  if (decimalComma) {
    if (!/^\d{1,3}(?:[. ]\d{3})*(?:,\d+)?$|^\d+(?:,\d+)?$/.test(s)) return null;
    s = s.replace(/[. ]/g, "").replace(",", ".");
  } else {
    if (!/^\d{1,3}(?:[, ]\d{3})*(?:\.\d+)?$|^\d+(?:\.\d+)?$|^\.\d+$|^\d+(?:\.\d+)?[eE][-+]?\d+$/.test(s)) return null;
    s = s.replace(/[, ]/g, "");
  }
  const value = Number(s);
  if (!Number.isFinite(value)) return null;
  return { value: neg ? -value : value, percent };
}

function fmtNumber(n, maxDecimals = 2) {
  if (n == null || !Number.isFinite(n)) return "";
  return n.toLocaleString("en-US", { maximumFractionDigits: maxDecimals });
}

// ---------- Dates as people type them ----------
// Understands 2026-03-05, 2026/03/05, 3/5/2026, 5.3.2026, 3-5-26, "Mar 5, 2026",
// "5 March 2026", "March 2026", and an optional time ("14:30" or "2:30 PM").
// Slash and dot dates are ambiguous (3/5 can be March 5 or May 3), so they come back
// with both readings and the caller decides per column.

const MONTH_NAMES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function monthFromName(s) {
  const i = MONTH_NAMES.indexOf(s.slice(0, 3).toLowerCase());
  return i < 0 ? 0 : i + 1;
}

function fullYear(y) {
  const n = Number(y);
  if (y.length === 4) return n;
  return n < 70 ? 2000 + n : 1900 + n;
}

function validYmd(y, m, d) {
  if (m < 1 || m > 12 || d < 1) return false;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= days && y >= 1900 && y <= 2200;
}

function splitTime(s) {
  const m = s.match(/^(.*?)(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?)?$/);
  if (!m || m[2] == null) return { datePart: s, time: null };
  let h = Number(m[2]);
  const ap = m[5]?.toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (h > 23 || Number(m[3]) > 59) return { datePart: s, time: null };
  return { datePart: m[1].trim(), time: `${String(h).padStart(2, "0")}:${m[3]}` };
}

// Returns null, or { kind: "exact", y, m, d, time } or { kind: "ambiguous", a: [first, second, y], time }.
function parseDateLoose(raw) {
  const s0 = String(raw).trim().replace(/\s+/g, " ");
  if (!s0 || s0.length > 40) return null;
  const { datePart: s, time } = splitTime(s0);
  let m;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return validYmd(y, mo, d) ? { kind: "exact", y, m: mo, d, time } : null;
  }
  if ((m = s.match(/^(\d{1,2})([-/.])(\d{1,2})\2(\d{2}|\d{4})$/))) {
    const a = Number(m[1]);
    const b = Number(m[3]);
    const y = fullYear(m[4]);
    const md = validYmd(y, a, b);
    const dm = validYmd(y, b, a);
    if (!md && !dm) return null;
    return { kind: "ambiguous", a, b, y, md, dm, time };
  }
  if ((m = s.match(/^([A-Za-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/))) {
    const mo = monthFromName(m[1]);
    const [d, y] = [Number(m[2]), Number(m[3])];
    return mo && validYmd(y, mo, d) ? { kind: "exact", y, m: mo, d, time } : null;
  }
  if ((m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[ -]([A-Za-z]{3,9})\.?,?[ -](\d{2}|\d{4})$/))) {
    const mo = monthFromName(m[2]);
    const [d, y] = [Number(m[1]), fullYear(m[3])];
    return mo && validYmd(y, mo, d) ? { kind: "exact", y, m: mo, d, time } : null;
  }
  if ((m = s.match(/^([A-Za-z]{3,9})\.?,? (\d{4})$/))) {
    const mo = monthFromName(m[1]);
    return mo ? { kind: "exact", y: Number(m[2]), m: mo, d: 1, time, monthOnly: true } : null;
  }
  return null;
}

// Decides for a whole column whether slash dates are month first or day first.
// Returns "md", "dm", or "conflict" plus whether the choice was a guess.
function slashOrder(parsed, dayFirstHint) {
  let mdOnly = 0;
  let dmOnly = 0;
  for (const p of parsed) {
    if (!p || p.kind !== "ambiguous") continue;
    if (p.md && !p.dm) mdOnly++;
    if (p.dm && !p.md) dmOnly++;
  }
  if (mdOnly && dmOnly) return { order: "conflict", guessed: false };
  if (mdOnly) return { order: "md", guessed: false };
  if (dmOnly) return { order: "dm", guessed: false };
  return { order: dayFirstHint ? "dm" : "md", guessed: true };
}

function resolveDate(p, order) {
  if (!p) return null;
  if (p.kind === "exact") return p;
  const [mo, d] = order === "dm" ? [p.b, p.a] : [p.a, p.b];
  return validYmd(p.y, mo, d) ? { kind: "exact", y: p.y, m: mo, d, time: p.time } : null;
}

function isoDate(p) {
  const base = `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
  return p.time ? `${base} ${p.time}` : base;
}

// ---------- Command line ----------
function parseArgs(argv, flagNames) {
  const positional = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const name = a.slice(2);
      if (flagNames.includes(name)) opts[name] = true;
      else {
        if (i + 1 >= argv.length) fail(`${a} needs a value.`);
        opts[name] = argv[++i];
      }
    } else positional.push(a);
  }
  return { positional, opts };
}

function findColumn(header, name, what = "column") {
  const exact = header.indexOf(name);
  if (exact >= 0) return exact;
  const want = name.trim().toLowerCase();
  const i = header.findIndex((h) => h.toLowerCase() === want);
  if (i >= 0) return i;
  fail(`no ${what} named "${name}". Columns are: ${header.join(", ")}`);
}

// ---------- Cleaning ----------
const { positional, opts } = parseArgs(process.argv.slice(2), ["day-first", "decimal-comma", "drop-duplicates", "keep-case", "keep-blank-rows"]);
const [inPath, outDir = "out"] = positional;
if (!inPath) fail("give the CSV file to clean. In Excel or Google Sheets use File, Save as (or Download), CSV.");
const dateStyle = opts.dates ?? "iso";
if (!["iso", "us", "eu"].includes(dateStyle)) fail(`--dates must be iso, us, or eu, not "${dateStyle}".`);
if (opts.split && !opts.into) fail('--split needs --into "New A,New B".');
if (opts.merge && !opts.as) fail('--merge needs --as "New column".');

let table;
try {
  table = readTable(inPath);
} catch (e) {
  fail(e.message);
}
const { delimiter } = table;
const header = [...table.header];
const decimalComma = Boolean(opts["decimal-comma"]) || delimiter === ";";
const changes = [];
const assumptions = [];
const log = (row, column, before, after, what) => changes.push({ row, column, before, after, what });

if (delimiter !== ",") assumptions.push(`The file uses ${delimiter === ";" ? "semicolons" : "tabs"} between values; the cleaned file uses commas.`);
if (decimalComma) assumptions.push("Numbers were read with a comma as the decimal mark (1.234,50 is 1234.5).");
for (const h of table.header) {
  if (/^Column \d+$/.test(h)) log(1, h, "", h, "named a blank column header");
  if (/ \(\d+\)$/.test(h)) log(1, h, h.replace(/ \(\d+\)$/, ""), h, "renamed a repeated column header");
}

// Ragged rows: pad short ones, keep extra cells in new "Extra" columns.
const maxCells = Math.max(header.length, ...table.records.map((r) => r.cells.length));
for (let i = header.length; i < maxCells; i++) header.push(`Extra ${i - table.header.length + 1}`);
let shortRows = 0;
for (const r of table.records) {
  if (r.cells.length > table.header.length && r.cells.slice(table.header.length).some((v) => v.trim())) {
    log(r.row, "", "", "", `row has ${r.cells.length} cells but the header has ${table.header.length}; extra cells kept in "Extra" columns`);
  }
  if (r.cells.length < table.header.length) shortRows++;
  while (r.cells.length < header.length) r.cells.push("");
}

// 1. Spaces and invisible characters.
const tidy = (v) =>
  v
    .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\r?\n ?/g, "\n")
    .trim();
for (const r of table.records) {
  r.cells = r.cells.map((v, j) => {
    const t = tidy(v);
    if (t !== v) log(r.row, header[j], v, t, "removed extra spaces");
    return t;
  });
}

// 2. Blank rows.
const blankRows = [];
let records = table.records.filter((r) => {
  const blank = r.cells.every((v) => v === "");
  if (blank) blankRows.push(r.row);
  return !(blank && !opts["keep-blank-rows"]);
});
if (!opts["keep-blank-rows"]) for (const row of blankRows) log(row, "", "", "", "removed blank row");

// 3. Column types, dates, and numbers.
const ID_HINT = /\b(id|zip|postal|postcode|phone|tel|mobile|code|sku|account|acct|number|no|ref|reference|iban|ssn)\b|#/i;
const columns = header.map((name, j) => {
  const values = records.map((r) => r.cells[j]).filter((v) => v !== "");
  const info = { name, type: "text", filled: values.length, empty: records.length - values.length, changed: 0, odd_values: [] };
  if (!values.length) {
    info.type = "empty";
    return info;
  }
  const idLike = ID_HINT.test(name) || values.some((v) => /^0\d/.test(v));
  // Excel date serial numbers (45231 is 2023-11-01) in a column called "date".
  if (/date|day/i.test(name) && values.every((v) => /^\d{5}(?:\.\d+)?$/.test(v) && Number(v) > 20000 && Number(v) < 80000)) {
    info.type = "date";
    info.serial = true;
    return info;
  }
  const parsedDates = values.map(parseDateLoose);
  const dateShare = parsedDates.filter(Boolean).length / values.length;
  if (dateShare >= 0.8 && !values.every((v) => /^\d+$/.test(v))) {
    info.type = "date";
    const so = slashOrder(parsedDates, Boolean(opts["day-first"]));
    info.order = so.order;
    if (so.order === "conflict") assumptions.push(`"${name}" mixes month-first and day-first dates (some only work as 3/25, others only as 25/3). Ambiguous ones were left as they were; check them.`);
    else if (so.guessed && parsedDates.some((p) => p?.kind === "ambiguous"))
      assumptions.push(`"${name}": every slash date could be read either way, so they were read as ${so.order === "md" ? "month first (03/05 = March 5). Run again with --day-first if they are day first" : "day first (03/05 = 3 May), as asked"}.`);
    return info;
  }
  const nums = values.map((v) => parseNumber(v, decimalComma));
  const numShare = nums.filter(Boolean).length / values.length;
  if (numShare >= 0.8 && !idLike) {
    info.type = "number";
    // Money columns keep two decimals ("1240.00"), since that is how people read amounts.
    info.money = values.filter((v) => /[$€£¥]|[.,]\d{2}$/.test(v.trim())).length >= values.length / 2;
    const pct = nums.filter((n) => n?.percent).length;
    if (pct && pct < nums.filter(Boolean).length) assumptions.push(`"${name}" mixes percents (12%) and plain numbers (0.12). They were not converted into each other; check which is meant.`);
  } else if (numShare >= 0.8 && idLike) {
    info.type = "id";
  }
  return info;
});

function writeDate(p) {
  const mm = String(p.m).padStart(2, "0");
  const dd = String(p.d).padStart(2, "0");
  let out;
  if (p.monthOnly) out = dateStyle === "iso" ? `${p.y}-${mm}` : `${mm}/${p.y}`;
  else if (dateStyle === "us") out = `${mm}/${dd}/${p.y}`;
  else if (dateStyle === "eu") out = `${dd}/${mm}/${p.y}`;
  else out = `${p.y}-${mm}-${dd}`;
  return p.time ? `${out} ${p.time}` : out;
}

function writeNumber(n, money) {
  const v = Math.round(n.value * 1e10) / 1e10;
  if (n.percent) return `${v}%`;
  return money && Math.round(v * 100) === v * 100 ? v.toFixed(2) : String(v);
}

columns.forEach((col, j) => {
  if (col.type !== "date" && col.type !== "number") return;
  for (const r of records) {
    const before = r.cells[j];
    if (before === "") continue;
    let after = null;
    let what = "";
    if (col.type === "date") {
      if (col.serial) {
        const ms = Date.UTC(1899, 11, 30) + Math.floor(Number(before)) * 86400000;
        const d = new Date(ms);
        after = writeDate({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() });
        what = "turned an Excel date number into a date";
      } else {
        const p = parseDateLoose(before);
        const resolved = p && !(p.kind === "ambiguous" && col.order === "conflict") ? resolveDate(p, col.order) : null;
        if (resolved) {
          after = writeDate(resolved);
          what = "date format";
        }
      }
    } else {
      const n = parseNumber(before, decimalComma);
      if (n) {
        after = writeNumber(n, col.money);
        what = /[$€£¥]|USD|EUR|GBP/i.test(before) ? "removed currency sign" : "number format";
        if (/^\(.*\)$/.test(before.trim())) what = "accounting negative (45) turned into -45";
      }
    }
    if (after == null) {
      if (col.odd_values.length < 25) col.odd_values.push({ row: r.row, value: before });
      continue;
    }
    if (after !== before) {
      r.cells[j] = after;
      col.changed++;
      log(r.row, col.name, before, after, what);
    }
  }
});

// 4. Same value, different capitals or punctuation, in text columns.
const caseUnified = [];
const similar = [];
columns.forEach((col, j) => {
  if (col.type !== "text") return;
  const byLower = new Map();
  for (const r of records) {
    const v = r.cells[j];
    if (!v) continue;
    const k = v.toLowerCase();
    if (!byLower.has(k)) byLower.set(k, new Map());
    const m = byLower.get(k);
    m.set(v, (m.get(v) ?? 0) + 1);
  }
  for (const spellings of byLower.values()) {
    if (spellings.size < 2) continue;
    const ranked = [...spellings.entries()].sort((a, b) => b[1] - a[1]);
    const winner = ranked[0][0];
    caseUnified.push({ column: col.name, kept: winner, replaced: ranked.slice(1).map(([v, n]) => ({ value: v, count: n })), applied: !opts["keep-case"] });
    if (opts["keep-case"]) continue;
    for (const r of records) {
      const v = r.cells[j];
      if (v && v !== winner && v.toLowerCase() === winner.toLowerCase()) {
        r.cells[j] = winner;
        col.changed++;
        log(r.row, col.name, v, winner, "same value, different capitals");
      }
    }
  }
  // Report (never change) values that match once punctuation and spaces are ignored: "N.Y." and "NY".
  const byLoose = new Map();
  for (const r of records) {
    const v = r.cells[j];
    if (!v) continue;
    const k = v.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    if (!k) continue;
    if (!byLoose.has(k)) byLoose.set(k, new Set());
    byLoose.get(k).add(v);
  }
  for (const set of byLoose.values()) if (set.size > 1 && similar.length < 50) similar.push({ column: col.name, values: [...set] });
});

// 5. Split and merge columns. Originals are kept so nothing is lost.
if (opts.split) {
  const j = findColumn(header, opts.split);
  const names = opts.into.split(",").map((s) => s.trim()).filter(Boolean);
  if (names.length < 2) fail("--into needs at least two new column names, separated by commas.");
  const sep = opts.on ?? " ";
  header.splice(j + 1, 0, ...names);
  columns.splice(j + 1, 0, ...names.map((name) => ({ name, type: "text", added: `split from "${opts.split}"` })));
  let uneven = 0;
  for (const r of records) {
    const v = r.cells[j];
    const parts = v === "" ? [] : v.split(sep).map((s) => s.trim());
    const out = names.map((_, k) => (k < names.length - 1 ? parts[k] ?? "" : parts.slice(k).join(sep === " " ? " " : sep + " ").trim()));
    if (v && parts.length !== names.length) uneven++;
    r.cells.splice(j + 1, 0, ...out);
  }
  log("", opts.split, "", names.join(", "), `split into ${names.length} columns on "${sep}"`);
  if (uneven) assumptions.push(`Split of "${opts.split}": ${uneven} row(s) did not have exactly ${names.length} parts; the last new column holds the rest. Check them.`);
}
if (opts.merge) {
  const idx = opts.merge.split(",").map((s) => findColumn(header, s.trim()));
  const sep = opts.with ?? " ";
  const at = Math.max(...idx) + 1;
  header.splice(at, 0, opts.as);
  columns.splice(at, 0, { name: opts.as, type: "text", added: `merged from ${idx.map((i) => `"${header[i]}"`).join(" and ")}` });
  for (const r of records) {
    r.cells.splice(at, 0, idx.map((i) => r.cells[i]).filter((v) => v !== "").join(sep));
  }
  log("", opts.as, "", "", `merged ${idx.map((i) => header[i]).join(" + ")} with "${sep}"`);
}

// 6. Duplicates.
const exactGroups = new Map();
for (const r of records) {
  const k = JSON.stringify(r.cells);
  if (!exactGroups.has(k)) exactGroups.set(k, []);
  exactGroups.get(k).push(r.row);
}
const exactDuplicates = [...exactGroups.values()].filter((g) => g.length > 1).map((rows) => ({ rows }));
if (opts["drop-duplicates"]) {
  const drop = new Set(exactDuplicates.flatMap((g) => g.rows.slice(1)));
  records = records.filter((r) => !drop.has(r.row));
  for (const g of exactDuplicates) for (const row of g.rows.slice(1)) log(row, "", "", "", `removed duplicate of row ${g.rows[0]}`);
}
const keyDuplicates = [];
if (opts.key) {
  const ks = opts.key.split(",").map((s) => findColumn(header, s.trim()));
  const groups = new Map();
  for (const r of records) {
    const parts = ks.map((k) => r.cells[k].toLowerCase());
    if (parts.every((p) => p === "")) continue;
    const k = parts.join(" | ");
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r.row);
  }
  for (const [key, rows] of groups) if (rows.length > 1) keyDuplicates.push({ key, rows });
}

// ---------- Write ----------
const base = basename(inPath, extname(inPath));
const cleanedPath = join(outDir, `${base}-cleaned.csv`);
const changesPath = join(outDir, `${base}-changes.csv`);
const reportPath = join(outDir, `${base}-report.json`);
writeCsv(cleanedPath, header, records.map((r) => r.cells));
writeCsv(changesPath, ["Row", "Column", "Before", "After", "What changed"], changes.map((c) => [c.row, c.column, c.before, c.after, c.what]));

for (const col of columns) col.changed = changes.filter((c) => c.column === col.name && c.row !== "" && c.row !== 1).length;
const byKind = {};
for (const c of changes) {
  const k = c.what.replace(/ of row \d+$/, "").replace(/^row has .*/, "row had extra cells");
  byKind[k] = (byKind[k] ?? 0) + 1;
}
const report = {
  source: inPath,
  cleaned_file: cleanedPath,
  change_log: changesPath,
  rows_in: table.records.length,
  rows_out: records.length,
  columns: columns.map(({ name, type, filled, empty, changed, odd_values, added }) => ({ name, type, filled, empty, changed, odd_values, added })),
  date_format_written: { iso: "YYYY-MM-DD", us: "MM/DD/YYYY", eu: "DD/MM/YYYY" }[dateStyle],
  blank_rows: blankRows,
  short_rows: shortRows,
  exact_duplicates: exactDuplicates,
  duplicates_removed: Boolean(opts["drop-duplicates"]),
  key_duplicates: keyDuplicates,
  case_unified: caseUnified,
  similar_values: similar,
  assumptions,
  changes_total: changes.length,
  changes_by_kind: byKind,
};
mkdirSync(outDir, { recursive: true });
writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");

const odd = columns.reduce((n, c) => n + (c.odd_values?.length ?? 0), 0);
console.log(`clean-csv: ${table.records.length} rows in, ${records.length} rows out, ${changes.length} changes.`);
console.log(`  ${Object.entries(byKind).map(([k, v]) => `${k} ${v}`).join(", ") || "nothing needed changing"}`);
console.log(`  blank rows ${blankRows.length}, exact duplicate groups ${exactDuplicates.length}${opts.key ? `, rows sharing ${opts.key} ${keyDuplicates.length} groups` : ""}, values left for you to check ${odd}`);
for (const a of assumptions) console.log(`  note: ${a}`);
console.log(`  wrote ${cleanedPath}, ${changesPath}, ${reportPath}`);
