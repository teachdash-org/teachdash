# Design

## Context

`AnswerService.submit` validates the whole value, checks it, and `AnswerRepository.upsert` overwrites the row in one statement that also counts the attempt. Per-unit checking needs the stored row before anything is decided, so the row is locked, read, merged in Java and updated. All stays in the one submit transaction.

No new dependency. Flyway migration: `V57__answer_unit_attempts.sql`.

## Units per type

`key` is a string. `n` is the number of options of a choice; `attemptsMax` = min(`maxAttempts`, max(1, n-1)), `maxAttempts` where there is no `n`, `null` without a limit.

| type | unit, key | empty | equal to stored | n | `marks` / `acceptedAnswers` index |
|---|---|---|---|---|---|
| gap-fill | gap index | blank | raw string | none | gap |
| gap-fill-word-box | gap index | null, blank | raw string | distinct words of gap answers and `extraWords` | gap |
| dropdown | gap index | null | index | options of the gap | gap |
| numeric | question index | null, blank | raw string | none | question |
| true-false | statement index | null | raw string | 2, or 3 with `allowNotStated` | statement |
| matching | left index | null, blank | raw string | rights the student chooses from: pairs and `extraRights` (all distinct, T9) | left item |
| sort | the word | word in no column | same column | number of columns | placed words, stored order |
| reorder | sentence index | null | list of strings | none | sentence |
| label-pictures | picture index | null, blank | raw string | `pick`, `drag`: `labels` plus extra labels; `type`: none | picture |
| test | question index | null; `[]` where the question has a right option | set of indexes | options, only when `multiple` is not set | question |

- Blank is the existing `AnswerText.isBlank` (`""`, also U+00A0, U+2007, U+202F). In the types that compare text (gap-fill, word box, numeric, matching, label pictures) "blank" in the table means blank text that the unit does not accept (C2): a blank value that the check marks right is a value, because an item save accepts such an answer. The same rule holds for a sent and a stored value; a stored value of a unit that is ok is never empty.
- Sort: `units` are listed in the order of the shuffled words of the student view, never the payload order, which would group unfinished words by column.
- Test: `n` comes from `multiple`, never from the number of right options, which `attemptsMax` would show.

## ItemType

```java
record Unit(
		String key,
		JsonNode value,          // null = empty (see "Units per type")
		AnswerResult mark,
		List<String> accepted,
		int options)             // 0 = no choice limit

List<Unit> units(P payload, JsonNode answer /* may be null */, AnswerContext context)
JsonNode merge(P payload, JsonNode sent, Map<String, JsonNode> instead)
```

`units` gives all units in the listed order. `merge` returns the sent value with the value of each key of `instead` replaced. The default methods serve the index-aligned types (unit i is element i, `marks(..)[i]`, `acceptedAnswers(..)[i]`; hooks for the options of a unit, emptiness and equality); sort overrides both. `markedKeys` gives the unit key of each entry-level mark, by default its index; for a sort it is the placed word, because its marks follow the stored order and not the order of the units (see "Reads"). A null answer is passed to `marks` as an array of nulls of the right length. Which unit takes the stored value is decided in the `answers` domain, the same for all types; only the matching "used once" rule is specific to a type. `marks` is not derived from units (the sort order differs).

The result of an automatically checked item is `correct` iff every unit of the merged value is right by its state. `check(merged)` is not used for it: a unit that is ok stays right when the check rules change (D5).

## Storage

```sql
alter table answers add column unit_attempts jsonb;
alter table answers add column complete boolean not null default true;
```

- `unit_attempts`: `{"<key>": {"n": 2, "ok": true}}`, one entry per unit that has a value; null on a row from before and on an item not checked automatically. `n` stops at 2147483647.
- `attempts`: the highest `n`; unchanged by a write where no unit has `n` > 0. It stays >= 1 (V49).
- `complete`: see R32. No data update, no index.

## Submit

