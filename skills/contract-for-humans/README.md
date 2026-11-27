# Understand a lease, job offer, or terms before you sign

Give it a lease, an offer letter, or a terms of service page and get back what you are agreeing to in plain words, which parts people usually negotiate, the clauses worth a closer look, and the questions to send before you sign. A local script checks the contract against a clause checklist for its type (12 clauses for a lease, 16 for a job offer, 12 for terms of service), so a missing clause shows up as clearly as a bad one.

## Who it is for

Renters, people weighing a job offer, and anyone asked to click "I agree". No technical or legal background needed.

## Example

Input: `examples/apartment-lease.txt`, an invented apartment lease.

```
contract-check: lease, 12 clauses checked.
  found 11, not mentioned 1, worth a closer look 8
  often negotiable: Rent amount and due date, Lease length and renewal, Pets
  wrote out/contract-check.json and out/contract-check.md
```

The checklist flags the automatic 12-month renewal, the $10-a-day late fee, the $400 non-refundable part of the deposit, entry "at any time", tenant-pays-all-repairs, and the cost of leaving early, and notes that renters insurance is not mentioned. Claude then writes `examples/apartment-lease-review.md`: what you are agreeing to, a table of what to ask for and how likely it is, and four questions to send the landlord.

## What it can access

- Reads the contract you give it from `docs/` (and the sample in `examples/`).
- Writes the checklist to `out/`.
- Runs one script, `scripts/contract-check.mjs`, which uses only Node built-ins.
- No network and no API keys. Your contract never leaves your computer through this kit.

For any document that is not a contract (a bill, a letter, a policy), see `@clone/explain-anything`. Not legal advice.
