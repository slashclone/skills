#!/usr/bin/env node
// Check a PRD (product requirements document) before anyone reviews it: missing or empty
// sections, vague words, requirements without acceptance criteria, and metrics without a target.
// Usage: node scripts/prd-check.mjs <prd.md> <out.json>
// Only Node built-ins. Never sends anything anywhere. Prints a short summary.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

function fail(message) {
  console.error(`prd-check: ${message}`);
  console.error("Usage: node scripts/prd-check.mjs <prd.md> <out.json>");
  process.exit(1);
}

const [inPath, outPath] = process.argv.slice(2);
if (!inPath || !outPath) fail("need a PRD markdown file and an output JSON path.");

let text;
try {
  text = readFileSync(inPath, "utf8");
} catch (e) {
  fail(`cannot read ${inPath}: ${e.message}`);
}
if (!text.trim()) fail(`${inPath} is empty.`);

// The sections every PRD needs. Order matters: "Non-goals" and "Out of scope" must match before "Goals" and "Scope".
const SECTIONS = [
  { key: "non_goals", label: "Non-goals", re: /\b(non[- ]?goals?|out of scope|not in scope|not doing)\b/i },
  { key: "problem", label: "Problem", re: /\b(problem|background|context|why now|opportunity)\b/i },
  { key: "requirements", label: "Requirements", re: /\b(requirements?|user stories|features?|functional|scope)\b/i },
  { key: "users", label: "Users", re: /\b(users?|personas?|audience|customers?|who it is for|target)\b/i },
  { key: "goals", label: "Goals", re: /\b(goals?|objectives?|outcomes?)\b/i },
  { key: "metrics", label: "Success metrics", re: /\b(metrics?|kpis?|measur\w*|success)\b/i },
  { key: "open_questions", label: "Open questions", re: /\b(open questions?|questions|unknowns|open issues)\b/i },
];

// Words that sound like requirements but cannot be tested, with a nudge for each.
const VAGUE = [
  ["fast", "give a time, such as under 2 seconds"],
  ["quick", "give a time or number of steps"],
  ["quickly", "give a time or number of steps"],
  ["easy", "say what the user can do and in how many steps"],
  ["easily", "say what the user can do and in how many steps"],
  ["simple", "say what is left out or how many steps it takes"],
  ["intuitive", "describe the task a new user completes without help"],
  ["user-friendly", "describe the task a new user completes without help"],
  ["seamless", "name the steps or handoffs that disappear"],
  ["seamlessly", "name the steps or handoffs that disappear"],
  ["robust", "say what failure it survives"],
  ["scalable", "give a volume, such as 10,000 lists per account"],
  ["flexible", "list the options it supports"],
  ["better", "say better than what, by how much"],
  ["improve", "give the current number and the target"],
  ["improved", "give the current number and the target"],
  ["optimize", "give the current number and the target"],
  ["etc", "list every item or say the list is complete"],
  ["various", "list them"],
  ["some", "give a number or list them"],
  ["many", "give a number"],
  ["several", "give a number"],
  ["appropriate", "say what appropriate means here"],
  ["as needed", "say who decides and when"],
  ["if possible", "decide whether it is in scope"],
  ["ideally", "decide whether it is in scope"],
  ["minimal", "give a number"],
  ["modern", "describe the behavior you mean"],
  ["clean", "describe the behavior you mean"],
];
const PLACEHOLDER = /\b(TBD|TBC|TODO|FIXME|XXX)\b|\?\?\?|\[insert[^\]]*\]|lorem ipsum/i;
const ACCEPT = /\b(acceptance|accept(ed)? when|done when|AC\b|given\b.*\bwhen\b|then\b|verified by|passes when)/i;
const PRIORITY = /\b(P[0-3]|must[- ]have|should[- ]have|could[- ]have|won'?t[- ]have|must|should|could|nice to have)\b/i;
const TIMEFRAME = /\b(by|within|after|per|each|weekly|monthly|daily|in \d+|Q[1-4]|days?|weeks?|months?|quarter|year|launch|20\d\d)\b/i;

const lines = text.split(/\r?\n/);
let inCode = false;
const headings = [];
lines.forEach((line, i) => {
  if (/^\s*```/.test(line)) inCode = !inCode;
  if (inCode) return;
  const m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
  if (m) headings.push({ level: m[1].length, title: m[2].replace(/[*_`]/g, ""), line: i + 1 });
});

// A section runs until the next heading at the same or a higher level.
for (let h = 0; h < headings.length; h++) {
  const cur = headings[h];
  let end = lines.length;
  for (let n = h + 1; n < headings.length; n++) {
    if (headings[n].level <= cur.level) {
      end = headings[n].line - 1;
      break;
    }
  }
  cur.start = cur.line + 1;
  cur.end = end;
}

const found = {};
for (const h of headings) {
  if (h.level === 1 && headings.filter((x) => x.level === 1).length === 1) continue; // document title
  const s = SECTIONS.find((sec) => sec.re.test(h.title));
  if (s && !found[s.key]) found[s.key] = h;
}

