# Tasks

A frontend change: no "Failing tests" section and no test review task. Every test title starts with `[<scenario ID>]`. Strings, focus rules and states are in `design.md`.

## 1. Frontend: copy dialog on the course page

- [x] 1.1 Before the first production-code change, take the "before" crop of one lesson row into `frontend/screenshots/ui-lesson-copy/before/` (`.agents/zshots.md`); verify the file exists
- [x] 1.2 Add `copyLesson` to `api/lessons.ts` and the `en` and `ru` keys of `design.md` "Copy"; verify with a Vitest test of the request path and body in `api/lessons.test.ts` and the i18n key tests
- [x] 1.3 Add `pages/useMatchingCourses.ts` and `pages/CopyLessonDialog.tsx`, and wire "Copy" into `CoursePage.tsx` (button, dialog state, statuses and link, focus); verify with Vitest tests for R16-S1, S2, S3, S4, S5, S6, S13, S16, S17 and S18
- [x] 1.4 Add the failures: lesson limit, the classification of a 404, the failed re-read, current course gone, other failures and 401; verify with Vitest tests for R16-S7, S8, S9, S10, S11, S12, S14 and S15
- [x] 1.5 Add the Vitest test for R18-S1 (all Russian texts); verify it passes
- [x] 1.6 Update the two tests of `CoursePage.test.tsx` that `design.md` names (R5-S2, R8-S1) for the five buttons; verify `npm --prefix frontend run test` passes

## 2. Frontend: browser checks

- [x] 2.1 Add Playwright tests for R18-S2, S3 and S4 and one against the real backend for R16-S4 (copy into another course, then open it by the link); verify with a targeted `desktop-chromium` run
- [x] 2.2 Update the tests of `e2e/lessons.spec.ts` (R5-S9, R8-S2, R8-S3) and `e2e/courseStudentsFit.spec.ts` (web-course-students R2-S3) that `design.md` names; verify with a targeted `desktop-chromium` run of both files and a `phone-safari` run of the phone tests
- [x] 2.3 Take the shot list and do the live-check items of `design.md`; verify the files are in `frontend/screenshots/ui-lesson-copy/` and the live checks are recorded
- [x] 2.4 Run `scripts/check-scenario-coverage.sh`, `openspec validate ui-lesson-copy --strict` and the frontend lint and build; verify all pass

## Workflow follow-up

- The `test-runner` role runs the full suite on all 3 projects after the last slice.
- Put the `design-code.md` wording and the "Routine" items of `design.md` into the PR block "Decisions to check".
- Code review gate.
- Archive in the same PR; add "copying" of lessons to the Purpose of `openspec/specs/web-content-structure/spec.md`.
- Mark the PR ready for the final code owner review.
