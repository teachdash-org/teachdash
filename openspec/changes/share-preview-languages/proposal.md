# Proposal: share-preview-languages

## Clarifications

Issue #609. The run is unattended; every gate and question is delegated to the main agent. The issue fixes the contract (response shape, status codes, no new storage). Decisions, each decided by the main agent on the engineer's delegation (unattended):

1. No research angles: the issue fixes the contract; the code is the `SharePreviewResponse.Lesson` record (`backend/src/main/java/com/teachdash/sharelinks/api/dto/SharePreviewResponse.java`) and where it is built (`ShareController`); `frontend/src` does not consume the share preview yet. Decided by the main agent on the engineer's delegation (unattended).
2. R4-S2, R5-S1 and R5-S2 are extended with the exact property set and the language values. In the extended R4-S2 and R5-S1 both courses have a target that differs from the instruction language ("English B1": instruction "ru", target "en"; the Russian-content course: instruction "en", target "ru", with its Russian content and the "ZXQ-верно" check kept), so a swapped mapping fails. R5-S2 case (1) states the languages of the course of "Greetings". Decided by the main agent on the engineer's delegation (unattended).
3. R4-S6 (lesson opened through a course link) and R5-S4 (lesson link) are added for courses without a target, one with en content ("Maths", instruction "en", lesson "Algebra") and one with ru content ("Литература 9 класс", instruction "ru", lesson "Басни Крылова"): `instructionLanguage` as stored, `targetLanguage` present and null, exact property set. Decided by the main agent on the engineer's delegation (unattended).
4. Property order in the text: kind, teacherName, instructionLanguage, targetLanguage, lesson. Decided by the main agent on the engineer's delegation (unattended).
5. The existing tests `LessonSharePreviewTest` and `CourseSharePreviewTest` are extended for the changed scenarios (they gain assertions, none is weakened). A run decision, logged for the PR block "Decisions to check". Decided by the main agent on the engineer's delegation (unattended).
6. Teacher scoping: no new access path; R4-S4 and R5-S2 keep testing another teacher's lessons. No student data (R4-S3 is unchanged; its "exactly those of R4" follows the new requirement text). Decided by the main agent on the engineer's delegation (unattended).
7. Pass 1 changes the shared helper `assertLessonPreview` in `SharePreviewApiTest` to require the exact set {kind, teacherName, instructionLanguage, targetLanguage, lesson}. The unchanged tests of R4-S3, R4-S4, R4-S5 and R5-S3 use it and are red until pass 2; their THEN ("exactly those of R4" or R5) follows the modified requirement, so the check is strengthened, not weakened. Rejected: a lenient helper variant for those tests (it would loosen an approved check). The pass-1 `reviewer` (reviewer-1) found no problem. Undo: restore the old helper set. A run decision, decided by the main agent on the engineer's delegation (unattended).

## Why

The share preview page cannot render a shared lesson in the right language, and cannot offer only courses with the same language pair, because the lesson-kind response has no language.

## What changes

- The lesson-kind response of `POST /api/teacher/share/preview` (lesson link) and of `POST /api/teacher/share/preview/lesson` (course link and lesson link) becomes `{kind: "lesson", teacherName, instructionLanguage, targetLanguage, lesson}`.
- The languages are those of the lesson's course; `targetLanguage` is present and null for a course without a target.
- The course-kind response, request bodies, status codes, `no-store` and the R6 404s are unchanged. Nothing new is stored.

## Out of scope

- The frontend page (it does not consume the share preview yet).
- Any other new property, teacher item payload or student data.
- A Flyway migration.

## Capabilities

- `content-sharing`: MODIFIED R4 and R5 (the new properties; R4-S2, R5-S1, R5-S2 extended; R4-S6 and R5-S4 added). No ADDED requirement. Backend only, one layer.

## Impact

- Backend: `SharePreviewResponse.Lesson`, `SharePreviewService.LessonPreview` and where they are built (`ShareController`, `SharePreviewService`). No migration, no new dependency.
