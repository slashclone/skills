# Write a difficult email that is clear and kind

Tell it what you need to say (no, pay me back, this went wrong, I'm sorry, I disagree) or paste the draft you are stuck on, and get back an email that says the point in the first line, asks for one clear thing by a date, and stays calm. A small script checks the draft for hedges like "just" and "no worries if not", heated or all-caps words, passive-aggressive phrases like "per my last email", and the pieces each kind of email needs, such as an exact amount and due date when you are asking for money.

## Who it is for

Anyone putting off an email because it feels awkward: to a friend who owes you money, a landlord, a company that let you down, a boss, a family member. No technical skills needed.

## Example

Input: `examples/owed-money-draft.txt`, an invented draft asking a friend to pay back a cabin share.

```
email-check: money email, 85 words, 1 ask(s), 1 apology.
  hedges 4, heated 3, passive-aggressive 3
  missing 3: states the exact amount; gives a due date; says how to pay
  needs another pass; wrote out/check.json
```

Claude then writes `examples/owed-money-email.md`: a calm email with the amount, a due date, and how to pay, plus a short note on what was cut and why.

## What it can access

- Reads your draft from `docs/` (and the sample in `examples/`).
- Writes the check results to `out/` and the new email to `docs/`.
- Runs one script, `scripts/email-check.mjs`, which uses only Node built-ins.
- No network, no email account access, and no API keys. It never sends anything; you do.
