# Tasks

## 1. Failing tests

- [x] 1.1 Extend `CourseSharePreviewTest` for content-sharing R4-S2 (languages "ru"/"en" and "en"/"ru", exact property set) and add R4-S6 (courses without a target, en and ru, `targetLanguage` present and null); keep the existing assertions
- [x] 1.2 Extend `LessonSharePreviewTest` for R5-S1 (languages "ru"/"en" and "en"/"ru", exact property set) and R5-S2 case (1) (`instructionLanguage` "ru", `targetLanguage` "en"), and add R5-S4; scenario ID in `@DisplayName`, `// given`, `// when`, `// then`; keep the existing assertions
- [x] 1.3 Run `./gradlew test` and `scripts/check-scenario-coverage.sh`; verify every changed or new test fails at its THEN step (not in setup) and every other test passes

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP: no production code before approval

## 3. Implementation (backend)

- [ ] 3.1 Add `instructionLanguage` and `targetLanguage` to `SharePreviewResponse.Lesson` and to `LessonPreview`, fill them from the lesson's course in `SharePreviewService` through a teacher-scoped `findCourse(target.courseId(), target.teacherId())` on both lesson paths, and map them in `ShareController` (design); verify R4-S2, R4-S6, R5-S1, R5-S2 and R5-S4 pass
- [ ] 3.2 Run `./gradlew cleanTest test` and `scripts/check-scenario-coverage.sh`; verify the full suite is green

## Workflow follow-up

- Code review gate: the review runs, then the engineer approves the code in the PR.
- Archive in the same PR after code approval, after confirming every scenario ID has a matching test.
- Mark the PR ready for the final code owner review.
