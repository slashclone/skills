#!/usr/bin/env node
// Look at a project's top-level files and work out the facts a CLAUDE.md needs: language,
// framework, package manager, and the exact commands to install, run, test, lint, and build.
// Usage: node scripts/detect-project.mjs [project-dir] [--out out/project-facts.json]
// Writes the facts as JSON and a first draft of CLAUDE.md next to it (CLAUDE.draft.md).
// Reads only top-level config files and CI workflow names. Never reads .env files or source code.
// Only Node built-ins.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

function fail(message) {
  console.error(`detect-project: ${message}`);
  console.error("Usage: node scripts/detect-project.mjs [project-dir] [--out out/project-facts.json]");
  process.exit(1);
}

const args = process.argv.slice(2);
let dir = ".";
let outPath = "out/project-facts.json";
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--out") outPath = args[++i] ?? fail("--out needs a path");
  else if (args[i].startsWith("--")) fail(`unknown option ${args[i]}`);
  else dir = args[i];
}
if (!existsSync(dir) || !statSync(dir).isDirectory()) fail(`${dir} is not a folder.`);

const has = (p) => existsSync(join(dir, p));
const read = (p) => {
  try {
    return readFileSync(join(dir, p), "utf8");
  } catch {
    return "";
  }
};
const top = readdirSync(dir);

const facts = {
  languages: [],
  frameworks: [],
  package_manager: null,
  commands: {},
  test_tools: [],
  lint_tools: [],
  formatters: [],
  folders: top.filter((f) => !f.startsWith(".") && f !== "node_modules" && statSync(join(dir, f)).isDirectory()).sort(),
  env_example: [".env.example", ".env.sample", ".env.template"].find(has) ?? null,
  existing_claude_md: has("CLAUDE.md"),
  ci_workflows: has(".github/workflows") ? readdirSync(join(dir, ".github/workflows")).filter((f) => /\.ya?ml$/.test(f)).sort() : [],
  monorepo: false,
  notes: [],
};

// JavaScript and TypeScript
if (has("package.json")) {
  let pkg;
  try {
    pkg = JSON.parse(read("package.json"));
  } catch {
    fail("package.json is not valid JSON.");
  }
  facts.languages.push(has("tsconfig.json") ? "TypeScript" : "JavaScript");
  const pm = has("pnpm-lock.yaml") ? "pnpm" : has("yarn.lock") ? "yarn" : has("bun.lockb") || has("bun.lock") ? "bun" : "npm";
  facts.package_manager = pkg.packageManager ? pkg.packageManager.split("@")[0] : pm;
  const run = (s) => (facts.package_manager === "npm" ? `npm run ${s}` : `${facts.package_manager} ${s}`);
  facts.commands.install = facts.package_manager === "npm" ? (has("package-lock.json") ? "npm ci" : "npm install") : `${facts.package_manager} install`;
  const scripts = pkg.scripts ?? {};
  const pick = (names) => names.find((n) => scripts[n]);
  const map = { dev: ["dev", "start:dev", "serve", "start"], test: ["test", "test:unit"], lint: ["lint"], typecheck: ["typecheck", "type-check", "tsc"], format: ["format", "fmt"], build: ["build"], e2e: ["e2e", "test:e2e"] };
  for (const [k, names] of Object.entries(map)) {
    const n = pick(names);
    if (n) facts.commands[k] = n === "test" && facts.package_manager === "npm" ? "npm test" : run(n);
  }
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const fw = [["next", "Next.js"], ["nuxt", "Nuxt"], ["@sveltejs/kit", "SvelteKit"], ["astro", "Astro"], ["@remix-run/react", "Remix"], ["vite", "Vite"], ["react", "React"], ["vue", "Vue"], ["svelte", "Svelte"], ["express", "Express"], ["fastify", "Fastify"], ["hono", "Hono"], ["electron", "Electron"], ["expo", "Expo"], ["react-native", "React Native"], ["prisma", "Prisma"], ["drizzle-orm", "Drizzle"], ["@supabase/supabase-js", "Supabase"], ["tailwindcss", "Tailwind CSS"]];
  for (const [dep, name] of fw) if (deps[dep]) facts.frameworks.push(name);
  for (const [dep, name] of [["vitest", "Vitest"], ["jest", "Jest"], ["mocha", "Mocha"], ["@playwright/test", "Playwright"], ["cypress", "Cypress"]]) if (deps[dep]) facts.test_tools.push(name);
  if (deps.eslint || top.some((f) => f.startsWith("eslint.config") || f.startsWith(".eslintrc"))) facts.lint_tools.push("ESLint");
  if (deps["@biomejs/biome"] || has("biome.json")) facts.lint_tools.push("Biome");
  if (deps.prettier || top.some((f) => f.startsWith(".prettierrc") || f.startsWith("prettier.config"))) facts.formatters.push("Prettier");
  if (pkg.workspaces || has("pnpm-workspace.yaml") || has("turbo.json") || has("nx.json")) facts.monorepo = true;
  if (pkg.engines?.node) facts.notes.push(`Node version: ${pkg.engines.node}`);
  if (!facts.commands.test) facts.notes.push("No test script in package.json. Ask how the project is tested, or suggest adding one.");
}

