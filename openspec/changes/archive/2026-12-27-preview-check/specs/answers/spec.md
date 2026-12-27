# Spec Delta

## ADDED Requirements

### Requirement: R30 A teacher checks an answer of an own item without storing it
`POST /api/teacher/courses/{courseId}/lessons/{lessonId}/items/{itemId}/check` SHALL check `{answer}` on any own item, hidden or teacher-only, by R2/R31 without limit or lock, storing and announcing nothing. 200 `no-store` `{result, marks (R8), acceptedAnswers, units: [{key, mark, attemptsMax (R31), acceptedAnswers}]}`. Empty unit: null `mark`, wrong in `marks`; all-empty lists units. 403, 401, 404 (not own, unanswerable), 413, 400 malformed, 409 `ITEM_NOT_CHECKABLE` (photo, voice), 400 invalid.

#### Scenario: answers/R30-S1 A right answer gives the result, the marks, the accepted answers and the units
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en"), its lesson "Greetings" holding the gap-fill item "Cats" with the gaps ("cat", "kitty") and ("mat", "rug") and no `maxAttempts`
- **WHEN** teacher A checks `{"answer": ["kitty", "rug"]}` on "Cats"
- **THEN** the response is 200 with the header `Cache-Control` exactly `no-store` and exactly the properties `result`, `marks`, `acceptedAnswers` and `units`; `result` is "correct", `marks` ["correct", "correct"], `acceptedAnswers` [["cat", "kitty"], ["mat", "rug"]]; `units` has two entries with exactly `key`, `mark`, `attemptsMax` and `acceptedAnswers`: "0", "correct", null, ["cat", "kitty"] and "1", "correct", null, ["mat", "rug"]

#### Scenario: answers/R30-S2 A wrong and partly empty answer marks the empty unit null in units and wrong in marks
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target), holding the gap-fill item "Звери" with the gaps ("кот"), ("пёс") and ("дом") and `maxAttempts` 5
- **WHEN** teacher A checks `{"answer": ["кот", "кит", ""]}`
- **THEN** the response is 200 with `result` "wrong", `marks` ["correct", "wrong", "wrong"], `acceptedAnswers` [["кот"], ["пёс"], ["дом"]]; the `units` "0", "1" and "2" have the marks "correct", "wrong" and null, `attemptsMax` 5 each, and the `acceptedAnswers` ["кот"], ["пёс"] and ["дом"]

#### Scenario: answers/R30-S3 An all-empty answer has no result but lists its units
- **GIVEN** a logged-in teacher A with a course (instruction "en", target "en") holding a gap-fill item with the gaps ("cat") and ("mat"), and a sort item with the columns "Animals" ("cat", "dog") and "Things" ("table")
- **WHEN** teacher A checks `{"answer": ["", "  "]}` on the gap-fill item and `{"answer": [[], []]}` on the sort item
- **THEN** both are 200 with `result` null; the gap-fill response has `marks` ["wrong", "wrong"], `acceptedAnswers` [["cat"], ["mat"]] and the units "0" and "1" with `mark` null and their accepted answers; the sort response has `marks` [] and `acceptedAnswers` [], and three units, in any order, keyed "cat", "dog" and "table", each with `mark` null, `attemptsMax` null and the title of its column as `acceptedAnswers`

