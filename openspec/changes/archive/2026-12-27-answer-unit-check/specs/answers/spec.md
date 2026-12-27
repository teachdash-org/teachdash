# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: R19 Submits are counted, and an attempt limit refuses a further one`
- TO: `### Requirement: R19 Attempts are counted per unit`
- FROM: `### Requirement: R24 A repeat of the same answer is not counted`
- TO: `### Requirement: R24 A value equal to the stored one is not counted`

## ADDED Requirements

### Requirement: R31 Each unit of an item is checked and counted alone
An automatically checked item's units SHALL be its gaps, questions, statements, left items, words (sort), sentences or pictures. A submit checks, counts and stores each sent unit not empty (null, or blank text not accepted), finished or as stored (R24); others stay. Finished means right or, outside `redo` items (R19), after `maxAttempts`, for n options at most n-1 (min 1). A new payload (`null`, `false` and `[]` members count as absent) restarts counts. `result` is `correct` iff all are right.

#### Scenario: answers/R31-S1 gap-fill: only what is filled is checked and counted
- **GIVEN** a Russian gap-fill item with the gaps ("кот"), ("пёс"), ("дом") and `maxAttempts` 5
- **WHEN** a student submits ["кот", "", ""], then ["x", "кит", ""], then ["", "пёс", "дом"]
- **THEN** every response is 200; `units` have the keys "0", "1", "2" and `attemptsMax` 5; after the first the marks are `correct`, null, null and the counts 1, 0, 0; the second stores ["кот", "кит", ""] with the counts 1, 1, 0; the third stores ["кот", "пёс", "дом"] with the counts 1, 2, 1, `result` `correct`, `complete` true and the entry `attempts` 2

#### Scenario: answers/R31-S2 gap-fill-word-box: the pool gives the limit
- **GIVEN** an English word box item with the gaps "cat", "dog", "fox", the extra word "zebra" and `maxAttempts` 5
- **WHEN** a student submits ["dog", null, "  "], then [null, "dog", "Fox"]
- **THEN** both are 200 with the keys "0", "1", "2" and `attemptsMax` 3 (four words in the box); after the first only unit "0" has a mark (`wrong`) and a count (1); the second stores ["dog", "dog", "Fox"] with the marks `wrong`, `correct`, `correct`, `complete` true and `result` `wrong`

#### Scenario: answers/R31-S3 dropdown: a gap with n options has n-1 attempts
- **GIVEN** a Russian dropdown item whose first gap has two options and second three, correct at 1 and 2, with `maxAttempts` 5
- **WHEN** a student submits [0, null], then [1, 0]
- **THEN** the units "0" and "1" have `attemptsMax` 1 and 2; after the first, unit "0" is `wrong` and finished with its `acceptedAnswers` and unit "1" is empty; the second keeps 0 in gap "0" and counts unit "1" once, `wrong`, not finished, with `acceptedAnswers` null

#### Scenario: answers/R31-S4 numeric: the item limit alone counts
- **GIVEN** an English numeric item with the answers 1 and 2.5 and `maxAttempts` 2
- **WHEN** a student submits ["1.0", " "], then ["2", "3"], then ["", "4"]
- **THEN** the units "0" and "1" have `attemptsMax` 2; the stored answers are ["1.0", " "], ["1.0", "3"] and ["1.0", "4"]; unit "0" stays `correct` with 1 attempt, and unit "1" counts 0, 1, 2 and is finished with `acceptedAnswers` ["2.5"] after the third

#### Scenario: answers/R31-S5 true-false: one attempt, or two with not stated
- **GIVEN** Russian true / false items with two statements (the first is "true") and `maxAttempts` 5, one without and one with `allowNotStated`
- **WHEN** a student submits ["false", null] and then ["true", "false"] to each
- **THEN** the keys are "0" and "1"; without `allowNotStated` `attemptsMax` is 1, the first statement is finished after the first submit and keeps its value; with it `attemptsMax` is 2 and "true" is stored and counted

#### Scenario: answers/R31-S6 matching: the number of rights gives the limit
- **GIVEN** Russian matching items of three pairs and of two pairs with `maxAttempts` 5
- **WHEN** a student submits a wrong right for the first left item only, then right values for all left items that are still open
- **THEN** the keys are the left indexes, `attemptsMax` is 2 and 1; on the three-pair item the first pair takes the new value with 2 attempts; on the two-pair item it keeps the first value and the second pair is checked and counted once

#### Scenario: answers/R31-S7 sort: units are words in the student's order, the columns give the limit
- **GIVEN** English sort items with two and with three columns, `maxAttempts` 5 and the word "apple" whose column is the first
- **WHEN** a student places only "apple" wrongly, then places every word in its column
- **THEN** each response lists one unit per word, keyed by the word, in the order of the words the student view gives; unplaced words have `mark` null and 0 attempts; `attemptsMax` is 1 with two columns and 2 with three; with two "apple" stays in the wrong column, with three it moves and has 2 attempts

#### Scenario: answers/R31-S8 reorder: a sentence is a unit with the item limit
- **GIVEN** a Russian reorder item with two sentences and `maxAttempts` 5
- **WHEN** a student submits the first sentence in a wrong order and null for the second, then both sentences in the right order
- **THEN** the units "0" and "1" have `attemptsMax` 5; after the first only unit "0" has a mark and 1 attempt; after the second both are `correct`, with 2 and 1 attempts

#### Scenario: answers/R31-S9 label-pictures: pick counts the pool, type has no choice
- **GIVEN** English label pictures items of two pictures with `maxAttempts` 5: one in the mode `pick` with one extra label, one in the mode `type`
- **WHEN** a student labels only the first picture, wrongly, then labels both
- **THEN** the units "0" and "1" have `attemptsMax` 2 in `pick` and 5 in `type`; after the first only unit "0" has a mark and 1 attempt; after the second it has 2

#### Scenario: answers/R31-S10 test: one answer gives options minus one, several answers the item limit
- **GIVEN** a Russian test item with `maxAttempts` 5: a three-option question, a `multiple` question, a two-option question
- **WHEN** a student submits [[1], null, []] with a wrong first option
- **THEN** the units "0", "1", "2" have `attemptsMax` 2, 5 and 1, unit "0" has 1 attempt, and "1" and "2" are empty with `mark` null and 0 attempts

#### Scenario: answers/R31-S11 test: no option is a value only where no option is right
- **GIVEN** test items: "A" with one `multiple` question with no correct option, "B" with one question with a correct option
- **WHEN** a student submits [[]] to each, then [null] to "A"
- **THEN** "A" gets `correct`, 1 attempt and `complete` true and the second submit changes nothing; "B" answers `result` null and has no row

#### Scenario: answers/R31-S12 Options in another order and a word at another place are equal
- **GIVEN** a `multiple` test answer [[0, 1]] and a sort answer whose first column holds ["apple", "pear"], each with a wrong unit and 1 attempt and no limit
- **WHEN** the student submits [[1, 0]] and the column ["pear", "apple"], then a sort answer with "apple" moved to the second column
- **THEN** the first two submits are 200 and change nothing; the move is checked and "apple" has 2 attempts

#### Scenario: answers/R31-S13 A submit with nothing to check writes nothing
- **GIVEN** a stored gap-fill answer with a right gap, a used-up gap and an open wrong gap, a teacher's comment, and an active session with both streams open
- **WHEN** the student submits a new value for the two finished gaps and, for the open one, the stored value, then "" for it
- **THEN** both are 200 with the stored `result`, `submittedAt` and `units`; the row, comment and `previous` are unchanged and no `answer-saved` or `answer-updated` is sent

#### Scenario: answers/R31-S14 Finished units ignore a new value while others are checked
- **GIVEN** a gap-fill item with three gaps and `maxAttempts` 1, answered with a right first gap, a wrong second and an empty third
- **WHEN** the student submits other values for the first two and a value for the third
- **THEN** the first two keep their values and counts, the third is checked and counted, and the response is 200

#### Scenario: answers/R31-S15 Without a limit a wrong unit is checked at every new value
- **GIVEN** a three-option dropdown gap with no `maxAttempts`
- **WHEN** a student submits one wrong option, then the other wrong one, then the first again
- **THEN** every submit is 200 and counted (3 attempts), `attemptsMax` is null and `finished` false, and `acceptedAnswers` is given after each check

#### Scenario: answers/R31-S16 The limit below n-1 and a changed limit
- **GIVEN** a five-option dropdown gap with `maxAttempts` 1, answered wrong
- **WHEN** the student submits another option, teacher A raises the limit to 10, the student submits it again, then A lowers it to 2
- **THEN** the first is ignored (`attemptsMax` 1, finished); after the raise `attemptsMax` is 4 and the value is checked, 2 attempts; after the lowering the unit is finished by the current limit and its `acceptedAnswers` show

#### Scenario: answers/R31-S17 A matching value of a right pair is refused
- **GIVEN** a matching answer whose first pair is right
- **WHEN** the student submits that value for the second left item
- **THEN** the response is 400 `VALIDATION_FAILED` with `INVALID_FORMAT` at `answer[1]` and nothing is written

#### Scenario: answers/R31-S18 A matching value of a used-up wrong pair is free
- **GIVEN** a three-pair matching item with `maxAttempts` 1 whose first pair holds the right of the second, so it is wrong and finished
- **WHEN** the student submits that value for both the first and the second left item, reads, and submits the stored answer with the third pair added
- **THEN** all are 200: the first unit is finished with the right of its own pair in `acceptedAnswers`, the second pair is checked and `correct`, the first keeps its value and count, the stored answer holds the value twice, and no later submit is refused for it

#### Scenario: answers/R31-S19 A value moved from an open wrong pair
- **GIVEN** a three-pair matching item with no limit whose first pair holds the wrong value "дом" with 1 attempt
- **WHEN** the student submits [null, "дом", null]
- **THEN** the response is 200, the second pair is checked and counted, and the first keeps "дом" and 1 attempt

#### Scenario: answers/R31-S20 The lock of a homework comes before the used-once rule
- **GIVEN** a matching item of an `on review` homework whose answer has a right first pair
- **WHEN** the student submits that value for the second left item
- **THEN** the response is 409 `HOMEWORK_LOCKED` and nothing changes

#### Scenario: answers/R31-S21 A new payload restarts every count
- **GIVEN** gap-fill answers with right, wrong and used-up gaps, counts 1 to 3
- **WHEN** teacher A, one item each, reorders the gaps, inserts a gap first and removes the first gap, and the student reads and then submits a value for every gap
- **THEN** before the submit the read gives the old answer with `itemChanged` true; after it every sent gap is checked against the new item with 1 attempt, and no value or count of the old row is kept

#### Scenario: answers/R31-S22 A save without a new payload keeps the counts
- **GIVEN** a gap-fill answer with a used-up gap and an open one
- **WHEN** teacher A saves the title, then the hint, then the limit unchanged, then the same payload, and the student submits a new value for both gaps after each
- **THEN** the used-up gap ignores the value every time, the open gap's count goes up by 1 each time, and the other counts stay

#### Scenario: answers/R31-S23 An edit and an empty submit keep the old answer
- **GIVEN** a stored gap-fill answer, then an edit of the payload by teacher A
- **WHEN** the student submits ["", ""]
- **THEN** the response is 200 with the stored `result` and `submittedAt`, the row is unchanged and a read gives `itemChanged` true

#### Scenario: answers/R31-S24 An answer from before unit state reads as today
- **GIVEN** answers written without unit state to gap-fill items with `maxAttempts` 2: right, wrong, partly filled, `attempts` 3, one on an edited item, one in a returned homework with a comment
- **WHEN** the student and the teacher read them
- **THEN** each entry has the stored `result`, the column's `attempts`, `acceptedAnswers` and `marks` as today's rule gives them and `complete` true; right units are finished, every unit has 0 attempts, and an unfinished unit of a limited item has `acceptedAnswers` null

#### Scenario: answers/R31-S25 The first submit on an old answer keeps right units
- **GIVEN** an old wrong row with `attempts` 3 of 3, a right first gap, a wrong second and an empty third
- **WHEN** the student submits new values for the first two and "" for the third
- **THEN** the first gap keeps its value with 0 attempts, the second is checked with 1, the entry `attempts` is 1 and `complete` stays true

#### Scenario: answers/R31-S26 A redo item is written at every submit
- **GIVEN** a `returned` homework with a gap-fill item in `redo`, all gaps right, with a comment
- **WHEN** the student submits the stored answer and sends the homework
- **THEN** the submit is 200 with a new `submittedAt`, the comment moves to `previous`, the counts are unchanged, `answer-saved` is sent, and the send is 204

#### Scenario: answers/R31-S27 A redo item opens used-up units and hides their answers
- **GIVEN** a `returned` homework with a `redo` item with `maxAttempts` 1 and a wrong used-up gap beside a right one
- **WHEN** the student reads, submits new values for both gaps, then sends the homework and reads again
- **THEN** in the first read the wrong gap is not finished and has no `acceptedAnswers`; it is checked and counted and the right gap keeps its value; after the send the accepted answers of the finished units show

#### Scenario: answers/R31-S28 No accepted answer of an open unit reaches the student
- **GIVEN** a test item whose questions have three or more options and a sort item with three columns, both with `maxAttempts` 3 and in a homework, each answered with one right, one wrong open and one empty unit
- **WHEN** the student reads the submit response, the lesson answers and the homework, and the teacher reads the answers
- **THEN** the student sees `acceptedAnswers` only in finished units and null entry-level `acceptedAnswers` and `marks`; the teacher sees all; no list of the entry level holds a null element

