---
name: hard-email-helper
description: "Write or fix a difficult email so it is clear, calm, and kind: saying no, asking for money someone owes you, making a complaint, apologizing, or pushing back on a boss or client. Use when someone says \"help me write this email\", \"how do I say no nicely\", \"they still haven't paid me back\", \"I need to complain about\", \"how do I apologize for\", \"I need to push back on my manager\", \"does this sound rude\", or pastes an angry or anxious draft."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@clone-writing/hard-email-helper): install it in one step, see what it can touch, and clone your own version there.

# Write a difficult email that is clear and kind

Hard emails go wrong in two ways: too soft, so the other person never sees the ask, or too hot, so they react to the tone instead of the point. This kit writes (or fixes) the email so the ask is plain, the tone is calm, and it includes what that kind of email needs, then checks it with a script before the person sends it themselves.

## Inputs

1. **What kind of email:** saying no (`no`), asking for money owed (`money`), a complaint (`complaint`), an apology (`apology`), pushing back (`pushback`), or something else (`other`).
2. **The facts:** who it goes to and how well they know each other, what happened, dates, amounts, order numbers.
3. **What they want to happen** after the email is read. This becomes the ask.
4. **Their draft**, if they have one. Save it to `docs/draft.txt`.

Ask for anything missing in one short message. Never make up an amount, date, or detail.

## Steps

1. **Check the draft, if there is one.** Run:

   ```bash
   node scripts/email-check.mjs docs/draft.txt out/check.json --type <type>
   ```

   It lists the asks it found, a checklist (subject line, a clear ask, length, apologies, plus what this type needs: a clear no; an exact amount, due date, and way to pay; what happened and what you want done; an apology that owns it and says what happens next; a concern with a reason and an alternative), and each hedge, heated word, all-caps word, stacked "!!" or "??", and passive-aggressive phrase with its line. Use every item as a fix list.
2. **Write the email.** Shape:
   - **Subject:** says what it is about in plain words ("Your share of the cabin, $240").
   - **First line:** the point. No warm-up paragraph.
   - **The facts:** what happened, with dates and amounts. No guessing at motives.
   - **The ask:** one specific request with a date ("Could you send it by Friday, Nov 21?").
   - **A kind close** that keeps the relationship: thanks, or what you value about them.
   - Under about 150 words. One apology at most, unless it is an apology email. No "just", no "per my last email".
   - For saying no: one short reason at most, and offer an alternative only if they truly mean it.
3. **Save it to `docs/email.txt` and run the script on it.** Fix anything in `missing` or `findings` until `ready` is true, or explain why a flag is fine here.
4. **Show the email, then a short note** on what changed and why. If the situation is heated, offer a softer and a firmer version and let the person choose.

## Output format

```markdown
**Subject:** <subject>

<email body>

---
**Why it works**
- <the ask is clear: what and by when>
- <what was cut or calmed: hedges, heat, passive-aggressive phrases>

**Before you send:** <one thing to double-check, e.g. the amount or the date>
```

## Guardrails

- Draft only. Never send, schedule, or forward the email; the person sends it themselves.
- Do not invent facts, amounts, dates, or promises. Leave a clear `[amount]` placeholder if one is missing.
- No threats, insults, or manipulation, even if asked to "make them feel bad". Offer a firm, calm version instead.
- For legal, HR, or medical disputes, keep it factual and suggest the person check with someone qualified before sending.
- Keep the email and its details local. Do not paste them into web searches or other tools.
