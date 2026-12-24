## Context

See `proposal.md` (Why, Clarifications). Items are read by students through several independent queries; there is no single "visible items" view. Item writes lock teacher, course, lesson, part (`ItemService.lockForWrite`), all `FOR UPDATE`. Student submit, vocabulary add and live follow take the item row `FOR KEY SHARE`, which a plain `UPDATE` of a non-key column does not block.

## Goals / Non-Goals

**Goals:** one flag; every student and share path treats a flagged item as absent; no race stores student data for, or points a student at, a hidden item. Non-goals: see Out of scope in the proposal.

## Decisions

### D1. Schema and record

`V44__item_teacher_only.sql`: `alter table items add column teacher_only boolean not null default false`. No index (items are always reached by part, lesson or id). `Item`, `ItemResponse` and every `ItemRepository` column list that feeds `toItem` gain the column; `copyForLesson` lists it too (it serves lesson copy and both share copies). No test only proves the migration ran.

### D2. Setter

`ItemService.setTeacherOnly(..., boolean)` in one transaction: `lockForWrite`, `lockItem` (`FOR UPDATE`, 404 if absent), when setting: the homework check (any homework with status other than `completed` holds the item: 409 `ITEM_IN_HOMEWORK`), update `teacher_only` and `updated_at` (ms), `liveFocus.clear(itemId)` and publish `LessonContentDeleted(lessonId)`. Clearing does only the update. `version` is untouched, so answers do not report `itemChanged`. The controller takes no `@RequestBody` and no request parameters. The homework check goes through an interface of `items.domain`, implemented by `homework`, as `ItemAnswerCleanup` does.

### D3. Filters

A filter goes into the `JOIN ... ON` where a parent row must survive, never `WHERE`.

