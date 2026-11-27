# Claude skills from SlashClone

Skills for Claude that do one job well, from the house collection on [SlashClone](https://slashclone.dev), where people share, install, and clone the skills and workflows they build with Claude. Every kit there is scanned before it is listed, and its page shows what it can touch (files, commands, websites, keys).

Each folder in `skills/` is a skill: a `SKILL.md`, the one script it runs, and examples. The `kit.json` beside it lists the permissions the skill needs and its tests.

## Install

- **From SlashClone:** open a skill's page below and choose Install. It works in Claude Code, claude.ai, and the Claude desktop app.
- **With skills.sh:** `npx skills add slashclone/skills`
- **By hand:** copy a folder from `skills/` into your project's `.claude/skills/`.

## For everyone

| Skill | What it does | Page |
| --- | --- | --- |
| [`explain-anything`](skills/explain-anything) | Explain a document, contract, or bill in plain words | [SlashClone](https://slashclone.dev/@clone/explain-anything) |
| [`research-brief`](skills/research-brief) | Research a question with sources you can check | [SlashClone](https://slashclone.dev/@clone/research-brief) |
| [`contract-for-humans`](skills/contract-for-humans) | Understand a lease, job offer, or terms before you sign | [SlashClone](https://slashclone.dev/@clone-documents/contract-for-humans) |
| [`summarize-a-long-document`](skills/summarize-a-long-document) | Summarize a long report or PDF on one page | [SlashClone](https://slashclone.dev/@clone-documents/summarize-a-long-document) |
| [`clean-this-spreadsheet`](skills/clean-this-spreadsheet) | Clean up a messy spreadsheet | [SlashClone](https://slashclone.dev/@clone-data/clean-this-spreadsheet) |
| [`rewrite-in-my-voice`](skills/rewrite-in-my-voice) | Rewrite anything so it sounds like you | [SlashClone](https://slashclone.dev/@clone-writing/rewrite-in-my-voice) |
| [`hard-email-helper`](skills/hard-email-helper) | Write a difficult email that is clear and kind | [SlashClone](https://slashclone.dev/@clone-writing/hard-email-helper) |
| [`resume-tailor`](skills/resume-tailor) | Tailor your resume to a job post | [SlashClone](https://slashclone.dev/@clone-career/resume-tailor) |
| [`prd-writer`](skills/prd-writer) | Write a PRD from your idea and notes | [SlashClone](https://slashclone.dev/@clone-product/prd-writer) |
| [`video-to-blog`](skills/video-to-blog) | Turn a video into a blog post | [SlashClone](https://slashclone.dev/@clone-media/video-to-blog) |

## For builders

| Skill | What it does | Page |
| --- | --- | --- |
| [`project-rules-starter`](skills/project-rules-starter) | Set up a CLAUDE.md so Claude follows your rules | [SlashClone](https://slashclone.dev/@clone/project-rules-starter) |
| [`pr-description-writer`](skills/pr-description-writer) | Write a pull request description from your changes | [SlashClone](https://slashclone.dev/@slashclone/pr-description-writer) |
| [`parallel-sessions-guard`](skills/parallel-sessions-guard) | Run parallel Claude Code sessions without merge conflicts | [SlashClone](https://slashclone.dev/@slashclone/parallel-sessions-guard) |
| [`browser-qa-playwright`](skills/browser-qa-playwright) | Test your app in a real browser before you ship | [SlashClone](https://slashclone.dev/@clone-coding/browser-qa-playwright) |
| [`mcp-connector-ready-check`](skills/mcp-connector-ready-check) | Check a remote MCP server is ready for ChatGPT and Claude connectors | [SlashClone](https://slashclone.dev/@slashclone/mcp-connector-ready-check) |

## Changes and new skills

This repository is a copy. Each skill's latest version, its sample runs, and the conversation about it live on its SlashClone page, where you can also clone it and share your own version with credit back.

## License

MIT. See [LICENSE](LICENSE).
