# Design

## Context

- Before this change `AnswerService.submit` is one transaction that locks the teacher's row `FOR SHARE` and, only for a type that links files, the student's row `FOR UPDATE` (`item-voice-recording/R2-S11` said so). So a save and a first submit of a text item would share no row.
- All refusals of `storeByUnit` and `storeWhole` come before their writes; only the response of the `redo` path can fail after one (below).
- `ItemType.units` parses the value: numeric, dropdown, test and the list types throw on JSON that validation would refuse. An unfinished value is not validated, so it cannot be read through `units` or `marks`.
- The send holds the teacher, assignment and homework rows `FOR UPDATE`. After `markSent` every item is locked and `redo` is unknown, so it submits before it.
- Paths are under `backend/src/main/java/com/teachdash/`. Traced by reading the code; nothing was run.

## Goals / Non-Goals

**Goals:** no typed value lost or replaced by an older one (but the cases of D10 and of a stale page, Risks); no existing read, count or result changes its meaning.

**Non-Goals:** ordering of saves by the server; validation of an unfinished value against its type; UI.

## Decisions

### Storage

`V60__unfinished_answers.sql`, the only migration:

```sql
create table unfinished_answers (
    student_id   uuid        not null,
    item_id      uuid        not null references items (id) on delete cascade,
    course_id    uuid        not null,
    item_version bigint      not null,
    item_payload jsonb,
    answer       jsonb       not null,
    saved_at     timestamptz not null,
    primary key (student_id, item_id),
    foreign key (course_id, student_id)
        references course_assignments (course_id, student_id) on delete cascade
);
create index unfinished_answers_course_student_idx on unfinished_answers (course_id, student_id);
create index unfinished_answers_item_idx on unfinished_answers (item_id);
```

A flag or nullable result on `answers` was rejected: every reader in the table below would have to filter it. `item_version` serves `itemChanged`; `item_payload` serves "other content" (D4), compared by the `content()` rule of `AnswerService`. "Same content" and "other content" below mean this. A null `item_payload` means "content unknown": it equals no content and has no other meaning; only the cut writes it, and a save always writes the payload. `item_payload` holds the accepted answers and is never put in a response.

### Save and delete

In `answers`, in one transaction, in this order:

1. Locks and lookup as the submit: `lockTeacherAndStudent`, `lockAssignment`, `lockOpenLesson`, `findVisibleItemInLesson`. The type must be answerable and not `linksFiles()`, else 404 (D16).
2. `body.text()` (413), `AnswerService.parse` (`MALFORMED_REQUEST`), the `answer` member (`REQUIRED`), then the storability walk (D7): every string and property name through `AnswerText.hasForbiddenCharacter`, every floating-point number finite and of at most 990 digits written out in full (Postgres writes it so, and a longer one is not read back; an integer reads back up to the 1000 characters that the parser allows), all numbers of the value together at most 65536 digits written out (the order of the body limit; `1e-980` is 6 characters in a body and 982 in a read), counted from precision and scale without writing a number out, and at most 32 nested levels, so that every read can write the value out. An exponent too large for the parser is 400 `INVALID_FORMAT` too, with no number in the log; a number of more than 1000 characters is 400 `MALFORMED_REQUEST`, as in a submit. The value is refused before it is bound to any statement.
3. `locks.isLocked` (409 `HOMEWORK_LOCKED`).
4. `DELETE` ends here: delete the row. `PUT` reads the stored answer `for update` and, when there is nothing to keep (D5), deletes the row and answers 204. On an automatically checked item both comparisons with the stored answer (whole value and filled units) hold only for the same content, so a value retyped after a corrected key is kept; on the others the whole raw value is compared, whatever the content.
5. Finished (D6): only with a stored answer of an automatically checked item whose snapshot content equals the current payload. The units and their state come from the setup of `overwrite` (`UnitState.ofOldRow` for a null `unit_attempts`, `isRedo`), extracted so that both use it. All units of `AnswerUnit.of` finished: 409 `NO_ATTEMPTS_LEFT`.
6. Upsert with the item's version and payload of the locked select and the clock in milliseconds.

