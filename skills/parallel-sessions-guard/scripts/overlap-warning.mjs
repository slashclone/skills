#!/usr/bin/env node
// Claude Code PreToolUse hook for Edit, Write, and NotebookEdit. Before a session edits a file
// that another session is also changing, it names that session's work, so this one reads it
// first. Two sources:
//
// 1. Open pull requests that change the file (from `gh pr list`). The list is cached for a few
//    minutes in the repository's shared git folder, so most edits cost no network call. Bot
//    pull requests (Dependabot, Renovate) are left out. Without `gh` or a network, this part
//    is skipped.
// 2. Other worktrees with a change to the file and no pull request yet. Each session's hook
//    notes the files it is about to edit in its own record, `overlap-warning-edits/<branch>.json`
//    in the shared git folder (one writer per file, so sessions never race). Before an edit it
//    reads the other branches' records and names a branch whose worktree still has a change to
//    the same file (committed or not). Records older than LOCAL_MS, and branches or worktrees
//    that are gone, are ignored. Reading records is far faster than scanning every worktree.
//
// For hot files (the ones many sessions edit: package files, lockfiles, CI) it asks the session
// to agree on who changes the file before going on. The hot list is a setting: a JSON array of
// patterns in `.overlap-hot-files.json` at the repository root (see the kit's templates).
// The base branch is `main`, or the OVERLAP_BASE environment variable.
//
// It warns, never blocks: whatever goes wrong, it exits 0. Each warning repeats at most every
// half hour for the same file and branch. Node standard library only.
//
// `node overlap-warning.mjs --check <case.json> [--report <out.json>]` runs the matching and the
// messages on a saved case (open pull requests, edit records, a path and a branch) with no git
// and no network, to try settings or test the kit.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const CACHE_MS = 3 * 60_000;
export const REPEAT_MS = 30 * 60_000;
/** How long an edit record counts: a working day. Older ones belong to a stopped session. */
export const LOCAL_MS = 12 * 60 * 60_000;

const CACHE_FILE = "overlap-warning-prs.json";
const RECORDS_DIR = "overlap-warning-edits";
const HOT_CONFIG = ".overlap-hot-files.json";

/** Used when the repository has no hot-file setting. */
export const DEFAULT_HOT = [
  "package.json",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  ".github/workflows/",
  ".claude/settings.json",
];

/**
 * A pattern to a regular expression, gitignore style: `*` within one folder, `**` across
 * folders, a trailing `/` for everything under a folder, and a pattern with no `/` matches
 * that name in any folder.
 */
export function patternToRegExp(pattern) {
  let p = String(pattern).trim();
  const folder = p.endsWith("/");
  if (folder) p = p.slice(0, -1);
  const anyDepth = !p.includes("/");
  if (p.startsWith("/")) p = p.slice(1);
  let re = "";
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === "*" && p[i + 1] === "*") {
      if (p[i + 2] === "/") {
        re += "(?:.*/)?";
        i += 2;
      } else {
        re += ".*";
        i += 1;
      }
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`${anyDepth ? "(^|/)" : "^"}${re}${folder ? "/" : "$"}`);
}

export const isHot = (path, patterns = DEFAULT_HOT) =>
  patterns.some((p) => patternToRegExp(p).test(path));

const BOT = /dependabot|renovate|\[bot\]/i;

/** Open pull requests, other than this branch's own and bots', that change `path`. */
export function overlapsFor(prs, path, branch) {
  return prs.filter(
    (pr) =>
      pr.headRefName !== branch &&
      !BOT.test(pr.author ?? "") &&
      Array.isArray(pr.files) &&
      pr.files.includes(path),
  );
}

/** What the session is told about open pull requests. */
export function message(path, overlaps, hot) {
  const list = overlaps.map((pr) => `#${String(pr.number)} (${pr.headRefName}): ${pr.title}`);
  const one = overlaps.length === 1;
  const head = `${one ? "Another open pull request also changes" : "Other open pull requests also change"} ${path}: ${list.join("; ")}.`;
  const them = one ? "that pull request's change" : "their changes";
  return hot
    ? `${head} Many sessions edit this file. Read ${them} to it, and comment there before going on, so the changes do not collide.`
    : `${head} Read ${them} to this file first (\`gh pr diff ${String(overlaps[0]?.number)}\`), so the changes do not collide.`;
}

