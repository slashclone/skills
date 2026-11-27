---
name: rewrite-in-my-voice
description: "Learn how someone writes from a few samples of their own writing, then rewrite any draft (including AI-written text) so it sounds like them, without changing the facts. Use when someone says \"make this sound like me\", \"rewrite this in my voice\", \"this sounds too stiff\", \"this sounds like AI wrote it\", \"match my style\", or shares old emails, posts, or texts and asks for a new piece to read the same way."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@clone-writing/rewrite-in-my-voice): install it in one step, see what it can touch, and clone your own version there.

# Rewrite anything so it sounds like you

People can tell when a message does not sound like the person who sent it. This kit learns a writer's habits from things they really wrote (how long their sentences run, whether they use contractions, the words they reach for, how they punctuate) and rewrites a draft to match, keeping every fact and the meaning the same.

## Inputs

1. **Writing samples.** Two to five things the person wrote themselves: emails, texts, posts, notes. About 300 words or more in total works best. Save each to `docs/samples/<name>.txt`. Ask for samples written to a similar audience as the draft (a work email voice differs from a text to a friend).
2. **The draft to rewrite.** Save it to `docs/draft.txt`.
3. **Anything that must stay fixed:** names, dates, amounts, quoted text, legal wording. Ask only if the draft has these and it is not obvious.

## Steps

1. **Measure the voice and the gaps.** Run:

   ```bash
   node scripts/voice-profile.mjs docs/samples out/voice.json --draft docs/draft.txt
   ```

   It profiles the samples (average and longest sentence, share of short sentences, contraction rate, favorite words and sentence openers, exclamation, question, dash, colon, and parenthesis habits per 100 words, use of "I" and "you") and lists `draft.gaps`: each concrete way the draft differs. Treat every gap as a to-do for the rewrite.
2. **Read the samples yourself.** The numbers miss things: greetings and sign-offs, humor, how they open a message, how direct they are, words they would never use. Note three to five of these.
3. **Rewrite the draft.** Rules:
   - Keep every fact, date, amount, name, and request. Change how it is said, not what is said.
   - Match sentence length and rhythm to the profile. Split long sentences; use contractions at the writer's rate.
   - Use the writer's greeting, sign-off, and openers when they fit. Use a favorite word only where it fits naturally; never stuff them in.
   - Match their punctuation: if they never use exclamation marks, use none.
   - Keep it about the same length as the draft unless the writer's samples are clearly shorter.
4. **Check the result.** Save it to `docs/rewrite.txt` and run the script again with `--draft docs/rewrite.txt`. Fix any gap that remains, or explain why it should stay.
5. **Show the rewrite and a short "what changed" list.** The writer has the final say.

## Output format

```markdown
## Your draft, in your voice

<rewritten text>

## What I changed to sound like you
- <change> (your samples: <evidence from the profile, e.g. "you average 6 words a sentence">)

## Kept exactly as written
- <facts, names, dates, amounts left untouched>
```

## Guardrails

- Never add facts, promises, or feelings the draft did not have.
- Only learn a voice from the person's own writing. Do not imitate a real public figure or another private person.
- Keep samples and drafts local. Do not paste them into web searches or other tools.
- If the samples are too few or too different from each other, say so and ask for more instead of guessing.
