# Spec Delta

## MODIFIED Requirements

### Requirement: R4 A student answers a test item with the selected option indexes per question and is checked per question
The type `test` SHALL be answerable, and auto-checked unless unchecked (R5), through answers R2 with `{answer: [[int]|null]}`: per question the 0-based indexes selected, `[]` or `null` if none. Unless unchecked, `null` (accepted) is `wrong`, and a question is `correct` iff the selected set equals its `correct` options. An index is a JSON integer in `int` range, else `INVALID_TYPE`; out of range, a repeat, or two without `multiple` true is `INVALID_FORMAT`. One error per question (R2-S9).

#### Scenario: item-test/R4-S1 A fully correct answer is correct in any index order, and the student reads its marks and accepted answers
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with a lesson open for her holding the test item "Quiz" with the questions "Pick the fruits." (`multiple` true; "apple" correct, "pear" correct, "bread"), "Capital of France?" (no `multiple`; "Paris" correct, "Rome", "Oslo") and "What do you think?" (no correct option; "Yes", "No")
- **WHEN** Anna submits `{"answer": [[1, 0], [0], []]}` and then reads the answers of the lesson
- **THEN** the submit is 200 with exactly the properties `itemId`, `result`, `submittedAt`, `complete` and `units` and the result "correct"; the read has one entry with exactly the properties of an entry of answers R8, among them `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers` and `marks`: the result `correct`, the answer [[1, 0], [0], []], `itemChanged` false, `marks` ["correct", "correct", "correct"] and `acceptedAnswers` [["apple", "pear"], ["Paris"], []]

#### Scenario: item-test/R4-S2 A missing, an extra or a wrong option makes the question wrong, in Russian, and a resubmit is checked again
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with a lesson open for her holding the test item "Лес" with the questions "Кто живёт в лесу?" (`multiple` true; "ёж" correct, "лиса" correct, "стол") and "Что растёт?" (no `multiple`; "дом", "ёлка" correct)
- **WHEN** "Анна Иванова" submits `{"answer": [[0], [0]]}`, `{"answer": [[0, 1, 2], [0]]}` and `{"answer": [[0, 1], [0]]}` and reads the answers, then submits `{"answer": [[1, 0], [1]]}` and reads again
- **THEN** the four submits are 200 with the results `wrong`, `wrong`, `wrong` and `correct`; the first read has one entry with the result `wrong`, the answer [[0, 1], [0]], `marks` ["correct", "wrong"] and `acceptedAnswers` [["ёж", "лиса"], ["ёлка"]]; the second read has the result `correct`, `marks` ["correct", "correct"] and a later `submittedAt`

#### Scenario: item-test/R4-S3 An unanswered question is wrong, as a null element and as an empty list
- **GIVEN** a logged-in student with an open lesson holding a test item with two questions, each with option 0 correct and option 1 wrong
- **WHEN** the student submits `{"answer": [null, [0]]}` and reads the answers, then submits `{"answer": [[], [0]]}` and reads again, then submits `{"answer": [[0], [0]]}`
- **THEN** all three responses are 200 with the results `wrong`, `wrong` and `correct`; the first read has the answer [null, [0]] and `marks` ["wrong", "correct"], the second the answer [null, [0]] still (`[]` is empty where a question has a right option) and `marks` ["wrong", "correct"]

#### Scenario: item-test/R4-S4 A question with no correct option is correct exactly when nothing is selected
- **GIVEN** a logged-in student with an open lesson holding a test item with the questions "Pick the fruits." (`multiple` true; "apple" correct, "pear" correct, "bread") and "What do you think?" (no correct option; "Yes", "No")
- **WHEN** the student submits `{"answer": [[0, 1], [1]]}`, `{"answer": [[0, 1], null]}` and `{"answer": [[0, 1], []]}`, reading the answers after each
- **THEN** the responses are 200 with the results `wrong`, `wrong` and `correct`, and the three reads have `marks` ["correct", "wrong"], ["correct", "wrong"] and ["correct", "correct"] and `acceptedAnswers` [["apple", "pear"], []] each

