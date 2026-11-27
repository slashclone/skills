---
name: resume-tailor
description: "Tailor a resume to one job post: score keyword overlap, find the skills the post asks for that the resume never mentions, and rewrite weak bullets with real numbers, never invented ones. Use when someone says \"tailor my resume to this job\", \"does my resume match this posting\", \"what keywords am I missing\", \"make my resume fit this role\", or pastes a resume and a job description together."
license: MIT
---

> From [SlashClone](https://slashclone.dev/@clone-career/resume-tailor): install it in one step, see what it can touch, and clone your own version there.

# Tailor your resume to a job post

Most resumes get skimmed for a few seconds, often after a keyword filter. This kit makes one resume speak to one job: it uses the employer's own words for skills the person really has, moves the most relevant work to the top, and turns vague duties into results with numbers.

## Inputs

1. **The resume.** Pasted text or a file. Save it to `career/resume.md` (for a PDF or Word file, read it and save the text).
2. **The job post.** Save it to `career/job.md`.
3. **The company name and city**, so the script can ignore them as keywords. Usually in the post.
4. **Missing facts.** For each weak bullet, ask the person for the number behind it (how many, how much, how often, how fast). Never guess one.

## Steps

1. **Measure the match.** Run:

   ```bash
   node scripts/match-resume.mjs career/resume.md career/job.md out/match.json "Company Name, City"
   ```

   It lists the job post's keywords (repeated words, named tools, and repeated two-word phrases), which ones the resume already uses, which are missing, a match score weighted by how often the post repeats each one, and every bullet with no number, a weak opening ("Responsible for", "Helped", "Worked on"), or more than 30 words.
2. **Sort the missing keywords** with the person into three piles: "I have this, it is just not on my resume" (add it), "I have something close" (name the close thing honestly, such as Mailchimp for Klaviyo), and "I do not have this" (leave it out and mention it as a gap). Ask; do not assume.
3. **Rewrite weak bullets** as action verb, what you did, and the result with a number. Use only facts the person gave. If they have no number, use scope instead (how many people, stores, products, or customers).
4. **Reorder.** Put the bullets that match the post's first "What you will do" items at the top of each job. Mirror the post's wording for the same skill ("email marketing", not "e-blasts").
5. **Rerun the script** on the new version and report the score before and after. A higher score is a check, not the goal: never stuff keywords the person cannot back up in an interview.

## Output format

```markdown
# Resume tailored for <role> at <company>

**Match:** <before>% to <after>% on <n> keywords from the post.

## Changes
- <old bullet> → <new bullet> (why)

## Keywords added
- <keyword>: where it now appears

## Gaps to be ready for
- <skill the post wants that you do not have>: how to address it in a cover letter or interview

## Tailored resume
<the full resume text>
```

## Guardrails

- Never invent a job, title, date, number, tool, or degree. Every new fact comes from the person.
- Keep the person's contact details, dates, and employers exactly as given.
- Do not hide gaps with vague wording. Name them in "Gaps to be ready for" instead.
- Keep the resume and job post local. Do not paste them into web searches.
