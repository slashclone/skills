#!/usr/bin/env node
// Pull the facts a reader must not miss out of a document: money, dates, deadlines,
// percentages, and sentences with obligations, fees, penalties, renewals, or cancellation terms.
// Usage: node scripts/doc-facts.mjs <document.txt|.md> <out.json>
// Only Node built-ins. Never sends anything anywhere. Prints a short summary.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

function fail(message) {
  console.error(`doc-facts: ${message}`);
  console.error("Usage: node scripts/doc-facts.mjs <document.txt|.md> <out.json>");
  process.exit(1);
}

const [inPath, outPath] = process.argv.slice(2);
if (!inPath || !outPath) fail("need a document file and an output JSON path.");

let text;
try {
  text = readFileSync(inPath, "utf8");
} catch (e) {
  fail(`cannot read ${inPath}: ${e.message}`);
}

// Sentences: split on end punctuation or blank lines, keep line numbers for pointing back.
const lines = text.split(/\r?\n/);
const sentences = [];
let buf = "";
let startLine = 1;
lines.forEach((line, i) => {
  const trimmed = line.trim();
  if (!trimmed) {
    if (buf.trim()) sentences.push({ text: buf.trim(), line: startLine });
    buf = "";
    startLine = i + 2;
    return;
  }
  if (!buf) startLine = i + 1;
  const parts = trimmed.split(/(?<=[.!?;])\s+(?=[A-Z(0-9"])/);
  for (let p = 0; p < parts.length; p++) {
    buf += (buf ? " " : "") + parts[p];
    if (p < parts.length - 1 || /[.!?;]$/.test(parts[p])) {
      sentences.push({ text: buf.trim(), line: startLine });
      buf = "";
      startLine = i + 1;
    }
  }
});
if (buf.trim()) sentences.push({ text: buf.trim(), line: startLine });

const MONEY = /(?:[$€£¥]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|million|billion))?|\b\d[\d,]*(?:\.\d+)?\s?(?:USD|EUR|GBP|dollars|euros|pounds)\b)/gi;
const PERCENT = /\b\d+(?:\.\d+)?\s?%|\b\d+(?:\.\d+)?\s(?:percent|per cent)\b/gi;
const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const DATE = new RegExp(
  `\\b(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}/\\d{2,4}|(?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}\\s+(?:${MONTHS})\\.?\\s+\\d{4}|(?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?)\\b`,
  "gi",
);
const PERIOD = /\b(?:within|at least|no later than|no less than|up to|after|before)\s+\d+\s+(?:business\s+|calendar\s+)?(?:days?|weeks?|months?|years?)\b|\b\d+\s+(?:business\s+|calendar\s+)?(?:days?|weeks?|months?|years?)['’]?\s+(?:notice|prior|in advance)\b/gi;

// Kinds of terms that change what the reader owes, risks, or must do. Order matters for labels.
const FLAGS = [
  ["auto-renewal", /\b(?:auto(?:matically)?[- ]?renew\w*|renews? automatically|evergreen)\b/i],
  ["cancellation", /\b(?:cancel\w*|terminat\w*|early termination|opt[- ]out)\b/i],
  ["fee or penalty", /\b(?:fee|fees|penalt\w*|late charge|surcharge|liquidated damages|interest (?:rate|charge)|APR)\b/i],
  ["deadline", /\b(?:due (?:on|by|date)|deadline|no later than|must be (?:received|paid|returned)|within \d+)\b/i],
  ["obligation", /\b(?:you (?:must|shall|agree|will be required)|tenant shall|employee shall|shall not|is required to|are required to|responsible for)\b/i],
  ["liability or waiver", /\b(?:indemnif\w*|hold harmless|waive\w*|liabilit\w*|at your own risk|as is)\b/i],
  ["dispute or arbitration", /\b(?:arbitrat\w*|class action|jury trial|governing law|jurisdiction)\b/i],
  ["data and privacy", /\b(?:personal (?:data|information)|share (?:your|with)|third part(?:y|ies)|sell your)\b/i],
  ["non-compete or exclusivity", /\b(?:non[- ]?compete|non[- ]?solicit\w*|exclusiv\w*|confidential\w*)\b/i],
  ["change of terms", /\b(?:may (?:change|modify|amend) (?:these|this|the)|at (?:our|its) (?:sole )?discretion|without notice)\b/i],
];

const uniq = (arr) => [...new Set(arr.map((s) => s.trim()))];
const money = uniq(text.match(MONEY) ?? []);
const percents = uniq(text.match(PERCENT) ?? []);
const dates = uniq(text.match(DATE) ?? []);
const periods = uniq(text.match(PERIOD) ?? []);

const flagged = [];
for (const s of sentences) {
  // Skip numbered headings such as "3. Cancellation." so each term is flagged once, in context.
  if (s.text.split(/\s+/).length < 5) continue;
  const kinds = FLAGS.filter(([, re]) => re.test(s.text)).map(([k]) => k);
  if (kinds.length) flagged.push({ line: s.line, kinds, text: s.text.length > 400 ? s.text.slice(0, 397) + "..." : s.text });
}

// Rough reading difficulty: average words per sentence and share of long words.
const words = text.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [];
const longWords = words.filter((w) => w.replace(/[^A-Za-z]/g, "").length >= 9).length;
const avgSentence = sentences.length ? Math.round((words.length / sentences.length) * 10) / 10 : 0;
const longShare = words.length ? Math.round((longWords / words.length) * 1000) / 10 : 0;
const difficulty = avgSentence > 28 || longShare > 18 ? "hard" : avgSentence > 18 || longShare > 12 ? "medium" : "easy";

const counts = {};
for (const f of flagged) for (const k of f.kinds) counts[k] = (counts[k] ?? 0) + 1;

const result = {
  source: inPath,
  words: words.length,
  sentences: sentences.length,
  reading: { difficulty, avg_words_per_sentence: avgSentence, long_word_percent: longShare },
  money,
  percents,
  dates,
  periods,
  flag_counts: counts,
  flagged,
};

mkdirSync(dirname(outPath) || ".", { recursive: true });
writeFileSync(outPath, JSON.stringify(result, null, 2) + "\n");

console.log(`doc-facts: ${words.length} words, reading ${difficulty}.`);
console.log(`  money ${money.length}, dates ${dates.length}, time periods ${periods.length}, percents ${percents.length}`);
console.log(`  flagged sentences ${flagged.length}${Object.keys(counts).length ? ": " + Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ") : ""}`);
console.log(`  wrote ${outPath}`);
