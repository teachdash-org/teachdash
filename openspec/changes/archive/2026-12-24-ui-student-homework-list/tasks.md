# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Each group lands its own tests with "[<capability>/R<n>-S<m>]" at the start of the title; tests and code are reviewed together at the code gate. No backend change, new dependency, token, radius or shadow.

Run rules for every task that runs tests: every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`; the full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background; targeted Playwright runs take no lock, use `--project=desktop-chromium --workers=2` and add `--grep-invert zshots` while the temporary zshots spec exists. Never rebase and never force-push.

## 1. The rail link

- [x] 1.1 Add `web-homework` to `FRONTEND_CAPABILITIES` in `scripts/check-scenario-coverage.sh` if it is absent (on a merge conflict keep both sides).
- [x] 1.2 Add `rail.homework` ("Homework" / «Задания») to `frontend/src/i18n/en.json` and `ru.json`, and the student's entry between Home and Teachers in `frontend/src/ui/Rail.tsx` (design.md, Decisions); verified by 1.3 to 1.5.
- [x] 1.3 Change the Vitest tests that assert two student links; no assertion is removed and each also asserts the Homework link. `src/frame.test.tsx` `[web-client/R36-S1]`: the student's links are Home, Homework, Teachers, with `href` `/student/homework` on the second and `/student/teachers` on the third. `src/frame.test.tsx` `[web-client/R36-S2]`: three links and `data-columns` 4 for the student, Homework among them by name and `href`. `src/moreMenu.test.tsx` `[web-client/R47-S4]`: the student's list is Home, Homework, Teachers, then Profile, 4 columns, no "More". Verify both files pass with `VITEST_MAX_WORKERS=4`.
- [x] 1.4 Change the Playwright tests; no assertion is removed and each also asserts the Homework link. `e2e/rail.spec.ts` `[web-client/R36-S2]` (student): `data-columns` 4, links Home, Homework, Teachers, four items on one row with equal widths. `[web-client/R36-S12]`: the three student labels, «Задания» not clipped. `[web-client/R36-S29]` (extended): Homework is the one current link on `/student/homework` and on `/student/homework/<id>`, not current elsewhere, its `ru` label complete at 1024 px; mock `GET /api/student/homework` in the student helper where the address needs it. `e2e/studentCourses.spec.ts` `[web-student-content/R1-S8]` and `e2e/studentTeachers.spec.ts` `[web-student-teachers/R1-S6]`: `data-columns` 4 and four items, Homework among them. Verify with `rail`, `studentCourses` and `studentTeachers` targeted.
- [x] 1.5 `[web-client/R36-S26]`: check the existing held-press tests still pass and add the Homework link to the student's case as a link that takes no fill; verify with `rail` targeted.
- [x] 1.6 Edit `.agents/design/design-code.md` (design.md, Decisions, D10); verify by `git diff` that nothing else under `.agents/design/` changed and `scripts/check-design-index` passes.
- [x] 1.7 Run lint, format check, the Vitest files of this group and build.

## 2. The homework list page

- [x] 2.1 Add the API function with its validation, the due-date formatting and overdue helper, and the strings of design.md "Copy" in `en.json` and `ru.json` (reuse `homework.status.new`, `.onReview`, `.returned` and `.completed` if they are already on `main`); verify with Vitest logic tests (including a UTC-negative zone) and the bundle parity and copy-rule tests.
- [x] 2.2 Add the row variant in `src/ui/ShortLinkList`, the page and the route `/student/homework` under `RequireRole STUDENT` in `AppFrame`.
- [x] 2.3 Vitest page tests: web-homework/R11-S1 to R11-S6, R11-S8 to R11-S15, R12-S1 and R12-S2; verify they pass with `VITEST_MAX_WORKERS=4`.
- [x] 2.4 Playwright `e2e/studentHomework.spec.ts`: web-homework/R11-S7 (`timezoneId` "America/New_York", fixed clock), R12-S3, R12-S4 and R12-S5; verify targeted.
- [x] 2.5 Run lint, format check, the Vitest files of this group, build and `scripts/check-scenario-coverage.sh --strict`.

## 3. After the last slice

- [x] 3.1 If `origin/main` moved, merge it with a plain merge commit; a mechanical conflict keeps both sides, a clash of behaviour is reported, not guessed. Verify lint and build pass.
- [x] 3.2 Full test run: all unit tests (`VITEST_MAX_WORKERS=4`, under the unit lock), then the `test-runner` runs the full 3-project Playwright suite under the e2e lock, in the background; all green.
- [x] 3.3 Final shots of design.md "Shot list" from a temporary zshots spec, not committed; verify the files exist and the spec is deleted.
- [x] 3.4 Write the live-check items of design.md for the PR.

## Workflow follow-up

- Run the code review gate (`code-gate-reviewer` and `visual-reviewer` together) after the full test run and the final shots; the reviewer checks the changed existing tests (D11).
- Put the proposal's ENGINEER MUST LOOK items (D1, D4) in the PR block "Engineer must look".
- Archive the change in the same PR after code approval (ADDED `web-homework` R11, R12; MODIFIED `web-client` R36 and R47, `web-student-content` R1, `web-student-teachers` R1) and verify scenario coverage.
- Mark the PR ready for the final code owner review.
