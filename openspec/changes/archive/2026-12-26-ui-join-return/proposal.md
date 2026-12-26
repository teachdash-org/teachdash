# Return to the join page after a login started there (issue #340)

## Clarifications

"Engineer" = the engineer's own decision (the issue, or a standing answer). "Delegation" = decided by the main agent on the engineer's delegation (orchestrator mode, unattended; the option easiest to undo).

From the issue (engineer):

- E1. The token is kept in `sessionStorage` under `returnTo`, as `{path: "/join", token}`.
- E2. The token is never put in a login URL, in a URL query sent to the server, or in a log.
- E3. Only the path `/join` is allowed (an allow-list).
- E4. The value is removed when used, on logout, and when a login starts from anywhere but the join page.
- E5. #378 adds `/share` to the allow-list later.

Standing answers (engineer): no edit under `.agents/design/`, no new dependency, no new or changed token, radius or shadow, and i18n keys next to this change's own section in `en.json` and `ru.json`.

Issue comments:

- C1. After a successful login or set-password the page changes by a `replace` navigation and focus is left on `<body>`. Decided: D9 (delegation).
- C2. After #418 the texts that say a visitor join answers 201 or starts a session are stale. Decided: D11 (delegation).

Decided by the main agent on the engineer's delegation:

- D1. Only two links store the token: the "Sign in" link of the `EMAIL_TAKEN` banner (first submit and a resend) and of "Already have an account?". Not the links shown with no token, a dead link or a refusal: the join would be refused again.
- D2. "A login starts from anywhere but the join page" is the marker rule: the two links open `/login` with router state holding only a boolean marker, never the token; the login page removes the stored value when its history entry has no marker. A reload of, or Back or Forward to, the marked entry keeps it; a failed login keeps it; "Forgot password?" then "Sign in" drops it.
- D3. The value is read and removed once, after the login succeeded. It is checked (JSON object, path in the allow-list, non-empty string token), anything else is dropped and the login goes as today. The target is built from the allow-list, the token is encoded back into the fragment, and the navigation replaces. The allow-list is one constant with one entry.
- D4. The return wins over the page that sent a 401 (web-auth R6): the press on `/join` is the later intent.
- D5. Every role returns to `/join`; a teacher or admin sees the message of R8-S6.
- D6. Set-password and email-verification sign-ins keep their destination and remove the value on success. A Log out that ended the session (success or 401) removes it; a failed one keeps it. After a 401 session end the unmarked `/login` entry drops it.
- D7. A plain click or Enter stores; Ctrl, Cmd, Shift, Alt or a middle click stores nothing and works as today.
- D8. Blocked or throwing storage: no error, the link still opens, the login goes as today; no in-memory fallback, no log.
- D9. Only the arrival at `/join` gets focus on its h1. The cabinet, the sending page and the set-password targets are unchanged: web-client R36-S20 says signing in does not move focus, and turning it round changes an existing test's expectation. The rest goes as a comment to #1077 (for the engineer to look at).
- D10. `join.emailTaken` gets a new text (design "Copy"). No line is added on `/login`.
- D11. The stale texts are corrected in this change, wording only, with their tests; no production code is removed: R6-S5, S9, S11, R7-S1, S16, S24, R11-S12, S14. The e2e test tagged R7-S1 drives a 202 and a verification, so it is retagged to R12-S1.
- D12. Spec: ADDED `web-auth` R15 and R16; MODIFIED R1 (one phrase), R6, R7 and R11; MODIFIED `web-profile` R4 ("except as web-auth R15 says").

Overlap check: the open PRs #1195, #1188, #1187 and #1146 touch no `web-auth` text; R15 and R16 were free on `main` at 9ddcf2fdb. No open PR touches `web-profile` (checked #1198, #1197, #1195, #1188, #1187 and #1146).

Critique (`frontend-spec-critic`, round 1, at a0bae1792): 7 findings (3 medium, 4 low), no questions. All accepted and fixed: scenarios that passed without the behaviour (R16-S2, R16-S4, R15-S2, R16-S6), the contradiction with `web-profile` R4, the R16 removal wording and a third full shot.

## Research angles

1. Stale texts after #418 (`researcher`). Conclusion: a visitor's join answers only 202, or 200 when a student session appeared in another tab; no frontend code is dead, so nothing is deleted; the texts and test mocks listed in D11 are reworded. No open issue fits leftovers (nearest: #1033).
2. UI and behaviour (`frontend-researcher`). Conclusion: one helper module, a marker on the two links, a read after `login()` succeeds; no new key, component or token; one changed sentence of copy and one focus target.

## Why

A visitor who turns out to have an account presses "Sign in" on the join page, lands in the cabinet and has to find the teacher's link again. The page now says to do that. The token is in the URL fragment, so it can be kept in the tab and used after the login.

## What Changes

- The two "Sign in" links of the visitor's join page keep the token in `sessionStorage`; after the login the person is back on `/join` with the same link, with focus on its title, and joins by pressing the button.
- The stored value is checked against an allow-list and removed when used, on Log out, on other sign-ins and on a login page that neither of the two links opened.
- The email-taken banner no longer asks to open the link again (en and ru).
- `web-auth` texts that still speak of a visitor join answering 201 are corrected.

Out of scope: the second link check on a language switch (#1033), the `/share` target (#378), focus after other sign-ins (#1077), any backend change, a notice on the login page.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-auth`: adds R15 (return to the join page after a login) and R16 (allowed target and clean-up); R1, R6, R7 and R11 are reworded.
- `web-profile`: R4 gets the exception for web-auth R15.

## Impact

- `frontend/` only: a new `src/auth/returnTo.ts`, `JoinPage`, `LoginPage`, `AuthProvider`, `en.json`, `ru.json`, tests and `e2e/join.spec.ts`.
- No API, backend, migration, dependency or token change. `web-auth` and `web-profile` are already in `FRONTEND_CAPABILITIES`.
- #1033 and #378 also change `JoinPage.tsx`; the preview effect is not touched here.
