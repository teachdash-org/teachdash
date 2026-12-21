# Design

## Context

`SharePreviewResponse.Lesson` is `{kind, teacherName, lesson}`; `ShareController` maps `SharePreviewService.LessonPreview` to it, for both endpoints and both link kinds. Only the course branch of `preview` loads the course (`findCourse`); the lesson paths call only `readUnrestricted`, which returns no languages. The course-kind response already carries `instructionLanguage` and `targetLanguage` from the course.

## Decisions

- `SharePreviewResponse.Lesson` gets `instructionLanguage` and `targetLanguage` between `teacherName` and `lesson` (the property order of R4).
- Both lesson paths (`preview` for a lesson link, `previewLesson` for either link kind) add a teacher-scoped `findCourse(target.courseId(), target.teacherId())` lookup; a missing course is the uniform 404 of R6.
- `LessonPreview` carries the two values of the lesson's course (the course of the resolved lesson, for a course link and for a lesson link alike), so there is one response shape for both endpoints.
- `targetLanguage` is serialized as for the course kind: present and null for a course without a target, never omitted.
- Nothing is stored; no Flyway migration, no new dependency. Teacher scoping and the 404 rules (R6) are untouched, as is the student projection.
