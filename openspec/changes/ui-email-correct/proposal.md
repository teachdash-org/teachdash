# Correct a wrong address from the mailed-link notice

## Clarifications

Unattended run (orchestrator mode). Sources: `.agents/reports/ui-email-correct/clarify.md` and `.agents/reports/ui-email-correct/frontend-researcher-1.md`. Issue #528. Every decision below was decided by the orchestrator on the engineer's delegation (unattended run), the option easiest to undo unless a reason is given.

Facts checked (2026-12-25). Depends on #489, #526 and #523: all closed. Open PRs #1106, #1105, #1103, #1098 and #1097 touch neither `web-admin-teachers` nor `web-teacher-students`: no overlap. Backend: `accounts` R22 (`POST /api/admin/teachers/{id}/email`) and R23 (`POST /api/teacher/students/{id}/email`) answer 200 `{mailedTo}` (smtp) or `{setPasswordLink}` (response); 409 `EMAIL_LOCKED`, `TARGET_ACCOUNT_DEACTIVATED` and `EMAIL_TAKEN` (a field error at `email`); 404; 400 field codes; 422 `EMAIL_NOT_DELIVERABLE` (R16); 429 `RATE_LIMITED` from both endpoints (per-address throttle, R22-S9, R23-S9) and from the teacher's mail budget (R23-S13), smtp mode only. The backend accepts a case-only change (R22-S7, R23-S7).

Research: one `frontend-researcher` (report `.agents/reports/ui-email-correct/frontend-researcher-1.md`). Conclusions: the button goes in the `actions` slot of `MailedLinkNotice`; one new shared dialog modelled on `TitleDialog`; `errors.TARGET_ACCOUNT_DEACTIVATED` speaks of a reset link and does not fit, so a new key; the admin pin lookup searches by the old email, so the owner updates the pin's email at the answer.

