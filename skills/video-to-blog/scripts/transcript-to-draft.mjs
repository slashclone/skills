#!/usr/bin/env node
// Turn a video transcript into a blog post skeleton: timestamps and "um"s out, sentences grouped
// into paragraphs and sections, and every spot that only works on video flagged for a rewrite
// ("as you can see", "right here", "smash that like button"). Also lists the numbers to keep exact.
// Reads YouTube's "Show transcript" text (time on one line, words on the next), SRT, WebVTT,
// "[00:12:30] Speaker: text" lines, or plain paragraphs with no times.
// Usage: node scripts/transcript-to-draft.mjs <transcript> <draft.md>
// Also writes draft-report.json next to <draft.md>. Only Node built-ins. Prints a short summary.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, basename } from "node:path";

function fail(message) {
  console.error(`transcript-to-draft: ${message}`);
  console.error("Usage: node scripts/transcript-to-draft.mjs <transcript> <draft.md>");
  process.exit(1);
}

const [inPath, outPath] = process.argv.slice(2);
if (!inPath || !outPath) fail("need a transcript file and an output markdown path.");

let raw;
try {
  raw = readFileSync(inPath, "utf8");
} catch (e) {
  fail(`cannot read ${inPath}: ${e.message}`);
}

// ---------- parsing ----------
const TS = String.raw`\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?`;
const CUE_RE = new RegExp(`^\\s*(${TS})\\s*-->\\s*(${TS})`);
const LINE_RE = new RegExp(`^\\s*[\\[(]?(${TS})[\\])]?\\s*(?:[-|\\u2013\\u2014]\\s*)?(.*)$`);
const SPEAKER_RE = /^((?:[A-Z][\w.'-]*|\d+)(?: (?:[A-Z][\w.'-]*|\d+)){0,3})\s*:\s+(.*)$/;

const toSec = (ts) => ts.replace(",", ".").split(":").map(Number).reduce((a, b) => a * 60 + b, 0);

function parseTranscript(input) {
  const text = (input.charCodeAt(0) === 0xfeff ? input.slice(1) : input).replace(/\r\n?/g, "\n");
  const segs = [];
  if (/-->/.test(text)) {
    for (const block of text.split(/\n\s*\n/)) {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      const i = lines.findIndex((l) => CUE_RE.test(l));
      if (i < 0) continue;
      const m = lines[i].match(CUE_RE);
      let body = lines.slice(i + 1).join(" ");
      let speaker = null;
      const v = body.match(/<v(?:\.[\w.-]+)?\s+([^>]+)>/);
      if (v) speaker = v[1].trim();
      body = body.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      const s = body.match(SPEAKER_RE);
      if (s) [, speaker, body] = s;
      if (body) segs.push({ start: toSec(m[1]), end: toSec(m[2]), speaker, text: body });
    }
  } else {
    for (const line of text.split("\n")) {
      const t = line.trim();
      if (!t) continue;
      const m = t.match(LINE_RE);
      if (m) {
        let body = m[2].trim();
        let speaker = null;
        const s = body.match(SPEAKER_RE);
        if (s) [, speaker, body] = s;
        segs.push({ start: toSec(m[1]), end: null, speaker, text: body });
      } else if (segs.length) {
        const last = segs[segs.length - 1];
        if (!last.text && !last.speaker) {
          const s = t.match(SPEAKER_RE);
          if (s) {
            last.speaker = s[1];
            last.text = s[2];
            continue;
          }
        }
        last.text = (last.text + " " + t).trim();
      }
    }
    segs.sort((a, b) => a.start - b.start);
    for (let i = 0; i < segs.length; i++) {
      const next = segs[i + 1];
      const words = segs[i].text.split(/\s+/).filter(Boolean).length;
      segs[i].end = next ? next.start : segs[i].start + Math.max(2, Math.round(words / 2.5));
    }
  }
  let prev = null;
  for (const s of segs) {
    if (!s.speaker) s.speaker = prev ?? "Unknown";
    prev = s.speaker;
  }
  return segs.filter((s) => s.text);
}

let segs = parseTranscript(raw);
const timed = segs.length > 0;
if (!timed) {
  // No timestamps: treat each paragraph as one segment.
  let prev = null;
  segs = raw
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((p) => {
      const s = p.match(SPEAKER_RE);
      const speaker = s ? s[1] : prev ?? "Unknown";
      prev = speaker;
      return { start: null, end: null, speaker, text: s ? s[2] : p };
    });
}
if (!segs.length) fail(`no transcript text found in ${inPath}.`);

const pad = (n) => String(n).padStart(2, "0");
const fmt = (sec) => (sec == null ? null : sec >= 3600 ? `${Math.floor(sec / 3600)}:${pad(Math.floor((sec % 3600) / 60))}:${pad(Math.floor(sec % 60))}` : `${pad(Math.floor(sec / 60))}:${pad(Math.floor(sec % 60))}`);
const wordsOf = (t) => t.split(/\s+/).filter(Boolean).length;

