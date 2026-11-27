# Turn a video into a blog post

Give it the transcript of a tutorial, talk, or interview video and get a blog post that reads on its own: a real headline, a clear opening, sections and numbered steps, and every "as you can see" rewritten for someone who is not watching. A local script does the cleanup first and flags every spot that only works on video, so nothing confusing slips into the post.

## Who it is for

YouTubers, course creators, and small businesses who make videos and want a written version for their website or newsletter. No technical skills needed.

## Example

Input: `examples/sink-drain-transcript.txt`, an invented YouTube transcript of a home repair video.

```
transcript-to-draft: 283 words in, 248 in the draft, about 1 minute read.
  sections 4, paragraphs 6, fillers removed 2
  to rewrite for readers: 3 visual reference(s); video-only asks removed: 3
  numbers to keep exact: $4, 12 inches, 8 seconds
```

Claude then wrote `examples/sink-drain-blog-post.md`: a headline, a "you need" list, four step sections with the P-trap steps as a numbered list, and "right here" rewritten as "on the back of the drain pipe".

## What it can access

- Reads transcripts from `videos/` (and the sample in `examples/`).
- Writes the draft and report to `out/` and the post to `videos/`.
- Runs one script, `scripts/transcript-to-draft.mjs`, which uses only Node built-ins.
- No network and no API keys. Nothing is published.
