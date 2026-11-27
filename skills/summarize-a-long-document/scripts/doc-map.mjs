#!/usr/bin/env node
// Map a long document so a one-page summary can cite it: pages, headings and section sizes, every
// key number (money, percents, large figures) with its page and line, the sentences most likely to
// carry the main points, and the most used terms.
// Pages come from form feeds (as most PDF-to-text tools write them) or from marker lines such as
// "--- page 3 ---", "[Page 3]", or "Page 3". Without either, everything is page 1 and lines still count.
// Usage: node scripts/doc-map.mjs <document.txt|.md> [--out out] [--top 12]
// Only Node built-ins. Never sends anything anywhere. Prints a short summary.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const USAGE = "Usage: node scripts/doc-map.mjs <document.txt|.md> [--out out] [--top 12]";
function fail(message) {
  console.error(`doc-map: ${message}`);
  console.error(USAGE);
  process.exit(1);
}

const args = process.argv.slice(2);
let inPath = null;
let outDir = "out";
let top = 12;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--out") outDir = args[++i];
  else if (args[i] === "--top") top = Number(args[++i]);
  else if (args[i].startsWith("--")) fail(`unknown option ${args[i]}.`);
  else if (!inPath) inPath = args[i];
  else fail(`unexpected argument ${args[i]}.`);
}
if (!inPath) fail("need a document file.");
if (!outDir) fail("--out needs a folder.");
if (!Number.isInteger(top) || top < 1 || top > 50) fail("--top must be a whole number from 1 to 50.");

let text;
try {
  text = readFileSync(inPath, "utf8");
} catch (e) {
  fail(`cannot read ${inPath}: ${e.message}`);
}
if (!text.trim()) fail(`${inPath} is empty.`);

// Lines with page numbers.
const FF = String.fromCharCode(12);
const MARKER = /^\s*(?:-{2,}\s*)?\[?\s*page\s+(\d+)(?:\s+of\s+\d+)?\s*\]?(?:\s*-{2,})?\s*$/i;
const raw = text.split(/\r?\n/);
const lines = [];
let page = 1;
let newPage = true;
raw.forEach((l, i) => {
  let t = l;
  if (t.includes(FF)) {
    const parts = t.split(FF);
    page += parts.length - 1;
    t = parts[parts.length - 1];
    newPage = true;
  }
  const m = t.match(MARKER);
  if (m) {
    page = Number(m[1]);
    newPage = true;
    return;
  }
  lines.push({ line: i + 1, page, text: t.trim(), newPage });
  if (t.trim()) newPage = false;
});
const pageCount = Math.max(...lines.map((l) => l.page), 1);

