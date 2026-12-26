# Design

## Context

- `ItemService.create` is the only path that inserts a new item; the editor add (`ItemController`) and the page import (`PageSaver`) call it. `ItemRepository.copyForLesson` copies `max_attempts`; a move does not touch it.
- A submit takes share locks only on the assignment, the access row and the item. Two submits of one student to one item meet only at the `answers` row, in the upsert. Isolation is READ COMMITTED.
- `items.max_attempts` is nullable, 1 to 10; `answers.attempts` is not null, default 1, at least 1.

UI design: none, no `frontend/src` change.

## Goals / Non-Goals

**Goals:** the default limit, the restart refusal and the repeat rule, each decided on the server, with no new column and no storage that ties the count to the item beyond what exists.

**Non-Goals:** see proposal.md "Out of scope".

## Decisions

### 1. Default on create

`ItemService.create` computes `autoChecked(type, id, payloadJson) ? 3 : null`, passes it to `insertAtEnd` and returns it in the `Item` (today the insert has no `max_attempts` and the return value is a hard-coded null: both change). A column default is rejected: it cannot see the type or `unchecked`.

| Path | Code | Limit |
|---|---|---|
| Editor add | `ItemController` -> `ItemService.create` | sets the default |
| Page import draft | `PageSaver` -> `ItemService.create` | sets the default |
| Lesson copy, share lesson copy, share course copy | `ItemRepository.copyForLesson` | keeps the source, null included |
| Move to another position, part, lesson or course | `setPart` | keeps |
| Item edit | `setPayload` | never sets; an edit to unchecked clears, as today |
| Test SQL helpers | direct insert | null, as before |

No seed or demo SQL creates items.

### 2. Migration

`V53__default_item_attempts.sql`, the number compared with origin/main again right before the merge (other lanes add migrations):

```sql
update items set max_attempts = 3
where max_attempts is null
  and type in ('gap-fill','gap-fill-word-box','dropdown','numeric','true-false',
               'matching','sort','reorder','label-pictures','test')
  and (type <> 'test' or payload -> 'unchecked' is distinct from 'true'::jsonb);
```

This is the same set as `ItemType.autoChecked`: stored JSON drops nulls, so `unchecked` is absent, false or true. Teacher-only items are included. `version` and `updated_at` stay (no trigger on `items`), so `itemChanged` and stale edits are unaffected. No DDL. By rule no test proves only that the migration ran: the backfill is **not tested**.

### 3. The repeat is decided by the upsert

`redo = autoChecked && isRedo(student, item)`, now read for unlimited automatically checked items too. The `do update` gets:

```sql
where not (cast(:autoChecked as boolean) and not cast(:redo as boolean)
           and answers.answer = excluded.answer
           and answers.item_version = excluded.item_version
           and (answers.result = 'correct' or answers.result = excluded.result))
  and (cast(:maxAttempts as integer) is null or :redo
       or (answers.attempts < :maxAttempts and answers.result <> 'correct'))
```

On 0 rows the conflicting row is locked by this transaction (`on conflict do update` locks it also when the `where` is false), so a following `select` of `result` and `submitted_at` is stable. Its `where` is the same repeat expression, with the sent answer, version and result: a row found is a repeat and returns 200 with the stored values, publishes no `AnswerSaved` and touches no media link; no row is 409 `NO_ATTEMPTS_LEFT`. A `redo` submit never gives 0 rows. `excluded.result` is the result of checking the sent answer now, which is what decision 5 of proposal.md compares with. jsonb `=` matches JSON equality for the admitted answer values (strings, integers, nulls, arrays).

### 4. Restart

- Item: after the `HOMEWORK_LOCKED` check, when `maxAttempts != null`: a stored answer exists -> 409 `RESTART_NOT_ALLOWED`; none -> return 204. **Neither branch runs a delete or `replaceLinks`**: a "check, then delete" would remove a first answer committed between the two.
- Lesson: the student's id query (`findAnsweredVisibleItemIdsOfLesson`) leaves out items with `max_attempts` set. The teacher's query and `deleteByStudentAndLesson` do not change.
- Both restarts hold the teacher row `for share` and every limit write (PUT, DELETE, an edit) holds it `for update`, so the limit cannot change under a restart.

### Alternatives rejected

