#!/usr/bin/env node
// Check a hard email before it is sent: is the ask clear, is the tone calm, and does it have what
// this kind of email needs (a clear no, an amount and due date, an owned apology, a next step)?
// Flags hedges, over-apologizing, heated or absolute words, passive-aggressive stock phrases,
// shouting, and length, each with its line number.
// Usage: node scripts/email-check.mjs <email.txt> <out.json> [--type no|money|complaint|apology|pushback|other]
// Only Node built-ins. Never sends anything anywhere. Prints a short summary.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const TYPES = ["no", "money", "complaint", "apology", "pushback", "other"];

function fail(message) {
  console.error(`email-check: ${message}`);
  console.error(`Usage: node scripts/email-check.mjs <email.txt> <out.json> [--type ${TYPES.join("|")}]`);
  process.exit(1);
}

const args = process.argv.slice(2);
let type = "other";
const pos = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--type") type = args[++i] ?? fail("--type needs a value.");
  else pos.push(args[i]);
}
const [inPath, outPath] = pos;
if (!inPath || !outPath) fail("need an email file and an output JSON path.");
if (!TYPES.includes(type)) fail(`unknown --type "${type}". Pick one of: ${TYPES.join(", ")}.`);

let text;
try {
  text = readFileSync(inPath, "utf8").replace(/\r/g, "");
} catch (e) {
  fail(`cannot read ${inPath}: ${e.message}`);
}