// ---------- sentences ----------
let fillers = 0;
const HUM = /(^|\s)(?:u+m+|u+h+|e+r+m+)[,.]?(?=\s|$)/gi;
const sentences = [];
let carry = null;
for (const s of segs) {
  const text = (" " + s.text + " ").replace(HUM, (m, lead) => {
    fillers++;
    return lead;
  }).replace(/\s+/g, " ").trim();
  // Captions often split one sentence across lines; join until it ends.
  const parts = text.split(/(?<=[.!?])\s+/);
  for (const part of parts) {
    if (carry && carry.speaker === s.speaker) {
      carry.text += " " + part;
    } else {
      if (carry) sentences.push(carry);
      carry = { at: s.start, speaker: s.speaker, text: part };
    }
    if (/[.!?]["')]?$/.test(carry.text)) {
      sentences.push(carry);
      carry = null;
    }
  }
}
if (carry) sentences.push(carry);
for (const s of sentences) s.text = s.text.replace(/^([a-z])/, (c) => c.toUpperCase());

// ---------- flags ----------
const VISUAL = /\b(?:as you can see|you can see (?:here|that|this|how)|right here|over here|down here|up here|like this|like so|this (?:one|thing|part|button|bit|guy)\b|look at (?:this|that)|on (?:the )?screen|watch (?:this|what)|see (?:this|that|how)|i'?ll show you)\b/i;
const CTA = /\b(?:subscribe|like (?:this|the) video|smash|hit (?:the|that) (?:like|bell)|notification bell|in the comments|comment below|links? (?:is |are )?(?:below|in the description)|description below|see you (?:next time|in the next)|welcome (?:back )?to (?:the|my) channel|thanks for watching)\b/i;
const TRANSITION = /^(?:okay,? )?(?:so,? )?(?:first(?:ly)?|second(?:ly)?|third(?:ly)?|next|finally|step (?:\d+|one|two|three|four|five)|the (?:first|second|third|next|last|final) (?:thing|step)|let'?s (?:talk|move|start|get)|now let'?s|moving on|once that'?s)\b/i;
const NUMBER = /\b\d+(?:[.,/]\d+)?\s?(?:%|percent|inch(?:es)?|feet|foot|cm|mm|minutes?|hours?|seconds?|days?|weeks?|cups?|parts?|tablespoons?|teaspoons?|grams?|g|kg|lbs?|pounds?|ounces?|oz|degrees?|dollars?)?(?=\W|$)|\$\d+(?:\.\d{2})?/gi;

const visualRefs = [];
const videoCtas = [];
const kept = [];
for (const s of sentences) {
  if (CTA.test(s.text)) {
    videoCtas.push({ at: fmt(s.at), text: s.text });
    continue;
  }
  if (VISUAL.test(s.text)) {
    visualRefs.push({ at: fmt(s.at), text: s.text });
    s.visual = true;
  }
  kept.push(s);
}
const numbers = [...new Set(kept.flatMap((s) => (s.text.match(NUMBER) ?? []).map((n) => n.trim())))];

// ---------- paragraphs and sections ----------
const sections = [];
let section = null;
let para = null;
let sectionWords = 0;
for (const s of kept) {
  const startsSection = !section || (TRANSITION.test(s.text) && sectionWords >= 40);
  if (startsSection) {
    section = { at: fmt(s.at), opens_with: s.text, paragraphs: [] };
    sections.push(section);
    sectionWords = 0;
    para = null;
  }
  const w = wordsOf(s.text);
  if (!para || para.speaker !== s.speaker || para.sentences >= 4 || para.words + w > 90) {
    para = { at: fmt(s.at), speaker: s.speaker, text: [], sentences: 0, words: 0 };
    section.paragraphs.push(para);
  }
  para.text.push(s.visual ? `${s.text} [rewrite: shown on video]` : s.text);
  para.sentences++;
  para.words += w;
  sectionWords += w;
}

const speakers = [...new Set(kept.map((s) => s.speaker))].filter((s) => s !== "Unknown");
const wordsIn = segs.reduce((a, s) => a + wordsOf(s.text), 0);
const wordsDraft = kept.reduce((a, s) => a + wordsOf(s.text), 0);
const firstLine = raw.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
const title = timed && !new RegExp(TS).test(firstLine) && !/^WEBVTT/.test(firstLine) && firstLine.length <= 120 ? firstLine : basename(inPath).replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");

const md = [`# DRAFT: ${title}`, "", `<!-- From ${inPath}. ${wordsDraft} words, about ${Math.max(1, Math.round(wordsDraft / 230))} minute read. Replace section headings, rewrite every [rewrite] marker. -->`, ""];
sections.forEach((sec, i) => {
  md.push(`## Section ${i + 1}${sec.at ? ` (${sec.at})` : ""}`, "");
  for (const p of sec.paragraphs) {
    const who = speakers.length > 1 ? `**${p.speaker}:** ` : "";
    md.push(`${p.at ? `<!-- ${p.at} -->\n` : ""}${who}${p.text.join(" ")}`, "");
  }
});

const report = {
  source: inPath,
  timestamps: timed,
  speakers,
  words_in: wordsIn,
  words_in_draft: wordsDraft,
  reading_minutes: Math.max(1, Math.round(wordsDraft / 230)),
  fillers_removed: fillers,
  sections: sections.map((s, i) => ({ number: i + 1, at: s.at, opens_with: s.opens_with.slice(0, 120), paragraphs: s.paragraphs.length })),
  visual_refs: visualRefs,
  video_ctas_removed: videoCtas,
  numbers_to_keep_exact: numbers,
};

mkdirSync(dirname(outPath) || ".", { recursive: true });
writeFileSync(outPath, md.join("\n").replace(/\n+$/, "") + "\n");
const reportPath = join(dirname(outPath) || ".", "draft-report.json");
writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");

console.log(`transcript-to-draft: ${wordsIn} words in, ${wordsDraft} in the draft, about ${report.reading_minutes} minute read.`);
console.log(`  sections ${sections.length}, paragraphs ${sections.reduce((a, s) => a + s.paragraphs.length, 0)}, fillers removed ${fillers}`);
console.log(`  to rewrite for readers: ${visualRefs.length} visual reference(s); video-only asks removed: ${videoCtas.length}`);
console.log(`  numbers to keep exact: ${numbers.length ? numbers.join(", ") : "none"}`);
console.log(`  wrote ${outPath} and ${reportPath}`);