A corrupt stored answer fails a save as it fails a submit today (`fromStored`, ids only). `parse` and the walk keep value and text out of every exception message.

### The empty rule and the units (D2, D5, D8)

One helper says "empty": null, a blank string (`AnswerText.isBlank`), an empty array, or an array of only such. One exception: `[]` as the value of a `test` question is filled, in the save and in the cut, for every question alike, so that a save says nothing about the key. A unit is read from the raw JSON, never through `units` or `marks`:

| Type | Unit of the unfinished value | Found | Equals the stored value when | Emptied as |
|---|---|---|---|---|
| gap-fill | gap `i` | element `i` | element `i` of the stored answer is equal JSON | `""` |
| dropdown, true-false, matching, gap-fill-word-box | gap, statement, left item | element `i` | same | `null` |
| numeric, label-pictures | question, picture | element `i` | same (`"5.0"` and `"5"` differ) | `null` |
| reorder | sentence | element `i`, a list of words | equal list, order counts | `null` |
| test | question | element `i`, a list of indexes | equal list, order counts (`[1,0]` differs from `[0,1]`) | `null` |
| sort | word | each string of column `i` | the word stands in column `i` of the stored answer | the word leaves its column; the column stays |
| free-text, unchecked test | the whole value | - | equal JSON | the row is deleted |

The shape is right when the value is an array of exactly the unit count of the payload (test: questions; sort: columns, each column null, blank or an array). The stored value counts as absent when its snapshot content differs from the current payload. In the cut a test `[]` leaves only by the other rules: just checked, finished or equal to the stored value. A non-string in a sort column is no word: it differs and stays, unless empty. A unit index in `UnitMerge.checked` is `"0"`, `"1"` and so on; for sort it is the word.

`ItemType` gets one method that returns a value with the named units emptied: the default writes `null`, gap-fill writes `""`, sort removes the words. `merge` cannot do this: gap-fill refuses `null` and sort would read it as a column.

### Submit, and its split

`AnswerService.submit` today does lock, lookup, parse, validate, store. It is split:

- `submit` (stays `@Transactional`): the locks, now `lockTeacherAndStudent` for every type (the `findItemTypeUnlocked` pre-read goes), the lookup, the 413 and the parse, then the core, then the cut of the unfinished row.
- The core, public and **without** a transaction annotation: takes the student, course, lesson, the locked item and the parsed body `{"answer": X}`; validates, checks the homework lock, stores; returns the stored row after it (or null), the keys of the checked units, whether it wrote the answer, and the response as a supplier that only `submit` calls. An exception through it does not mark the caller's transaction rollback-only; no bean method it calls that can throw may be `@Transactional`.
- Nothing that can throw runs between the write of an answer and the end of the core. Today the response, which parses the stored payload and row, is built after the write (also on the `redo` path, after `markSubmitted`): it moves into the supplier, so the send never builds it and a skipped item keeps no half write. In `submit` a failing response still rolls the transaction back, as today.
- The cut (D2, D3), after every successful core call, also one that wrote nothing: not automatically checked: delete the row. Else:
  - a row for other content: deleted when its whole value equals what was sent. Else kept with its value: when the core wrote the answer (the unchanged `redo` submit included) `item_payload` is set to null, when it wrote nothing the row is untouched. So after a newer submit no edit taken back can bring the older value to the send, and typed text is not deleted.
  - a row of the right shape and the same content: empty each unit that was just checked, is finished, is empty or equals the stored unit, and delete the row when all units are empty.
  - a row of the wrong shape for the same content: kept whole, unless its whole value equals what was sent.
  - In memory it never throws.

### Send (D9)

`StudentHomeworkService.send` takes the student row after the teacher row, and after the status check, before `markSent`, calls a method of `answers` with the items of `findStudentItems` that are available and not in `locks.lockedItems`, in homework order. Per item with an unfinished row:

