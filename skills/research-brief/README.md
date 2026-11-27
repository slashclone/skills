# Research a question with sources you can check

Ask a question and get a one-page brief: a short answer first, then what the evidence says with a numbered source on every fact, then what is still unknown. Before you see it, a script checks that every factual sentence has a source, every source has a link and a date, and nothing rests on one old page.

## Who it is for

Anyone deciding something or checking a claim: buying a big item, choosing a treatment to ask a doctor about, writing a school paper, settling an argument. Students and researchers too.

## Example

`examples/heat-pump-brief.md` answers "Is a heat pump worth it for a 1990s house in a cold climate?" with five cited points, two unknowns, and four sources (invented, on `example` sites). The check:

```
check-sources: ready. 5 claims, 5 cited, 4 sources from 4 sites.
  older than 3 years: 4 (2023-06-01)
```

A draft with problems gets a list to fix instead:

```
check-sources: needs work. 2 claims, 1 cited, 2 sources from 1 sites.
  uncited claims with facts: line 4
  citations with no matching source: [3] line 5
  sources with no link: 2
```

## What it can access

- Searches the web and opens pages through Claude's normal tools. The kit declares no network access, so Claude Code asks you before each fetch.
- Writes the brief to `research/` and the check result to `out/`.
- Runs one script, `scripts/check-sources.mjs`, which uses only Node built-ins and never goes online.
- No API keys.
