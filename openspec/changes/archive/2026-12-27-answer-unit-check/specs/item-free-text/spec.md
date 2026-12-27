## MODIFIED Requirements

### Requirement: R3 A student answers a free-text item with one string and the answer stays unchecked
The type `free-text` SHALL be answerable, not auto-checked, through answers R2 with `{answer: string}`, stored as sent. `answer` missing, null or only whitespace (`isWhitespace` or `isSpaceChar`, so U+00A0) is `REQUIRED`; a non-string `INVALID_TYPE`; over `maxLength` (10000 when absent) `TOO_LONG`, below `minLength` `TOO_SHORT`, a NUL or lone surrogate `INVALID_FORMAT`, in UTF-16 units, one error. The `result` is always `unchecked`; `marks` and `acceptedAnswers` are `null`.

#### Scenario: item-free-text/R3-S1 A valid answer is stored as sent and unchecked, and the student reads it with no marks
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with a lesson open for her holding the free-text item "My day" with the prompt "Describe your day." (`minLength` 10, `maxLength` 200), and the injected clock fixed
- **WHEN** Anna submits `{"answer": "  I get up at 7.\nThen I eat.  "}` and then reads the answers of the lesson
- **THEN** the submit is 200 with exactly the properties `itemId`, `result`, `submittedAt`, `complete` and `units`, `result` is "unchecked", `complete` is true, `units` is null, and its body contains no "get up"; the read is 200 with one entry with exactly the properties of an entry of answers R8, among them `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers` and `marks`: the result `unchecked`, the answer exactly "  I get up at 7.\nThen I eat.  " (spaces and newline kept), `itemChanged` false, and `acceptedAnswers` and `marks` present and `null`

#### Scenario: item-free-text/R3-S2 A resubmit in Russian overwrites the row and stays unchecked
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with a lesson open for her holding the free-text item "Сочинение" with the prompt "Опишите лес." (no limits), and the injected clock fixed
- **WHEN** "Анна Иванова" submits `{"answer": "Ёлка и ёж в лесу."}` and reads the answers, the clock is advanced by one minute, and she submits `{"answer": "Тихий лес."}` and reads again
- **THEN** both submits are 200 with the result `unchecked`; the first read has one entry with the answer "Ёлка и ёж в лесу." and the result `unchecked`; the second read has one entry with the answer "Тихий лес.", the result `unchecked` and a later `submittedAt`, and `answers` has one row

