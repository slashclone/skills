#!/usr/bin/env node
// Compare a resume with a job post: which of the post's keywords the resume already uses,
// which are missing, and which bullets are weak (no number, a weak opening, or too long).
// Usage: node scripts/match-resume.mjs <resume.txt|.md> <job-post.txt|.md> <out.json> ["Company,City"]
// The optional last argument lists words to ignore, such as the company name and city.
// Only Node built-ins. Never sends anything anywhere. Prints a short summary.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

function fail(message) {
  console.error(`match-resume: ${message}`);
  console.error('Usage: node scripts/match-resume.mjs <resume.txt|.md> <job-post.txt|.md> <out.json> ["Company,City"]');
  process.exit(1);
}

const [resumePath, jobPath, outPath, ignoreArg = ""] = process.argv.slice(2);
if (!resumePath || !jobPath || !outPath) fail("need a resume file, a job post file, and an output JSON path.");

function read(path) {
  try {
    return readFileSync(path, "utf8");
  } catch (e) {
    fail(`cannot read ${path}: ${e.message}`);
  }
}
const resume = read(resumePath);
const job = read(jobPath);
if (!resume.trim()) fail(`${resumePath} is empty.`);
if (!job.trim()) fail(`${jobPath} is empty.`);

// Words that appear in every job post and say nothing about the skills wanted.
const STOP = new Set(
  (
    "a an and are as at be been but by can do does for from has have how i if in into is it its of on or our so such than that the their them then there these they this those to too us was we were what when where which while who will with within without you your " +
    "about across all also any around based both each etc more most new not other over per should well work working works job role roles position team teams company candidate candidates " +
    "ideal looking join help helping strong ability able experience experienced years year plus including include includes using use used must required requirements preferred nice bonus " +
    "responsibilities responsible qualifications skills skill knowledge understanding excellent great good day days week weeks time full part opportunity apply applicants equal employer benefits " +
    "salary pay range hour hours per annual location remote hybrid office based us our we're you'll you're who'll"
  ).split(/\s+/),
);

