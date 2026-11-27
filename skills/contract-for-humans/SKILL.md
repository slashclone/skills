---
name: contract-for-humans
description: "Read a lease, job offer, or terms of service and say in plain words what you are agreeing to, what you can negotiate, and which clauses to ask about, using a clause checklist for that kind of contract. Use when someone says \"should I sign this lease\", \"review my offer letter\", \"what can I negotiate\", \"what am I agreeing to\", \"is this lease normal\", \"anything bad in these terms\", or attaches a rental agreement, job offer, employment contract, or terms of service."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@clone-documents/contract-for-humans): install it in one step, see what it can touch, and clone your own version there.

# Contract for humans

Most people sign leases, job offers, and app terms without knowing which parts are standard, which are unusual, and which they could have changed by asking. This kit checks the contract against a clause checklist for its type, then explains what the reader is agreeing to, what is worth negotiating, and the exact questions to ask before signing.

## Inputs

1. **The contract.** Pasted text or a file. Save pasted text to `docs/<short-name>.txt` so the script can read it and you can cite line numbers. For a PDF or photo, read it first and save the text you read.
2. **What kind of contract**, if the reader said: a lease, a job offer, or terms of service. The script guesses otherwise.
3. **The reader's situation**, if it changes the advice: first apartment, competing offer, has a pet, plans to freelance on the side. Ask only if it matters for a clause you found.

## Steps

1. **Run the clause checklist.**

   ```bash
   node scripts/contract-check.mjs docs/<short-name>.txt --out out
   ```

   Add `--type lease`, `--type job-offer`, `--type terms`, or `--type general` if the guess is wrong. It writes `out/contract-check.json` and `out/contract-check.md`: every checklist clause marked found (with lines, amounts, and periods) or not mentioned, how often that clause is negotiable, wording worth a closer look (auto-renewal, non-refundable fees, entry without notice, non-competes, arbitration, broad content licenses, and more), and a question to ask for each.
2. **Read the whole contract yourself.** The script finds wording, not meaning. Check what it cannot: a clause that contradicts another, a definition that changes a normal word, an amount that looks off for the area or role, something unusual that is not on the checklist.
3. **Write the review** in the format below. Rules:
   - **Plain words, short sentences.** "Indemnify" becomes "you pay their legal costs if...".
   - **Lead with what the reader agrees to:** money, time, and limits on what they can do.
   - **Negotiate only where it is realistic.** Use the checklist's "often" and "sometimes" ratings. Terms of service are rarely negotiable; say what settings or opt-outs exist instead.
   - **Every point cites its section or line.** Copy amounts and dates exactly.
   - **Missing clauses matter.** A lease with no entry notice or an offer with no vesting schedule is a question to ask.
4. **Draft the ask, if the reader wants it:** a short, polite email or message with the two or three changes that matter most. Draft only; the reader sends it.

## Output format

```markdown
# <Contract> review: what you are agreeing to

**In one sentence:** <what this contract commits the reader to>

## What you are agreeing to
- <commitment in plain words> (section 2)

## Worth negotiating
| Clause | What it says now | What to ask for | How likely |
| ------ | ---------------- | --------------- | ---------- |

## Watch out for
- **<plain name>.** <what it means for you> (line 17)

## Not in the contract (ask about these)
- <missing clause>: <question>

## Questions to send before you sign
1. ...

_This is a plain-language review, not legal advice. For large amounts, a non-compete, or anything you are unsure about, ask a lawyer or a local tenant or worker rights group._
```

## Guardrails

- Never invent a clause, amount, or date. If part of the contract is missing or unreadable, say which part.
- Do not tell the reader to sign or not sign. Explain, rate how negotiable each point is, and suggest questions.
- Do not say a clause is illegal or unenforceable. Say "rules on this vary by state or country; worth checking locally".
- Keep the contract local. Do not paste it into web searches or other tools.
- Do not repeat ID numbers, bank details, or salary figures outside the review unless the reader asks.
