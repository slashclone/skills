// Run with: node --test scripts/overlap-warning.test.mjs (needs git for the end-to-end test).
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  LOCAL_MS,
  checkCase,
  isHot,
  localCandidates,
  localMessage,
  message,
  noteEdit,
  overlapsFor,
  patternToRegExp,
  recordName,
} from "./overlap-warning.mjs";

const prs = [
  {
    number: 41,
    title: "Search page",
    headRefName: "web-search",
    author: "someone",
    files: ["docs/plan.md", "src/web/search.tsx"],
  },
  {
    number: 42,
    title: "Rate limits",
    headRefName: "api-limits",
    author: "someone",
    files: ["docs/plan.md"],
  },
  {
    number: 43,
    title: "Bump a library",
    headRefName: "dependabot/npm_and_yarn/lib",
    author: "app/dependabot",
    files: ["package.json", "src/web/package.json"],
  },
];

test("names the other open pull requests that change the file, not this branch's own", () => {
  assert.deepEqual(
    overlapsFor(prs, "docs/plan.md", "api-limits").map((pr) => pr.number),
    [41],
  );
  assert.deepEqual(
    overlapsFor(prs, "docs/plan.md", "my-branch").map((pr) => pr.number),
    [41, 42],
  );
  assert.deepEqual(overlapsFor(prs, "src/api/x.ts", "my-branch"), []);
});

test("leaves bot pull requests out", () => {
  assert.deepEqual(overlapsFor(prs, "src/web/package.json", "my-branch"), []);
});

test("hot-file patterns work like gitignore", () => {
  assert.equal(isHot("package.json"), true);
  assert.equal(isHot("src/web/package.json"), true);
  assert.equal(isHot(".github/workflows/ci.yml"), true);
  assert.equal(isHot("src/web/page.tsx"), false);
  const mine = ["docs/plan.md", "db/migrations/", "src/**/schema.ts", "*.lock"];
  assert.equal(isHot("docs/plan.md", mine), true);
  assert.equal(isHot("other/docs/plan.md", mine), false);
  assert.equal(isHot("db/migrations/0001.sql", mine), true);
  assert.equal(isHot("src/api/db/schema.ts", mine), true);
  assert.equal(isHot("src/schema.ts", mine), true);
  assert.equal(isHot("deep/Gemfile.lock", mine), true);
  assert.equal(patternToRegExp("a.b").test("axb"), false);
});

