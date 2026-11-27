---
name: project-rules-starter
description: "Write a good CLAUDE.md for a new or existing project, so Claude Code knows the stack, the exact commands to run and test it, and the house rules from the first session. A local script reads the project's config files and drafts the file with real commands; Claude asks a few questions and fills in the rest. Use when someone says \"set up Claude for this project\", \"write a CLAUDE.md\", \"Claude keeps forgetting how to run the tests\", \"make Claude follow our rules\", or starts a new project with Claude Code."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@clone/project-rules-starter): install it in one step, see what it can touch, and clone your own version there.

# Project rules starter (a good CLAUDE.md)

Claude Code reads `CLAUDE.md` at the start of every session. A short, accurate one saves the same corrections every day: which package manager, how to run the tests, what never to touch. This kit drafts one from the project's real config files, then fills the gaps by asking the user, never by guessing.

## Inputs

1. **The project folder.** Usually the current one. Works on an empty folder too (then the questions do more of the work).
2. **The user's answers** to a few questions (step 3).

## Steps

1. **Detect the facts.** Run:

   ```bash
   node scripts/detect-project.mjs . --out out/project-facts.json
   ```

   It reads only top-level config files (`package.json`, lockfiles, `tsconfig.json`, `pyproject.toml`, `requirements.txt`, `go.mod`, `Cargo.toml`, `Gemfile`, `Makefile`) and the names of CI workflow files. It finds the languages, frameworks, package manager, and the exact install, dev, test, lint, typecheck, format, and build commands, and writes `out/CLAUDE.draft.md` with `<ask: ...>` placeholders. It never opens `.env` files or source code.
2. **Check what it found.** If `existing_claude_md` is true, read the current `CLAUDE.md` and plan to improve it, not replace it. If a command looks wrong (for example `start` used as `dev`), say so.
3. **Ask at most five short questions**, only for what the files cannot tell you:
   - What is this project, and who uses it? (one or two sentences)
   - Anything Claude must always or never do here? (for example "never edit the migrations folder", "use our design tokens, no raw colors")
   - Who reviews changes, and should Claude commit, open pull requests, or leave that to you?
   - Any words or names to use or avoid in user-facing text?
   - What does each main folder hold? (skip if the names make it obvious)
4. **Write `CLAUDE.md`** from the draft and the answers. Rules for the file:
   - **Short.** Aim for under 60 lines. Claude reads it every session; every line should change behavior.
   - **Commands exactly as typed,** in backticks, from the detected facts. Do not invent a command that does not exist.
   - **Rules as instructions,** one per line, starting with a verb: "Run `pnpm test` before saying a task is done."
   - **No secrets, tokens, or personal data.** Point to `.env.example` instead.
   - Drop every `<ask: ...>` placeholder the user did not answer rather than leaving it in.
5. **Show the file and a diff** if one existed. Write it only after the user says yes. Suggest they commit it so everyone on the project gets the same rules.

## Output format

```markdown
# <Project name>

<What it is and who it is for, in one or two sentences.>

## Stack
<Languages and frameworks>. Package manager: <pm>.

## Commands
- install: `...`
- dev: `...`
- test: `...`

## Rules
- Run `<test>` and `<lint>` before saying a task is done, and fix what fails.
- Ask before adding a new dependency.
- <the user's own rules>

## Layout
- `src/`: <what lives here>
```

## Guardrails

- Never read `.env` or any file holding secrets, and never copy a secret into `CLAUDE.md`.
- Do not overwrite an existing `CLAUDE.md` without showing the change and getting a yes.
- Keep the user's own wording for their rules.
