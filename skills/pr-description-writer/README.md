# Write a pull request description from your changes

Turns your branch into a pull request description reviewers can act on. It reads the diff and commits, finds what reviewers need to know (migrations, new env vars, dependency changes, removed functions, UI changes), asks you only why you made the change and how you tested it, and writes the rest.

**For:** developers using Claude Code who would rather ship than write PR descriptions, and teams who want every PR to mention the migration and the new env var.

## Example

Input: `examples/feature.diff`, a branch that adds team invites.

The facts it found:

```markdown
## Risk and rollout
- Migration: prisma/migrations/20261107120000_invites/migration.sql.
- New environment variables: INVITE_TOKEN_SECRET, RESEND_API_KEY.
  Set them in every environment before deploying.
- Dependencies: added resend 6.1.0, zod 4.1.11 to 4.1.12.
- Possibly breaking: removed exports addMember (lib/teams.ts).
```

The finished description is in `examples/pr-description.md`.

## What it can access

- Reads your code and git history.
- Writes the draft to `out/`.
- Runs its own script and git. Runs `gh pr create` or `gh pr edit` (which talk to GitHub) only after you say yes.

## Setup

Node 22 or later and git. The GitHub CLI (`gh`) if you want it to open the PR for you.