#### Scenario: item-free-text/R3-S3 A missing, blank, non-string or forbidden answer is refused at `answer` without echo
- **GIVEN** a logged-in student with an open lesson holding a free-text item with no limits, and the log output being captured
- **WHEN** the student submits `{}`, `{"answer": null}`, `{"answer": ""}`, `{"answer": "   \n\t"}`, `{"answer": "\u00a0\u2007\u202f"}`, an empty body, the JSON `null`, `{"answer": 5}`, `{"answer": true}`, `{"answer": ["text"]}`, `{"answer": {}}`, `{"answer": "secret\u0000text"}` and `{"answer": "secret\ud800text"}`
- **THEN** the responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "REQUIRED"}]` for the first seven, `[{field: "answer", code: "INVALID_TYPE"}]` for the next four and `[{field: "answer", code: "INVALID_FORMAT"}]` for the last two; no body or captured log output contains "secret" or `rejectedValue`; and `answers` has no row

#### Scenario: item-free-text/R3-S4 The length limits count UTF-16 units of the string as sent, and one error is given in a fixed order
- **GIVEN** a logged-in student with an open lesson holding a free-text item "Short" with `minLength` 5 and `maxLength` 10
- **WHEN** the student submits to the item the answers "abcd", "abcde", "abcdefghij", "abcdefghijk", "ab   " (three spaces), "😀😀😀😀😀" (10 units), "😀😀😀😀😀😀" (12 units), "a\u0000" and "abcdefghijk\u0000"
- **THEN** the responses are 400 with `errors` exactly `[{field: "answer", code: "TOO_SHORT"}]` for the first, 200 for the second and third, `TOO_LONG` for the fourth, 200 for "ab   " (five units, spaces count), 200 for the five emoji, `TOO_LONG` for the six emoji, `TOO_SHORT` for "a\u0000" (the length check comes before the character check) and `TOO_LONG` for the last (one error only, in the order `TOO_LONG`, `TOO_SHORT`, `INVALID_FORMAT`); none echoes a sent value, and the stored answer is the five-emoji string

#### Scenario: item-free-text/R3-S5 Only one limit set, or none, gives the other limit its default, and 10000 units is the top
- **GIVEN** a logged-in student with an open lesson holding three free-text items: "OnlyMax" with `maxLength` 3, "OnlyMin" with `minLength` 4 and "NoLimits"
- **WHEN** the student submits "a" and "abcd" to "OnlyMax", "abc" and "abcd" to "OnlyMin", and to "NoLimits" "x" repeated 10000 times, "x" repeated 10001 times and " "
- **THEN** "a" to "OnlyMax" is 200 (no minimum beyond non-blank) and "abcd" is 400 `[{field: "answer", code: "TOO_LONG"}]`; "abc" to "OnlyMin" is 400 `[{field: "answer", code: "TOO_SHORT"}]` and "abcd" is 200; to "NoLimits" the 10000 units are 200, the 10001 units are 400 `[{field: "answer", code: "TOO_LONG"}]` (the body is under 64 KiB, so not 413) and " " is 400 `[{field: "answer", code: "REQUIRED"}]`

#### Scenario: item-free-text/R3-S6 The teacher reads the answer with the item as answered, after an edit, with no marks
- **GIVEN** teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, and a lesson open for her holding the free-text item "My day" with the prompt "Describe your day." answered by Anna with `{"answer": "I get up at 7."}`; teacher A then edits the item to version 2 with the title "My week" and a new prompt
- **WHEN** teacher A reads Anna's answers of the lesson and Anna reads her own
- **THEN** both responses are 200 with one entry each; the teacher's entry has exactly the properties of an entry of answers R9, among them `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks` and `item`; in both the result is `unchecked`, the answer "I get up at 7.", `itemChanged` true, and `acceptedAnswers` and `marks` are `null`; the teacher's `item` has the type "free-text", the title "My day" and the payload as answered

#### Scenario: item-free-text/R3-S7 The answer text never reaches the log
- **GIVEN** a logged-in student with an open lesson holding a free-text item with `maxLength` 50, and the log output being captured
- **WHEN** the student submits the distinctive answer "тайныйтекст про мою семью", then a string "toolongsecret" repeated 10 times, then the broken JSON `{"answer": "brokensecret"`, then "secretanswer3" after the teacher closes the lesson, and the student and the teacher read the answers
- **THEN** the responses are 200, 400, 400 and 404, the reads are 200, and the captured log output contains none of "тайныйтекст", "toolongsecret", "brokensecret", "secretanswer3" and no item payload text, and it may contain the ids, the result and the sizes

#### Scenario: item-free-text/R3-S8 A student answers only a free-text item of a lesson open for them, and only their own teacher's
- **GIVEN** teacher A with the student "Anna" assigned to the course "English B1" with the lesson "Greetings" open for her and the lesson "Food" closed for her, each with a free-text item, and teacher B with the student "Борис" assigned to the course "Грамматика" with a lesson open for him holding a free-text item
- **WHEN** Anna submits `{"answer": "hello"}` to the item of "Food", to B's item with B's course and lesson ids, and to the item of "Greetings"; "Борис" submits to A's item with A's ids; teacher A submits to the item of "Greetings"; and teacher B reads Anna's answers of "Greetings"
- **THEN** the first two and the fourth responses are 404 `NOT_FOUND` with no `errors` property and equal bodies, the third is 200, the fifth is 403 `FORBIDDEN`, the last is the same 404 as the first, and `answers` has only Anna's row for the item of "Greetings"