/** A branch's record file name: one file per branch, safe on every file system. */
export const recordName = (branch) => `${encodeURIComponent(branch)}.json`;

/** This branch's record with `path` noted as edited `now`, and entries past their time dropped. */
export function noteEdit(record, branch, worktree, path, now) {
  const files = {};
  for (const [p, at] of Object.entries(plain(record?.files))) {
    if (typeof at === "number" && now - at < LOCAL_MS) files[p] = at;
  }
  files[path] = now;
  const warned = {};
  for (const [k, at] of Object.entries(plain(record?.warned))) {
    if (typeof at === "number" && now - at < REPEAT_MS) warned[k] = at;
  }
  return { branch, worktree, files, warned };
}

/** An object to read entries from, whatever a file held (another session wrote it). */
const plain = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

/** A record from another session that is safe to act on and show: sane branch, absolute path. */
const wellFormed = (r) =>
  r &&
  typeof r.branch === "string" &&
  r.branch.length > 0 &&
  r.branch.length <= 200 &&
  /^[\w./-]+$/.test(r.branch) &&
  typeof r.worktree === "string" &&
  isAbsolute(r.worktree) &&
  r.worktree.length <= 1000 &&
  !/[\n\r]/.test(r.worktree);

/** Quotes one word for a POSIX shell, so a pasted command stays one command. */
export const shq = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;

/**
 * Other branches' records that noted `path` within LOCAL_MS, leaving out this branch and the
 * branches an open pull request already names for this file (that warning says it better).
 */
export function localCandidates(records, path, branch, now, prBranches) {
  return records.filter(
    (r) =>
      wellFormed(r) &&
      r.branch !== branch &&
      !prBranches.has(r.branch) &&
      typeof plain(r.files)[path] === "number" &&
      now - r.files[path] < LOCAL_MS,
  );
}

/** What the session is told about branches with no pull request yet. */
export function localMessage(path, others, now, hot, base = "main") {
  const list = others.map((r) => {
    const mins = Math.max(1, Math.round((now - r.files[path]) / 60_000));
    const ago = mins < 90 ? `${String(mins)} min` : `${String(Math.round(mins / 60))} h`;
    return `${r.branch} (${ago} ago, in ${r.worktree})`;
  });
  const one = others.length === 1;
  const head = `${one ? "Another session's branch has" : "Other sessions' branches have"} a change to ${path} with no pull request yet: ${list.join("; ")}.`;
  const read = `Read it first (\`git -C ${shq(others[0]?.worktree)} diff ${shq(`origin/${base}`)} -- ${shq(path)}\`)`;
  return hot
    ? `${head} Many sessions edit this file. ${read}, and agree with that session, or whoever coordinates your sessions, who changes it before going on.`
    : `${head} ${read}, so the changes do not collide.`;
}

// No optional locks: `git status` in another session's worktree must never take its index lock
// and fail that session's own `git add` or `commit`. Paths are literal, and nothing waits long.
const GIT_ENV = { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_LITERAL_PATHSPECS: "1" };
const GIT_OPTS = { env: GIT_ENV, timeout: 3000 };