- A Java read of the stored row under today's locks: two equal submits both see the old row, count twice, move `submittedAt` and push a comment into `previous`.
- A stronger lock (assignment `for no key update`): serialises all submits of a student in a course and adds a lock strength to reason about.
- Showing the accepted answers of old wrong answers on locked homework: changes R20, and a later return with `redo` lets the student copy what was shown.
- A migration that raises the attempts of old wrong answers to 3: contradicts "attempts stay" and removes remaining tries.

## Data checks

### 1. Old rows

The migration writes `items` only; no row of `answers`, `homework` or a review changes. Rows of an automatically checked item that had no limit:

| Old row | After |
|---|---|
| `correct`, any attempts, item not edited since the answer | shown as before; a different answer is 409 `NO_ATTEMPTS_LEFT` (was allowed), an equal one 200; restart 409 |
| `correct`, or `wrong` with attempts 3 or more, item already edited before the migration (`item_version` differs) | an equal or another answer is 409 `NO_ATTEMPTS_LEFT` and the restart is 409: the student cannot answer the current item until the teacher resets the answer or removes the limit |
| `wrong`, attempts 1 or 2 | accepted answers and marks become hidden; may submit up to 3; restart 409 |
| `wrong`, attempts 3 or more | accepted answers shown; a different answer refused; only the teacher reset or removing the limit frees it, also if the item was fixed since |
| no homework, or homework `new` | as above |
| homework `on review`, `completed`, or `returned` with the item `done` | locked as before; a `wrong` with attempts 1 or 2 stays hidden until the teacher resets it or removes the limit (also in the homework read) |
| homework `returned` with the item `redo` | every submit is allowed and counted, also an equal one; restart 409; hidden until `correct` or 3 |
| verdict, comment, `previous` | untouched; the restart refusal now protects them |
| `unchecked` answer of a test made checked before the migration (no limit before; made checked after it, the limit stays null, items/R14-S6) | the item gets 3; the result stays; an equal submit is checked and counted (not a repeat); at attempts 3 or more it is refused until a teacher reset |

No answer is lost and none turns from right to wrong. A test that is unchecked now keeps null.

### 2. Races

No case loses an answer or gives a 500. An attempt is counted twice for one double press only on a `redo` item of a `returned` homework and on an item not checked automatically (second row below), as today and as the issue says.

| Race | What decides | Outcome |
|---|---|---|
| two equal submits, automatically checked item, not `redo` | `answers` row lock or unique index in the upsert | one write, the other 200 with the stored values (also on the last attempt) |
| two equal submits, `redo` item of a `returned` homework or item not checked automatically | the same | two writes and two attempts; the count stays when the item later enters a new homework |
| equal and different submit | the same | serial, the last wins; a late duplicate of the older answer counts and replaces the newer one, as any submit |
| submit and save | a student's "Save" of an unchecked item is this submit (two submits, counted as before). The live draft (`live-lesson` R13) is memory only and writes no `answers` row. A teacher's item save: see the next row | |
| submit and item edit | item row: edit `for update`, submit `for key share` | edit first: new version, counted; submit first: judged against the old version |
| submit and "send homework" | assignment row: send `for update`, submit `for key share` | submit first then send, or send first then 409 `HOMEWORK_LOCKED` |
| submit and `PUT`/`DELETE` attempts | item row, as above | the current limit applies |
| submit and student restart of a limited item (item or lesson) | the restart runs no delete | the answer is kept |
| submit and restart of an unlimited item | `answers` row | the delete and the new row in either order, as before |
| submit and teacher reset | `answers` row | reset first: a new row with `attempts` 1; submit first: deleted by the reset |
| two restarts | a limited item has no delete | the answer is kept; 409 or 204 |
| restart and limit set or removed | teacher row: restart `for share`, limit write `for update` | ordered; scenario R23-S9 |

### 3. Item edited between two attempts

Attempts are counted per item (`answers.attempts`, one row per student and item); there are no gap counts yet, so a count cannot move to another gap. An edit keeps the count (R19-S1) and raises the version, so the same answer after an edit counts. A correct or used-up answer of an edited item stays refused (known limit).

### 4. What the student's response shows

The submit response stays `{itemId, result, submittedAt}`, for a repeat too. Accepted answers and marks come only from the lesson and homework reads, hidden by R20 while attempts are left (R24-S8). The migration only hides more.

