## Context

See `proposal.md` (Why, Clarifications). There is no single item view: teacher reads and copies list their columns in `ItemRepository`, students are served by `StudentContentRepository` through `StudentLessonService`, and the homework read takes only `content` from that projection. Item writes lock teacher, course, lesson, part (`ItemService.lockForWrite`), all `FOR UPDATE`.

## Goals / Non-Goals

**Goals:** one optional text per item, written by two endpoints, read wherever the item's content is read by its teacher, an admin or its student, and kept by every copy. Non-goals: see Out of scope in the proposal.

## Decisions

### D1. Schema, record, setter

`V48__item_hint.sql`: `alter table items add column hint varchar(500) check (btrim(hint) <> '')`. Nullable, no default, no index.

The request record `items/api/dto/SetItemHintRequest(@NotBlankText @Size(max = 500) String text)` has a `toString()` without the text, as `PracticeAnswerRequest`. The controller takes the path ids before `@Valid @RequestBody`, so a malformed id is 404 before the body is read; `DELETE` has no `@RequestBody`. Neither has a request parameter.

`ItemService.setHint(teacherId, courseId, lessonId, partId, itemId, hint)` (null clears), one transaction: `lockForWrite`, then `ItemRepository.setHint`: `update items set hint = :hint, updated_at = :now where id and part_id and teacher_id returning ...`; no row is 404. `updatedAt` (milliseconds) is set on every call; `version` is untouched, so no answer reports `itemChanged`. No homework, answer or teacher-only check and no `lockItem`.

`Item`, `ItemResponse` and every `ItemRepository` column list that feeds `toItem` gain `hint`, placed after `teacherOnly`.

### D2. Text rules

Nothing new is built: `@NotBlankText` (Unicode White_Space only is `REQUIRED`), `@Size(max = 500)` (UTF-16 units, `TOO_LONG`; `REQUIRED` wins when both fail), the strict string deserializers (`INVALID_TYPE`; NUL and lone surrogate `INVALID_FORMAT`). The value is bound to SQL as it arrived: no trim, no normalisation, no Markdown.

The database check is never stricter than the app: `varchar(500)` counts characters, which are at most the UTF-16 units, and `btrim` removes spaces only, so every text the app accepts is accepted and no request can get a 500 from it.

### D3. Write and read paths

| Path | Hint | Reason |
|---|---|---|
| `ItemRepository.setHint` (new) | in | the only writer of a hint |
| `insertAtEnd` | out; `ItemService.create` answers null | an add never sets it |
| `updatePayload`, `setPosition`, `setPart`, `setTeacherOnly` | not written, returned | each writes its own columns, so none can overwrite the hint |
| `shiftRange`, `closeGap`, `setPayload` (copy rewrite), `replaceMedia` | not written | positions, payload and links only |
| `copyForLesson` | in | the one insert behind lesson copy, share lesson copy and course copy; a missed column loses the hint silently |
| `findInPart`, `findByPart`, `findByLesson` | out to the response | teacher responses, admin lesson read, copies |
| `StudentContentRepository` `LESSON_SELECT` / `LESSON_ROW` | out to the response | student lesson, share preview, homework projection; `findItems` has no `teacher_only` filter, homework passes it only visible ids (`HomeworkRepository.findStudentItems`) |
| `StudentContentRepository` `ITEM_SELECT` / `ITEM_ROW` | selected, not sent | the same `StudentItem` record serves translate, which returns no item and searches no hint |
| `StudentHomeworkService`, `StudentHomeworkItem`, `StudentHomeworkItemResponse`, the mapping in `StudentHomeworkController` | out to the response, taken from the projection | so it is null exactly when `content` is (closed lesson) |
| teacher homework reads | not sent | they carry no payload either |
| answer submit and its snapshot, teacher and student answer reads, results, unchecked list, progress | not sent | the hint is help, not part of the question |
| live state, events and drafts, vocabulary, wordlist add, media reads | not sent | none of them carries item content that could hold it |
| content import | not written | imported items have no hint |

The student path changes in `StudentLessonService.StudentItem`/`project`, `StudentItemResponse` and `StudentLessonMapper`; the share preview follows from them.

### D4. Concurrency

The setter adds no lock. Below the active-teacher lock, the locks of `lockForWrite` (course, lesson, part) are the existing ownership lookups that give the 404s.

| Race | Covered by | Test |
|---|---|---|
| set vs teacher deactivation | the teacher row lock; the waiter gets 401 | `items/R13-S12`: red without the active-teacher lock |
| set vs delete of the item (and of its part, lesson or course) | the same lock chain; delete first gives no row, so 404 | `items/R13-S13` |
| set vs item edit | each statement writes its own columns | `items/R13-S13`, both orders |
| set vs move, teacher-only | the same | `items/R13-S8` (in sequence) |
| set vs submit, vocabulary add, follow, homework | nothing to lock: none of them reads or stores the hint | none |
| set vs student removal | nothing to lock: the `PUT` writes no row of a student | none |
| lesson copy | the own-lesson copy takes the teacher lock; a share copy reads the source in one `INSERT ... SELECT`, so it gets the hint as of that statement | none |

### D5. Live events, logs, limits

No live event and no new event type; a student page shows a changed hint at its next read. The log line is `teacher={} item={}` with set or cleared; no text reaches a log, also for a refused one. A hint is at most 500 UTF-16 units and a part holds at most 50 items. The body has no limit of its own: a long text is `TOO_LONG`. No external call, no new dependency, no date or number.

### D6. Existing tests that change

Additive only (`hint`, null); no assertion is removed and no THEN is weakened:

- teacher item property set: `AddItemTest`, `ListItemsTest`, `EditItemTest`, `MoveItemTest`, `MoveItemToPartTest`, `TeacherOnlyItemTest`, `AdminContentApiTest` (used by `AdminLessonReadTest`)
- student item property set or expected projection: `ReadStudentLessonTest`, `ReadWordlistLessonTest`, `AudioItemTest`, `ImageItemTest`, `LabelPicturesItemTest`, `SharePreviewApiTest.expectedLesson` (used by the two share preview tests), `StudentHomeworkApiTest` (used by `StudentHomeworkReadApiTest`)

An `ApiTest` helper that sets a hint in the database is added. A test of the database check, `ItemHintConstraintTest` in `items/persistence`, has no scenario id, as `ItemOwnerConstraintTest`: the check is not reachable through the API.

### D7. Frontend

No change: the frontend picks the fields it uses and has no exact check.

## Risks / Trade-offs

- [A later item column list or copy forgets the hint] -> `content-copy/R1-S8`, `content-sharing/R7-S11`.
- [The hint is sent before the student asks for it] -> accepted by the issue: the UI shows it on a click, the backend hides nothing.
- [A student cannot translate a word of a hint] -> accepted (Clarification 6).
- [Size] -> one ADDED requirement; about 1000 added lines, mostly tests; production code about 150 lines.

## Migration Plan

`V48` adds a nullable column; existing items have no hint. Rollback: the previous backend ignores the column; a lesson or course copied while it runs has no hints. `V48` is the next number after `V47` on `main`; take the next number free on `origin/main` again before the code gate.

## Open Questions

None.
