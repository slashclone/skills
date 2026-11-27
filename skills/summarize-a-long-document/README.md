# Summarize a long report or PDF on one page

Give it a long report, study, or policy document and get a one-page summary: the main point, five to seven key points, the numbers that matter, what it recommends, and its caveats, each with a page reference so you can check it. A local script maps the whole document first, listing the outline, every key number with its page and line, and the sentences most likely to carry the main points, so nothing important hides on page 30.

## Who it is for

Anyone handed something too long to read now: a council report before a vote, an annual report, a research paper, a school or workplace policy. No technical skills needed.

## Example

Input: `examples/library-services-review.txt`, an invented four-page library review with page markers.

```
doc-map: 565 words, 4 pages, 11 sections.
  key numbers 35, likely main points 12, top term "year"
  wrote out/doc-map.json and out/doc-map.md
```

The map shows 11 sections from the executive summary to the conclusion, 35 numbers (41,200 cardholders, $1.42 million over five years, the $960,000 heating replacement, 2,300 visitors turned away) each with page and line, and the three recommendations. Claude then writes `examples/library-services-review-summary.md`: the main point, six key points, a table of the numbers that matter, the three asks with their costs, and the risks, each with a page reference.

## What it can access

- Reads the document you give it from `docs/` (and the sample in `examples/`).
- Writes the map to `out/`.
- Runs one script, `scripts/doc-map.mjs`, which uses only Node built-ins.
- No network and no API keys. Your document never leaves your computer through this kit.
