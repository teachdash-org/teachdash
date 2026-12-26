# Spec Delta

## MODIFIED Requirements

### Requirement: R3 A student answers a numeric item with one number per question and is checked per question
`numeric` SHALL be answerable and auto-checked (answers R2), one string or null per question, as sent. A question is `correct` iff |given - answer| <= tolerance, as exact decimals (`,` is a decimal separator in every language). An element is stripped of whitespace (`isWhitespace` or `isSpaceChar`, so U+00A0) after the 32-unit length check: empty is `wrong`, else `-?[0-9]+([.,][0-9]+)?`. `marks` is per question; `acceptedAnswers` is `["<answer>"]` or `["<answer> ± <tolerance>"]`.

#### Scenario: item-numeric/R3-S1 A number within the tolerance is correct, with a comma or a dot, and the student reads its marks and accepted answers
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with a lesson open for her holding the numeric item "Maths" with the questions "Pi?" (answer "3.14", tolerance "0.01"), "Two plus two?" (answer "4", tolerance "0") and "Freezing point?" (answer "-0.5", tolerance "0.00"), and the injected clock fixed
- **WHEN** Anna submits `{"answer": ["3,15", "004", "-0,5"]}` and then reads the answers of the lesson
- **THEN** the submit is 200 with exactly the properties `itemId`, `result`, `submittedAt`, `complete` and `units`, `result` is "correct", and outside the `acceptedAnswers` of `units` its body contains neither "3.14" nor "3,15"; the read is 200 with one entry with exactly the properties of an entry of answers R8, among them `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers` and `marks`: the result `correct`, the answer ["3,15", "004", "-0,5"] as sent, `itemChanged` false, `marks` ["correct", "correct", "correct"] and `acceptedAnswers` [["3.14 ± 0.01"], ["4"], ["-0.5"]]

#### Scenario: item-numeric/R3-S2 A number outside the tolerance, an unanswered question and a rounding trap make the item wrong, in Russian, and a resubmit is checked again
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Математика 9 класс" (instruction "ru", no target) of teacher A, with a lesson open for her holding the numeric item "Числа" with the questions "Сумма?" (answer "0.3", tolerance "0"), "Радиус?" (answer "2.5", tolerance "0.1") and "Ноль?" (answer "0", tolerance "0")
- **WHEN** "Анна Иванова" submits `{"answer": ["0.30000000000000004", "2,61", null]}` and reads the answers, then submits `{"answer": ["0,3", "2.4", "-0.0"]}` and reads again
- **THEN** the two submits are 200 with the results `wrong` and `correct`; the first read has one entry with the result `wrong`, the answer ["0.30000000000000004", "2,61", null], `marks` ["wrong", "wrong", "wrong"] and `acceptedAnswers` [["0.3"], ["2.5 ± 0.1"], ["0"]]; the second read has the result `correct`, `marks` ["correct", "correct", "correct"] and a later `submittedAt` (2.4 is exactly within 0.1 of 2.5, and `-0.0` equals 0)

#### Scenario: item-numeric/R3-S3 A string that is not a plain decimal number is refused at the element without echo
- **GIVEN** a logged-in student with an open lesson holding a numeric item with one question (answer "5", tolerance "0"), and the log output being captured
- **WHEN** the student submits, as the one element of `answer`, "+5", ".5", "5.", "1e3", "1 000", "1,000.5", "1.2.3", "5-", "--5", "- 5", "abc", "−5" (the Unicode minus), "５" (a fullwidth digit), "٣" (an Arabic-Indic digit), "Infinity" and "NaN", and then "005", " 5 " and "5,0"
- **THEN** the first sixteen responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer[0]", code: "INVALID_FORMAT"}]`, no body or captured log output contains a sent value, the last three are 200 with the result `correct`, and `answers` has only the row of the last submit

