# Write a PRD from your idea and notes

Give Claude your rough notes about a feature (a chat thread, tickets, a few bullet points) and get back a product requirements document with the seven sections reviewers look for: problem, users, goals, non-goals, requirements, success metrics, and open questions. Each requirement gets a priority and a Given / When / Then acceptance line, and a local script checks the draft for missing sections, vague words like "fast" or "intuitive", metrics with no target, and requirements nobody could test.

## Who it is for

Product managers, founders, and team leads who need to get a feature agreed before anyone builds it. No technical skills needed.

## Example

Input: `examples/shared-lists-notes.md`, planning notes for shared shopping lists in an invented meal-planning app.

Claude writes `examples/shared-lists-prd.md`, then the script checks it:

```
prd-check: score 100/100, ready for review.
  missing sections 0; empty 0
  requirements 6, without acceptance criteria 0, without priority 0
  metrics 3, without a target number 0
  vague words 0, placeholders 0
```

On a rougher draft the same check reports, for example, `missing sections 3: Non-goals, Users, Open questions`, the line where "intuitive" appears with a suggested fix, and the metric "More engagement" with no target number.

## What it can access

- Reads your notes and drafts in `docs/` (and the samples in `examples/`).
- Writes the PRD to `docs/` and the check report to `out/`.
- Runs one script, `scripts/prd-check.mjs`, which uses only Node built-ins.
- No network and no API keys. Your notes never leave your computer through this kit.
