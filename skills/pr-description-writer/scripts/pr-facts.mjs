#!/usr/bin/env node
// Collect the facts a pull request description needs from a diff and a commit log:
// what changed, grouped by area; new env vars; dependency changes; migrations; removed
// exports and routes (possible breaking changes); UI files (screenshots wanted); linked
// issues. Writes the facts as JSON and a draft description with the facts filled in and
// the parts only a human knows (why, how to test) left as prompts.
// Reads files only. Never runs git or gh itself.
//
// Usage:
//   git diff main...HEAD > out/pr.diff
//   git log --format='%s%n%b%n--commit--' main..HEAD > out/pr-log.txt
//   node scripts/pr-facts.mjs --diff out/pr.diff --log out/pr-log.txt --json out/pr-facts.json --md out/pr-description.md

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const AREAS = [
  { area: "Tests", re: /(?:\.test\.|\.spec\.|_test\.(?:go|py)$|(?:^|\/)tests?\/|__tests__\/|(?:^|\/)e2e\/|(?:^|\/)test_[^/]+\.py$)/ },
  { area: "Data and migrations", re: /(?:migrations?\/|\.sql$|schema\.prisma$|drizzle\/|(?:^|\/)schema\.(?:ts|rb)$)/ },
  { area: "Dependencies", re: /(?:^|\/)(?:package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|requirements\.txt|poetry\.lock|pyproject\.toml|Gemfile(?:\.lock)?|go\.(?:mod|sum)|Cargo\.(?:toml|lock))$/ },
  { area: "CI and deploy", re: /(?:^\.github\/|Dockerfile|docker-compose|vercel\.json|netlify\.toml|fly\.toml|\.gitlab-ci|terraform|\.tf$)/ },
  { area: "Docs", re: /(?:\.mdx?$|(?:^|\/)docs\/|README|CHANGELOG|LICENSE)/i },
  { area: "Config", re: /(?:(?:^|\/)\.env[\w.]*$|\.config\.[cm]?[jt]s$|tsconfig.*\.json$|\.eslintrc|\.prettierrc|(?:^|\/)\.\w+rc$)/ },
  { area: "UI", re: /\.(?:tsx|jsx|vue|svelte|astro|css|scss|html)$/ },
  { area: "App code", re: /./ },
];
const UI_FILE = /\.(?:tsx|jsx|vue|svelte|astro|css|scss|html)$/;
const DEP_BLOCK = /^\s*"(dependencies|devDependencies|peerDependencies|optionalDependencies)"\s*:\s*\{/;

function parseArgs(argv) {
  const args = { diff: null, log: null, json: null, md: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (["--diff", "--log", "--json", "--md"].includes(a)) args[a.slice(2)] = argv[++i];
  }
  if (!args.diff) {
    console.error("Usage: node scripts/pr-facts.mjs --diff out/pr.diff [--log out/pr-log.txt] [--json file] [--md file]");
    process.exit(2);
  }
  return args;
}

function parseDiff(text) {
  const files = [];
  let file = null;
  for (const line of text.split("\n")) {
    if (line.startsWith("diff --git ")) {
      const m = /^diff --git a\/(.+?) b\/(.+)$/.exec(line);
      file = { path: m ? m[2] : line.slice(11), status: "modified", lines: [] };
      files.push(file);
    } else if (!file) continue;
    else if (line.startsWith("new file mode")) file.status = "added";
    else if (line.startsWith("deleted file mode")) file.status = "deleted";
    else if (line.startsWith("rename from ")) file.renamedFrom = line.slice(12);
    else if (line.startsWith("rename to ")) file.status = "renamed";
    else if (line.startsWith("+++") || line.startsWith("---") || line.startsWith("@@") || line.startsWith("index ")) continue;
    else if (line.startsWith("+")) file.lines.push({ type: "+", text: line.slice(1) });
    else if (line.startsWith("-")) file.lines.push({ type: "-", text: line.slice(1) });
    else if (line.startsWith(" ")) file.lines.push({ type: " ", text: line.slice(1) });
  }
  return files;
}

const added = (f) => f.lines.filter((l) => l.type === "+");
const removed = (f) => f.lines.filter((l) => l.type === "-");

function envVars(files) {
  const names = (list, file) => {
    const out = new Set();
    for (const l of list) {
      for (const m of l.text.matchAll(/\b(?:process\.env|import\.meta\.env|Deno\.env\.get\(|os\.environ(?:\.get)?\(?|getenv\()\s*\.?\[?["']?([A-Z][A-Z0-9_]{2,})/g)) out.add(m[1]);
      if (/(?:^|\/)\.env[\w.]*$/.test(file.path)) {
        const m = /^\s*([A-Z][A-Z0-9_]{2,})\s*=/.exec(l.text);
        if (m) out.add(m[1]);
      }
    }
    return out;
  };
  const before = new Set();
  const after = new Set();
  for (const f of files) {
    for (const n of names(removed(f), f)) before.add(n);
    for (const n of names(added(f), f)) after.add(n);
  }
  return [...after].filter((n) => !before.has(n)).sort();
}

function dependencyChanges(files) {
  const changes = [];
  for (const f of files.filter((x) => /(?:^|\/)package\.json$/.test(x.path))) {
    let block = null;
    const seen = { "+": new Map(), "-": new Map() };
    for (const l of f.lines) {
      const b = DEP_BLOCK.exec(l.text);
      if (b) {
        block = b[1];
        continue;
      }
      if (/^\s*\}/.test(l.text)) {
        block = null;
        continue;
      }
      const m = /^\s*"([^"]+)"\s*:\s*"([^"]+)"/.exec(l.text);
      if (block && m && l.type !== " ") seen[l.type].set(m[1], { version: m[2], dev: block === "devDependencies" });
    }
    for (const [name, v] of seen["+"]) {
      const old = seen["-"].get(name);
      changes.push(old ? { name, change: "upgraded", from: old.version, to: v.version, dev: v.dev } : { name, change: "added", to: v.version, dev: v.dev });
    }
    for (const [name, v] of seen["-"]) if (!seen["+"].has(name)) changes.push({ name, change: "removed", from: v.version, dev: v.dev });
  }
  return changes.sort((a, b) => a.name.localeCompare(b.name));
}

function removedExports(files) {
  const out = [];
  const exportName = /^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/;
  for (const f of files) {
    if (AREAS[0].re.test(f.path)) continue;
    const kept = new Set(added(f).map((l) => exportName.exec(l.text)?.[1]).filter(Boolean));
    for (const l of removed(f)) {
      const name = exportName.exec(l.text)?.[1];
      if (name && !kept.has(name)) out.push({ file: f.path, name });
    }
  }
  return out;
}

function removedRoutes(files) {
  return files
    .filter((f) => f.status === "deleted" && /(?:(?:^|\/)app\/(?:.*\/)?(?:page|route)\.[jt]sx?$|(?:^|\/)pages\/.+\.[jt]sx?$|\+(?:page|server)\.(?:svelte|[jt]s)$)/.test(f.path))
    .map((f) => f.path);
}

function parseLog(text) {
  if (!text) return { commits: [], issues: [] };
  const commits = text.split(/^--commit--\s*$/m).map((c) => c.trim()).filter(Boolean).map((c) => {
    const [subject, ...body] = c.split("\n");
    return { subject: subject.trim(), body: body.join("\n").trim() };
  });
  const issues = new Set();
  for (const c of commits) {
    const all = `${c.subject}\n${c.body}`;
    for (const m of all.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+((?:[\w.-]+\/[\w.-]+)?#\d+|[A-Z][A-Z0-9]+-\d+)/gi)) issues.add(`Closes ${m[1]}`);
    for (const m of all.matchAll(/(?:^|[\s(])(#\d+)\b/g)) if (![...issues].some((i) => i.endsWith(m[1]))) issues.add(`Refs ${m[1]}`);
  }
  return { commits, issues: [...issues] };
}

function suggestTitle(commits) {
  if (!commits.length) return "";
  if (commits.length === 1) return commits[0].subject;
  const types = commits.map((c) => /^(\w+)(?:\([^)]*\))?!?:/.exec(c.subject)?.[1]).filter(Boolean);
  const top = types.sort((a, b) => types.filter((t) => t === b).length - types.filter((t) => t === a).length)[0];
  return top ? `${top}: <what this changes, in the words a user would search>` : "<what this changes, in the words a user would search>";
}

function draft(facts) {
  const L = [];
  L.push(`# ${facts.title || "<title>"}`, "", "## Summary", "", "<!-- One or two sentences: what changes for users, and why. -->", "");
  L.push("## Changes", "");
  for (const [area, list] of Object.entries(facts.groups)) {
    L.push(`- **${area}:** ${list.map((f) => `\`${f.path}\`${f.status !== "modified" ? ` (${f.status})` : ""}`).join(", ")}`);
  }
  L.push("", "## How to test", "", "<!-- Steps a reviewer can follow, and what they should see. -->", "");
  L.push(`Tests: ${facts.tests.length ? `${facts.tests.length} test file${facts.tests.length > 1 ? "s" : ""} changed (${facts.tests.map((t) => `\`${t}\``).join(", ")}).` : "**no test files changed.** Say why, or add tests."}`, "");
  const risk = [];
  if (facts.migrations.length) risk.push(`- **Migration:** ${facts.migrations.map((m) => `\`${m}\``).join(", ")}. Say whether it is safe to run before the code deploys, and how to roll back.`);
  if (facts.envVars.length) risk.push(`- **New environment variables:** ${facts.envVars.map((e) => `\`${e}\``).join(", ")}. Set them in every environment before deploying.`);
  if (facts.dependencies.length) risk.push(`- **Dependencies:** ${facts.dependencies.map((d) => (d.change === "added" ? `added \`${d.name}\` ${d.to}` : d.change === "removed" ? `removed \`${d.name}\`` : `\`${d.name}\` ${d.from} to ${d.to}`) + (d.dev ? " (dev)" : "")).join(", ")}.`);
  if (facts.removedExports.length) risk.push(`- **Possibly breaking:** removed exports ${facts.removedExports.map((r) => `\`${r.name}\` (${r.file})`).join(", ")}. Check every caller.`);
  if (facts.removedRoutes.length) risk.push(`- **Removed pages or routes:** ${facts.removedRoutes.map((r) => `\`${r}\``).join(", ")}. Add redirects if anyone links to them.`);
  if (risk.length) L.push("## Risk and rollout", "", ...risk, "");
  if (facts.ui) L.push("## Screenshots", "", "<!-- UI files changed: add before and after screenshots. -->", "");
  if (facts.issues.length) L.push(...facts.issues, "");
  return L.join("\n");
}

function write(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

const args = parseArgs(process.argv.slice(2));
const files = parseDiff(readFileSync(args.diff, "utf8"));
const log = parseLog(args.log ? readFileSync(args.log, "utf8") : "");
const groups = {};
for (const f of files) {
  const area = AREAS.find((a) => a.re.test(f.path)).area;
  (groups[area] ??= []).push({ path: f.path, status: f.status });
}
const order = AREAS.map((a) => a.area);
const sortedGroups = Object.fromEntries(Object.entries(groups).sort((a, b) => ["App code", "UI", "Data and migrations", "Tests", "Dependencies", "Config", "CI and deploy", "Docs"].indexOf(a[0]) - ["App code", "UI", "Data and migrations", "Tests", "Dependencies", "Config", "CI and deploy", "Docs"].indexOf(b[0]) || order.indexOf(a[0]) - order.indexOf(b[0])));
const facts = {
  title: suggestTitle(log.commits),
  stats: { files: files.length, added: files.reduce((n, f) => n + added(f).length, 0), removed: files.reduce((n, f) => n + removed(f).length, 0) },
  groups: sortedGroups,
  tests: (groups.Tests ?? []).map((f) => f.path),
  migrations: (groups["Data and migrations"] ?? []).map((f) => f.path),
  envVars: envVars(files),
  dependencies: dependencyChanges(files),
  removedExports: removedExports(files),
  removedRoutes: removedRoutes(files),
  ui: files.some((f) => UI_FILE.test(f.path) && !AREAS[0].re.test(f.path)),
  commits: log.commits.map((c) => c.subject),
  issues: log.issues,
};
if (args.json) write(args.json, JSON.stringify(facts, null, 2) + "\n");
const md = draft(facts) + "\n";
if (args.md) write(args.md, md);
if (!args.json && !args.md) process.stdout.write(md);
else console.log(`${facts.stats.files} files, +${facts.stats.added} -${facts.stats.removed}. ${facts.commits.length} commits.`);
