# Proposal

## Why

A teacher shares the screen in a video call and goes through a lesson with the student in the preview. Answers can be typed there, but nothing checks them (#1284).

## Clarifications

Every answer below was decided by the main agent on the engineer's delegation (an unattended run). The issue's own decisions (endpoint, body, response, no storing, teacher-only items, `unchecked`, 409 for photo and voice, ids and roles) are in the requirement.

- **D1. Where does the production code go?** A new service in `answers/domain` calls the existing parse, validation and check code. No existing production file is changed and nothing is extracted from `AnswerService`. A new teacher-scoped select reads the item without a lock, hidden parts and teacher-only items included; `findVisibleItemInLesson` and `findItemInLesson` (`for key share`) are not reused. A test compares a first submit and the check for every type. No migration. Decided by the main agent on the engineer's delegation. Reason: PR #1336, since merged, was then open and rewriting `AnswerService`; a locking select in a read-only transaction gives 500. Undo: delete the new files, or later extract one shared method from the submit.
- **D2. What does an all-empty answer give?** [Engineer must look] `result` null as the submit gives it, but `units` are returned, each with the mark null; the submit gives null `units` there. Decided by the main agent on the engineer's delegation. Reason: the issue says an empty unit has the mark null. Undo: return null `units` when nothing is filled in.
- **D3. What is the top-level `marks` value of an empty unit?** [Engineer must look] It keeps the R8 meaning: an empty unit is `wrong` there and null only in `units`. Decided by the main agent on the engineer's delegation. Reason: the issue wants the same check code and result as the submit, and `marks` stay per unit. Undo: map the empty units to null in the check's response.
- **D4. What do unchecked items (free text, a test not checked automatically) return?** `result` `unchecked`; `units`, `marks` and `acceptedAnswers` null as for a submit. "Always returned" in the issue is read as "never hidden from the teacher". Decided by the main agent on the engineer's delegation. Reason: there is nothing to return. Undo: change the unchecked branch of the service.
- **D5. In which order are refusals given?** [Engineer must look: API behaviour] 403, 401, a malformed id 404, an unknown or foreign item or one that takes no answer 404, 413, 400 `MALFORMED_REQUEST`, 409 `ITEM_NOT_CHECKABLE` (photo, voice: the types that link files), 400 `VALIDATION_FAILED`. So `{}` to a photo item is 409. Unknown body properties are ignored as in the submit. A matching right sent twice is 400 `answer[i]` `INVALID_FORMAT` as in the submit. The homework lock and the attempt limit do not apply. R30 states its own 413; `api-errors` R4 is not modified, since it lists writes and the check writes nothing. Decided by the main agent on the engineer's delegation. Reason: it keeps the "413, 400, 409" order of the API. Undo: move the 409 before the body is read; no client sends photo or voice.
- **D6. Does the 200 carry `Cache-Control: no-store`?** Yes, the header is exactly `no-store`. Decided by the main agent on the engineer's delegation. Reason: the teacher's read of answers (`answers` R9) requires it, so R30 follows it. Undo: drop the header.
- **D7. What is a `units` entry?** `{key, mark, attemptsMax, acceptedAnswers}` by the definitions of R31 and R32 on main, without a count; `attemptsMax` is the R31 limit of a unit, reused and not rewritten; `acceptedAnswers` of a unit are always given. Decided by the main agent on the engineer's delegation. Reason: the issue asks for the shape of #1289, which is merged. Undo: change the response record.
- **D8. Which words does a sort check list?** `marks` and `acceptedAnswers` list only the placed words, as R8 does; `units` list all words. Decided by the main agent on the engineer's delegation. Reason: follows from D3. Undo: together with D3.
- **D9. Is a new rate limit needed?** No. Decided by the main agent on the engineer's delegation. Reason: the check is bounded by 64 KiB and calls nothing external; the student's submit has none. Undo: add the path to the rate limit filter.

## Research

The angles were agreed by the main agent on the engineer's delegation.

- **A1, the check code of the submit and how to reuse it without storing.** A first submit can be reproduced by a new service calling the same parse, validation, check and unit code; no existing file has to change. The orchestration is repeated, so a test must compare the two.
- **A2, the endpoint rules around it.** `/api/teacher/**` already requires a teacher and CSRF. The path has no part id, so a new teacher-scoped select is needed. `ITEM_NOT_CHECKABLE` is the one new error code; no configuration, migration or text is needed. No frontend file reads this endpoint yet.

## What Changes

- New `POST /api/teacher/courses/{courseId}/lessons/{lessonId}/items/{itemId}/check`: checks an answer against an item of the teacher's own course and stores nothing.
- New error code `ITEM_NOT_CHECKABLE` (409) for photo and voice items.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `answers`: adds R30, the teacher checks an answer of an own item without storing it. No existing requirement changes.

## Impact

- Backend: new classes in `answers` (controller, service, repository, response record) and new test files. No existing production file, no migration, no dependency, no configuration.
- PR #1336 (`answer-unfinished`), merged: the only file in common is the `answers` spec, where both changes add requirements. It kept every signature the check calls; the submit now also trims the unfinished answer (`answers` R2, R25), which the check does not.
- The page that calls the endpoint is a separate issue.

## Out of scope

- The UI (the preview page).
- Checking on a shared lesson of another teacher.
- Photo and voice checks.
