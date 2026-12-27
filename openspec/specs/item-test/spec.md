# item-test Specification

## Purpose
A teacher adds and edits items of the type `test` (multiple choice): questions with options, each option marked correct or not, or, in an unchecked item (for opinions and ratings), no option marked, stored as structured JSON. The system checks an answer by the marks; an answer to an unchecked item waits for the teacher's verdict. The student view of the payload carries the question and option texts and whether a question allows several answers (a setting the teacher stores on the question), and says when the item is unchecked, but never which options are correct.

## Requirements

### Requirement: R1 A teacher adds and edits a test item
The type `test` SHALL have the payload `{questions: [{text, multiple, options: [{text, correct}]}], unchecked}` (`multiple` and `unchecked`, R5, are optional), added with items R1 and edited with items R4. `correct`, `multiple` and `unchecked` are booleans; everything is stored as sent (no trim, case change or normalisation; `false` is kept; no property is added, a `null` `multiple` or `unchecked` is dropped). Another teacher's add and edit give 404.

#### Scenario: item-test/R1-S1 Add an English test item, it is stored and listed exactly
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with a part
- **WHEN** teacher A adds an item of the type `test` with the payload `{"questions": [{"text": "Which word is a verb?", "options": [{"text": "run", "correct": true}, {"text": "table", "correct": false}, {"text": "green", "correct": false}]}, {"text": "Pick the past forms.", "multiple": true, "options": [{"text": "went", "correct": true}, {"text": "go", "correct": false}, {"text": "saw", "correct": true}]}]}` and then lists the items of the part
- **THEN** the add response is 201 with the type `test`, `position` 1, `version` 1 and exactly the payload that was sent (the questions and options in the same order, `"correct": false` kept), no object has a property it was not sent with (no `multiple` in the first question, no `null` field), the second question keeps `"multiple": true`, and the stored payload and the listed payload equal the sent one

#### Scenario: item-test/R1-S2 Add a Russian test item, Cyrillic and spaces are kept exactly
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target) with a part
- **WHEN** teacher A adds an item of the type `test` with the payload `{"questions": [{"text": "  Кто написал «Ёж»?  ", "options": [{"text": " Ёлка ", "correct": true}, {"text": "елка", "correct": false}, {"text": "ЁЛКА", "correct": false}, {"text": "<b>ёлка</b>", "correct": false}]}]}`
- **THEN** the response is 201 and the payload equals the sent one character by character (the leading and trailing spaces of the question and of the first option, the guillemets, "Ёлка", "елка", "ЁЛКА" and "ёлка" in markup as four different options in this order, the markup not interpreted or removed), and the stored payload has the same content

#### Scenario: item-test/R1-S3 Edit a test item: the payload is replaced
- **GIVEN** a logged-in teacher A with an item of the type `test` with the payload `{"questions": [{"text": "2 + 2?", "options": [{"text": "3", "correct": false}, {"text": "4", "correct": true}]}]}` and `version` 1
- **WHEN** teacher A edits it with `version` 1 and the payload `{"questions": [{"text": "2 + 3?", "options": [{"text": "5", "correct": true}, {"text": "6", "correct": false}]}, {"text": "3 + 3?", "options": [{"text": "6", "correct": true}, {"text": "7", "correct": false}]}]}`
- **THEN** the response is 200 with the type `test`, the new payload exactly as sent (replaced, not merged, two questions), `version` 2 and the same `position`, and the stored payload has the two new questions

#### Scenario: item-test/R1-S4 Editing a test item follows the test rules and a bad edit changes nothing
- **GIVEN** a logged-in teacher A with an item of the type `test` with a valid payload and `version` 1
- **WHEN** teacher A edits it with `version` 1 and the payloads `{"questions": []}` and `{"questions": [{"text": "Q", "options": [{"text": "A", "correct": true}]}]}`
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.questions", code: "REQUIRED"}]` and `[{field: "payload.questions[0].options", code: "TOO_SHORT"}]`, and the item keeps its payload and `version` 1