#### Scenario: item-test/R4-S5 An index out of range, a repeat and several indexes without `multiple` are refused at the question
- **GIVEN** a logged-in student with an open lesson holding a test item with the questions "Q1" (`multiple` true, 3 options), "Q2" (no `multiple`, 3 options) and "Q3" (`multiple` false, 2 options)
- **WHEN** the student submits `{"answer": [[3], [0], [0]]}`, `{"answer": [[-1], [0], [0]]}`, `{"answer": [[0, 0], [0], [0]]}`, `{"answer": [[0], [0, 1], [0]]}`, `{"answer": [[0], [0], [0, 1]]}`, `{"answer": [[3], [0, 1], [2]]}`, `{"answer": [[0, 0, 9], [0], [0]]}`, `{"answer": [[3], [0]]}` and `{"answer": [[0, 2], [2], [1]]}`
- **THEN** the first three responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer[0]", code: "INVALID_FORMAT"}]`, the fourth `[{field: "answer[1]", code: "INVALID_FORMAT"}]`, the fifth `[{field: "answer[2]", code: "INVALID_FORMAT"}]`, the sixth `[{field: "answer[0]", code: "INVALID_FORMAT"}, {field: "answer[1]", code: "INVALID_FORMAT"}, {field: "answer[2]", code: "INVALID_FORMAT"}]`, the seventh `[{field: "answer[0]", code: "INVALID_FORMAT"}]` (a repeat and an index out of range in one question are one error), the eighth `[{field: "answer", code: "TOO_SHORT"}, {field: "answer[0]", code: "INVALID_FORMAT"}]`, none echoes a sent value, the ninth is 200 (two indexes with `multiple` true), and `answers` has only the row of the last submit

#### Scenario: item-test/R4-S6 A wrong length, a non-list and an element of the wrong type are refused, and null elements are accepted
- **GIVEN** a logged-in student with an open lesson holding a test item with two questions of two options each
- **WHEN** the student submits `{"answer": [[0]]}`, `{"answer": [[0], [0], [0]]}`, `{"answer": []}`, `{"answer": "ab"}`, `{"answer": null}`, `{}`, an empty body and the JSON `null`, then `{"answer": [0, [0]]}`, `{"answer": ["a", [0]]}`, `{"answer": [[0], {}]}`, `{"answer": [["0"], [0]]}`, `{"answer": [[0], [null]]}`, `{"answer": [["a", 0], [0]]}`, `{"answer": [[1.0], [0]]}`, `{"answer": [[0], [1.5]]}`, `{"answer": [[2147483648], [0]]}` and `{"answer": [[0], "x", [0]]}`, and then `{"answer": [null, null]}`
- **THEN** the first eight responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "TOO_SHORT"}]`, `[{field: "answer", code: "TOO_LONG"}]`, `[{field: "answer", code: "TOO_SHORT"}]`, `[{field: "answer", code: "INVALID_TYPE"}]` and `[{field: "answer", code: "REQUIRED"}]` for the last four; the next ten are 400 with `[{field: "answer[0]", code: "INVALID_TYPE"}]` for the first, second, fourth, sixth, seventh and ninth and `[{field: "answer[1]", code: "INVALID_TYPE"}]` for the third, fifth and eighth (a non-integer number such as `1.0`, `1.5` or `2147483648`, and a type error with a repeat, are one `INVALID_TYPE` at the question), and `[{field: "answer", code: "TOO_LONG"}, {field: "answer[1]", code: "INVALID_TYPE"}]` for the tenth; the last is 200 with `result` null and leaves no row (`answers` R32)

#### Scenario: item-test/R4-S7 The teacher reads the marks and the accepted answers of the item as answered, after an edit
- **GIVEN** teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, and a lesson open for her holding the test item "Quiz" with the questions "Pick the fruits." (`multiple` true; "apple" correct, "pear" correct, "bread") and "Capital of France?" ("Paris" correct, "Rome"), answered by Anna with `{"answer": [[0], [0]]}`; teacher A then edits the item to version 2 with the first question's "bread" correct and a third question
- **WHEN** teacher A reads Anna's answers of the lesson and Anna reads her own
- **THEN** both responses are 200 with one entry each; the teacher's entry has exactly the properties of an entry of answers R9, among them `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks` and `item`; in both the result is `wrong`, `itemChanged` true, `marks` ["wrong", "correct"] and `acceptedAnswers` [["apple", "pear"], ["Paris"]] (two questions, from the snapshot, not the edit); the teacher's `item` has the type "test" and the payload as answered

#### Scenario: item-test/R4-S8 A student answers only a test item of a lesson open for them, and only their own teacher's
- **GIVEN** teacher A with the student "Anna" assigned to the course "English B1" with the lesson "Greetings" open for her and the lesson "Food" closed for her, each with a test item, and teacher B with the student "Борис" assigned to the course "Грамматика" with a lesson open for him holding a test item
- **WHEN** Anna submits a valid answer to the item of "Food", to B's item with B's course and lesson ids, and to the item of "Greetings"; "Борис" submits to A's item with A's ids; and teacher A submits to the item of "Greetings"
- **THEN** the first two and the fourth responses are 404 `NOT_FOUND` with no `errors` property and equal bodies, the third is 200, the fifth is 403 `FORBIDDEN`, and `answers` has only Anna's row for the item of "Greetings"

### Requirement: R5 A test item may be unchecked, for questions with no right answer
A `test` payload SHALL accept a boolean `unchecked`, typed as `multiple` (false when absent). Only `true` makes the item unchecked: no option may be `correct` (`INVALID_FORMAT` at each marked one), an answer is `unchecked` with null `marks` and `acceptedAnswers`, the student view says `unchecked: true`, and the item is not checked automatically (answers R10, items R12). A new answer follows the present item, a stored one its snapshot.

#### Scenario: item-test/R5-S1 An unchecked item is added and edited, in English and Russian, and stored as sent
- **GIVEN** a logged-in teacher A with a part of an English course and a part of a Russian course
- **WHEN** teacher A adds to the English part an item of the type `test` with `{"questions": [{"text": "What do you like to do on a free day?", "multiple": true, "options": [{"text": "read", "correct": false}, {"text": "cook", "correct": false}, {"text": "walk", "correct": false}, {"text": "paint", "correct": false}, {"text": "sleep", "correct": false}]}], "unchecked": true}`, to the Russian part one with `{"questions": [{"text": "Как вы проводите свободный день?", "multiple": true, "options": [{"text": "читаю", "correct": false}, {"text": "готовлю", "correct": false}, {"text": "гуляю", "correct": false}, {"text": "рисую", "correct": false}, {"text": "сплю", "correct": false}]}], "unchecked": true}`, edits the English item with `version` 1 and `"unchecked": false`, and then with `version` 2 and `"unchecked": null`
- **THEN** the adds are 201 with exactly the sent payloads (every `"correct": false` kept), stored and listed the same; the first edit is 200 with `"unchecked": false` kept, the second is 200 with `version` 3 and no `unchecked` property, stored or returned

#### Scenario: item-test/R5-S2 `unchecked` accepts only a JSON boolean, and only at the payload level
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds `test` items with a valid unmarked question and `unchecked` set to `"true"`, `"false"`, `""`, `1`, `0`, `1.0`, `[]` and `{}`, then with `"unchecked": true` inside a question and inside an option, and last with `"unchecked": true` at the payload level
- **THEN** the first eight are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "payload.unchecked", code: "INVALID_TYPE"}]`, the next two `[{field: "payload", code: "UNKNOWN_FIELD"}]`, the last is 201, and the part has only that item

