#!/usr/bin/env node
// Measure how someone writes from a few samples: sentence length, contractions, favorite words,
// openers, punctuation habits, and paragraph length. With --draft, measure the draft the same way
// and list where it differs from the writer's voice, so a rewrite can close each gap.
// Usage: node scripts/voice-profile.mjs <samples-folder-or-file> <out.json> [--draft <draft.txt>]
// Only Node built-ins. Never sends anything anywhere. Prints a short summary.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

function fail(message) {
  console.error(`voice-profile: ${message}`);
  console.error("Usage: node scripts/voice-profile.mjs <samples-folder-or-file> <out.json> [--draft <draft.txt>]");
  process.exit(1);
}

const args = process.argv.slice(2);
let draftPath = null;
const pos = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--draft") draftPath = args[++i] ?? fail("--draft needs a file path.");
  else pos.push(args[i]);
}
const [samplesPath, outPath] = pos;
if (!samplesPath || !outPath) fail("need a samples folder (or file) and an output JSON path.");

function readText(p) {
  try {
    return readFileSync(p, "utf8");
  } catch (e) {
    fail(`cannot read ${p}: ${e.message}`);
  }
}

let sampleFiles;
try {
  const st = statSync(samplesPath);
  sampleFiles = st.isDirectory()
    ? readdirSync(samplesPath).filter((f) => /\.(txt|md)$/i.test(f)).sort().map((f) => join(samplesPath, f))
    : [samplesPath];
} catch (e) {
  fail(`cannot open ${samplesPath}: ${e.message}`);
}
if (!sampleFiles.length) fail(`no .txt or .md files in ${samplesPath}.`);

