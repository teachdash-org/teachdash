# Forgot password: ask for a reset link by email (issue #527)

## Clarifications

Unattended run: the questions were not asked. Source: issue #527, the engineer's run brief and the contract of #522 (`accounts` R18, R19).

Engineer's decisions (issue and run brief), as given:

1. New public page `/forgot-password`, backend #522 (accounts R18, R19), no backend change. Any 202 shows the same confirmation text for every address (no account enumeration; a per-case text or timing is a stop-list item). 429 shows the rate-limit message and keeps the form. Issue: in dev mode (`link` in the answer) the link is shown as plain text. (See D16 for the dev link.)
2. `web-auth` R9, R10 ADDED only (R11-R14 exist, R15-R16 reserved for #340). `web-auth` R1 and `web-client` R43 MODIFIED, copied from main; scenario IDs continue after the last S<n>. R20 and R36 of `web-client` carry page lists that must agree with R43: MODIFY them too if needed, log as Engineer must look.
3. Where the issue is silent follow /verify-email and the join notice (#524), /set-password (#158), the login page.
4. No token/radius/shadow change (C5), no dependency (C16): leave such a part out and log it, do not park. Other stop-list items park. A change to an existing test is a run decision, logged, with a fresh reviewer check, unless it weakens a scenario.
5. Not here: #340 (R7, login flow after sign-in), #586 (mail smoke job driving /forgot-password).
6. Load rules: VITEST_MAX_WORKERS=4; full Vitest through lockf -k /tmp/teachdash-unit.lock; full Playwright through lockf -k /tmp/teachdash-e2e.lock in the background; targeted Playwright --workers=2, no lock. Merge origin/main (plain merge) after the last slice, before the full run. Never rebase or force-push.

Run decisions, each decided by the main agent on the engineer's delegation:

- D1. Title "Reset your password" / «Сброс пароля», kept on the confirmation. Decided by the main agent on the engineer's delegation. Reason: matches "Set your password"; a noun in `ru` as «Вход». Undo: change the i18n value.
- D2. The form view has a one-line intro and a "Sign in" link back (not in the issue; routine). Decided by the main agent on the engineer's delegation. Reason: help text and a way back, as `/join`. Undo: remove the two elements.
- D3. Button "Send link" / «Отправить ссылку», busy "Sending…" / «Отправка…». Decided by the main agent on the engineer's delegation. Reason: the button says what happens. Undo: change the i18n values.
- D4. Confirmation: the issue's sentence verbatim, then "Address: {{email}}" (trimmed, as sent), then the "Sign in" link; no resend, no edit. Every 202 looks the same. Decided by the main agent on the engineer's delegation. Reason: the issue's wording; the address shows a mistype; the address limit is 3 per hour. Undo: add a button later.
- D5. Focus: the h1 on in-app arrival (what counts as arrival: D18) and after the 202. Decided by the main agent on the engineer's delegation. Reason: `design-code.md` focuses a new view's heading. Undo: remove the focus calls.
- D6. Login: the link stands after the submit button and before the hint; tab order up to Sign in unchanged (R43-S1). Decided by the main agent on the engineer's delegation. Reason: no stop is added before the button and no new field component is needed. Undo: move the link.
- D7. (Superseded by D20.) Hint: "Use “Forgot password?” to get a link by email. No password yet, or no email? Ask your teacher or administrator for a new link." / «Ссылку по почте можно получить через «Забыли пароль?». Ещё нет пароля или письмо не приходит? Попросите у учителя или администратора новую ссылку.» (U+00A0 after «у»). Decided by the main agent on the engineer's delegation. Reason: it points to the link as the issue asks; the researcher's wording was harder to read. Undo: change the i18n values.
- D8. The typed email is not carried over; `autocomplete="username"`. Decided by the main agent on the engineer's delegation. Reason: the browser can fill it and nothing is kept in history. Undo: add router state.
- D9. 429: `errors.RATE_LIMITED` reused; form and value kept. Decided by the main agent on the engineer's delegation. Reason: the issue asks for the rate-limit message. Undo: add an own key.
- D10. A signed-in visitor is redirected to the cabinet, as on `/login` (`AnonymousOnly`). Decided by the main agent on the engineer's delegation. Reason: no new code; the guard brings the session check and the startup error. Undo: drop the guard and add the signed-in states.
- D11. No client timeout on a hanging request, as the neighbouring forms. Decided by the main agent on the engineer's delegation. Reason: the server may have accepted it, and a repeat spends the address limit. Undo: add an abort signal.
- D12. MODIFIED: `web-auth` R1; `web-client` R43, and beyond the issue `web-client` R20 (page list) and R27 (R27-S9 exact fullWidth file list). **ENGINEER MUST LOOK.** R36: the spec-writer checks its page list and modifies it only if it would contradict R43. Overlap checked 2026-12-25: no open PR has a `web-client` or `web-auth` delta. Decided by the main agent on the engineer's delegation. Reason: left as they are, R20 and R27 would be false. Undo: revert the delta with the page. (The later overlap check is D17.)
- D13. Existing tests changed in the code phase, none weakened (fresh reviewer check): `languageSwitch.test.tsx:244-263`, `e2e/publicFrame.spec.ts:494-495`, `styles/cssRules.test.ts:395-433`, `i18n/busyLabels.test.ts:6-21`, `App.test.tsx` `[web-auth/R1-S5]` (D21). Decided by the main agent on the engineer's delegation. Reason: exact lists and literal words follow the new page and hint. Undo: revert with the code. **ENGINEER MUST LOOK.**
- D14. e2e mocks the POST (dev compose does not lift the reset limits; no infra change). A note for #586 is to be left as an issue comment. Decided by the main agent on the engineer's delegation. Reason: three Playwright projects on one IP would spend the limit. Undo: lift the limits in the dev compose and add a real-stack run.
- D15. `design-code.md:383` names `/forgot-password`. Decided by the main agent on the engineer's delegation. Reason: the line lists the pages of the band. Undo: revert the line.
- D16. (Q1, option a) The dev link is left out: the page reads no `link` field. Decided by the main agent on the engineer's delegation. Reason: decision 5 of `openspec/changes/archive/2026-12-18-password-forgot/proposal.md` (the engineer's later decision, "remove the link entirely": the endpoint never returns a link in any mode, always 202 with the same empty body) is later than the issue text; showing a link would also show a leaked one. Undo: add an optional field later. Live check: note how a developer gets a reset link in dev (`response` mode sends nothing for this endpoint; `smtp` mode with Mailpit does, see #416/#417). **ENGINEER MUST LOOK** (deviation from the issue).
- D17. Overlap check repeated 2026-12-25 before the proposal: PR #1065 (ui-vocabulary) modifies `web-client` R36 and R47, so R36 is NOT modified here. R36-S27 does not contradict R43: it lists `/join` and `/verify-email` as public pages that stay open for a signed-in person, and `/forgot-password` redirects a signed-in person (D10). No open PR modifies `web-auth` R1 or `web-client` R20, R27, R43. Decided by the main agent on the engineer's delegation. Reason: two open deltas of one requirement would conflict. Undo: modify R36 after #1065 merges.
- D18. (Q1 of the spec critic, option b) The h1 of `/forgot-password` is focused on every in-app entry, Back and Forward included, never on a first load or reload; R9 states the rule and R9-S11 pins Back, Forward and reload. It supersedes the design that focused only on a push. Focus on the return to `/login` is not changed here (login behaviour outside this change): follow-up issue #1077. Decided by the main agent on the engineer's delegation. Reason: `design-code.md` Accessibility (a view change never leaves focus on `<body>`); `web-client` R36-S9 does the same on signed-in pages. Undo: limit the effect to a push.
- D19. Only status 202 is success; any other 2xx keeps the form with the generic message. Decided by the main agent on the engineer's delegation. Reason: a 200 page from a proxy or captive portal must not say a link is on its way. Undo: accept any 2xx.
- D20. Hint (supersedes D7): "Use “Forgot password?” to get a link by email. If the email does not arrive, ask your teacher or administrator for a new link." / «Ссылку по почте можно получить через «Забыли пароль?». Если письмо не приходит, попросите у учителя или администратора новую ссылку.» (U+00A0 after «у»). "No password yet" is dropped: such an account gets a link too (`accounts` R18-S6). Decided by the main agent on the engineer's delegation. Reason: the old `en` words read as "you have no email address" and sent away people whom the new page serves. Undo: change the i18n values.
- D21. `App.test.tsx` `[web-auth/R1-S5]` gains an assertion on "Forgot password?" (strengthened; the fifth file of D13). Decided by the main agent on the engineer's delegation. Reason: the unchanged test also passes on the old text. Undo: remove the assertion.
- D22. No `name` attribute on the email field; `TextInput` is not changed. Decided by the main agent on the engineer's delegation. Reason: `TextInput` has no `name` prop, and the login fields have none. Undo: add the prop.

D12 and D13 are accepted by the main agent.

## Research angles

- UI of the `/forgot-password` page and of the login page link and hint (`.agents/reports/ui-forgot-password/frontend-researcher-1.md`). Conclusion (accepted with D1-D17): the page is shaped like the login form in the public frame behind `AnonymousOnly`, with a `/join`-style notice after the 202; no new token, component or dependency; `web-client` R27 must change too. Its hint wording and its open dev-link question are replaced by D20 and D16.

## Why

`POST /api/password-resets` (#522) lets a person who forgot the password get a link by email, but the web client has no page for it, and the login page tells them to ask a teacher or administrator.

## What Changes

- New public page `/forgot-password`: one email field; every 202 shows the same confirmation; errors keep the form; a signed-in person goes to the cabinet.
- `/login`: a "Forgot password?" link and a reworded help text.
- `.agents/design/design-code.md`: names `/forgot-password` among the pages of the public frame (D15).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-auth`: adds R9 (the page) and R10 (the login link and help text); modifies R1 (what the help text says).
- `web-client`: modifies R43 (`/forgot-password` joins the public frame), R20 (page list) and R27 (the files that use the full-width button). The requirement texts of R20, R27 and R43 are also shortened under 500 characters for `openspec validate --strict`, with no behaviour change; the detail taken out is in their scenarios.

## Impact

- Frontend only: a call for `POST /api/password-resets`, a new page, the route, `LoginPage`, the `PublicFrame` comment, i18n `en` and `ru`, Vitest and Playwright tests.
- No backend change, no Flyway migration, no dependency, no new token, radius or shadow.

## Out of scope

- Any backend or `infra/` change, including lifting the reset rate limits in the dev compose.
- A development link on the page (D16).
- #340 (return to the join page after login) and #586 (mail smoke job).
- Focus on the return to `/login` (D18): follow-up issue #1077.
- "Send again", a "change address" control and carrying the email over (D4, D8).