function git(cwd, args) {
  try {
    return execFileSync("git", ["-C", cwd, ...args], {
      ...GIT_OPTS,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

/** True when `git` exits 0 (for checks whose answer is the exit code). */
function gitOk(cwd, args) {
  try {
    execFileSync("git", ["-C", cwd, ...args], { ...GIT_OPTS, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether `branch`'s worktree still has a change to `path` against the base: uncommitted,
 * untracked, or committed on the branch. False when the worktree or branch is gone, or the
 * edit was undone.
 */
function stillChanged(worktree, branch, path, worktrees, base) {
  // Only a worktree of this repository on that branch: a record cannot point the hook elsewhere.
  if (worktrees.get(worktree) !== branch) return false;
  if (git(worktree, ["status", "--porcelain", "--", path]) !== "") return true;
  const fork =
    git(worktree, ["merge-base", "HEAD", `origin/${base}`]) ||
    git(worktree, ["merge-base", "HEAD", base]);
  return fork !== "" && !gitOk(worktree, ["diff", "--quiet", fork, "HEAD", "--", path]);
}

/** This repository's worktrees and their branches, from `git worktree list`. */
function listWorktrees(root) {
  const map = new Map();
  let path = "";
  for (const line of git(root, ["worktree", "list", "--porcelain"]).split("\n")) {
    if (line.startsWith("worktree ")) path = line.slice(9);
    else if (line.startsWith("branch refs/heads/")) map.set(path, line.slice(18));
  }
  return map;
}

const MAX_RECORD_BYTES = 256 * 1024;

/** Other sessions' records: plain small files only; ones untouched for LOCAL_MS are removed. */
function readRecords(dir, now) {
  let names = [];
  try {
    names = readdirSync(dir).filter((f) => f.endsWith(".json"));
  } catch {
    return [];
  }
  const records = [];
  for (const name of names) {
    const file = join(dir, name);
    try {
      const st = lstatSync(file);
      if (!st.isFile() || st.size > MAX_RECORD_BYTES) continue;
      if (now - st.mtimeMs >= LOCAL_MS) {
        unlinkSync(file); // a finished session's record; nothing in it still counts
        continue;
      }
      records.push(readJson(file));
    } catch {
      // Gone or unreadable: skip it.
    }
  }
  return records;
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

/** The repository's hot-file patterns, or the defaults. */
function hotPatterns(root) {
  const list = readJson(join(root, HOT_CONFIG));
  return Array.isArray(list) && list.every((p) => typeof p === "string" && p.length > 0)
    ? list
    : DEFAULT_HOT;
}

/** The base branch name: OVERLAP_BASE, else `main`. */
function baseBranch() {
  const b = process.env.OVERLAP_BASE ?? "";
  return /^[\w./-]{1,100}$/.test(b) ? b : "main";
}

/** Open pull requests with their files, from the cache or `gh`; null when neither works. */
function openPrs(cacheFile, now, root) {
  const read = readJson(cacheFile);
  const cached =
    read && Array.isArray(read.prs) && read.prs.every((pr) => Array.isArray(pr?.files))
      ? { ...read, warned: plain(read.warned) }
      : null;
  if (cached && now - cached.fetchedAt < CACHE_MS) return cached;
  try {
    const raw = execFileSync(
      "gh",
      [
        "pr",
        "list",
        "--state",
        "open",
        "--limit",
        "100",
        "--json",
        "number,title,headRefName,author,files",
      ],
      { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 8000 },
    );
    const prs = JSON.parse(raw).map((pr) => ({
      number: pr.number,
      title: pr.title,
      headRefName: pr.headRefName,
      author: pr.author?.login ?? "",
      files: (pr.files ?? []).map((f) => f.path),
    }));
    const fresh = { fetchedAt: now, prs, warned: plain(cached?.warned) };
    writeFileSync(cacheFile, JSON.stringify(fresh));
    return fresh;
  } catch {
    return cached; // stale is better than nothing; null says nothing at all
  }
}

/**
 * The matching and messages for a saved case, with no git and no network. Records in the case
 * are taken as still changed (the hook checks that with git).
 */
export function checkCase(c) {
  const now = typeof c?.now === "number" ? c.now : Date.now();
  const path = String(c?.path ?? "");
  const branch = String(c?.branch ?? "");
  const patterns = Array.isArray(c?.hot) ? c.hot : DEFAULT_HOT;
  const base = typeof c?.base === "string" ? c.base : "main";
  const hot = isHot(path, patterns);
  const prOverlaps = overlapsFor(Array.isArray(c?.prs) ? c.prs : [], path, branch);
  const prBranches = new Set(prOverlaps.map((pr) => pr.headRefName));
  const local = localCandidates(
    Array.isArray(c?.records) ? c.records : [],
    path,
    branch,
    now,
    prBranches,
  );
  const messages = [];
  if (prOverlaps.length > 0) messages.push(message(path, prOverlaps, hot));
  if (local.length > 0) messages.push(localMessage(path, local, now, hot, base));
  return {
    path,
    branch,
    hot,
    pullRequests: prOverlaps.map((pr) => pr.number),
    localBranches: local.map((r) => r.branch),
    messages,
  };
}

function runCheck(args) {
  const file = args[args.indexOf("--check") + 1];
  const at = args.indexOf("--report");
  const out = at >= 0 ? args[at + 1] : "";
  const c = file ? readJson(file) : null;
  if (!c) {
    process.stderr.write("Usage: overlap-warning.mjs --check <case.json> [--report <out.json>]\n");
    process.exit(1);
  }
  const text = `${JSON.stringify(checkCase(c), null, 2)}\n`;
  if (out) {
    mkdirSync(dirname(resolve(out)), { recursive: true });
    writeFileSync(out, text);
  } else process.stdout.write(text);
}

async function main() {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  let file = "";
  let cwd = process.cwd();
  try {
    const event = JSON.parse(input);
    file = String(event?.tool_input?.file_path ?? event?.tool_input?.notebook_path ?? "");
    if (typeof event?.cwd === "string" && existsSync(event.cwd)) cwd = event.cwd;
  } catch {
    return;
  }
  if (!file) return;
  const abs = isAbsolute(file) ? file : resolve(cwd, file);
  // The file's folder (git -C needs a folder), or the nearest one that exists for a new file.
  let dir = dirname(abs);
  while (!existsSync(dir) && dirname(dir) !== dir) dir = dirname(dir);
  const root = git(existsSync(dir) ? dir : cwd, ["rev-parse", "--show-toplevel"]);
  if (!root) return;
  const path = relative(root, abs).split("\\").join("/");
  if (path.startsWith("..")) return;
  const branch = git(root, ["branch", "--show-current"]);
  const common = git(root, ["rev-parse", "--git-common-dir"]);
  if (!common) return;
  const shared = resolve(root, common);
  const cacheFile = join(shared, CACHE_FILE);
  const hot = isHot(path, hotPatterns(root));
  const base = baseBranch();
  const now = Date.now();
  const texts = [];

  // Open pull requests that change this file.
  const cache = openPrs(cacheFile, now, root);
  const prOverlaps = cache ? overlapsFor(cache.prs, path, branch) : [];
  const freshPrs = prOverlaps.filter((pr) => {
    const key = `${branch}|${path}|${String(pr.number)}`;
    return now - (cache.warned?.[key] ?? 0) >= REPEAT_MS;
  });
  if (cache && freshPrs.length > 0) {
    cache.warned ??= {};
    for (const pr of freshPrs) cache.warned[`${branch}|${path}|${String(pr.number)}`] = now;
    try {
      writeFileSync(cacheFile, JSON.stringify(cache));
    } catch {
      // A warning still goes out without the note that it went out.
    }
    texts.push(message(path, freshPrs, hot));
  }

  // Other worktrees' edits with no pull request yet, then this edit noted in this branch's record.
  if (branch) {
    const recDir = join(shared, RECORDS_DIR);
    const mine = join(recDir, recordName(branch));
    const previous = readJson(mine);
    const record = noteEdit(previous, branch, root, path, now);
    const prBranches = new Set(prOverlaps.map((pr) => pr.headRefName));
    const candidates = localCandidates(readRecords(recDir, now), path, branch, now, prBranches);
    // `checked` remembers a branch found with no change to this file at its edit time, so the
    // git calls run again only when that branch edits the file again.
    const checked = plain(previous?.checked);
    record.checked = {};
    const worktrees = candidates.length > 0 ? listWorktrees(root) : new Map();
    const others = candidates.filter((r) => {
      const key = `${path}|${r.branch}`;
      if (now - (record.warned[key] ?? 0) < REPEAT_MS) return false;
      if (checked[key] === r.files[path]) {
        record.checked[key] = checked[key];
        return false;
      }
      if (stillChanged(r.worktree, r.branch, path, worktrees, base)) return true;
      record.checked[key] = r.files[path];
      return false;
    });
    for (const r of others) record.warned[`${path}|${r.branch}`] = now;
    try {
      mkdirSync(recDir, { recursive: true });
      writeFileSync(mine, JSON.stringify(record));
    } catch {
      // Without the record, other sessions just do not hear about this edit.
    }
    if (others.length > 0) texts.push(localMessage(path, others, now, hot, base));
  }

  if (texts.length === 0) return;
  const text = texts.join("\n\n");
  process.stdout.write(
    JSON.stringify({
      systemMessage: text,
      hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: text },
    }),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--check")) runCheck(process.argv.slice(2));
  else {
    // Warn, never block: whatever goes wrong (a malformed record, a git error), exit 0.
    main().then(
      () => process.exit(0),
      () => process.exit(0),
    );
  }
}
