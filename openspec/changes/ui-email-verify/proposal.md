# Join asks to check the mailbox; email verification page (issue #524)

## Clarifications

Unattended run: the questions were not asked. Source: issue #524, the engineer's run message and the contract of #418.

Engineer's decisions (issue and run message), as given:

1. This change merges before #418; only its contract is used. A visitor's join answers 201 (today) or 202 `{mailedTo, verifyLink?}`. `POST /api/email-verifications` `{token}` answers 201 `{id, teacherName}`, 410 `LINK_INVALID` or 409 `EMAIL_TAKEN`; a join over the throttle answers 429 `RATE_LIMITED` with `Retry-After`. The 202 path and `/verify-email` are tested with a mocked API; the real-stack `[web-auth/R7-S1]` keeps 201. No backend change.
2. `web-auth` R11 and R12 are added; `web-auth` R7 and `web-client` R43 are modified from `main`; scenario IDs continue (`web-auth/R7-S26` on, `web-client/R43-S9`). R9-R10 are reserved for #527 and R15-R16 for #340.
3. #527, #340 and #418 wait for this PR: R7 and R43 stay easy to extend, and their work is not done here.
4. The token comes from the fragment, is removed from the address bar, is never logged and never put in a URL query. Where the issue is silent, the `/set-password` (#158) and `/join` (#893) patterns are followed.
5. No design token, radius or shadow change (C5) and no dependency (C16); a part that would need one is left out and logged.
6. Load rules of the run (recorded in `design.md`, "Run load rules").

Decisions after research, each decided by the main agent on the engineer's delegation:

- D1. Notice text: "We sent a link to {email}. Open it to finish joining {teacher}." with `mailedTo`, or "A link was sent to {email}…" (checklist C10 avoids first person)? The issue's wording: the issue is a written decision and wins over the checklist. Decided by the main agent on the engineer's delegation.
- D2. A mistyped email: no control, or a "Change email" button back to the filled form? No control: it is not in the issue's scope; a reload gives an empty form. Logged for the engineer. Decided by the main agent on the engineer's delegation.
- D3. The 410 text on `/verify-email`: only the issue's text, or also "If you already used this link, sign in." with a sign-in link? The second, under its own i18n key (`errors.LINK_INVALID` unchanged): after a lost answer a retry gets 410, and so does a second click. Decided by the main agent on the engineer's delegation.
- D4. Notice surface: a neutral `StatusMessage` or plain `Text`? A neutral `StatusMessage`, in a region that exists before its text, so it is announced and does not read like the intro it replaces. Decided by the main agent on the engineer's delegation.
- D5. Heading of the notice: keep "Join your teacher" or a new "Check your email"? Keep it (R7 constant heading, `web-client` R43-S8); focus goes to it. Decided by the main agent on the engineer's delegation.
- D6. Title of `/verify-email`: "Email confirmation" («Подтверждение электронной почты»), as recommended by the research. Decided by the main agent on the engineer's delegation.
- D7. A signed-in person opens a verify link: (B1) the page posts automatically, as for anyone, and a 201 replaces the session; or (B2) a signed-in person first sees "You are signed in as {name}." and a confirm button. B1. Reason: the issue says the page reads the token and posts it, set-password already replaces the session this way (`web-auth` R5-S10), no server access is widened (one public endpoint), and B1 is the easiest to change later. The cost: a link that someone else requested signs the opener into that person's new account, replacing their session, and what they then enter is visible to its owner; B2 would close this for a live session, not for a visitor, and departs from the issue. **ENGINEER MUST LOOK.** Decided by the main agent on the engineer's delegation.
- D8. Outcomes of "Send again" that the issue does not name: 409 `ALREADY_ENROLLED` or `STUDENT_EXISTS` shows the existing refusal view (the likely case after confirming in another tab; the teacher-facing `errors.*` text would be wrong); `EMAIL_TAKEN` and a 400 with field errors return to the form with the values kept; 410 shows the invalid-link view; 429, 500 and a network failure show a banner on the notice (as does a 400 without field errors); 201 opens the cabinet as today. Decided by the main agent on the engineer's delegation.
- D9. Retry of the session error on `/verify-email`: (A1) `retryStartup`, the error stays busy, or (A2) `retry` with "Loading…", which needs `web-auth` R2 modified, a fifth requirement? A1: R2 unchanged and the change stays in the size limit. Decided by the main agent on the engineer's delegation.
- D10. `.agents/design/design-code.md` "Login and set-password" names the pages that use the band: add `/verify-email` there in this PR (precedent: ui-join). One line. Decided by the main agent on the engineer's delegation.
- D11. "Send again", "Sending…" and "The link was sent again." reuse the wording of the mailed-link notice merged with #1027 (`web-admin-teachers` R8, keys `mailedLink.*`), so an action keeps one name; the component itself is not reused (it has Close and a Panel, and its own error layout). Decided by the main agent on the engineer's delegation.

## Research angles

- UI of the notice on `/join` after a 202 and of `/verify-email` (`.agents/reports/ui-email-verify/frontend-researcher-1.md`). Conclusion (1.1-1.9 accepted): both are built from existing patterns with no new token, component or dependency; `/verify-email` must not copy the set-password check effect, which sends again under React strict mode, since the token works once; the resend and 410 cases the issue does not name are settled by D3 and D8.

## Why

With #418 a visitor's join creates no account until the emailed link is used. The web client must handle that answer and needs the page the link opens, before the backend changes.

## What Changes

- `/join`: a 202 replaces the form with a "we sent a link" notice with "Send again" and, in development, the link as plain text. A 201 behaves as today.
- New public page `/verify-email`: confirms the address with the fragment's token and opens the student cabinet.
- `.agents/design/design-code.md`: one line names `/verify-email` among the pages of the public frame (D10).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-auth`: adds R11 (join-page notice after a 202) and R12 (`/verify-email`); modifies R7 (a visitor's join answers 201 or 202).
- `web-client`: modifies R43 (`/verify-email` joins the public frame).

## Impact

- Frontend only: `api/joinLink.ts`, a call for `POST /api/email-verifications`, `AuthProvider`, `JoinPage`, a new verify-email page, the route, `auth/linkToken`, i18n `en` and `ru`, Vitest and Playwright tests.
- No backend change, no Flyway migration, no dependency, no new token, radius or shadow.
- Until #418 the backend never answers 202 and has no verification endpoint; no mail links to `/verify-email`.

## Out of scope

- The backend of #418, including the rewrite of the real-stack `[web-auth/R7-S1]`.
- #527 (forgot password) and #340 (return to the join page after login).
- A "Change email" control on the notice (D2).
- A confirm step before the verification request (D7).
