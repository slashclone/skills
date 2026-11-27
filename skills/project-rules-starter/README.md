# Set up a CLAUDE.md so Claude follows your project's rules

Claude Code reads `CLAUDE.md` at the start of every session. This kit writes a short, accurate one for your project: the stack, the exact commands to install, run, and test it, and your own rules. A script reads your config files for the facts; Claude asks a few questions for the rest and shows you the file before saving it.

## Who it is for

Anyone starting a project with Claude Code, or tired of telling Claude the same things every session. Works for JavaScript and TypeScript, Python, Go, Rust, and Ruby projects, and for an empty folder.

## Example

`examples/recipe-app/` is an invented Next.js project. The script finds:

```
detect-project: TypeScript, Next.js, React, Supabase, Tailwind CSS (pnpm)
  commands found: install, dev, test, lint, typecheck, build
  note: Node version: >=22
  note: .env.example lists the settings the app needs. Never read or commit the real .env.
```

After three questions, Claude writes `examples/CLAUDE.example.md`: 35 lines with the real commands, the user's rules (migrations only, theme colors only, pull requests for every change), and what each folder holds.

## What it can access

- Reads top-level config files in your project (`package.json`, lockfiles, `pyproject.toml`, `go.mod`, `Cargo.toml`, `Gemfile`, `Makefile`, and similar) and the names of files in `.github/workflows/`. Never `.env` files or your source code.
- Writes `out/project-facts.json`, `out/CLAUDE.draft.md`, and, after you say yes, `CLAUDE.md`.
- Runs one script, `scripts/detect-project.mjs`, which uses only Node built-ins.
- No network and no API keys.