```
linkFiles lock, lockAssignment, lockOpenLesson, item for key share        (as today)
parse, validateAnswer -> 400            (matching: without "used once")
isLocked -> 409 HOMEWORK_LOCKED
if not autoChecked: today's upsert, now also unit_attempts = null, complete = true; done
redo = isRedo
fresh = units of the sent value
if some fresh unit is not empty, and the "used once" rule holds for them:
    insert (row built from fresh)
      on conflict (student_id, item_id) do update set attempts = answers.attempts where false
    1 row -> announce, answer; done
row = select ... for update
if no row:
    "used once" broken -> 400; else answer "nothing stored" (O6)
same = row.item_snapshot.payload equals the item payload in content (below)
stored = same ? row.answer : none
state  = !same ? empty : row.unit_attempts ?? from the old row (below)
for each sent unit:
    empty                                   -> keep stored; stored empty too: keep the sent element
    state.ok, or (not redo and used up)     -> keep; but equal and right now and not ok: ok = true (changed)
    equal to stored                         -> keep; right now and not ok: ok = true (changed)
    otherwise                               -> checked: n = min(n + 1, MAX), ok = mark is correct (changed)
matching: a checked value equal to another checked value or to a right pair's -> 400
upgrade = same and every unit ok and row.result != correct      (C1; no count)
if not changed and not upgrade:
    redo  -> update submitted_at and the previous_* / review columns only; announce
    else  -> write nothing, no event
    answer from the stored row
else:
    merged = merge(payload, sent, kept stored values)
    result = all units ok ? correct : wrong
    complete = (same && row.complete) || every unit of merged has a value
    attempts = max n, or row.attempts when no unit has n > 0
    submittedAt = now, taken after the lock
    update (result, answer, item_version, item_snapshot, unit_attempts, complete, attempts,
            submitted_at, previous_* and review columns with today's case expressions)
    announce
```

- Equal in content: both payloads as JSON without the object members that are `null`, `false` or an empty array, at every depth, are equal. For each optional field of the automatically checked types (`unchecked`, `multiple`, `allowNotStated`, `ignorePunctuation`, `extraWords`, `extraLabels`, `extraRights`, `unit`, `hint`, `alt`) such a value means the same as no member, and a blank text is refused by the save. List elements are never left out, so no unit moves. The stored payload is not changed: the comparison alone uses this form. A later optional field must keep the rule (absent means `false` or empty) or say otherwise here.
- Other places that ask whether an item changed: `itemChanged` of the entries compares `version` on purpose (the teacher saved the item since, whatever changed); the equality of a repeated answer (R24) compares unit values and reads them only when the payloads are equal in content, so it is the same rule; the redo state comes from the homework and compares nothing; an item not checked automatically stores every submit and compares nothing.
- A stored row whose snapshot, answer or unit state cannot be read: `IllegalStateException` with the ids of item and student, no cause, as in `AnswerReadService.project`; the errors of the sent value (400) are not wrapped.
- "Used up" is `n >= attemptsMax` with the current `maxAttempts`, never on a `redo` item.
- `on conflict ... do update ... where false` locks the conflicting row and writes nothing (PostgreSQL, INSERT, "ON CONFLICT Clause": rows that do not meet the condition are still locked). A following `select` in READ COMMITTED sees the committed row, and no delete can pass the lock.
- A row inserted by the same transaction is never updated: the second write would check the foreign keys again and can deadlock.
- With nothing filled in there is no insert, only the locked select; a row that another submit inserts just after is simply not seen, and this submit had nothing to add.
- The "used once" rule is not raised before the row is known: with a stored row, finished and equal units are not checked, so a value that looks doubled in the sent answer may be allowed (D2). An extra right is never right, so a stored one blocks no other pair; the same extra for two pairs checked in one request is refused as any right.
- A payload that differs: `stored` is none, so the row is written from the sent value alone and empty units have no value; with nothing checkable nothing is written (O7). A `redo` item in that case gets only the `redo` write of D9, which leaves answer, snapshot, version and state as they are.
- An old row (`unit_attempts` null, same payload): in a `correct` row every unit is `ok`, one without a value included; in another row a unit is `ok` if its value is right by the rules of now. Every `n` is 0.
- `upgrade` (C1): a submit also writes when nothing was checked but every unit is ok and the stored `result` is not `correct`, as on an old `wrong` or `unchecked` row that is right by the rules of now. It only goes up to `correct`, counts nothing and can come from an all-empty submit; a read never writes. `submittedAt`, `previous` and the event are as for any write.
- The two previous refusal paths (`findRepeated`, `NO_ATTEMPTS_LEFT`) go. The error code stays for #1271.

## Reads

The submit response and every entry build `units` from the stored row with one builder: units of the snapshot payload and stored answer, `n` and `ok` from `unit_attempts`, `attemptsMax` and `finished` from the current limit and the redo state. Reads need the redo state per item: a set query beside the one for `locked`.

