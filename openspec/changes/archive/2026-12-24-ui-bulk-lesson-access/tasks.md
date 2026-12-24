# Tasks

A frontend change: no "Failing tests" section and no test review task. Every test title starts with `[<scenario ID>]`. Strings, focus rules and states are in `design.md`. Slices run targeted Playwright files on `desktop-chromium` only (`--grep-invert zshots` while the temporary shots spec exists).

## 1. Frontend: "Open all" and "Close all"

- [x] 1.1 Before the first production-code change, take the "before" shot of the lessons page into `frontend/screenshots/ui-bulk-lesson-access/before/` (`.agents/zshots.md`); verify the file exists
- [x] 1.2 Add `openAllLessons` and `closeAllLessons` to `api/lessonAccess.ts`, the `openAll`, `closeAll` and `reloadFailed` keys, the header buttons, `pages/CloseAllLessonsDialog.tsx` and the re-read with its lock; verify with Vitest tests for web-course-students R12-S1, S2, S3, S4 and S5 in `pages/StudentLessonsBulk.test.tsx`
- [x] 1.3 Add the failures and races: retry (the page stays locked while either retry runs), saved but not reloaded, 404, 401, empty list, lock, late answer, two alerts; verify with Vitest tests for R12-S6 to R12-S13 in the same file
- [x] 1.4 Update the header assertions of R3-S12 and R3-S1 in `pages/StudentLessonsPage.test.tsx` and the header pair in the Tab order of `e2e/studentLessonsFit.spec.ts` (R4-S3); verify `npm --prefix frontend run test` and a run of that e2e file pass
- [x] 1.5 Add `e2e/studentLessonsBulk.spec.ts` with R12-S14, S15 and S16, and one test of R12-S4 against the real backend; verify with a targeted run, and run the R12-S15 test on `phone-safari` too

## 2. Frontend: "All students"

- [x] 2.1 Add `openLessonForAll`, `closeLessonForAll` and `listLessonStudents` (validated) to `api/lessonAccess.ts`, the `allStudents` keys, the new list component in `src/ui`, `pages/AllStudentsDialog.tsx` and the row button; verify with Vitest tests for R13-S1 to R13-S4 and a request test for `listLessonStudents`
- [x] 2.2 Add the two actions, the confirmation step, the re-read and focus; verify with Vitest tests for R13-S5 to R13-S9
- [x] 2.3 Add the gone, empty, 204-then-404 and session cases; verify with Vitest tests for R13-S10 and R13-S11
- [x] 2.4 Update for the third row control: R3-S1, R3-S10, R5-S1 and R11-S6 in `pages/StudentLessonsPage.test.tsx`, R4-S2 and R4-S3 in `e2e/studentLessonsFit.spec.ts`, R5-S13 and R5-S14 in `e2e/studentResultsRow.spec.ts`, and web-student-content R13-S3 in `e2e/studentLessonsProgress.spec.ts`; verify `npm --prefix frontend run test` and targeted runs of these e2e files pass
- [x] 2.5 Add Playwright tests for R13-S12, S13 and S14 to `e2e/studentLessonsBulk.spec.ts`, and one test of R13-S5 against the real backend; verify with a targeted run, and run R13-S13 on `phone-safari` too

## 3. Frontend: shots and checks

- [x] 3.1 Take the shot list and do the live-check items of `design.md`; verify the files are in `frontend/screenshots/ui-bulk-lesson-access/` and the live checks are recorded
- [x] 3.2 Run `scripts/check-scenario-coverage.sh`, `openspec validate ui-bulk-lesson-access --strict` and the frontend lint and build; verify all pass

## Workflow follow-up

- Put the "Decisions to check" of `design.md` into the PR block, with the proposed `design-code.md` wording.
- Code review gate.
- After the code review the main agent starts the full suite on all 3 projects.
- Archive in the same PR.
- Mark the PR ready for the final code owner review.
