# Spec Delta

## MODIFIED Requirements

### Requirement: R3 A student answers a dropdown item with one option index per gap and is checked per gap
The type `dropdown` SHALL be answerable and auto-checked through answers R2 with `{answer: [int|null]}`: per gap the 0-based option index, `null` if unanswered (accepted, `wrong`). A gap is `correct` iff the index equals `correct`. An index is a JSON integer in `int` range, else `INVALID_TYPE`; out of range `INVALID_FORMAT`. One error per element, with the count errors (R2-S9). `marks` and `acceptedAnswers` have one value per gap.

#### Scenario: item-dropdown/R3-S1 A fully correct answer is correct, and the student reads its marks and accepted answers
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with a lesson open for her holding the dropdown item "Verbs" with the text "She " then the gap ("go", "goes", "went"; `correct` 1), then " to school " and the gap ("every day", "yesterday"; `correct` 0), and the injected clock fixed
- **WHEN** Anna submits `{"answer": [1, 0]}` and then reads the answers of the lesson
- **THEN** the submit is 200 with exactly the properties `itemId`, `result` and `submittedAt`, `result` is "correct", and its body contains neither "goes" nor "every day"; the read is 200 with one entry with exactly the properties `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers` and `marks`: the result `correct`, the answer [1, 0], `itemChanged` false, `marks` ["correct", "correct"] and `acceptedAnswers` [["goes"], ["every day"]]

#### Scenario: item-dropdown/R3-S2 A wrong gap and an unanswered gap make the item wrong, in Russian, and a resubmit is checked again
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with a lesson open for her holding the dropdown item "Лес" with the gaps ("уж", "ёж", "лис"; `correct` 1), ("ёлка", "сосна"; `correct` 0) and ("тихо", "шумно"; `correct` 1)
- **WHEN** "Анна Иванова" submits `{"answer": [0, null, 1]}` and reads the answers, then submits `{"answer": [1, 0, 1]}` and reads again
- **THEN** the two submits are 200 with the results `wrong` and `correct`; the first read has one entry with the result `wrong`, the answer [0, null, 1], `marks` ["wrong", "wrong", "correct"] and `acceptedAnswers` [["ёж"], ["ёлка"], ["шумно"]]; the second read has one entry with the result `correct`, the answer [1, 0, 1], `marks` ["correct", "correct", "correct"] and a later `submittedAt`

#### Scenario: item-dropdown/R3-S3 An index outside the options and an element of the wrong type are refused at the element
- **GIVEN** a logged-in student with an open lesson holding a dropdown item with two gaps, the first with 3 options and the second with 2
- **WHEN** the student submits `{"answer": [3, 0]}`, `{"answer": [-1, 0]}`, `{"answer": [0, 2]}`, `{"answer": [3, 2]}`, `{"answer": ["1", 0]}`, `{"answer": [true, 0]}`, `{"answer": [0, {}]}`, `{"answer": [1.0, 0]}`, `{"answer": [0, 1.5]}`, `{"answer": [1e0, 0]}`, `{"answer": [2147483648, 0]}`, `{"answer": [3, "x"]}`, `{"answer": [1, "x", 0]}` and `{"answer": [2, 1]}`
- **THEN** the first thirteen responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer[0]", code: "INVALID_FORMAT"}]`, the same, `[{field: "answer[1]", code: "INVALID_FORMAT"}]`, `[{field: "answer[0]", code: "INVALID_FORMAT"}, {field: "answer[1]", code: "INVALID_FORMAT"}]`, `[{field: "answer[0]", code: "INVALID_TYPE"}]`, the same, `[{field: "answer[1]", code: "INVALID_TYPE"}]`, `[{field: "answer[0]", code: "INVALID_TYPE"}]` for `1.0`, `[{field: "answer[1]", code: "INVALID_TYPE"}]` for `1.5`, `[{field: "answer[0]", code: "INVALID_TYPE"}]` for `1e0` and for `2147483648`, `[{field: "answer[0]", code: "INVALID_FORMAT"}, {field: "answer[1]", code: "INVALID_TYPE"}]` and `[{field: "answer", code: "TOO_LONG"}, {field: "answer[1]", code: "INVALID_TYPE"}]` (one error per element, the count error together with the element errors); none echoes a sent value; the last is 200; and `answers` has only the row of the last submit

#### Scenario: item-dropdown/R3-S4 A wrong length, a non-list and a missing answer are refused, and null elements are accepted
- **GIVEN** a logged-in student with an open lesson holding a dropdown item with two gaps of two options each
- **WHEN** the student submits `{"answer": [1]}`, `{"answer": [1, 0, 0]}`, `{"answer": []}`, `{"answer": "ab"}`, `{"answer": 5}`, `{"answer": null}`, `{}`, an empty body and the JSON `null`, and then `{"answer": [null, null]}`
- **THEN** the first nine responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "TOO_SHORT"}]`, `[{field: "answer", code: "TOO_LONG"}]`, `[{field: "answer", code: "TOO_SHORT"}]`, `[{field: "answer", code: "INVALID_TYPE"}]` for the next two, and `[{field: "answer", code: "REQUIRED"}]` for the last four; the last is 200 with `result` null, `submittedAt` null and `complete` false, and `answers` has no row (`answers` R32)

#### Scenario: item-dropdown/R3-S5 The teacher reads the marks and the accepted answers of the item as answered, after an edit
- **GIVEN** teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, and a lesson open for her holding the dropdown item "Verbs" with the gaps ("go", "goes"; `correct` 1) and ("every day", "yesterday"; `correct` 0), answered by Anna with `{"answer": [0, 0]}`; teacher A then edits the item to version 2 with the title "Tenses", the same first gap with `correct` 0 and a new third gap ("a", "b"; `correct` 1)
- **WHEN** teacher A reads Anna's answers of the lesson and Anna reads her own
- **THEN** both responses are 200 with one entry each; the teacher's entry has exactly the properties `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks` and `item`; in both the result is `wrong`, the answer [0, 0], `itemChanged` true, `marks` ["wrong", "correct"] and `acceptedAnswers` [["goes"], ["every day"]] (two gaps, from the snapshot, not the edit); the teacher's `item` has the type "dropdown", the title "Verbs" and the payload as answered

#### Scenario: item-dropdown/R3-S6 A student answers only a dropdown item of a lesson open for them, and only their own teacher's
- **GIVEN** teacher A with the student "Anna" assigned to the course "English B1" with the lesson "Greetings" open for her and the lesson "Food" closed for her, each with a dropdown item, and teacher B with the student "Борис" assigned to the course "Грамматика" with a lesson open for him holding a dropdown item
- **WHEN** Anna submits `{"answer": [1, 0]}` to the item of "Food", to B's item with B's course and lesson ids, and to the item of "Greetings"; "Борис" submits to A's item with A's ids; and teacher A submits to the item of "Greetings"
- **THEN** the first two and the fourth responses are 404 `NOT_FOUND` with no `errors` property and equal bodies, the third is 200, the fifth is 403 `FORBIDDEN`, and `answers` has only Anna's row for the item of "Greetings"