#### Scenario: item-test/R5-S3 For a repeated `unchecked` key the last value counts
- **GIVEN** a logged-in teacher A with a part, and request bodies sent as raw JSON whose payload has a valid unmarked question and the key `unchecked` twice
- **WHEN** teacher A adds items with the two values `"x"` then `true`, `true` then `"x"`, and `true` then `null`
- **THEN** the first is 201 with `"unchecked": true`, the second 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "payload.unchecked", code: "INVALID_TYPE"}]`, the third 201 with no `unchecked` property

#### Scenario: item-test/R5-S4 A marked option in an unchecked item is refused at each mark, on add and on edit
- **GIVEN** a logged-in teacher A with a part holding an unchecked `test` item with `version` 1
- **WHEN** teacher A adds, and edits the item with, (a) `"unchecked": true` and one question "Q" with no `multiple` and the options "read" (correct), "cook" (correct), "walk"; (b) `"unchecked": true` and the questions `[{"text": "Q", "options": [A, A, null]}, null]` (A is `{"text": "читаю", "correct": true}`); (c) `"unchecked": true` and one question whose first of two options has no `correct`; then adds (a) with `"unchecked": false` and `"multiple": true`
- **THEN** for (a) add and edit are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "payload.questions[0].options[0].correct", code: "INVALID_FORMAT"}, {field: "payload.questions[0].options[1].correct", code: "INVALID_FORMAT"}]` (nothing at `options`)
- **AND** for (b) they are exactly `payload.questions[0].options[0].correct` `INVALID_FORMAT`, `...options[1].correct` `INVALID_FORMAT`, `...options[1].text` `INVALID_FORMAT`, `...options[2]` `REQUIRED` and `payload.questions[1]` `REQUIRED`, in this order; for (c) exactly `...options[0].correct` `REQUIRED`; the last add is 201; the item keeps its payload and `version` 1

