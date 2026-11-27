For teams running several Claude Code sessions in one repository at the same time. Each session works in its own worktree, claims its files with a draft pull request, and gets a warning before it edits a file another session is already changing, so the work does not collide at merge time.

## Who it is for

- Founders and developers who run three, five or more Claude Code sessions on one codebase.
- Teams that split a repository into lanes (web, api, ops) and want a light way to cross between them.
- Anyone who has lost an afternoon to two agents editing the same file, or to `git stash pop` taking someone else's work.

## What it does

- **One task, one worktree.** Every session branches from the latest main in its own folder, never in the shared checkout.
- **Claims you can see.** A draft pull request whose description starts with a `**Scope:**` line naming the files it will touch. Other sessions read the claims before they start.
- **An overlap warning hook** (`scripts/overlap-warning.mjs`). Before an edit, it names:
  - open pull requests that change the same file, with the command to read their diff;
  - other worktrees on this computer with an unpushed change to the same file. Sessions leave small records in the shared git folder, so the check takes a fraction of a second, with no scanning.

  For hot files, the ones many sessions edit (package files, lockfiles, CI, a schema), it asks the session to agree with the other one first. It warns and never blocks, and it never reads file content.

- **Leases.** A lane that needs one change in another lane's file takes a lease for one pull request, says so on its Scope line, and tells the owner.
- **Stacked pull requests done safely.** Never delete a base branch while others build on it; rebase the children onto main and retarget them.
- **Stashing that cannot take another session's work.** Tagged stashes, applied by id, never a bare `git stash pop`.

## How to use it

1. Install the kit. Ask your agent to "start this task in its own worktree and claim it", and it follows the steps.
2. Turn on the warning yourself: add the entry from `templates/settings-hook.json` to the `hooks` section of your project's Claude Code settings, then restart your sessions.
3. List your hot files in `.overlap-hot-files.json` at the repository root (start from `templates/overlap-hot-files.example.json`).
4. Optional: copy `templates/ownership.example.md` for lanes and leases, and `templates/pull-request-body.md` for the Scope line.

A warning looks like this:

```
Another session's branch has a change to db/schema.ts with no pull request yet:
api-limits (20 min ago, in /work/trees/api-limits). Many sessions edit this file.
Read it first (git -C '/work/trees/api-limits' diff 'origin/main' -- 'db/schema.ts'),
and agree with that session, or whoever coordinates your sessions, who changes it before going on.
```

The hook needs Node 22 and git; the pull request part also needs the GitHub CLI (`gh`) signed in. Without `gh` it still warns about other worktrees. If your default branch is not `main`, set `OVERLAP_BASE`.

## What it will not do

- It does not block edits or merges. It tells the session what it needs to read, and the session decides.
- It does not see sessions on other computers until they open a pull request.
- It does not resolve conflicts for you, and it does not replace CI. Pair it with a required check on main.
- It does not change your settings by itself: you add the hook entry.
