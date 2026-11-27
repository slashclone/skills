#!/usr/bin/env node
// Check that a research brief backs up what it says: every claim cites a source, every
// citation points to a listed source, and every source has a link and a date.
// Usage: node scripts/check-sources.mjs <brief.md> <out.json> [--today 2026-11-09] [--max-age-years 3]
// Brief format: claims cite sources as [1], [2] or [1, 3]; sources are listed under a
// "## Sources" heading as "1. Title, Publisher, 2025-04-02. https://..." lines.
// Only Node built-ins. Never fetches anything: opening the links is Claude's job, with the user's OK.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

function fail(message) {
  console.error(`check-sources: ${message}`);
  console.error("Usage: node scripts/check-sources.mjs <brief.md> <out.json> [--today YYYY-MM-DD] [--max-age-years 3]");
  process.exit(1);
}

const args = process.argv.slice(2);
const positional = [];
let today = new Date().toISOString().slice(0, 10);
let maxAge = 3;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--today") today = args[++i] ?? "";
  else if (args[i] === "--max-age-years") maxAge = Number(args[++i]);
  else if (args[i].startsWith("--")) fail(`unknown option ${args[i]}`);
  else positional.push(args[i]);
}
const [inPath, outPath] = positional;
if (!inPath || !outPath) fail("need a brief file and an output JSON path.");
if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) fail(`--today must look like 2026-11-09, got "${today}".`);
if (!Number.isFinite(maxAge) || maxAge <= 0) fail("--max-age-years must be a positive number.");

let text;
try {
  text = readFileSync(inPath, "utf8");
} catch (e) {
  fail(`cannot read ${inPath}: ${e.message}`);
}

const lines = text.split(/\r?\n/);
const sourcesStart = lines.findIndex((l) => /^#{1,3}\s+(sources|references|works cited)\b/i.test(l.trim()));
const bodyLines = sourcesStart === -1 ? lines : lines.slice(0, sourcesStart);
const sourceLines = sourcesStart === -1 ? [] : lines.slice(sourcesStart + 1);

// Sources: "1. ..." or "[1] ..." lines.
const sources = new Map();
sourceLines.forEach((raw, i) => {
  const m = /^\s*(?:\[(\d+)\]|(\d+)[.)])\s+(.+)$/.exec(raw);
  if (!m) return;
  const id = Number(m[1] ?? m[2]);
  const rest = m[3];
  const url = /\bhttps?:\/\/[^\s)>\]]+/.exec(rest)?.[0] ?? "";
  const date = /\b(\d{4}-\d{2}-\d{2}|\d{4}-\d{2}|(?:19|20)\d{2})\b/.exec(rest.replace(url, ""))?.[1] ?? "";
  sources.set(id, { id, line: sourcesStart + 2 + i, text: rest.trim(), url, date });
});