const IGNORE = new Set((ignoreArg.match(/[A-Za-z0-9+#]+/g) ?? []).map((w) => w.toLowerCase()));
for (const w of IGNORE) STOP.add(w);

const stem = (w) => {
  let s = w.toLowerCase().replace(/['’]s$/, "");
  if (s.length > 4 && s.endsWith("ies")) return s.slice(0, -3) + "y";
  if (s.length > 5 && s.endsWith("ing")) return s.slice(0, -3);
  if (s.length > 4 && s.endsWith("ed")) return s.slice(0, -2);
  if (s.length > 3 && s.endsWith("s") && !s.endsWith("ss")) return s.slice(0, -1);
  return s;
};

// Tokens keep things like "c++", "node.js", "a/b" together.
const tokenize = (text) => (text.match(/[A-Za-z][A-Za-z0-9+#.\/'’-]*[A-Za-z0-9+#]|[A-Za-z]/g) ?? []).map((t) => t.replace(/[.]+$/, ""));

function terms(text) {
  const counts = new Map(); // stemmed key -> { term, count }
  const add = (key, term) => {
    const cur = counts.get(key);
    if (cur) cur.count++;
    else counts.set(key, { term, count: 1 });
  };
  for (const line of text.split(/\r?\n/)) {
    const toks = tokenize(line);
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      const lower = t.toLowerCase();
      if (STOP.has(lower) || lower.length < 2 || (lower.length < 3 && !/[A-Z+#]/.test(t))) continue;
      add(stem(lower), lower);
      const n = toks[i + 1];
      if (n && !STOP.has(n.toLowerCase()) && n.length > 1) add(`${stem(lower)} ${stem(n)}`, `${lower} ${n.toLowerCase()}`);
    }
  }
  return counts;
}

const jobTerms = terms(job);
const resumeStems = new Set();
for (const toks of resume.split(/\r?\n/).map(tokenize)) {
  for (let i = 0; i < toks.length; i++) {
    resumeStems.add(stem(toks[i]));
    if (toks[i + 1]) resumeStems.add(`${stem(toks[i])} ${stem(toks[i + 1])}`);
  }
}

// Keep single words that repeat or look like named tools (capitals, digits, + or #),
// and two-word phrases that repeat. Cap the list so it stays a checklist, not noise.
const capitalized = new Set((job.match(/\b[A-Z][A-Za-z0-9+#.]*[A-Za-z0-9+#]\b/g) ?? []).map((w) => stem(w)));
const sentenceStarts = new Set((job.match(/(?:^|[.!?:]\s+|\n\s*[-*•]?\s*)([A-Z][a-z]+)/g) ?? []).map((m) => stem(m.replace(/^[^A-Za-z]+/, ""))));
const keywords = [];
for (const [key, { term, count }] of jobTerms) {
  const isPhrase = key.includes(" ");
  const named = !isPhrase && capitalized.has(key) && !sentenceStarts.has(key);
  const techy = /[0-9+#]/.test(term) || /\.[a-z]/.test(term);
  if (isPhrase ? count >= 2 : count >= 2 || named || techy) keywords.push({ term, key, count, in_resume: resumeStems.has(key) });
}
// Drop a single word when a phrase holding it repeats just as often ("analytics" inside "google analytics").
const phrases = keywords.filter((k) => k.key.includes(" "));
for (let i = keywords.length - 1; i >= 0; i--) {
  const k = keywords[i];
  if (!k.key.includes(" ") && phrases.some((p) => p.count >= k.count && p.key.split(" ").includes(k.key))) keywords.splice(i, 1);
}
keywords.sort((a, b) => b.count - a.count || (b.key.includes(" ") ? 1 : 0) - (a.key.includes(" ") ? 1 : 0) || a.term.localeCompare(b.term));
const top = keywords.slice(0, 40);
const matched = top.filter((k) => k.in_resume);
const missing = top.filter((k) => !k.in_resume);
const weight = (list) => list.reduce((s, k) => s + k.count, 0);
const score = top.length ? Math.round((weight(matched) / weight(top)) * 100) : 0;

// Bullets: lines starting with -, *, or •. Flag the ones a hiring manager skims past.
const WEAK_OPEN = /^(?:responsible for|helped|assisted|worked on|duties included|participated in|involved in|tasked with|handled|in charge of)\b/i;
const bullets = [];
resume.split(/\r?\n/).forEach((line, i) => {
  const m = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
  if (!m) return;
  const text = m[1].trim();
  const words = text.split(/\s+/).length;
  const problems = [];
  if (!/\d/.test(text)) problems.push("no number");
  if (WEAK_OPEN.test(text)) problems.push("weak opening");
  if (words > 30) problems.push("too long");
  bullets.push({ line: i + 1, text, words, problems });
});
const weak = bullets.filter((b) => b.problems.length);

const result = {
  resume: resumePath,
  job_post: jobPath,
  match_score: score,
  keyword_count: top.length,
  matched: matched.map(({ term, count }) => ({ term, count })),
  missing: missing.map(({ term, count }) => ({ term, count })),
  bullets_total: bullets.length,
  weak_bullets: weak,
};

mkdirSync(dirname(outPath) || ".", { recursive: true });
writeFileSync(outPath, JSON.stringify(result, null, 2) + "\n");

console.log(`match-resume: match ${score}% on ${top.length} job keywords.`);
console.log(`  in your resume ${matched.length}, missing ${missing.length}${missing.length ? ": " + missing.slice(0, 8).map((k) => k.term).join(", ") : ""}`);
console.log(`  bullets ${bullets.length}, weak ${weak.length} (no number ${weak.filter((b) => b.problems.includes("no number")).length}, weak opening ${weak.filter((b) => b.problems.includes("weak opening")).length})`);
console.log(`  wrote ${outPath}`);