- `mark` of a unit: null when empty; with unit state, `correct` or `wrong` from `ok`, so a right unit stays right when check rules change (D5); without state, computed as today (D7).
- Entry-level `marks` and `acceptedAnswers` keep their shape and never hold null: an empty unit is `wrong` there (D10).
- Entry-level `marks`, which the current pages draw: where the row has unit state, from the same `ok` as `units` (sort: each placed word takes the state of its unit); without state, `type.marks` as today. Entry-level `acceptedAnswers` come from the snapshot as today.
- Student, limited item: a unit's `acceptedAnswers` only when `finished`; entry-level lists only when all units are. A row without state uses today's entry rule (D7), except that a limited `redo` row whose `result` is not `correct` hides both entry-level lists (O5); a `correct` or unlimited one shows them as today.

## Data checks

### 1. Old rows

The migration adds two columns and changes no value: no row is lost, no `result` changes.

| old row | read before a submit | first submit that writes |
|---|---|---|
| right | as today; units finished, 0 attempts; complete | right units keep their values; `result` stays `correct` |
| wrong | as today; right units finished, others 0 | right units kept; others checked from 1; entry `attempts` = highest unit count, can fall (3 to 1) |
| partly filled | as wrong; empty unit `mark` null | `complete` stays true (D8) |
| `wrong` or `unchecked`, right by today's rules | as today | `correct`, also after an all-empty submit (C1); entry `attempts` = the column, units 0 |
| `correct`, a value blank or no longer accepted | as today | every unit `ok`: stays `correct` (C2) |
| attempts at the limit | as today (accepted answers given) | wrong units have attempts again (E6) |
| unchecked test made checked | no units | new payload: checked from 1 |
| item edited since | old units, `itemChanged` | from the sent value alone |
| item saved since, equal in content | old units, `itemChanged` | as if not edited |
| `redo` item | right finished, others open | D9 |
| reviewed | as its result | the first write moves the review to `previous` |

By homework status: `new` and `returned` rows as above; `on review` and `completed` rows are refused before anything; reading changes nothing. A `correct` row cannot turn `wrong` while the payload is the same: every unit of it is `ok` and finished, one whose value is empty by today's rules included (C2). A blank value that a gap accepts counts as a value, so no legal stored answer becomes unfillable. A stored `correct` is never lowered; the only change of an old `result` without a new check goes upward (C1). `answeredCount` and the other counts of old rows do not change (`complete` true). After a payload edit a new submit can give `wrong`, as today.

### 2. Races