1. (routine; decided by the orchestrator on the engineer's delegation (unattended run); two numbers differ from the issue) Numbers: ADDED `web-admin-teachers` R12 (R9 to R11 stay reserved for #348); ADDED `web-teacher-students` R8, not the issue's R7, because R7 on main is "Dictionary link"; MODIFIED `web-admin-teachers` R8 and `web-teacher-students` R6, not the issue's R5, because R5 on main is "Remove a student" and the notice is R6. Both MODIFIED statements were near 500 characters (478 and 490) and the button sentence would push them over: they are shortened, with the button added, to 473 and 494 characters without a change of meaning (see decision 16).
2. (decided by the orchestrator on the engineer's delegation (unattended run)) D1: "Wrong address?" is a secondary button in the notice's `actions` slot, between "Send again" and "Close". It is disabled while the page's request for that account runs (the same rule as Send again), and Send again is disabled while the dialog's request runs.
3. (engineer must look; decided by the orchestrator on the engineer's delegation (unattended run)) D2 option (a): the button shows when the notice has an account id and is hidden after a final resend failure (a one-line change in `MailedLinkNotice`: the actions are not rendered when the failure is final). Not (b), the issue-literal: it would change two existing admin tests (about lines 6303 and 6661) and offer an action whose account is gone. Not (c), hide it for a teacher with a password: it departs from the issue. Undo: remove the condition.
4. (decided by the orchestrator on the engineer's delegation (unattended run)) D3: `frontend/src/ui/CorrectEmailDialog.tsx`, props `currentEmail`, `opener`, `fallbackFocus`, `send(email)`, `onCancel`, `onNotFound`; independent of the notice so #583 can open it from a row. No row entry point here and no move of row action errors (#931).
5. (decided by the orchestrator on the engineer's delegation (unattended run)) D4: the field is prefilled with the current address, caret at the end, nothing selected; `type=email`, no autocomplete token, spellcheck, autocapitalize and autocorrect off, a form without browser validation.
6. (decided by the orchestrator on the engineer's delegation (unattended run)) D5: the current address is a body-text line "Current address: {email}" above the field, with no `aria-describedby`.
7. (engineer must look; decided by the orchestrator on the engineer's delegation (unattended run); departs from `checklist.md#Forms`, as the issue says) D6: Cancel first, Save primary second. Save is disabled while the request runs and while the trimmed value is empty or equal to the current address; the comparison is case-sensitive because the backend stores a case-only change.
8. (engineer must look; decided by the orchestrator on the engineer's delegation (unattended run)) D7: `EMAIL_TAKEN`, the 400 field codes and 422 `EMAIL_NOT_DELIVERABLE` are field errors at `email`. `EMAIL_LOCKED`, `TARGET_ACCOUNT_DEACTIVATED` (new key), 429, 403, other 4xx and 5xx, a network error, a 400 with no field error and a malformed 200 are a danger banner above the footer. Option (A), issue-literal: the dialog stays with the typed value and Save stays enabled after `EMAIL_LOCKED` and `TARGET_ACCOUNT_DEACTIVATED` (the researcher recommended (B): Save disabled for good and focus on Cancel; the decision wins). Undo: disable Save on those two.
9. (decided by the orchestrator on the engineer's delegation (unattended run)) D8: a field error focuses the field once; any other failure returns focus to the control that had it, else Save; Cancel and Escape return focus to "Wrong address?", or to the fallback ("Add teacher" or "Add student") when it is gone; the existing `Dialog` guard handles Chrome's second Escape.
10. (decided by the orchestrator on the engineer's delegation (unattended run)) D9 option (a): after success the focus target is decided at the answer and spent once: a notice answer focuses the new notice's "Wrong address?"; a link answer focuses the link field once, as the pages do. The page's status region announces the new notice as it does now.
11. (decided by the orchestrator on the engineer's delegation (unattended run)) D10: success always places the new notice (or link box) for the corrected account and keeps the old issuer for Close.
12. (engineer must look; decided by the orchestrator on the engineer's delegation (unattended run)) D11: a 404 closes the dialog and the notice and loads the list again, reusing each page's existing not-found path: students, the already-removed path with its message and focus rule; admin, the `NOT_FOUND` alert and focus on "Add teacher". The issue says only "closes ... and loads the list again"; the message is the existing one. Undo: make it silent.
13. (decided by the orchestrator on the engineer's delegation (unattended run)) D12: on success the row's email is updated locally (admin: also the pin's email, so "Just added" is kept) and the usual reload runs.
14. (engineer must look; new strings; decided by the orchestrator on the engineer's delegation (unattended run)) D13: a new `emailCorrect.*` namespace in `en.json` and `ru.json`, neutral tone, formal «вы»: `open`, `title`, `current`, `field`, `save`, `saving`, `cancel`, `errors.locked`, `errors.deactivated`; texts in design.md "Copy". The ru "Неверный адрес?" is a question like the en text, though `design-code.md#Copy and languages` makes ru action buttons infinitives. Undo: copy only.
15. (engineer must look; changed existing tests; decided by the orchestrator on the engineer's delegation (unattended run)) The notice gains a button, so these existing tests change and none is weakened: `frontend/src/pages/StudentsPage.test.tsx` Tab-order lists (about lines 2525 and 2612, one more entry "Wrong address?" before Close), `frontend/e2e/students.spec.ts` Tab list (about line 853), `frontend/src/i18n/busyLabels.test.ts` (`BUSY_KEYS` plus `emailCorrect.saving`). A fresh `reviewer` checks the test diff against the scenarios in the code phase.
16. (engineer must look; MODIFIED scenarios; decided by the orchestrator on the engineer's delegation (unattended run)) Changes to existing scenarios, only where the new button requires it. `web-admin-teachers`: R8 statement shortened (478 to 473 characters: "Send again SHALL repeat R5's request and keep one notice, its failures inside it", "Close SHALL restore focus as R3 and keep nothing of the link"; "with 'Wrong address?' (R12)" added); R8-S1 (the button list gains "Wrong address?" and the rule for its absence); R8-S16 ("Wrong address?" is removed with "Send again" in the final error). `web-teacher-students`: R6 statement shortened (490 before, 494 with the button: "repeat the reset link", "its failures inside it"; "Wrong address?" (R8) added); R6-S1 (button list); R6-S2 and R6-S3 (Tab order gains "Wrong address?"); R6-S3 last line ("Send again" and "Wrong address?" of another student's notice are disabled during a row action); R6-S13 (the button is removed in the final error). New scenarios continue after the last on main: admin R8-S17 to S19, students R6-S25 to S27 (the button, no parallel requests, 360 px with three buttons). R8-S4, R8-S8, R8-S11, R6-S9 and the others stay as they are.

## Why

After "A link is on its way to {email}" the admin or teacher who typed a wrong address has no way to fix it: the link went to a stranger or nowhere, and the only remedy is to deactivate or remove the account and create it again. The backend can correct the address of an account that has not set a password and send a new link (#523). This change gives that action a place: the "Wrong address?" button in the notice (#489 admin page, #526 students page) opens one dialog.

## What Changes

- The shared `MailedLinkNotice` is used with a third button, "Wrong address?", on `/admin` and `/teacher/students` (shown when the notice has an account id; hidden after a final resend failure).
- One new shared dialog "Change email address": the current address, one email field prefilled with it, Cancel and Save. Save calls `POST /api/admin/teachers/{id}/email` (admin) or `POST /api/teacher/students/{id}/email` (students) with the trimmed address.
- Success closes the dialog and shows the notice (or link box) for the new address; the old notice is gone and the row shows the new address. Errors stay in the dialog with the typed value; 404 closes dialog and notice and loads the list again.
- New requirements: `web-admin-teachers` R12 and `web-teacher-students` R8. MODIFIED: `web-admin-teachers` R8 and `web-teacher-students` R6 (the button; decision 16).
- New: `frontend/src/ui/CorrectEmailDialog.tsx`, two API functions, the `emailCorrect.*` keys.

## Out of scope

- The row entry point of the same dialog for a student who has not set a password (#583); moving row action errors into the follow row (#931).
- Any backend or API contract change; the real smtp path in e2e (#586); the admin student lookup (#348).
- A tooltip, a hide-for-password rule on the button (decision 3, option c), a silent 404.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-admin-teachers`: ADDED R12 (the dialog); MODIFIED R8 (the button in the notice).
- `web-teacher-students`: ADDED R8 (the dialog); MODIFIED R6 (the button in the notice).

Size: 2 ADDED and 2 MODIFIED requirements, frontend scenarios only (both capabilities are in `FRONTEND_CAPABILITIES`).

## Impact

`frontend/src/ui/CorrectEmailDialog.tsx` (new), `frontend/src/ui/MailedLinkNotice.tsx` (one line), `frontend/src/pages/AdminTeachersPage.tsx`, `frontend/src/pages/StudentsPage.tsx`, `frontend/src/api/adminTeachers.ts`, `frontend/src/api/teacherStudents.ts`, `frontend/src/i18n/en.json` and `ru.json`, and the tests in design.md "Existing tests that change". No dependency, token, endpoint or migration.