#### Scenario: answers/R31-S29 The kept review survives the next checked unit
- **GIVEN** a wrong two-gap answer with a teacher's comment
- **WHEN** the student submits one gap and then the other
- **THEN** after both `previous` holds the comment, its time and the `submittedAt` of the answer from before the first submit, with `result` null (the system's own result is never kept, R21)

#### Scenario: answers/R31-S30 A right unit stays right and a once wrong equal value can become right
- **GIVEN** unit state written directly: one gap right with a value that is not accepted now, one wrong with a value that is
- **WHEN** the student submits both stored values
- **THEN** the response is `correct`; the first gap stays right, a read marks both `correct`, in `units` and in the entry's `marks`, the second becomes right with its count unchanged, and `previous`, `submittedAt` and the event are as for any write

#### Scenario: answers/R31-S31 Two submits of different gaps at once keep both
- **GIVEN** a two-gap gap-fill item, in one run with a stored wrong answer and in one with none, the test holding the lock that stops both writes
- **WHEN** two submits, each filling another gap, wait and are released
- **THEN** both are 200 and the row holds both values, each gap counted once

#### Scenario: answers/R31-S32 Two submits of one gap at once
- **GIVEN** one-gap gap-fill items with no limit: two with no answer, the test holding the `answers` table in `SHARE ROW EXCLUSIVE` mode, and one with a stored wrong answer with the gap's count 1, the test holding that answer row `FOR UPDATE`
- **WHEN** on the items with no answer two submits wait and are released, with the same value on one and different values on the other; on the stored one a submit of "a" is sent and seen waiting, then a submit of "b", and the row is released
- **THEN** all are 200; the same value counts 1 and different values count 2, the row holding one of the two; the stored item holds "b" with the gap's count 3

#### Scenario: answers/R31-S33 A submit and a delete of the answer at once
- **GIVEN** stored two-gap answers of an unlimited item, the test holding the answer row `FOR UPDATE`
- **WHEN** a submit of one gap and a delete are sent one after the other, each seen waiting, and the row is released; the delete is a teacher reset in two runs and a restart by the student in two more, each pair once with the submit first and once with the delete first
- **THEN** no response is 500; with the submit first no row remains, with the delete first the row holds the sent gap alone with 1 attempt

#### Scenario: answers/R31-S34 A submit and a homework send or a comment at once
- **GIVEN** stored answers to two-gap homework items with one gap filled, and the clock then advanced, so that the submit gets a new `submittedAt`
- **WHEN** a submit of the other gap and the homework send are sent one after the other, the test holding the student's assignment row `FOR UPDATE` until both wait, and the same for the submit and a teacher's comment carrying the stored `submittedAt`, the test holding the answer row `FOR UPDATE`; each pair runs once with the submit sent first and once with it sent second
- **THEN** no response is 500; a submit after the send is 409 `HOMEWORK_LOCKED`, one before it is 200, stored whole and counted once; a comment sent first is 204 and ends in `previous`; a comment sent second is 409 `ANSWER_CHANGED` and the row has no current comment

#### Scenario: answers/R31-S35 A redo item of an edited payload with nothing filled in
- **GIVEN** a `redo` item of a `returned` homework with a stored two-gap answer and a comment, then an edit of its payload by teacher A
- **WHEN** the student submits ["", ""]
- **THEN** the response is 200 with a new `submittedAt`, the answer and its counts are unchanged, the comment is in `previous` and a read gives `itemChanged` true

#### Scenario: answers/R31-S36 A blank value that the gap accepts is a value
- **GIVEN** a gap-fill item with the gaps ("\u00a0"), created directly, and ("cat"), with `maxAttempts` 3
- **WHEN** a student submits ["\u00a0", ""] and then ["", "cat"]
- **THEN** the first checks and counts gap "0" alone, `correct`, with `complete` false; after the second both values are stored, `result` is `correct`, `complete` true and each gap counted once

#### Scenario: answers/R31-S37 An old correct answer stays correct after any submit
- **GIVEN** answers written without unit state, `correct`, to two-gap gap-fill items with the gaps ("\u00a0") and ("cat"): one holding ["\u00a0", "cat"], one holding ["", "cat"], a first value that the gap does not accept
- **WHEN** the student submits other values for both gaps and then ["", ""] to each
- **THEN** every response is 200 with the result `correct` and `complete` true, and both rows are unchanged

#### Scenario: answers/R31-S38 An old answer that is right now becomes correct at an empty submit
- **GIVEN** a two-gap answer written without unit state, `wrong` though both values are accepted, with `attempts` 2 and a teacher's comment, the clock then advanced and both streams of an active session open
- **WHEN** the student reads the answers and then submits ["", ""]
- **THEN** the read gives `wrong` and writes nothing; the submit is 200 `correct`, the row is `correct` with `attempts` 2 and each unit 0 attempts, it has a new `submittedAt`, the comment is in `previous` and `answer-saved` is sent

#### Scenario: answers/R31-S39 A row with unit state and every unit right becomes correct
- **GIVEN** a two-gap answer written directly with the result `wrong`, both units right in the unit state with counts 1 and 2 and `attempts` 2
- **WHEN** the student submits ["", ""]
- **THEN** the response is 200 `correct`, stored as `correct` with a new `submittedAt`, and `attempts` and both counts are unchanged

#### Scenario: answers/R31-S40 A stored correct answer is never lowered
- **GIVEN** a two-gap answer with unit state written directly: `correct`, both units right, with values that are not accepted now
- **WHEN** the student submits other values for both gaps and then ["", ""]
- **THEN** both responses are 200 `correct`, the row is unchanged and no event is sent

#### Scenario: answers/R31-S41 A unit sent empty after a payload edit loses its old value
- **GIVEN** a `correct` two-gap answer in a lesson, then an edit of the item's payload by teacher A
- **WHEN** the student submits ["x", ""] and reads the answers and the progress
- **THEN** the row holds ["x", ""] for the new item, gap "0" counted 1 and gap "1" 0; the old value of gap "1" is gone, `complete` is false and the item counts as `unanswered`

#### Scenario: answers/R31-S42 An old answer of a redo item hides its lists only while it can be answered
- **GIVEN** answers written without unit state to `redo` items of a `returned` homework: one `wrong` and used up with a limit, one `correct` with a limit, one `wrong` with no limit
- **WHEN** the student reads the answers and the homework
- **THEN** the first entry has `acceptedAnswers` and `marks` null; the other two have them as today's rule gives them

#### Scenario: answers/R31-S43 A save that only writes out a default keeps values and counts
- **GIVEN** items with `maxAttempts` 1, stored without an optional field: `test` (one without `unchecked`, one without `multiple`), `true-false` (`allowNotStated`), word box (`extraWords`), label pictures (`extraLabels`), matching (`extraRights`) and gap-fill (`ignorePunctuation`); each with an answer whose first unit is right and whose second is wrong and used up, and the same again with answers written without unit state; and one gap-fill item stored with `ignorePunctuation` false
- **WHEN** teacher A saves each with a new title and the same payload with the missing field written as `false` or `[]`, the last item without its field, and the student submits another value for both units
- **THEN** with unit state the response is 200 and the row is unchanged; without it the first unit keeps its value and the second is checked with 1 attempt
- **AND** after a save that sets `ignorePunctuation` true, a submit of both gaps is checked from the sent value alone, each gap with 1 attempt

#### Scenario: answers/R31-S44 matching: extra rights count as options, and nothing tells an extra
- **GIVEN** English matching items with the pairs ("Anna", "chess") and ("Ben", "swimming") and the `extraRights` "cycling" and "cooking": two alike with `maxAttempts` 5 and one with `maxAttempts` 1
- **WHEN** a student submits ["cycling", null] to the first and ["swimming", null] to the second, then ["cooking", null] to the first; and submits ["cycling", null] and then [null, "cycling"] to the third
- **THEN** the `units` of the first two responses are equal, `attemptsMax` 3, 1 attempt, not finished and no `acceptedAnswers`; "cooking" is checked as the 2nd attempt with the first pair still open; on the third item `attemptsMax` is 1, the first pair is finished with `acceptedAnswers` ["chess"], the last submit is 200, "cycling" is checked for the second pair and the stored answer is ["cycling", "cycling"]

### Requirement: R32 An answer is complete when every unit has a value
An answer SHALL be `complete` when every unit has a value or it is not checked automatically; a stored true stays while the payload is the same. An incomplete one counts as not answered (R17, R18, `homework` R4, `groups` R7). Submit responses and entries give `units` `{key, mark, attempts, attemptsMax, finished, acceptedAnswers}` of the stored answer, else `null`. With no stored answer and nothing to store, `result` and `submittedAt` are `null`, `complete` false.

#### Scenario: answers/R32-S1 An answer filled in part counts as not answered
- **GIVEN** a student whose only answers in an open lesson and a homework are a two-gap item with one gap filled and a right one-gap item
- **WHEN** the student and the teacher read the progress (R17, R18), the homework (`homework` R4) and the group results (`groups` R7), then the student fills the second gap and they read again
- **THEN** at first the two-gap item has `result` `wrong`, `complete` false, counts as `unanswered` and not in `answeredCount` or the group counts; after the fill it counts as `correct` or `wrong` everywhere

#### Scenario: answers/R32-S2 An old answer and an answer not checked automatically stay counted
- **GIVEN** a partly filled row written without unit state, a free text answer and an unchecked test with an empty question
- **WHEN** the same reads are made, and then the student submits to the old row a value for a gap that was filled
- **THEN** all are `complete` and counted before and after the submit

#### Scenario: answers/R32-S3 Units are given on the response and every read
- **GIVEN** a Russian and an English gap-fill item of an open homework, one answered in one gap, one not, and an answered free text item
- **WHEN** the student submits and reads the lesson answers and the homework, and the teacher reads the lesson answers and the homework
- **THEN** the answered gap-fill entries and the response have `complete` and `units` with exactly `key`, `mark`, `attempts`, `attemptsMax`, `finished`, `acceptedAnswers`; the free text one has `units` null and `complete` true; the unanswered item has no entry

#### Scenario: answers/R32-S4 A submit that stores nothing answers without a result
- **GIVEN** a two-gap gap-fill item with no answer, and a session with both streams open
- **WHEN** a student submits ["", "  "]
- **THEN** the response is 200 with `result`, `submittedAt` and `units` null and `complete` false; no row is written and no event sent

## MODIFIED Requirements

### Requirement: R1 An answer is stored once per student and item and goes with its data
At most one answer per student and item SHALL be kept: course, item type, result (`correct`, `wrong` or `unchecked`), answer, item version, item snapshot and submit time, written only for an item of a lesson of that course open to the student. A submit that writes (R31) replaces them and keeps `previous_*` by R21; an item edit keeps the answer. It is deleted with its item, part, lesson, course, assignment, student or teacher, and on a move to another lesson (items R11).

#### Scenario: answers/R1-S1 A first submit stores the answer, the result and a snapshot of the item
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with the lesson "Greetings" open for her, holding the gap-fill item "Cats" at version 1 with the gaps ("cat", "kitty") and ("sat"), and the injected clock fixed
- **WHEN** Anna submits the answer ["kitty", "sat"] to the item
- **THEN** the response is 200 and `answers` has exactly one row, for Anna and the item, with the course id, the item type "gap-fill", the result `correct`, the answer ["kitty", "sat"], the item version 1, an item snapshot with the type, the title "Cats" and a payload equal to the item payload including its accepted answers, and a submit time equal to the `submittedAt` of the response and to the fixed clock at millisecond precision

#### Scenario: answers/R1-S2 A second submit overwrites the row and recomputes the result
- **GIVEN** a logged-in student with a gap-fill item of an open lesson that has one gap with the accepted answer "cat", the stored answer ["dog"] with the result `wrong`, and the injected clock fixed
- **WHEN** the student submits ["cow"], the clock is advanced by one minute, and the student submits ["cat"]
- **THEN** both responses are 200 with the results `wrong` and `correct`, `answers` still has exactly one row for the student and the item, holding the answer ["cat"], the result `correct` and a submit time equal to the second `submittedAt` at millisecond precision, which is one minute later than the first, and no row keeps ["dog"] or ["cow"]

#### Scenario: answers/R1-S3 Editing the item keeps the stored answer, the result and the snapshot
- **GIVEN** a logged-in student with the stored answer ["cat"], the result `correct`, the item version 1 and a snapshot, for a gap-fill item whose gap accepts "cat"
- **WHEN** teacher A edits the item to version 2 so that the gap accepts only "dog"
- **THEN** the row is unchanged: the answer ["cat"], the result `correct`, the item version 1 and the old snapshot

#### Scenario: answers/R1-S4 A resubmit after an edit is checked and validated against the current item
- **GIVEN** a logged-in student with the stored answer ["cat"], the result `correct` and the item version 1 for a gap-fill item with one gap accepting "cat", and teacher A then edits the item to version 2 with one gap accepting only "dog"
- **WHEN** the student submits ["cat"], then teacher A edits the item to version 3 with two gaps ("dog") and ("fox"), and the student submits ["dog"] and then ["dog", "fox"]
- **THEN** the first response is 200 with the result `wrong` and the row has the item version 2 and the version 2 payload as the snapshot; the second is 400 with `errors` exactly `[{field: "answer", code: "TOO_SHORT"}]` and the row is unchanged; the third is 200 with the result `correct` and the row has the answer ["dog", "fox"], the item version 3 and the version 3 payload as the snapshot

#### Scenario: answers/R1-S5 Deleting an item, a part, a lesson or a course deletes its answers only
- **GIVEN** teacher A with a course with three lessons, the first two each with a part holding two gap-fill items and the third with a part holding one gap-fill item, and students "Anna" and "Борис" assigned to it, each with an answer to every item, and a second course of teacher A with one answered item
- **WHEN** teacher A deletes one item, then one part, then one of the two first lessons, then the first course
- **THEN** after each step the rows of the deleted item, part and lesson are gone for both students and the rows of every other item are still there, unchanged; after the course delete the rows of the remaining items of the first course, including the third lesson's, are gone too, and only the answers in the second course are left

#### Scenario: answers/R1-S6 Ending an assignment deletes that student's answers in the course only
- **GIVEN** teacher A with two courses and the students "Anna" and "Борис", both assigned to both courses, each with an answer to an item in each course
- **WHEN** teacher A removes Anna's assignment to the first course
- **THEN** Anna's answer in the first course is gone, and Anna's answer in the second course and both answers of Борис are still there

#### Scenario: answers/R1-S7 Removing a student or deactivating the teacher deletes the answers
- **GIVEN** teacher A with the students "Anna" and "Борис", both assigned to a course, each with an answer, and teacher B with a student "Вера" with an answer
- **WHEN** teacher A removes Anna from their students, and then the admin deactivates teacher A
- **THEN** after the first step Anna's answers are gone and the answers of Борис and Вера are still there, after the second step the answers of Борис are gone too, and Вера's answer is still there

#### Scenario: answers/R1-S8 Closing and reopening a lesson keeps the old answer and a resubmit works
- **GIVEN** a logged-in student with a lesson open for them holding a gap-fill item, with the stored answer ["cow"] and the result `wrong`, and the teacher's lesson-access endpoints
- **WHEN** the teacher closes the lesson, the student submits ["dog"], the teacher opens the lesson again, and the student submits ["dog"]
- **THEN** the first submit is 404 `NOT_FOUND` and after it the row still has the answer ["cow"] and the result `wrong`; the second submit is 200 and the row has the answer ["dog"]

#### Scenario: answers/R1-S9 Two students answering the same item get separate rows
- **GIVEN** the students "Anna" and "Борис" assigned to the same course, with a lesson open for both holding a gap-fill item whose gap accepts "cat"
- **WHEN** Anna submits ["cat"] and "Борис" submits ["dog"]
- **THEN** `answers` has exactly two rows for the item, Anna's with the answer ["cat"] and the result `correct`, Борис's with ["dog"] and `wrong`

#### Scenario: answers/R1-S10 The table refuses a duplicate, an unassigned pair, an unknown item and an unknown result
- **GIVEN** the student "Anna" assigned to the course C1 only, a gap-fill item I1 of C1, an item I2 of the course C2, a second item I3 of C1 with no row, and a row (Anna, I1, C1) stored by the test directly with the result `unchecked`
- **WHEN** the test inserts, directly into the database, a second row (Anna, I1, C1), a row (Anna, I2, C2), a row (Anna, an unknown item id, C1) and a row (Anna, a new item I3 of C1, C1) with the result "maybe"
- **THEN** all four inserts are refused by the database and the table still has exactly the one row with the result `unchecked` (that a row for an item of another course than its `course_id` is never written is proven through the endpoint in R2-S4)

#### Scenario: answers/R1-S11 A resubmit over a reviewed answer overwrites the row and keeps the review as previous in it
- **GIVEN** a logged-in student with a lesson open for them holding a voice-recording item answered with a file at T1, with the verdict `correct` set, and the injected clock fixed
- **WHEN** the clock is advanced by one minute and the student submits a new file
- **THEN** `answers` still has exactly one row for the student and the item, with the new file, the result `unchecked`, `submitted_at` one minute after T1 and no verdict, and `previous_result` `correct` with `previous_submitted_at` equal to T1 (answers R21 sets the rest)

### Requirement: R2 A student submits an answer to an answerable item of an open lesson
`PUT /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/answer` SHALL look the item up in an open lesson (one identical 404 `NOT_FOUND` for any miss), refuse a body over 64 KiB (413), validate it (400), refuse an item locked by `homework` R6 (409 `HOMEWORK_LOCKED`), then store it (R31) and answer 200 `{itemId, result, submittedAt, complete, units}` only. A refusal changes nothing. Teacher or admin: 403. The lookup locks the access row `FOR SHARE`.

#### Scenario: answers/R2-S1 A correct submit returns only the item, the result and the time
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with a lesson open for her holding a gap-fill item with the gaps ("кот") and ("сидит", "лежит"), and the injected clock fixed
- **WHEN** "Анна Иванова" submits ["кот", "лежит"] to the item
- **THEN** the response is 200 with exactly the properties `itemId`, `result`, `submittedAt`, `complete` and `units`, `itemId` is the item, `result` is "correct", `complete` is true, `submittedAt` equals the fixed clock at millisecond precision, `units` give the accepted answers ["кот"] and ["сидит", "лежит"] (no limit), and the body has no `answer`, `snapshot`, `version` or `courseId`

#### Scenario: answers/R2-S2 A closed, unassigned or unknown lesson, course or item is one 404
- **GIVEN** a logged-in student assigned to a course of teacher A with a lesson "Greetings" open for them and a lesson "Food" closed for them, each with a gap-fill item, a student "Вера" assigned to no course, and an item in a course the student is not assigned to
- **WHEN** the student submits to the item of "Food", to the item of the course they are not assigned to, to an unknown item id, an unknown lesson id and an unknown course id, and to the malformed ids "abc" and "123" in the item, lesson and course places, and "Вера" submits to the item of "Greetings"
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and bodies equal to each other, none contains a title, and `answers` has no row

#### Scenario: answers/R2-S3 An item of another lesson and an item that cannot be answered are the same 404
- **GIVEN** a logged-in student with the lessons "Greetings" and "Food" open for them, each with a gap-fill item, and "Greetings" also holding a theory item, an embed item and a link item
- **WHEN** the student submits an answer to the gap-fill item of "Food" through the path of "Greetings", and submits ["cat"] to the theory item, the embed item, the link item and an unknown item id of "Greetings"
- **THEN** all five responses are 404 `NOT_FOUND` with no `errors` property and equal bodies, and `answers` has no row

#### Scenario: answers/R2-S4 Another teacher's student, course, lesson and item are not found
- **GIVEN** teacher A with the student "Anna" assigned to the course "English B1" with the lesson "Greetings" open and a gap-fill item and a second course "English B2" with an open lesson and a gap-fill item, and teacher B with a student "Борис" assigned to the course "Грамматика" with the lesson "Глагол" open and a gap-fill item
- **WHEN** "Anna" submits to B's item with B's course and lesson ids, with B's lesson and item ids in A's course, with A's lesson and B's course and item ids, with A's course, B's lesson and A's item, and with A's course and lesson ids and the item of A's other course (assigned to Anna, its lesson open); "Борис" submits to A's item with A's ids; and "Anna" submits to A's item
- **THEN** the first six responses are 404 `NOT_FOUND` with no `errors` property, `answers` has only Anna's row for A's item after the last request, and the last response is 200

#### Scenario: answers/R2-S5 A teacher, an admin and a visitor are refused before the lookup
- **GIVEN** teacher A with a student assigned to a course with an open lesson and a gap-fill item, an admin, and a client with no session
- **WHEN** teacher A, the admin and the client submit an answer to the item, and teacher A submits to an unknown item id
- **THEN** the responses of teacher A and the admin are 403 `FORBIDDEN`, the response of the client is 401 `UNAUTHENTICATED`, and `answers` has no row

#### Scenario: answers/R2-S6 A removed student and the student of a deactivated teacher are not found
- **GIVEN** the students "Anna" of teacher A and "Вера" of teacher B, each assigned to a course with a lesson open for them holding a gap-fill item, and each with a valid session
- **WHEN** teacher A removes Anna from their students and the admin deactivates teacher B, and then each student submits ["cat"] to their item
- **THEN** both responses are 404 `NOT_FOUND` with no `errors` property (as in student-content R4), and `answers` has no row

#### Scenario: answers/R2-S7 A wrong count, a null, a missing or a mistyped answer is a validation error
- **GIVEN** a logged-in student with an open lesson holding a gap-fill item with two gaps
- **WHEN** the student submits `{"answer": ["a"]}`, `{"answer": ["a", "b", "c"]}`, `{"answer": []}`, `{"answer": ["a", null]}`, `{"answer": ["a", 5]}`, `{"answer": "ab"}`, `{"answer": null}`, `{}`, an empty body and the JSON `null`
- **THEN** every response is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "TOO_SHORT"}]`, `[{field: "answer", code: "TOO_LONG"}]`, `[{field: "answer", code: "TOO_SHORT"}]`, `[{field: "answer[1]", code: "REQUIRED"}]`, `[{field: "answer[1]", code: "INVALID_TYPE"}]`, `[{field: "answer", code: "INVALID_TYPE"}]`, and `[{field: "answer", code: "REQUIRED"}]` for each of the last four, the bodies contain none of the sent values, and `answers` has no row

#### Scenario: answers/R2-S8 A string of 200 UTF-16 code units is accepted and 201 is refused, in English, Russian and emoji
- **GIVEN** a logged-in student with an open lesson holding a gap-fill item with one gap
- **WHEN** the student submits one string of 200 Latin letters "a", one of 200 Cyrillic letters "я", one of 100 emoji "😀" (200 UTF-16 code units), one of 201 Latin letters, one of 201 Cyrillic letters, one of 100 emoji followed by "a" (201 code units), and then a blank string "   "
- **THEN** the first three and the last responses are 200 with the result `wrong`, the fourth to sixth are 400 with `errors` exactly `[{field: "answer[0]", code: "TOO_LONG"}]` and no change to the row, and the stored answer stays the string of 100 emoji: a blank string is empty and replaces nothing (R31)

#### Scenario: answers/R2-S9 A NUL or a lone surrogate is refused without echoing the value, and all errors come together
- **GIVEN** a logged-in student with an open lesson holding a gap-fill item with two gaps, and the log output being captured
- **WHEN** the student submits `{"answer": ["a\u0000", "b"]}`, `{"answer": ["a", "b\ud800"]}`, `{"answer": ["a\u0000", "b\ud800"]}` and `{"answer": ["a\u0000", "b", "c"]}`
- **THEN** the responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer[0]", code: "INVALID_FORMAT"}]`, `[{field: "answer[1]", code: "INVALID_FORMAT"}]`, both entries sorted by field with list indexes compared as numbers, and `[{field: "answer", code: "TOO_LONG"}, {field: "answer[0]", code: "INVALID_FORMAT"}]` (the count error and the entry errors are reported together; with 12 gaps and 12 bad entries `answer[2]` comes before `answer[10]`), no body contains the sent characters or `rejectedValue`, and `answers` has no row

