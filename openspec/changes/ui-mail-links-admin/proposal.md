# Mail-mode link notice on the admin page

## Clarifications

Unattended run (orchestrator mode). Sources: `.agents/reports/ui-mail-links-admin/clarify.md` and `.agents/reports/ui-mail-links-admin/frontend-researcher-1.md`. Issue #489.

### The engineer's decisions

1. (2026-12-24, by not objecting to the main agent's stated assumptions) Keep `web-admin-teachers` R2 below 500 characters by moving detail into scenarios, with no behaviour change and every scenario ID kept (the rule of #574). Handle `mailedTo` before the #571 no-link banner (`adminTeachers.create.noLink`), so that banner stays only for an answer with neither a link nor `mailedTo`.
2. The changed THEN of R2, R4 and R5 and their existing tests follow the issue: "the link is shown (R3)" becomes "the link is shown (R3) or the notice (R8)". Any other change to an existing test is a run decision.
3. Out of scope: #926 (lost focus after Reactivate) and #931 (place of the row action messages); this change does not touch them.
4. The notice is a reusable component (the students page #526, the admin student lookup #348, and #528, which adds a "Wrong address?" action to it and MODIFIES R8 there). `design.md` names the component boundary (`frontend/src/ui/MailedLinkNotice.tsx`, an actions slot) and does not design #528.

### Decided by the orchestrator on the engineer's unattended delegation (option easiest to undo)

- **D1 (routine)** Send again, while running, is natively disabled with the label "Sending…", `aria-busy="true"` and an unchanged width (its own rule in R8-S4, see D14); focus goes back to Send again when its request ends.
- **D2 (routine)** Both notice buttons are secondary; there is no primary one.
- **D3 (routine; adds a success line the issue does not name)** The notice appearing is announced by a page-level always-rendered live announcement region outside the notice (not the page status, which every failed load clears). Each successful Send again is shown and announced as "The link was sent again." («Ссылка отправлена ещё раз.»), cleared and set again on a repeat.
- **D4 (routine)** Errors show below the button row: 429 RATE_LIMITED is a danger alert with the translated rate-limit text, no retry button, both buttons stay; any other error uses the existing `ErrorWithRetry` ("Try again" repeats Send again).
- **D5 (routine)** Copy: one paragraph with the issue's sentence verbatim (en) and the Russian text of R8-S1; keys `mailedLink.*` (`text`, `sendAgain`, `sending`, `close`, `sentAgain`, `announce`).
- **D6 (engineer must look; deviates from the issue, which gives the notice Send again)** A create answer with `mailedTo` and no usable `id` shows the notice with Close only, since no teacher exists to send again to (R8-S8).
- **D7 (routine)** A Send again answer that arrives after Close is ignored; Close stays enabled while Send again runs (R8-S9); the other runs of a held answer are the two the UI can reach (Close, another link or notice), see D22.
- **D8 (routine)** Send again reloads the list, as every row link action does today.
- **D9 (routine)** A 429 or 422 on the first action (create, reactivate, link button) keeps today's error handling. 422 `EMAIL_NOT_DELIVERABLE` has no translation key and is out of scope; recorded as a comment on #526.
- **D10 (routine)** End-to-end mail answers come from `page.route` mocks (the compose stack runs in response mode); the real smtp path stays with #586.
- **D11 (routine)** R2, R4, R5 and the new R8 each stay below 500 characters (engineer decision 1): R2 moves "No pin is no error, a 401 aside" into R2-S18, which already says it; R4 and R5 are tightened by a few words.
- **D12 (engineer must look: changed approved tests)** Existing tests that pin today's mail-answer behaviour change with the MODIFIED THEN (engineer decision 2): R2-S24 (the no-link alert only for neither link nor `mailedTo`) and R5-S8 (the "until #489" generic-error control becomes the notice), in `AdminTeachersPage.test.tsx`, `adminTeachers.test.ts` and, if it pins the mail answer, `e2e/adminTeachers.spec.ts`.
- **D13 (routine)** Both a usable link and `mailedTo` in one answer: the link wins and no notice appears (R8-S12).
- **D14 (routine)** R8-S4 states its own busy rule for Send again (natively disabled, `aria-busy="true"`, its own busy label ending "…", in Russian a noun, no spinner, unchanged width) and cites no web-client R29; R29 is not modified.
- **D15 (engineer must look: changed existing test)** The Send again busy key `mailedLink.sending` is added to `BUSY_KEYS` in `busyLabels.test.ts`, an extension of an existing test.
- **D16 (routine)** A 409 `TARGET_ACCOUNT_DEACTIVATED` answer to Send again shows the translated error with no Try again and removes Send again (Close only), as R5 gives no resend to a deactivated teacher; fixed in this PR, not in an issue (R8-S16).
- **D17 (routine)** The spec critic's F12 (low, wording at `design.md:65`) is fixed in the code phase: the notice is announced by the page-level announcement region, not its own (frontend-spec-critic-3).
- **D18 (engineer must look: changed existing test)** `copyRules.test.ts` (web-client R15-S5) lists `mailedLink.text` among the ru keys with a number and unit («7 дней», non-breaking space); the new key needs it. Checked by a fresh reviewer: no weakening (reviewer-1).
- **D19 (engineer must look: changed existing test)** The `statusRegion()` helper of `AdminTeachersPage.test.tsx` asserts the two page-level status regions (the new announcement region, D3) and returns the first; its callers (R6-S8, S9, S19, S22, S25) keep their assertions (reviewer-1).
- **D20 (engineer must look: changed existing test)** The R29-S5 title in `busyLabels.test.ts` drops the count ("The busy labels exist ..."), as `BUSY_KEYS` now has 14 keys (D15; reviewer-1 F1).
- **D22 (engineer must look: approved scenario changed)** R8-S9's GIVEN drops the two runs the UI cannot reach (the dialog deactivation while the row is busy; the view change, which R8-S13 turns into a moved notice); the THEN is unchanged; code-gate-reviewer-1 F2; undo: restore the two runs.
- **D23 (routine)** The error block of the notice gets a `--space-block` gap above it from a new `MailedLinkNotice.module.css` (existing tokens only, no shared CSS change); visual-reviewer-1 F1; undo: delete the file.
- **D24 (routine)** When a Send again or Try again answer carries a usable link (R8-S14), focus goes to the new link field when it was in the notice or on the body when the answer arrives; the decision is taken at the answer and applied once, when the link box first mounts (code-gate-reviewer-1 F3, code-gate-reviewer-2 F10; options: the field or Copy); undo: focus Copy instead.
- **Overlap check (2026-12-24).** Open PRs #1026, #1021, #1020, #1019, #1016 and #997 carry no `web-admin-teachers` delta.

## Research

Two angles ran, both read-only.

- **API and tests.** Backend mail mode is on main (accounts R16, R17; mail R3). In smtp mode: create 201 `{id, mailedTo}`; reactivate without a password 200 `{mailedTo}` (no id), with a password 204; reset-link 202 `{mailedTo}`. Response mode (compose default): create 201 `{setPasswordLink, id}`, reactivate 200 `{setPasswordLink}` or 204, reset-link 201 `{link}`. All three can answer 429 `RATE_LIMITED` and 422 `EMAIL_NOT_DELIVERABLE`; a deactivated teacher never gets `mailedTo`. Today `readLink` in `api/adminTeachers.ts` throws a plain Error on `mailedTo` and `createTeacher` ignores it.
- **UI.** `ShownLink` is the single "one box" state; making it a union takes the notice into the R3 slot with "a new one closes the old one", deactivation removal and Close focus unchanged. Send again is the existing reset-link call as its own row action. No new token, dependency, endpoint or access change.

## Why

In mail mode (#417) the backend sends the link by email and answers `{mailedTo}` without a link. The admin page shows an error instead, so the admin cannot tell that the mail left (#489).

## What Changes

- The three link actions (create, reactivate without a password, "New invite link" / "Password reset link") accept `mailedTo` and show a notice in the place of the R3 link box: "A link is on its way to {email}. It works once within 7 days and replaces any earlier link." with "Send again" and "Close".
- Send again repeats the reset-link request of R5, keeps one notice and shows its failures (429, other errors) inside it.
- New requirement R8; R2, R4 and R5 are MODIFIED (THEN "link (R3) or notice (R8)"); new scenarios R2-S26, R4-S11, R5-S9 and R8-S1..S16; R2-S24 and R5-S8 change.
- New component `frontend/src/ui/MailedLinkNotice.tsx`, reusable by #526, #348 and #528.

## Out of scope

- #926 and #931 (engineer decision 3); the "Wrong address?" action (#528); the students page (#526) and the admin student lookup (#348).
- A 429 or 422 on the first action; the 422 translation (D9).
- Any backend or API change; the real smtp path in e2e (#586).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-admin-teachers`: MODIFIED R2, R4, R5 (the notice beside the link); ADDED R8 (the mailed-link notice). R3 stays as it is.

## Impact

`frontend/src/api/adminTeachers.ts`, `frontend/src/pages/AdminTeachersPage.tsx`, the new `frontend/src/ui/MailedLinkNotice.tsx` (+ test), `frontend/src/i18n/en.json` and `ru.json`, `frontend/src/i18n/busyLabels.test.ts` (one key in `BUSY_KEYS`), and the tests `AdminTeachersPage.test.tsx`, `adminTeachers.test.ts`, `e2e/adminTeachers.spec.ts`. No dependency, token, endpoint or migration.
