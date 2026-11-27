# Test your app in a real browser before you ship

Opens every page of your app in a real browser, at desktop and phone sizes, and tells you what broke: crashes, console errors, broken images and API calls, missing titles, and layouts that spill off a phone screen. You get a screenshot of every page, tests for your main journeys, and a short QA report. The tests stay in your project, so the next check takes seconds.

**For:** anyone about to launch or demo a web app, especially one a coding agent built quickly. You do not need to know Playwright.

## Example

```text
$ node scripts/qa-routes.mjs examples/demo-app --routes examples/demo-app/qa-routes.txt
next-app: 5 pages, 5 in the smoke test.
Dynamic pages need a real example URL in --routes: /projects/[id]

$ QA_BASE_URL=http://localhost:3000 npx playwright test e2e/qa-smoke.spec.ts
  1) phone > /pricing loads cleanly
     Error: sideways scroll on a phone (px)
     Expected: <= 1
     Received:    518
  9 passed, 1 failed
```

A sample report is in `examples/qa-report.md`.

## What it can access

- Reads your project to find pages.
- Writes tests to `e2e/` and reports and screenshots to `out/qa/`. Changes app code only after you say yes.
- Runs its own script and Playwright. Installs `@playwright/test` and Chromium only after you agree.
- Opens your app at localhost, or a staging URL you name. Nothing else.

## Setup

Node 22 or later. Playwright is added on first run if you say yes.