#### Scenario: item-test/R1-S5 Another teacher cannot add or edit a test item
- **GIVEN** a logged-in teacher B, and teacher A with a part and a test item in it
- **WHEN** teacher B adds a test item to teacher A's part and edits teacher A's item, each with a valid payload
- **THEN** both responses are 404, and teacher A's part still has exactly the one item with its payload and `version` unchanged

### Requirement: R2 A test payload follows the limits and structure rules
A `test` payload SHALL follow items R2. Questions 1 to 25 (text up to 500), options 2 to 10 (up to 100), optional `multiple`. Missing or empty lists, blank texts, null elements or `correct`: `REQUIRED`; 1 option `TOO_SHORT`; over a maximum `TOO_LONG`; wrong type `INVALID_TYPE`; a repeated option text `INVALID_FORMAT`. A repeat (exact match) is reported at the later one. `multiple` not `true` with several correct options is `INVALID_FORMAT` at `questions[i].options`, unless unchecked (R5).

#### Scenario: item-test/R2-S1 A payload at every limit is accepted in both languages
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with: (a) 25 questions, each with the text "Q" and two options "A" (correct) and "B"; (b) one question with a text of 500 Cyrillic letters ("Я") and 10 options "o1" to "o10", the last one correct; (c) one question with a text of 250 emoji "😀" (500 UTF-16 code units) and two options, "A" (correct) and an option of 50 emoji "😀" (100 UTF-16 code units); (d) one question "Q" with `"multiple": true` and two options of 100 English letters ("a" and "b" repeated, so they differ), both correct, and a second question "Вопрос" with the options "да" (correct) and "нет"
- **THEN** all four responses are 201 with the payload exactly as sent, and the stored payloads equal the sent ones

#### Scenario: item-test/R2-S2 A question, an option, a question list or an option list over its limit is too long
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with: (a) one question with a text of 501 Cyrillic letters ("Я") and two valid options; (b) a question text of 251 emoji "😀" (502 UTF-16 code units); (c) a valid question whose second option text is 101 English letters ("a"); (d) a second option text of 51 emoji "😀" (102 UTF-16 code units); (e) a valid question with 11 different options "o1" to "o11"; (f) 26 valid questions "Q" with the options "A" and "B"
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.questions[0].text", code: "TOO_LONG"}]` for (a) and (b), `[{field: "payload.questions[0].options[1].text", code: "TOO_LONG"}]` for (c) and (d), `[{field: "payload.questions[0].options", code: "TOO_LONG"}]` for (e) and `[{field: "payload.questions", code: "TOO_LONG"}]` for (f) (no body contains a `rejectedValue` or the sent text), and the part has no item

#### Scenario: item-test/R2-S3 Missing, null or empty questions and a null question are required
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with the payloads `{}`, `{"questions": null}`, `{"questions": []}` and `{"questions": [{"text": "Q", "options": [{"text": "A", "correct": true}, {"text": "B", "correct": false}]}, null]}`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.questions", code: "REQUIRED"}]` for the first three and `[{field: "payload.questions[1]", code: "REQUIRED"}]` for the last, and the part has no item

#### Scenario: item-test/R2-S4 A missing, null, empty or blank question text is required
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with one question that has the two valid options "A" (correct) and "B" and the question `text` missing, `null`, `""`, `"   "` and `"\n\t"`
- **THEN** all five responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.questions[0].text", code: "REQUIRED"}]`, and the part has no item

#### Scenario: item-test/R2-S5 Options need at least two entries, and a null option is required
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with one question "Q" whose `options` are missing, `null`, `[]`, one option `[{"text": "A", "correct": true}]`, and `[{"text": "A", "correct": true}, null, {"text": "B", "correct": false}]`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.questions[0].options", code: "REQUIRED"}]` for the first three, `[{field: "payload.questions[0].options", code: "TOO_SHORT"}]` for the one option and `[{field: "payload.questions[0].options[1]", code: "REQUIRED"}]` for the null option, and the part has no item