1. `lockOpenLesson` false, or `findVisibleItemInLesson` empty: skip.
2. Content differs (D4, a null `item_payload` included), nothing filled, or (with a stored answer) every unit finished: skip. For a checked test a `[]` counts as filled and R31 decides in the core, as in a direct submit: where the question has a right option it is not checked. If the core writes the answer, that `[]` is stored with it, equals the stored unit and leaves the row, unless the stored answer already holds a selection for that question: the merge keeps the selection, and the `[]` stays in the row. If the core writes nothing, it stays in the row. An unchecked test with only `[]` and `null` is nothing filled. The finished check must precede the core: the core answers 200 for such a value and the cut would remove the row.
3. Normalise the empty units to the type's empty form (gap-fill `""`, others `null`, a blank word leaves its sort column, a sort column that is itself empty text becomes `null`; a test `[]` stays).
4. Core, then the cut with the normalised value.

Any `RuntimeException` of step 2, 3 or the core skips the item, except `DataAccessException`, which fails the send. An `ApiException` is an expected refusal; every other one is logged with item and student ids, without message or cause (a corrupt payload can throw a `NullPointerException` in type code). The send does not call the response supplier. The cut is outside the catch. The events of each submit are published inside the transaction and delivered after commit; the notification is unchanged.

### Removers

- Item restart: after the refusals; for a limited item with no stored answer the unfinished row is deleted too. D1 makes "check for an answer, then delete" safe.
- Lesson restart: its own delete of the unfinished rows of visible, not locked items, without the limited items that have a stored answer. `findAnsweredVisibleItemIdsOfLesson` does not serve: it starts from `answers`.
- Teacher reset: `delete ... returning item_id` of the student's rows of the item or lesson, locked and teacher-only items included.
- Move (`ItemAnswerCleanupService`): the students with only an unfinished row join the list whose assignment and access rows are locked; the rows are deleted after `lockItem`. The returned counts do not change.
- Item, part, lesson, course, assignment, student and teacher endings: the two cascades.

### Reads (D14, D15)

The two lesson reads copy the joins of `AnswerReadRepository` (`STUDENT_TREE` with its access row; `TEACHER_TREE` with course and assignment), join `unfinished_answers` with the `course_id` match, and take the 404-on-no-rows rule. The teacher's `item` comes from `items`, not from a snapshot. No projection, no normalisation, no marks. The homework reads load a second map by item id (student: available items; teacher: all); `entriesForItems` is not used, it returns early without answer rows.

### Live events (D13)

A new event `UnfinishedChanged(studentId, lessonId, itemId, tellStudent)`, delivered after commit through `LiveEventListener` and a new `LiveEventHub` method that finds the session with `findActiveSessionIdForParticipant`. It sends `unfinished-changed` to the teacher streams; `tellStudent` (a restart or reset that removed only the unfinished row; not for a teacher-only item) also `answer-updated` to the student's. Published: by a save that stored a row and by a save or delete that removed one; by a submit or send whose core did not announce an answer but whose cut changed or removed a row. A save of the same value again stores the row (new `savedAt`) and sends `unfinished-changed`. Setting `item_payload` to null changes nothing a read returns, so it has no event of its own (`answer-saved` is sent anyway). No live draft is touched.

### Locks (D1)

U = `FOR UPDATE`, Sh = `FOR SHARE`, KS = `FOR KEY SHARE`.

| Path | Rows in order |
|---|---|
| save, delete | teacher Sh, student U, assignment KS, access Sh, item KS, answer U, unfinished row |
| submit, every type | the same |
| item and lesson restart | the same (they take the student row already) |
| send | teacher U, student U, assignment U, homework U, then per item access Sh, item KS, answer U, unfinished row |
| teacher reset | teacher U, course, assignment KS, deletes |
| verdict, comment | teacher U, course, assignment KS, answer U |
| homework create, edit, review, complete | teacher U, course, assignment U, homework U |
| item edit, delete, teacher-only, move, part hide, lesson or course delete, unassign, student removal, media cleanup | teacher U first |
| teacher deactivation | updates the teacher row first |