#### Scenario: answers/R30-S4 For every automatically checked type the check equals a first submit
- **GIVEN** teacher A with the course "Русский язык" (instruction "ru", no target), a student assigned to it with an open lesson holding one item of each of these types, each with `maxAttempts` 5 and no answer: gap-fill (gaps ("кот"), ("пёс"), ("дом")); gap-fill-word-box (gaps "кот", "пёс", "лес", extra word "ёж"); dropdown (options ("был", "была", "были") with 1 right, then ("шла", "шёл") with 0 right); test (a three-option question with option 1 right, a `multiple` question with options 0 and 2 right, a `multiple` question with no right option); true-false with `allowNotStated` (right "true", "false", "not-stated"); matching ("Зверь"-"ёж", "Дерево"-"ёлка", "Здание"-"дом"); sort (columns "Живое": "кот", "пёс"; "Неживое": "стол"); numeric (answers 1 and 2.5); reorder (sentences "я", "иду", "домой" and "он", "спит"); label-pictures in the mode "type" (pictures labelled "кот" with the further answer "котик" and the caption "Кто это?", and "пёс")
- **WHEN** for each item teacher A checks an answer, then the student submits the same answer and teacher A reads the student's answers (R9). The answers, in the order of the types: `["кот","кит",""]`, `["пёс",null,"лес"]`, `[1,null]`, `[[1],null,null]`, `["true","true",null]`, `["ёж","дом",null]`, `[["кот","стол"],[]]`, `["1.0"," "]`, `[["я","иду","домой"],null]`, `["котик",null]`
- **THEN** every check, submit and read is 200; for every item the check's `result` ("wrong" for each) equals the submit's, its `marks` and `acceptedAnswers` equal those of the R9 entry, and its `units` have the same `key`, `mark`, `attemptsMax` and `acceptedAnswers` in the same order as the units of the R9 entry
- **AND** the `attemptsMax` of the units are, in the order of the types: 5, 5, 5; 3, 3, 3; 2 and 1; 2, 5, 5; 2, 2, 2; 2, 2, 2; 1 for each of the three words; 5, 5; 5, 5; 5, 5
- **AND** the sort `marks` are ["correct", "wrong"] and its `acceptedAnswers` [["Живое"], ["Неживое"]] (the placed words only) while its `units` list all three words; the label-pictures `acceptedAnswers` are [["кот", "котик"], ["пёс"]]

#### Scenario: answers/R30-S5 Checks are never refused or counted, whatever the limit and the homework say
- **GIVEN** a gap-fill item (gap ("cat")) with `maxAttempts` 1 of teacher A, in an `on review` homework of a student whose wrong stored answer has used up the attempt
- **WHEN** teacher A checks ["dog"], ["cow"], ["hen"] and ["cat"] on the item, one after another
- **THEN** all four are 200 with `attemptsMax` 1 and the unit's `acceptedAnswers` ["cat"] and the response's `acceptedAnswers` [["cat"]], the results being "wrong", "wrong", "wrong" and "correct", and the student's answer row and its counts are unchanged