#### Scenario: item-test/R2-S6 An option needs a non-blank text and a `correct` value
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with one question "Q" whose second option is `{"correct": false}`, `{"text": null, "correct": false}`, `{"text": "", "correct": false}`, `{"text": "  ", "correct": false}`, `{"text": "B"}` and `{"text": "B", "correct": null}` (the first option is `{"text": "A", "correct": true}`)
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.questions[0].options[1].text", code: "REQUIRED"}]` for the first four and `[{field: "payload.questions[0].options[1].correct", code: "REQUIRED"}]` for the last two, and the part has no item

#### Scenario: item-test/R2-S7 A repeated option text in a question is rejected only on an exact match
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with the options `["go", "walk", "go"]` of one question, then `["Ёлка", "ёлка", "елка", "Ёлка", "Ёлка"]`, and then the two questions "Q1" with the options `["go", "Go", " go", "go "]` and "Q2" with the options `["go", "walk"]` (each option has `"correct": false` except the first one of the question)
- **THEN** the first response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.questions[0].options[2].text", code: "INVALID_FORMAT"}]` (the later option), the second is 400 with `errors` exactly `[{field: "payload.questions[0].options[3].text", code: "INVALID_FORMAT"}, {field: "payload.questions[0].options[4].text", code: "INVALID_FORMAT"}]`, the third is 201 with all options exactly as sent (different case, a leading and a trailing space make different options; the same text in two questions is allowed), and the part has exactly one item

#### Scenario: item-test/R2-S8 A value of the wrong JSON type is rejected with its path
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with the payloads: `{"questions": "Q"}`, `{"questions": {}}`, `{"questions": ["Q"]}`, a question with `"text": 5`, a question with `"text": ["Привет"]`, a question with `"options": "A"`, a question with `"options": ["A", "B"]`, and two valid options where the second has `"correct": "yes"` and `"correct": []`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.questions", code: "INVALID_TYPE"}]` for the first two, `[{field: "payload.questions[0]", code: "INVALID_TYPE"}]`, `[{field: "payload.questions[0].text", code: "INVALID_TYPE"}]` for both text cases, `[{field: "payload.questions[0].options", code: "INVALID_TYPE"}]`, `[{field: "payload.questions[0].options[0]", code: "INVALID_TYPE"}]` and `[{field: "payload.questions[0].options[1].correct", code: "INVALID_TYPE"}]` for both `correct` cases, no body contains "Привет", and the part has no item

#### Scenario: item-test/R2-S9 An unknown property is rejected without echoing its name
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with a valid payload that also has: (a) the payload property `"timer": 60`; (b) a question with `"shuffle": true`; (c) an option with `"id": "opt-7731"`; (d) a question with `"points": 2`
- **THEN** all four responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]` (the name is not echoed), and the part has no item

#### Scenario: item-test/R2-S10 A NUL in an option and a lone surrogate in a question are rejected as `payload`
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with a question "Q" whose options are `"a\u0000b"` (correct) and "B", and with a question text `"a\ud800b"` and the options "A" (correct) and "B" (JSON escapes: a NUL and a lone high surrogate are characters of the string)
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "INVALID_FORMAT"}]` (no nested path, not 500), no body contains the rejected value, and the part has no item

#### Scenario: item-test/R2-S11 Limits are checked first, the structure rules after, and all structure errors come together
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with: (a) a question with a text of 501 English letters ("a") and the options "A", "A"; (b) the questions `[{"text": "Q1", "multiple": true, "options": [A, A, null]}, null]` (A is `{"text": "A", "correct": true}`); (c) a question "Q" with `"multiple": true` and the options "A" and "A" (both correct); (d) a question "Q" with the options "A" (correct) and an option with a text of 101 English letters ("a") and `"correct": null`
- **THEN** (a) is 400 with `errors` exactly `[{field: "payload.questions[0].text", code: "TOO_LONG"}]` (the duplicate is not reported yet), (b) has `errors` exactly `[{field: "payload.questions[0].options[1].text", code: "INVALID_FORMAT"}, {field: "payload.questions[0].options[2]", code: "REQUIRED"}, {field: "payload.questions[1]", code: "REQUIRED"}]` (sorted by field), (c) has `errors` exactly `[{field: "payload.questions[0].options[1].text", code: "INVALID_FORMAT"}]`, (d) has `errors` exactly `[{field: "payload.questions[0].options[1].correct", code: "REQUIRED"}, {field: "payload.questions[0].options[1].text", code: "TOO_LONG"}]` (both are Bean Validation errors, sorted by field), and the part has no item

