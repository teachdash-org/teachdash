## Context

See `proposal.md` (Why, Clarifications). A submit locks the assignment (`FOR KEY SHARE`), the access row (`FOR SHARE`) and the item (`FOR KEY SHARE`), then upserts one answer row. Item writes lock teacher, course, lesson, part (`ItemService.lockForWrite`). The student's results, also inside a homework, are built by `AnswerReadService.studentEntry`.

## Goals / Non-Goals

**Goals:** an optional limit per item, a counter per answer, a refusal that no race can pass, and no accepted answer or mark to a student while attempts are left. Non-goals: see Out of scope in the proposal.

## Decisions

### D1. Schema

`V49__item_attempts.sql`:

- `alter table items add column max_attempts smallint check (max_attempts between 1 and 10)`
- `alter table answers add column attempts integer not null default 1 check (attempts >= 1)`

No index. Each constraint has a persistence test (no scenario id); no test only proves that the migration ran.

### D2. Setter

`items/api/dto/SetItemAttemptsRequest(@NotNull @Min(1) @Max(10) Integer maxAttempts)`; the strict `Integer` deserializer gives `INVALID_TYPE`. The controller takes the path ids before `@Valid @RequestBody`; `DELETE` has no body and neither reads the query.

`ItemService.setMaxAttempts(..., Integer)` (null clears), one transaction: `lockForWrite`, `lockItem` (`FOR UPDATE`, 404), then for a type that is not `autoChecked()`: `PUT` throws `INVALID_FORMAT` at `maxAttempts`, `DELETE` returns the item unwritten; else `update items set max_attempts, updated_at where id and part_id and teacher_id returning ...`. No event, `version` untouched. The log line holds teacher and item ids only, as the hint setter.

`Item`, `ItemResponse` and the `ItemRepository` column lists gain `maxAttempts` after `hint`, `copyForLesson` included. An add never sets it; content import does not write it.

### D3. Submit

`lockItemInLesson` also selects `max_attempts` (`AnswerableItem.maxAttempts`). After validation and the lock check, and only when the limit is not null, `AnswerService` asks `HomeworkLockReader` whether the item is a redo (new read next to `findLockedItems`, same current-homework rule: newest homework `returned`, item state `redo`). The upsert gets:

```sql
on conflict (student_id, item_id) do update
set ..., attempts = least(answers.attempts, 2147483646) + 1
where cast(:maxAttempts as integer) is null or :redo
   or (answers.attempts < :maxAttempts and answers.result <> 'correct')
```

`upsert` returns the row count; 0 throws 409 `NO_ATTEMPTS_LEFT` (`ApiException.conflict`) before `replaceLinks` and the `AnswerSaved` event, and the transaction rolls back. A first submit has no row and is always stored, as the limit is at least 1. Postgres tests the `where` on the latest committed row, so no read-then-check and no new lock.

### D4. Reveal

`AnswerReadRepository.SELECT` adds `an.attempts, i.max_attempts`. `AnswerReadService.studentEntry` sets `acceptedAnswers` and `marks` to null when `maxAttempts != null && !"correct".equals(result) && attempts < maxAttempts`, and adds `attempts` and `maxAttempts`. `teacherEntry` adds both and hides nothing. `studentEntry` serves `readForStudent` and `entriesForItems`, so R8 and homework R4 cannot differ. The projection is still computed for a hidden entry, so a corrupt snapshot fails as today.

### D5. Every channel to a student or a share visitor

"Answers" means accepted answers or marks.

| Channel | Carries answers? | Decision | Scenario |
|---|---|---|---|
| submit response | no (`itemId`, `result`, `submittedAt`) | unchanged; `result` is the feedback | `answers/R20-S1` |
| R8 results | yes | hidden by D4 | `answers/R20-S1`..`S3` |
| homework read (R4) `answer` | yes, the same entry | hidden by D4 | `answers/R20-S1`, `S2`, `homework/R4-S8` |
| homework list | no (counts) | unchanged | `homework/R4-S1` |
| progress | no (counts of results) | unchanged | `answers/R20-S1` |
| restart responses | no (204) | unchanged | `answers/R19-S11` |
| lesson read, homework item `content` | no: each type's student view; shuffles are seeded from the sorted content, label pictures shuffle per call | only `maxAttempts` added | `student-content/R3-S4`, `R3-S9`, `answers/R20-S1` |
| share preview | no: the same projection | only `maxAttempts` added | `student-content/R3-S9` |
| live state, events, drafts | no: ids, follow state and the student's own drafts | unchanged | `answers/R20-S1` |
| vocabulary, wordlist | no: own or wordlist text | unchanged | none |
| translate | no: matches only the title and the student view | unchanged | none |
| media | no: library files of the item content and own answer files | unchanged | none |
| notifications | no: no answer content | unchanged | none |
| errors | no: codes and field names | `NO_ATTEMPTS_LEFT` has no `errors` | `answers/R19-S2` |
| `previous` in an entry | no: the teacher's earlier verdict and comment | unchanged; a comment is the teacher's own text | `answers/R22-S2` |
| R9, unchecked list, homework R7, group results | teacher only | full, unchanged access | `answers/R20-S4` |

