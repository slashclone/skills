# Explain any document in plain words

Paste or attach a contract, lease, bill, insurance letter, school form, or terms of service, and get back a short explanation that starts with what you have to do, what it costs, the dates that matter, and the parts worth a second look. Every warning points to its section or line so you can check it yourself.

## Who it is for

Anyone handed something dense to read and sign or pay. No technical skills needed.

## Example

Input: `examples/gym-membership.txt`, an invented gym membership agreement.

The script lists the hard facts first:

```
doc-facts: 222 words, reading easy.
  money 4, dates 2, time periods 3, percents 1
  flagged sentences 9: fee or penalty 4, auto-renewal 1, cancellation 3, deadline 1, liability or waiver 2, change of terms 1, dispute or arbitration 1
```

Claude then writes `examples/gym-membership-explained.md`: a one-sentence summary, a cost table with a first-year total, the deadlines, five things to watch out for (it renews by itself, leaving early costs half the remaining dues, and more), and three questions to ask before signing.

## What it can access

- Reads the document you give it from `docs/` (and the sample in `examples/`).
- Writes the facts file to `out/`.
- Runs one script, `scripts/doc-facts.mjs`, which uses only Node built-ins.
- No network and no API keys. Your document never leaves your computer through this kit.

Not legal, medical, or financial advice.