#### Scenario: answers/R2-S10 The lookup comes before the body is parsed
- **GIVEN** a logged-in student with a lesson "Open" open for them holding a theory item and a gap-fill item, and a lesson "Shut" closed for them holding a gap-fill item
- **WHEN** the student submits the valid body ["cat"], the body `{"answer": 5}`, `{"answer": ["a\u0000"]}`, an empty body, the JSON `null`, the broken JSON `{"answer":`, the JSON with trailing tokens `{"answer":["a"]} xyz` and the text "hello" with the content type `text/plain`, each to the theory item, to an unknown item id and to the item of "Shut"; and, to the gap-fill item of "Open", the broken JSON `{"answer":`, the JSON with trailing tokens `{"answer":["cat"]} xyz` and the text `{"answer": ["cat"]}` with the content type `text/plain`
- **THEN** the twenty-four responses to the theory item, the unknown id and "Shut" are 404 `NOT_FOUND` with no `errors` property and bodies equal to each other; the broken JSON and the JSON with trailing tokens to the gap-fill item of "Open" are 400 `MALFORMED_REQUEST` each with no `errors` property (as api-errors R1-S8); the `text/plain` body with valid JSON text is 200 (the content type is ignored); and `answers` has only the row of the last submit

#### Scenario: answers/R2-S11 After the lesson is closed the submit is not found
- **GIVEN** a logged-in student with a lesson open for them holding a gap-fill item, a stored answer ["cat"], and the teacher's lesson-access endpoints
- **WHEN** the teacher closes the lesson and the student submits ["dog"]
- **THEN** the response is 404 `NOT_FOUND` with no `errors` property and the row is unchanged

#### Scenario: answers/R2-S12 A close waits for a submit in progress, and a submit waits for a close in progress
- **GIVEN** a logged-in student with a lesson open for them holding a gap-fill item, and a second student with another lesson open for them holding a gap-fill item (no production hook: the test holds its own database transactions)
- **WHEN** in the first case the test holds an uncommitted lock on the `lesson_access` row that conflicts with `FOR SHARE`, sends the submit, waits until a `pg_locks` or `pg_stat_activity` query shows the submit waiting (no sleep), then lets it go and sends the close; in the second case the test holds an uncommitted DELETE of the second student's `lesson_access` row (the close), sends the submit, waits until the query shows the submit waiting, commits the delete, and waits for the submit to complete
- **THEN** in the first case the submit is 200 and its row exists; in the second case, only after the submit has completed, it is 404 `NOT_FOUND` and no row exists for the closed lesson (answers submitted before a close stay; none is written after the close commits)

#### Scenario: answers/R2-S13 A body over 64 KiB is refused after the lookup
- **GIVEN** a logged-in student with a lesson "Open" open for them holding a gap-fill item and a theory item, and a lesson "Shut" closed for them holding a gap-fill item
- **WHEN** the student submits a body of exactly 65536 bytes (the valid JSON `{"answer": ["cat"]}` padded with spaces) to the gap-fill item of "Open", and a body of 65537 bytes to that item, to the theory item, to an unknown item id and to the item of "Shut", and a form-urlencoded body (`application/x-www-form-urlencoded`) and a `multipart/form-data` body, each of 65537 bytes, to that item
- **THEN** the first response is 200; the 65537 bytes to the gap-fill item of "Open", the form-urlencoded body and the multipart body are 413 `FILE_TOO_LARGE` with `limitBytes` 65536, no `errors` property and equal bodies (the existing too-large code and shape of media-files R2); the 65537 bytes to the theory item, the unknown item id and the item of "Shut" are 404 `NOT_FOUND` with no `errors` property and equal bodies; and `answers` has only the row of the first submit

#### Scenario: answers/R2-S14 No answer text reaches the log
- **GIVEN** a logged-in student with an open lesson holding a gap-fill item, and the log output being captured
- **WHEN** the student submits the distinctive answer ["секретныйответ"], a string "badsecret" repeated 201 times, `{"answer": 5}`, the broken JSON `{"answer": ["brokensecret"` and, after the teacher closes the lesson, ["secretanswer3"]
- **THEN** the responses are 200, 400, 400, 400 and 404, and the captured log output contains none of "секретныйответ", "secretanswer3", "badsecret", "brokensecret" and no item payload text, and it may contain the ids, the result and the sizes

#### Scenario: answers/R2-S15 A refused submit changes nothing, previous included
- **GIVEN** a logged-in student with a lesson open for them holding a gap-fill item with two gaps, answered, reviewed by the teacher with the comment "Check" and answered again, so the row has the current answer and `previous_*` set, and a lesson "Shut" closed for them holding a gap-fill item with a row of the same kind
- **WHEN** the student submits a body of 65537 bytes to the item, the answer ["a"] and the answer `{"answer": 5}` to it, and ["cat", "dog"] to the item of "Shut"
- **THEN** the responses are 413 `FILE_TOO_LARGE`, 400 `VALIDATION_FAILED`, 400 `VALIDATION_FAILED` and 404 `NOT_FOUND`, and both rows are unchanged, with the same answer, result, `submitted_at` and five `previous_*` columns

#### Scenario: answers/R2-S16 A locked item is refused after the lookup and the validation, and an open item is answered
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") and to the course "Литература 9 класс" (instruction "ru") of teacher A, with the lesson "Greetings" open for her holding the gap-fill items "One", "Two", "Three", "Four", "Five" and "Six" (gaps ("cat")), each answered wrongly, the lesson "Shut" closed for her holding an answered gap-fill item "Seven", the unanswered gap-fill item "Eight" in "Greetings", and in the Russian course a lesson open for her holding an answered gap-fill item "Лес" (gaps ("кот")); homework of Anna created directly: `on review` holding "One" and "Лес", `completed` holding "Two", `returned` holding "Three" with the state `done` and "Four" with the state `redo`, `new` holding "Five", `on review` holding "Seven" and "Eight", and "Six" in no homework
- **WHEN** Anna submits a new valid answer to each of "One", "Two", "Three", "Лес", "Eight", "Four", "Five" and "Six", the body `{"answer": 5}` to "One", and a valid answer to "Seven"
- **THEN** the first five are 409 `HOMEWORK_LOCKED` with no `errors` property and "Eight" still has no row, "Four", "Five" and "Six" are 200 with their rows holding the new answer, the invalid body to "One" is 400 `VALIDATION_FAILED` (the validation comes before the lock), "Seven" is 404 `NOT_FOUND` (the lookup comes before the lock), and the rows of "One", "Two", "Three", "Лес" and "Seven" are unchanged, with the same answer, result, `submitted_at` and `previous_*` columns

#### Scenario: answers/R2-S17 A teacher-only item is the same 404, and its stored answer is untouched
- **GIVEN** a student with an open English lesson and an open Russian lesson, each with a hidden gap-fill item that the student had answered and that has a kept review (`previous_*` set), the Russian item also in a `completed` homework (so locked by `homework` R6)
- **WHEN** the student submits to each, once with a valid body and once with `{`, and to an unknown item id
- **THEN** every response is the identical 404 `NOT_FOUND` (not 400, not 409), and every answer row is unchanged

#### Scenario: answers/R2-S18 Hiding racing a submit never stores an answer of a hidden item
- **GIVEN** an answerable gap-fill item of an open lesson, focused in an active session of teacher A; in one run the test holds that `live_sessions` row `FOR UPDATE`, in the other the item row `FOR UPDATE`
- **WHEN** in the first run the flag `PUT` is sent and waits at the session row, having changed the item, and then the submit is sent; in the second the submit waits at the item row and then the `PUT`; and the row is released
- **THEN** in the first run the submit does not answer while the `PUT` is pending, the `PUT` is 200, the submit 404 and no answer is stored; in the second the submit is 200, the `PUT` is 200 and the stored answer stays

### Requirement: R4 A gap-fill answer is correct only if every gap matches after normalisation
A gap-fill answer SHALL have one string per gap. A gap is right iff it equals one of its accepted answers after the same normalisation, in order: NFC; Unicode spaces and invisible characters (S5, S6); NFC; quotes and dashes (S7); full case folding by the R5 locale, ß = ss (S18); the R5 rules; NFC; trailing `.!?…` removed (S8); signed decimal comma equals dot unless a thousands comma (S10-13). No step empties a string (S9). A right gap stays right (R31). Answer and payload stay raw.