In the code only `AnswerReadService` calls `acceptedAnswers` and `marks`, and only the R8 controller and `StudentHomeworkService` use its student entries.

### D6. Concurrency

Race tests start from a held lock (`answers/support/HeldLock.awaitNewWaiter`, `support/Parallel`).

| Race | Lock | Order both ways | Scenario; red without |
|---|---|---|---|
| submit vs submit, last attempt | the row conflict of the upsert | the loser is 409 | `answers/R19-S9`: a read-then-check |
| submit vs set, lower, clear | setter's item `FOR UPDATE` vs submit's `FOR KEY SHARE` | submit first: the setter waits and answers after it; setter first: the submit follows the new limit | `answers/R19-S10`: `lockItem` (a plain update does not conflict with `KEY SHARE`) |
| submit vs restart | the answer row | restart first: the submit waits at the upsert and is stored with `attempts` 1; submit first: the restart deletes it | `answers/R19-S11`: a read-then-check |
| submit vs return, send of the homework | assignment row `FOR UPDATE` vs submit's `FOR KEY SHARE` | a submit behind a return sees `redo` and is 200; behind a send it sees `on review` and is 409 | `answers/R19-S12`: the assignment lock; send: `homework` R5 |
| submit vs verdict | none needed: a verdict on an auto-checked item is 409 `ANSWER_AUTO_CHECKED` and writes nothing | sequential | `answers/R19-S13` |
| submit vs comment | the answer row, existing | a comment never touches `attempts` | `answers/R19-S13` |
| set vs teacher deactivation | teacher row lock; the waiter gets 401 | | `items/R12-S7`: the active-teacher lock |
| set vs item delete | `lockForWrite`; delete first gives 404 | | `items/R12-S8` |
| set vs edit, move, hint, teacher-only | each statement writes its own columns | | `items/R12-S8`, `R12-S6` |
| set vs student removal | nothing to lock: the setter writes no row of a student | | none |
| submit vs student removal | `answers` R6, existing | | `answers` R6 |

Deadlock: the lock order is unchanged and the submit takes no new lock; the setter's order is that of the teacher-only setter and it locks no answer or assignment row.

### D7. Limits, inputs, logs, external calls

Limit 1 to 10; counter saturates. A body has no strings, so NUL, surrogates and control characters matter only as a string value (`INVALID_TYPE`); a repeated query is ignored. No answer text in logs; ids only. No external call, no new dependency.

### D8. Existing tests that change

Approved additions only: the new properties are added to exact sets and expected projections; no assertion is removed and no THEN is weakened.

- teacher item set: `AddItemTest`, `ListItemsTest`, `EditItemTest`, `MoveItemTest`, `MoveItemToPartTest`, `TeacherOnlyItemTest`, `ItemHintTest`, `AdminContentApiTest`
- student item set or projection: `ReadStudentLessonTest`, `ReadWordlistLessonTest`, `AudioItemTest`, `ImageItemTest`, `LabelPicturesItemTest`, `SharePreviewApiTest`, `StudentHomeworkApiTest`
- answer entry set: `answers/support/AnswersReadApiTest`, `answers/support/ChoiceAnswersApiTest`
- values of the new properties: `StudentAnswersTest`, `TeacherAnswersTest`, `StudentHomeworkReadApiTest` (also the new `homework/R4-S8` test)
- setup helpers only: `support/ApiTest`

### D9. Frontend

No change (proposal, Impact).

## Risks / Trade-offs

- [`result` of a two-option single unit tells the answer] -> accepted: it is the feedback of a submit.
- [A student who has seen the revealed answers restarts and submits them] -> accepted by the issue; restart resets the counter.
- [A copy of a lesson has its own counters] -> accepted: a copy is new items.
- [A payload edit keeps the counter and a stored `correct`, so the edited item stays refused] -> the issue's rule; the teacher clears the limit or resets the answer.
- [Hidden answers stay hidden in a completed homework with attempts left] -> accepted (Clarification 12).
- [A used-up `redo` item shows the accepted answers while it still takes submits] -> the issue: the reveal rule of R8 is unchanged under the exemption.
- [For the new 409 the frontend shows the homework text, makes the item read-only and hides its "Restart" until a reload] -> limits are API only until the UI issue.

## Migration Plan

`V49` adds a nullable column and a column with a default: existing items have no limit, existing answers count one attempt. Rollback: the previous backend ignores both; answers it writes keep their `attempts`, and copies it makes have no limit. Take the next number free on `origin/main` again before the code gate.

## Open Questions

None.