#### Scenario: item-test/R2-S12 `correct` accepts only a JSON boolean
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with one question "Q" whose options are "A" with `"correct": true` and "B" with `"correct"` set to `"true"`, `"TRUE"`, `"false"`, `1`, `0`, `2`, `1.0` and `""`, and one more with `"correct": null`
- **THEN** the responses for `"true"`, `"TRUE"`, `"false"`, `1`, `0`, `2`, `1.0` and `""` are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.questions[0].options[1].correct", code: "INVALID_TYPE"}]`, the response for `null` is 400 with `errors` exactly `[{field: "payload.questions[0].options[1].correct", code: "REQUIRED"}]`, and the part has no item

#### Scenario: item-test/R2-S13 `multiple` accepts only a JSON boolean, and a null value is dropped
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with one question "Q" with the options "A" (correct) and "B" and `multiple` set to `"true"`, `"TRUE"`, `"false"`, `1`, `0`, `2`, `1.0`, `""`, `[]` and `{}`, and then with `multiple` set to `true`, `false` and `null` and with no `multiple`
- **THEN** the responses for the first ten values are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.questions[0].multiple", code: "INVALID_TYPE"}]`, and the last four are 201: `true` and `false` come back exactly as sent, and the `null` case and the case with no `multiple` come back with no `multiple` key (a `null` is dropped, not stored), and the part has exactly the last four items

#### Scenario: item-test/R2-S14 More than one correct option needs `multiple` true
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test` with: (a) one question "Q" with the options "A" (correct), "B" (correct) and "C" and no `multiple`; (b) the same question with `"multiple": false`; (c) the same question with `"multiple": null`; (d) a question "Q" with the options "A" and "A", both correct, and no `multiple`; (e) the question of (a) with `"multiple": true`; (f) four payloads of one question each: with `"multiple": true` and no correct option, with `"multiple": true` and all three options correct, with `"multiple": false` and no correct option and with no `multiple` and one correct option
- **THEN** (a), (b) and (c) are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.questions[0].options", code: "INVALID_FORMAT"}]`, (d) is 400 with `errors` exactly `[{field: "payload.questions[0].options", code: "INVALID_FORMAT"}, {field: "payload.questions[0].options[1].text", code: "INVALID_FORMAT"}]` (sorted by field, both are structure rules), (e) and (f) are 201 with the payload as sent, and the part has exactly five items, those of (e) and (f)

### Requirement: R3 The student view hides the correct options, and a question may have none
`studentView` SHALL return `{"questions": [{"text", "multiple", "options": [{"text"}]}]}` as an allowlist in key order, options in stored order, no `correct` key or index; an unchecked item (R5) adds `unchecked: true` after `questions`; `multiple` is the stored setting (false when absent), never from `correct`. No correct option in a question, or all correct with `multiple`, SHALL be accepted. Corrupt data throws `IllegalStateException`, no stored value in its message (R3-S5).

#### Scenario: item-test/R3-S1 A question with no correct option and one with all options correct are accepted, `multiple` is kept only where sent
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds an item of the type `test` with the payload `{"questions": [{"text": "What do you think?", "options": [{"text": "Yes", "correct": false}, {"text": "No", "correct": false}]}, {"text": "Pick all.", "multiple": true, "options": [{"text": "A", "correct": true}, {"text": "B", "correct": true}, {"text": "C", "correct": true}]}, {"text": "Pick one.", "options": [{"text": "A", "correct": true}, {"text": "B", "correct": false}]}]}` and then edits it with `version` 1 so that the first question's option "Yes" is correct
- **THEN** the add response is 201 with the payload exactly as sent and the edit response is 200 with `version` 2 and the edited payload exactly as sent, and neither payload, stored or listed, has a `multiple` property in the first and the third question (only "Pick all." keeps `"multiple": true`)

