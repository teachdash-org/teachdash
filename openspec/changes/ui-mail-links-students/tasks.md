# Tasks

Frontend only: no "Failing tests" section and no test review. Tests and code are reviewed together at the code gate. Read design.md before the first group.

## Run rules

- **Merge rule.** After the last group and before the full run, the final shots and the PR-level reviews, fetch and, if `origin/main` moved, merge it into the change branch with a plain merge commit (never a rebase, never a force-push). This change has no tests gate. A real clash of behaviour is not guessed: return it with the files named.
- **Machine load.** Every Vitest run sets `VITEST_MAX_WORKERS=4`. A full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`. The full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background. Targeted Playwright runs take no lock and use `--workers=2`.
- Every new test starts its title with `[<scenario ID>]`. Mail answers in Playwright come from `page.route` mocks (the compose stack runs in response mode); the real smtp path is #586.

## 1. API answer union (R2, R3, R6)

- [x] 1.1 In `frontend/src/api/teacherStudents.ts` read link and `mailedTo` as non-empty strings: `addStudent` returns `{id, link?, mailedTo?}`, `issueResetLink` returns a union of link, mailed or (as today) a thrown generic error; a usable link wins over `mailedTo`. Change the tests at about lines 40-44 and 66-70 of `teacherStudents.test.ts` (proposal decision 9) and add unit tests for R6-S22 (both, neither, empty string, number, `null`, object).

## 2. Page state, the slot and the notice (R2, R3, R6)

- [x] 2.1 Copy `NoticeSlot` from `AdminTeachersPage.tsx` to `frontend/src/ui/NoticeSlot.tsx` (admin page untouched). In `StudentsPage.tsx` make `ShownLink` a union, branch `linkBox` on `kind`, pass `mailedTo` from `AddStudentDialog` through `onAdded`, render the notice by portal into one host so it keeps its state when it moves (R6-S2, R6-S3, R6-S6 to R6-S8, R6-S17, R6-S18, R6-S19), and add the always-rendered `LiveStatus` announcement (R6-S20).
- [x] 2.2 Send again: the resend path with `busyAction`, no `refocusId`, its own `catch`, the page guard, the sequence check for late answers, 429 without retry, other errors with Try again, 404 and 409 final, a link answer replacing the notice, a malformed answer inside the notice (R6-S9 to R6-S16); `sendDisabled={busyId !== undefined}` so Send again is natively disabled while any row action runs (R6-S3), and check the focus restore after the button is enabled again; check in code that `NoticeSlot` keeps focus on Close across the host move to above the list after the reload drops the row (R6-S13).
- [x] 2.3 Add `errors.EMAIL_NOT_DELIVERABLE` to `frontend/src/i18n/en.json` and `ru.json` (design.md "Copy"); check 429 and 422 on the first actions in the dialog and the page alert (R6-S23, R6-S24).
- [x] 2.4 Unit and page tests in `StudentsPage.test.tsx` for R6-S1 to R6-S20, R6-S22 to R6-S24 (including Send again disabled during another row action, "Add student" and "Join link" enabled during a resend, the notice staying above the list after a 404 reload, and focus on "Add student" after Close during a resend); change the two "smtp mode" tests (proposal decision 9).

## 3. End to end

- [x] 3.1 Playwright in `frontend/e2e/students.spec.ts` with `page.route` mail mocks for R6-S1 to R6-S24 (focus, busy, 429, error with Try again, final error, 360 px in `en` and `ru` for R6-S21). Targeted run `students` with `--workers=2` on `desktop-chromium`, and on the phone projects for R6-S21.

## 4. Checks

- [x] 4.1 Run lint, format check, the design-token check, `VITEST_MAX_WORKERS=4` unit tests of the changed files and `scripts/check-scenario-coverage.sh`.
- [x] 4.2 Merge `origin/main` (merge rule), then the full Vitest run through `lockf -k /tmp/teachdash-unit.lock` and the full 3-project Playwright run through the test-runner with `lockf -k /tmp/teachdash-e2e.lock`.

## 5. Shots and live check

- [ ] 5.1 Take the final shots of design.md "Shot list" (desktop, 360 px and `ru` crops) into `frontend/screenshots/ui-mail-links-students/`.
- [ ] 5.2 The engineer does the live-check items of design.md "UI design".

## Workflow follow-up

- [ ] 6.1 Code review gate (slice review and whole-PR review), then archive in the same PR and sync the specs.
- [ ] 6.2 Mark the PR ready for the final code owner review.