const lines = text.split("\n");
let subject = null;
const subjectMatch = text.match(/^subject:\s*(.+)$/im);
if (subjectMatch) subject = subjectMatch[1].trim();
const body = text.replace(/^subject:.*$/im, "");
const words = body.match(/[A-Za-z0-9][A-Za-z0-9'’$.,%-]*/g) ?? [];

// Each pattern: [label, regex, advice]
const HEDGES = [
  ["just", /\bjust\b/gi, "Cut \"just\"; it makes the request sound smaller than it is."],
  ["I was wondering", /\bI was (?:just )?wondering\b/gi, "Ask directly."],
  ["sorry to bother", /\bsorry (?:to bother|for bothering|to trouble)\b/gi, "You are not bothering them; drop it."],
  ["I think maybe", /\b(?:I think maybe|maybe possibly|perhaps maybe|kind of|sort of)\b/gi, "Say it plainly."],
  ["if it's not too much trouble", /\bif it(?:'|’)?s not too much (?:trouble|to ask)\b|\bif (?:at all )?possible\b/gi, "State what you need."],
  ["no worries if not", /\bno worries if not\b|\btotally fine if not\b/gi, "This invites a no. Keep it only if a no is truly fine."],
  ["does that make sense", /\bdoes (?:that|this) make sense\b/gi, "Ask a real question instead, like \"Can you confirm by Friday?\""],
];
const APOLOGIES = /\b(?:sorry|apologi[sz]e|apologies)\b/gi;
const HEAT = [
  ["always or never", /\b(?:you always|you never|every single time|every time you)\b/gi, "Absolutes start arguments. Name the specific times."],
  ["blame", /\byou (?:failed|didn't bother|ignored|refused|messed up|screwed up)\b/gi, "Describe what happened, not what they are."],
  ["loaded word", /\b(?:ridiculous|unacceptable|outrageous|absurd|incompetent|pathetic|disgusting|lazy|insane|clearly you)\b/gi, "Swap for a neutral fact."],
  ["threat", /\b(?:or else|you(?:'|’)ll regret|I will be forced to|lawyer|sue you|take legal action)\b/gi, "If there is a real consequence, state it once, calmly, with a date."],
];
const PASSIVE_AGGRESSIVE = [
  ["per my last email", /\bper my (?:last|previous) (?:email|message)\b/gi],
  ["as I said", /\bas I (?:already )?(?:said|mentioned|stated)\b/gi],
  ["friendly reminder", /\bfriendly reminder\b/gi],
  ["going forward", /\bgoing forward\b/gi],
  ["not sure if you saw", /\bnot sure if you (?:saw|got)\b/gi],
  ["thanks in advance", /\bthanks in advance\b/gi],
  ["with all due respect", /\bwith all due respect\b/gi],
];

const clip = (s) => (s.trim().length > 200 ? s.trim().slice(0, 197) + "..." : s.trim());
const findings = [];
function scan(list, kind) {
  for (const [label, re, advice] of list) {
    lines.forEach((line, i) => {
      if (/^subject:/i.test(line)) return;
      const m = line.match(re);
      if (m) findings.push({ kind, label, line: i + 1, count: m.length, text: clip(line), advice: advice ?? "Reads as passive-aggressive. Say the point directly." });
    });
  }
}
scan(HEDGES, "hedge");
scan(HEAT, "heat");
scan(PASSIVE_AGGRESSIVE, "passive-aggressive");

lines.forEach((line, i) => {
  const caps = (line.match(/\b[A-Z]{3,}\b/g) ?? []).filter((w) => !/^(?:ASAP|USD|FYI|EOD|PDF|URL|HR|CEO|LLC|INC|RSVP|AM|PM|ID)$/.test(w));
  if (caps.length) findings.push({ kind: "heat", label: "shouting", line: i + 1, count: caps.length, text: clip(line), advice: "All-caps words read as shouting." });
  const bangs = (line.match(/!/g) ?? []).length;
  if (bangs >= 2 || /!!|\?!|!\?|\?\?/.test(line)) findings.push({ kind: "heat", label: "stacked ! or ?", line: i + 1, count: bangs, text: clip(line), advice: "Use one at most in a hard email." });
});

const apologyCount = (body.match(APOLOGIES) ?? []).length;

// The ask: a question, or a sentence with a request verb.
const sentences = body.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => /[A-Za-z]/.test(s));
const askSentences = sentences.filter((s) =>
  /\?$/.test(s) ||
  /\b(?:please|could you|can you|would you|I need|I(?:'|’)d like|I am asking|I(?:'|’)m asking|let me know|I would like|I(?:'|’)m requesting|kindly)\b/i.test(s),
);
const hasDate = /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|this week|next week|end of (?:day|week|month)|by \w+ \d{1,2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}|\d{1,2}\/\d{1,2})\b/i.test(body);
const hasAmount = /[$€£]\s?\d|\b\d[\d,]*(?:\.\d\d)?\s?(?:dollars|euros|pounds)\b/i.test(body);

const TYPE_NEEDS = {
  no: [
    ["says no clearly", /\b(?:no\b|I can(?:'|’)t|I cannot|I won(?:'|’)t|I will not|I(?:'|’)m not able|I am not able|I(?:'|’)m going to pass|I(?:'|’)ll pass|have to decline|I(?:'|’)m declining|not (?:going to|able to) (?:take|do|make))/i],
    ["no long excuse (one reason at most)", null],
  ],
  money: [
    ["states the exact amount", "amount"],
    ["gives a due date", "date"],
    ["says how to pay", /\b(?:venmo|zelle|paypal|check|cheque|bank transfer|transfer|e-transfer|cash|pay (?:me|by|via|through)|invoice|account)\b/i],
  ],
  complaint: [
    ["says what happened, with a date or order detail", /\b(?:on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|order|invoice|ticket|booking|reservation|#\s?\d|\d{1,2}\/\d{1,2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2})/i],
    ["says what you want done", /\b(?:refund|replace|replacement|repair|fix|credit|reimburse|I(?:'|’)d like|I would like|please)\b/i],
    ["gives a date for a reply", "date"],
  ],
  apology: [
    ["says sorry plainly", /\b(?:I(?:'|’)m sorry|I am sorry|I apologi[sz]e)\b/i],
    ["owns it (I, not \"mistakes were made\")", /\bI (?:should have|shouldn(?:'|’)t have|was wrong|made|messed|forgot|missed|didn(?:'|’)t|did not)\b/i],
    ["says what you will do now", /\b(?:I will|I(?:'|’)ll|from now on|going to make|to make it right|I(?:'|’)ve (?:already )?(?:fixed|set|booked|sent))\b/i],
    ["no \"if you were offended\" or \"but\" apology", "no-fake-apology"],
  ],
  pushback: [
    ["names the concern", /\b(?:concern(?:ed)?|worried|risk|I(?:'|’)m not sure|I don(?:'|’)t think|I disagree|won(?:'|’)t work|trade-?off|impact)\b/i],
    ["gives a reason or fact", /\b(?:because|since|due to|the data|last time|\d+%|\d+ (?:hours|days|weeks))\b/i],
    ["offers an alternative", /\b(?:instead|alternative|what if|could we|how about|option|propose|suggest)\b/i],
  ],
  other: [],
};

const needs = [];
for (const [label, test] of TYPE_NEEDS[type]) {
  let ok;
  if (test === "amount") ok = hasAmount;
  else if (test === "date") ok = hasDate;
  else if (test === "no-fake-apology") ok = !/\b(?:if you (?:were|felt) (?:offended|hurt|upset)|sorry you feel|sorry,? but\b|sorry if)/i.test(body);
  else if (test === null) {
    const reasons = (body.match(/\b(?:because|since|as I have|due to|the reason)\b/gi) ?? []).length;
    ok = reasons <= 1;
  } else ok = test.test(body);
  needs.push({ need: label, ok });
}

const wordCount = words.length;
const length = wordCount > 200 ? "long" : wordCount < 25 ? "very short" : "ok";
const general = [
  { need: "has a subject line", ok: Boolean(subject) },
  { need: "has a clear ask or next step", ok: askSentences.length > 0 },
  { need: `length ${wordCount} words (aim for 25 to 200)`, ok: length === "ok" },
  { need: "apologizes at most once", ok: type === "apology" ? apologyCount <= 2 : apologyCount <= 1 },
];

const counts = {};
for (const f of findings) counts[f.kind] = (counts[f.kind] ?? 0) + 1;
const missing = [...general, ...needs].filter((n) => !n.ok).map((n) => n.need);

const result = {
  source: inPath,
  type,
  subject,
  words: wordCount,
  apologies: apologyCount,
  asks: askSentences,
  checklist: [...general, ...needs],
  missing,
  finding_counts: counts,
  findings,
  ready: missing.length === 0 && !counts.heat && !counts["passive-aggressive"],
};

mkdirSync(dirname(outPath) || ".", { recursive: true });
writeFileSync(outPath, JSON.stringify(result, null, 2) + "\n");

console.log(`email-check: ${type} email, ${wordCount} words, ${askSentences.length} ask(s), ${apologyCount} apolog${apologyCount === 1 ? "y" : "ies"}.`);
console.log(`  hedges ${counts.hedge ?? 0}, heated ${counts.heat ?? 0}, passive-aggressive ${counts["passive-aggressive"] ?? 0}`);
console.log(`  missing ${missing.length}${missing.length ? ": " + missing.join("; ") : ""}`);
console.log(`  ${result.ready ? "ready to send after a final read" : "needs another pass"}; wrote ${outPath}`);
