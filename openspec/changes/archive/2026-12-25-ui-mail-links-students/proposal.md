# Mail-mode link notice on the students page

## Clarifications

Unattended run (orchestrator mode). Sources: `.agents/reports/ui-mail-links-students/clarify.md` and `.agents/reports/ui-mail-links-students/frontend-researcher-1.md`. Issue #526. Every decision below was decided by the main agent on the engineer's delegation (unattended run), the option easiest to undo.

1. (routine) The new requirement is R6 "Mailed-link notice": R5 is taken on main by "Remove a student", so the issue's "R5" is a stale reservation.
2. (engineer must look; deviates from the issue wording) The notice text reuses `mailedLink.*` verbatim, including "and replaces any earlier link", which the issue sentence omits. The words are the same on both pages and the clause is true (R3-S3). No new strings for the notice. Undo: a new key with the issue's sentence.
3. (routine) `NoticeSlot` is copied from `AdminTeachersPage.tsx` to `frontend/src/ui/NoticeSlot.tsx` and used on the students page by portal, so the notice keeps its state when it moves into its row after the list reload. `AdminTeachersPage.tsx` is not touched (open PR #1063 edits it); switching the admin page to the shared file is a follow-up after #1063 merges, noted on #931 (which reworks the follow row on both pages). Undo: delete the file.
4. (routine) A Send again answer 404 `NOT_FOUND` is final like 409 `TARGET_ACCOUNT_DEACTIVATED` (error, no Try again, Send again removed, focus on Close), because R3-S7 lists both as this page's refusals. Difference from admin R8. Undo: drop 404 from the final codes.
5. (engineer must look; new string for both pages) 422 `EMAIL_NOT_DELIVERABLE` gets `errors.EMAIL_NOT_DELIVERABLE` in this change: en "A link cannot be sent to this email address. Check that the address is correct." and ru «На этот адрес электронной почты нельзя отправить ссылку. Проверьте, что адрес указан верно.». It is written as a scenario of R6 (R6-S24: the dialog banner for create, the page alert of R3-S7 for the reset-link, inside the notice for Send again). The key is shared, so `/admin` shows the same text with no admin scenario. Not split into its own issue. Undo: delete two keys and one scenario.
6. (routine) A 422 on Send again keeps "Try again", as admin R8 is written, so both pages behave alike (a retry is harmless: nothing is stored or sent).
7. (routine) Source-decided items accepted as the researcher lists them: both notice buttons secondary; a `Panel` box in the follow row with no divider; a separate always-rendered `LiveStatus` announces the notice; 429 is an alert without retry and other errors are a banner with Try again; the pending retry is `aria-disabled`; no new token.
8. (routine) Out of scope, existing behaviour unchanged: a 201 create with `mailedTo` and no usable `id` (generic error in the dialog), and a 201 create with neither link nor `mailedTo`.
9. (engineer must look; changed existing tests) Tests the new behaviour forces to change: in `frontend/src/pages/StudentsPage.test.tsx` the two "smtp mode" tests (about lines 1498-1550: they asserted no notice and no Close; they now expect the notice, Close and the announcement) and in `frontend/src/api/teacherStudents.test.ts` the tests at about lines 40-44 and 66-70 (the answer now carries `mailedTo`). Not a weakening: the new THEN adds assertions. In the code phase a fresh `reviewer` checks the test diff against the scenarios.
10. (routine) The R2 body was 487 characters; MODIFIED R2 is reworded to stay below 500 without changing its meaning ("with a hint under it" becomes "with a hint", and it names "the link (R3) or notice (R6)"). Its scenarios are unchanged.
11. (engineer must look; decided by the main agent on the engineer's delegation (unattended run), critic Q1) 422 `EMAIL_NOT_DELIVERABLE` on a row action and on Send again stays as written (option A: Try again on Send again, the same text on the row action), for parity with admin R8 and easiest to undo; the advice becomes actionable with #528. No spec text change.
12. (routine; decided by the main agent on the engineer's delegation (unattended run)) The "UI design" shot list also covers 360 px and `ru` where text length matters: 360 px crops of the notice states, the dialog banner and the page alert with the 422 and 429 texts, and `ru` crops of the notice states, the 422 and 429 texts and the button wrapping at 360 px. The live-check items stay for what a shot cannot show (keyboard, screen reader).
13. (engineer must look; changed existing test; decided by the main agent on the engineer's delegation (unattended run), code phase) The always-rendered R6-S20 `LiveStatus` makes the locator `page.getByRole('main').getByRole('status')` of the existing e2e test `[web-teacher-students/R5-S4]` (`frontend/e2e/students.spec.ts`) match two regions. Options (researcher): (a1) add `.first()` with a comment (the removal region comes before the announcement); (a2) a CSS locator by class absence; (b) render the `LiveStatus` outside `<main>` (markup change). Chosen (a1): one line, every R5-S4 assertion kept, easiest to undo. Undo: drop `.first()` and move the region. A fresh `reviewer` checks the test diff.
14. (engineer must look; scenario GIVEN/THEN changed after the spec approval; decided by the main agent on the engineer's delegation (unattended run), slice review `reviewer-2.md` F1) R6-S17 run 2 ("above the table") cannot be reached: the notice is above the table only while its student has no row, and Remove exists only on a row. Options: drop the run, or keep it with a note that it is unreachable. Chosen: drop it (the other runs renumbered, nothing else changes). The spec gate is requested again with a critic re-review. Undo: restore the run.
15. (engineer must look; changed existing tests beyond decision 9; decided by the main agent on the engineer's delegation (unattended run), code phase) The code phase changed three, not two, existing tests in `teacherStudents.test.ts` (the mailed add, the reset-link link and the reset-link mailed answer: each now asserts the `mailedTo` shape; none is weakened) and added a file-level `afterEach` in `StudentsPage.test.tsx` that resets the language to `en` (test isolation; no assertion removed). A fresh `reviewer` (`.agents/reports/ui-mail-links-students/reviewer-4.md`, 0 findings) checked every changed existing test (decisions 9, 13, this one) against the scenarios. Undo: revert those test hunks with the matching code.
16. (engineer must look; ordered by the engineer, 2026-12-25) After the PR-level reviews started, `origin/main` was merged into the branch on the engineer's own order (merge commit e5ce7df07, parents d7875e6f1 and main 564b15e14; the one conflict, `frontend/e2e/students.spec.ts`, was mechanical: main's R7 Dictionary link tests of PR #1095 and this change's R6 tests, both kept whole). The engineer's words: "run no local step because of this merge: no full test run, no review of the merge, no new gate request. CI on the new head is enough." The last local full runs are at the pre-merge heads (a5ca52862: Vitest 6297 passed; d7875e6f1: 3-project Playwright 4595 passed, 0 failed); e2e after this merge was not run locally. The reviews' heads are pre-merge (`code-gate-reviewer-1.md` at edd2015e7 with a diff-checked fix d7875e6f1, `visual-reviewer-2.md` at d7875e6f1); the merge commit is outside their scope.
- **Overlap check (2026-12-25).** Open PRs #1090, #1086, #1080, #1076, #1063, #1062, #1047 and #1045 carry no `web-teacher-students` delta. #1063 edits `AdminTeachersPage.tsx` (see decision 3); #1076 edits `en.json` and `ru.json` (different keys).

## Why

In mail mode (#417) the backend sends the link by email and answers `{mailedTo}` without a link. On `/teacher/students` the API layer drops the address, so after "Add student" or "Password reset link" the teacher sees nothing, and cannot tell that the mail left (#526). The admin page got its notice in #489.

## What Changes

- "Add student" and "Password reset link" accept `mailedTo` and show the shared notice in the place of the R3 link box (the full-span row after the student): "A link is on its way to {email}. It works once within 7 days and replaces any earlier link." with "Send again" and "Close".
- Send again repeats the reset-link request, keeps one notice and shows its failures (429, other errors, final errors) inside it.
- 429 on the first action shows the rate-limit message; 422 `EMAIL_NOT_DELIVERABLE` shows a new translated text (decision 5).
- New requirement R6 (scenarios R6-S1..S24); R2 and R3 MODIFIED (body only, "link (R3) or notice (R6)"); their scenarios are unchanged.
- Reused: `MailedLinkNotice` and `mailedLink.*` from #489. New: `frontend/src/ui/NoticeSlot.tsx` (a copy, decision 3), the two `errors.EMAIL_NOT_DELIVERABLE` keys.

## Out of scope

- "Wrong address?" (#528); the place of row-action errors (#931); the admin student lookup (#348).
- Decision 8 (create answers with no usable `id`, or with neither link nor `mailedTo`).
- Any backend or API change; the real smtp path in e2e (#586).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-teacher-students`: MODIFIED R2, R3 (the notice beside the link); ADDED R6 (the mailed-link notice). R1, R4 and R5 stay as they are.

## Impact

`frontend/src/api/teacherStudents.ts`, `frontend/src/pages/StudentsPage.tsx`, `frontend/src/pages/AddStudentDialog.tsx` (added-student payload), the new `frontend/src/ui/NoticeSlot.tsx`, `frontend/src/i18n/en.json` and `ru.json` (the two error keys), and the tests `StudentsPage.test.tsx`, `teacherStudents.test.ts`, `e2e/students.spec.ts`. No dependency, token, endpoint or migration; no `web-client` or `web-admin-teachers` requirement changes.
