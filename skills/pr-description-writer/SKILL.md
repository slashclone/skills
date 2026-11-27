---
name: pr-description-writer
description: "Write a pull request title and description from the current branch. A script reads the diff and commit log, groups the changed files by area, and finds what reviewers need: migrations, new environment variables, dependency changes, removed exports and pages, UI changes that need screenshots, and linked issues; Claude asks the user only for the why and how to test, then writes a short, specific description in the repo's own PR template if there is one. Opens or updates the PR with gh only when the user says so. Use when the user says \"write the PR description\", \"open a PR\", \"summarize my changes for review\", \"draft the pull request\", or finishes a feature branch."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@slashclone/pr-description-writer): install it in one step, see what it can touch, and clone your own version there.

# Write a pull request description

Reviewers need three things: what changed, why, and what could go wrong. The diff answers the first, only you know the second, and the third hides in details people forget to mention: a migration, a new env var, a removed function someone else calls. This skill finds those details for you, asks for the why, and writes the description.

## When to use

- A feature branch is done and the user wants to open a pull request.
- "Write the PR description", "summarize this branch for review".
- Updating an open PR's description after more commits.
- Not for: release notes for users or a changelog. Say so.

## Steps

1. **Find the base branch.** Usually `main`; check with `git rev-parse --abbrev-ref origin/HEAD` if unsure, or ask. Make sure the work is committed (`git status`); if not, ask whether to describe the committed work only.
2. **Collect the facts.**

   ```bash
   mkdir -p out
   git diff "$(git merge-base main HEAD)" > out/pr.diff
   git log --format='%s%n%b%n--commit--' main..HEAD > out/pr-log.txt
   node scripts/pr-facts.mjs --diff out/pr.diff --log out/pr-log.txt --json out/pr-facts.json --md out/pr-description.md
   ```

   `out/pr-description.md` is a draft with the facts filled in and prompts where a human is needed.

3. **Read the diff yourself.** The script groups files; you explain what the change does. Skim each file group and note the behavior change in plain words.
4. **Ask, at most two questions, only what you cannot see:** "Why this change?" (the problem or request behind it) and "How did you test it?" If the commits or a linked issue already answer one, skip it.
5. **Use the repo's template.** If `.github/pull_request_template.md` (or `docs/pull_request_template.md`) exists, follow its headings instead of the default ones, keeping the facts.
6. **Write the description** in `out/pr-description.md`:
   - **Title:** under 70 characters, says what changes in words a reader would search for. Keep a conventional prefix (`feat:`, `fix:`) if the repo uses them.
   - **Summary:** one or two sentences on what changes for users and why.
   - **Changes:** grouped by area, behavior first, file names second.
   - **How to test:** numbered steps with the expected result, plus which automated tests cover it.
   - **Risk and rollout:** every migration, new env var, dependency change, removed export or page, with what to do about it. Leave the section out if there is nothing.
   - **Screenshots:** when UI files changed, a placeholder table for before and after, or the user's images.
   - **Linked issues:** `Closes #42` lines from the commits.
7. **Show it and ask** whether to open the PR. Only on a yes:

   ```bash
   gh pr create --base main --title "<title>" --body-file out/pr-description.md
   ```

   For an existing PR, use `gh pr edit --body-file out/pr-description.md`. Push the branch first only if the user says so.

## Writing rules

- Specific over complete. "Adds an Invite table and a POST /api/invites route" beats "Various improvements to teams".
- No claims you did not check: do not write "fully tested" or "no breaking changes" unless the facts show it.
- Short. Most PRs need under 250 words. Reviewers can read the diff for the rest.
- Never paste secrets, env values, or customer data into the description. Name env vars, never their values.

## Example

The bundled `examples/feature.diff` and `examples/feature-log.txt` produce the facts draft; `examples/pr-description.md` is the finished description after the two questions were answered.