| Pair | Order | Result |
|---|---|---|
| two submits | the second waits at the student row | both 200, merged one after the other; no attempt counted twice |
| two saves | the same | both 204, the later value stays |
| save and submit | the same | submit first: the save compares with the new answer; save first: the submit cuts it |
| save and send | send waits for the teacher row or the save does | save first: it is submitted; send first: save 409 |
| send and submit | the same | submit first: applied, then the send; send first: 409 |
| send and restart | the same | restart first: applied; send first: item restart 409, lesson restart keeps |
| send and item edit | both teacher U | edit first: skipped by D4; send first: checked against the old payload |
| save and item edit, delete, move | save Sh, teacher write U | one order; after a delete or move the save is 404 |
| save and unassign | the same | unassign 204, save 204 or 404 |

No deadlock: every path that locks the student row `FOR UPDATE` or any answer row holds the teacher row first, and then takes rows in the order above. Paths that lock the student row without the teacher row (profile, password, email, inserts that reference the student) were not seen to take one of these rows afterwards. No 500: the pairs meet at a lock before they read, and the one insert is an upsert.

The student lock of the send is not observable, so no race test proves it: every path that takes an answer or unfinished row takes the teacher row first, which the send holds `FOR UPDATE`.

The student lock of the submit changes `item-voice-recording/R2-S11`: a gap-fill submit now waits for the held student row as a voice submit does (C5). It is the only scenario of the main specs that said otherwise.

Cost: submits of one student wait for each other, and a login or another insert that references that student may wait for the submit. Submits of different students do not newly block each other. `FOR NO KEY UPDATE` would spare the inserts; not used, as restart and the file types already take `FOR UPDATE`.

### Every reader and remover of answers

| Reader or remover | Code | Unfinished answer | Proof |
|---|---|---|---|
| student and teacher lesson results (`answers` R8, R9) | `AnswerReadRepository` | not seen | `UnfinishedAnswerInvisibleTest`, answers/R25-S21 |
| unchecked list (R14) | same | not seen | same, R25-S21 |
| progress, both (R17, R18) | same | not counted | same, R25-S21 |
| group lesson results and members | `GroupResultsRepository` | not counted | same, R25-S21 |
| homework `answeredCount` (`homework` R4) | `HomeworkRepository` | not counted | same, R25-S21 |
| homework `answer` entries (R4, R7) | `AnswerReadService.entriesForItems` | not an entry | same, R25-S21 |
| verdict, comment (R10, R12) | `AnswerVerdictRepository`, `AnswerCommentRepository` | 404 | same, R25-S22 |
| restart refusal of a limited item (R23) | `AnswerRepository.hasAnswer` | not an answer | `UnfinishedAnswerRemovalTest`, R15-S16, S17 |
| move counts (`items` R11) | `ItemAnswerCleanupService` | rows deleted, counts unchanged | `MoveItemUnfinishedTest`, items/R11-S10 |
| reset (R16), restart (R15) | `AnswerResetService`, `AnswerRestartService` | deleted | `UnfinishedAnswerRemovalTest` |
| cascades | `V23`, `V60` | deleted | same, R25-S19 |
| answer files | `MediaFileRepository` | none, those types have no row | `UnfinishedAnswerSaveTest`, R25-S7 |

Not readers: homework waiting count (status only), delete impact (counts access), live drafts, vocabulary, item list and edit, notifications.

### Data checks of the run rules

1. **Migration on old data.** V60 creates one empty table and alters and updates nothing. Every old answer, homework of every status and review stays byte for byte, so none goes from right to wrong.
2. **Two submits, submit and save, submit and send at once.** The pair table above. The student row serialises them; no answer is lost, no attempt counted twice, no 500. Proven by answers/R25-S24, homework/R10-S12 and the existing R31-S31 to S34.
3. **Item edited between two attempts.** Counting is unchanged (`answers` R31: a new payload restarts the counts). The send skips a row saved for other content (R10-S3, S13), so a row saved for one payload is never checked against another. A submit that writes the answer keeps such a row with no `item_payload`, so it is never checked, also after the edit is taken back (R2-S30, homework/R10-S15); one that writes nothing leaves it as it is (R2-S31). The exception is a stale page that saves after the edit (Risks).
4. **No right answer of a gap with attempts left.** The reads return the student's own typed value only; the writes return 204; `item_payload` stays in the database; the student's homework `unfinished` has no `item` (R26-S1, homework/R4-S10). The submit response is unchanged.
5. **Readers of `result` and `attempts`** (progress, group results, homework counts, live lesson, teacher review): the table above. None reads the new table. The send changes `result` and `attempts` only through the submit core.