| race | lock that orders them | outcome |
|---|---|---|
| two submits, row stored | the row lock of the conflict clause; for a submit that inserts nothing (nothing filled in, or a matching value sent twice) the `for update` of the read | the second merges on the first's result: both values, both counts |
| two submits, no row | the unique index: the second insert waits, then takes the conflict path | the same |
| the same gap twice | row lock | same value: one attempt; different: two, the later stored; never beyond `attemptsMax` |
| submit and teacher reset or restart | row lock (the delete waits, or the insert finds no row) | row gone, or a new row from the sent value alone |
| submit and item edit | item row (submit holds key share) | old payload stored whole, or new payload |
| submit and limit change | item row | R19-S10 |
| submit and verdict | verdicts exist only for items not checked automatically: today's upsert | no change |
| submit and comment | row lock | comment moves to `previous`, or lands on the new answer |
| submit and homework send or return | assignment lock, before the lock check | refused after a send; before it stored whole |
| submit and save | there is no saved answer yet (#1271); live drafts are not the `answers` table and are dropped only by a submit that writes | no change |

No attempt is counted twice: a count is read and written under one row lock. No 500: the only unique violation is absorbed by `on conflict`, the row cannot vanish after the lock, and no new lock order appears (reset, restart, verdict, comment, item edit, move, cleanup and send all take their parent rows before the answer row, as the submit does). Every submit first takes the teacher's row for share (`lockTeacher`, #1295, on main), so a reset, a verdict, a comment and a send, which take that row for update, already wait there; the row lock stays the guard for two submits and for a student restart. A lost request sent again is equal to the stored value and counts nothing.

### 3. Item edited between attempts

Counts and `ok` are read only when the stored payload equals the current one in content ("Submit"), so a key always means the same unit. After a payload edit everything starts from the sent value, so no count and no value moves to another gap. This is the only case where a stored value of a unit goes: a unit sent empty does not keep its old value, because that value may belong to another gap. Nothing goes before the student submits something that can be checked. A save of title, hint, limit or nothing keeps the payload and the counts (D6).

### 4. What the student sees

A unit's `acceptedAnswers` is given only when it is finished, and the entry-level lists only when all units are; `result` says only right or wrong; `attemptsMax` comes from data the student view already has. Test options and sort words cannot be derived from order (see "Units per type"). The 400 of matching names a value held by a right pair, which the student knows. Known cases that show an answer the student can still use:

- A used-up matching pair shows its right, which narrows the other pairs; with two pairs and no extra right it gives the other one away. This follows from per-unit accepted answers (issue #1289) and n-1.
- Extra rights of matching: `attemptsMax` is min(`maxAttempts`, length of the `right` list of the student view less one), so it says no more than the item limit and the view. A wrong extra gives the same response as the right of another pair (R31-S44). Which rights are extra shows only when every pair is finished, or without a limit, as #1320 accepts.
- An old used-up row keeps showing what it shows today, while E6 gives its wrong units new attempts (D7).
- After a payload edit a unit finished under the old version still shows its accepted answer, and the next submit starts the counts again (E5).

### 5. Every reader of `result` and `attempts`

| reader | effect |
|---|---|
| `AnswerReadRepository` entry select, `AnswerReadService` (`studentEntry`, `teacherEntry`), `StudentAnswerResponse`, `TeacherAnswerResponse` (lesson and homework answers) | read `unit_attempts`, `complete`; add `units`, `complete`; hiding per unit |
| `AnswerReadRepository.countByLesson` (progress, R17, R18) | `and an.complete` in the join; `unanswered` stays answerable minus the other three |
| `GroupResultsRepository`, both queries | `and a.complete` in the joins |
| `HomeworkRepository.findStudentList` `answered_count` | `and an.complete` |
| unchecked list (R14) | none: such rows are complete |
| `AnswerRepository` `upsert`, `findRepeated` | replaced on the automatically checked path |
| `AnswerVerdictRepository` (verdict, comparison for notifications), `AnswerCommentRepository` | none |
| live lesson | no read of the row; `answer-saved` only after a write. The teacher's live page counts answered items by the presence of an entry (`liveAnswerCounts.ts`), so it counts incomplete answers until #596 |

## Current pages until #596 and #1261

No `frontend/src` change; the schemas accept the extra properties. Until then: a finished unit that the student edits and checks stays as before without a message; a typed change on a right gap vanishes on reload; a `redo` item with all units right shows no "Redone" but the send works; the matching page shows a value held twice only at the first left item (O9); the teacher reads the highest unit count as "Attempts". A first send with every unit empty shows nothing at all (`result` null, no entry). `StudentHomeworkDoPage` counts an item as "Answered" by the presence of an entry, and after a send by its own override even when nothing was stored, so a part-filled item reads "Answered" and the send dialog does not name it as unanswered, although `answeredCount` does not count it (C3). The e2e specs of D14 change their expectations.

Notes for the next issues: #596 takes "Answered" and the unanswered items of the send dialog from `complete`, not from the presence of an entry. #596 has no `units` before the first check, so "Attempt 1 of N" needs `maxAttempts` and the options of the item; #1261 sends `null` for an untouched unit and one request at a time (a stale value of an open unit counts, D12); #1271 shares "every unit is finished".

## Alternatives rejected

- Read without a lock and write after: two devices lose a value or a count.
- Merge in SQL (`jsonb`): the check and the normalisation are Java.
- A table of unit rows: a second writer and reader for every place that deletes or reads answers, for data that lives and dies with one row.
- Emptying the unit that held a moved value: it removes right values in word boxes and picture labels.
- Counts bound to `item_version`: a title save would give new attempts.

## Risks and limits

- Each checked gap moves `submittedAt`, so a teacher who is writing a comment gets `ANSWER_CHANGED` more often, and after the first checked gap the comment is in `previous`.
- Some scenario titles of `answers` R19 and R24 still name the old rule: OpenSpec refuses a renamed scenario inside a MODIFIED requirement. Their text is the current rule.
- After a rollback to the version before this change, that version overwrites answers and leaves `unit_attempts` as it was. Before this version starts again, the rows written meanwhile must get `unit_attempts` null and `complete` true, as old rows have (D8).
- Other lanes add migrations: the number is compared with `origin/main` again right before the merge.

## Size

About 600 to 650 lines without tests: about 170 in `items`, the rest in `answers`, two queries in `groups` and `homework`, one migration. One PR (D15): without the counts in the same PR, an answer filled in part would count as answered on `main`.