test("hot files ask for a word in the other pull request; others ask to read it", () => {
  const hot = message("docs/plan.md", [prs[0]], true);
  assert.match(hot, /#41 \(web-search\): Search page/);
  assert.match(hot, /comment there before going on/);
  const cold = message("src/web/search.tsx", [prs[0]], false);
  assert.match(cold, /gh pr diff 41/);
  assert.doesNotMatch(cold, /comment there/);
});

const HOUR = 60 * 60_000;

test("an edit record keeps a working day of files and notes the new one", () => {
  const now = 100 * HOUR;
  const old = {
    files: { "a.ts": now - LOCAL_MS - 1, "b.ts": now - HOUR },
    warned: { k: now - 1, old: 1 },
  };
  const rec = noteEdit(old, "web-search", "/wt/web", "c.ts", now);
  assert.deepEqual(rec.files, { "b.ts": now - HOUR, "c.ts": now });
  assert.equal(rec.branch, "web-search");
  assert.equal(rec.worktree, "/wt/web");
  assert.deepEqual(rec.warned, { k: now - 1 });
  assert.equal(recordName("web/search"), "web%2Fsearch.json");
});

test("local overlaps: other branches only, recent only, not when a pull request already names them", () => {
  const now = 100 * HOUR;
  const records = [
    { branch: "mine", worktree: "/a", files: { "x.ts": now } },
    { branch: "web", worktree: "/b", files: { "x.ts": now - HOUR } },
    { branch: "old", worktree: "/c", files: { "x.ts": now - LOCAL_MS } },
    { branch: "pushed", worktree: "/d", files: { "x.ts": now } },
    { branch: "other-file", worktree: "/e", files: { "y.ts": now } },
    null,
  ];
  const found = localCandidates(records, "x.ts", "mine", now, new Set(["pushed"]));
  assert.deepEqual(
    found.map((r) => r.branch),
    ["web"],
  );
  const text = localMessage("x.ts", found, now, false);
  assert.match(text, /web \(60 min ago, in \/b\)/);
  assert.match(text, /git -C '\/b' diff 'origin\/main' -- 'x\.ts'/);
  assert.doesNotMatch(text, /coordinates/);
  assert.match(localMessage("x.ts", found, now, true, "trunk"), /coordinates/);
  assert.match(localMessage("x.ts", found, now, true, "trunk"), /'origin\/trunk'/);
});

test("a saved case gives the same answer the hook would", () => {
  const now = 100 * HOUR;
  const out = checkCase({
    now,
    path: "package.json",
    branch: "api-limits",
    prs: [{ ...prs[1], files: ["package.json"] }, prs[2]],
    records: [{ branch: "web-nav", worktree: "/w/nav", files: { "package.json": now - HOUR } }],
  });
  assert.equal(out.hot, true); // package.json is hot by default
  assert.deepEqual(out.pullRequests, []); // this branch's own and the bot's are left out
  assert.deepEqual(out.localBranches, ["web-nav"]);
  const other = checkCase({
    now,
    path: "package.json",
    branch: "x",
    prs: [{ ...prs[1], files: ["package.json"] }],
  });
  assert.equal(other.hot, true);
  assert.deepEqual(other.pullRequests, [42]);
  assert.match(other.messages[0], /Many sessions edit this file/);
});

// End to end: two worktrees of a throwaway repository, no `gh` remote, so only the local part runs.
test("warns about another worktree's change before its pull request exists", () => {
  const hook = fileURLToPath(new URL("./overlap-warning.mjs", import.meta.url));
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), "overlap-")));
  try {
    const repo = join(tmp, "repo");
    const g = (cwd, ...args) =>
      execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: "pipe" });
    execFileSync("git", ["init", "-q", "-b", "main", repo]);
    g(repo, "config", "user.email", "t@example.com");
    g(repo, "config", "user.name", "t");
    writeFileSync(join(repo, "a.ts"), "1\n");
    writeFileSync(join(repo, "b.ts"), "1\n");
    writeFileSync(join(repo, ".overlap-hot-files.json"), '["b.ts"]\n');
    g(repo, "add", ".");
    g(repo, "commit", "-qm", "init");
    const one = join(tmp, "one");
    const two = join(tmp, "two");
    g(repo, "worktree", "add", "-q", "-b", "web-one", one);
    g(repo, "worktree", "add", "-q", "-b", "api-two", two);
    const run = (cwd, file) => {
      const out = spawnSync("node", [hook], {
        input: JSON.stringify({ cwd, tool_input: { file_path: join(cwd, file) } }),
        encoding: "utf8",
        env: { ...process.env, GH_TOKEN: "", GH_HOST: "invalid.example" },
      });
      assert.equal(out.status, 0, out.stderr);
      return out.stdout ? JSON.parse(out.stdout).systemMessage : "";
    };

    assert.equal(run(one, "a.ts"), ""); // first edit: nobody else, noted for later
    writeFileSync(join(one, "a.ts"), "2\n"); // the edit lands
    const warned = run(two, "a.ts");
    assert.match(warned, /web-one/);
    assert.ok(warned.includes(`in ${one}`));
    assert.doesNotMatch(warned, /Many sessions/);
    assert.equal(run(two, "a.ts"), ""); // at most every half hour

    assert.equal(run(one, "b.ts"), ""); // noted, but the edit never landed
    assert.equal(run(two, "b.ts"), "");
    writeFileSync(join(one, "b.ts"), "2\n");
    run(one, "b.ts"); // noted again, and now it landed
    assert.match(run(two, "b.ts"), /Many sessions edit this file/); // hot by the repository's setting

    // Committed on the branch still counts.
    g(one, "commit", "-qam", "edit a and b");
    assert.equal(run(one, "a.ts"), ""); // api-two only noted a.ts, it never changed it
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("malformed records are ignored, and suggested commands are shell-quoted", () => {
  const now = 100 * HOUR;
  const bad = [
    { branch: "x; rm -rf ~", worktree: "/a", files: { "p.ts": now } },
    { branch: "ok", worktree: "relative/path", files: { "p.ts": now } },
    { branch: "ok2", worktree: "/b", files: "nope" },
    { branch: 7, worktree: "/c", files: { "p.ts": now } },
  ];
  assert.deepEqual(localCandidates(bad, "p.ts", "mine", now, new Set()), []);
  const rec = noteEdit({ files: [], warned: "x" }, "mine", "/m", "p.ts", now);
  assert.deepEqual(rec.warned, {});
  assert.deepEqual(rec.files, { "p.ts": now });
  const text = localMessage(
    "dir with space/$(x).ts",
    [{ branch: "b", worktree: "/w'q", files: { "dir with space/$(x).ts": now } }],
    now,
    false,
  );
  assert.match(text, /git -C '\/w'\\''q' diff 'origin\/main' -- 'dir with space\/\$\(x\)\.ts'/);
});

test("the hook exits 0 on input it cannot use", () => {
  const hook = fileURLToPath(new URL("./overlap-warning.mjs", import.meta.url));
  for (const input of ["not json", "{}", JSON.stringify({ tool_input: { file_path: 5 } })]) {
    assert.equal(spawnSync("node", [hook], { input, encoding: "utf8" }).status, 0);
  }
});
