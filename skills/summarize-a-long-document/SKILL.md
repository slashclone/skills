---
name: summarize-a-long-document
description: "Turn a long report, PDF, study, or policy document into a one-page summary with the key points, the numbers that matter, and a page and line reference for every claim so the reader can check it. Use when someone says \"summarize this report\", \"give me the short version\", \"TL;DR this PDF\", \"what are the key points\", \"I don't have time to read all of this\", or attaches an annual report, research paper, council or board report, policy, or any document too long to read now."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@clone-documents/summarize-a-long-document): install it in one step, see what it can touch, and clone your own version there.

# Summarize a long document

A 40-page report usually has five things worth knowing, and they are rarely all on page one. This kit maps the whole document first (outline, every key number, the sentences most likely to carry the main points, each with its page and line) and then writes a one-page summary in which every point can be checked against the source.

## Inputs

1. **The document.** A PDF, a long text, or a web page. Save the text to `docs/<short-name>.txt`. For a PDF, keep page breaks: either the form feed characters most PDF-to-text tools write, or a line `--- page N ---` at the top of each page, so references point to real page numbers.
2. **Who the summary is for and why,** if the reader said: "I am voting on this", "I need the budget numbers", "explain it to my parents". That decides what goes first.
3. **Length,** if not one page.

## Steps

1. **Map the document.**

   ```bash
   node scripts/doc-map.mjs docs/<short-name>.txt --out out
   ```

   It writes `out/doc-map.md` and `out/doc-map.json`: the outline with each section's page, line, and word count; every money amount, percentage, large figure, and measured quantity with its page, line, and sentence; the 12 sentences most likely to carry the main points (recommendations, conclusions, changes, and sentences dense with numbers and the document's main terms); and the most used terms. Use `--top 20` for a longer list of main points.
2. **Read the sections that matter.** Start with the summary, conclusion, and recommendation sections in the outline, then every section the main points come from. The script picks by wording, not meaning: confirm each point and look for what it misses, such as a caveat in a later section or a table that contradicts the text.
3. **Write the one-page summary** in the format below:
   - **The main point first,** in one or two sentences a non-expert understands.
   - **Five to seven key points,** each with a page reference, ordered by importance to this reader.
   - **Numbers exact,** copied from the map with their references. Never round a number unless you say "about".
   - **Keep the document's own uncertainty.** "Estimated", "may", and "if delayed" stay in the summary.
   - **Say what is not covered** if the reader would expect it.
4. **Offer follow-ups:** a shorter version for a message, questions to ask the authors, or a deeper summary of one section.

## Output format

```markdown
# <Document title>: one-page summary

**Source:** <title, author, date>, <n> pages | **Read time saved:** about <n> minutes

**The main point:** <one or two sentences>

## Key points
1. <point> (p. 3)

## Numbers that matter
| Number | What it is | Where |
| ------ | ---------- | ----- |

## What it asks for or recommends
- <action, who, cost, when> (p. 3)

## Caveats and risks
- <limitation the document states> (p. 4)

_Summary of the document as written. Check the page references before relying on any number._
```

## Guardrails

- Every point and number must come from the document and carry its page or line. Never add outside facts or estimates.
- If pages were missing, unreadable, or the text was cut off, say which.
- Do not add your own opinion of the recommendations unless the reader asks; then label it clearly as yours.
- Keep the document local. Do not paste it into web searches or other tools.
