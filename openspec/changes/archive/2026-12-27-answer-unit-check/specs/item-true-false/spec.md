# Spec Delta

## MODIFIED Requirements

### Requirement: R3 A student answers a true / false item with one value per statement and is checked per statement
The type `true-false` SHALL be answerable and auto-checked through answers R2 with `{answer: [string|null]}`: per statement `true`, `false` or `not-stated`, `null` if unanswered (accepted, `wrong`). A statement is `correct` iff the value equals its `answer`. Another string, or `not-stated` without `allowNotStated`, is `INVALID_FORMAT`, a non-string `INVALID_TYPE`. One error per element, with the count errors (R2-S9).

#### Scenario: item-true-false/R3-S1 A fully correct answer with a not-stated statement is correct, and the student reads its marks and accepted answers
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with a lesson open for her holding the true / false item "Facts" with `allowNotStated` true and the statements "The sun is a star." (`true`), "Cats can fly." (`false`) and "The text names the cat's age." (`not-stated`)
- **WHEN** Anna submits `{"answer": ["true", "false", "not-stated"]}` and then reads the answers of the lesson
- **THEN** the submit is 200 with exactly the properties `itemId`, `result`, `submittedAt`, `complete` and `units` and the result "correct"; the read has one entry with exactly the properties of an entry of answers R8, among them `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers` and `marks`: the result `correct`, the answer as sent, `itemChanged` false, `marks` ["correct", "correct", "correct"] and `acceptedAnswers` [["true"], ["false"], ["not-stated"]]

#### Scenario: item-true-false/R3-S2 A wrong value, a not-stated guess and an unanswered statement make the item wrong, in Russian
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with a lesson open for her holding the true / false item "Лес" with `allowNotStated` true and the statements "Ёж живёт в лесу." (`true`), "Ёлка — это цветок." (`false`) and "В тексте названа дата." (`not-stated`)
- **WHEN** "Анна Иванова" submits `{"answer": ["false", null, "true"]}`, then `{"answer": ["true", null, "not-stated"]}` and reads the answers, then submits `{"answer": ["true", "false", "not-stated"]}` and reads again
- **THEN** the three submits are 200 with the results `wrong`, `wrong` and `correct`; the first read has one entry with the result `wrong`, the answer ["true", null, "not-stated"], `marks` ["correct", "wrong", "correct"] and `acceptedAnswers` [["true"], ["false"], ["not-stated"]]; the second read has the result `correct` and `marks` ["correct", "correct", "correct"]

#### Scenario: item-true-false/R3-S3 A not-stated value without the setting and any other string are refused at the element, without echo or log
- **GIVEN** a logged-in student with an open lesson holding three true / false items with two statements each, "A" with `allowNotStated` true, "B" with `allowNotStated` false and "C" with `allowNotStated` null, and the log output being captured
- **WHEN** the student submits `{"answer": ["not-stated", "true"]}` to "B" and to "C", `{"answer": ["true", "secretanswer"]}`, `{"answer": ["TRUE", ""]}` and `{"answer": [5, true]}` and `{"answer": ["x", "true", "true"]}` to "A", and `{"answer": ["not-stated", "false"]}` to "A"
- **THEN** the responses to "B" and "C" are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer[0]", code: "INVALID_FORMAT"}]`; the next two are 400 with `errors` exactly `[{field: "answer[1]", code: "INVALID_FORMAT"}]` and `[{field: "answer[0]", code: "INVALID_FORMAT"}, {field: "answer[1]", code: "INVALID_FORMAT"}]`; the fifth is 400 with `[{field: "answer[0]", code: "INVALID_TYPE"}, {field: "answer[1]", code: "INVALID_TYPE"}]`, the sixth with `[{field: "answer", code: "TOO_LONG"}, {field: "answer[0]", code: "INVALID_FORMAT"}]`; the last is 200; no body or captured log output contains "secretanswer"; and `answers` has only the row of the last submit

#### Scenario: item-true-false/R3-S4 A wrong length, a non-list and a missing answer are refused, and null elements are accepted
- **GIVEN** a logged-in student with an open lesson holding a true / false item with two statements
- **WHEN** the student submits `{"answer": ["true"]}`, `{"answer": ["true", "false", "true"]}`, `{"answer": []}`, `{"answer": "true"}`, `{"answer": null}`, `{}`, an empty body and the JSON `null`, and then `{"answer": [null, null]}`
- **THEN** the first eight responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "TOO_SHORT"}]`, `[{field: "answer", code: "TOO_LONG"}]`, `[{field: "answer", code: "TOO_SHORT"}]`, `[{field: "answer", code: "INVALID_TYPE"}]` and `[{field: "answer", code: "REQUIRED"}]` for the last four; the last is 200 with `result` null, `submittedAt` null and `complete` false, and `answers` has no row (`answers` R32)

#### Scenario: item-true-false/R3-S5 The teacher reads the marks and the accepted answers of the item as answered, after an edit
- **GIVEN** teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, and a lesson open for her holding the true / false item "Facts" with the statements "The sun is a star." (`true`) and "Cats can fly." (`false`), answered by Anna with `{"answer": ["true", "true"]}`; teacher A then edits the item to version 2 with the answers swapped and a third statement
- **WHEN** teacher A reads Anna's answers of the lesson and Anna reads her own
- **THEN** both responses are 200 with one entry each; the teacher's entry has exactly the properties of an entry of answers R9, among them `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks` and `item`; in both the result is `wrong`, `itemChanged` true, `marks` ["correct", "wrong"] and `acceptedAnswers` [["true"], ["false"]] (two statements, from the snapshot, not the edit); the teacher's `item` has the type "true-false" and the payload as answered

#### Scenario: item-true-false/R3-S6 A student answers only a true / false item of a lesson open for them, and only their own teacher's
- **GIVEN** teacher A with the student "Anna" assigned to the course "English B1" with the lesson "Greetings" open for her and the lesson "Food" closed for her, each with a true / false item, and teacher B with the student "Борис" assigned to the course "Грамматика" with a lesson open for him holding a true / false item
- **WHEN** Anna submits a valid answer to the item of "Food", to B's item with B's course and lesson ids, and to the item of "Greetings"; "Борис" submits to A's item with A's ids; and teacher A submits to the item of "Greetings"
- **THEN** the first two and the fourth responses are 404 `NOT_FOUND` with no `errors` property and equal bodies, the third is 200, the fifth is 403 `FORBIDDEN`, and `answers` has only Anna's row for the item of "Greetings"
