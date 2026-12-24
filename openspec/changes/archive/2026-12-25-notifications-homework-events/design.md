# Design

## Context

See proposal.md, "Research angles", for the facts from the code. Behaviour is in `specs/notifications/spec.md`. `Notifications.add` needs a running transaction and, with a pair, the teacher's row held `for update`.

## Goals / Non-Goals

**Goals:** each event adds its notification in its own transaction, at most once, with no deadlock and no 500 from a race.

**Non-Goals:** an event bus, grouping or capping of notifications, any change of an HTTP response.

## Decisions

### D1 Six types, no migration

`NotificationType` gets `HOMEWORK_SENT`, `HOMEWORK_ASSIGNED`, `HOMEWORK_RETURNED`, `HOMEWORK_COMPLETED`, `ANSWER_CHECKED` and `ANSWER_COMMENTED`. `notifications.type` has no CHECK, so there is no migration (none is added). No new dependency. `homework` and `answers` depend on `notifications`, never the other way.

### D2 Producers

| Event | Method | Locks held at `add` | Condition |
|---|---|---|---|
| `HOMEWORK_SENT` | `StudentHomeworkService.send` | teacher T, assignment, homework row | the status check passed and the homework is marked sent |
| `HOMEWORK_ASSIGNED` | `HomeworkService.create` | T, course, assignment | the homework and its items are inserted |
| `HOMEWORK_RETURNED` | `HomeworkService.returnHomework` | T, course, assignment, homework row | marked returned |
| `HOMEWORK_COMPLETED` | `HomeworkService.completeHomework` | T, course, assignment, homework row | marked completed |
| `ANSWER_CHECKED` | `AnswerVerdictService.set` | T, course, assignment, answer row | the conditional update hit the row and the stored result differs |
| `ANSWER_COMMENTED` | `AnswerCommentService.set` | T, course, assignment, answer row | the conditional update hit the row and the stored text differs or is none |

The two `clear` methods add nothing. The recipient of `HOMEWORK_SENT` is the teacher, of the others the student; the pair is always that teacher and student. The teacher's name comes from the locked teacher row, the student's name from the student's row read in the send's transaction. Title and date are the stored (normalised) values.

### D3 The send locks the teacher first

1. Read without a lock the course and the teacher id of the student's homework (extends `findStudentHomeworkCourse`); none is 404.
2. `users.findActiveByIdForUpdate(teacher)`; none is 404.
3. The assignment, the homework row, the status check, `markSent`, `add`, as before.

The teacher row, the assignment and the homework row are taken in the same relative order as in the teacher's writes, so there is no cycle. The student calls that lock the teacher row (a restart, a submit with files, the vocabulary writes) take it first, `for share`, and the send takes no lock of the student's `users` row. The key-share locks of the foreign keys follow as in the notifications-inbox design D6.

Cost: the send waits for, and holds back, everything else that locks this teacher's row, including the other students' calls above, for one short transaction.

Rejected: no teacher lock (a removal in parallel gives a foreign key failure, a 500 or a deadlock, against the contract of `add`); a share lock (`add` asks for `for update`).

### D4 Verdict and comment compare under the row lock

The lookup that locks the answer row also returns the stored result and comment text. `add` runs only after the conditional update hit a row and the old value differs from the new one. `checked_at` and `commented_at` are still renewed on a repeat (answers R10-S1, R12-S1). With no verdict the stored result is `unchecked`, which differs from both values.

Rejected: reading the value in a separate query before the locks (it can be stale by the time of the update); `is distinct from` in the update (it would change the renewed time).

### D5 `params` with null

`title` and `dueDate` are put into a map that allows null (`Map.of` does not); `dueDate` as its ISO string.

### D6 Locks and the test per lock

| Lock | Test that turns red without it |
|---|---|
| T in the send | `notifications/R4-S6` |
| T in the five teacher calls (create, `lockWrite`, `lockAndFind`) | `notifications/R5-S11` |

The course, assignment, homework and answer row locks are unchanged and covered by `homework/R5-S5`, `homework/R8-S10` and the race tests of `answers`. `homework/R5-S5` and `R8-S10` hold the assignment row and see a request that now waits on T behind another waiter (`HeldLock.waiters` is recursive), so the new T lock does not change them.

### D7 Privacy, limits, errors

- `params` hold ids, the teacher's or student's name, the homework's title and date. No answer, verdict, comment or instruction. Lesson and item titles are not stored, so a closed lesson or a teacher-only item tells nothing.
- No new log line. A failed insert is the ordinary 500 and rolls the action back; its log has the SQL text and the database's message, not the values.
- No cap on rows (proposal, row 9).
- Input: no new input. Titles, names and comments are refused with control characters or lone surrogates before the store.
- Nothing calls an external service. The live `answer-updated` events stay after the commit.
- No HTTP response changes.

## Risks / Trade-offs

- [A send waits behind a long transaction of the same teacher, such as an import or a copy] -> accepted; it ends and the send goes on.
- [A teacher switching a verdict or comment makes a row each time] -> accepted (proposal, row 9).
- [A notification about a deleted homework stays] -> the link gives the usual 404.
- [`R1-S10` and `R1-S11` are green in pass 1] -> each is proven by a mutation (tasks 1.2).

## Migration Plan

No migration. Old events get no notifications.
