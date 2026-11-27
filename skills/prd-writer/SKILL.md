---
name: prd-writer
description: "Turn a product idea, notes, tickets, or a chat thread into a PRD (product requirements document) with problem, users, goals, non-goals, requirements with acceptance criteria, success metrics, and open questions, then check it for gaps and vague words. Use when someone says \"write a PRD\", \"turn these notes into a spec\", \"draft a product requirements doc\", \"one-pager for this feature\", \"is my PRD ready for review\", or pastes rough notes about a feature they want to build."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@clone-product/prd-writer): install it in one step, see what it can touch, and clone your own version there.

# Write a PRD from your idea and notes

A good PRD lets engineering, design, and leadership agree on what is being built and why before anyone starts. This kit turns rough notes into a PRD with the seven sections reviewers look for, writes every requirement so it can be tested, and runs a local check that catches what reviewers usually catch: a missing non-goals section, "fast and intuitive", a metric with no number, a requirement with no way to know it is done.

## Inputs

1. **The idea and notes.** Pasted text, chat threads, tickets, interview notes, or an old doc. Save pasted text to `docs/<feature>-notes.md`.
2. **Evidence**, if any: ticket counts, survey numbers, revenue, quotes. Use the exact numbers given.
3. **Constraints:** deadline, team size, things engineering said are hard. Ask only if the notes give none and the scope depends on it.
4. **The team's template**, if they have one. Keep its headings and fill them; the check maps common heading names (Background, Out of scope, KPIs) to the seven sections.

## Steps

1. **Sort the notes** into the seven sections: problem, users, goals, non-goals, requirements, success metrics, open questions. Anything that is a decision not yet made goes to open questions, never into requirements.
2. **Write the PRD** to `docs/<feature>-prd.md` in the format below. Rules:
   - **Problem first, in the user's words.** Who has the problem, what they do today, what it costs them. Put the evidence here.
   - **Non-goals are explicit.** Everything the notes said "not now" or "later" goes here. A PRD without non-goals invites scope creep.
   - **Every requirement has a priority (P0, P1, P2) and an acceptance line** in Given / When / Then form, nested under it.
   - **Every metric has a baseline if known, a target number, and a timeframe.**
   - **No vague words.** Replace "fast", "easy", "intuitive", "seamless", "scalable" with numbers or observable behavior.
   - **Open questions name an owner and a date** when the notes give one.
3. **Check the draft.** Run:

   ```bash
   node scripts/prd-check.mjs docs/<feature>-prd.md out/prd-check.json
   ```

   It reports missing or empty sections, requirements without acceptance criteria or priority, metrics without a target number, vague words with a suggested fix for each, and leftover TBDs, plus a score out of 100. Fix every item, or leave it on purpose and say why. Run it again until the verdict is "ready for review".
4. **Read it as a skeptical reviewer.** The script checks form, not judgment. Ask: does each requirement trace to the problem? Is anything in requirements actually a non-goal? Would an engineer know what to build from this alone?
5. **Report back** with the score, what you changed after the check, and the open questions that block the build.

## Output format

```markdown
# PRD: <feature name>

Owner: <role>. Status: draft for review. Date: <YYYY-MM-DD>.

## Problem
<who has the problem, what they do today, what it costs, with evidence>

## Users
- **<persona>:** <what they need from this>

## Goals
1. <outcome, not feature>

## Non-goals
- <what this release will not do>

## Requirements
1. **P0. <short name>.** <what the user can do>
   - Acceptance: Given <context>, when <action>, then <observable result>.

## Success metrics
- <metric>: from <baseline> to <target> by <date or timeframe>.

## Open questions
1. <question>? Owner: <role>, by <date>.
```

## Guardrails

- Never invent evidence, numbers, or quotes. If the notes have no data for a section, write what is known and add an open question.
- Do not decide open product questions (pricing, who gets access) on the team's behalf. List them with options if helpful.
- Keep customer names, emails, and ticket contents out of the PRD unless the user asks; use counts and roles.
- The doc is a draft for the user to edit and share. Do not post it anywhere.
