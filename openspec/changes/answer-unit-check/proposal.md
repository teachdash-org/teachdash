# answer-unit-check

## Why

Issue #1289 (owner, 2026-12-26): an answer in a gap is to be checked when the field loses focus, and that costs one attempt of that gap. Today a submit checks the whole exercise and counts one attempt for all of it (`answers` R19), so the first gap would use up the attempts of the others and an exercise filled in part would count as wrong.

## What Changes

- Each unit of an automatically checked item (gap, question, statement, left item, word, sentence, picture) is checked, counted and kept alone. `PUT .../answer` keeps its path and body.
- `maxAttempts` holds per unit; a choice of n options has at most n-1 attempts.
- **BREAKING** A submit no longer returns 409 `NO_ATTEMPTS_LEFT`: a finished unit ignores the sent value.
- **BREAKING** A right unit is never replaced, with or without a limit, until a payload edit.
- The submit response, the student and teacher entries and the homework answers gain `complete` and `units`.
- An answer that is not complete counts as not answered in progress, group results and homework counts. The homework page still shows it as "Answered" until #596 (C3).
- A submit also turns a stored `result` into `correct` when every unit is right (C1).
- Migration `V58__answer_unit_attempts.sql` adds `answers.unit_attempts` and `answers.complete`. No data update.

## Clarifications

### Engineer (issue #1289 and the start message)

- **E1** Attempts count per unit; one attempt per check of a unit; check when the field loses focus.
- **E2** A choice of n options has at most n-1 attempts. No limit on the item: no unit is finished by attempts.
- **E3** An exercise filled in part counts as not answered.
- **E4** One request with the whole value, path and body unchanged. Empty or equal to stored: not checked, not counted, stored value stays. Finished: sent value ignored. Nothing checked: writes nothing, 200.
- **E5** Item edited: counts of all units start again at the next submit; until then the old answer is shown with `itemChanged`.
- **E6** Old answers: right units finished, others 0 attempts, `complete` true.
- **E7** Entry `attempts` = highest count of its units, until no page reads it.
- **E8** `redo` item: the limit does not apply; right units stay finished.
- **E9** Free text, unchecked test, photo, voice: as today.
- **E10** Matching: a value held by a finished pair is 400 as today.

### Decisions of the main agent after research

"LOOK" means "Engineer must look".

