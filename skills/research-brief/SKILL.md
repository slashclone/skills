---
name: research-brief
description: "Answer a question with a one-page research brief where every claim cites a source you can open and check, with what is still unknown said plainly. A local script checks the brief for uncited claims, broken citations, sources without links or dates, and old sources. Use when someone says \"look into this for me\", \"research whether\", \"what does the evidence say\", \"find sources on\", \"is it true that\", or needs to decide something and wants facts, not opinions."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@clone/research-brief): install it in one step, see what it can touch, and clone your own version there.

# Research brief with sources you can check

A good answer to "should I...?" or "is it true that...?" says what is known, how sure we are, and where each fact came from. This kit produces a short brief where every factual sentence has a numbered source, then checks the brief mechanically before the user sees it.

## Inputs

1. **The question,** in the user's words. If it is broad ("tell me about solar"), ask what decision it is for and narrow it to one answerable question.
2. **Context that changes the answer:** where they live, budget, timeline, what they already know or believe.
3. **How deep to go:** a quick answer (3 to 5 sources) or a thorough one (8 to 12). Default to quick.

## Steps

1. **Plan the search.** Write 3 to 6 sub-questions the answer depends on. Prefer primary and expert sources: government agencies, universities, standards bodies, peer-reviewed studies, official documentation. Use news and blogs only to find those, or for very recent events.
2. **Search and read.** Use web search and open each page you cite; never cite a page you have not read. This kit declares no network access, so Claude Code asks before each fetch. For each source note the title, who published it, the date, and the link.
3. **Write the brief** to `research/<short-question-slug>.md` in the format below:
   - Every sentence that states a fact ends with its source number, like `[2]` or `[1, 3]`.
   - Say how strong the evidence is. "One small study found" is different from "several large reviews agree".
   - Put disagreements side by side instead of picking a winner quietly.
   - Put what nobody knows yet, or what depends on the user's own situation, under "What we do not know".
4. **Check it.** Run:

   ```bash
   node scripts/check-sources.mjs research/<short-question-slug>.md out/source-check.json --today <today's date>
   ```

   It lists factual sentences with no citation, citations that point to no listed source, sources with no link or date, sources older than 3 years (`--max-age-years` changes that), sources never cited, and whether most claims rest on a single source. Fix every uncited claim and broken citation, then rerun until the verdict is `ready`. Old sources are fine when nothing newer exists; say so in the brief.
5. **Show the brief** with the short answer first, and offer to go deeper on any sub-question.

## Output format

```markdown
# <The question>

**Question:** <one sentence, with the user's situation>
**Asked:** <date>. **Short answer:** <two sentences at most, with how sure we are>

## What the evidence says
- <fact> [1]
- <fact where sources disagree: A says X [2], B says Y [3]>

## What we do not know
- <unknown, and how the user could find out>

## Sources
1. <Title>, <publisher>, <YYYY-MM-DD>. <https://link>
```

## Guardrails

- Never invent a source, quote, number, or link. If you could not find support for something, leave it out or move it to "What we do not know".
- Quote at most a short phrase from any source; summarize in your own words.
- Do not put the user's private details (names, addresses, account numbers, health details) into search queries.
- For medical, legal, or financial questions, the brief informs a conversation with a professional; say so at the top.
