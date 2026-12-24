# item-attempts (#430)

Closes #430.

## Clarifications

Every answer below is **decided by the main agent on the engineer's delegation** (unattended run). "Look" marks what goes to "Engineer must look" in the PR.

1. The counter and the refusal are one conditional upsert of the answer row; 0 rows is 409 `NO_ATTEMPTS_LEFT`, before media links and the event. The submit's locking select (item `FOR KEY SHARE`) reads `max_attempts`. Setting and clearing the limit take `lockForWrite`, then `lockItem` (`FOR UPDATE`), as the teacher-only setter. (Decided by the main agent on the engineer's delegation.)
2. `V49`: `answers.attempts integer not null default 1 check (attempts >= 1)`, `items.max_attempts smallint check (max_attempts between 1 and 10)`, null for existing items. An existing answer counts as one attempt, so a limit of 1 set on an already answered item refuses at once. (Decided by the main agent on the engineer's delegation.)
3. Every stored submit counts, the same answer and a submit without a limit included; a refused one does not. The counter saturates at 2147483647. (Decided by the main agent on the engineer's delegation.)
4. Both refusal conditions (used up, `correct`) apply only with a limit. Redo exemption: the item's current homework (`homework` R6: the newest) is `returned` and the item state is `redo`; it lifts both conditions, for every submit until the homework is sent again. (Decided by the main agent on the engineer's delegation. Look: it also lifts the `correct` refusal.)
5. The reveal is computed at read time from the current limit: hidden iff a limit is set, the result is not `correct` and `attempts` < limit. `itemChanged` does not matter. The `redo` exemption changes nothing here (the issue: "the reveal rule of R8 is unchanged"), so a used-up `redo` item shows the accepted answers while it still takes submits. (Decided by the main agent on the engineer's delegation. Look.)
6. `marks` are null together with `acceptedAnswers`: with two options (true-false, a two-option dropdown or test, two sort columns) a wrong mark is the answer. This goes beyond the issue's wording. (Decided by the main agent on the engineer's delegation. Look.)
7. A restart resets the counter, as the issue says, so the limit is soft against a student who restarts. (Decided by the main agent on the engineer's delegation. Look.)
8. `PUT` on a type not checked automatically, answerable or not: 400 `INVALID_FORMAT` at `maxAttempts`, after the 404 lookup. `DELETE` there: 200, nothing changes. (Decided by the main agent on the engineer's delegation.)
9. `attempts` and `maxAttempts` are in the R8 and R9 entries (so in the homework R4 and R7 `answer`); `maxAttempts` in the student lesson item, the homework R4 item (null when the lesson is closed, as `hint`) and the share preview. Not in the submit response, the unchecked list, progress, group results or live events. `maxAttempts` follows `hint` in item shapes. (Decided by the main agent on the engineer's delegation.)
10. Body `{maxAttempts}`, a whole number 1 to 10: missing or null `REQUIRED`; 0, 11, -1 `INVALID_FORMAT`; a fraction, string, boolean, array, object or too large number `INVALID_TYPE`; no body, broken JSON, `[]` or `null` `MALFORMED_REQUEST`; extra properties ignored. Order: 403, 401, malformed id 404, body 400, unknown or foreign id 404, type 400. (Decided by the main agent on the engineer's delegation.)
11. The limit is set, lowered, raised or cleared with any answers, homework status and teacher-only flag; `version` is untouched, `updatedAt` is set, no live event. (Decided by the main agent on the engineer's delegation.)
12. Hidden answers stay hidden in an `on review` or `completed` homework while attempts are left; the teacher can clear the limit. (Decided by the main agent on the engineer's delegation. Look.)
13. No frontend change (see Impact). (Decided by the main agent on the engineer's delegation. Look: the wrong message for the new 409.)
14. Order of a submit: 401/403, 413, 404 (unassigned, closed, unknown, teacher-only, non-answerable), body 400, `HOMEWORK_LOCKED`, `NO_ATTEMPTS_LEFT`. A refusal changes nothing and sends no live event. (Decided by the main agent on the engineer's delegation.)
15. Existing tests with exact property sets gain `attempts` and `maxAttempts` only; no assertion is removed or weakened. Changed existing files (`backend/src/test`):
    - set only: `AdminContentApiTest`, `AnswersReadApiTest`, `ChoiceAnswersApiTest`, `StudentHomeworkApiTest`, `AudioItemTest`, `ImageItemTest`, `ItemHintTest`, `LabelPicturesItemTest`
    - set and value: `AddItemTest`, `EditItemTest`, `ListItemsTest`, `MoveItemTest`, `MoveItemToPartTest`, `TeacherOnlyItemTest`, `ReadStudentLessonTest`, `ReadWordlistLessonTest`, `SharePreviewApiTest` (expected projection with null)
    - values only: `StudentAnswersTest`, `TeacherAnswersTest`, `StudentHomeworkReadApiTest` (which also gets the new `homework/R4-S8` test)
    - helpers only: `ApiTest`

    Until pass 2, 76 existing tests are red through these shared sets, also in classes that were not edited. (Decided by the main agent on the engineer's delegation. Look.)
16. `answers/R19-S11` and the two column constraint tests are green in pass 1: insert and delete already behave so, and `V49` is there. `R19-S11` is proven by the mutation check in task 4.3. A refused submit that still replaces media links cannot be observed (only voice-recording and photo-answer link files, and neither is checked automatically), so no test covers it; the event half is in `answers/R19-S2`. (Decided by the main agent on the engineer's delegation.)

Differences between the issue and the code:

- The last migration on `main` is `V48`, not `V26`; this change adds `V49`.
- The homework read builds its items by hand (only `content` and `hint` come from the lesson projection), so `maxAttempts` is added there by hand.

Research angles, agreed under the delegation:

- **Write side.** Submit is one upsert after a locking read of the item; a condition on the upsert covers the counter races without a new lock. A verdict on an auto-checked item is refused before any write.
- **Read side.** Only the R8 entry and the same entry in the homework R4 read give a student `acceptedAnswers` and `marks`; both are built by `AnswerReadService.studentEntry` (design D4).
- **Item side and frontend.** The item column lists are those of `hint` (#530). The frontend picks the fields it uses and does not crash on new or null ones.

## Why

A teacher wants to limit how often a student may try an auto-checked task, and not to give away the answer while tries are left.

## What Changes

- New nullable `items.max_attempts` (1 to 10), set by `PUT` and cleared by `DELETE .../items/{itemId}/attempts`; teacher, student and preview items gain `maxAttempts`; copies keep it.
- New counter `answers.attempts`. A submit is refused with 409 `NO_ATTEMPTS_LEFT` when the attempts are used up or the answer is already `correct`, except for a `redo` item of a `returned` homework.
- For a limited item the student sees `acceptedAnswers` and `marks` only after a correct answer or the last attempt. **BREAKING** only for items with a limit.
- Result entries gain `attempts` and `maxAttempts`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `items`: ADDED R12; MODIFIED R1, R3, R4, R6, R8, R10, R13 (`maxAttempts` in the item response; R10 lists what a move keeps)
- `answers`: ADDED R19, R20; MODIFIED R2 (order, the new 409), R8, R9
- `student-content`: R3
- `content-copy`: R1
- `content-sharing`: R7
- `homework`: R4; R7 (only the entry list of `homework/R7-S1`)
- `item-wordlist`: R2; `item-audio`: R1; `item-image`: R1; `item-label-pictures`: R1 (exact student item lists)

Requirements modified beyond the issue: `items` R8 and R13, `answers` R2 text for the order, `content-sharing` R7, `homework` R7 and the four `item-*` lists, because a sentence or exact list in each would become false. In `homework/R7-S1` the list also gains `teacherOnly`, which the code already returns. Texts of `items` R10, `answers` R2, R8, R9, `student-content` R3, `content-copy` R1, `content-sharing` R7 and `homework` R4 were shortened to stay under 500 characters; every trimmed phrase stays in a scenario or another requirement.

Already stale and left alone: the exact R8 and R9 entry lists in `item-dropdown`, `item-free-text`, `item-gap-fill-word-box`, `item-label-pictures` R4, `item-matching`, `item-numeric`, `item-reorder`, `item-sort`, `item-test` and `item-true-false` scenarios do not name the later properties (`checkedAt`, `comment`, `commentedAt`, `previous`, `teacherOnly`); `answers` R8 and R9 are the source.

Candidates left unchanged because their text stays true:

- `homework` R6: it locks items and names the refusals of R2 and R15; the attempt refusal is not a lock and `locked` does not change.
- `answers` R1: one row per student and item, and a stored submit overwrites it; the counter is R19. R6: the race with the end of an assignment is the same. R10: a verdict is refused on auto-checked types, the only limited ones. R14: the unchecked list gains no property. R15, R16: they delete the whole row, so the counter too. R17, R18: progress counts results. R21: a refused submit overwrites nothing, so `previous` is not touched. R22: `previous` gains no property and holds no answers.
- `content-sharing` R4, R5: they return the student projection (`student-content` R3). R9: the same deep copy of items (`content-sharing/R7-S12`).
- `admin-content` R3: "the fields of `items` R1" includes `maxAttempts` (`items/R12-S5`).
- `translation`: a student translates only the title and the student view, which hold no new text.
- `vocabulary`: entries are the user's own text.
- `live-lesson`: events hold ids only; a refused submit sends none (R5, R15).
- `groups` R7, R8: counts of stored results.
- `api-errors`: a 409 without `errors`, the field codes are the existing ones.
- Progress reads: see `answers` R17, R18.

## Impact

- Backend: items, answers, homework, studentcontent; migration `V49` (number checked against `origin/main` before the code gate).
- API: two new endpoints; new properties `maxAttempts` and `attempts`; new error code `NO_ATTEMPTS_LEFT`.
- Frontend: none. Its mappers drop new fields and accept null `acceptedAnswers` and `marks`. `frontend/src/ui/AnswerFrame.tsx:220-223` treats any 409 as a locked item, also the new one: it shows the "in homework you sent" text, makes the item read-only and hides its "Restart" until a reload; the UI issue (#596) handles it. Until then limits can be set only through the API.

## Out of scope

- Any frontend control or text for limits and attempts.
- A history of earlier answers or attempts.
- A limit per unit, per student or per homework.
- A way to stop a student from restarting a limited item.