#### Scenario: item-test/R5-S5 The student view says `unchecked: true` only for an unchecked item
- **GIVEN** the `test` type (unit level) and JSON payloads: the English and the Russian free-day question of R5-S1, each with `unchecked` `true`, `false`, `null` and absent, and an unchecked one with a `null` option
- **WHEN** each payload is read with the application's JSON mapper, `studentView` is called and the view serialised with it
- **THEN** with `true` the object has the keys `questions`, `unchecked` in this order and `unchecked` is `true`; otherwise it has only `questions`; no view has a `correct` key; the `null` option throws `IllegalStateException` with no stored text in its message

#### Scenario: item-test/R5-S6 A submit is `unchecked` with no marks, and the hint works as before, in English and Russian
- **GIVEN** a student assigned to an English and to a Russian course of teacher A, with a lesson open in each holding the unchecked free-day item of R5-S1, each with a hint
- **WHEN** the student reads each lesson, submits `{"answer": [[0, 2, 4]]}` to each item and reads the answers, and teacher A reads the student's answers
- **THEN** each lesson read shows the hint and a `content` with `"unchecked": true` and no `correct`; each submit is 200 with exactly `itemId`, `result` "unchecked", `submittedAt`, `complete` true and `units` null
- **AND** both reads show `result` "unchecked", the sent indexes, `marks` and `acceptedAnswers` null and `itemChanged` false; the teacher's `item.payload` has `"unchecked": true`

#### Scenario: item-test/R5-S7 The limits and the answer's shape rules are unchanged, and an empty selection is not wrong
- **GIVEN** teacher A with a part, and a student with an open lesson holding an unchecked item with the questions "Q1" (`multiple` true, 5 options) and "Q2" (no `multiple`, 2 options)
- **WHEN** teacher A adds unchecked items with 25 questions of 10 options and with 26 questions; the student submits `[[5], [0]]`, `[[0, 0], [0]]`, `[[0], [0, 1]]` and `[[0]]` as `answer`, then `[null, []]` and `[[], null]`
- **THEN** 25 questions are 201 and 26 are 400 with `payload.questions` `TOO_LONG`; the submits are 400 with `errors` exactly `answer[0]` `INVALID_FORMAT`, `answer[0]` `INVALID_FORMAT`, `answer[1]` `INVALID_FORMAT` and `answer` `TOO_SHORT`, then 200 `unchecked` twice

#### Scenario: item-test/R5-S8 The teacher checks an unchecked answer: verdict, take back and comment
- **GIVEN** teacher A, a student with a submitted answer to an unchecked Russian `test` item
- **WHEN** teacher A reads the waiting list (answers R14), sets the verdict `correct`, then `wrong`, takes it back, and adds the comment "Хороший ответ" (answers R12), with the list and the student's answers read after each step
- **THEN** the list holds the answer with `itemType` "test", leaves it out while a verdict stands and holds it again after the take-back; every write is 204
- **AND** the student reads `correct`, `wrong`, `unchecked` and then the comment, always with `marks` and `acceptedAnswers` null

#### Scenario: item-test/R5-S9 Switching the flag on keeps old checked results, and a resubmit is `unchecked`
- **GIVEN** a checked `test` item "Capital of France?" ("Paris" correct, "Rome") answered `[[1]]` by a student (`wrong`)
- **WHEN** teacher A edits it to `"unchecked": true` with no option correct, both read the answer, teacher A sends the verdict `PUT` and `DELETE` and reads the waiting list, the student submits `[[1]]` again, and teacher A sets `correct`
- **THEN** the old entry keeps `result` `wrong`, `marks` ["wrong"] and `acceptedAnswers` [["Paris"]] with `itemChanged` true; both verdict requests are 409 `ANSWER_AUTO_CHECKED` and the list is empty
- **AND** the resubmit is 200 `unchecked` with null `marks` and `itemChanged` false, and the verdict is 204

#### Scenario: item-test/R5-S10 Switching the flag off keeps an unchecked answer open for a verdict
- **GIVEN** an unchecked `test` item with the options "да" and "нет", answered `[[0]]` by a student
- **WHEN** teacher A edits it with `"unchecked": false` and "да" correct, both read the answer, teacher A reads the waiting list and sets `wrong`, the student submits `[[0]]` again, and teacher A sends a verdict
- **THEN** the old entry is `unchecked` with null `marks` and `itemChanged` true, is in the list and takes the verdict (204)
- **AND** the resubmit is 200 `correct` with `marks` ["correct"], and the new verdict is 409 `ANSWER_AUTO_CHECKED`