#### Scenario: item-numeric/R3-S4 The element is checked for type, then length as sent, then stripped, and the answer is stored as sent
- **GIVEN** a logged-in student with an open lesson holding a numeric item with two questions (answers "1" and "2", tolerance "0")
- **WHEN** the student submits `{"answer": [5, "2"]}`, `{"answer": [true, {}]}`, then answers whose first element is "9" and whose second element is "x" followed by 32 spaces (33 UTF-16 units), 33 spaces, and 32 spaces, then `{"answer": ["", "\t\n"]}` and `{"answer": ["\u00a01\u2003", " 2\n"]}`, and then reads the answers
- **THEN** the first two responses are 400 with `errors` exactly `[{field: "answer[0]", code: "INVALID_TYPE"}]` and `[{field: "answer[0]", code: "INVALID_TYPE"}, {field: "answer[1]", code: "INVALID_TYPE"}]`; the third and fourth are 400 with `[{field: "answer[1]", code: "TOO_LONG"}]` (the length is counted before stripping, so 33 spaces are `TOO_LONG`, not unanswered); the fifth (32 spaces, unanswered) and the sixth (empty and whitespace-only) are 200 with the result `wrong`; the last is 200 with the result `correct`; the read has the answer ["\u00a01\u2003", " 2\n"] exactly as sent (not trimmed; the no-break space and the em space are whitespace)

#### Scenario: item-numeric/R3-S5 A wrong length, a non-list and a missing answer are refused, and null elements are accepted
- **GIVEN** a logged-in student with an open lesson holding a numeric item with two questions
- **WHEN** the student submits `{"answer": ["1"]}`, `{"answer": ["1", "2", "3"]}`, `{"answer": []}`, `{"answer": "1"}`, `{"answer": 5}`, `{"answer": null}`, `{}`, an empty body, the JSON `null`, `{"answer": ["x", "2", "y"]}`, and then `{"answer": [null, null]}`
- **THEN** the first ten responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "TOO_SHORT"}]`, `[{field: "answer", code: "TOO_LONG"}]`, `[{field: "answer", code: "TOO_SHORT"}]`, `[{field: "answer", code: "INVALID_TYPE"}]` for the next two, `[{field: "answer", code: "REQUIRED"}]` for the next four, and `[{field: "answer", code: "TOO_LONG"}, {field: "answer[0]", code: "INVALID_FORMAT"}]` (the third element is past the question count and gets no element error, only the count error); the last is 200 with `result` null, `submittedAt` null and `complete` false, and `answers` has no row (`answers` R32)

#### Scenario: item-numeric/R3-S6 The teacher reads the marks and the accepted answers of the item as answered, after an edit
- **GIVEN** teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, and a lesson open for her holding the numeric item "Maths" with the questions "Pi?" (answer "3.14", tolerance "0.01") and "Ten?" (answer "10", tolerance "0.50"), answered by Anna with `{"answer": ["3.14", "10.5"]}`; teacher A then edits the item to version 2 with the title "Numbers", the first question's answer "3.5" and a third question
- **WHEN** teacher A reads Anna's answers of the lesson and Anna reads her own
- **THEN** both responses are 200 with one entry each; the teacher's entry has exactly the properties of an entry of answers R9, among them `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks` and `item`; in both the result is `correct`, the answer ["3.14", "10.5"], `itemChanged` true, `marks` ["correct", "correct"] and `acceptedAnswers` [["3.14 ± 0.01"], ["10 ± 0.50"]] (two questions, from the snapshot, not the edit); the teacher's `item` has the type "numeric", the title "Maths" and the payload as answered

#### Scenario: item-numeric/R3-S7 A student answers only a numeric item of a lesson open for them, and only their own teacher's
- **GIVEN** teacher A with the student "Anna" assigned to the course "English B1" with the lesson "Greetings" open for her and the lesson "Food" closed for her, each with a numeric item, and teacher B with the student "Борис" assigned to the course "Математика" with a lesson open for him holding a numeric item
- **WHEN** Anna submits a valid answer to the item of "Food", to B's item with B's course and lesson ids, and to the item of "Greetings"; "Борис" submits to A's item with A's ids; teacher A submits to the item of "Greetings"; and teacher B reads Anna's answers of "Greetings"
- **THEN** the first two and the fourth responses are 404 `NOT_FOUND` with no `errors` property and equal bodies, the third is 200, the fifth is 403 `FORBIDDEN`, the last is the same 404 as the first, and `answers` has only Anna's row for the item of "Greetings"

#### Scenario: item-numeric/R3-S8 A comma is a decimal separator in an English course too, so 1,000 is 1.000
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with a lesson open for her holding a numeric item with one question (answer "1", tolerance "0")
- **WHEN** Anna submits `{"answer": ["1000"]}` and reads the answers, and then submits `{"answer": ["1,000"]}` and reads the answers
- **THEN** both submits are 200, the first with the result `wrong` and the second with the result `correct` (1,000 is read as 1.000, equal to 1); the first read has `marks` ["wrong"] and `acceptedAnswers` [["1"]], the second has `marks` ["correct"], the answer ["1,000"] and a later `submittedAt`
