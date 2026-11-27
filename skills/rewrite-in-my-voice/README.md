# Rewrite anything so it sounds like you

Share a few things you wrote yourself (emails, texts, posts) and a draft that sounds stiff, formal, or like AI wrote it. You get the draft back in your own voice, with the same facts. A small script measures how you write (sentence length, contractions, favorite words, punctuation habits) and lists every place the draft differs, so the rewrite is based on your real habits, not a guess.

## Who it is for

Anyone who wants their emails, notes, posts, or AI-drafted text to sound like them. No technical skills needed.

## Example

Input: `examples/my-writing.txt` (three invented notes by "Jo", a neighborhood volunteer) and `examples/draft.txt`, a stiff announcement.

```
voice-profile: 1 sample file(s), 161 words, 29 sentences.
  avg sentence 5.6 words, contractions 100%, favorite words: bake, bring, honestly, know, okay
  draft gaps 5
  - Sentences run long: draft averages 19.8 words, you average 5.6. Split or trim.
  - Too formal: you contract 100% of the time, the draft 0%. Contract: i am, it is, that is, do not.
  - You use exclamation marks often (1.24 per 100 words); the draft has none.
  - You use question marks often (0.62 per 100 words); the draft has none.
  - Bigger words than you use: 22.2% long words vs your 3.1%. Swap for plainer ones.
  wrote out/voice.json
```

Claude then writes `examples/draft-in-my-voice.md`: the announcement in Jo's voice, a list of what changed and why, and the facts it kept exactly.

## What it can access

- Reads your samples and draft from `docs/` (and the samples in `examples/`).
- Writes the voice profile to `out/` and the rewrite to `docs/`.
- Runs one script, `scripts/voice-profile.mjs`, which uses only Node built-ins.
- No network and no API keys. Your writing never leaves your computer through this kit.
