# Invite teammates by email

## Summary

Team admins can now invite a teammate by email instead of sharing a password. The invite link works once and expires after 7 days. Closes the most requested item from onboarding feedback.

## Changes

- **App code:** new `POST /api/invites` (`app/api/invites/route.ts`) creates an invite and emails the link. `lib/teams.ts` replaces `addMember` with `addMemberByInvite`, which consumes the invite token.
- **UI:** `components/InviteDialog.tsx`, a one-field form on the team settings page.
- **Data and migrations:** new `Invite` table with a hashed token and an expiry (`prisma/migrations/20261107120000_invites/migration.sql`).
- **Tests:** `tests/invites.test.ts` covers an expired invite.
- **Dependencies:** adds `resend` 6.1.0 for email; `zod` 4.1.11 to 4.1.12 (patch).

## How to test

1. Set `RESEND_API_KEY` to a test key and `INVITE_TOKEN_SECRET` to any long random string.
2. Sign in as a team admin, open Settings, Team, and invite your own second address.
3. Open the link from the email: you land on the team page as a member.
4. Open the same link again: you see "This invite was already used".

`npm test` passes, including the new expiry test.

## Risk and rollout

- **Migration:** adds a table only, so it is safe to run before the code deploys. Roll back by dropping `Invite`.
- **New environment variables:** `RESEND_API_KEY` and `INVITE_TOKEN_SECRET`. Set both in staging and production before deploying, or the invite route returns 500.
- **Breaking:** `addMember` is removed. Its only caller was the old admin script, updated in this PR.

## Screenshots

| Before | After |
| --- | --- |
| No way to add a teammate | Invite dialog on Settings, Team |

Closes #42