// Python
const pyproject = read("pyproject.toml");
if (pyproject || has("requirements.txt") || has("setup.py")) {
  facts.languages.push("Python");
  const pm = has("uv.lock") ? "uv" : has("poetry.lock") ? "poetry" : pyproject.includes("[tool.pdm") ? "pdm" : "pip";
  facts.package_manager ??= pm;
  const pre = pm === "uv" ? "uv run " : pm === "poetry" ? "poetry run " : "";
  facts.commands.install ??= pm === "uv" ? "uv sync" : pm === "poetry" ? "poetry install" : has("requirements.txt") ? "pip install -r requirements.txt" : "pip install -e .";
  const reqs = pyproject + read("requirements.txt") + read("requirements-dev.txt");
  for (const [dep, name] of [["django", "Django"], ["fastapi", "FastAPI"], ["flask", "Flask"], ["streamlit", "Streamlit"], ["pandas", "pandas"]]) if (new RegExp(`\\b${dep}\\b`, "i").test(reqs)) facts.frameworks.push(name);
  if (/\bpytest\b/.test(reqs) || has("pytest.ini") || has("tests")) {
    facts.test_tools.push("pytest");
    facts.commands.test ??= `${pre}pytest`;
  }
  if (/\bruff\b/.test(reqs) || has("ruff.toml")) {
    facts.lint_tools.push("Ruff");
    facts.commands.lint ??= `${pre}ruff check .`;
    facts.formatters.push("Ruff");
    facts.commands.format ??= `${pre}ruff format .`;
  } else if (/\bblack\b/.test(reqs)) {
    facts.formatters.push("Black");
    facts.commands.format ??= `${pre}black .`;
  }
  if (/\bmypy\b/.test(reqs)) facts.commands.typecheck ??= `${pre}mypy .`;
  if (/\bdjango\b/i.test(reqs) && has("manage.py")) facts.commands.dev ??= `${pre}python manage.py runserver`;
}

// Go, Rust, Ruby
if (has("go.mod")) {
  facts.languages.push("Go");
  facts.package_manager ??= "go";
  Object.assign(facts.commands, { install: facts.commands.install ?? "go mod download", test: facts.commands.test ?? "go test ./...", lint: facts.commands.lint ?? "go vet ./...", format: facts.commands.format ?? "gofmt -w .", build: facts.commands.build ?? "go build ./..." });
}
if (has("Cargo.toml")) {
  facts.languages.push("Rust");
  facts.package_manager ??= "cargo";
  Object.assign(facts.commands, { build: facts.commands.build ?? "cargo build", test: facts.commands.test ?? "cargo test", lint: facts.commands.lint ?? "cargo clippy", format: facts.commands.format ?? "cargo fmt" });
}
if (has("Gemfile")) {
  facts.languages.push("Ruby");
  facts.package_manager ??= "bundler";
  facts.commands.install ??= "bundle install";
  if (/\brails\b/.test(read("Gemfile"))) facts.frameworks.push("Rails");
  if (has("spec")) facts.commands.test ??= "bundle exec rspec";
}

// Make targets often hold the real commands.
const makefile = read("Makefile");
if (makefile) {
  const targets = [...makefile.matchAll(/^([a-zA-Z][\w-]*):/gm)].map((m) => m[1]);
  for (const t of ["test", "lint", "build", "dev", "run"]) if (targets.includes(t)) facts.commands[t === "run" ? "dev" : t] ??= `make ${t}`;
  facts.notes.push(`Makefile targets: ${targets.slice(0, 12).join(", ")}`);
}

if (!facts.languages.length) facts.notes.push("No known project files found. This may be a new, empty project: ask what it will be built with.");
if (facts.env_example) facts.notes.push(`${facts.env_example} lists the settings the app needs. Never read or commit the real .env.`);
if (facts.existing_claude_md) facts.notes.push("A CLAUDE.md already exists. Improve it instead of replacing it, and show the diff.");

// First draft of CLAUDE.md. Claude fills the <ask> parts with the user.
const cmdLines = Object.entries(facts.commands).map(([k, v]) => `- ${k}: \`${v}\``);
const stack = [...facts.languages, ...facts.frameworks].join(", ") || "<ask: what will this be built with?>";
const draft = `# ${"<ask: project name>"}

<ask: one or two sentences on what this project is and who it is for>

## Stack

${stack}${facts.package_manager ? `. Package manager: ${facts.package_manager}.` : ""}${facts.monorepo ? " This is a monorepo." : ""}

## Commands

${cmdLines.length ? cmdLines.join("\n") : "- <ask: how do you install, run, and test this?>"}

## Rules

- Before saying a task is done, run ${["test", "lint", "typecheck"].filter((k) => facts.commands[k]).map((k) => `\`${facts.commands[k]}\``).join(", ") || "the tests"} and fix what fails.
- Ask before adding a new dependency.
- Never read, print, or commit secrets. ${facts.env_example ? `Settings are listed in \`${facts.env_example}\`.` : ""}
- Keep changes small and focused on the task. Do not reformat files you did not change.
- <ask: anything Claude should always or never do here>

## Layout

${facts.folders.length ? facts.folders.map((f) => `- \`${f}/\`: <what lives here>`).join("\n") : "- <ask: main folders>"}
`.replace(/ +\n/g, "\n");

mkdirSync(dirname(outPath) || ".", { recursive: true });
writeFileSync(outPath, JSON.stringify(facts, null, 2) + "\n");
const draftPath = join(dirname(outPath), "CLAUDE.draft.md");
writeFileSync(draftPath, draft);

console.log(`detect-project: ${stack}${facts.package_manager ? ` (${facts.package_manager})` : ""}`);
console.log(`  commands found: ${Object.keys(facts.commands).join(", ") || "none"}`);
for (const n of facts.notes) console.log(`  note: ${n}`);
console.log(`  wrote ${outPath} and ${draftPath}`);