// Headings.
const STANDARD = /^(?:executive summary|summary|abstract|introduction|background|overview|methods?|methodology|findings|results|discussion|analysis|recommendations?|conclusions?|next steps|appendix\b.*|key (?:findings|takeaways|points))$/i;
function headingOf(t, prevBlank, nextBlank) {
  if (!t || t.length > 90) return null;
  const md = t.match(/^(#{1,6})\s+(.+)$/);
  if (md) return { level: md[1].length, title: md[2].trim() };
  const words = t.split(/\s+/).length;
  if (/[.;,]$/.test(t) || words > 12) return null;
  const num = t.match(/^(\d+(?:\.\d+)*)\.?\s+([A-Z].*)$/);
  if (num && prevBlank) return { level: num[1].split(".").length, title: t };
  if (STANDARD.test(t.replace(/:$/, ""))) return { level: 1, title: t.replace(/:$/, "") };
  if (/[A-Z]{3}/.test(t) && t === t.toUpperCase() && prevBlank && nextBlank) return { level: 1, title: t };
  // A short capitalized line standing alone, such as "Water quality results".
  if (words <= 6 && /^[A-Z]/.test(t) && !/[.!?:]$/.test(t) && prevBlank && nextBlank) return { level: 1, title: t };
  return null;
}

const sections = [];
let current = { title: "(start)", level: 0, page: lines[0]?.page ?? 1, line: lines[0]?.line ?? 1, words: 0, end_page: 1 };
sections.push(current);
const sentences = [];
let buf = "";
let bufStart = null;
const flush = () => {
  if (buf.trim()) sentences.push({ text: buf.trim(), line: bufStart.line, page: bufStart.page, section: current.title });
  buf = "";
  bufStart = null;
};
lines.forEach((l, idx) => {
  const prevBlank = idx === 0 || l.newPage || !lines[idx - 1].text;
  const nextBlank = idx === lines.length - 1 || !lines[idx + 1].text;
  if (!l.text) return flush();
  const h = headingOf(l.text, prevBlank, nextBlank);
  if (h) {
    flush();
    current = { title: h.title, level: h.level, page: l.page, line: l.line, words: 0, end_page: l.page };
    sections.push(current);
    return;
  }
  current.words += l.text.split(/\s+/).length;
  current.end_page = l.page;
  // Split into sentences, carrying the start line of each.
  const parts = l.text.split(/(?<=[.!?])\s+(?=[A-Z"(])/);
  parts.forEach((p, pi) => {
    if (!bufStart) bufStart = l;
    buf += (buf ? " " : "") + p;
    if (pi < parts.length - 1 || /[.!?]["')]?$/.test(p)) flush();
  });
});
flush();
if (sections[0].words === 0 && sections.length > 1) sections.shift();

// Key numbers with context.
const NUM = /(?:[$€£]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:million|billion|thousand|[kmb]n?)\b)?|\b\d+(?:\.\d+)?\s?(?:%|percent\b)|\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b|\b\d+(?:\.\d+)?\s(?:million|billion|thousand)\b|\b\d+(?:\.\d+)?\s?(?:ppb|ppm|mg\/l|kg|lbs?|miles|km|gallons|liters|acres|hours|days|weeks|months|years|people|residents|students|patients|employees|households|homes|units|beds|jobs)\b)/gi;
const numbers = [];
const seenNum = new Set();
for (const s of sentences) {
  for (const m of s.text.match(NUM) ?? []) {
    const v = m.trim().replace(/[,.]$/, "");
    const keyN = `${v}|${s.line}`;
    if (seenNum.has(keyN)) continue;
    seenNum.add(keyN);
    numbers.push({ value: v, page: s.page, line: s.line, section: s.section, context: s.text.length > 220 ? s.text.slice(0, 217) + "..." : s.text });
  }
}

// Term frequency without common words.
const STOP = new Set("a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its itself just me more most my no nor not now of off on once only or other our ours out over own same she should so some such than that the their theirs them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours per may each one two three new use used using within across among".split(" "));
const bodyText = lines.map((l) => l.text).join("\n");
const wordsAll = (bodyText.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? []).filter((w) => !STOP.has(w));
const tf = new Map();
for (const w of wordsAll) tf.set(w, (tf.get(w) ?? 0) + 1);
const topTerms = [...tf.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 15).map(([term, count]) => ({ term, count }));
const weight = new Map(topTerms.map((t, i) => [t.term, 15 - i]));

// Sentence scores: signal phrases, numbers, top terms, and summary-type sections.
const SIGNALS = [
  [/\b(?:we|i|the (?:board|committee|authors?|report)) (?:recommend|propose|conclude|found|find|estimate)\b/i, 4],
  [/\b(?:in (?:summary|conclusion)|overall|key (?:finding|takeaway|point)|most important|the main)\b/i, 4],
  [/\b(?:recommend\w*|should|must|need to|will require)\b/i, 2],
  [/\b(?:increase[ds]?|decrease[ds]?|rose|fell|grew|declined|doubled|dropped|higher|lower)\b/i, 2],
  [/\b(?:risk|deadline|cost|budget|shortfall|savings?)\b/i, 1],
];
const summaryish = /summary|conclusion|recommend|finding|takeaway|overview|abstract/i;
const scored = sentences
  .filter((s) => s.text.split(/\s+/).length >= 6)
  .map((s, idx) => {
    let score = 0;
    for (const [re, w] of SIGNALS) if (re.test(s.text)) score += w;
    const nums = (s.text.match(NUM) ?? []).length;
    score += Math.min(nums, 3) * 1.5;
    const ws = s.text.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? [];
    score += ws.reduce((acc, w) => acc + (weight.get(w) ?? 0), 0) / Math.max(8, ws.length) / 3;
    if (summaryish.test(s.section)) score += 2;
    return { idx, score: Math.round(score * 100) / 100, page: s.page, line: s.line, section: s.section, text: s.text.length > 300 ? s.text.slice(0, 297) + "..." : s.text };
  });
const keySentences = [...scored].sort((a, b) => b.score - a.score || a.idx - b.idx).slice(0, top).sort((a, b) => a.idx - b.idx).map(({ idx, ...rest }) => rest);

const wordCount = (bodyText.match(/\S+/g) ?? []).length;
const result = {
  source: inPath,
  words: wordCount,
  pages: pageCount,
  reading_minutes: Math.max(1, Math.round(wordCount / 230)),
  sections: sections.map((s) => ({ title: s.title, level: s.level, page: s.page, end_page: s.end_page, line: s.line, words: s.words })),
  numbers,
  key_sentences: keySentences,
  top_terms: topTerms,
};

const ref = (p, l) => (pageCount > 1 ? `p. ${p}, line ${l}` : `line ${l}`);
const md = [];
md.push("# Document map", "");
md.push(`Source: \`${inPath}\`. ${wordCount} words, ${pageCount} page${pageCount === 1 ? "" : "s"}, about ${result.reading_minutes} minute${result.reading_minutes === 1 ? "" : "s"} to read. ${sections.length} sections, ${numbers.length} key numbers.`, "");
md.push("## Outline", "", "| Section | Starts | Words |", "| ------- | ------ | ----- |");
for (const s of result.sections) md.push(`| ${"  ".repeat(Math.max(0, s.level - 1))}${s.title} | ${ref(s.page, s.line)} | ${s.words} |`);
md.push("", "## Likely main points", "");
for (const k of keySentences) md.push(`- ${k.text} (${ref(k.page, k.line)})`);
md.push("", "## Key numbers", "", "| Number | Where | Context |", "| ------ | ----- | ------- |");
for (const n of numbers) md.push(`| ${n.value} | ${ref(n.page, n.line)} | ${n.context.replace(/\|/g, "/")} |`);
md.push("", "## Most used terms", "", topTerms.map((t) => `${t.term} (${t.count})`).join(", "), "");
md.push("_Picked by wording and numbers, not by meaning. Read the sections before you summarize them._", "");

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "doc-map.json"), JSON.stringify(result, null, 2) + "\n");
writeFileSync(join(outDir, "doc-map.md"), md.join("\n"));

console.log(`doc-map: ${wordCount} words, ${pageCount} page${pageCount === 1 ? "" : "s"}, ${sections.length} sections.`);
console.log(`  key numbers ${numbers.length}, likely main points ${keySentences.length}, top term "${topTerms[0]?.term ?? "none"}"`);
console.log(`  wrote ${join(outDir, "doc-map.json")} and ${join(outDir, "doc-map.md")}`);
