# Design

## Context

`SharePreviewResponse.Lesson` is `{kind, teacherName, lesson}`; `ShareController` maps `SharePreviewService.LessonPreview` to it, for both endpoints and both link kinds. The course of the resolved lesson is already loaded to check the link scope, and the course-kind response already carries `instructionLanguage` and `targetLanguage` from it.

## Decisions

- `SharePreviewResponse.Lesson` gets `instructionLanguage` and `targetLanguage` between `teacherName` and `lesson` (the property order of R4).
- `LessonPreview` carries the two values of the lesson's course (the course of the resolved lesson, for a course link and for a lesson link alike), so there is one response shape for both endpoints.
- `targetLanguage` is serialized as for the course kind: present and null for a course without a target, never omitted.
- Nothing is stored; no Flyway migration, no new dependency. Teacher scoping and the 404 rules (R6) are untouched, as is the student projection.