### Tests

New classes: `answers/api` `UnfinishedAnswerSaveTest` (R25-S1 to S17, S27 to S31), `UnfinishedAnswerLogTest` (S18), `UnfinishedAnswerRemovalTest` (S19, S20, R15-S15 to S17, R16-S11), `UnfinishedAnswerInvisibleTest` (S21, S22), `UnfinishedAnswerRaceTest` (S23 to S26, R16-S12), `UnfinishedAnswerReadTest` (R26), `UnfinishedAnswerSubmitTest` (R2-S19 to S33); `items/api/MoveItemUnfinishedTest`; `homework/api` `HomeworkSendUnfinishedTest` (R10-S1 to S11, S14 to S19), `HomeworkSendUnfinishedRaceTest` (S12, S13), `HomeworkUnfinishedReadTest` (R4-S10, R7-S11); `live/api/LiveUnfinishedEventApiTest` (R5-S9 to S16). Changed existing tests: `AnswerRestartLimitRaceTest` (answers/R23-S7) and `VoiceRecordingAnswerLockTest` (item-voice-recording/R2-S11) for the student lock, `StudentHomeworkReadApiTest`, `HomeworkReviewReadApiTest` and the two support bases of `homework` for the key `unfinished`. Setups insert unfinished rows by SQL where the endpoint is not the subject. Races use `HeldLock`, `HeldRace` and `support.Parallel`.

## Risks / Trade-offs

- [A late save of an older value after a newer submit (D10)] It is kept. The send then checks it: at most one attempt per unit not finished, a finished unit is safe, but an older free text would replace the newer one. No cheap server rule helps: arrival times say nothing about typing order, a quiet period after a submit would refuse real typing, and a sequence needs a new client field. The client keeps one queue per item for save, delete, submit and restart, and settles pending saves before a restart, the send and a submit (proposal "Contract for the client").
- [The cut drops a checked unit even when the row holds another value for it] By D10 the row is then the older one.
- [A page loaded before an item edit saves afterwards] The save counts as typed for the present content, exactly as a submit of that page does today: the send may check the old input against the new gaps and count an attempt, with `itemChanged` false. No version field; the client reloads a changed item before the next save and does not send back a value read with `itemChanged` true.
- [A test `[]` on a question with a right option] R31 never checks or counts it. Nothing the student chose is lost: it stays in the row, or, once the core writes the answer, it is in the stored answer, which the reads return. Where the stored answer already holds a selection for that question, the selection stays there and the `[]` stays in the row. A client sends `null` for an untouched question.
- [A row of unknown content] It is never sent and stays readable, `itemChanged` true as an edit lies between the save and the submit, until the next save replaces it with its own content or a remover takes it.
- [`[1,0]` against a stored `[0,1]`] Raw comparison (D2) keeps it in the row; the send then finds nothing to count (`sameValue`). `TestItemType.sameValue` is not used on raw values: `asInt()` throws on an unchecked element such as `"a"`, and a string in place of the list reads as an empty selection.
- [Submits of one student now queue] See Locks. A student has one person typing, so the queue is short.
- [The send takes one check per item] At most 50 items.

## Size (D18)

Estimate of production lines: migration 20; repository 120; save, delete and their controller 145; empty rule, emptying and cut 105; submit split, locks and finished setup 55; send 80; restart, reset and move 60; lesson reads 105; homework reads 60; live event 45. Total about 795. The code has 1328 added lines before the fix round (task 6.2). It stays **one PR** (C1): without the send, `main` would keep unfinished answers and not send them with the homework.

## Migration Plan

One forward migration, deployed with the code. Rolling the code back leaves an unused table; rows in it are then neither read nor sent.