- **D1** LOOK. `test`: in a question with no right option a sent `[]` is a value and is checked; null is empty. In every other question `[]` is empty. (decided by the main agent on the engineer's delegation)
- **D2** LOOK. Matching: 400 only for a value held by a pair that is finished because it is RIGHT. The value of a pair that used up its attempts wrongly may be used by another pair; the stored value of the wrong pair stays. The stored value may then hold one right value twice; check, reads and the validation of the next sent value accept that. (decided by the main agent on the engineer's delegation)
- **D3** n-1: `attemptsMax` = min(`maxAttempts`, max(1, n-1)). true-false n = 2, or 3 with `allowNotStated`; `test` n = options, only when `multiple` is not set (never decided by the number of right options); dropdown options; sort columns; matching rights, the extra ones included (T9); word box distinct words of the pool; label pictures `pick` and `drag` pool. No n: gap-fill, numeric, reorder, label `type`, `test` with `multiple`. (decided by the main agent on the engineer's delegation)
- **D4** Sort: `units` follow the student's shuffled word order, never the payload order. (decided by the main agent on the engineer's delegation)
- **D5** A unit's stored state holds the count AND ok. A right unit never turns wrong when check rules change. An equal value that was wrong and is right by the rules of now becomes right without a counted attempt (an old `wrong` row included), and `result` follows (answers/R4-S20, R24-S5). (decided by the main agent on the engineer's delegation)
- **D6** LOOK. Counts restart only when the item's payload differs from the payload in the row's `item_snapshot` (equal content, T7), not on a save of title, hint, limit or nothing. `itemChanged` still means another version. Narrows E5. (decided by the main agent on the engineer's delegation)
- **D7** LOOK. Old rows: right units finished, others 0. Until the first new submit an old row shows what it shows today: entry `attempts` = the column, `acceptedAnswers` and `marks` by today's rule. (decided by the main agent on the engineer's delegation)
- **D8** `complete` of an old row is true and stays true while the payload is the same. (decided by the main agent on the engineer's delegation)
- **D9** LOOK. A submit of a `redo` item always stores a new `submittedAt`, moves the review to `previous` and sends the event, also when nothing is checked; then no count changes. Right units stay finished. (No stored answer and nothing filled in: nothing to store.) (decided by the main agent on the engineer's delegation)
- **D10** No limit: accepted answers after each check, as today; the entry-level lists stay as today, also for a unit left empty. Limited: entry-level `acceptedAnswers` and `marks` only when every unit is finished. Entry-level lists never hold null (an empty unit is `wrong` there); null marks only in `units`. (decided by the main agent on the engineer's delegation)
- **D11** `units[]` = {key, mark, attempts, attemptsMax, finished, acceptedAnswers}. An unanswered item has none. (decided by the main agent on the engineer's delegation)
- **D12** LOOK. A stale page that sends an older value of an open unit is a new check and counts; "never checked twice for the same value" is narrowed to the stored value. (decided by the main agent on the engineer's delegation)
- **D13** The lock of P1 with researcher-2's five changes; a test for each race, two different gaps at once first. (decided by the main agent on the engineer's delegation)
- **D14** The e2e specs named by researcher-3 are adapted in this PR, no check weaker; the live page's own count of answered items is noted for #596. (decided by the main agent on the engineer's delegation)
- **D15** One PR: 2 ADDED requirements, about 600 to 650 lines; no state on main where an answer filled in part counts as answered. (decided by the main agent on the engineer's delegation)

### Decisions of the main agent from the code

- **O1** No unit is ever emptied by moving a value. "Empty: the stored value stays" then holds without exception while the payload is the same (after a payload edit: O11), the merge never removes a value, and `complete` never falls. Word box and label pictures have no rule against a value used twice on the server today; they get none. (decided by the main agent on the engineer's delegation)
- **O2** Matching: the "used once" rule moves from the first validation to after the merge. Only the units that are really checked count: such a value may not equal that of another unit checked in the same request, nor of a right pair of the stored answer. So it is answered after `HOMEWORK_LOCKED`; code and path (`INVALID_FORMAT` at `answer[i]`) stay. (decided by the main agent on the engineer's delegation)
- **O3** LOOK. A submit no longer returns `NO_ATTEMPTS_LEFT` (E4); the code stays for #1271. (decided by the main agent on the engineer's delegation)
- **O4** A blank string is empty. Equality is raw for text and index values, a set for `test`, the column for a sort word. (decided by the main agent on the engineer's delegation)
- **O5** LOOK. A `redo` item: a wrong unit is not finished whatever its count, so its accepted answer is hidden while the student may submit it (a used-up `redo` item shows it today). After the send it shows again. (decided by the main agent on the engineer's delegation)
- **O6** The submit response is {itemId, result, submittedAt, complete, units}. Nothing stored: `result`, `submittedAt`, `units` null, `complete` false. An item that is not checked automatically: `units` null, `complete` true. (decided by the main agent on the engineer's delegation)
- **O7** A payload edit with a submit in which nothing is checkable writes nothing: the old answer stays. (decided by the main agent on the engineer's delegation)
- **O8** LOOK. Exception to "one layer": web scenarios that this makes untrue (known: web-item-label-pictures/R5-S2, R6-S7) get a MODIFIED text with the same IDs; no frontend requirement or behaviour is added. A web scenario that stays true is not touched, only its e2e expectation. (decided by the main agent on the engineer's delegation)
- **O9** Known interim point for #596: the matching page shows a value held twice only at the first left item. Nothing stored is lost. (decided by the main agent on the engineer's delegation)
- **O10** LOOK. A used-up matching pair shows its right answer, which narrows the open pairs; with two pairs it gives the other one away. It follows from the engineer's rule that the right answer stands in the used-up unit. (decided by the main agent on the engineer's delegation)
- **O11** After a payload edit a unit sent empty does not keep its old value, because that value may belong to another gap. It is the only case where a stored value of a unit goes, and nothing goes before the student submits something that can be checked. (decided by the main agent on the engineer's delegation)

### After spec-critic round 1

- **C1** (sharpens D5) A submit writes when a unit was checked, or when every unit is ok and the stored `result` is not `correct`. The second case goes only upward to `correct`, never downward, and counts no attempt. It holds for a row with unit state and for an old one without. (decided by the main agent on the engineer's delegation)
- **C2** (sharpens O4) A sent blank value that the unit accepts is a value, not empty. An item save refuses nothing new. An old `correct` row never turns `wrong` through this change while the payload is the same. (decided by the main agent on the engineer's delegation)
- **C3** LOOK. Until #596 and #1261 the homework page shows a part-filled item as "Answered" and its send dialog does not name it as unanswered, although `answeredCount` does not count it. (decided by the main agent on the engineer's delegation)
- **C4** LOOK. O8 confirmed: the two web scenarios are corrected in this PR because they become untrue with it; no frontend requirement is added. (decided by the main agent on the engineer's delegation)

### Tests phase

- **T1** answers/R31-S29 named an answer and a result in `previous`. The row has neither: R21 keeps the review and the `submittedAt` of the overwritten answer, never the system's result. Only the wording of the THEN is corrected. (decided by the main agent on the engineer's delegation)
- **T2** item-gap-fill-word-box/R3-S3 and item-label-pictures/R4-S3: the second and the third submit are first answers. Otherwise only the unit that was wrong before is checked in the second submit and nothing in the third, so most variants of case and "ё" are not checked. The results stay. (decided by the main agent on the engineer's delegation)
- **T3** The same wording in answers/R4-S1, S7, S14, R5-S6, item-gap-fill-word-box/R3-S4, item-label-pictures/R4-S4 and item-numeric/R3-S3: each accepted submit is a first answer. Without it item-numeric/R3-S3 contradicts R31 (the first right value would stay), and in the others, except answers/R5-S6, later variants would not be checked. In R5-S6 the restart only makes the wording the same. The results stay. (decided by the main agent on the engineer's delegation)

### Code phase

- **T4** item-test/R5-S11: the GIVEN names three options. With two options a question has one attempt (E2, D3), so Anna's question would be finished after her wrong answer and her `marks` and `acceptedAnswers` would not be hidden. item-test/R5-S12, the same class: with two options the submit that waits first would find a finished question and write nothing, so it would not race the save. Both tests get a third option too. No THEN changes. Searched for more: every scenario of the deltas and the main specs and every backend test that sets an attempt limit on a choice of n options; no other one needs a second check on a unit with one attempt. (decided by the main agent on the engineer's delegation)
- **T5** design.md "ItemType" names the hook `markedKeys`, which "Reads" needs for a sort. Only the design text changes. (decided by the main agent on the engineer's delegation)

- **T6** items/R15-S13 (#1315, merged after the spec gate) says that a submit returns exactly three properties. It names the five of O6 now; its test follows. `main` is merged into the branch. (decided by the main agent on the engineer's delegation)
- **T7** LOOK. D6 compared the raw JSON of the payloads. The editor of a test (#1302) writes `"unchecked": false` into an item stored without it, so a save of the title alone would have started all counts again and could have lost right answers. Two payloads are equal now when they differ only in members that are absent, `null`, `false` or an empty list; for every such field of every item type this is the default. All other differences, a changed text included, are a new payload. (decided by the main agent on the engineer's delegation)
- **T8** A stored answer, snapshot or unit state that cannot be read gives a submit a 500 that names ids only, as the reads do (R8-S13): no stored value reaches the log. (decided by the main agent on the engineer's delegation)
- **T9** LOOK. #1320 was merged before this change: a matching item may have `extraRights`. `main` is merged into the branch. n of a left item is the number of rights the student can choose from, pairs and extra ones together (E2 as written; D3 said "pairs", which was the same number until now). So two pairs with two extra rights give 3 attempts and not 1. The save refuses a repeated right, so all are distinct. An extra right is wrong for every pair: held by a used-up pair it is free for another (D2), and it can never block one as a right value. With extra rights a used-up pair gives less away (O10). A missing, `null` or empty `extraRights` is the same content (T7). (decided by the main agent on the engineer's delegation)
- **T10** item-matching/R4-S9 (#1320) sends the two refused answers after a submit whose second and third pairs are right. A right pair is not checked again (E4), so the first of them would be a 200. The two now come first, on an item without an answer; every expected result stays. (decided by the main agent on the engineer's delegation)

### Open pull requests (2026-12-26)

None of the open ones changes the same requirement. #1295 (parts-hidden, V54) and #1299 (`item-gap-fill` R3) were merged during the spec phase; `main` is merged into the branch, the copied text of `item-voice-recording` R2-S11 follows #1295, `item-gap-fill` R3 of #1299 is followed (MODIFIED here: S3 to S7) and the migration was V55; #1308 (import-file-name) took V55 on `main` in the tests phase, so it was V56; #1315 (import-suggested-answers) took V56 on `main` in the code phase, so it was V57; #1328 (vocabulary-practice-repeat) took V57 on `main` after the code gate, so it is V58 now, with the same content. #1328 changes `vocabulary` only and reads no answer. #1301 changes `live-lesson` R2, R4, R6, R8, R11, R12. #1302 is web only, but what its editor saves led to T7. #1320 (item-matching-extra-rights) was merged in the code phase; this change counts its extra rights (T9) and follows its text in `item-matching` R4. The migration number is compared with `main` again right before the merge. One PR.

## Research

- Angle 1, units per item type: one small method on `ItemType` gives the units of all ten types on top of `marks` and `acceptedAnswers`. A sort's units must follow the student's word order, "several answers" of a test must be read from `multiple`, and clearing a moved value (the first proposal) removes right values in word boxes and picture labels, so it was dropped.
- Angle 2, storage, locks, old rows, readers: `insert ... on conflict do update ... where false` locks the row without writing it; the merge is done in Java on the locked row. No deadlock was found with reset, restart, verdict, comment, item edit, move, cleanup or homework send. Every reader of `result` and `attempts` is listed in design.md.
- Angle 3, the current pages: no `frontend/src` change is needed; entry-level lists must not hold `null`; some e2e expectations change (D14).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `answers`: R31 and R32 added; R1, R2, R4, R5, R8, R9, R17, R18, R19, R20, R21, R24 changed (R19 and R24 also renamed).
- `items`: R12, the limit is per unit; R15-S13, the properties of the submit response (T6).
- `item-gap-fill`: R3-S3 to S7 submitted several answers to one item; each submit is now a first answer. No requirement text or result changes.
- `homework`: R4, R7, counts of complete answers and the new entry properties.
- `groups`: R7, counts of complete answers.
- `live-lesson`: R5, R14, R15, events only for a submit that writes.
- `item-dropdown`, `item-gap-fill-word-box`, `item-label-pictures`, `item-matching`, `item-numeric`, `item-reorder`, `item-sort`, `item-test`, `item-true-false`: scenarios that submitted several variants to one answer, the matching "used once" rule and the order of a sort's marks; the submit response also has `complete` and `units` (O6), and without a limit `units` holds the accepted answers, so a "body contains none of" check covers the body outside them (for a sort also outside `units[].key`, which is the word).
- `item-free-text`, `item-photo-answer`, `item-voice-recording` (and `item-test` R5): the submit response also has `complete` true and `units` null (O6).
- `item-matching` R4: its options are options of `answers` R31 (T9); the order of the submits in R4-S9 (T10).
- `web-item-label-pictures`: R5-S2 and R6-S7 only (O8).

## Impact

- Backend: `items/domain` (the automatically checked types), `answers` (service, repositories, reads), `groups` and `homework` queries, one migration. About 600 to 650 lines without tests. No new dependency.
- API: the submit response and every answer entry gain `complete` and `units`; `NO_ATTEMPTS_LEFT` leaves the submit.
- Frontend: no `frontend/src` change; e2e specs adapted (D14).

## Out of scope

Any UI (#1261, #596, #1288). Saving a value that is not checked yet (#1271). Attempts in the dictionary practice. A rule against a value used twice in word boxes or picture labels.