const STOP = new Set(
  "a an the and or but if so of to in on at by for with from as is are was were be been being it its this that these those i me my we our you your he she they them their his her not no do does did have has had will would can could should just than then there here what which who when where why how all any some about into over out up down very also too more most only own same such one two get got go going".split(" "),
);
const CONTRACTION = /\b[A-Za-z]+(?:'|’)(?:s|re|ve|ll|d|m|t)\b/gi;
// Spots where a contraction would fit but the full form was used.
const UNCONTRACTED = /\b(?:I am|I have|I will|I would|you are|you will|we are|we will|they are|it is|that is|do not|does not|did not|can not|cannot|will not|would not|should not|could not|is not|are not|was not|were not|have not|has not|let us)\b/gi;

function sentencesOf(text) {
  return text
    .replace(/\r/g, "")
    .split(/\n\s*\n|(?<=[.!?])\s+(?=["'(“]?[A-Z0-9])/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => /[A-Za-z]/.test(s));
}

function round(n, d = 1) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

function profile(raw) {
  // Lines of only dashes, stars, or underscores separate samples; they are not punctuation habits.
  const text = raw.replace(/^\s*[-*_=]{3,}\s*$/gm, "");
  const sentences = sentencesOf(text);
  const words = text.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [];
  const wc = words.length || 1;
  const lens = sentences.map((s) => (s.match(/[A-Za-z][A-Za-z'’-]*/g) ?? []).length);
  const avg = lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 0;
  const sorted = [...lens].sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  // Possessives like "Dana's" also match; skip capitalized names so the rate stays honest.
  const contractions = (text.match(CONTRACTION) ?? []).filter((c) => !/^[A-Z][a-z]+(?:'|’)s$/.test(c) || /^(?:It|That|What|There|He|She|Who|Here|Let)(?:'|’)s$/.test(c));
  const uncontracted = text.match(UNCONTRACTED) ?? [];
  const contractionRate = contractions.length + uncontracted.length
    ? contractions.length / (contractions.length + uncontracted.length)
    : null;

  const freq = {};
  for (const w of words) {
    const k = w.toLowerCase().replace(/[’]/g, "'");
    if (k.length < 3 || STOP.has(k) || k.includes("'")) continue;
    freq[k] = (freq[k] ?? 0) + 1;
  }
  const favorite_words = Object.entries(freq)
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 15)
    .map(([word, count]) => ({ word, count }));

  const openFreq = {};
  for (const s of sentences) {
    const first = (s.match(/[A-Za-z][A-Za-z'’]*/) ?? [""])[0].toLowerCase();
    if (first) openFreq[first] = (openFreq[first] ?? 0) + 1;
  }
  const favorite_openers = Object.entries(openFreq)
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([word, count]) => ({ word, count }));

  const per100 = (re) => round(((text.match(re) ?? []).length / wc) * 100, 2);
  const punctuation_per_100_words = {
    exclamation: per100(/!/g),
    question: per100(/\?/g),
    semicolon: per100(/;/g),
    colon: per100(/:(?!\/\/)/g),
    dash: per100(/\u2014|\u2013| - |--/g),
    parentheses: per100(/\(/g),
    ellipsis: per100(/\.\.\.|…/g),
    comma: per100(/,/g),
  };
  const firstPerson = words.filter((w) => /^(?:i|me|my|mine|i'm|i've|i'll|i'd)$/i.test(w.replace(/’/g, "'"))).length;
  const youWords = words.filter((w) => /^(?:you|your|yours|you're|you've|you'll)$/i.test(w.replace(/’/g, "'"))).length;
  const lowercaseI = (text.match(/(?:^|\s)i(?=\s|')/g) ?? []).length;
  const longWords = words.filter((w) => w.replace(/[^A-Za-z]/g, "").length >= 9).length;

  return {
    words: words.length,
    sentences: sentences.length,
    avg_sentence_words: round(avg),
    median_sentence_words: median,
    shortest_sentence_words: sorted[0] ?? 0,
    longest_sentence_words: sorted[sorted.length - 1] ?? 0,
    short_sentence_percent: lens.length ? round((lens.filter((n) => n <= 8).length / lens.length) * 100) : 0,
    long_sentence_percent: lens.length ? round((lens.filter((n) => n >= 25).length / lens.length) * 100) : 0,
    avg_paragraph_sentences: paragraphs.length ? round(sentences.length / paragraphs.length) : 0,
    contraction_rate: contractionRate === null ? null : round(contractionRate, 2),
    contractions_used: [...new Set(contractions.map((c) => c.toLowerCase().replace(/’/g, "'")))].slice(0, 20),
    full_forms_used: [...new Set(uncontracted.map((c) => c.toLowerCase()))].slice(0, 20),
    first_person_per_100_words: round((firstPerson / wc) * 100, 2),
    you_per_100_words: round((youWords / wc) * 100, 2),
    long_word_percent: round((longWords / wc) * 100),
    lowercase_i: lowercaseI,
    punctuation_per_100_words,
    favorite_words,
    favorite_openers,
  };
}

const samplesText = sampleFiles.map(readText).join("\n\n");
const voice = profile(samplesText);
if (voice.words < 150) console.warn(`voice-profile: only ${voice.words} words of samples; 300 or more gives a steadier profile.`);

const result = { samples: sampleFiles, voice };

if (draftPath) {
  const draft = profile(readText(draftPath));
  const gaps = [];
  const v = voice;
  if (draft.avg_sentence_words > v.avg_sentence_words * 1.3)
    gaps.push(`Sentences run long: draft averages ${draft.avg_sentence_words} words, you average ${v.avg_sentence_words}. Split or trim.`);
  if (draft.avg_sentence_words < v.avg_sentence_words * 0.7)
    gaps.push(`Sentences run short: draft averages ${draft.avg_sentence_words} words, you average ${v.avg_sentence_words}. Join some.`);
  if (v.contraction_rate !== null && draft.contraction_rate !== null && v.contraction_rate - draft.contraction_rate >= 0.25)
    gaps.push(`Too formal: you contract ${Math.round(v.contraction_rate * 100)}% of the time, the draft ${Math.round(draft.contraction_rate * 100)}%. Contract: ${draft.full_forms_used.join(", ")}.`);
  if (v.contraction_rate !== null && draft.contraction_rate !== null && draft.contraction_rate - v.contraction_rate >= 0.25)
    gaps.push(`Too casual: you contract ${Math.round(v.contraction_rate * 100)}% of the time, the draft ${Math.round(draft.contraction_rate * 100)}%.`);
  for (const [mark, n] of Object.entries(v.punctuation_per_100_words)) {
    const d = draft.punctuation_per_100_words[mark];
    if (mark === "comma") continue;
    if (n === 0 && d > 0) gaps.push(`You never use ${mark} marks; the draft uses ${d} per 100 words. Remove them.`);
    else if (n >= 0.5 && d === 0) gaps.push(`You use ${mark} marks often (${n} per 100 words); the draft has none.`);
  }
  if (draft.long_word_percent > v.long_word_percent + 5)
    gaps.push(`Bigger words than you use: ${draft.long_word_percent}% long words vs your ${v.long_word_percent}%. Swap for plainer ones.`);
  if (v.first_person_per_100_words >= 2 && draft.first_person_per_100_words < v.first_person_per_100_words / 2)
    gaps.push(`You write as "I" much more (${v.first_person_per_100_words} per 100 words vs ${draft.first_person_per_100_words}).`);
  if (v.lowercase_i > 2 && draft.lowercase_i === 0) gaps.push(`You write a lowercase "i"; keep it only if the reader expects it.`);
  const favs = v.favorite_words.slice(0, 8).map((f) => f.word);
  result.draft = { source: draftPath, profile: draft, gaps, your_words_to_consider: favs };
}

mkdirSync(dirname(outPath) || ".", { recursive: true });
writeFileSync(outPath, JSON.stringify(result, null, 2) + "\n");

console.log(`voice-profile: ${sampleFiles.length} sample file(s), ${voice.words} words, ${voice.sentences} sentences.`);
console.log(`  avg sentence ${voice.avg_sentence_words} words, contractions ${voice.contraction_rate === null ? "n/a" : Math.round(voice.contraction_rate * 100) + "%"}, favorite words: ${voice.favorite_words.slice(0, 5).map((f) => f.word).join(", ") || "none yet"}`);
if (result.draft) {
  console.log(`  draft gaps ${result.draft.gaps.length}`);
  for (const g of result.draft.gaps) console.log(`  - ${g}`);
}
console.log(`  wrote ${outPath}`);