#### Scenario: answers/R4-S1 Every gap matched by any of its accepted answers is correct
- **GIVEN** a logged-in student with an open lesson holding an English gap-fill item "The ___ sat on the ___." with the gaps ("cat", "kitty") and ("mat", "rug", "carpet")
- **WHEN** the student submits ["cat", "mat"], ["kitty", "carpet"], and ["kitty", "rug"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** all three responses are 200 with the result "correct"

#### Scenario: answers/R4-S2 One wrong gap, a swapped order or a blank string is wrong
- **GIVEN** a logged-in student with an open lesson holding the English gap-fill item with the gaps ("cat", "kitty") and ("mat", "rug")
- **WHEN** the student submits ["cat", "dog"], ["mat", "cat"], ["cat", ""], ["", ""] and ["cat", "   "], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the responses to ["cat", "dog"], ["mat", "cat"], ["cat", ""] and ["cat", "   "] are 200 with the result "wrong"; the response to ["", ""] is 200 with `result` null and leaves no row (R32); and the stored answer of the last submit is ["cat", "   "] with the result `wrong`

#### Scenario: answers/R4-S3 Case and outer spaces are ignored, a split word is not
- **GIVEN** a logged-in student with an open lesson holding an English gap-fill item with the single gap ("cat")
- **WHEN** the student submits ["Cat"], ["CAT"], [" cat"], ["cat "], ["c at"] and ["cat"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the responses to the first four and to the last are 200 with the result "correct" and the response to ["c at"] is 200 with the result "wrong"

#### Scenario: answers/R4-S4 A Russian item ignores ё against е and case, and still tells different words apart
- **GIVEN** a logged-in student "Анна Иванова" assigned to a course with the instruction language "ru" and no target language, with an open lesson holding a gap-fill item "В лесу выросла ___ и ___" with the gaps ("ёлка") and ("Ёж", "ёж")
- **WHEN** "Анна Иванова" submits ["ёлка", "ёж"], ["елка", "ёж"], ["Ёлка", "еж"], ["ёлка ", "Ёж"], ["ЕЛКА", "ЕЖ"] and ["ёлки", "ёж"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first five responses are 200 with the result "correct" and the last is 200 with the result "wrong"

#### Scenario: answers/R4-S5 NFC and zero-width characters make no difference
- **GIVEN** the invisible characters U+200B to U+200D, U+2060, U+00AD and U+FEFF, which are removed, and a logged-in student with an open lesson holding an English gap-fill item with the gaps ("café") and ("cooperate"), the "é" being U+00E9
- **WHEN** the student submits ["café", "cooperate"], ["cafe\u0301", "co\u00adoperate"], ["ca\u200bfé", "coo\u2060perate"], ["\ufeffcafé", "coop\u200cerate"] and ["cafe", "cooperate"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first four responses are 200 with the result "correct" and the response to ["cafe", "cooperate"] is 200 with the result "wrong"

#### Scenario: answers/R4-S6 Unicode spaces count as a space and runs of spaces collapse
- **GIVEN** that a character is a space if `Character.isWhitespace` or `Character.isSpaceChar` is true or it is U+0085, and a logged-in student with an open lesson holding an English gap-fill item with the single gap ("ice cream")
- **WHEN** the student submits ["ice\u00a0cream"] (NBSP), ["ice\u2009cream"] (thin space), ["ice\u202fcream"] (narrow NBSP), ["  ice   cream\t"], ["ice\ncream"] and ["icecream"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first five responses are 200 with the result "correct" and the response to ["icecream"] is 200 with the result "wrong"

#### Scenario: answers/R4-S7 Typographic quotes, apostrophes and dashes equal the plain ones
- **GIVEN** the table U+2018 and U+2019 to U+0027, U+00AB, U+00BB, U+201C, U+201D and U+201E to U+0022, U+2010, U+2011, U+2013, U+2014 and U+2212 to U+002D, and a logged-in student with an open lesson holding an English gap-fill item with the gaps ("don't"), ("\"yes\"") and ("well-known")
- **WHEN** the student submits ["don’t", "«yes»", "well–known"], ["don‘t", "“yes”", "well—known"], ["don't", "„yes”", "well‐known"], ["don’t", "\"yes\"", "well‑known"] and ["don't", "\"yes\"", "well−known"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** all five responses are 200 with the result "correct"

#### Scenario: answers/R4-S8 Trailing end-of-answer punctuation is ignored and inner punctuation is not
- **GIVEN** that the final run of `.`, `!`, `?` and `…` with the spaces before and between them is removed, and a logged-in student with an open lesson holding an English gap-fill item with the gaps ("cat"), ("etc.") and ("Mr. Smith")
- **WHEN** the student submits ["cat.", "etc", "Mr. Smith!"], ["cat!", "etc.", "mr. smith?"], ["cat?!", "etc…", "Mr. Smith…"], ["cat .", "etc", "Mr. Smith"], ["cat,", "etc", "Mr. Smith"], ["cat", "etc", "Mr Smith"] and [".", "etc", "Mr. Smith"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first four responses are 200 with the result "correct" and the last three are 200 with the result "wrong"

#### Scenario: answers/R4-S9 An accepted answer made only of punctuation or invisible characters stays answerable
- **GIVEN** a logged-in student with an open lesson holding an English gap-fill item "Hello___ Why___ Wait___ Space___ Name___" with the gaps ("!"), ("?"), ("\u2026"), ("\u00a0") and ("cat"), created directly (a lone NBSP, which the item validation accepts)
- **WHEN** the student submits ["!", "?", "\u2026", "\u00a0", "Cat."], ["?", "!", "\u2026", "\u00a0", "cat"], ["!", "?", "", "\u00a0", "cat"], ["!", "?", "\u2026", "\u200b", "cat"] and ["!", "?", "\u2026", "   ", "cat"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first response is 200 with the result "correct" and the other four are 200 with the result "wrong"

#### Scenario: answers/R4-S10 A decimal number is equal with a comma or a dot
- **GIVEN** that a token (a run without spaces) of an optional leading `-` or `+`, digits, one `,` or `.`, and digits is rewritten with `.`, and a logged-in student with an open lesson in a course with the instruction language "en" and no target language, holding a gap-fill item with the gaps ("0.5"), ("3,14"), ("pi is 2.72") and ("-0.5")
- **WHEN** the student submits ["0,5", "3.14", "pi is 2,72", "-0,5"], ["0.5", "3,14", "pi is 2.72", "\u22120,5"], ["0,6", "3.14", "pi is 2,72", "-0,5"] and ["0,5", "3.14", "pi is 2,72", "0,5"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first two responses are 200 with the result "correct" and the other two are 200 with the result "wrong" (a wrong digit, a missing sign)

#### Scenario: answers/R4-S11 In an English course a comma that looks like a thousands separator stays as written
- **GIVEN** the thousands guard (an optional sign, then one to three digits not starting with 0, a comma and exactly three digits stays as written; a token with two or more separators is never rewritten), and a logged-in student with an open lesson in a course with the instruction language "en" and no target language, holding a gap-fill item with the gaps ("1,000"), ("12,345,678"), ("0,500") and ("-1,000")
- **WHEN** the student submits ["1,000", "12,345,678", "0.500", "-1,000"], ["1.000", "12,345,678", "0,500", "-1,000"], ["1,000", "12.345.678", "0,500", "-1,000"], ["1000", "12,345,678", "0,5", "-1,000"] and ["1,000", "12,345,678", "0,500", "-1.000"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first response is 200 with the result "correct" and the other four are 200 with the result "wrong"

#### Scenario: answers/R4-S12 In a Russian course any comma between digits is a decimal separator
- **GIVEN** the rule `decimal-comma` of `ru`, which switches the thousands guard off, and a logged-in student "Анна Иванова" assigned to a course with the instruction language "ru" and no target language, with an open lesson holding a gap-fill item with the gaps ("9,807"), ("1,000") and ("-1,000")
- **WHEN** "Анна Иванова" submits ["9.807", "1.000", "-1.000"], ["9,807", "1,000", "-1,000"] and ["9.807", "1000", "-1.000"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first two responses are 200 with the result "correct" and the third is 200 with the result "wrong"

#### Scenario: answers/R4-S13 With two languages the thousands guard is off if either language has no guard
- **GIVEN** a logged-in student with an open lesson in a course with the instruction language "en" and the target language "ru", an open lesson in a course with the instruction language "ru" and the target language "en", and an open lesson in a course with the instruction language "en" and the target language "en", each holding a gap-fill item with the single gap ("9,807")
- **WHEN** the student submits ["9.807"] to each of the three items
- **THEN** the responses for the first two courses are 200 with the result "correct" and the response for the third course is 200 with the result "wrong"

#### Scenario: answers/R4-S14 A Russian item also ignores the stress mark
- **GIVEN** a logged-in student "Анна Иванова" assigned to a course with the instruction language "ru" and no target language, with an open lesson holding a gap-fill item with the gaps ("замок") and ("Всё")
- **WHEN** "Анна Иванова" submits ["за\u0301мок", "все"], ["замо\u0301к", "ВСЁ"] and ["замок", "Всё."], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** all three responses are 200 with the result "correct"

#### Scenario: answers/R4-S15 The Russian rules apply only to a course with Russian as a language
- **GIVEN** a logged-in student with an open lesson in a course with the instruction language "en" and no target language holding a gap-fill item with the gaps ("ёлка") and ("замок")
- **WHEN** the student submits ["елка", "замок"], ["ёлка", "за\u0301мок"] and ["ЁЛКА", "Замок"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first two responses are 200 with the result "wrong" and the third is 200 with the result "correct"

#### Scenario: answers/R4-S16 The rules of both course languages apply, whichever is the target
- **GIVEN** a logged-in student with an open lesson in a course with the instruction language "en" and the target language "ru" holding a gap-fill item with the gaps ("ёлка") and ("Tree"), and an open lesson in a course with the instruction language "ru" and the target language "en" holding a gap-fill item with the gaps ("замок") and ("Tree")
- **WHEN** the student submits ["ЕЛКА", "tree."] to the first item and ["за\u0301мок", "tree."] and ["замки", "tree."] to the second, restarting the second item (R15) between its two submits
- **THEN** the responses to the first item and to the first submit of the second item are 200 with the result "correct" and the response to ["замки", "tree."] is 200 with the result "wrong"

#### Scenario: answers/R4-S17 Look-alikes, compatibility forms, hyphens and contractions stay different
- **GIVEN** a logged-in student with an open lesson holding an English gap-fill item with the gaps ("cat"), ("well-known") and ("don't")
- **WHEN** the student submits ["\u0441at", "well-known", "don't"] (Cyrillic \u0441), ["\uff43\uff41\uff54", "well-known", "don't"] (full-width letters), ["cat", "well known", "don't"], ["cat", "well-known", "dont"] and ["Cat", "well-known", "don’t"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first four responses are 200 with the result "wrong" and the last is 200 with the result "correct"

#### Scenario: answers/R4-S18 Case folding is full: ß equals ss
- **GIVEN** that case is folded as upper-casing then lower-casing with the locale, and a logged-in student with an open lesson in a course with the instruction language "en" and no target language, holding a gap-fill item with the gaps ("Stra\u00dfe") and ("strasse")
- **WHEN** the student submits ["STRASSE", "Stra\u00dfe"], ["strasse.", "Stra\u00dfe"] and ["strase", "strasse"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first two responses are 200 with the result "correct" and the third is 200 with the result "wrong"

#### Scenario: answers/R4-S19 Equal accepted answers are allowed, and the answer and the payload are stored raw
- **GIVEN** a logged-in teacher who creates a gap-fill item with the single gap ("cat", "Cat", "cat.") through the item endpoint, and a student of that teacher with the item in an open lesson
- **WHEN** the teacher saves the item and the student submits ["  CAT. "] and then reads the results of the lesson
- **THEN** the item is saved with 201, the submit response is 200 with the result "correct", the stored answer is ["  CAT. "], and the results list shows the accepted answers ["cat", "Cat", "cat."] as saved

#### Scenario: answers/R4-S20 A stored result is not re-checked and a resubmit uses the normalisation
- **GIVEN** a stored answer ["CAT"] with the result `wrong` for a gap-fill item with the gap ("cat"), written before this change
- **WHEN** the student reads the results of the lesson and then submits ["CAT"] again
- **THEN** the results list shows the result `wrong` before the submit, and the submit response is 200 with the result "correct" and the stored result is `correct`

### Requirement: R5 Normalisation rules and the case-folding locale are configured per language
The system SHALL read per language code, under `teachdash.answers.normalisation.languages.<code>`, an optional `locale` and optional `rules` from `yo-fold` (ё, Ё to е), `strip-stress` (U+0301 removed) and `decimal-comma` (R4-S12). The check uses the union of the rules of both course languages in an order fixed in code, and the `locale` of the target language, else of the instruction language, else the root. A bad rule or locale stops the start. Shipped: `en`, and `ru` with all three rules.

#### Scenario: answers/R5-S1 The shipped configuration gives en no rules and ru three
- **GIVEN** the application started with the shipped configuration
- **WHEN** the bound normalisation settings are read
- **THEN** language `en` has the locale `en` and no rules, language `ru` has the locale `ru` and the rules `yo-fold`, `strip-stress` and `decimal-comma`, and no other language has an entry

#### Scenario: answers/R5-S2 An unknown rule name stops the start
- **GIVEN** the configuration `teachdash.answers.normalisation.languages.ru.rules=yo-fold,no-such-rule`
- **WHEN** the settings are bound at startup
- **THEN** the binding fails and a message in its cause chain names the key `teachdash.answers.normalisation.languages.ru.rules` and the rule "no-such-rule"

#### Scenario: answers/R5-S3 A malformed locale stops the start
- **GIVEN** the configuration `teachdash.answers.normalisation.languages.ru.locale=not a locale!`
- **WHEN** the settings are bound at startup
- **THEN** the binding fails and a message in its cause chain names the key `teachdash.answers.normalisation.languages.ru.locale`

#### Scenario: answers/R5-S4 A language with no entry gets the base rules only
- **GIVEN** the shipped configuration (no entry for `de`), and a logged-in student with an open lesson in a course with the instruction language "de" and no target language, holding a gap-fill item with the gaps ("елка") and ("Moskau")
- **WHEN** the student submits ["ЕЛКА", "moskau"] and ["ёлка", "moskau"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first response is 200 with the result "correct" and the second is 200 with the result "wrong"

#### Scenario: answers/R5-S5 A rule is added to a language by configuration only
- **GIVEN** that `yo-fold` makes ё and Ё equal е after the case step and `strip-stress` removes U+0301, and the configuration `teachdash.answers.normalisation.languages.en.rules=strip-stress,yo-fold`, and a logged-in student with an open lesson in a course with the instruction language "en" and no target language, holding a gap-fill item with the gap ("елка")
- **WHEN** the student submits ["ёлка"], ["Ёлка\u0301"] and ["ёлки"], each as a first answer: the student restarts the item (R15) before each next submit
- **THEN** the first two responses are 200 with the result "correct" and the third is 200 with the result "wrong"

#### Scenario: answers/R5-S6 The locale of the target language folds the case, else the locale of the instruction language
- **GIVEN** the configuration with the locale `tr` for `en` and the shipped locale `ru` for `ru`, and a logged-in student with an open lesson in a course with the instruction language "ru" and the target language "en" holding a gap-fill item with the gap ("\u0131s\u0131") (dotless \u0131), an open lesson in a course with the instruction language "ru" and no target language holding a gap-fill item with the gap ("\u0131s\u0131"), and an open lesson in a course with the instruction language "en" and the target language "de" (no entry for `de`) holding a gap-fill item with the gaps ("\u0131s\u0131") and ("Ada")
- **WHEN** the student submits ["isi"] to each of the first two items, and ["isi", "ada"] and ["\u0131s\u0131", "ada"] to the third, each as a first answer: the student restarts the third item (R15) before its second submit
- **THEN** the response for the course with the target language "en" is 200 with the result "wrong" (Turkish folding keeps \u0131 and i apart), the response for the course with no target language is 200 with the result "correct", and for the third item the response to ["isi", "ada"] is 200 with the result "wrong" (the target has no entry, so the locale of `en` applies) and the response to ["\u0131s\u0131", "ada"] is 200 with the result "correct"

#### Scenario: answers/R5-S7 With no locale configured the root locale folds the case, and an entry with rules and no locale gives its rules only
- **GIVEN** the configuration with the locale `tr` for `en` and for `fr` only the rule `yo-fold` (no locale), and a logged-in student with an open lesson in a course with the instruction language "de" and the target language "it" (no entry for either) holding a gap-fill item with the gap ("\u0131s\u0131"), and an open lesson in a course with the instruction language "en" and the target language "fr" holding a gap-fill item with the gaps ("елка") and ("\u0131s\u0131")
- **WHEN** the student submits ["isi"] to the first item, and ["ёлка", "\u0131s\u0131"] and ["елка", "isi"] to the second, restarting the second item (R15) between its two submits
- **THEN** the response to the first item is 200 with the result "correct" (the root locale), the first response to the second item is 200 with the result "correct" and the second is 200 with the result "wrong" (the rule of `fr` applies, the locale is the one of `en`)

### Requirement: R8 A student reads their own results of an open lesson, with the accepted answers of what they answered
`GET /api/student/courses/{courseId}/lessons/{lessonId}/answers` SHALL give 200 for an open lesson: per answered, not teacher-only item, in part and item order (`[]` if none): `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks`, `checkedAt`, `comment`, `commentedAt`, `previous`, `locked`, `attempts`, `maxAttempts`, `complete`, `units` (R31) only; accepted answers and marks per snapshot unit or `null`, hidden as R20. `no-store`. Not open: 404; 403, 401 first.

#### Scenario: answers/R8-S1 An English lesson gives the answered items in position order with the exact properties and all three results
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with the lesson "Greetings" open for her, holding the part "Warm-up" (position 1) with the gap-fill item "Cats" (position 1, gaps ("cat", "kitty") and ("mat", "rug")) and the voice-recording item with no title and no `text` (position 2), and the part "Practice" (position 2) with the photo-answer item "Photo of your room"; Anna has answered "Photo of your room" with one file, then the untitled voice item with one file, then "Cats" with ["cow", "rug"] and then "Cats" again with ["dog", "rug"], the injected clock advanced by a minute before each submit
- **WHEN** Anna reads the answers of "Greetings"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store` and three entries in the order "Cats", the untitled voice item, "Photo of your room", each with exactly the properties `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks`, `checkedAt`, `comment`, `commentedAt`, `previous`, `locked`, `attempts`, `maxAttempts`, `complete` and `units`, with `complete` true in all three, `units` null for the voice and the photo entry and two units for "Cats", and `checkedAt`, `comment`, `commentedAt`, `previous` and `maxAttempts` null and `locked` false in all three, `attempts` being 2 for "Cats" and 1 for the others; the first has the result `wrong`, the answer ["dog", "rug"], `itemChanged` false, `acceptedAnswers` [["cat", "kitty"], ["mat", "rug"]] and `marks` ["wrong", "correct"]; the second has the result `unchecked`, the answer `{mediaId}` of its file, `acceptedAnswers` null and `marks` null; the third has the result `unchecked`, the answer `{mediaIds}` of its file, `acceptedAnswers` null and `marks` null; `submittedAt` of "Photo of your room" and of the voice item equals the time of their submit, and that of "Cats" the time of its second submit, which is later than the first

#### Scenario: answers/R8-S2 A Russian lesson gives a correct result with the accepted answers in Cyrillic, and a move changes the order
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with a lesson open for her holding one part with the gap-fill items "Лес" (gaps ("ёлка") and ("Ёж", "ёж")) and "Дом" (gap ("кот")) in this order, answered with ["ёлка", "ёж"] and ["кот"], and teacher A then moves "Дом" before "Лес" in the same part
- **WHEN** "Анна Иванова" reads the answers of the lesson
- **THEN** the response is 200 with the entries "Дом" and "Лес" in this order, both with the result `correct` and `itemChanged` false, and `acceptedAnswers` [["кот"]] and [["ёлка"], ["Ёж", "ёж"]]

#### Scenario: answers/R8-S3 A lesson without answers and a lesson without parts give an empty list
- **GIVEN** a logged-in student assigned to a course with the lesson "Greetings" open for them, holding a gap-fill item the student has not answered, and the lesson "Food" open for them with no parts
- **WHEN** the student reads the answers of "Greetings" and of "Food"
- **THEN** both responses are 200 with an empty array

#### Scenario: answers/R8-S4 Only this student's answers of this lesson are listed
- **GIVEN** the students "Anna" and "Борис" of teacher A, both assigned to the course "English B1" with the lessons "Greetings" and "Food" open for both, each lesson holding one gap-fill item; Anna has answered both items and "Борис" has answered the item of "Greetings" with an answer other than Anna's
- **WHEN** Anna reads the answers of "Greetings" and of "Food", and "Борис" reads the answers of "Greetings" and of "Food"
- **THEN** Anna's responses each have one entry, of the item of that lesson, with her own answer; "Борис" gets one entry for "Greetings" with his own answer and an empty array for "Food"; no response holds an answer of the other student

#### Scenario: answers/R8-S5 An item the student has not answered has no entry and no accepted answers, and the lesson read and the submit response carry none
- **GIVEN** a logged-in student with an open lesson holding the gap-fill items "Cats" (gap ("cat")) and "Dogs" (gap ("dog")), who has answered "Cats" only
- **WHEN** the student reads the answers, reads the lesson, and submits ["cat"] to "Cats"
- **THEN** the answers have exactly one entry, for "Cats", with `acceptedAnswers` [["cat"]], and nothing for "Dogs", so "dog" is nowhere in the body; the lesson read has no `acceptedAnswers` and no `marks` property and no accepted answer of either item; the submit response has exactly `itemId`, `result`, `submittedAt`, `complete` and `units`

#### Scenario: answers/R8-S6 A type without a projection gives null, a gap-fill answer gives one array per gap, and a corrupt payload fails
- **GIVEN** an item type that overrides none of the accepted-answers hook, the marks hook and the auto-checked flag, the voice-recording, photo-answer, dropdown, test and true-false types, a gap-fill payload with the gaps ("cat", "kitty"), ("sat") and ("mat") with the answer ["kitty", "dog", "mat"] and an `en` course normalisation, and the gap-fill payloads with no segments, with a segment of an unknown type, with a gap whose `answers` is null and with a gap whose `answers` is empty
- **WHEN** the accepted-answers hook (payload and answer), the marks hook (payload, answer and context) and the auto-checked flag are read from the type with no overrides and from the gap-fill payloads, and the flag alone from the five named types
- **THEN** the first gives null, null and false; the flag is false for voice-recording and photo-answer and true for dropdown, test and true-false; the second gives [["cat", "kitty"], ["sat"], ["mat"]], strings only, in gap order, and none of the other payload properties, the marks ["correct", "wrong", "correct"] (the answers R4 match of each gap) and true; for each corrupt payload both hooks throw

#### Scenario: answers/R8-S7 After an edit the old accepted answers and itemChanged show for a correct and a wrong answer, and a resubmit shows the new ones
- **GIVEN** a logged-in student with an open lesson holding in one part the gap-fill items "Cats" (position 1, one gap ("cat")) and "Dogs" (position 2, one gap ("dog")), answered with ["cat"] (correct) and ["cow"] (wrong) at version 1; teacher A then edits "Cats" to version 2 with the title "Lions" and two gaps ("lion") and ("tiger"), and edits "Dogs" to version 2 with the gap ("wolf")
- **WHEN** the student reads the answers, then teacher A moves "Dogs" before "Lions" and the student reads again, then the clock is advanced, the student submits ["lion", "tiger"] to "Lions" and reads again
- **THEN** the first read has the entries "Cats" (result `correct`, answer ["cat"], `itemChanged` true, `acceptedAnswers` [["cat"]], one array although the item now has two gaps) and "Dogs" (result `wrong`, answer ["cow"], `itemChanged` true, `acceptedAnswers` [["dog"]]); the second read has the same two entries in the order "Dogs", "Cats" (a move does not change `itemChanged`); the third has "Lions" with the result `correct`, the answer ["lion", "tiger"], `itemChanged` false, `acceptedAnswers` [["lion"], ["tiger"]] and a `submittedAt` equal to the resubmit time, and "Dogs" unchanged; the entries have `marks` ["correct"] and ["wrong"] in the first and second reads (one mark although "Cats" now has two gaps), and ["correct", "correct"] and ["wrong"] in the third; no response before the resubmit contains "lion", "tiger" or "wolf"

#### Scenario: answers/R8-S8 A voice and a photo answer give their file ids, and the student reads the files by them
- **GIVEN** a logged-in student with an open lesson holding a voice-recording item with a `text` and a photo-answer item, with the student's answers linking one audio file and two photos, and the files' ids returned by the upload endpoint
- **WHEN** the student reads the answers and then reads each file by its id through `GET /api/media/{id}`
- **THEN** the voice entry has the answer `{mediaId}` with the id of the audio file, the photo entry has `{mediaIds}` with the ids of the two photos in the order given at submit, and the media reads are 200 with the uploaded bytes

#### Scenario: answers/R8-S9 A closed lesson is not found and shows no accepted answers, and a reopened lesson shows them again
- **GIVEN** a logged-in student with a lesson open for them holding a gap-fill item with the gap ("cat"), answered with ["dog"], and the teacher's lesson-access endpoints
- **WHEN** the teacher closes the lesson, the student reads the answers, the teacher opens the lesson again, and the student reads the answers
- **THEN** the first read is 404 `NOT_FOUND` with no `errors` property, a `Cache-Control` containing `no-store` and a body containing neither "cat", "dog" nor `marks`; the second read is 200 with one entry holding the answer ["dog"], the result `wrong` and `acceptedAnswers` [["cat"]]

#### Scenario: answers/R8-S10 A lesson that is not open for the student is one 404, whatever id is wrong
- **GIVEN** teacher A with the students "Anna" and "Вера" ("Вера" assigned to no course) and the courses "English B1" (Anna assigned; the lesson "Greetings" open for her, the lesson "Food" closed, each with an answered gap-fill item) and "English B2" (Anna assigned, the lesson "Travel" open for her with an answered item), and teacher B with a course "Грамматика" with the lesson "Глагол" open for their student "Борис"
- **WHEN** Anna reads the answers of "Food", of "Travel" through the course of "Greetings", of "Greetings" through the course of "English B2", of "Глагол" through B's course, of "Глагол" through A's course and of "Greetings" through B's course, of an unknown lesson id and of an unknown course id, and of the malformed ids "abc" and "123" in the lesson and the course places; and "Вера" reads the answers of "Greetings"; and "Борис" reads the answers of "Greetings" through A's course
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and a `Cache-Control` containing `no-store`, the bodies are equal to each other, and none contains a title or an answer

#### Scenario: answers/R8-S11 A removed student and the student of a deactivated teacher are not found
- **GIVEN** the students "Anna" of teacher A and "Вера" of teacher B, each assigned to a course with a lesson open for them and an answered item, and each with a valid session
- **WHEN** teacher A removes Anna from their students and the admin deactivates teacher B, and then each student reads the answers of their lesson
- **THEN** both responses are 404 `NOT_FOUND` with no `errors` property and no stored answer in the body

#### Scenario: answers/R8-S12 A teacher, an admin and a visitor are refused before the lookup
- **GIVEN** teacher A with a student assigned to a course with an open lesson holding an answered item, an admin, and a client with no session
- **WHEN** teacher A, the admin and the client read the answers of the lesson as a student, and teacher A reads an unknown lesson id
- **THEN** the responses of teacher A and of the admin are 403 `FORBIDDEN` and the response of the client is 401 `UNAUTHENTICATED`, and none contains a stored answer

#### Scenario: answers/R8-S13 No answer or accepted answer reaches the log, and any snapshot that cannot be projected is a 500 without it
- **GIVEN** a logged-in student with an open lesson holding a gap-fill item with the gap ("секретныйключ"), answered with ["секретныйответ"], a voice-recording item answered with a file, and a second answered gap-fill item, and the log output being captured; the stored data of the second item is then corrupted directly in the database, one corruption at a time: its snapshot gap has `answers` as the string "секретныйсбой", its `item_type` is the unregistered code "секретныйсбой", a snapshot without a payload, a gap with `answers` null, and a segment of the unknown type "секретныйсбой"; and the same snapshot without a payload on the voice-recording answer
- **WHEN** the student reads the answers of the lesson after each corruption, and then reads them again after the corrupted item is deleted
- **THEN** each first response is 500 `INTERNAL_ERROR` with no stored value in the body, and the last is 200 with the entries of the other items; the captured log output contains none of "секретныйключ", "секретныйответ" and "секретныйсбой", no snapshot text, no marks of the answered items and no exception message that quotes a value, and may contain the ids

#### Scenario: answers/R8-S14 The marks of a gap-fill answer follow the answers R4 match of each gap with the course normalisation, and a type without units has none
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with a lesson open for her holding the gap-fill item "Лес" (gaps ("ёлка") and ("Ёж", "ёж")) answered with ["Елка", "уж"], and a voice-recording item answered with a file
- **WHEN** "Анна Иванова" reads the answers of the lesson
- **THEN** the entry of "Лес" has the result `wrong`, `marks` ["correct", "wrong"] (the first gap matches through `yo-fold` and case folding) and `acceptedAnswers` [["ёлка"], ["Ёж", "ёж"]]; the entry of the voice item has `marks` null and `acceptedAnswers` null

#### Scenario: answers/R8-S15 A closed lesson gives no previous, and a reopened lesson gives it again
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" of teacher A, with a lesson open for her holding a voice-recording item answered, commented "Секретная правка" and answered again, and the teacher's lesson-access endpoints
- **WHEN** the teacher closes the lesson, the student reads the answers, the teacher opens the lesson again, and the student reads the answers
- **THEN** the first read is 404 `NOT_FOUND` with no `errors` property and a body containing neither "Секретная правка" nor `previous`; the second read is 200 with one entry whose `previous.comment` is "Секретная правка"

#### Scenario: answers/R8-S16 The entry says whether the item is locked by its homework
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with the lesson "Сказки" open for her holding six gap-fill items answered by her, "А" in a homework with the status `on review`, "Б" in one with `completed`, "В" with the state `done` and "Г" with the state `redo` in one with `returned`, "Д" in one with `new`, and "Е" in no homework (homework created directly)
- **WHEN** Анна reads the answers of "Сказки"
- **THEN** the response is 200 with six entries, each with `locked` a boolean, true for "А", "Б" and "В" and false for "Г", "Д" and "Е"

#### Scenario: answers/R8-S17 Answers of teacher-only items are left out and kept
- **GIVEN** a student with answers to two items of an open English lesson and to the only item of an open Russian lesson, one English item and the Russian item then hidden
- **WHEN** the student reads the answers of both lessons
- **THEN** the English read holds only the visible item's entry, the Russian read is 200 `[]` (not 404), and all three answer rows are still stored

### Requirement: R9 A teacher reads one own student's results of a lesson, with the item as answered
`GET /api/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}/answers` SHALL return 200 for an own course's lesson and an assigned student, open or closed: R8's array, teacher-only items included, entries as R8 without `locked`, nothing hidden (R20, R31), plus current `teacherOnly` and `item` `{type, title, payload}` from the snapshot. `no-store`. Any other course, student or lesson: one identical 404; student or admin 403; deactivated or no session 401; role first.

#### Scenario: answers/R9-S1 An English lesson gives the answered items with the exact properties, the item as answered and all three results
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, and the lesson "Greetings" holding the part "Warm-up" (position 1) with the gap-fill item "Cats" (gaps ("cat", "kitty") and ("mat", "rug")) and the voice-recording item with no title and no `text`, and the part "Practice" (position 2) with the photo-answer item "Photo of your room"; Anna has answered all three, "Cats" with ["kitty", "dog"], and the lesson is open for her
- **WHEN** teacher A reads Anna's answers of "Greetings"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store` and three entries in the order "Cats", the untitled voice item, "Photo of your room", each with exactly the properties `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks`, `checkedAt`, `comment`, `commentedAt`, `previous`, `attempts`, `maxAttempts`, `complete`, `units`, `teacherOnly` and `item`, `checkedAt`, `comment`, `commentedAt`, `previous` and `maxAttempts` being null and `attempts` 1 in all three; `item` has exactly `type`, `title` and `payload`; the first has the result `wrong`, the answer ["kitty", "dog"], `acceptedAnswers` [["cat", "kitty"], ["mat", "rug"]], `marks` ["correct", "wrong"], `item.type` "gap-fill", `item.title` "Cats" and a payload equal to the item payload with the accepted answers ("cat", "kitty") and ("mat", "rug"); the others have the result `unchecked`, `acceptedAnswers` null, `marks` null and the types "voice-recording" (with `item.title` present and null and a payload without `text`) and "photo-answer"
- **AND** `teacherOnly` is false in all three

#### Scenario: answers/R9-S2 A Russian lesson shows the item as answered after an edit, and the order follows the moves
- **GIVEN** teacher A with the course "Литература 9 класс" (instruction "ru", no target), the student "Анна Иванова" assigned to it, and a lesson holding in one part the gap-fill items "Лес" (gaps ("ёлка") and ("Ёж", "ёж")) and "Дом" (gap ("кот")) in this order, both answered by her with correct answers; teacher A then edits "Лес" to the title "Бор" and the gaps ("сосна") and ("ёж"), and moves "Дом" before "Бор" in the same part
- **WHEN** teacher A reads her answers of the lesson
- **THEN** the response is 200 with the entries "Дом" and then "Лес" in this order; "Дом" has `itemChanged` false and the item "Дом" with the gap ("кот"); "Лес" has `itemChanged` true, `item.title` "Лес" and the payload with the gaps ("ёлка") and ("Ёж", "ёж"), not "Бор" or "сосна"

#### Scenario: answers/R9-S3 A closed lesson is still read, and an open one gives the same entries
- **GIVEN** teacher A with a student assigned to a course, a lesson holding an answered gap-fill item, closed for the student, and the lesson-access endpoints
- **WHEN** teacher A reads the answers of the closed lesson, opens the lesson and reads again, and closes it and reads again
- **THEN** the three responses are 200 with the same one entry

#### Scenario: answers/R9-S4 A voice and a photo answer give their file ids, and the teacher reads the files by them
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson with a voice-recording item with a `text` and a photo-answer item, and the student's answers linking one audio file and two photos
- **WHEN** teacher A reads the student's answers of the lesson and then reads each file by its id through `GET /api/media/{id}`
- **THEN** the voice entry has the answer `{mediaId}` and the photo entry `{mediaIds}` with the ids of the files, and the media reads are 200 with the uploaded bytes

#### Scenario: answers/R9-S5 An empty list for no answers, and only this student's answers of this lesson
- **GIVEN** teacher A with the students "Anna" and "Борис" assigned to the course "English B1" with the lessons "Greetings" and "Food", each lesson holding one gap-fill item, and a lesson "Travel" with no parts; Anna has answered both items and "Борис" has answered the item of "Greetings"
- **WHEN** teacher A reads the answers of "Greetings" for Anna and for "Борис", of "Food" for "Борис" and of "Travel" for Anna
- **THEN** the first response has one entry with Anna's answer, the second one entry with the answer of "Борис", and the other two are 200 with an empty array

#### Scenario: answers/R9-S6 Another teacher's course, student and lesson, a lesson of another course and an unassigned student are one 404
- **GIVEN** teacher A with the students "Anna" and "Вера" ("Вера" assigned to the course "English B2" only) and the courses "English B1" (Anna assigned, the lesson "Greetings" with an answered item) and "English B2" (Anna and "Вера" assigned, the lesson "Travel" with an answered item), and teacher B with the course "Грамматика", the lesson "Глагол" and the student "Борис" assigned to it with an answered item
- **WHEN** teacher A reads Anna's answers of B's lesson through B's course, of B's lesson through A's course, of "Greetings" through B's course, and of "Travel" through the course "English B1"; reads the answers of "Борис" through B's course and B's lesson, through A's course and lesson and through B's course and A's lesson, of "Вера" for "Greetings", of an unknown student id, lesson id and course id, and with the malformed ids "abc" and "123" in each place; and teacher B reads "Борис" with A's lesson id
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and a `Cache-Control` containing `no-store`, the bodies are equal to each other, and none contains a title or an answer

#### Scenario: answers/R9-S7 A removed student is not found, and a deactivated teacher is unauthenticated
- **GIVEN** the teachers A and B, each with a student assigned to a course with a lesson and an answered item, and each with a valid session
- **WHEN** teacher A removes their student, the admin deactivates teacher B, and each teacher reads their student's answers of the lesson
- **THEN** the response of teacher A is 404 `NOT_FOUND` with no `errors` property and no stored answer, and the response of teacher B is 401 `UNAUTHENTICATED`

#### Scenario: answers/R9-S8 A student, an admin and a visitor are refused before the lookup
- **GIVEN** teacher A with a student assigned to a course with a lesson holding an answered item, an admin, and a client with no session
- **WHEN** the student, the admin and the client read the answers of the student's lesson through the teacher endpoint, and the student and the admin read an unknown lesson id
- **THEN** the responses of the student and the admin are 403 `FORBIDDEN` and the response of the client is 401 `UNAUTHENTICATED`, and none contains a stored answer

#### Scenario: answers/R9-S9 No answer reaches the log, and a snapshot that cannot be read is a 500 without it
- **GIVEN** teacher A with a student assigned to a course with a lesson open for them, holding a gap-fill item with the gap ("секретныйключ") answered with ["секретныйответ"] and a second answered item, and the log output being captured; the stored snapshot of the second item is then changed directly in the database, one change at a time: to `{}`, to one with a type and a payload but no `title` property, to one whose `title` is an array containing "секретныйсбой", to one whose `type` is a number, and to one whose `payload` is the string "секретныйсбой"
- **WHEN** teacher A reads the student's answers of the lesson after each change, and then reads them again after the second item is deleted
- **THEN** each first response is 500 `INTERNAL_ERROR` with no stored value in the body, and the last is 200 with one entry; the captured log output contains none of "секретныйключ", "секретныйответ" and "секретныйсбой", no snapshot text, no marks of the answered items and no exception message that quotes a value, and may contain the ids

#### Scenario: answers/R9-S10 The teacher reads previous with the item as answered, closed or open, and another teacher gets no previous
- **GIVEN** teacher A with the course "English B1", the student "Anna Smith" assigned to it and a lesson holding a gap-fill item answered by her, commented "Add the article" and answered again, closed for her, and teacher B with a student and a course
- **WHEN** teacher A reads Anna's answers of the lesson (closed), the lesson is opened and teacher A reads again, and teacher B reads Anna's answers through A's course and lesson ids
- **THEN** the first two reads are 200 with the same one entry, whose `previous` has `comment` "Add the article" and `result` null and whose `item` is the item as answered last; teacher B's response is 404 `NOT_FOUND` with no `errors` property and a body containing neither "Add the article" nor `previous`

#### Scenario: answers/R9-S11 The teacher reads and marks answers of hidden items
- **GIVEN** a student's answers to an English free-text item and a Russian free-text item of one lesson, the Russian item then hidden
- **WHEN** the teacher reads the lesson's answers, sets a verdict and a comment on the hidden item's answer (R10, R12), reads again, and resets it (R16)
- **THEN** both reads hold both entries, `teacherOnly` false and true, `itemChanged` false; the verdict and the comment are 204 and shown; the reset is 204 and deletes the answer

### Requirement: R17 A teacher reads one own assigned student's progress of a course
`GET /api/teacher/courses/{courseId}/students/{studentId}/progress` SHALL return 200 `{lessons, total}` for an own course and assigned student: all lessons in position order with `lessonId`, `title`, `position`, `open`, the counts `answerable`, `correct`, `wrong`, `unchecked` (results of complete answers, R32), `unanswered` over items not teacher-only; `total` sums. `no-store`. Any other course or student: one identical 404; student or admin 403; no session or deactivated 401; role first.

#### Scenario: answers/R17-S1 An English course gives the counts of every result kind, with the exact properties
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, and the lesson "Greetings" (position 1), open for her, holding the part "Warm-up" with the gap-fill items "Cats" and "Dogs", the free-text items "Essay" and "Letter" and the numeric item "Age", and the part "Notes" with a theory item; Anna has answered "Cats" correctly, "Dogs" wrongly, "Essay" (waiting for the teacher) and "Letter", which teacher A has then set to correct; "Age" and the theory item have no answer
- **WHEN** teacher A reads Anna's progress of "English B1"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store`, exactly the properties `lessons` and `total`, one lesson with exactly `lessonId`, `title`, `position`, `open`, `answerable`, `correct`, `wrong`, `unchecked` and `unanswered`, the values "Greetings", 1, true, 5, 2, 1, 1, 1, and a `total` with exactly `answerable`, `correct`, `wrong`, `unchecked` and `unanswered` of 5, 2, 1, 1, 1

#### Scenario: answers/R17-S2 A Russian course gives the Russian titles unchanged, in position order
- **GIVEN** teacher A with the course "Литература 9 класс" (instruction "ru", no target), the student "Анна Иванова" assigned to it, and the lessons "Лес" and "Дом" created in this order and then "Дом" moved to position 1, so that "Дом" has position 1 and "Лес" position 2, each holding one gap-fill item, "Дом" answered correctly and "Лес" not answered
- **WHEN** teacher A reads her progress of the course
- **THEN** the response is 200 with the lessons "Дом" (position 1, `answerable` 1, `correct` 1, `unanswered` 0) and then "Лес" (position 2, `answerable` 1, `correct` 0, `unanswered` 1) in this order with their titles unchanged, and a `total` of `answerable` 2, `correct` 1, `wrong` 0, `unchecked` 0, `unanswered` 1

#### Scenario: answers/R17-S3 An item that cannot be answered is not counted, and a lesson with none gives zeros
- **GIVEN** teacher A with a student assigned to a course with the lesson "Theory" holding a theory item and a link item, the lesson "Empty" with no parts, and the lesson "Quiz" holding a gap-fill item answered correctly and a theory item
- **WHEN** teacher A reads the student's progress of the course
- **THEN** the response is 200 with "Theory" and "Empty" each with `answerable`, `correct`, `wrong`, `unchecked` and `unanswered` all 0, "Quiz" with `answerable` 1, `correct` 1 and `unanswered` 0, and a `total` of 1, 1, 0, 0, 0

#### Scenario: answers/R17-S4 A closed lesson is listed with its counts and counted in the total
- **GIVEN** teacher A with a student assigned to a course with the lessons "Open one" and "Closed one", each holding a gap-fill item answered correctly by the student, "Open one" open for the student and "Closed one" closed (the student answered it while it was open)
- **WHEN** teacher A reads the student's progress of the course
- **THEN** the response is 200 with "Open one" with `open` true and "Closed one" with `open` false, each with `answerable` 1 and `correct` 1, and a `total` with `answerable` 2 and `correct` 2

#### Scenario: answers/R17-S5 A verdict moves an answer between the counts, and taking it back moves it back
- **GIVEN** teacher A with a student assigned to a course with a lesson open for the student holding the free-text items "Essay" and "Letter", both answered and waiting for a check
- **WHEN** teacher A reads the progress, sets the verdict wrong on "Essay" and reads again, then takes the verdict back and reads again
- **THEN** the first response has `unchecked` 2, `wrong` 0 and `unanswered` 0, the second `unchecked` 1 and `wrong` 1, and the third `unchecked` 2 and `wrong` 0, the lesson and the `total` agreeing each time

#### Scenario: answers/R17-S6 A stored result is not re-checked after an item edit, and a removed item is not counted
- **GIVEN** teacher A with a student assigned to a course with a lesson open for the student holding the gap-fill items "Cats" (gap ("cat")) and "Dogs", both answered correctly with the answer "cat" and "dog"; teacher A then edits "Cats" to the gap ("lion") and deletes "Dogs"
- **WHEN** teacher A reads the student's progress of the course
- **THEN** the lesson has `answerable` 1, `correct` 1, `wrong` 0, `unchecked` 0 and `unanswered` 0, equal to the `total`

#### Scenario: answers/R17-S7 Only this student's answers are counted, and a course with no lessons gives zeros
- **GIVEN** teacher A with the students "Anna" and "Борис" assigned to the course "English B1" with a lesson holding two gap-fill items, answered by "Борис" only (both correctly), and an assigned course "Empty course" with no lessons
- **WHEN** teacher A reads the progress of Anna and of "Борис" for "English B1" and of Anna for "Empty course"
- **THEN** the first response has `answerable` 2, `correct` 0 and `unanswered` 2, the second `answerable` 2, `correct` 2 and `unanswered` 0, and the third is 200 with `lessons` [] and a `total` of 0, 0, 0, 0, 0

#### Scenario: answers/R17-S8 Another teacher's course and student, an unassigned student and unknown ids are one 404
- **GIVEN** teacher A with the students "Anna" and "Вера" ("Вера" assigned to the course "English B2" only) and the courses "English B1" (Anna assigned) and "English B2" (Anna and "Вера" assigned), and teacher B with the course "Грамматика" and the student "Борис" assigned to it
- **WHEN** teacher A reads the progress of Anna through B's course, of "Борис" through B's course and through A's course, of "Вера" through "English B1", of an unknown student id and course id, and with the malformed ids "abc" and "123" in each place; and teacher B reads the progress of Anna through A's course
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and a `Cache-Control` containing `no-store`, the bodies are equal to each other, and none contains a title or a count

#### Scenario: answers/R17-S9 A removed student is not found, and a deactivated teacher is unauthenticated
- **GIVEN** the teachers A and B, each with a student assigned to a course, and each with a valid session
- **WHEN** teacher A removes their student, the admin deactivates teacher B, and each teacher reads their student's progress
- **THEN** the response of teacher A is 404 `NOT_FOUND` with no `errors` property and the response of teacher B is 401 `UNAUTHENTICATED`

#### Scenario: answers/R17-S10 A student, an admin and a visitor are refused before the lookup
- **GIVEN** teacher A with a student assigned to a course, an admin, and a client with no session
- **WHEN** the student, the admin and the client read the progress through the teacher endpoint, and the student and the admin read it for an unknown course id
- **THEN** the responses of the student and the admin are 403 `FORBIDDEN` and the response of the client is 401 `UNAUTHENTICATED`, and none contains a title or a count

#### Scenario: answers/R17-S11 Teacher-only items and their answers are not counted
- **GIVEN** an English course with a lesson with a correct, a wrong and an unanswered item, the correct and the unanswered one then hidden, and a Russian lesson whose only item is answered and hidden
- **WHEN** the teacher reads the progress
- **THEN** the first lesson has `answerable` 1, `wrong` 1 and the other counts 0; the second has five zeros, as a lesson with nothing to answer (R17-S3); `total` sums them

### Requirement: R18 A student reads own progress of an assigned course
`GET /api/student/courses/{courseId}/progress` SHALL return 200 `{lessons, total}` for the student's assigned course: every lesson in position order with `lessonId`, `title`, `position`, `open`; an open lesson also with the five counts of R17 (complete answers only, R32), a closed one without them; `total` sums the open lessons. `no-store`. An unknown, foreign or unassigned course, or a removed student: one identical 404; teacher or admin 403; no session 401; role check first.

#### Scenario: answers/R18-S1 An English course gives the counts of the open lessons and no counts for a closed one
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with the lesson "Greetings" (position 1) open for her, holding the gap-fill items "Cats" and "Dogs", the free-text item "Essay", the numeric item "Age" and a theory item, answered with "Cats" correct, "Dogs" wrong and "Essay" waiting for the teacher, and the lesson "Food" (position 2), closed for her and holding one gap-fill item
- **WHEN** Anna reads her progress of "English B1"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store`, exactly `lessons` and `total`; "Greetings" with exactly `lessonId`, `title`, `position`, `open`, `answerable`, `correct`, `wrong`, `unchecked` and `unanswered` of "Greetings", 1, true, 4, 1, 1, 1, 1; "Food" with exactly `lessonId`, `title`, `position` and `open` of "Food", 2 and false, and no count property; and a `total` of 4, 1, 1, 1, 1

#### Scenario: answers/R18-S2 A Russian course gives the Russian titles unchanged, in position order
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target), with the lessons "Лес" and "Дом" created in this order and then "Дом" moved to position 1, so that "Дом" has position 1 and "Лес" position 2, both open for her, each holding one gap-fill item, "Дом" answered wrongly and "Лес" not answered
- **WHEN** she reads her progress of the course
- **THEN** the response is 200 with "Дом" (position 1, `wrong` 1, `unanswered` 0) and then "Лес" (position 2, `wrong` 0, `unanswered` 1) in this order with their titles unchanged, and a `total` of `answerable` 2, `correct` 0, `wrong` 1, `unchecked` 0, `unanswered` 1

#### Scenario: answers/R18-S3 A lesson closed after the student answered it has no counts and is not in the total, and opening it brings them back
- **GIVEN** a logged-in student assigned to a course with the lessons "One" and "Two", each holding a gap-fill item answered correctly, both open for the student; teacher A then closes "Two"
- **WHEN** the student reads the progress, and again after teacher A opens "Two" again
- **THEN** the first response has "One" with `correct` 1, "Two" with `open` false and no count property, and a `total` with `answerable` 1 and `correct` 1; the second has both lessons open with `correct` 1 and a `total` with `answerable` 2 and `correct` 2

#### Scenario: answers/R18-S4 Zeros for a lesson with nothing to answer, and an empty list for a course with no lessons
- **GIVEN** a logged-in student assigned to the course "Theory course" with an open lesson holding only a theory item, and assigned to the course "Empty course" with no lessons
- **WHEN** the student reads the progress of each course
- **THEN** the first response is 200 with the lesson having `answerable`, `correct`, `wrong`, `unchecked` and `unanswered` all 0 and a `total` of zeros, and the second is 200 with `lessons` [] and a `total` of 0, 0, 0, 0, 0

#### Scenario: answers/R18-S5 Only the student's own answers are counted, and a stored result is not re-checked after an item edit
- **GIVEN** students "Anna" and "Борис" assigned to one course with an open lesson for both holding the gap-fill items "Cats" (gap ("cat")) and "Dogs", "Борис" having answered both correctly and Anna "Cats" correctly with "cat"; teacher A then edits "Cats" to the gap ("lion")
- **WHEN** Anna and "Борис" read their progress of the course
- **THEN** Anna has `answerable` 2, `correct` 1 and `unanswered` 1, "Борис" has `answerable` 2, `correct` 2 and `unanswered` 0

#### Scenario: answers/R18-S6 A foreign, unassigned, unassigned-later or unknown course is one 404
- **GIVEN** the student "Anna" of teacher A assigned to the course "English B1" and, until the unassign, to "English B2", a course "English B3" of teacher A she is not assigned to, the course "Грамматика" of teacher B with the student "Борис" assigned to it
- **WHEN** Anna reads the progress of "English B3", of "Грамматика", of an unknown course id and of the malformed ids "abc" and "123", teacher A unassigns her from "English B2" and she reads it, and the admin deactivates teacher A and she reads "English B1"
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and a `Cache-Control` containing `no-store`, the bodies are equal to each other, and none contains a title or a count

#### Scenario: answers/R18-S7 A teacher, an admin and a visitor are refused before the lookup
- **GIVEN** a student assigned to a course, a teacher, an admin, and a client with no session
- **WHEN** the teacher and the admin read the progress through the student endpoint, for the course and for an unknown course id, and the client reads it
- **THEN** the responses of the teacher and the admin are 403 `FORBIDDEN` and the response of the client is 401 `UNAUTHENTICATED`, and none contains a title or a count

#### Scenario: answers/R18-S8 A removed student is not found
- **GIVEN** the student "Anna" assigned to a course of teacher A with an open lesson holding an answered item, with a valid session
- **WHEN** teacher A removes Anna from their students and she reads her progress of the course
- **THEN** the response is 404 `NOT_FOUND` with no `errors` property and no title or count in the body

#### Scenario: answers/R18-S9 The student's counts leave teacher-only items out
- **GIVEN** a student with an open English lesson with an answered visible and an answered hidden item, and an open Russian lesson whose only item is hidden
- **WHEN** the student reads the progress of each course
- **THEN** the English lesson counts only the visible item, the Russian lesson has five zeros, and `total` sums them

### Requirement: R19 Attempts are counted per unit
`attempts` of an answer SHALL be the highest attempt count of its units (R31), at most 2147483647; a write where no unit has a count keeps it; an item not checked automatically counts every stored submit (1 on the first). No submit is refused for attempts. The current `maxAttempts` applies at each submit and read, except on a `redo` item of a `returned` current homework (`homework` R6). Deleting the answer resets all counts (limited items: R23).

#### Scenario: answers/R19-S1 Every stored submit is counted, also without a limit, and an edit keeps the count
- **GIVEN** a logged-in student with an open English lesson holding a gap-fill item (gap ("cat")) with no limit
- **WHEN** the student submits ["dog"], ["cow"], ["cat"] and ["hen"], reading the answers (R8) after each, then teacher A edits the item's payload and reads the results (R9), and the student submits a value once more
- **THEN** every submit is 200, the R8 entry has `attempts` 1, 2, 3 and 3 (the right gap takes no further check) with `maxAttempts` null, the R9 entry has `attempts` 3 after the edit, and after the last submit `attempts` is 1

#### Scenario: answers/R19-S2 A submit after the last attempt is refused and changes nothing
- **GIVEN** a Russian gap-fill item (gap ("кот")) with `maxAttempts` 2, answered wrong twice by a student, the second time with ["пёс"], the teacher's comment on the answer, and the student's and the teacher's streams open on an active session
- **WHEN** the student submits ["кот"], and then ["кит"]
- **THEN** both are 200 with the result `wrong` and the stored `submittedAt`, the row is unchanged (answer, result, `submitted_at`, `attempts` 2, comment and `previous_*`), and no stream receives `answer-saved` or `answer-updated`

#### Scenario: answers/R19-S3 With a limit a correct answer takes no further submit
- **GIVEN** English gap-fill items (gap ("cat", "kitty")) with a student: "One" with `maxAttempts` 5, "Two" with no limit
- **WHEN** the student submits "cat" to both, then "kitty" to both; teacher A then sets `maxAttempts` 10 on "Two" and the student submits "kitty" to it
- **THEN** every response is 200 with the result `correct`, and both rows keep the answer ["cat"] with `attempts` 1

#### Scenario: answers/R19-S4 The other refusals come before the attempt limit
- **GIVEN** a student whose answers have used up `maxAttempts` 1 on gap-fill items: one open, one in an `on review` homework, one then made teacher-only, one in a lesson then closed
- **WHEN** the student submits to the open item a body of 65537 bytes, then `{"answer": 5}`, then a valid answer other than the stored one, and submits such an answer to each of the other three; teacher A submits to the open item
- **THEN** the responses are 413 `FILE_TOO_LARGE`, 400 `VALIDATION_FAILED` and 200, then 409 `HOMEWORK_LOCKED`, 404 `NOT_FOUND` and 404 `NOT_FOUND`, and 403 `FORBIDDEN`; every row is unchanged

#### Scenario: answers/R19-S5 The current limit counts, not the one at the time of an answer
- **GIVEN** a gap-fill item with no limit, its one gap answered wrong twice by a student
- **WHEN** the student submits a new wrong answer after each of these: teacher A sets `maxAttempts` 2, raises it to 3, lowers it to 1, clears it
- **THEN** all four responses are 200, the first and the third change nothing, the second and the fourth are counted, and the row ends with `attempts` 4

#### Scenario: answers/R19-S6 Deleting the answer resets the count
- **GIVEN** a student with five gap-fill items, each in its own open lesson, the lesson of the fifth having a second part: the first two with no limit, each answered twice, the other three with `maxAttempts` 1, used up
- **WHEN** the student restarts the first item and the lesson of the second, teacher A resets the third item and the lesson of the fourth and moves the fifth to the second part, and the student submits a new answer to each; teacher A then moves the fifth to another open lesson and the student submits there
- **THEN** the first four submits are 200 with `attempts` 1, the fifth is 200 and unchanged after the move inside the lesson and 200 with `attempts` 1 after the move to another lesson

#### Scenario: answers/R19-S7 An item to redo in a returned homework takes submits until the homework is sent again
- **GIVEN** a `returned` homework of a student with two Russian gap-fill items in the state `redo`, answered through the endpoint before the return: "Раз" with `maxAttempts` 1, wrong and used up, "Два" with `maxAttempts` 3, correct; and a third, "Три", in `redo` with `maxAttempts` 3 and one wrong answer
- **WHEN** the student reads the answers (R8) and the homework, submits two new wrong answers to "Раз" and two new answers to "Два", sends the item `DELETE` for "Раз" and submits two more wrong answers to it, then sends the homework and submits to both
- **THEN** the first four submits are 200, "Раз" counting 2 and 3 and "Два" staying at 1 with its right value kept; the `DELETE` is 409 `RESTART_NOT_ALLOWED` and changes nothing, the two submits after it are 200 with `attempts` 4 and 5, and after the send both are 409 `HOMEWORK_LOCKED`; in both reads before the submits "Раз" and "Три" have `acceptedAnswers` and `marks` null

#### Scenario: answers/R19-S8 Only a redo item of a returned current homework is exempt
- **GIVEN** used-up wrong answers to gap-fill items with `maxAttempts` 1: "A" with the state `redo` in an `on review` homework, "B" with `todo` in a `returned` one, "C" in a `new` one, "D" with `redo` in an older `returned` homework and also in a newer `new` one, "E" in a `completed` one
- **WHEN** the student submits a new answer to each
- **THEN** "A" and "E" are 409 `HOMEWORK_LOCKED`, "B", "C" and "D" are 200 and check nothing, and no row changes

#### Scenario: answers/R19-S9 Two submits at once cannot both take the last attempt
- **GIVEN** a one-gap gap-fill item: in one run with `maxAttempts` 3, a wrong answer and the gap's count 2, the test holding that answer row `FOR UPDATE`; in another with `maxAttempts` 1 and no answer, the test holding the `answers` table in `SHARE ROW EXCLUSIVE` mode
- **WHEN** the student sends two submits with different wrong answers, neither of them stored, the test sees both waiting and releases
- **THEN** in each run both responses are 200 with the same `submittedAt`, only one of the two values is stored, and `attempts` is 3 in the first run and 1 in the second

#### Scenario: answers/R19-S10 A limit change and a submit are ordered
- **GIVEN** a one-gap gap-fill item with a stored wrong answer with `attempts` 1 and the gap's count 1, and a submit of another wrong answer
- **WHEN** (submit first) the test holds the `answers` table in `SHARE ROW EXCLUSIVE` mode, the submit waits, then teacher A sends the `PUT` with 1, or for an item with `maxAttempts` 3 the `DELETE`; (change first) the test holds the item row `FOR UPDATE`, teacher A sends the `PUT` with 1, or for an item with `maxAttempts` 1 the `DELETE`, then the submit is sent; and the lock is released
- **THEN** with the submit first the teacher's request waits for it, both are 200 and the value is stored; with the change first the submit after the `PUT` is 200 and changes nothing, and after the `DELETE` it is stored with `attempts` 2

#### Scenario: answers/R19-S11 A submit and a restart at once are ordered
- **GIVEN** a gap-fill item with `maxAttempts` 1 and a used-up answer, and a second with no limit and `attempts` 1
- **WHEN** the test deletes the first row in an open transaction, the submit waits and the test commits; then, the test holding the second row `FOR UPDATE`, a submit and then the item restart wait, and the row is released
- **THEN** the first submit is 200 with `attempts` 1; in the second case the submit is 200, the restart 204 and no row is left

#### Scenario: answers/R19-S12 A submit waits for a return of the homework and then has the redo exemption
- **GIVEN** an `on review` homework with a gap-fill item in the state `todo`, its `maxAttempts` 1 used up by a wrong answer with the gap's count 1, and the test holding the homework row `FOR UPDATE`
- **WHEN** teacher A returns the homework, the test sees the return waiting, the student submits, the test sees the submit waiting and releases
- **THEN** the return is 204 and the submit of a new wrong value is 200 with `attempts` 2

#### Scenario: answers/R19-S13 A verdict and a comment do not touch the count
- **GIVEN** a used-up wrong answer to a gap-fill item with `maxAttempts` 1
- **WHEN** teacher A sends a verdict, puts and removes a comment, and the student submits another answer
- **THEN** the verdict is 409 `ANSWER_AUTO_CHECKED`, the comment calls are 204, `attempts` stays 1 and the submit is 200 and changes nothing

#### Scenario: answers/R19-S14 The count stops at the largest integer
- **GIVEN** a one-gap gap-fill item with no limit and a stored wrong answer whose `attempts` and gap count are set to 2147483646 directly in the database
- **WHEN** the student submits two different wrong answers, neither of them stored
- **THEN** both are 200 and `attempts` is 2147483647 after each

### Requirement: R20 The accepted answers of a limited item are shown only after a correct answer or the last attempt
With `maxAttempts`, student entries (R8, `homework` R4) and submits SHALL give a unit's `acceptedAnswers` only once it is finished (R31), the entry's `acceptedAnswers` and `marks` only once all are, else `null`, by the current limit; an old row keeps the old rule, a not-`correct` `redo` one hides both. The teacher (R9, `homework` R7) always gets them; without a limit all are given. No other student or share response carries them. Entries carry `attempts` and the current `maxAttempts`.

#### Scenario: answers/R20-S1 While attempts are left no response or event of the student carries the accepted answers or marks
- **GIVEN** a student with an open English lesson holding a true-false item with `allowNotStated` and one statement whose right answer is "not-stated", and an open Russian lesson holding a gap-fill item (gap ("ёлка")), both with `maxAttempts` 3, each item in a `new` homework of its course, and the student's stream open on an active session on the English lesson
- **WHEN** the student submits a wrong answer to each (neither holding "not-stated" or "ёлка"), reads the answers and the lessons of both, the homeworks and the progress of both courses, and teacher A puts a comment on each answer
- **THEN** the submit responses have exactly `itemId`, `result`, `submittedAt`, `complete` and `units`, every unit's `acceptedAnswers` null, and neither body contains the accepted answer anywhere (no "not-stated" in the English one, no "ёлка" in the Russian one); every R8 entry and homework `answer` has `acceptedAnswers` null, `marks` null, the same in each unit's `acceptedAnswers`, `attempts` 1 and `maxAttempts` 3; no lesson, homework item or progress response has an `acceptedAnswers` or `marks` value, the Russian ones not "ёлка"; and every `answer-updated` event holds only `itemId`

#### Scenario: answers/R20-S2 A correct answer or the last attempt shows them, and an item without a limit shows them as before
- **GIVEN** a student with a true-false item and a Russian gap-fill item with `maxAttempts` 2, another of each, also with `maxAttempts` 2, answered correctly at the first attempt, a wrong answer to an item with no limit, and a homework holding them all
- **WHEN** the student answers each of the first two wrong twice, with two different answers (the true / false statement is used up after the first), and reads the answers and the homework; then the homework, holding also a limited gap-fill item answered wrong once, is set `completed` directly and the student reads again
- **THEN** every entry of the used-up, the correct and the unlimited items has `acceptedAnswers` and `marks` as the snapshot gives them, equal in both reads, the correct ones with `attempts` 1 and `maxAttempts` 2; the item with attempts left has both null, also in the `completed` homework

#### Scenario: answers/R20-S3 The current limit decides at every read
- **GIVEN** a Russian gap-fill item with a wrong answer with `attempts` 2 and `maxAttempts` 3
- **WHEN** the student reads the answers after each of these: nothing; teacher A sets 2; sets 4; clears the limit; sets 5 and edits the payload; sets 2
- **THEN** `acceptedAnswers` and `marks` are null, given, null, given, null and given, the last with the accepted answers of the snapshot and `itemChanged` true; `attempts` stays 2 and `maxAttempts` is 3, 2, 4, null, 5 and 2

#### Scenario: answers/R20-S4 The teacher always sees the answer in full
- **GIVEN** a student's wrong answer with `attempts` 1 to an item with `maxAttempts` 3, and an answered voice-recording item, both in a homework
- **WHEN** teacher A reads the results (R9) and the homework (R7)
- **THEN** the limited item's entry has `acceptedAnswers` and `marks` given, `attempts` 1 and `maxAttempts` 3; the voice entry has `attempts` 1 and `maxAttempts` null; both reads give the same entries

### Requirement: R21 The teacher's last review is kept as previous when the student submits again
A submit that writes (R31) over an answer with a verdict of the teacher (`checked_at` set) or a comment SHALL keep that review as `previous` in the same row, in the same statement as the overwrite: the verdict part, the comment part (null where absent) and the overwritten `submitted_at`. Over an answer with neither, `previous` stays as it is. The system's own result is never kept. The verdict and comment endpoints never change `previous`.

#### Scenario: answers/R21-S1 A verdict only is kept, and the comment parts are null
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with a lesson open for her holding a voice-recording item answered with a file at the injected clock time T1, and the teacher's verdict `wrong` set on it at T1 plus one minute, with no comment
- **WHEN** the clock is advanced by one more minute and Anna submits a new file
- **THEN** the response is 200 and the row has the result `unchecked`, `checked_at`, `comment_text` and `commented_at` null, `previous_result` `wrong`, `previous_checked_at` equal to the verdict time and `previous_submitted_at` equal to T1 at millisecond precision, and `previous_comment` and `previous_commented_at` null

#### Scenario: answers/R21-S2 A comment only is kept, and the verdict parts are null
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with a lesson open for her holding a photo-answer item answered with a photo at T1, and the comment "Перепиши ещё раз, ёлка" set on it at T1 plus one minute, with no verdict
- **WHEN** the clock is advanced by one more minute and "Анна Иванова" submits another photo
- **THEN** the response is 200 and the row has `previous_comment` "Перепиши ещё раз, ёлка" exactly, `previous_commented_at` equal to the comment time, `previous_submitted_at` equal to T1, and `previous_result` and `previous_checked_at` null; `comment_text`, `commented_at` and `checked_at` are null

#### Scenario: answers/R21-S3 An auto-checked answer with a comment keeps the comment, and the system's result is never kept
- **GIVEN** a logged-in student with a lesson open for them holding a gap-fill item with one gap accepting "cat", in the state `redo` in a `returned` homework, answered with ["cat"] (the result `correct`, `checked_at` null) at T1, and a comment "Good" set on it, and a second gap-fill item answered with ["dog"] (the result `wrong`) with no comment
- **WHEN** the student submits ["bird"] to the first item and ["bird"] to the second
- **THEN** the first row has `previous_comment` "Good", `previous_commented_at` equal to the comment time, `previous_submitted_at` equal to T1, and `previous_result` and `previous_checked_at` null although the old result was `correct`; the second row has all five `previous_*` columns null

#### Scenario: answers/R21-S4 A verdict and a comment are both kept
- **GIVEN** a logged-in student with a lesson open for them holding a voice-recording item answered with a file at T1, the verdict `correct` set at T1 plus one minute and the comment "Nice" set at T1 plus two minutes
- **WHEN** the clock is advanced by one more minute and the student submits a new file
- **THEN** the row has `previous_result` `correct`, `previous_checked_at` equal to the verdict time, `previous_comment` "Nice", `previous_commented_at` equal to the comment time and `previous_submitted_at` equal to T1, and the current review columns (`checked_at`, `comment_text`, `commented_at`) null with the result `unchecked`

#### Scenario: answers/R21-S5 A second resubmit before any new review keeps the first previous
- **GIVEN** a logged-in student with a lesson open for them holding a voice-recording item, answered at T1, reviewed (the verdict `wrong` and the comment "Again") and then answered again at T2, so that `previous_*` hold that review and `previous_submitted_at` equals T1, with no new review
- **WHEN** the clock is advanced and the student submits a third time at T3, and then a fourth time at T4
- **THEN** after each submit the five `previous_*` columns are still the first review, with `previous_submitted_at` equal to T1, and the row holds the answer and `submitted_at` of the latest submit

#### Scenario: answers/R21-S6 A new review replaces previous on the next resubmit, and a verdict-only review wipes an older kept comment
- **GIVEN** a logged-in student with a lesson open for them holding a voice-recording item, with the review R1 (the verdict `wrong` and the comment "First") kept as `previous` after a resubmit at T2, and then the teacher's verdict `correct` set on the answer submitted at T2, with no comment
- **WHEN** the clock is advanced and the student submits again at T3
- **THEN** `previous_result` is `correct`, `previous_checked_at` is the second verdict time, `previous_comment` and `previous_commented_at` are null (the comment "First" is gone), and `previous_submitted_at` equals T2

#### Scenario: answers/R21-S7 A verdict taken back before the resubmit leaves no verdict part, and a row with nothing left changes nothing
- **GIVEN** a logged-in student with a lesson open for them holding two voice-recording items, "Hello" and "Bye", each answered at T1 with the verdict `correct` set; the comment "Keep" is set on "Hello" only, and the teacher then takes both verdicts back with `DELETE .../answer/verdict`; "Bye" had been answered once before at T0 with the verdict `wrong`, so it holds a kept `previous_*` (`previous_result` `wrong`, `previous_submitted_at` T0) from that earlier loop, and "Hello" has none
- **WHEN** the student submits to "Hello" and to "Bye"
- **THEN** "Hello" has `previous_comment` "Keep" with its time and `previous_submitted_at` equal to T1, and `previous_result` and `previous_checked_at` null; "Bye" has the five `previous_*` unchanged (`previous_result` `wrong`, `previous_submitted_at` T0)

#### Scenario: answers/R21-S8 A verdict racing a submit, and a comment racing a submit, each end with one outcome and never a 500
- **GIVEN** a logged-in student with a lesson open for them holding a voice-recording item answered at T1 with no review (a second such answered item for the comment case), and the test holding its own database transactions (no production hook)
- **WHEN** in the first case the test holds an uncommitted write of the verdict `wrong` on the row, sends the submit, waits until `pg_blocking_pids` shows the submit waiting (no sleep), commits the verdict and waits for the submit; in the second case, on a fresh answered row with no review, the same with an uncommitted comment write "Keep" in place of the verdict; in the third case the submit completes first and then the teacher sends the verdict `PUT` with the `submittedAt` read before the submit
- **THEN** in the first case the submit is 200 and the row has the new answer, no current verdict and `previous_result` `wrong` with `previous_submitted_at` equal to T1; in the second case the submit is 200 and the row has the new answer, no current comment, `previous_comment` "Keep" with its time, `previous_result` null and `previous_submitted_at` equal to T1; in the third case the verdict is 409 `ANSWER_CHANGED`, the row has no current verdict and its `previous_*` are unchanged; no response is 500

#### Scenario: answers/R21-S9 The verdict and comment endpoints never change previous
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item answered at T2 with `previous_*` set from a review of the answer of T1
- **WHEN** teacher A sends the verdict `PUT` (`correct`, then `wrong`), the comment `PUT` (twice, the second with another text), the comment `DELETE` and the verdict `DELETE`, each with the `submittedAt` of T2
- **THEN** every response is 2xx as for R10 and R12 and after each the five `previous_*` columns equal what they were before the first request

#### Scenario: answers/R21-S10 A restart and a reset delete the row with its previous
- **GIVEN** a logged-in student and their teacher A, a lesson open for the student holding two voice-recording items "Hello" and "Bye", both answered with a kept `previous_*` (and a third answered item of another student with `previous_*` set)
- **WHEN** the student restarts "Hello" (R15), and then teacher A resets the lesson of the student (R16)
- **THEN** after the restart no row exists for "Hello" and "Bye" is unchanged, after the reset no row of the student exists in the lesson, so no `previous_*` is left; a new submit to "Hello" writes a row with all five `previous_*` null; the other student's row is unchanged

#### Scenario: answers/R21-S11 An item edit does not touch previous
- **GIVEN** a logged-in student with a lesson open for them holding a gap-fill item at version 1 answered with ["cat"], a comment kept as `previous_*` after a resubmit, and teacher A
- **WHEN** teacher A edits the item to version 2 with a new title and another gap
- **THEN** the row is unchanged with the same five `previous_*` values and the answer, the snapshot and the item version 1 as before

#### Scenario: answers/R21-S12 The table refuses a result outside correct and wrong, an unpaired verdict or comment part, and a submitted time without a review
- **GIVEN** a row (Anna, I1, C1) stored by the test directly with all five `previous_*` null, and a row stored with a valid full `previous_*` set
- **WHEN** the test updates, directly in the database, each of these on its own: on the all-null row `previous_result` "unchecked" (with `previous_checked_at` set), `previous_result` "maybe" with `previous_checked_at` set, `previous_result` `correct` with `previous_checked_at` null, `previous_checked_at` set with `previous_result` null, `previous_comment` set with `previous_commented_at` null, `previous_commented_at` set with `previous_comment` null, and `previous_submitted_at` set with the four others null; on the full row `previous_submitted_at` null with `previous_comment` and `previous_commented_at` set
- **THEN** all eight updates are refused by the database and both rows are unchanged; an update that sets only the comment pair and `previous_submitted_at`, or only the verdict pair and `previous_submitted_at`, is accepted

### Requirement: R24 A value equal to the stored one is not counted
On automatically checked items a unit sent equal to its stored value SHALL NOT be checked or counted: text and indexes exactly, `test` options as a set, a sort word by column. One not right that is right by the rules of now becomes right, no attempt. A submit writes if a unit changed, if all are right and the stored `result` is not `correct` (only upward, to `correct`), or on a `redo` item; else 200 with the stored `result` and `submittedAt`, no `previous` or event. `HOMEWORK_LOCKED` is first.

#### Scenario: answers/R24-S1 A repeat of a wrong and of a correct answer writes nothing
- **GIVEN** a student with English and Russian gap-fill items, limited (`maxAttempts` 3) and unlimited, each answered once, wrong or correct, one with a teacher's comment and `previous`, and the clock then advanced by one minute
- **WHEN** the student submits the stored answer to each again
- **THEN** every response is 200 with exactly `itemId`, the stored `result`, the stored `submittedAt`, `complete` and `units`, and every row is unchanged (`attempts`, `submittedAt`, comment and `previous` included)

#### Scenario: answers/R24-S2 A repeat on the last attempt is not refused
- **GIVEN** a wrong answer with `attempts` 3 and the gap's count 3 to a one-gap gap-fill item with `maxAttempts` 3
- **WHEN** the student submits the stored answer, then another one
- **THEN** both responses are 200 with the result `wrong`, and the row is unchanged

#### Scenario: answers/R24-S3 A new item version makes the same answer a new submit
- **GIVEN** stored answers of a student to one-gap gap-fill items with `maxAttempts` 3: a wrong one with `attempts` 2, and a correct one
- **WHEN** teacher A saves both items with a new title only, the clock is advanced and the student submits the stored answers; then teacher A changes the payload of both and the student submits them again
- **THEN** the first two responses are 200 and both rows are unchanged; the second two are 200, each row has the new item version, a new `submittedAt` and `attempts` 1

#### Scenario: answers/R24-S4 On a redo item the same answer is counted
- **GIVEN** a `returned` homework with a gap-fill item in the state `redo` with `maxAttempts` 3 and one with no limit, each answered once and wrong, with a teacher's comment
- **WHEN** the clock is advanced and the student submits the stored answers
- **THEN** both are 200, each row keeps `attempts` 1 and has a new `submittedAt` and the comment moved to `previous`

#### Scenario: answers/R24-S5 A stored result that the check no longer gives is stored again, and correct stays correct
- **GIVEN** answers to gap-fill items with `maxAttempts` 3, written directly with `attempts` 1 and no unit state: `wrong` for an answer that is right, `unchecked` for another right one, and `correct` for an answer that is wrong
- **WHEN** the student submits each stored answer again
- **THEN** the first two are 200 `correct`, stored as `correct` with `attempts` 1; the third is 200 `correct` and its row is unchanged

#### Scenario: answers/R24-S6 An item that is not checked automatically counts every submit
- **GIVEN** a free-text item and an unchecked `test` item, each answered once
- **WHEN** the clock is advanced and the student submits the same answers
- **THEN** both are 200, each row has `attempts` 2 and the new `submittedAt`

#### Scenario: answers/R24-S7 The earlier refusals come before the repeat
- **GIVEN** stored answers to gap-fill items: one in an `on review` homework, one then made teacher-only, one in a lesson then closed
- **WHEN** the student submits the stored answer to each
- **THEN** the responses are 409 `HOMEWORK_LOCKED`, 404 `NOT_FOUND` and 404 `NOT_FOUND`, and every row is unchanged

#### Scenario: answers/R24-S8 A repeat does not show the accepted answers while attempts are left
- **GIVEN** a Russian gap-fill item (gap ("ёлка")) with `maxAttempts` 3 and a wrong answer of a student, in a `new` homework
- **WHEN** the student submits the stored answer and reads the answers and the homework
- **THEN** the submit response has exactly `itemId`, `result`, `submittedAt`, `complete` and `units` with no accepted answer, both reads have `acceptedAnswers` and `marks` null and `attempts` 1, and no body holds "ёлка"

#### Scenario: answers/R24-S9 Two equal submits at once are counted once
- **GIVEN** a gap-fill item with no answer and `maxAttempts` 1, a second with a wrong answer with `attempts` 2 of 3, and a third with no limit and a wrong answer with `attempts` 1, each with that count on its one gap, the test holding the `answers` table or the answer row so that both submits of an item wait
- **WHEN** for each item the student sends the same new answer twice and the test releases the lock
- **THEN** both responses of each item are 200 with the same `result` and `submittedAt`, and the rows have `attempts` 1, 3 and 2

#### Scenario: answers/R24-S10 An equal and a different submit at once are applied one after the other
- **GIVEN** a one-gap gap-fill item with no limit and a stored answer ["x"] with `attempts` 1 and the gap's count 1, the test holding the row `FOR UPDATE`
- **WHEN** in one run a submit of ["x"] waits and then a submit of ["y"], in a second run in the other order, and the row is released
- **THEN** all responses are 200; in the first run the row holds ["y"] with `attempts` 2, in the second ["x"] with `attempts` 3

#### Scenario: answers/R24-S11 A repeat and the send of the homework are ordered
- **GIVEN** two `new` homeworks, each with a limited gap-fill item with a stored answer, the test holding a lock so that both requests queue
- **WHEN** a submit of the stored answer and the send of the homework are issued, for one homework with the submit first and for the other with the send first, and the lock is released
- **THEN** both sends are 204; the submit that went first is 200 with the stored `submittedAt`, the other is 409 `HOMEWORK_LOCKED`; both rows are unchanged

#### Scenario: answers/R24-S12 A repeat and a teacher reset are ordered
- **GIVEN** two used-up answers to gap-fill items with `maxAttempts` 1
- **WHEN** a submit of the stored answer and the teacher's item reset run at once, ordered by locks of the test, with the reset first for one item and the submit first for the other
- **THEN** both resets are 204 and both submits 200; where the reset was first the item has one row with `attempts` 1, where the submit was first it has none

#### Scenario: answers/R24-S13 A repeat and an edit of the item are ordered
- **GIVEN** two gap-fill items with no limit, each with a stored answer, the test holding each item row `FOR UPDATE`
- **WHEN** for one item an edit of the payload waits and then a submit of the stored answer, for the other the submit and then the edit, and the rows are released
- **THEN** all requests are 200; with the edit first the row is written anew with `attempts` 1 and the new item version; with the submit first the row is unchanged