// Claims: sentences in the body that state something. Headings, questions, and short labels are skipped.
const CITE = /\[(\d+(?:\s*[,;]\s*\d+)*)\]/g;
const claims = [];
const cited = new Set();
const brokenCitations = [];
// Sections that list unknowns or next steps state no facts, and "**Asked:** ..." lines are metadata.
const NO_CLAIMS = /\b(?:do not know|don't know|unknowns?|open questions?|next steps?|gaps?|limits?)\b/i;
let skipSection = false;
bodyLines.forEach((raw, i) => {
  const line = raw.trim();
  if (/^#/.test(line)) skipSection = NO_CLAIMS.test(line);
  if (skipSection || /^\*\*[^*]{1,30}:\*\*/.test(line)) {
    for (const m of line.matchAll(CITE)) for (const n of m[1].split(/[,;]/)) cited.add(Number(n.trim()));
    return;
  }
  if (!line || /^#/.test(line) || /^>/.test(line) || /^\|?\s*-{3,}/.test(line)) return;
  const stripped = line.replace(/^[-*]\s+|^\d+[.)]\s+/, "");
  const parts = stripped.split(/(?<=[.!])\s+(?=[A-Z0-9"])/);
  for (const sentence of parts) {
    const ids = [...sentence.matchAll(CITE)].flatMap((m) => m[1].split(/[,;]/).map((n) => Number(n.trim())));
    for (const id of ids) {
      cited.add(id);
      if (!sources.has(id)) brokenCitations.push({ line: i + 1, id });
    }
    const words = sentence.replace(CITE, "").split(/\s+/).filter(Boolean);
    const isLabel = words.length < 6 || /\?$/.test(sentence.trim()) || /^\*\*[^*]+:\*\*$/.test(sentence.trim());
    // A claim states a fact: a number, a comparison, or a definite statement long enough to check.
    if (!isLabel) claims.push({ line: i + 1, text: sentence.length > 240 ? sentence.slice(0, 237) + "..." : sentence, cites: ids });
  }
});

const hasFact = (s) => /\d/.test(s) || /\b(?:most|more|less|fewer|best|worst|only|always|never|increase\w*|decrease\w*|caus\w*|show\w*|found|report\w*)\b/i.test(s);
const uncited = claims.filter((c) => c.cites.length === 0 && hasFact(c.text));
const unused = [...sources.values()].filter((s) => !cited.has(s.id)).map((s) => s.id);
const noLink = [...sources.values()].filter((s) => !s.url).map((s) => s.id);
const noDate = [...sources.values()].filter((s) => !s.date).map((s) => s.id);
const todayYear = Number(today.slice(0, 4)) + Number(today.slice(5, 7)) / 12;
const stale = [...sources.values()]
  .filter((s) => s.date)
  .filter((s) => todayYear - (Number(s.date.slice(0, 4)) + (s.date.length >= 7 ? Number(s.date.slice(5, 7)) / 12 : 0.5)) > maxAge)
  .map((s) => ({ id: s.id, date: s.date }));

// One claim held up by a single source is fragile; note sources that carry most of the brief.
const perSource = {};
for (const c of claims) for (const id of c.cites) perSource[id] = (perSource[id] ?? 0) + 1;
const citedClaims = claims.filter((c) => c.cites.length).length;
const leaning = Object.entries(perSource)
  .filter(([, n]) => citedClaims >= 4 && n / citedClaims > 0.5)
  .map(([id, n]) => ({ id: Number(id), claims: n }));
const domains = new Set([...sources.values()].map((s) => (/^https?:\/\/([^/]+)/.exec(s.url)?.[1] ?? "").replace(/^www\./, "")).filter(Boolean));

const problems = uncited.length + brokenCitations.length + noLink.length;
const result = {
  brief: inPath,
  today,
  verdict: problems === 0 ? "ready" : "needs work",
  counts: {
    claims: claims.length,
    cited_claims: citedClaims,
    uncited_claims: uncited.length,
    sources: sources.size,
    distinct_sites: domains.size,
  },
  uncited_claims: uncited,
  broken_citations: brokenCitations,
  unused_sources: unused,
  sources_without_link: noLink,
  sources_without_date: noDate,
  stale_sources: stale,
  leans_on_one_source: leaning,
  sources: [...sources.values()],
};

mkdirSync(dirname(outPath) || ".", { recursive: true });
writeFileSync(outPath, JSON.stringify(result, null, 2) + "\n");

console.log(`check-sources: ${result.verdict}. ${claims.length} claims, ${citedClaims} cited, ${sources.size} sources from ${domains.size} sites.`);
if (uncited.length) console.log(`  uncited claims with facts: ${uncited.map((c) => `line ${c.line}`).join(", ")}`);
if (brokenCitations.length) console.log(`  citations with no matching source: ${brokenCitations.map((b) => `[${b.id}] line ${b.line}`).join(", ")}`);
if (noLink.length) console.log(`  sources with no link: ${noLink.join(", ")}`);
if (noDate.length) console.log(`  sources with no date: ${noDate.join(", ")}`);
if (stale.length) console.log(`  older than ${maxAge} years: ${stale.map((s) => `${s.id} (${s.date})`).join(", ")}`);
if (unused.length) console.log(`  listed but never cited: ${unused.join(", ")}`);
if (leaning.length) console.log(`  most claims rest on one source: ${leaning.map((l) => l.id).join(", ")}`);
console.log(`  wrote ${outPath}`);
