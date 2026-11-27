---
name: explain-anything
description: "Explain a document, contract, bill, letter, or form in plain words: what it says, what it asks of you, what it costs, the dates that matter, and what to ask before you sign or pay. Use when someone says \"explain this to me\", \"what does this mean\", \"is there anything bad in this\", \"what am I agreeing to\", \"summarize this letter\", or pastes or attaches a lease, terms of service, insurance letter, medical bill, school form, or anything written in dense language."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@clone/explain-anything): install it in one step, see what it can touch, and clone your own version there.

# Explain anything in plain words

People sign, pay, and agree to things they never fully read because the wording is hard. This kit turns any document into a short plain-language explanation that leads with what the reader has to do, pay, or watch out for, and points back to the exact lines so they can check.

## Inputs

1. **The document.** Pasted text, or a file. Save pasted text to `docs/<short-name>.txt` so the script can read it and you can quote line numbers. For a PDF or image, read it first and save the text you read.
2. **What the reader wants to know**, if they said. "Can I cancel?" or "how much will this cost me?" changes what goes first.
3. **Who the reader is in the document** (tenant, employee, patient, customer, parent). Ask only if it is not obvious.

## Steps

1. **Pull out the hard facts first.** Run:

   ```bash
   node scripts/doc-facts.mjs docs/<short-name>.txt out/facts.json
   ```

   It lists every amount of money, date, time period ("within 10 days", "30 days' notice"), and percentage, plus each sentence that carries an obligation, fee or penalty, auto-renewal, cancellation term, deadline, waiver, arbitration clause, data sharing, or a right to change the terms, with its line number. It also rates how hard the text is to read. Use it as a checklist: every item in `money`, `dates`, `periods`, and `flagged` must be covered or consciously left out of your explanation.
2. **Read the whole document yourself.** The script finds wording, not meaning. Look for what it cannot: something missing that is usually there, a definition that changes a common word, two clauses that conflict.
3. **Write the explanation** in the format below. Rules:
   - **Plain words.** Short sentences. Explain any term the reader would not use at a kitchen table ("indemnify" becomes "you pay their legal costs if...").
   - **Lead with what the reader does, pays, or risks.** Background goes last or nowhere.
   - **Point to the source.** Every "watch out" item names its section or line, so the reader can check you.
   - **Numbers are exact.** Copy amounts and dates from the document; never round or estimate. If a cost depends on something unknown, say what it depends on.
   - **Neutral.** Say what the document says. Mark your own judgment as "worth asking about", never "this is illegal" or "this is a scam".
4. **Answer the reader's question directly** if they asked one, before the general explanation.
5. **Offer next steps:** questions to ask the other side, a calendar list of the dates, or a short email asking for a change. Draft only; the reader sends anything.

## Output format

```markdown
# <Document> in plain words

**In one sentence:** <what this document is and does to the reader>

## What you have to do
- <action>, by <date> (section 3)

## What it costs
| What | Amount | When |
| ---- | ------ | ---- |

## Dates and deadlines
- <date or period>: <what happens> (line 12)

## Watch out for
- **<plain name of the term>.** <what it means for you in one or two sentences> (section 2)

## Questions worth asking before you sign or pay
1. ...

_This is a plain-language explanation, not legal, medical, or financial advice. For anything with large money or legal stakes, check with a professional._
```

## Guardrails

- Never invent a clause, amount, or date. If the text is cut off or unreadable, say which part you could not read.
- Do not tell the reader to sign, not sign, pay, or not pay. Explain, flag, and suggest questions.
- Keep the document local. Do not paste it into web searches or other tools.
- If the document holds account numbers, ID numbers, or health details, do not repeat them in the explanation unless the reader asks.