#### Scenario: item-test/R5-S11 The save that switches the flag on clears the attempt limit for good
- **GIVEN** a checked `test` item of one question with three options, with `maxAttempts` 2 and `version` 1, a student "Anna" with one wrong answer (her `marks` and `acceptedAnswers` hidden) and a student "Борис" with a correct one
- **WHEN** teacher A sends the save with `"unchecked": true` but a marked option, then a valid such save with `version` 9, then with `version` 1
- **THEN** they are 400, 409 `VERSION_CONFLICT` (the limit stays 2 after both) and 200 with `version` 2 and `maxAttempts` null
- **AND** Anna's old entry now shows its `marks` and `acceptedAnswers`, and Борис submits again with 200 `unchecked`
- **AND** `PUT` attempts 3 is 400 `INVALID_FORMAT` at `maxAttempts`; `DELETE` is 200 and changes nothing
- **AND** after a save with `"unchecked": false` `maxAttempts` is still null, `PUT` 3 is 200, and a further save without `unchecked` keeps 3

#### Scenario: item-test/R5-S12 A submit racing the save that switches the flag on follows the order
- **GIVEN** two checked `test` items of one question with three options, with `maxAttempts` 2, each with a student's one wrong answer
- **WHEN** for one item the save with `"unchecked": true` waits first and the submit after it, and for the other the submit waits first and the save after it, each run ordered by a row or table lock held by the test (no sleep)
- **THEN** all four requests are 200 and both items end with `version` 2 and no limit
- **AND** with the save first the stored answer is `unchecked`, of item version 2, its snapshot unchecked
- **AND** with the submit first the stored answer is checked (`correct` or `wrong`), of item version 1, its snapshot without the flag, shown with `itemChanged` true

#### Scenario: item-test/R5-S13 A limit set racing the save that switches the flag on leaves no limit
- **GIVEN** two checked `test` items with no limit, the test holding the part row `FOR UPDATE` for each run
- **WHEN** the limit `PUT` 2 and the save with `"unchecked": true` wait, in one order for one item and in the other for the second, and the row is released
- **THEN** with the `PUT` first both are 200; with the save first it is 200 and the `PUT` is 400 `INVALID_FORMAT` at `maxAttempts`; both items end unchecked with `maxAttempts` null and `version` 2

#### Scenario: item-test/R5-S14 A copied lesson or course keeps the flag, and the share preview shows the student view
- **GIVEN** teacher A with a lesson holding an unchecked Russian `test` item, share links to the lesson and its course, and teacher B
- **WHEN** teacher A copies the lesson (content-copy R1), and teacher B previews the shared lesson, copies it and copies the course
- **THEN** the item of each of the three copies has the payload with `"unchecked": true` and no option correct
- **AND** the preview's `content` is the student view, with `"unchecked": true` and no `correct`

#### Scenario: item-test/R5-S15 Homework, progress and group results treat the answer as unchecked
- **GIVEN** a student in a group of teacher A, with an open lesson holding one unchecked `test` item that is in the student's `new` homework
- **WHEN** the student submits and sends the homework and submits again; teacher A reads the homework, both progress endpoints are read, and the group results; teacher A marks the item `redo` and returns the homework, and the student submits
- **THEN** the first submit is 200 `unchecked`, the second 409 `HOMEWORK_LOCKED`; the homework's `answer` has `result` `unchecked` and null `marks`
- **AND** both progress totals have `unchecked` 1, `correct` 0, `wrong` 0; the group results item has `unchecked` 1, `correct` 0, `wrong` 0, `notAnswered` 0; the submit after the return is 200 `unchecked`

#### Scenario: item-test/R5-S16 A live lesson takes the draft and announces the answer as for any item
- **GIVEN** an active live session on a lesson with an unchecked `test` item, the student taking part and teacher A's stream open
- **WHEN** the student sends the draft `{"answer": [[0, 2]]}` (live-lesson R13) and then submits it
- **THEN** the draft is 204 and the submit 200 `unchecked`; teacher A's stream gets `answer-saved` with exactly `studentId` and `itemId`

#### Scenario: item-test/R5-S17 Nobody else reaches an unchecked item or its answer
- **GIVEN** teacher A with a student "Anna" who answered an unchecked item, teacher B with an own course, lesson, part and student "Борис", an admin and a client with no session
- **WHEN** teacher B adds an unchecked item with A's ids, with B's course and A's lesson, and with B's course and lesson and A's part, and edits A's item in the same three ways and with B's course, lesson and part and A's item; "Борис" submits to A's item; teacher B sends the verdict `PUT` and `DELETE` with A's ids, then with B's course and A's student, lesson and item, with B's course and student and A's lesson and item, and with B's course, student and lesson and A's item
- **THEN** every response is 404 `NOT_FOUND` with no `errors`, and no item or answer changes
- **AND** the add, edit and verdict are 403 for "Anna" and the admin, the submit 403 for teacher A and the admin, all four 401 with no session; teacher A's own add, edit and verdict and Anna's submit succeed