### 5. Readers of `result`, `attempts` and `max_attempts`

| Reader | Effect |
|---|---|
| `AnswerRepository` item lookup (`lockItemInLesson`) | gets 3 on migrated items |
| `AnswerRepository.upsert` | repeat condition; the limit condition now applies to most automatically checked items |
| `AnswerReadService` student read (lesson and homework answer) | hides accepted answers and marks of wrong answers with attempts below 3 |
| `AnswerReadService` teacher read (teacher review) | `maxAttempts` 3 instead of null; nothing hidden |
| `AnswerReadRepository` answer select for both reads | as the two above |
| `AnswerReadRepository` course progress counts (progress) | none |
| `AnswerReadRepository` unchecked list | none |
| `AnswerVerdictRepository` | none |
| `GroupResultsRepository` (group results) | none |
| `HomeworkRepository` `answered_count` (homework counts) | none: it counts rows |
| `ItemRepository` item responses, set and clear, copy | the teacher sees 3; copy keeps the source |
| `StudentContentRepository` lesson, homework item, share preview, admin read | `maxAttempts` 3 |
| `live/` (live lesson; no SQL on answers) | a repeat publishes no `AnswerSaved`, so no event and no dropped draft |
| restart and reset id queries and deletes | the student lesson restart skips limited items; reset unchanged |
| vocabulary, delete impact | read no answers |

## What #1289 needs

#1289 counts attempts per unit. This change stores nothing new: the count stays in `answers.attempts`, the repeat condition and the limit condition are one `where` clause, and the restart rule asks only whether the item has a limit. #1289 can replace the counting and restart counts after an edit (which removes the known limit of decision 6) without undoing a schema or a requirement header here; it rewrites R2, R19, R20 and R24.

## Note for #1271

A repeat publishes nothing and leaves the live draft (`live-lesson` R14-S13). A draft that differs from the stored answer and is then reverted by the student stays shown to the teacher until it is dropped by another rule. Today only the API can produce this (the web sends no student drafts). #1271, which stores drafts, has to decide what a repeat does with a stored draft.

## Checked, not modified

Scenarios whose GIVEN names no limit mean an item stored without one (created directly, as the tests do): `live-lesson` R11, `item-label-pictures` R1-S10, `student-content` R3, `homework` restarts. `answers` R4-S20, `item-voice-recording` R2-S2, `item-photo-answer` R2-S3 and `notifications` R5-S5 stay true.

## Interim frontend state (until #596)

No `frontend/src` change. The rule: `AnswerFrame.handleFailure` and `RestartDialog.send` ignore the code of a 409, so **every** 409 of a submit or an item restart, whatever its reason and in no homework too, shows "This item is in homework you sent", disables the inputs and removes "Check". A reload always lifts this lock. Without one, the lock after a refused restart lifts when the homework page reads the homework again by itself; the lock after `NO_ATTEMPTS_LEFT` lifts only when a read brings another stored answer. With the limit of 3 by default this becomes a normal case.

Examples, not a full list: a different answer after the last attempt; a different answer after a correct one; "Answer again" with attempts left, although its dialog promised a new answer (after the lock lifts the student can submit again).

A reload starts each field from the stored answer: text typed and not sent is lost, nothing sent or stored is. The lesson restart announces that all answers are removed although limited ones stay. The teacher editor shows 3 on a new item.

## Risks / Trade-offs

- [e2e runs only on `main`, so a spec that relies on a null limit would turn it red after the merge] -> this PR removes the limit in those specs' setup.
- [A teacher had left items unlimited on purpose; null cannot tell that apart] -> they get 3 and can remove it.
- [A save with no real change raises the item version] -> the same answer counts once more.
- [Answers that are marked the same but differ as JSON, such as `"dog"` and `"Dog "`, or `[1,0]` and `[0,1]` sent by an API client] -> counted as different.
- [A correct or used-up answer of a limited item that the teacher then edits stays refused] -> teacher reset or removing the limit; #1289.
- [An item added by the old backend between the migration and its stop stays null] -> negligible with the current deployment.

## Migration Plan

Deploy applies V53 at start. Forward only; a rollback of the code leaves the limits set, which the old code already honours, and the teacher can remove them.
