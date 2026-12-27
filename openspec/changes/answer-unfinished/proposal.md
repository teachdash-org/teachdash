# answer-unfinished

## Why

Issue #1271 (owner, 2026-12-26): answers are to be saved and checked without a button. Every stored submit counts an attempt, so a half-filled exercise has nowhere to go and is lost on a reload, and the teacher cannot see it.

## What Changes

- New table `unfinished_answers` (migration `V59__unfinished_answers.sql`): one unfinished answer per student and item, never an answer (no result, no attempt, no notification, no count).
- New `PUT` and `DELETE .../items/{itemId}/answer/unfinished`; new code `NO_ATTEMPTS_LEFT` of the save only.
- New reads `.../lessons/{lessonId}/answers/unfinished` for the student and the teacher; homework item reads gain `unfinished`.
- A successful submit takes out of the unfinished answer what was checked, is finished, is empty or equals the stored value.
- The send of a homework submits the valid unfinished answers before the status changes.
- Restart, teacher reset and a move to another lesson delete unfinished answers.
- New teacher event `unfinished-changed`.
- A submit of every item type now locks the student's row, so submits of one student wait for each other.

## Clarifications

### Owner (issue #1271)

- Unfinished answers are stored on the server, and the teacher sees them, also on the live page (2026-12-26).
- A separate table, so that no existing read of `answers` changes its meaning.
- A lesson has no send: an unfinished answer in a lesson stays unfinished until the student finishes it.
- No answer text in logs or traces (constitution section 5).
- Units are checked one by one (#1289): for an automatically checked item an unfinished answer is only what is not checked yet.

### Decisions of the main agent on the engineer's delegation (2026-12-27)

"LOOK" means "Engineer must look". They override the older text of the issue.

- **D1** Locks. Save, delete, submit (every type), item and lesson restart, and send lock: teacher, student (`FOR UPDATE`), assignment, (homework,) access, item, answer row, unfinished row. Teacher reset, item move and the other teacher writes take the teacher row `FOR UPDATE` first, which excludes all of these. The design has the lock table of researcher-1 and shows for each pair of the run rules' data check 2 (two submits, two saves, save and submit, save and send, send and submit, send and restart, send and item edit, save and item edit or delete or move, save and unassign) the order, the result, no deadlock and no 500. Cost, stated in the design: submits of one student wait for each other, and a login or another insert that references that student may wait for the submit; submits of different students do not newly block each other.
- **D2** (LOOK, departs from "a submit deletes the row") After a successful submit of an automatically checked item, also one that writes nothing, a unit leaves the unfinished row only if it was just checked, is finished, is empty or equals the stored value; the row goes when nothing is left. Compared on the raw JSON per unit, never through `marks` or an unguarded `units()`, so an unreadable unit such as `"-"` in a numeric gap counts as different and stays. A left unit is written empty, in the type's own form. A value of the wrong shape, or one saved for other content (D4), is kept whole, unless the whole raw value equals what was just sent. Never a 500. Reason: #1261 does not send a unit still being typed.
- **D3** A successful submit of an item not checked automatically (free text, unchecked test) deletes the row: it carries the whole value.
- **D4** (LOOK, departs from the issue) The send does not check a value typed for other content: the row is skipped and kept, and the item counts as not answered. "Other content" compares payloads by content, by the rule of `answers` R31, not by version, so a title-only edit does not block the send. The row stores what the comparison needs (the payload at the save). `itemChanged` in the reads keeps the existing meaning: the item version differs.
- **D5** Save. Order: 404, 413, 400, `HOMEWORK_LOCKED`, nothing to keep (204), `NO_ATTEMPTS_LEFT`, store. "Nothing to keep" means: the whole raw value equals the stored answer's; or nothing in it is filled (all empty, any type); or the item is automatically checked, the stored answer has the same content, and every filled unit equals the stored unit. The row is then deleted and nothing stored. Reason for the order: a slow save after the last attempt must not give an error.
- **D6** `NO_ATTEMPTS_LEFT` is a new code of the save only: every unit is finished by R31 (redo, unlimited, edited payload and old rows as there; an unlimited item with every unit right is finished too). A submit still never refuses. No stored answer, or an item not checked automatically: never.
- **D7** The value is stored as sent, not checked against the type. 400 `INVALID_FORMAT` at `answer`, before any SQL, for what jsonb cannot store: U+0000 or a lone surrogate in a string or a property name, and a number that does not survive the store (test `1e400` and a very large exponent). No answer text in any exception, log, trace or event.
- **D8** "Empty" is one backend rule for all types: null, a blank string, an empty array, or an array of only such. For the save, the subtraction and the send. Before the send, empty units are normalised to the type's own empty form (reorder `[]` too). A unit that is not empty and that the type refuses keeps the whole row.
- **D9** Send. Under its locks and before `markSent`, for each available, not locked item with an unfinished row, in homework order: skip when the content differs (D4), every unit is finished, nothing is filled, the lesson is closed, the item has vanished, or the type refuses the value (used-twice words included). Else it goes through the submit's core, which has no transaction annotation of its own, so a refusal does not mark the transaction rollback-only. All refusals come before any write. A corrupt stored row skips the item, is logged with ids only and does not fail the send. Database exceptions are not caught. A skipped row is kept, and the item counts as not answered. The events of a submit are published after commit as today; the notification is unchanged.
- **D10** (LOOK) A late save of an older value after a newer submit cannot be told apart by the server. Contract for the client (#1263, #1261): saves, deletes and submits of one item are sent one after another. The design states the worst case (an old value is kept; the send checks it: at most one attempt per not finished unit, a finished unit is safe, but an older free text would replace the newer one) and why no cheap server rule helps: arrival times say nothing about typing order, a quiet period after a submit would refuse real typing, and a sequence needs a new client field.
- **D11** Restart. The item restart deletes the unfinished row when it is not refused; the lesson restart does so for each visible, not locked item, except a limited item with a stored answer. `RESTART_NOT_ALLOWED` keeps it. The check for an answer and the delete are safe because of D1. Teacher reset of an item or lesson deletes it also without an answer, locked and teacher-only items included. Repeating is 204.
- **D12** Move to another lesson (`ItemAnswerCleanup`) deletes the rows; the students with only an unfinished row join its locks. The move's returned counts are unchanged; the UI already warns always. A move inside the lesson, a closed lesson, a teacher-only flag and a hidden part keep the row. The other endings go by the two cascades.
- **D13** Live events, ids only, after commit, for a student in an active session on that lesson. `unfinished-changed {studentId, itemId}` to the teacher's streams when a row was stored or removed by a save or a delete, when a submit without an answer write changed or removed it, and when a restart or reset removed only an unfinished row; in that last case the student's own streams also get `answer-updated`. A delete or save that changed nothing sends nothing. Where the answer itself changed, the events stay as today, and `answer-saved` means: read both again.
- **D14** Reads as in the issue. No type projection and no marks. Student: visible items of an open lesson. Teacher: the current item (not a snapshot), lesson order, teacher-only and hidden items too, open or closed lesson. After a submit a unit may be empty in the unfinished value: the client then shows the stored unit (contract for #1263 and #1270).
- **D15** Homework reads: the student read loads `unfinished` for available items, locked and on-review ones included; the teacher read for all items. Not through `entriesForItems`, which returns early without answers.
- **D16** `linksFiles()` types are the same 404 on save and delete.
- **D17** The live drafts of #589 are not touched; a submit handles them as today.
- **D18** One PR; if the design passes about 800 production lines, the send goes to a second PR.
- **D19** Migration V59 creates one table and changes no old row; its number is compared again before the merge.

### Found while writing, from the code

- The requirement numbers `answers` R25 and R26, `homework` R10 and the migration number V59 are free on `be46cfce7`; V59 is compared again before the merge (D19).
- The table also has `item_payload`, the payload at the save (D4); the issue's column list lacks it.
- `answers/R23-S7` changes: with the student lock of D1 a restart can no longer answer while a submit of the same student is pending. It now waits, and the item `DELETE` of a then stored limited answer is 409. The scenario still proves that no answer is lost. To confirm at the test review.
- `live-lesson` R15 is modified because its text ("one per stored or deleted answer") would forbid the event of D13; R12 is not, a reset of an unfinished answer is a deletion it already covers.

## Research

The main agent set three angles; all are done (`.agents/reports/answer-unfinished/researcher-1.md` to `researcher-3.md`).

1. Locks, units, finished, submit split, body. The student lock is free of deadlock as traced; units cannot be compared through `units()`, which throws on unchecked JSON; the send needs a core of the submit without its own transaction boundary.
2. Readers and removers of answers. A separate table keeps unfinished values out of every existing read; cascades cover every removal except move, submit, restart and reset.
3. Homework, live event, tests, size. Both homework reads and the event fit the code; about 720 production lines, one PR.

## Contract for the client (#1263, #1261, #1270)

- Saves, deletes and submits of one item are sent one after another. A late save of an older value after a newer submit cannot be told apart by the server (D10).
- After a submit a unit may be empty in the unfinished value: the client then shows the stored unit (D14).
- `answer-saved` means: read the answers and the unfinished answers again. `unfinished-changed` means: read the unfinished answers again (D13).

## Out of scope

- UI (#1263, #1261, #1270).
- A client sequence number or any server ordering of saves.
- Keeping photo or voice files that were not sent.
- The live drafts of #589 (D17).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `answers`: ADDED R25, R26; MODIFIED R2, R15, R16, R23.
- `homework`: ADDED R10; MODIFIED R4, R5, R7.
- `items`: MODIFIED R11.
- `live-lesson`: MODIFIED R5, R11, R15.

## Impact

- Backend only: `answers`, `homework` (send and reads), `items/domain` (one method of `ItemType`), `live`, one migration.
- API: two new write operations, two new reads, one new property on homework items, one new event. The current frontend ignores both additions.
- No new dependency.