const sectionLines = (h) => lines.slice(h.start - 1, h.end).map((t, k) => ({ text: t, line: h.start + k }));
const wordsIn = (arr) => arr.map((l) => l.text.replace(/^#+.*$/, "")).join(" ").match(/[A-Za-z0-9][\w'-]*/g) ?? [];

const missing = [];
const empty = [];
const sections = {};
for (const s of SECTIONS) {
  const h = found[s.key];
  if (!h) {
    missing.push(s.label);
    continue;
  }
  const body = sectionLines(h);
  const words = wordsIn(body).filter((w) => !/^(TBD|TBC|TODO)$/i.test(w));
  const isEmpty = words.length < 4;
  if (isEmpty) empty.push(s.label);
  sections[s.key] = { heading: h.title, line: h.line, words: words.length, empty: isEmpty };
}

// Vague words and placeholders anywhere outside code blocks.
const vague = [];
const placeholders = [];
inCode = false;
lines.forEach((line, i) => {
  if (/^\s*```/.test(line)) inCode = !inCode;
  if (inCode || /^#{1,6}\s/.test(line)) return;
  const lower = line.toLowerCase();
  for (const [word, fix] of VAGUE) {
    const re = new RegExp(`(^|[^a-z-])${word.replace(/[-]/g, "\\-")}([^a-z-]|$)`, "i");
    if (re.test(lower)) vague.push({ line: i + 1, word, fix, text: line.trim().slice(0, 200) });
  }
  if (PLACEHOLDER.test(line)) placeholders.push({ line: i + 1, text: line.trim().slice(0, 200) });
});

// Requirements: top-level list items or table rows in the Requirements section.
const requirements = [];
if (found.requirements) {
  const body = sectionLines(found.requirements);
  const indentOf = (t) => (/^(\s*)/.exec(t)[1] || "").replace(/\t/g, "  ").length;
  const listItems = body.filter((l) => /^\s*(?:[-*+]|\d+[.)])\s+\S/.test(l.text));
  const topIndent = listItems.length ? Math.min(...listItems.map((l) => indentOf(l.text))) : 0;
  let current = null;
  let tableHeader = null;
  for (const l of body) {
    const t = l.text;
    if (/^\s*\|/.test(t)) {
      const cells = t.split("|").slice(1, -1).map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c) || c === "")) continue;
      if (!tableHeader) {
        tableHeader = cells.map((c) => c.toLowerCase());
        continue;
      }
      const acIdx = tableHeader.findIndex((c) => /accept|criteria|done when/.test(c));
      const reqText = cells.find((c, idx) => idx !== acIdx && c.split(/\s+/).length >= 3) ?? cells.join(" ");
      requirements.push({
        line: l.line,
        text: reqText.slice(0, 200),
        has_acceptance: acIdx >= 0 ? cells[acIdx].replace(/TBD|-|n\/a/gi, "").trim().length > 3 : ACCEPT.test(t),
        has_priority: PRIORITY.test(t),
      });
      continue;
    }
    tableHeader = /^\s*$/.test(t) ? null : tableHeader;
    const isItem = /^\s*(?:[-*+]|\d+[.)])\s+\S/.test(t);
    if (isItem && indentOf(t) === topIndent) {
      current = { line: l.line, text: t.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "").slice(0, 200), has_acceptance: ACCEPT.test(t), has_priority: PRIORITY.test(t) };
      requirements.push(current);
    } else if (current && (indentOf(t) > topIndent || (!isItem && t.trim()))) {
      if (ACCEPT.test(t)) current.has_acceptance = true;
      if (PRIORITY.test(t)) current.has_priority = true;
    }
  }
}
const noAcceptance = requirements.filter((r) => !r.has_acceptance);
const noPriority = requirements.filter((r) => !r.has_priority);

// Success metrics: each list item needs a number and a timeframe.
const metrics = [];
if (found.metrics) {
  for (const l of sectionLines(found.metrics)) {
    if (!/^\s*(?:[-*+]|\d+[.)])\s+\S/.test(l.text) && !/^\s*\|(?!\s*:?-)/.test(l.text)) continue;
    const t = l.text.trim();
    if (/^\|/.test(t) && /metric|target|baseline/i.test(t) && !/\d/.test(t)) continue; // table header
    metrics.push({ line: l.line, text: t.slice(0, 200), has_target: /\d/.test(t), has_timeframe: TIMEFRAME.test(t) });
  }
}
const metricsNoTarget = metrics.filter((m) => !m.has_target);

let score = 100;
score -= missing.length * 10;
score -= empty.length * 5;
score -= Math.min(vague.length * 2, 20);
score -= Math.min(placeholders.length * 2, 10);
score -= Math.min(noAcceptance.length * 5, 30);
score -= metricsNoTarget.length * 3;
if (found.requirements && requirements.length === 0) score -= 10;
score = Math.max(0, score);
const verdict = score >= 85 && missing.length === 0 && noAcceptance.length === 0 ? "ready for review" : score >= 60 ? "needs work" : "not ready";

const result = {
  source: inPath,
  score,
  verdict,
  missing_sections: missing,
  empty_sections: empty,
  sections,
  requirements_total: requirements.length,
  requirements_without_acceptance: noAcceptance,
  requirements_without_priority: noPriority,
  metrics,
  metrics_without_target: metricsNoTarget,
  vague_words: vague,
  placeholders,
};

mkdirSync(dirname(outPath) || ".", { recursive: true });
writeFileSync(outPath, JSON.stringify(result, null, 2) + "\n");

console.log(`prd-check: score ${score}/100, ${verdict}.`);
console.log(`  missing sections ${missing.length}${missing.length ? ": " + missing.join(", ") : ""}; empty ${empty.length}${empty.length ? ": " + empty.join(", ") : ""}`);
console.log(`  requirements ${requirements.length}, without acceptance criteria ${noAcceptance.length}, without priority ${noPriority.length}`);
console.log(`  metrics ${metrics.length}, without a target number ${metricsNoTarget.length}`);
console.log(`  vague words ${vague.length}, placeholders ${placeholders.length}`);
console.log(`  wrote ${outPath}`);
