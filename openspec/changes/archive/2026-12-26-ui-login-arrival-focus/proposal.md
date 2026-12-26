# Proposal

## Why

A person who goes back to `/login` inside the running app (a "Sign in" link of a public page, Back or Forward) is left with focus on `<body>`: the login page focuses its heading only after Log out (issue #1077). `.agents/design/design-code.md` (Accessibility) says a view change focuses the new view's heading, and `/forgot-password` already does (web-auth R9).

## Clarifications

The restated request: when the person arrives at `/login` inside the running app (a link from a public page, Back, Forward), the login h1 gets focus. Not on a first load, a reload or a session end. The Log out focus keeps working.

1. Scope = the issue body only (arrival at `/login`). web-client R36-S20 (signing in does not move focus) and the targets after a sign-in are NOT changed; the point of #1077's comment goes to an existing open issue of the area, or stays on #1077 (superseded by 11). Engineer must look. (decided by the main agent on the engineer's delegation)
2. No edit of the join page files, no MODIFIED web-auth R7 (PR #1206 owns it). Mechanism in LoginPage / the router. (decided by the main agent on the engineer's delegation)
3. Mechanism option A: `App.tsx` passes `focusOnArrival={navigated}` to `LoginPage`; captured at mount, off when `navigationType` is `REPLACE`; own effect; the Log out effect is unchanged. (decided by the main agent on the engineer's delegation)
4. ADD web-auth R17; MODIFY web-client R36 (only the last two bullets of S10 change). The session-end rule is in R36-S10, not S17 as the issue says. (decided by the main agent on the engineer's delegation)
5. A protected route that bounces to `/login`, also in-app or by Back: no focus (a redirect). Engineer must look (design-code Accessibility). (decided by the main agent on the engineer's delegation)
6. The anonymous not-found "start page" link (redirect via `/`): no focus. Engineer must look (same). (decided by the main agent on the engineer's delegation)
7. A link or Back while the session-ended message still shows: focus. (decided by the main agent on the engineer's delegation)
8. A late mount after the person moved focus to the language select: the heading takes focus, as web-auth R9. (decided by the main agent on the engineer's delegation)
9. The session-ended message is not announced: pre-existing, left alone. (decided by the main agent on the engineer's delegation)
10. `/set-password` has no "Sign in" link, contrary to the issue: no link added. The mailed link loads a new document, so no in-app arrival from that page exists today; the rule would cover one. Engineer must look (deviation from the issue). (decided by the main agent on the engineer's delegation)
11. No open issue fits the comment on #1077 and `pr-draft` writes "Closes #1077", so the point moved to the new follow-up issue #1208. web-client R36-S20 is unchanged. Engineer must look. (decided by the main agent on the engineer's delegation)
12. The existing test `frontend/src/frame.test.tsx` `[web-client/R36-S10]` (about lines 675-684) asserts the old "not again" bullet and changes with the scenario. Engineer must look. (decided by the main agent on the engineer's delegation)
13. A Log out that ended while the person was on `/join` or `/set-password` focuses the first login page shown after it, also one shown by a redirect (behaviour of main, kept). web-client R36-S10's redirect bullet gets that exception; design D1 is corrected. (decided by the main agent on the engineer's delegation)
14. On an in-app arrival web-auth R17 wins over the "unless the person moved focus" clause of web-auth R2-S7, and says so. R2 is unchanged. (decided by the main agent on the engineer's delegation)
15. The `/set-password` run of web-auth R17-S2 is dropped (no link leads there; the mailed link loads a new document). R17-S5 uses Back after a Log out onto a cabinet entry as the in-app redirect. (decided by the main agent on the engineer's delegation)
16. The exception "a redirect moves no focus" is recorded in `.agents/design/design-code.md` (Accessibility) by a task of this change. Engineer must look (design code text). (decided by the main agent on the engineer's delegation)
17. A successful startup retry ("Try again" on `/` or a cabinet path answered 401) opens the login page with focus on its h1 (web-auth R2-S7): an exception to "a redirect moves no focus". It is existing behaviour of main and only the texts changed (web-auth R17, web-client R36-S10, `design-code.md`, design). The code-gate review found it after the spec approval. (decided by the main agent on the engineer's delegation)

## Research

One angle, a frontend research (frontend-researcher-1): `/login` can use the signal `/forgot-password` already uses (whether the app has navigated since it loaded) plus one exclusion, a replacing navigation. Without the exclusion every first-load redirect and session end would focus the heading.

## What Changes

- An in-app entry to `/login`, Back and Forward included, focuses the login heading.
- A first load, a reload, a redirect and a session end still move no focus; the Log out focus is unchanged, also when it lands on a later redirect (clarification 13).
- `design-code.md` (Accessibility) records the in-app arrival and that a redirect or a session end moves no focus.
- web-client/R36-S10 no longer says that returning to `/login` after a Log out focuses nothing.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-auth`: new requirement R17, focus on arrival at the login page.
- `web-client`: R36, the last two bullets of scenario S10.

## Impact

Frontend only, one PR: `frontend/src/App.tsx`, `frontend/src/pages/LoginPage.tsx`, the new `frontend/src/pages/LoginFocus.test.tsx`, the existing `frontend/src/frame.test.tsx`, one e2e test and `.agents/design/design-code.md`. No API, backend, migration, i18n key or dependency.

## Out of scope

- Focus after a sign-in or set-password, and web-client R36-S20 (#1208).
- A "Sign in" link on `/set-password`: none exists, and the mailed link loads a new document, so no in-app arrival from it exists today (clarification 10).
- Announcing the session-ended message (clarification 9).
- web-auth R7 and the join page files (clarification 2).
