# Tasks: ui-small-fixes-m01

Frontend only: no "Failing tests" section. In every slice the new tests are written first and run on the present code; they MUST fail at their THEN step before the fix, except the runs that guard behaviour that stays. Test titles of a scenario start with "[<scenario ID>]". Playwright in a slice: `npx playwright test --project=desktop-chromium --grep-invert zshots -g "<ids>"`. Each slice ends with its Vitest files, lint and type check green.

## 1. Focus after a retry on the student lesson page (#968)

- [x] 1.1 Add the failing test `[web-student-content/R3-S15]` in `frontend/src/pages/StudentLessonPage.test.tsx` (both "Try again" buttons; 200, 500, 404; focus moved to "Teachers"), and a run of `[web-student-content/R3-S10]` there: the retry answers a lesson with no parts and the answers request fails. Verify: all three outcomes of R3-S15 fail today (200 and 404 with focus on the h1, 500 with focus on "Try again"), and the R3-S10 run fails with focus on `<body>`.
- [x] 1.2 Fix it with design decision 1. Verify: 1.1 green; `[web-student-content/R3-S9]`, the other `R3-S10` runs, `R4-S14`, `R9-S3`, `R9-S4`, `R4-S11` stay green unchanged in Vitest and `e2e/studentLesson.spec.ts`.

## 2. Checks of malformed answers (#971)

- [x] 2.1 User check, failing tests first: a unit test file beside `frontend/src/api/toId.ts` with every accepted real shape (admin without `nativeLanguage`, teacher, student; numeric id; unknown field; non-string `email`/`timeZone` to `''`; non-string or empty `nativeLanguage` left out) and each rejected shape (not an object, no usable `id`, unknown or missing `role`, non-string `name`). Verify: fails before the check exists.
- [x] 2.2 One failing test per caller's error state: `[web-auth/R2-S7]` (startup error, recovers on "Try again") and `[web-auth/R1-S6]` in `frontend/src/App.test.tsx`; `[web-auth/R2-S10]` for the role check (beside the runs in `frontend/src/auth/sessionCheck.test.tsx` or `pages/StudentsPage.test.tsx`); `[web-profile/R2-S6]` in `frontend/src/pages/ProfilePage.test.tsx` (typed values and header kept, no success message); without a scenario ID, set-password (banner) in `pages/SetPasswordPage.test.tsx` and join (startup error with "Try again") in `pages/JoinPage.test.tsx` or `App.test.tsx`. Verify: they fail at their THEN step.
- [x] 2.3 Implement design decision 2. Verify: 2.1 and 2.2 green; `auth/AuthProvider.test.tsx`, `sessionCheck.test.tsx`, `sessionEnded.test.tsx`, `startupTimeout.test.tsx` and `Rail.test.tsx` stay green (complete a mock only if it lacks `id`, `name` or `role`).
- [x] 2.4 Media, failing tests first: in `frontend/src/api/media.test.ts` the accepted limits (also 0 and a use above the quota) and upload answers (a non-string `kind` or `contentType` to `''`) and each rejected shape (the upload rejection carries the status); in `frontend/e2e/mediaUpload.spec.ts` the new runs of `[web-media/R3-S3]` (first read and refresh) and `[web-media/R3-S9]`. Verify: the rejected runs fail.
- [x] 2.5 Implement design decision 3. Verify: 2.4 green; `ui/MediaUpload.test.tsx`, the `labelPictures` editor tests and `[web-media/R3-S8]`, `R3-S12` stay green.
- [x] 2.6 Delete `Teacher.role` (decision 4) in `api/adminTeachers.ts`. Verify: type check, `api/adminTeachers.test.ts` and `pages/AdminTeachersPage.test.tsx`, `AdminTeacherPage.test.tsx` green (drop `role` from a typed `Teacher` object only where the type check asks).
- [x] 2.7 `toId` (decision 5): add an empty-id case (no scenario ID of its own; keep the file's existing title style) to `api/items.test.ts`, `courses.test.ts`, `parts.test.ts`, `courseStudents.test.ts`, `lessons.test.ts` and `lessonAccess.test.ts` (both parsers), see them fail, then use `toId` in the seven places. Verify: green.

## 3. Steady dialog field (#980)

- [x] 3.1 Add the failing `[web-course-students/R1-S8]` Playwright test in `frontend/e2e/courseAssign.spec.ts` at 1280 and 360: the tops of the label and the select, relative to the dialog, before and after "Assign" with nothing chosen. Verify: it fails by about 3px.
- [x] 3.2 Apply design decision 6 in `ui/FieldSpace.module.css`. Verify: 3.1 green; `[web-course-students/R1-S10]` in the same file and `[web-homework/R2-S9]` in `e2e/homeworkSelect.spec.ts` stay green.
- [x] 3.3 Measure the Copy lesson dialog at 1280 and 360 (loading, ready and load error have one height; the field does not move with its error) and the Add to homework dialog once, its homework load error included. Put the numbers in the implementer's report; no scenario.

## 4. Final checks

- [x] 4.1 Vitest, lint, format check, type check, `check-design-tokens` and `scripts/check-scenario-coverage.sh` pass.
- [x] 4.2 Full Playwright suite on desktop-chromium, phone-chrome and phone-safari (test-runner). Passed: 4061, 700 skipped, 0 failed on 3 projects; Vitest 5416.
- [x] 4.3 The crops of design.md "Shot list", the Assign loading and load-error states included.
- [x] 4.4 Publish the live-check items of design.md in the PR.

## Workflow follow-up

- Code review gate (code-gate-reviewer and visual-reviewer).
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