#### Scenario: answers/R30-S6 An item that is not checked automatically gives unchecked and three nulls
- **GIVEN** a logged-in teacher A with a free-text item "Напишите о себе" and a test item with `unchecked` true and one question
- **WHEN** teacher A checks `{"answer": "Меня зовут Анна"}` on the first and `{"answer": [null]}` on the second, and then `{"answer": "  "}` on the first
- **THEN** the first two are 200 with exactly `result` "unchecked", `marks` null, `acceptedAnswers` null and `units` null; the third is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "REQUIRED"}]`

#### Scenario: answers/R30-S7 A photo or voice item cannot be checked
- **GIVEN** a logged-in teacher A with a photo-answer item and a voice-recording item of an own course
- **WHEN** teacher A sends to each `{"answer": {"mediaId": "x"}}`, `{}`, `{"answer": null}` and `{"answer": "x"}`, then the broken JSON `{"answer":` and a body of 65537 bytes
- **THEN** the first four to each are 409 `ITEM_NOT_CHECKABLE` with no `errors` property, the broken JSON is 400 `MALFORMED_REQUEST` and the 65537 bytes are 413 `FILE_TOO_LARGE`

#### Scenario: answers/R30-S8 An item that takes no answer is not found
- **GIVEN** a logged-in teacher A with a lesson holding a theory item, an embed item, a link item and a gap-fill item (gap ("cat"))
- **WHEN** teacher A checks `{"answer": ["cat"]}`, the broken JSON `{"answer":` and a body of 65537 bytes on each of the first three, and `{"answer": ["cat"]}` on the gap-fill item
- **THEN** the nine responses of the first three are 404 `NOT_FOUND` with no `errors` property and bodies equal to each other, and the last is 200

#### Scenario: answers/R30-S9 Another teacher's item and wrong or malformed ids are one 404
- **GIVEN** teacher A with the courses "English B1" (lessons "Greetings" and "Food", each with a gap-fill item) and "English B2" (lesson "Travel" with a gap-fill item), and teacher B with the course "Грамматика", the lesson "Глагол" and a gap-fill item
- **WHEN** teacher A checks a valid answer through B's course, lesson and item ids; through A's course with B's lesson and item; through A's course and lesson with B's item; through B's course with A's lesson and item; through "English B1" with "Travel" and its item; through "Greetings" with the item of "Food"; with an unknown id and with the ids "abc" and "123" in each of the course, lesson and item places; and on the item of "Greetings"; and teacher B checks A's item through A's ids; and teacher A sends the broken JSON and 65537 bytes to B's item
- **THEN** the last check of teacher A's own item is 200; every other response is 404 `NOT_FOUND` with no `errors` property, the bodies are equal to each other and none contains a title or an accepted answer

#### Scenario: answers/R30-S10 Teacher-only, hidden, closed and unassigned do not stop the check
- **GIVEN** teacher A with the course "English B1" with no student and a lesson closed for all students, holding a teacher-only gap-fill item, a gap-fill item in a hidden part and a plain gap-fill item, each with the gap ("cat")
- **WHEN** teacher A checks ["cat"] on each of the three
- **THEN** all three are 200 with `result` "correct"

#### Scenario: answers/R30-S11 A check stores and announces nothing
- **GIVEN** teacher A with a student, "Анна Иванова", with an open lesson holding a gap-fill item (gap ("кот")) she answered wrongly and the teacher commented, a second gap-fill item she has not answered, and a free-text item whose answer waits for a check; all three in a `new` homework; and the teacher's and the student's streams open on an active session on the lesson
- **WHEN** teacher A checks the right answer on both gap-fill items and a text on the free-text item
- **THEN** all are 200; the `answers` rows (answer, result, `attempts`, `submittedAt`, comment and `previous`), the homework and the notifications are unchanged; the teacher's reads of her answers, her progress and her unchecked list are equal to those before; and no stream receives an event for the checks

#### Scenario: answers/R30-S12 Only a teacher's own session with a CSRF token is served
- **GIVEN** teacher A with a gap-fill item, a student of teacher A assigned to the course, an admin, a client with no session, and teacher B with an item and a valid session, then deactivated by the admin
- **WHEN** the student and the admin check the item of teacher A, teacher A sends the check without the CSRF token, a client with no session sends it with a valid CSRF token, teacher B checks their own item, and then teacher A checks the item
- **THEN** the student and the admin get 403 `FORBIDDEN`, teacher A without the token 403 `CSRF_INVALID`, the client with no session and teacher B 401 `UNAUTHENTICATED`, and the last check is 200

#### Scenario: answers/R30-S13 A body over 64 KiB is refused after the lookup
- **GIVEN** a logged-in teacher A with a gap-fill item (gap ("cat"))
- **WHEN** teacher A sends a body of exactly 65536 bytes (the valid JSON `{"answer": ["cat"]}` padded with spaces), a body of 65537 bytes, and a body of 65537 bytes to an unknown item id
- **THEN** the responses are 200, 413 `FILE_TOO_LARGE` with `limitBytes` 65536 and no `errors` property, and 404 `NOT_FOUND`

#### Scenario: answers/R30-S14 A bad body is refused as the student's submit refuses it
- **GIVEN** a logged-in teacher A with a gap-fill item with the gaps ("cat") and ("mat") and a matching item with the pairs ("Anna", "chess") and ("Ben", "swimming")
- **WHEN** teacher A sends to the gap-fill item: the broken JSON `{"answer":`, the JSON with trailing tokens `{"answer":["a","b"]} xyz`, an empty body, the JSON `null`, `{}`, `{"answer": null}`, `{"answer": ["a"]}`, `{"answer": ["a", "b", "c"]}`, `{"answer": ["a", null]}`, `{"answer": "ab"}`, `{"answer": ["a\u0000", "b"]}`, `{"answer": ["cat", "mat"], "extra": 1}` and, with the content type `text/plain`, `{"answer": ["cat", "mat"]}`; and `{"answer": ["chess", "chess"]}` to the matching item
- **THEN** the first two are 400 `MALFORMED_REQUEST` with no `errors` property; the next four are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "REQUIRED"}]`; the next five have exactly `answer` `TOO_SHORT`, `answer` `TOO_LONG`, `answer[1]` `REQUIRED`, `answer` `INVALID_TYPE` and `answer[0]` `INVALID_FORMAT`; the two gap-fill bodies after them are 200; the matching check is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer[1]", code: "INVALID_FORMAT"}]`

#### Scenario: answers/R30-S15 The current item and the course languages decide
- **GIVEN** teacher A with a gap-fill item (gap ("cat")) they have read, then edited to the gap ("dog"), and gap-fill items with the gap ("ёлка") in a course of instruction "ru" with no target and in a course of instruction "en" and target "en"
- **WHEN** teacher A checks ["dog"] and ["cat"] on the edited item and ["Елка"] on both of the other items
- **THEN** all are 200; "dog" is `correct` and "cat" `wrong`, both with `acceptedAnswers` [["dog"]]; "Елка" is `correct` in the Russian course and `wrong` in the English one

#### Scenario: answers/R30-S16 No answer text reaches the log
- **GIVEN** a logged-in teacher A with a gap-fill item with the gap ("секретныйключ") and teacher B with a gap-fill item, and the log output being captured
- **WHEN** teacher A checks ["секретныйответ"], a string "badsecret" repeated 201 times, the broken JSON `{"answer": ["brokensecret"` and ["secretanswer3"] on B's item
- **THEN** the responses are 200, 400, 400 and 404, and the captured log output contains none of "секретныйответ", "badsecret", "brokensecret", "secretanswer3" and "секретныйключ" and no item payload text

#### Scenario: answers/R30-S17 An all-right answer and a partly placed sort answer equal a first submit
- **GIVEN** teacher A with the course "Русский язык" (instruction "ru", no target), a student assigned to it with an open lesson holding, each with `maxAttempts` 5 and no answer: a dropdown (options ("был", "была", "были") with 1 right, then ("шла", "шёл") with 0 right); a test (a three-option question with option 1 right, a `multiple` question with options 0 and 2 right, a `multiple` question with no right option); and two sort items "S" and "T", each with the columns "Живое": "кот", "пёс" and "Неживое": "стол"
- **WHEN** for each item teacher A checks an answer, then the student submits the same answer and teacher A reads the student's answers (R9). The answers are `[1,0]` for the dropdown, `[[1],[0,2],[]]` for the test, `[["кот","пёс"],["стол"]]` for "S" and `[["кот"],["стол"]]` for "T"
- **THEN** every check, submit and read is 200; for every item the check's `result` equals the submit's, its `marks` and `acceptedAnswers` equal those of the R9 entry, and its `units` have the same `key`, `mark`, `attemptsMax` and `acceptedAnswers` in the same order as the units of the R9 entry
- **AND** the `result` is "correct" for the dropdown, the test and "S" and "wrong" for "T"
- **AND** the `marks` are all "correct": two for the dropdown, three for the test, three for "S" and two for "T"
- **AND** every unit's `mark` is "correct", the third test question's (selection `[]`) included, except the unit "пёс" of "T", whose `mark` is null
