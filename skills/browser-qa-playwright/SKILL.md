---
name: browser-qa-playwright
description: "QA a web app in a real browser with Playwright before shipping. Finds the app's pages from Next.js, SvelteKit, Nuxt, Astro, or Remix file routes, writes a smoke test that loads every page at desktop and phone widths and catches crashes, console errors, failed requests, missing titles and alt text, and sideways scrolling on phones, with a screenshot of each page; then writes tests for the user's key journeys (sign up, create, checkout) and a QA report. Runs against localhost or a staging URL the user names. Use when the user asks to \"test my app in the browser\", \"QA this before launch\", \"click through every page\", \"set up Playwright\", \"check nothing is broken\", or after a big UI change."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@clone-coding/browser-qa-playwright): install it in one step, see what it can touch, and clone your own version there.

# Browser QA with Playwright

Unit tests pass and the page is still blank, the button does nothing, or the layout spills off a phone screen. This skill opens every page in a real browser, the way a user would, and writes down what broke, with screenshots. The tests stay in the project so the next change gets the same check in seconds.

## When to use

- Before a launch or a demo, or after a big UI change or dependency upgrade.
- "Click through the app and tell me what is broken."
- "Set up Playwright for this project."
- Not for: load testing, or testing a site the user does not own. Only run against localhost or a staging URL the user names.

## Steps

1. **Find the pages.**

   ```bash
   node scripts/qa-routes.mjs . --out e2e/qa-smoke.spec.ts --json out/qa/routes.json
   ```

   It prints the framework, the pages it found, and any dynamic pages (`/projects/[id]`). Ask the user for one real URL for each dynamic page, put them one per line in `e2e/qa-routes.txt`, and run the command again with `--routes e2e/qa-routes.txt`. For apps without file routes (a Vite single-page app, plain HTML), ask for the list of URLs and pass it the same way.

2. **Set up Playwright if it is missing.** Check `package.json` for `@playwright/test`. If it is not there, ask before adding it, then:

   ```bash
   npm install --save-dev @playwright/test
   npx playwright install chromium
   ```

3. **Start the app.** Ask how the user runs it (`npm run dev` is common) and on which port. Let them start it, or start it in the background yourself if they agree. Wait until the home page answers.
4. **Run the smoke test.**

   ```bash
   QA_BASE_URL=http://localhost:3000 npx playwright test e2e/qa-smoke.spec.ts --reporter=list
   ```

   Pages behind sign-in redirect to the login page: they still load cleanly, but say in the report that they were checked signed out. To check them signed in, ask the user for a test account on their local app and add a Playwright `storageState` setup step. Never use a real user's account.

5. **Test the key journeys.** Ask: "What are the two or three things a user must be able to do?" (for example sign up, create a project, pay). Write one test per journey in `e2e/journeys.spec.ts` with role-based locators (`getByRole("button", { name: "Create project" })`, `getByLabel("Email")`), so the tests survive styling changes. Use test data only, and stop before any real payment or email to a real address. With a payment provider, use its test mode and published test card.
6. **Look at the screenshots.** Open `out/qa/screens/` and look at the phone ones in particular: overlapping text, buttons off screen, unreadable contrast. The checks cannot see these; you can.
7. **Write the report** in `out/qa/report.md` (format below). Each problem gets the page, the viewport, what is wrong, the screenshot path, and the likely file to fix.
8. **Offer fixes, one at a time.** Ask before changing app code. After each fix, run the failing test again.

## Output format

```markdown
# QA report: <app>, <date>, <base URL>
12 pages x 2 viewports. 21 passed, 3 failed. 2 journeys: 1 passed, 1 failed.

## Broken
- /pricing, phone: the plan table is 518px wider than the screen. screens/phone-pricing.png. Likely app/pricing/page.tsx (fixed width on the table).
- Journey "create a project": the Create button does nothing; console error "Cannot read properties of undefined (reading 'id')".

## Worth fixing
- /dashboard: two h1 elements. /about: 3 images without alt text.

## Checked and fine
- Home, sign in, settings: load cleanly on both sizes.
```

## Guardrails

- Only run against localhost or a staging URL the user names. Never point the tests at a production site with real users, and never run them in a loop against any host.
- Never enter real passwords, card numbers, or personal data. Use test accounts and the payment provider's test mode.
- Ask before installing Playwright or adding files outside `e2e/` and `out/`.
- The smoke test checks what machines can check. It does not replace looking at the screenshots or clicking through the main journey yourself.
