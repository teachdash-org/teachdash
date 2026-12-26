# A language switch on the join page keeps the form (issue #1033)

## Clarifications

"Engineer" = the engineer's standing answer. "Delegation" = decided by the main agent on the engineer's delegation.

Engineer:

- E1. The change is stacked on `ui-join-return` (PR #1199), which was not merged when this one started: "Start #1033 from origin/main if the PR of #340 is merged by then; if not, start it from your #340 branch and say so in the PR description."
- E2. No edit under `.agents/design/`, no new dependency, no new or changed token, radius or shadow.
- E3. New `en.json` and `ru.json` keys, if any, go next to the join and auth keys only.

Decided by the main agent on the engineer's delegation:

- D1 (delegation). Only the failed link check follows the switch; the submit banner and field errors keep their language. Reason: `web-client` R20-S7 is a deliberate rule, and the shared hooks serve about 20 other files; `web-auth` R13-S5 and R12-S15 are page-level exceptions of the same kind.
- D2 (delegation). The failed check keeps the problem code, rendered with `messageForCode`, and `t` leaves the effect's dependencies; only `JoinPage.tsx` changes. Reason: the smallest fix, on an existing pattern.
- D3 (delegation). "UI design: none", with no screenshots and so no visual review. Reason: no markup, CSS, copy or token changes.
- D4 (delegation). The signed-in student's view is covered by a run inside R7-S28; R8 is not modified. Reason: the same effect and lines, and the issue names R7 only.
- D5 (delegation). No focus move, no added announcement, no new i18n key. Reason: the alert stays the same element and only its text changes.
- D6 (delegation). Existing tests stay unchanged; new tests go to `JoinPage.test.tsx` after R7-S27; no e2e. Reason: jsdom shows requests, values and texts.

Overlap check (2026-12-26): the open PRs #1204, #1203, #1202, #1201, #1198 and #1188 touch no `web-auth` spec and not `JoinPage.tsx`; only the parent #1199 touches `web-auth` R7; #524 is closed. R7 on the parent ends at S27.

## Research angles

1. UI and behaviour (`frontend-researcher`). Conclusion: confirmed by a temporary test run; a small fix in `JoinPage.tsx`; only the link-check failure needs to follow the language; no existing test changes.

## Why

The link check of `/join` depends on the translate function, so a UI language switch sends the preview again. When that second request fails, the message replaces the form and the typed values are lost. A visitor is exposed until the first submit that passes the client checks, a signed-in student until a join answers.

## What Changes

- A language switch on `/join` sends no new preview: the form and its values, or the student's button, stay.
- The message of a failed link check follows the new language.

Out of scope: the submit banner and field errors (they keep their language, `web-client` R20-S7), other pages, any backend change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-auth`: R7 gets the scenarios S28 and S29; its text is unchanged.

## Impact

`frontend/src/pages/JoinPage.tsx` and `JoinPage.test.tsx` only. No API, backend, migration, dependency, i18n or token change. The branch was started on `ui-join-return` (PR #1199) and restacked onto `main` after its merge.