| Path | Change |
|---|---|
| `StudentContentRepository.LESSON_PARTS` (lesson read, share preview) | `ON` of `items`; a part with only hidden items stays with `[]` |
| `StudentContentRepository.findOpenItem` (translate) | `WHERE`; `findOwnItem` unchanged |
| `AnswerRepository.findItemTypeUnlocked` (submit pre-check) | no filter: it decides the teacher and student locks for items that link files, and the type is immutable. A filtered pre-check could skip those locks if the flag were cleared before the locked select |
| Draft lookup (`LiveDraftService`, the first check and the re-check) | its own query in `AnswerRepository` with `not teacher_only` |
| `AnswerRepository.findItemInLesson` (submit, restart, **teacher reset**) | shared: submit and item restart filter, the reset must not. Submit's flag test is inside the locking select |
| `AnswerRepository.findAnsweredItemIdsOfLesson` (lesson restart **and teacher lesson reset**) | shared: the student restart skips hidden items (its own query or a parameter); `AnswerResetService.resetLesson` stays unfiltered, so hidden answers are deleted with their `answer-saved` and draft drop |
| `AnswerReadRepository.findForStudent` | the `TREE` fragment is shared with the teacher read: give the student its own `ON` filter. In `WHERE` it would turn an all-hidden lesson into 404 |
| `AnswerReadRepository.findForTeacher` / `findForItems` | no filter; select `teacher_only` for the teacher entry |
| `AnswerReadRepository.countByLesson` | `ON` of `items` |
| `AnswerReadRepository.findUnchecked` | no change |
| `HomeworkRepository.findStudentList`, `findStudentItems` | leave hidden items out of items and both counts |
| `HomeworkRules.checkItems`, `checkAddedItem` | `ITEM_TEACHER_ONLY` after `LESSON_NOT_OPEN` |
| `MediaFileRepository.findReadable` (student branch), `findShared` | require a non-hidden item; teacher branch, answer files and `findForAdmin` unchanged |
| `VocabularyRepository.itemInLesson` (add, wordlist add) | `not teacher_only` in the locking select |
| `VocabularyRepository.VIEW_COLUMNS` | `item_id` null when the item is hidden and the view is the student's (`teacherId` null); the view is shared with the teacher |
| `LiveSessionRepository.lockItemPartInLesson` (follow) | also return the flag; 409 after the existing checks |
| `LiveSessionRepository.findItemIdsOfLesson` (draft drop) | leave hidden ids out |
| `InProcessLiveEventHub.answerUpdated` | no `answer-updated` to the student for a hidden item; `answer-saved` to the teacher unchanged. `answerSaved` (the student's own submit or restart) is not filtered, see Risks |

The teacher answer entry (`TeacherAnswer`, so also homework R7) gains `teacherOnly`, the item's current flag, next to `itemChanged`; it is not part of the snapshot `item`. An unanswered hidden item of a completed homework has `answer` null and so no mark.

### D4. Live event

The existing `LessonContentDeleted` makes the hub re-read the state of the lesson's active sessions (it sends `state-changed` only on a difference) and drop held drafts of items `findItemIdsOfLesson` no longer returns. No new event type. A repeated set publishes again with no visible effect.

### D5. Media and caching

Media is checked on every request before `If-None-Match` and `If-Match`, and the response is `private, no-cache`, so an issued `/api/media/{id}` URL or cached copy stops at the next revalidation (404, not 304). A file used by a hidden and a visible item stays readable. Vocabulary entries hold no files. Answer files are the student's own and stay readable by id.

### D6. Concurrency

Each race has a test that starts from a held row lock (`answers/support/HeldLock.awaitNewWaiter`, `support/Parallel.run`).

| Race | Covered by | Test, red without it |
|---|---|---|
| set vs homework create, add item (both orders) | teacher row lock (course lock behind it) | `items/R8-S11`: red without the setter's teacher and course locks |
| set vs submit (both orders) | setter's item `FOR UPDATE` vs submit's `FOR KEY SHARE`, flag re-read in that select | `answers/R2-S18` with gap-fill (a type that links no files, so no teacher lock hides it). The setter is blocked after its update, on a `live_sessions` row focused on the item that `liveFocus.clear` must update; then the submit is sent: red without `lockItem` (the submit returns 200 while the `PUT` is pending) |
| set vs item and lesson restart | restart's teacher `FOR SHARE` | `answers/R15-S14`: red without the setter's teacher lock |
| set vs vocabulary add, wordlist add | their teacher `FOR SHARE` and item `FOR KEY SHARE` | `vocabulary/R1-S13`, `item-wordlist/R3-S14`: red without both the teacher and item locks |
| set vs follow (both orders) | lesson `FOR UPDATE` vs follow's `FOR KEY SHARE` | `live-lesson/R7-S16`: red without the lesson and item locks |
| set vs draft `PUT` | no lock: the filtered re-check after keeping the draft, plus the after-commit drop | `live-lesson/R13-S9` and `R14-S12`: red without the filter in the re-check or in `findItemIdsOfLesson` |
| set vs delete of item, part, lesson, course | the lock chain; the loser is 404 | `items/R8-S13` |
| set vs teacher deactivation | teacher row lock; the waiter gets 401 | `items/R8-S12`: red without the active-teacher lock |
| set vs student removal | nothing to lock: the `PUT` writes no row of a student; a removal can only delete the homework that would refuse it, so the worst case is a 409 that succeeds on retry | none |
| lesson copy | own-lesson copy takes the teacher lock; a share copy reads the source in one `INSERT ... SELECT`, so it gets the flag as of that statement | `content-copy/R1-S7`, `content-sharing/R7-S10` |

No lock order changes, so no new deadlock path: the setter's order is that of item edit.

### D7. Limits, inputs, logs, external calls

No new numbers, dates or limits; a hidden item counts toward 50. Body and query are not read. A malformed id is 404; `%00`, `%0A` and invalid UTF-8 may be refused by the server before routing (400), so `items/R8-S7` accepts 400 or 404 for those. A create or edit envelope ignores an extra `teacherOnly` as any unknown envelope property; inside a payload it is `UNKNOWN_FIELD` (items R2). Logs carry teacher and item ids and the new value only. The change makes no external call; translate's provider call is unchanged and happens only after the filtered lookup.

### D8. Existing tests that change

Additive property only; no assertion is removed and no THEN is weakened:

- item property set gains `teacherOnly`: `AddItemTest`, `ListItemsTest`, `EditItemTest`, `MoveItemTest`, `MoveItemToPartTest`, `AdminContentApiTest`
- teacher answer entry set gains `teacherOnly`: `answers/support/AnswersReadApiTest`, `answers/support/ChoiceAnswersApiTest`, and, if they assert the entry's set, `TeacherAnswersTest`, `HomeworkReviewReadApiTest`

The item-type specs list the teacher entry's properties without the later `checkedAt`, `comment`, `commentedAt` and `previous`; as with those, `answers` R9 is the source and those specs are not touched.

### D9. Frontend

No change: the frontend picks the fields it uses from item and answer responses and has no exact check. A student page that already shows the item keeps it until reload; a submit then gets 404.

## Risks / Trade-offs

- [A new student-facing item query forgets the filter] -> `items` R9 states the rule for every endpoint; `items/R9-S1` checks five reads together.
- [A read or event under way still carries the item] -> accepted (Clarification 9). A submit or restart committed just before the hide may still be announced to the student as `answer-updated` with its id only (`items` R9, `live-lesson` R15).
- [PR larger than the size target] -> accepted (Clarification 10).
- [A `returned` homework that the student never sends again, or of a deactivated student, keeps its items from being hidden short of unassigning, and the 409 names no student or homework] -> not fixed here; follow-up issue #950.

## Migration Plan

`V44` adds a column with a default; existing items are visible. Rollback: the previous backend ignores the column. Take the next number free on `origin/main` before the code gate. #530 and #430 come after on the same requirements.

## Open Questions

None.
