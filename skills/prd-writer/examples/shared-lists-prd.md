# PRD: Shared shopping lists

Owner: Product manager, Larder. Status: draft for review. Date: 2026-11-09.

## Problem

People who cook for a household cannot edit one shopping list together. Today they screenshot the list and text it, so items get bought twice or forgotten. In October, 212 support tickets mentioned sharing or a partner, the top request in the inbox, and duplicate buying is the most common complaint in 4-star reviews.

## Users

- **Household planner:** plans the week's meals and builds the list. Wants others to add what they need without a group chat.
- **Household shopper:** does the shopping, often offline in the store. Needs to see what is already bought.
- Households (2 or more people cooking) are 41% of paying accounts.

## Goals

1. Two or more people can edit the same list and see each other's changes.
2. Fewer items bought twice.
3. More households convert from trial to paid.

## Non-goals

- Family accounts or shared billing.
- Chat or comments on lists.
- Assigning items to a person.
- Live, second-by-second sync in the first release (changes show on refresh or on reopening the list).

## Requirements

1. **P0. Invite by link.** The list owner creates an invite link that works for 7 days.
   - Acceptance: Given an owner on a list, when they tap Share and copy the link, then anyone with a Larder account who opens it within 7 days joins the list; after 7 days the link shows "This invite has expired".
2. **P0. Invite by email.** The owner enters an email address and Larder sends an invite.
   - Acceptance: Given an owner enters a valid email, when they tap Send, then the person gets an email with a join button, and the owner sees them as "Invited" until they join.
3. **P0. Shared editing.** Every member can add, check off, edit, and delete items.
   - Acceptance: Given two members on one list, when one checks off "milk", then the other sees it checked within 5 seconds of refreshing or reopening the list.
4. **P0. Works offline.** Changes made offline are kept and merged when back online.
   - Acceptance: Given a member offline checks off 3 items, when the phone reconnects, then all 3 show as checked for every member and no other member's changes are lost.
5. **P1. Remove a member.** The owner can remove anyone from the list.
   - Acceptance: Given an owner removes a member, when that member next opens the app, then the list is gone from their lists.
6. **P1. Who changed what.** Each item shows who added it.
   - Acceptance: Given a member adds "eggs", when another member views the list, then "eggs" shows "added by" with the first member's name.

## Success metrics

- Shared lists: 20% of active lists have 2 or more members within 8 weeks of launch (baseline 0%).
- Duplicate buying: complaints tagged "duplicate" in reviews and tickets drop by 30% in the first quarter after launch.
- Household trial-to-paid: from 18% to 22% by the end of Q1 2027.

## Open questions

1. Is sharing free for everyone or paid only? Owner: Head of Growth, by 2026-11-20.
2. What is the most people per list? Proposal: 6.
3. When someone is removed, do they keep a copy of the list?
4. Email invites need a privacy review before build starts. Owner: PM, book by 2026-11-16.
