---
name: parallel-sessions-guard
description: Let several Claude Code sessions work in one repository without stepping on each other. One git worktree per task, a draft pull request with a Scope line to claim files, a hook that warns before editing a file another open pull request or another worktree is changing, one-pull-request leases on another lane's files, stacked pull requests, and stashing that never takes another session's work. Use when starting work in a repository other sessions share, when asked to "run sessions in parallel", "avoid merge conflicts between agents", "claim this work", "set up the overlap warning", or "stack this pull request".
---

> From [SlashClone](https://slashclone.dev/@slashclone/parallel-sessions-guard): install it in one step, see what it can touch, and clone your own version there.

# Parallel sessions without collisions

Several sessions in one repository collide in three ways: two edit the same file at once, one overwrites another's checkout, or one merges something that breaks a branch built on it. Each rule below closes one of those. Replace `<repo>`, `<branch>`, `<base>` and the example lanes (`web`, `api`) with your own.

## 1. One task, one worktree

Never edit in the shared checkout, and never on the default branch. Each task gets its own branch in its own worktree, made from the latest base:

```
git fetch origin
git worktree add ../<repo>-<branch> -b <branch> origin/main
```

Work, commit and push only from that folder. Commit only your own files, and edit files other sessions touch with the Edit tool, never a shell redirect or a script that rewrites them.

## 2. Claim the work with a draft pull request

As soon as you know the scope, before most of the edits:

1. Read the other claims: `gh pr list --state open --json number,title,headRefName,isDraft,body`. Each description starts with a `**Scope:**` line. If one names the files you need, read that pull request first and agree who changes what.
2. Push the branch and open a draft whose description starts with your own Scope line, naming the files or folders you will touch. Copy `templates/pull-request-body.md`.

   ```
   git push -u origin <branch>
   gh pr create --draft --title "<what it does>" --body-file <your filled-in copy>
   ```

3. Keep the Scope line true as the work grows (`gh pr edit --body-file`). Mark the pull request ready (`gh pr ready`) only when the work is done.

## 3. The overlap warning

`scripts/overlap-warning.mjs` is a Claude Code PreToolUse hook on Edit, Write and NotebookEdit. Before an edit it tells the session, without blocking:

- which **open pull requests** also change that file (from `gh pr list`, cached for three minutes in the repository's shared git folder; bot pull requests left out), with the command to read their diff;
- which **other worktrees** have a change to that file and no pull request yet. Every session's hook notes the files it edits in a small record, one file per branch in the shared git folder, so sessions never race; a record counts for twelve hours, and only while that worktree still changes the file.

For a **hot file**, one many sessions edit, it asks the session to comment on the other pull request, or agree with the other session, before going on. Each warning repeats at most every half hour. Without `gh` it still does the local part. It never reads or stores file content, only branch names, worktree paths and file paths, all on this computer.

To set it up:

1. Installing a hook changes Claude Code's own settings, so the person does it, not you. Show them the entry in `templates/settings-hook.json` for the `hooks` section of the project's Claude Code settings file, and let them make the change. The path in it assumes the kit is installed in the project at `.claude/skills/parallel-sessions-guard/`; tell them the right path if it lives elsewhere. Hooks load when a session starts, so every running session needs a restart.
2. Copy `templates/overlap-hot-files.example.json` to `.overlap-hot-files.json` at the repository root, commit it, and list your own hot files. Patterns work like `.gitignore`: `*` within a folder, `**` across folders, a trailing `/` for a whole folder, and a name with no `/` matches in any folder. Without the file, the hot files are package files, lockfiles, CI workflows and Claude Code settings.
3. If your default branch is not `main`, set `OVERLAP_BASE` to its name in the environment the sessions run in.
4. Check it: `node --test scripts/overlap-warning.test.mjs` (needs git; it builds a throwaway repository). To see what a given situation would produce, write a case file and run `node scripts/overlap-warning.mjs --check <case.json>`; the kit's tests in `kit.json` show the case format.

When the warning names a pull request or branch, read its change to that file before you edit. If you both need the same lines, comment on the other pull request (or ask the person running the sessions) and settle who goes first.

## 4. Hot files go last

Edit hot files in a small final commit, and update the branch from the base right before it merges (`git fetch origin && git rebase origin/main`), so the change to the hot file is as small and as fresh as it can be.

## 5. Leases on another lane's files

If your team splits the repository into lanes, keep an ownership map (example: `templates/ownership.example.md`, with lanes `web`, `api`, `ops`, `docs`). A lane changes another lane's path only through its owner or with a lease:

- Take the lease yourself, for one pull request, without waiting: add `Lease: <path> from <lane>` to your Scope line, and tell the owning lane on its open pull request or wherever lanes talk.
- The owner's session reads the diff before the merge.
- The lease ends when that pull request merges or closes. A second change needs a new lease.

## 6. Stacked pull requests

A stacked pull request is based on another branch instead of main.

- **Never merge the bottom pull request with `--delete-branch`,** and keep "automatically delete head branches" off in the repository settings. Deleting a base branch closes every pull request based on it, and a closed pull request cannot be retargeted.
- After the bottom one merges (as a squash), move each child onto main and retarget it:

  ```
  git fetch origin
  git rebase --onto origin/main <old base tip> <child-branch>
  git push --force-with-lease origin <child-branch>
  gh pr edit <child-pr> --base main
  ```

  `<old base tip>` is the last commit of the base branch before it merged (`git rev-parse origin/<base>` while it still exists).

- Delete the old branches only after the whole stack is in.

## 7. Never a bare `git stash`

The stash list is shared by every worktree of a repository, so `git stash pop` can take another session's work. Prefer a temporary commit (`git commit -m "WIP"`, later `git reset --soft HEAD~1`). If you must stash:

1. `git stash push -u -m "<unique tag>"`
2. Note your entry's id at once: `git stash list --format='%H %gs'`
3. Restore with `git stash apply <that id>`, never `pop`.
4. Drop it by finding its current `stash@{n}` by your tag first: `git stash drop stash@{n}`.

## 8. After the merge

Remove your worktree (`git worktree remove ../<repo>-<branch>`) and the local branch, once nothing else is based on it. Rebase and retarget anything stacked on it (section 6).
