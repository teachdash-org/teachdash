# answer-unfinished

## Why

Issue #1271 (owner, 2026-12-26): answers are to be saved and checked without a button. Every stored submit counts an attempt, so a half-filled exercise has nowhere to go and is lost on a reload, and the teacher cannot see it.

## What Changes

- New table `unfinished_answers` (migration `V60__unfinished_answers.sql`): one unfinished answer per student and item, never an answer (no result, no attempt, no notification, no count).
- New `PUT` and `DELETE .../items/{itemId}/answer/unfinished`; new code `NO_ATTEMPTS_LEFT` of the save only.
- New reads `.../lessons/{lessonId}/answers/unfinished` for the student and the teacher; homework item reads gain `unfinished`.
- A successful submit takes out of the unfinished answer what was checked, is finished, is empty or equals the stored value; one that writes the answer keeps a row saved for other content, still readable, but the send never checks it until the next save replaces it.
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
- **D2** (LOOK, departs from "a submit deletes the row") After a successful submit of an automatically checked item, also one that writes nothing, a unit leaves the unfinished row only if it was just checked, is finished, is empty or equals the stored value; the row goes when nothing is left. Compared on the raw JSON per unit, never through `marks` or an unguarded `units()`, so an unreadable unit such as `"-"` in a numeric gap counts as different and stays. A left unit is written empty, in the type's own form. A value of the wrong shape for the same content is kept whole, unless the whole raw value equals what was just sent; for a value saved for other content (D4) see F12 of round 3. Never a 500. Reason: #1261 does not send a unit still being typed.
- **D3** A successful submit of an item not checked automatically (free text, unchecked test) deletes the row: it carries the whole value.
- **D4** (LOOK, departs from the issue) The send does not check a value typed for other content: the row is skipped and kept; the item's stored answer, if any, stays as it is and counts as before (`answers` R32), and an item without an answer counts as not answered (F7). "Other content" compares payloads by content, by the rule of `answers` R31, not by version, so a title-only edit does not block the send. The row stores what the comparison needs (the payload at the save; null after F12 of round 3 means "content unknown"). `itemChanged` in the reads keeps the existing meaning: the item version differs.
- **D5** Save. Order: 404, 413, 400, `HOMEWORK_LOCKED`, nothing to keep (204), `NO_ATTEMPTS_LEFT`, store. "Nothing to keep" means: the whole raw value equals the stored answer's (automatically checked item: only with the same content, F5); or nothing in it is filled (all empty, any type); or the item is automatically checked, the stored answer has the same content, and every filled unit equals the stored unit. The row is then deleted and nothing stored. Reason for the order: a slow save after the last attempt must not give an error.
- **D6** `NO_ATTEMPTS_LEFT` is a new code of the save only: every unit is finished by R31 (redo, unlimited, edited payload and old rows as there; an unlimited item with every unit right is finished too). A submit still never refuses. No stored answer, or an item not checked automatically: never.
- **D7** The value is stored as sent, not checked against the type. 400 `INVALID_FORMAT` at `answer`, before any SQL, for what jsonb cannot store: U+0000 or a lone surrogate in a string or a property name, and a number that does not survive the store (test `1e400` and a very large exponent). No answer text in any exception, log, trace or event.
- **D8** "Empty" is one backend rule for all types: null, a blank string, an empty array, or an array of only such (but `[]` of a test question, F2). For the save, the subtraction and the send. Before the send, empty units are normalised to the type's own empty form (reorder `[]` too). A unit that is not empty and that the type refuses keeps the whole row.
- **D9** Send. Under its locks and before `markSent`, for each available, not locked item with an unfinished row, in homework order: skip when the content differs (D4), every unit is finished, nothing is filled, the lesson is closed, the item has vanished, or the type refuses the value (used-twice words included). Else it goes through the submit's core, which has no transaction annotation of its own, so a refusal does not mark the transaction rollback-only. All refusals come before any write. Any runtime exception of one item skips it, except a database one, is logged with ids only and does not fail the send (F8). A skipped row is kept, and the item's answer stays as it is (F7). The events of a submit are published after commit as today; the notification is unchanged.
- **D10** (LOOK) A late save of an older value after a newer submit cannot be told apart by the server. Contract for the client (#1263, #1261): saves, deletes, submits and restarts of one item are sent one after another (F4). The design states the worst case (an old value is kept; the send checks it: at most one attempt per not finished unit, a finished unit is safe, but an older free text would replace the newer one) and why no cheap server rule helps: arrival times say nothing about typing order, a quiet period after a submit would refuse real typing, and a sequence needs a new client field.
- **D11** Restart. The item restart deletes the unfinished row when it is not refused; the lesson restart does so for each visible, not locked item, except a limited item with a stored answer. `RESTART_NOT_ALLOWED` keeps it. The check for an answer and the delete are safe because of D1. Teacher reset of an item or lesson deletes it also without an answer, locked and teacher-only items included. Repeating is 204.
- **D12** Move to another lesson (`ItemAnswerCleanup`) deletes the rows; the students with only an unfinished row join its locks. The move's returned counts are unchanged; the UI already warns always. A move inside the lesson, a closed lesson, a teacher-only flag and a hidden part keep the row. The other endings go by the two cascades.
- **D13** Live events, ids only, after commit, for a student in an active session on that lesson. `unfinished-changed {studentId, itemId}` to the teacher's streams when a row was stored or removed by a save or a delete, when a submit without an answer write changed or removed it, and when a restart or reset removed only an unfinished row; in that last case the student's own streams also get `answer-updated`. A delete or save that changed nothing sends nothing. Where the answer itself changed, the events stay as today, and `answer-saved` means: read both again.
- **D14** Reads as in the issue. No type projection and no marks. Student: visible items of an open lesson. Teacher: the current item (not a snapshot), lesson order, teacher-only and hidden items too, open or closed lesson. After a submit a unit may be empty in the unfinished value: the client then shows the stored unit (contract for #1263 and #1270).
- **D15** Homework reads: the student read loads `unfinished` for available items, locked and on-review ones included; the teacher read for all items. Not through `entriesForItems`, which returns early without answers.
- **D16** `linksFiles()` types are the same 404 on save and delete.
- **D17** The live drafts of #589 are not touched; a submit handles them as today.
- **D18** One PR, also above about 800 production lines (C1 of the code phase).
- **D19** Migration V60 (C11) creates one table and changes no old row; its number is compared again before the merge.

### Round 2: decisions on the spec critique (they replace the text above where they differ)

- **D2, D4 / F1** After a submit that writes the item's answer (a `redo` item submitted again unchanged included), the send never checks an unfinished row saved for other content: units of two contents cannot be compared. So the send never replaces a newer answer by an older unfinished one, also after the teacher takes an edit back. A submit that writes nothing leaves such a row as it is, and so does an item with no newer submit. A value of the wrong shape for the same content is still kept unless it equals what was sent. How the row is kept from the send: F12 of round 3.
- **D8 / F2** `[]` of a `test` question is a filled value in the save and in the cut, for every question alike, so that the save says nothing about the key; the empty form of a test question is `null`. In the cut it leaves by the other rules only (just checked, finished, equal to the stored value). At the send R31 decides, as in a direct submit: where the question has a right option, `[]` is not checked (where it then is: F11 of round 3). An unchecked test with only `[]` and `null` is skipped by the send. For all other types an empty array stays empty.
- **D4 / F3** (LOOK) No version field. Client contract: a value read with `itemChanged` true is not sent again until the student changes it; a page that learns of an item change (`content-changed`, a refetch) reloads the item before the next save. A save of a stale page counts as typed for the present content, exactly as a submit does today.
- **D10 / F4** Client contract: one queue per item for save, delete, submit and restart; before a restart (item or lesson) and before the send the client sends or cancels a pending save and waits for running ones: cancel before a restart, send before the homework send. Before a submit a pending save is sent or replaced by the submit's value, so that no older saved value of the same unit stays behind.
- **D5 / F5** For an automatically checked item every "equal to the stored answer" rule applies only when the present content is the content the stored answer was checked against. For an item not checked automatically the whole raw value is compared, whatever the content.
- **F6** Another student's unfinished row on the same item is in the scenarios of the teacher lesson read and of both homework reads.
- **D4, D9 / F7** A skipped row is kept, and the item's stored answer, if any, stays as it is and counts as before (R32); an item without an answer counts as not answered.
- **D9 / F8** Any runtime exception of one item skips it, except `DataAccessException`; logged with ids only (no message, no cause). Nothing that can throw may run between the write of an answer and the end of the core on the send's path; the building of the response reads the stored payload, so the send does not build it.
- **F9** `homework` R6 is modified to name `answers` R25.
- **F10** `homework` R4 keeps the "stay" rule and the field list.
- **R23-S7** (LOOK) The changed THEN is forced by D1 and accepted; see "Changed scenario THENs".
- **Test picks in another order** Compared as a set only if `sameValue` of #1289 gives it for free on raw values without a throw. It does not (see design "Risks"), so the raw comparison stays.

### Round 3: decisions on the second critique (they replace the text above where they differ)

- **D2, D4 / F12** (LOOK) Typed text is not deleted. A submit that writes the answer keeps an unfinished row saved for other content and sets its `item_payload` to null, "content unknown", which equals no content: no send ever checks the row, also after the teacher takes the edit back. The column becomes nullable; null has no other meaning, and a save always writes the payload. The row stays readable for the student and the teacher until the next save replaces it (with its own content) or a remover takes it. A later submit treats null as other content. Unchanged: the row goes when the whole raw value equals what was sent, or when the item is not checked automatically (D3). `itemChanged` stays by version, and is true for such a row, because an edit lies between the save and the submit. A submit that writes nothing still leaves the row as it is.
- **D13 / F12** Setting the content to null changes nothing that a read returns, so it needs no event of its own (`answer-saved` is sent anyway).
- **D8 / F11** The core stores a `[]` of a test question as it was sent, so the unit then equals the stored answer and leaves the row by the existing rule; no new cut rule. Where the stored answer already holds a selection for that question, the merge keeps it and the `[]` stays in the row (F13). Nothing the student chose is lost: the `[]` is in the stored answer or in the row, and the reads return both. It is not counted as an attempt (R31).

### Found while writing, from the code

- The requirement numbers `answers` R25 and R26, `homework` R10 and the migration number V59 were free on `be46cfce7`; V59 was taken later (C11).
- The table also has `item_payload`, the payload at the save (D4), nullable (F12); the issue's column list lacks it.
- `live-lesson` R15 is modified because its text ("one per stored or deleted answer") would forbid the event of D13; R12 is not, a reset of an unfinished answer is a deletion it already covers.

### Tests phase: decided by the main agent on the engineer's delegation

- **T1** `answers/R25-S13`: the row stored before unit counts existed is a correct answer; the word is added. By `answers` R31 a wrong old row has 0 attempts per unit and is not finished. No THEN changes.
- **T2** (LOOK) Four more existing tests compare the exact keys of a homework item through the two shared key sets: `homework/R1-S5`, `R4-S7`, `R4-S8` and `R7-S10`. The sets gain `unfinished`; no assertion is removed or loosened. `homework` R1 needs no delta: R7 extends its list, as it already does for `answer`.
- **T3** `answers/R26-S1`: the test sets the positions so that the lesson order always differs from the order by id.
- **T4** `homework/R10-S12`: "keeps the row" at the lesson restart after the send means the answer that the send stored; the THEN now says so. The meaning is unchanged: the send has already used up the unfinished row.
- **Tests review, F1** The tests of `homework/R10-S1` and `answers/R2-S19`, `S21`, `S27`, `R15-S15`, `S16` also hold another student's unfinished row on the same item, which stays unchanged.
- **Tests review, F2** `answers/R15-S15` gains a limited item with a row and no stored answer: its restart deletes the row (D11).
- **Tests review, F3** `live-lesson/R5-S12` gains the lesson restart and the lesson reset, which have their own delete (D13).
- **Tests review, F4** The student lock of the send cannot be observed by a test; design "Locks" says so.

### Code phase: decided by the main agent on the engineer's delegation

- **C1** (LOOK, replaces the first text of D18) One PR also above 800 production lines. The limit is a guideline without a check. A split now would take the approved `homework` R10 and its 18 scenarios out of the deltas and the tests, and between the two PRs `main` would keep unfinished answers and not send them with the homework.
- **C2** (LOOK, inside D7) A save refuses a floating-point number that jsonb cannot store or read back (over 990 digits written in full, an extreme exponent), and a value whose numbers have more than 65536 digits together when written in full (C12), with the same 400 `INVALID_FORMAT` as other values that cannot be stored; a number of more than 1000 characters is the 400 `MALFORMED_REQUEST` of a broken body. Submit, verdict and comment have the same old weakness; it is not changed here.
- **C3** Slice review A, F5 to F7: the save also refuses a value nested too deep to be read back, and the number limit and the three guards of typed text get tests. The bound is 32 nested levels; a valid answer has 2 (`answers/R25-S29`, S30). Done in the fix round after the last slice.
- **C4** Slice review B, F20: a read of a lesson that is empty or has only hidden items gets a test, in the same fix round (`answers/R26-S4`).
- **C5** (LOOK, changed THEN) `item-voice-recording/R2-S11` said that a gap-fill submit does not wait for the student's row. D1 needs that lock for every submit: without a common row a save and a submit can lose typed text. The old rule only avoided a needless wait. Now both submits wait and are 200 after the release; the voice half is unchanged. Submits of different students do not wait for each other because of this lock. No other main spec says that a submit takes no student lock. The title of S11 stays as on `main` and now reads against its body: `openspec validate --strict` matches a scenario of a MODIFIED requirement by its whole title and refuses a new one (as in ui-formula-block D13).
- **C6** Slice review C, F40 to F42: a stored answer of other content takes no unit out of the row (`answers/R2-S32`), a used-up unit of a `redo` item stays (`R2-S33`), another student's row is not touched when the content becomes unknown (`R2-S30`). Tests only.
- **C7** Slice review D, F60 to F63: a lesson restart keeps the rows of other lessons (`answers/R15-S16`); its events and those of a lesson reset, a submit and a send that writes nothing are tested on both streams (`live-lesson/R5-S11`, S15, S16); one copy of the delete statement.
- **C8** The send also normalises a sort value and an empty gap (`homework/R10-S6`), and an item of an unknown type is skipped as other corrupt data is (`R10-S18`).
- **C9** Slice review E, F80: a free text and a value typed after a corrected key are sent although an answer is stored (`homework/R10-S19`). Tests only.
- **C10** The third spec critique, F14 and F15 (wording only): `answers` R25 says that a value that cannot be stored or read back is refused; C2 and design step 2 say which numbers. No scenario, test or code changes.
- **C11** #1337 landed on `main` with a V59 of its own, so this migration is `V60__unfinished_answers.sql`. Its content is unchanged. The trial on old data ran while it had the number 59.
- **C12** Code gate review, F1 and F2. The limit per number did not limit their sum: 9360 times `1e-980` fits a body of 64 KiB and is 9 MB in every read, so one student could fill the memory of the server by hand-made requests. All numbers of one value may have at most 65536 digits together (`answers/R25-S31`). The rule "the stored answer has the item's present content" is one method for the save, the submit, its cut and the send.

## Changed scenario THENs

For the tests gate and "Decisions to check".

- **`answers/R23-S7`** (LOOK, forced by D1): with the student lock a restart can no longer answer while a submit of the same student is pending. It now waits, and the item `DELETE` of a then stored limited answer is 409. The scenario still proves that no answer is lost.
- **`item-voice-recording/R2-S11`** (LOOK, forced by D1): the gap-fill submit now waits for the held student row and is 200 after the release; the WHEN follows, the old title stays (C5). The voice submit is unchanged.
- `homework/R4-S2`, `R4-S3` and `R7-S1`: the items gain `unfinished` (null there). The tests of `homework/R1-S5`, `R4-S7`, `R4-S8` and `R7-S10` follow through the shared key sets, with no changed THEN (T2).

## Research

The main agent set three angles; all are done (`.agents/reports/answer-unfinished/researcher-1.md` to `researcher-3.md`).

1. Locks, units, finished, submit split, body. The student lock is free of deadlock as traced; units cannot be compared through `units()`, which throws on unchecked JSON; the send needs a core of the submit without its own transaction boundary.
2. Readers and removers of answers. A separate table keeps unfinished values out of every existing read; cascades cover every removal except move, submit, restart and reset.
3. Homework, live event, tests, size. Both homework reads and the event fit the code; about 720 production lines, one PR.

## Contract for the client (#1263, #1261, #1270)

- One queue per item: save, delete, submit and restart are sent one after another. A late save of an older value after a newer submit cannot be told apart by the server (D10).
- Before an item or lesson restart a pending save is cancelled, before the homework send it is sent; both wait for running saves. Before a submit a pending save is sent or replaced by the submit's value, so that no older saved value of the same unit stays behind.
- A value read with `itemChanged` true is not sent again until the student changes it. A page that learns of an item change (`content-changed`, a refetch) reloads the item before the next save.
- An untouched test question is `null`; `[]` is the value "nothing chosen".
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
- `homework`: ADDED R10; MODIFIED R4, R5, R6, R7.
- `item-voice-recording`: MODIFIED R2 (S11 only).
- `items`: MODIFIED R11.
- `live-lesson`: MODIFIED R5, R11, R15.

## Impact

- Backend only: `answers`, `homework` (send and reads), `items/domain` (one method of `ItemType`), `live`, one migration.
- API: two new write operations, two new reads, one new property on homework items, one new event. The current frontend ignores both additions.
- No new dependency.
