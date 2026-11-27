---
name: video-to-blog
description: "Turn a video transcript into a blog post people can read: a real headline, an opening that says what the reader gets, sections, steps as numbered lists, and every \"as you can see\" or \"right here\" rewritten so it makes sense without the video. Use when someone says \"turn my video into a blog post\", \"write an article from this YouTube video\", \"make this tutorial readable\", \"transcript to blog\", or shares a transcript of a tutorial, talk, or interview video."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@clone-media/video-to-blog): install it in one step, see what it can touch, and clone your own version there.

# Video to blog post

A transcript is not a blog post: it rambles, it points at things the reader cannot see, and it ends with "smash that like button". This kit turns one video into one article that stands on its own, keeps the creator's voice and every fact, and reads in a few minutes. (To cut one long piece into many social posts instead, use a repurposing kit.)

## Inputs

1. **The transcript.** YouTube's "Show transcript" text, SRT, VTT, timestamped lines, or plain text. Save it to `videos/<name>.txt`.
2. **Who reads the blog** and what they would search for. Ask once if unclear.
3. **The video link**, if the post should embed or link it.
4. **Length wanted**, if any. Default: as long as the content needs, usually 500 to 1200 words.

## Steps

1. **Build the skeleton.** Run:

   ```bash
   node scripts/transcript-to-draft.mjs videos/<name>.txt out/<name>-draft.md
   ```

   It strips timestamps and "um"s, joins caption fragments into sentences, groups them into paragraphs and sections (cut at "first", "next", "finally", "let's talk about"), marks every sentence that only works on video with `[rewrite: shown on video]`, removes video-only asks (subscribe, like, comments, "welcome back to the channel"), and writes `out/draft-report.json` with the numbers and amounts to keep exact.
2. **Rewrite each `[rewrite]` marker** so a reader understands without the picture: say where the thing is and what it looks like ("right here" becomes "on the back of the drain pipe, under the sink"). If the transcript does not say what was shown, write `[add photo: ...]` instead of guessing.
3. **Write the post** in the format below:
   - **Headline** in the words people search for; no clickbait.
   - **Opening** of 2 or 3 sentences: the problem and what the reader will be able to do.
   - **Sections** with headings that say what happens in them. Turn spoken step sequences into numbered lists and "you need" lines into a short list.
   - **Cut** repetition, filler, and asides that do not help the reader. Keep the creator's voice and opinions.
4. **Check facts against the report:** every item in `numbers_to_keep_exact` appears in the post unchanged, or was left out on purpose. No new facts, tools, or advice that are not in the video.

## Output format

```markdown
# <Headline>

<2 or 3 sentence opening: problem, what the reader will get>

**You need:** <items, if any>

## <Section heading>
<paragraphs, numbered steps where the video gave steps>

## <Section heading>
...

_Adapted from the video "<title>"<: link, if given>._
```

## Guardrails

- Never add facts, measurements, product names, or safety advice that are not in the transcript. If something important seems missing, ask the creator.
- Keep quotes and numbers exact.
- Only adapt videos the user made or has the right to republish. If it looks like someone else's video, ask.
- Do not publish anything. Hand the post back for the user to post.
