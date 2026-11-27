# QA report: demo app, 2026-11-07, http://localhost:3000

5 pages x 2 viewports. 9 passed, 1 failed. 2 journeys: 1 passed, 1 failed.

## Broken

- /pricing, phone: the plan table is 518px wider than the screen, so the page scrolls sideways. Screenshot: out/qa/screens/phone-pricing.png. Likely fix: app/(marketing)/pricing/page.tsx sets `width: 900px` on the table; let it stack below 640px.
- Journey "create a project": after filling the name and pressing Create project, nothing happens. Console: `TypeError: Cannot read properties of undefined (reading 'id')` from app/projects/new/actions.ts. The server action returns nothing when the name is valid.

## Worth fixing

- /dashboard, both sizes: two h1 elements (the logo and the page title). Make the logo a plain link.
- /: the hero image has no alt text.

## Checked signed out

- /dashboard and /dashboard/settings redirect to /sign-in, which loads cleanly. To check them signed in, add a test account to the local seed data and a Playwright storageState step.

## Checked and fine

- /, /sign-in, /projects/demo-project: load with no errors on desktop and phone.
- Journey "sign up": a new test account reaches the dashboard.