#### Scenario: item-test/R3-S2 The student view shows `multiple` from the stored setting, not from the correct marks
- **GIVEN** the `test` type and a payload with five questions (unit level): "Q1" with the options "A" (correct), "B", "C" and no `multiple`; "Q2" with `"multiple": true` and "A" (correct), "B" (correct), "C"; "Q3" with `"multiple": true` and "A", "B" (both not correct); "Q4" with `"multiple": false` and "A" (correct), "B"; "Q5" with `"multiple": null` and "A" (correct), "B"
- **WHEN** `studentView` is called with the payload
- **THEN** the result is `{"questions": [...]}` with exactly the property `questions` and five entries in the same order, each with exactly the properties `text`, `multiple` and `options`, `multiple` is `false`, `true`, `true`, `false` and `false` (the stored setting, with absent and `null` as false, whatever the correct marks), each option has exactly the property `text`, and the options of each question have the stored texts in the stored order

#### Scenario: item-test/R3-S3 The options keep their stored order, "all of the above" stays last
- **GIVEN** the `test` type and the payload with one question "Which are fruits?" with `"multiple": true` and the options "apple" (correct), "pear" (correct), "bread", "all of the above" (in this order) and a second question with the options "c", "a", "b" (all different, "a" correct)
- **WHEN** `studentView` is called twice with the payload
- **THEN** both views are equal, the first question's option texts are exactly `["apple", "pear", "bread", "all of the above"]` and the second's are exactly `["c", "a", "b"]` (not sorted, not shuffled)

#### Scenario: item-test/R3-S4 The serialised student view contains no correct mark, in English and Russian
- **GIVEN** the `test` type and two payloads: an English one with the questions "Past of go?" (options "went" correct, "goed") and "Pick verbs." (with `"multiple": true`, options "run" correct, "walk" correct, "table"), and a Russian one with "Столица России?" (options "Москва" correct, "Ёж") and "Выберите глаголы." (with `"multiple": true`, options "бежать" correct, "идти" correct, "стол"), with no text containing the word "correct" or "multiple"
- **WHEN** each payload's student view is serialised to JSON with the application's JSON mapper
- **THEN** the JSON of each view is an object with the property `questions`, each question has the keys `text`, `multiple`, `options` in this order, each option is exactly `{"text": ...}`, the JSON contains no `correct` property name, no `true` or `false` other than the values of `multiple`, and every text appears exactly

#### Scenario: item-test/R3-S5 The student view of corrupt data throws
- **GIVEN** the `test` type and payload records built directly (not validated): (a) a `null` question; (b) a question with a `null` `text`; (c) a question with `null` `options`; (d) a `null` option; (e) an option with a `null` `text`; (f) an option with a `null` `correct`; (g) a payload with a `null` `questions` list (`new TestPayload(null)`); (h) a `null` payload (a stored JSON `null`)
- **WHEN** `studentView` is called with each payload
- **THEN** each call throws `IllegalStateException` and returns no view, and no message contains a stored text

#### Scenario: item-test/R3-S6 The student view is the same whatever the answer key
- **GIVEN** the `test` type and three payloads (unit level) with the same question texts, options, order and `multiple`: the question "Which are right?" with `"multiple": true` and the options "A", "B", and the question "Pick one." with `"multiple": false` and the options "A", "B", "C"; and the answer keys: in the first payload "A" and "B" are correct in the first question and "A" in the second, in the second payload only "A" is correct in the first question and "B" in the second, in the third payload no option is correct in the first question and "C" is correct in the second
- **WHEN** `studentView` is called with each payload and each view is serialised to JSON with the application's JSON mapper
- **THEN** the three views are equal and the three JSON strings are identical, the first question has `multiple` `true` and the second `false` in all of them, and nothing in a view tells which option is correct, or how many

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
