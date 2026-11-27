# Recipe Box

A web app where home cooks save recipes, scale them by servings, and build a shopping list. Used by a few hundred people; keep it simple and fast.

## Stack

TypeScript, Next.js, React, Supabase, Tailwind CSS. Package manager: pnpm.

## Commands

- install: `pnpm install`
- dev: `pnpm dev`
- test: `pnpm test`
- lint: `pnpm lint`
- typecheck: `pnpm typecheck`
- build: `pnpm build`

## Rules

- Before saying a task is done, run `pnpm test`, `pnpm lint`, `pnpm typecheck` and fix what fails.
- Ask before adding a new dependency.
- Never read, print, or commit secrets. Settings are listed in `.env.example`.
- Keep changes small and focused on the task. Do not reformat files you did not change.
- Never change database tables by hand; write a new migration in `supabase/migrations/`.
- Use the Tailwind theme colors, never raw hex values.
- Open a pull request for every change; do not push to `main`.

## Layout

- `src/`: the app (pages in `src/app/`, shared pieces in `src/components/`)
- `tests/`: Vitest tests, one file per module
