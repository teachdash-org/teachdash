# Tasks

Frontend-only change: no "Failing tests" section and no test review task (no tests gate). Each slice lands its own tests: Vitest, one per scenario, with `[<scenario ID>]` at the start of the title, and targeted Playwright (desktop-chromium, `--workers=2`, with `--grep-invert zshots` while that temporary spec exists, no lock). Vitest runs set `VITEST_MAX_WORKERS=4`. No slice runs the full suite; that is the test-runner's job after the last slice. Placement and look follow "UI design" in design.md.

## 1. Client and counts component

- [x] 1.1 `frontend/src/api/progress.ts`: the types and the two functions of design.md "Client", with unit tests of the paths, of the optional count properties of a closed lesson and of `lessonId` converted to a string. Done when they pass.
- [x] 1.2 `frontend/src/ui/ProgressCounts` (item look, `size` small and base, `<ul>`, `aria-hidden` icon, `Intl.NumberFormat`), the `DataTable.module.css` indent rule for a numbered row's `detail`, and the `counts` prop of `ShortLinkStatusRow` with its line; unit tests of the component (order, zeros, text with number, no colour-only meaning). Done when they and the existing tests of `DataTable` and `ShortLinkList` pass.
- [x] 1.3 i18n: the five `courseProgress.*` keys of design.md in `en.json` and `ru.json`. Done when the i18n key-parity test passes.

## 2. Teacher page

- [x] 2.1 Existing test change (RD13, engineer must look): add a progress route to the mock of `StudentLessonsPage.test.tsx`; no assertion removed, no THEN changed. Done when the existing tests of that file pass as before.
- [x] 2.2 `StudentLessonsPage`: the own progress effect (loading, ready, failed), counts per row, the total, the loading line, the error with "Try again" and its `focusUnmoved` focus, the progress request sent in the same moment as the list's and shown only while the list is shown, a 401 and a 403 handled as the page's other requests, the list's "Try again" also asking for progress, ids in both answers only, no refresh after Open or Close; unit tests of web-course-students/R11-S1 to R11-S14 and the teacher half of web-student-content/R13-S1. Done when they and the existing tests of the file pass.
- [x] 2.3 Playwright (existing `studentLessonsFit` or a new spec in the same area): web-course-students/R11-S1 and R11-S5 with real counts, and the teacher half of web-student-content/R13-S2 (360 px, `en` and `ru`), R13-S3 (keyboard order) and R13-S4 (200% zoom). Done when they and the existing e2e files of the page pass on desktop-chromium.

## 3. Student page

- [x] 3.1 Existing test change (RD13, engineer must look): add a progress route to the mock of `StudentCoursePage.test.tsx`; no assertion removed, no THEN changed. Done when the existing tests of that file pass as before.
- [x] 3.2 `StudentCoursePage`: the same progress effect and states for the student's list, counts on open rows only (the list's own open state decides), the total for open lessons, the loading line and error in the intro block, the retry focus; unit tests of web-student-content/R12-S1 to R12-S13 and the student half of R13-S1. Done when they and the existing tests of the file pass.
- [x] 3.3 Playwright (existing `studentCourses` or `studentLessonsFit` area): web-student-content/R12-S1 and R12-S5 with real counts (a closed lesson with answers shows none), and the student half of R13-S2, R13-S3 and R13-S4 (the 360 and 320 px widths, `en` and `ru`). Done when they and the existing e2e files of the page pass on desktop-chromium.

## 4. Verification

- [x] 4.1 Run lint, the format check, the unit tests of both pages, the build and `scripts/check-scenario-coverage.sh --strict`. Done when all pass.
- [x] 4.2 The test-runner runs the full Playwright suite on all 3 projects (desktop-chromium, phone-chrome, phone-safari) once, after the last slice, in the background through `lockf -k /tmp/teachdash-e2e.lock`. Done when it is green or each failure is explained.
- [x] 4.3 Final shots at 1280x800 per the shot list of design.md (13 shots, en), checked by the visual-reviewer against "UI design", and the live check of the items in design.md ("Live-check items") in a real browser. Done when the shots are attached to the PR and each live-check item is reported.

## Workflow follow-up

- Run the code review.
- Code gate.
- In the PR block "Decisions to check" record RD13 (the two existing test mocks change) RD14 (the progress GETs keep the default session handling) and RD15 (one change across two pages).
- Archive the change in the same PR, sync the deltas and verify scenario coverage.
- Mark the PR ready for the final code owner review. The PR closes #485.
