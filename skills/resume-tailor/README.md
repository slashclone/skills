# Tailor your resume to a job post

Give it your resume and one job post, and get back a version that uses the employer's words for skills you really have, puts the most relevant work first, and turns vague duties into results with numbers. A local script shows the match score before and after, the keywords you are missing, and every bullet that needs a number. Nothing is made up: Claude asks you for the facts.

## Who it is for

Anyone applying for jobs who wants each application to fit the role without lying or keyword stuffing. No technical skills needed.

## Example

Input: `examples/resume.txt` (an invented marketing assistant) and `examples/job-post.txt` (an invented outdoor gear shop hiring a marketing coordinator).

```
match-resume: match 50% on 14 job keywords.
  in your resume 6, missing 8: google analytics, klaviyo, rates, report, shopify, capcut, coordinator, tiktok
  bullets 6, weak 4 (no number 4, weak opening 3)
  wrote out/match.json
```

Claude then writes `examples/tailored-resume.md`: four rewritten bullets with real numbers the person supplied, Google Analytics and open rate reporting added where they were true, and Klaviyo and TikTok listed as gaps to be ready for.

## What it can access

- Reads your resume and the job post from `career/` (and the samples in `examples/`).
- Writes the match report to `out/` and drafts to `career/`.
- Runs one script, `scripts/match-resume.mjs`, which uses only Node built-ins.
- No network and no API keys. Your resume never leaves your computer through this kit.
