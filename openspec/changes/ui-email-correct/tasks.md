# Tasks

Frontend only: no "Failing tests" section and no test review. Tests and code are reviewed together at the code gate. Read design.md before the first group.

## Run rules

- **Merge rule.** After the last group and before the full run, the final shots and the PR-level reviews, fetch and, if `origin/main` moved, merge it into the change branch with a plain merge commit (never a rebase, never a force-push). This change has no tests gate. A real clash of behaviour is not guessed: return it with the files named.
- **Machine load.** Every Vitest run sets `VITEST_MAX_WORKERS=4`. A full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`. The full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background. Targeted Playwright runs take no lock and use `--workers=2`.
- Every new test starts its title with `[<scenario ID>]`. Mail answers in Playwright come from `page.route` mocks (the compose stack runs in response mode); the real smtp path is #586.
- Out of scope: the row entry point (#583) and the place of row action errors (#931).

## 1. Shared dialog, API and notice (R12, R8, R8-S17 and R6-S25)

- [ ] 1.1 Add `correctTeacherEmail` to `frontend/src/api/adminTeachers.ts` and `correctStudentEmail` to `frontend/src/api/teacherStudents.ts`: `POST .../email` with `{email}`, read `setPasswordLink` or `mailedTo` as non-empty strings (a usable link wins, neither throws). Unit tests for both answers, neither, and the empty, number, `null` and object shapes (R12-S11, R8-S5 and their students twins).
- [ ] 1.2 Add `frontend/src/ui/CorrectEmailDialog.tsx` (design.md decisions 3 to 7): props `currentEmail`, `opener`, `fallbackFocus`, `send`, `onCancel`, `onNotFound`; prefilled field (no `setSelectionRange`, no select-all; typing appends), the current-address line, Cancel then Save, Save disabled rule (trimmed, case-sensitive), busy Save, field errors for `EMAIL_TAKEN`, the 400 codes and 422, banners for the rest, focus rules (no `useRefocusAfterError`: `rememberFocus` at submit and `endRequest` at the end, Save as the target when nothing in the form had focus). Unit tests for R12-S1 to R12-S3, R12-S7 to R12-S13 and R12-S15 on the component (the students twins R8-S1 to R8-S14 share them; name the page that owns each test).
- [ ] 1.3 In `frontend/src/ui/MailedLinkNotice.tsx` do not render `actions` when the failure is final; add the unit test (R8-S16, R6-S13).
- [ ] 1.4 Add the `emailCorrect.*` keys to `frontend/src/i18n/en.json` and `ru.json` (design.md "Copy") and `emailCorrect.saving` to `BUSY_KEYS` in `frontend/src/i18n/busyLabels.test.ts` (proposal decision 15); `parity.test.ts` and `copyRules.test.ts` pass.

## 2. Admin page wiring (R12, R8)

- [ ] 2.1 In `frontend/src/pages/AdminTeachersPage.tsx` pass "Wrong address?" in the notice's `actions` when the notice has an account id, disabled while any row request runs, `Object.keys(busyActions).length > 0` (R8-S17, R8-S18, the third run of R8-S18 for Bob's row); open the dialog with the opener and the "Add teacher" fallback; `send` runs a new `RowAction` under `runRowAction`, errors returned to the dialog, not to `actionError`.
- [ ] 2.2 On success clear the dialog state first (`setCorrecting(undefined)`), then place the new notice or link box through `place()` with the old issuer, a one-shot focus flag decided at the answer (applied by the new box's mount effect, so it runs after the dialog cleanup), the row's email and the pin's email updated, then the usual reload by the rule of design.md decision 8 (R12-S4 to R12-S6, R12-S9 to R12-S11); 404 through `dropLink`, the `NOT_FOUND` alert, reload, focus "Add teacher" (R12-S12).
- [ ] 2.3 Page tests in `AdminTeachersPage.test.tsx` for R8-S1 (button), R8-S16, R8-S17, R8-S18 and R12-S1 to R12-S13, with `[<scenario ID>]` titles; the two tests that expect `[Close]` (about lines 6303, 6661) stay unchanged.

## 3. Students page wiring (R8, R6)

- [ ] 3.1 In `frontend/src/pages/StudentsPage.tsx` pass "Wrong address?" in the notice's `actions`, disabled with `busyId !== undefined` (R6-S25, R6-S26); open the dialog with the opener and the "Add student" fallback; `send` runs under `busyRef` with a new `busyAction: 'correct'`.
- [ ] 3.2 On success clear the dialog state first, then place the new box through `place()` with the old issuer and a one-shot focus flag, update the row's email locally, reload (R8-S4, R8-S5); 404 through the `onRemoved(student, true)` path (R8-S11).
- [ ] 3.3 Page tests in `StudentsPage.test.tsx` for R6-S1 to S3, R6-S13, R6-S25, R6-S26 and R8-S1 to R8-S12; change the two Tab-order tests (about lines 2525, 2612; proposal decision 15).

## 4. End to end

- [ ] 4.1 Playwright in `frontend/e2e/adminTeachers.spec.ts` and `frontend/e2e/students.spec.ts` with `page.route` mocks for R12-S1 to R12-S15, R8-S17 to R8-S19, R8-S1 to R8-S14 of the students page and R6-S25 to S27 (focus, busy, each error, 404, 360 px in `en` and `ru` for R8-S19, R12-S14, R6-S27 and R8-S13); change the Tab list in `students.spec.ts` (about line 853). Targeted runs of the two specs with `--workers=2` on `desktop-chromium`, and on the phone projects for the 360 px scenarios.

## 5. Checks

- [ ] 5.1 Run lint, format check, the design-token check, `VITEST_MAX_WORKERS=4` unit tests of the changed files and `scripts/check-scenario-coverage.sh`.
- [ ] 5.2 Merge `origin/main` (merge rule), then the full Vitest run through `lockf -k /tmp/teachdash-unit.lock` and the full 3-project Playwright run on `desktop-chromium`, `phone-chrome` and `phone-safari` through the test-runner with `lockf -k /tmp/teachdash-e2e.lock`.

## 6. Shots and live check

- [ ] 6.1 Take the final shots of design.md "Shot list", including the admin crop of the notice after the final resend error (the "before" crops from `main` first) into `frontend/screenshots/ui-email-correct/`.
- [ ] 6.2 The engineer does the live-check items of design.md "UI design".

## Workflow follow-up

- [ ] 7.1 Code review gate (slice review and whole-PR review), then archive in the same PR and sync the specs.
- [ ] 7.2 Mark the PR ready for the final code owner review.
