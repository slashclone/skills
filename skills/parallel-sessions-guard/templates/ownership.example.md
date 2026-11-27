# Who owns which files

One lane owns each path. Other lanes read freely, but change a path only through its owner or with a lease. A new file a lane creates for its own feature belongs to that lane; name it so the owner is obvious.

## By lane

| Lane | Owns                                                     |
| ---- | -------------------------------------------------------- |
| web  | `src/web/`, `public/`, `docs/design.md`                  |
| api  | `src/api/`, `db/`, `docs/api.md`                         |
| ops  | `.github/`, `infra/`, `package.json` files and lockfiles |
| docs | `docs/` (other than the files above), `README.md`        |

## Hot files

Files many lanes need to change. Keep this list in step with `.overlap-hot-files.json`.

| File                               | Owner | Rule                                                      |
| ---------------------------------- | ----- | --------------------------------------------------------- |
| `package.json` files and lockfiles | ops   | A new dependency is agreed first; edit in a final commit  |
| `db/schema.ts`, `db/migrations/`   | api   | One migration per pull request; renumber if another lands |
| `src/api/routes/index.ts`          | api   | Append only                                               |
| `docs/ROADMAP.md`                  | docs  | Edit last, in a small final commit                        |

## Leases

A lane that needs one change in another lane's path takes a lease for one pull request without waiting: it writes `Lease: <path> from <lane>` on the Scope line of its draft pull request and tells the owning lane. The owner's session reads the diff before the merge. The lease ends when that pull request merges or closes; a second change needs a new lease.
