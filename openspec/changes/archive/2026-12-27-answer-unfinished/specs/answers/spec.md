## ADDED Requirements

### Requirement: R25 A student stores and deletes an unfinished answer
`PUT` and `DELETE .../items/{itemId}/answer/unfinished` SHALL store `{"answer": <JSON>}`, not checked against the type, as the student's unfinished answer, or delete it: 204. Lookup as R2 (a file-linking type: 404), then 413, 400 (also if unstorable or too big to read back), 409 `HOMEWORK_LOCKED`; a `PUT` with nothing filled or new against the stored answer deletes; 409 `NO_ATTEMPTS_LEFT` if every unit is finished (R31). A submit trims it; a writing one bars another payload's row from the send.

#### Scenario: answers/R25-S1 A save stores the value as sent and a second save replaces it
- **GIVEN** a logged-in student "Анна Иванова" with an open Russian lesson holding a gap-fill item with two gaps and no answer, and the injected clock fixed
- **WHEN** she sends `PUT` of `{"answer": ["ко", ""]}`, and after the clock is moved on `{"answer": ["кот 🙂", "до"]}`
- **THEN** both responses are 204 with no body, one unfinished row holds ["кот 🙂", "до"] with the item's version, the item's payload of that moment and the time of the second save, `answers` has no row, and the item's attempts are not counted

#### Scenario: answers/R25-S2 A value of any shape is stored without a check
- **GIVEN** a student with an open English lesson holding a gap-fill item with two gaps, a numeric item with two questions, a dropdown item and a free-text item with `minLength` 20
- **WHEN** the student saves `{"answer": ["a"]}` to the gap-fill item, `{"answer": ["5", "-"]}` to the numeric item, `{"answer": {"x": 5}}` to the dropdown item and `{"answer": "Hi"}` to the free-text item
- **THEN** all are 204 and each row holds exactly the sent value

#### Scenario: answers/R25-S3 A missing or null answer is a validation error and a broken body is malformed
- **GIVEN** a student with an open lesson holding a gap-fill item with a stored unfinished answer
- **WHEN** the student sends `PUT` with `{}`, `{"answer": null}`, an empty body, the JSON `null`, `[]`, `{"answer":` and `{"answer": ["a"]} xyz`
- **THEN** the first five are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "REQUIRED"}]`, the last two are 400 `MALFORMED_REQUEST` with no `errors` property (as R2), and the unfinished row is unchanged

#### Scenario: answers/R25-S4 What cannot be stored is refused and never echoed
- **GIVEN** a student with an open lesson holding a gap-fill item, and the log output being captured
- **WHEN** the student sends `PUT` with a string holding U+0000, a string holding a lone surrogate, a property name holding U+0000 deep in an object, a property name holding a lone surrogate, the number `1e400`, the number `1e1000000` inside a list, each in `answer`
- **THEN** every response is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "INVALID_FORMAT"}]`, no body holds a sent character or number, no unfinished row exists, and the log holds none of the sent text and no database error

#### Scenario: answers/R25-S5 The lookup comes first and a miss is one 404
- **GIVEN** a student "Anna" with a lesson "Open" holding a gap-fill item and a theory item and a closed lesson "Shut" holding a gap-fill item, a teacher-only item and an item of a hidden part in "Open", a student "Вера" assigned to no course, teacher B's student "Борис" with an item, and a student removed by their teacher
- **WHEN** Anna sends `PUT` and `DELETE`, the `PUT` once with a valid body and once with 65537 bytes, to the item of "Shut", the theory item, the teacher-only item, the hidden item, an item of another lesson through "Open", B's item, unknown and malformed ids; "Вера" and the removed student send them for "Open"; and "Борис" sends them with A's ids
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and equal bodies, and no unfinished row exists or has changed

#### Scenario: answers/R25-S6 A teacher, an admin and a visitor are refused
- **GIVEN** teacher A, an admin, a client with no session and a student's item with a stored unfinished answer
- **WHEN** each sends `PUT` and `DELETE` for the item and for an unknown item id
- **THEN** teacher A and the admin get 403 `FORBIDDEN`, the client 401 `UNAUTHENTICATED`, and the row is unchanged

#### Scenario: answers/R25-S7 A voice or photo item has no unfinished answer
- **GIVEN** a student with an open lesson holding a voice-recording item and a photo-answer item
- **WHEN** the student sends `PUT` of `{"answer": ["x"]}` and `DELETE` to each
- **THEN** all four are 404 `NOT_FOUND` with no `errors` property and no unfinished row exists

#### Scenario: answers/R25-S8 The refusals come in the order of 413, 400 and the homework lock
- **GIVEN** a gap-fill item in an `on review` homework of a student with a stored answer ["cat"] and an unfinished row ["do"] created directly
- **WHEN** the student sends a body of 65537 bytes of broken JSON, `{"answer": ["a\u0000"]}`, `{"answer": ["cat"]}` (equal to the stored answer) and `DELETE`
- **THEN** the responses are 413 `FILE_TOO_LARGE` with `limitBytes` 65536, 400 `VALIDATION_FAILED` `INVALID_FORMAT`, 409 `HOMEWORK_LOCKED` and 409 `HOMEWORK_LOCKED`, and the unfinished row and the answer are unchanged

#### Scenario: answers/R25-S9 A value equal to the stored answer deletes the row
- **GIVEN** a gap-fill item and a free-text item with a stored answer and an unfinished row each, the gap-fill item then edited in its title only and the free-text item in its payload
- **WHEN** the student saves to each a value equal to its stored answer, and repeats it
- **THEN** all are 204, no unfinished row remains and both answers are unchanged

#### Scenario: answers/R25-S10 A value with nothing filled deletes the row
- **GIVEN** stored unfinished rows of a student for a gap-fill, a dropdown, a reorder, a sort, a test and a free-text item, with no stored answer
- **WHEN** the student saves `["", "  "]`, `[null]`, `[[], ["", ""]]`, `[[], []]`, `[null]` and `""` in that order, and one more `""` to an item with no row
- **THEN** all are 204 and no unfinished row remains

#### Scenario: answers/R25-S11 A value whose filled units all equal the stored ones deletes the row
- **GIVEN** a three-gap gap-fill item with a stored answer ["кот", "дым", ""] and a sort item with a stored answer that holds two of its three words, each with an unfinished row
- **WHEN** the student saves ["кот", "", ""] to the gap-fill item and to the sort item one of the placed words in its stored column with the others left out
- **THEN** both are 204, both rows are gone and the answers and their attempts are unchanged

#### Scenario: answers/R25-S12 One filled unit that differs keeps the whole value
- **GIVEN** two two-gap items with stored answers, one with ["кот", "дым"] then edited in its payload and one with ["кот", ""] then edited in its title only, and a free-text item with a stored answer "A house"
- **WHEN** the student saves ["кот", "дом"] to the title-edited item, ["кот", ""] to the payload-edited item and "A house." to the free-text item
- **THEN** all are 204 and each unfinished row holds the sent value

#### Scenario: answers/R25-S13 A save when every unit is finished is refused
- **GIVEN** one-gap and two-gap gap-fill items: one with `maxAttempts` 1 and a wrong answer of 1 attempt, one with no limit and both gaps right, one with `maxAttempts` 1 whose correct answer was stored before unit counts existed with `attempts` 1
- **WHEN** the student saves a different value to each
- **THEN** each response is 409 `NO_ATTEMPTS_LEFT` with no `errors` property and no unfinished row exists

#### Scenario: answers/R25-S14 An open unit, a redo item, an edited item and no stored answer allow a save
- **GIVEN** a two-gap item with `maxAttempts` 1 with one gap used up and one not sent, a used-up item with the state `redo` in a `returned` homework, a used-up item then edited in its payload, a limited item with no stored answer, and an answered free-text item and unchecked test
- **WHEN** the student saves a different value to each
- **THEN** all are 204 and each has an unfinished row

#### Scenario: answers/R25-S15 A save of the stored value after the last attempt is not an error
- **GIVEN** a one-gap item with `maxAttempts` 1 with a wrong answer ["кит"] and its attempt used, and an unfinished row ["ки"] created directly
- **WHEN** the student saves ["кит"]
- **THEN** the response is 204 and the unfinished row is gone

#### Scenario: answers/R25-S16 A delete removes the row and a repeat is 204
- **GIVEN** a student with an unfinished row and a stored answer for an item, and another student with a row for the same item
- **WHEN** the first student sends `DELETE` twice
- **THEN** both are 204 with no body, the first row is gone, the stored answer and the other student's row are unchanged

#### Scenario: answers/R25-S17 A save that arrives after a newer submit is kept
- **GIVEN** a free-text item to which the student has submitted "new text"
- **WHEN** a save of "old text" then arrives
- **THEN** it is 204, the unfinished row holds "old text" and the stored answer stays "new text" (the server does not order them)

#### Scenario: answers/R25-S18 No answer text reaches the log
- **GIVEN** a student with a gap-fill item, and the log output being captured
- **WHEN** the student saves ["секретныйчерновик"], saves a value too long for 65536 bytes holding "badsecret", saves `{"answer": ["brokensecret"`, reads the unfinished answers and deletes it, and teacher A reads them
- **THEN** the captured log holds none of those strings and no item payload text, and it may hold ids and sizes

#### Scenario: answers/R25-S19 Unfinished answers go with their data
- **GIVEN** unfinished rows of students for items that are then removed by an item delete, a part delete, a lesson delete, a course delete, an unassign, a student removal and a teacher deactivation
- **WHEN** each removal is done
- **THEN** every row of the removed item or assignment is gone, rows of other items and students stay, and no removal is a 500

#### Scenario: answers/R25-S20 A closed lesson, a hidden item and a move inside the lesson keep the row
- **GIVEN** an unfinished row of a student for each of three items of a lesson
- **WHEN** teacher A closes the lesson, marks one item teacher-only, hides the part of another and moves the third to another part of the same lesson
- **THEN** all three rows stay, and after the lesson is opened and the items are shown again the student reads them

#### Scenario: answers/R25-S21 An unfinished answer is in no answer read, list or count
- **GIVEN** a student with unfinished rows and no answers for a gap-fill item, a free-text item and a test item of an open lesson, the gap-fill one in a homework
- **WHEN** the student reads the lesson results, progress and homework list, and teacher A reads the student's results, unchecked list, progress and homework, the group's lesson results and members
- **THEN** no read shows an answer entry for those items, the unchecked list is empty, and every count of answered, correct, wrong and unchecked items is as with no row

#### Scenario: answers/R25-S22 A verdict and a comment do not reach an unfinished answer
- **GIVEN** an unfinished row and no answer for a free-text item
- **WHEN** teacher A sends `PUT` and `DELETE` of the verdict and of the comment for it
- **THEN** each is 404 `NOT_FOUND` as with no answer and the row is unchanged

#### Scenario: answers/R25-S23 Two saves at once leave one row
- **GIVEN** an item with no unfinished row and one with a row, the test holding the student's row
- **WHEN** two saves of different values to the item wait and are released
- **THEN** both are 204, one row holds one of the two values, and no response is a 500

#### Scenario: answers/R25-S24 A save racing a submit of the same value ends with no row
- **GIVEN** a gap-fill item with no limit, the test holding the student's row
- **WHEN** a submit of ["кот"] and a save of ["кот"] are sent in each order and released
- **THEN** both succeed in both orders, the answer is stored and counted once, no unfinished row remains, and no response is a 500

#### Scenario: answers/R25-S25 A save racing an item edit, delete or move ends in one order
- **GIVEN** items of an open lesson and the test holding the teacher row
- **WHEN** a save and the teacher's payload edit, item delete or move to another lesson are sent in each order and released
- **THEN** with the save first it is 204 and the teacher's request succeeds, the row staying after the edit and gone after the delete and the move; with the teacher first the save is 204 after the edit, holding the new payload, and 404 after the delete and the move; no response is a 500

#### Scenario: answers/R25-S26 A save racing an unassign never gives a 500
- **GIVEN** a student assigned to a course with an open lesson, the test holding the teacher row
- **WHEN** a save and the unassign are sent in each order and released
- **THEN** the unassign is 204, the save is 204 or the uniform 404, and no unfinished row of the student remains

#### Scenario: answers/R25-S27 An empty test selection is a value to a save
- **GIVEN** a test item with two questions, the first with one right option and the second with none, and no answer, and another such item with a stored answer [[1], [0]]
- **WHEN** the student saves [[], null] to the first and [[1], []] to the second, and [null, []] to the first
- **THEN** all are 204 and each row holds the sent value after each save, for a question with and without a right option alike

#### Scenario: answers/R25-S28 A value retyped after the answer key was corrected is kept
- **GIVEN** a one-gap item with no limit and a stored wrong answer ["A"], then corrected by the teacher so that "A" is accepted
- **WHEN** the student saves ["A"]
- **THEN** it is 204, the unfinished row holds ["A"] with the corrected payload, and the stored answer is unchanged

#### Scenario: answers/R25-S29 A number or a depth that could not be read back is refused, a long fraction is kept
- **GIVEN** a student with an open lesson holding a gap-fill item, and the log output being captured
- **WHEN** the student saves `[1e-1000000]`, `[1e-99999999999]` and a text nested in 33 lists, then a text nested in 32 lists, and then `[0.<500 digits>]`, the unfinished answers being read by the student and by teacher A after each of the last two
- **THEN** the first three are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "INVALID_FORMAT"}]` and leave no row, the last two are 204 and both reads are 200 with the equal value, and the log holds none of the numbers and no database error

#### Scenario: answers/R25-S30 A value that only in part equals the stored answer is kept
- **GIVEN** an unchecked test with a stored answer [[0], [1]], a two-gap gap-fill item with a stored answer ["кот", ""] and a sort item with a stored answer that has "a" in its first column, each with an unfinished row
- **WHEN** the student saves [[0], null] to the test, ["кот"] to the gap-fill item and [["a"], "b"] to the sort item
- **THEN** all are 204, each row holds the sent value and the stored answers are unchanged

#### Scenario: answers/R25-S31 Many small numbers that are long when written out are refused together
- **GIVEN** a student with an open lesson holding a gap-fill item
- **WHEN** the student saves a list of 67 times `1e-980`, and then a list of 66 times `1e-980`
- **THEN** the first is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "INVALID_FORMAT"}]` and leaves no row, the second is 204 and the student and teacher A read the equal value

### Requirement: R26 The student and the teacher read the unfinished answers of a lesson
`GET .../lessons/{lessonId}/answers/unfinished` SHALL give the student `[{itemId, answer, savedAt, itemChanged}]` for the visible items of an open lesson, and the teacher, under `/api/teacher/courses/{courseId}/students/{studentId}/`, the same plus the current `item` `{type, title, payload}` for all items of an open or closed lesson. Lesson order, `no-store`, no marks or projection; `itemChanged` means another item version. Misses and roles as R8 and R9.

#### Scenario: answers/R26-S1 The student reads own unfinished answers in lesson order
- **GIVEN** a student "Анна Иванова" with an open Russian lesson of two parts and unfinished rows for three items, one of the first part and two of the second, one item then edited in its title, another student's row for the same item, and an item with no row
- **WHEN** she reads the unfinished answers of the lesson
- **THEN** it is 200 with `no-store` and three entries in part and item order, each exactly `{itemId, answer, savedAt, itemChanged}` with the stored value and time, `itemChanged` true for the edited item only, and no property holds an accepted answer

#### Scenario: answers/R26-S2 Teacher-only and hidden items are not in the student read
- **GIVEN** unfinished rows for a visible item, a teacher-only item and an item of a hidden part
- **WHEN** the student reads, and teacher A reads them
- **THEN** the student gets the visible one only and the teacher all three

#### Scenario: answers/R26-S3 The teacher reads with the current item in an open and a closed lesson
- **GIVEN** teacher A with a student "Anna" and unfinished rows in an open lesson and in a lesson closed after the save, one item then edited in its payload and title, and another student's row for each of these items
- **WHEN** teacher A reads both lessons
- **THEN** there is one entry per item, holding Anna's value only, each exactly `{itemId, answer, savedAt, itemChanged, item}` with `item` `{type, title, payload}` as the item is now, `itemChanged` true for the edited one, and no marks or accepted answers beside the payload

#### Scenario: answers/R26-S4 Nothing to show is an empty list
- **GIVEN** a student with three open lessons and no unfinished row: one with a visible item, one with no part, and one with only a teacher-only item and an item of a hidden part
- **WHEN** the student and teacher A read each lesson
- **THEN** all six are 200 `[]`

#### Scenario: answers/R26-S5 Misses and roles of the reads
- **GIVEN** teacher A and teacher B with a course, lesson, student and unfinished row each, a closed lesson of A's student, a removed student, an admin and a client with no session
- **WHEN** the student reads the closed lesson, an unknown lesson and B's ids; teacher A reads B's course, lesson and student, an unassigned student and malformed ids; the admin and each wrong role send both reads; and the client sends both
- **THEN** every miss is the identical 404 `NOT_FOUND` of R8 and R9 with no value in it, the wrong role is 403 `FORBIDDEN` and the client 401 `UNAUTHENTICATED`

#### Scenario: answers/R26-S6 After a submit an empty unit of the unfinished value stands for the stored one
- **GIVEN** a two-gap item with an unfinished row ["кот", "до"] and no answer
- **WHEN** the student submits ["кот", ""] and reads the unfinished answers
- **THEN** the entry's `answer` is ["", "до"] and the stored answer holds "кот"

## MODIFIED Requirements

### Requirement: R2 A student submits an answer to an answerable item of an open lesson
`PUT /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/answer` SHALL look the item up in an open lesson (one identical 404 `NOT_FOUND` for any miss), refuse a body over 64 KiB (413), validate it (400), refuse an item locked by `homework` R6 (409 `HOMEWORK_LOCKED`), then store it (R31), trim the unfinished answer (R25) and answer 200 `{itemId, result, submittedAt, complete, units}` only. A refusal changes nothing. Teacher or admin: 403. The lookup locks the access row `FOR SHARE`.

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

#### Scenario: answers/R2-S19 A submit takes the checked and the empty units out and keeps the rest
- **GIVEN** a three-gap gap-fill item with no answer and an unfinished row ["кот", "до", " "]
- **WHEN** the student submits ["кот", "", ""]
- **THEN** it is 200, the unfinished row holds ["", "до", ""], and the stored answer counts gap one only

#### Scenario: answers/R2-S20 A unit that is finished or equals the stored one leaves the row
- **GIVEN** a three-gap item with `maxAttempts` 3 whose gap one is used up wrongly, gap two stored "дым" with one attempt, and an unfinished row ["x", "дым", "но"]
- **WHEN** the student submits ["", "", ""]
- **THEN** it is 200 and writes nothing, and the row holds ["", "", "но"]

#### Scenario: answers/R2-S21 When nothing is left the row goes, also on a submit that writes nothing
- **GIVEN** a gap-fill item with a stored answer ["cat"] and an unfinished row ["cat"] created directly
- **WHEN** the student submits ["cat"]
- **THEN** it is 200, nothing is counted and no unfinished row remains

#### Scenario: answers/R2-S22 A value the type could not read in another unit stays
- **GIVEN** a numeric item with two questions and an unfinished row ["5", "-"]
- **WHEN** the student submits ["5", null]
- **THEN** it is 200, gap one is checked, and the row holds [null, "-"]

#### Scenario: answers/R2-S23 Each type compares its units on the raw value and empties them in its own form
- **GIVEN** items of the types dropdown, true-false, matching, gap-fill-word-box, reorder, label-pictures, test and sort, each with no answer and an unfinished row filling two units (for sort two words)
- **WHEN** the student submits one of the two to each
- **THEN** each row holds only the other unit: the submitted one is `null` in the first seven (the sentence too), and for sort the word is out of its column while the columns stay

#### Scenario: answers/R2-S24 A test selection in another order differs and an empty selection is a value
- **GIVEN** a test item with two questions, the first `multiple` with one right option and the second with none, a stored wrong answer [[0, 1], null] and an unfinished row [[1, 0], []]
- **WHEN** the student submits [[0, 1], null], and then [[0, 1], []]
- **THEN** the first submit writes nothing and the row is unchanged; the second checks question two and the row holds [[1, 0], null]

#### Scenario: answers/R2-S25 A value of the wrong shape is kept whole
- **GIVEN** a two-gap item with no answer and an unfinished row ["a"]
- **WHEN** the student submits ["x", ""]
- **THEN** it is 200 and the unfinished row is unchanged

#### Scenario: answers/R2-S26 A row for other content that equals the sent value goes
- **GIVEN** a two-gap item with no answer and an unfinished row ["a", "b"] saved before a payload edit
- **WHEN** the student submits ["a", "b"]
- **THEN** it is 200 and no unfinished row remains

#### Scenario: answers/R2-S27 A submit of an item not checked automatically deletes the row
- **GIVEN** unfinished rows of a free-text item ("old") and an unchecked test
- **WHEN** the student submits "new text" and a selection
- **THEN** both are 200 and no unfinished row remains

#### Scenario: answers/R2-S28 A refused submit keeps the row
- **GIVEN** a gap-fill item with an unfinished row, one locked by homework with a row and one of a closed lesson with a row
- **WHEN** the student submits a body over 64 KiB, an invalid value and a valid value to the first, the second and the third
- **THEN** the responses are 413, 400, 409 and 404 and every row is unchanged

#### Scenario: answers/R2-S29 A title-only edit does not count as other content
- **GIVEN** a two-gap item with an unfinished row ["a", "b"] saved before its title was edited
- **WHEN** the student submits ["a", ""]
- **THEN** the row holds ["", "b"]

#### Scenario: answers/R2-S30 A submit that writes the answer keeps a row saved for other content, of unknown content
- **GIVEN** a two-gap item with no answer and an unfinished row ["a", "b"] saved before a payload edit, and a used-up `redo` item of a `returned` homework with a stored answer for its present payload and a row ["a", "b"], not equal to it, saved before that payload; and another student's row for the first item, saved before the edit too
- **WHEN** the student submits ["x", ""] to the first and the stored value again to the second, then ["y", ""] to the first, reads the unfinished answers, and saves ["", "c"] to the first
- **THEN** every submit is 200 and writes the answer; before the save both rows hold their values with no item payload and the read returns them with `itemChanged` true; after the save the first row holds ["", "c"] with the present payload; the other student's row is unchanged, with the payload it was saved for

#### Scenario: answers/R2-S31 A submit that writes nothing keeps a row saved for other content
- **GIVEN** a two-gap item with no answer and an unfinished row ["a", "b"] saved before a payload edit
- **WHEN** the student submits ["", ""]
- **THEN** it is 200, no answer is stored and the unfinished row is unchanged, with the payload it was saved for

#### Scenario: answers/R2-S32 An answer to other content takes no unit out of the row
- **GIVEN** a two-gap item with `maxAttempts` 1 and a wrong answer ["a", "x"] with both attempts used, its gaps then edited, and an unfinished row ["a", "b"] saved for the present payload
- **WHEN** the student submits ["", ""]
- **THEN** it is 200, and the stored answer and the unfinished row are unchanged

#### Scenario: answers/R2-S33 A used-up unit of a redo item is not finished and stays in the row
- **GIVEN** a two-gap item with `maxAttempts` 1 and the state `redo` in a `returned` homework, a wrong answer ["x", "y"] with both attempts used, and an unfinished row ["a", "b"] of the same content
- **WHEN** the student submits ["x", "y"] again
- **THEN** it is 200, no attempt is counted and the unfinished row still holds ["a", "b"]

### Requirement: R15 A student restarts one item or a lesson by deleting their own answers
`DELETE /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/answer` and `DELETE .../answers` SHALL delete the caller's answer and unfinished answer (R25) of one answerable item, or of one open lesson, with 204, also if none, except as R23; the whole row goes (files: `item-voice-recording` R2). A locked item (`homework` R6) is 409 `HOMEWORK_LOCKED` for the item delete; the lesson delete keeps it and teacher-only items. Misses are R2's 404, teacher or admin 403, a race never a 500.

#### Scenario: answers/R15-S1 Deleting one item removes its row with the result, verdict, comment and file links, and nothing else
- **GIVEN** a logged-in student "Anna Smith" and a student "Boris Black" assigned to the course "English B1" (instruction "en", target "en") of teacher A, the lesson "Greetings" open for both, holding the voice-recording item "Say hello" and the gap-fill item "Cats", Anna's answer to "Say hello" with a recorded file, the verdict `correct` and the comment "Good", Anna's answer to "Cats", and Boris's answer to "Say hello" with a file
- **WHEN** Anna sends `DELETE .../lessons/{lessonId}/items/{itemId}/answer` for "Say hello"
- **THEN** the response is 204 with no body, Anna's row for "Say hello" and its `answer_media` link are gone, Anna's answer to "Cats" and Boris's row and link are unchanged, and the lesson read of the teacher shows no entry for "Say hello" for Anna

#### Scenario: answers/R15-S2 Deleting a lesson removes all the student's answers of that lesson only
- **GIVEN** a logged-in student "Анна Иванова" and a student "Борис" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, the lessons "Сказки" and "Басни" open for both, each with a gap-fill item with no attempt limit and a voice-recording item, Анна's answers to all four items (the voice answers with files, one with a verdict and a comment), Борис's answers to the same items, and Анна's answer in a second course of teacher A
- **WHEN** Анна sends `DELETE .../lessons/{lessonId}/answers` for "Сказки"
- **THEN** the response is 204, Анна has no row, no `answer_media` link and no file row for the two items of "Сказки", her two answers of "Басни" and her answer in the second course are unchanged, and Борис's four rows are unchanged

#### Scenario: answers/R15-S3 204 when nothing is stored, and on a repeat, on both endpoints
- **GIVEN** a logged-in student "Anna Smith" assigned to a course of teacher A with a lesson open for her holding a gap-fill item with no attempt limit and a theory item, no answer of Anna, and another student's answer to the gap-fill item
- **WHEN** Anna sends the item `DELETE` for the gap-fill item twice and the lesson `DELETE` twice
- **THEN** all four responses are 204 with no body, no row has changed, and the other student's answer is unchanged

#### Scenario: answers/R15-S4 The student answers again at once with a fresh row, and the old verdict and comment are refused
- **GIVEN** a logged-in student "Anna Smith" assigned to a course of teacher A with a lesson open for her holding a voice-recording item answered with a file F1, a verdict `correct` and a comment "Good" set by teacher A on that answer, Anna's `submittedAt` read by the teacher, and a second file F2 of Anna
- **WHEN** Anna deletes the answer to the item, teacher A sends `PUT .../answer/verdict` and `PUT .../answer/comment` (valid bodies, the old `submittedAt`) and `DELETE` on both, the clock is advanced by a minute, Anna submits F2 to the item, and teacher A sends the two `PUT` again with the old `submittedAt`
- **THEN** the delete is 204; the four writes before the submit are 404 `NOT_FOUND` with no `errors` property (as R10-S8 and R12-S6); the submit is 200 `unchecked` and the new row has the result `unchecked`, `checked_at` null, no comment and F2 only; the last two writes are 409 `ANSWER_CHANGED` and the row is unchanged

#### Scenario: answers/R15-S5 Voice and photo files go by the replace rule
- **GIVEN** the test limits of media-files R4-S5 (student quota 3000), a logged-in student "Anna Smith" with a voice-recording item answered with F1 (1000 bytes) and a photo-answer item answered with P1 and P2 (600 bytes each) in an open lesson, a never-submitted file F3 of 500 bytes, and Boris's answered voice file F4 of the same item, with the injected clock fixed
- **WHEN** Anna deletes the voice answer, and then deletes the lesson's answers
- **THEN** after the first delete the `media_files` row of F1 is gone in the same transaction and its bytes after the commit (a failed byte delete is left to media-cleanup R2), reading F1 gives 404 and Anna's answer files hold 1700 bytes (P1, P2 and F3); after the second delete P1 and P2 are gone the same way, her answer files hold 500 bytes (F3, which counts until media-cleanup deletes it), and F4 of Boris keeps its row, link and bytes

#### Scenario: answers/R15-S6 A closed, unassigned, unknown or foreign lesson or item, an item of another lesson and an item that cannot be answered are one 404
- **GIVEN** teacher A with a student "Anna" assigned to the course "English B1" (the lesson "Greetings" open for her with a gap-fill item answered, a theory item, an embed item and a link item, and the lesson "Food" closed for her with an answered gap-fill item), a student "Вера" assigned to no course, an item in a course Anna is not assigned to, and teacher B with the course "Грамматика", the lesson "Глагол" and the student "Борис" with an answered item
- **WHEN** Anna sends the item `DELETE` for the item of "Food", the item of "Food" through "Greetings", the theory, embed and link items, an unknown item id, the item of the unassigned course, B's item through B's and through A's ids; sends the lesson `DELETE` for "Food", an unknown lesson id, an unknown course id and B's lesson; and sends both with the malformed ids "abc" and "123" in each place; "Вера" sends both for "Greetings"; and "Борис" sends both with A's ids
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and equal bodies, none contains a title, and no row of any student has changed

#### Scenario: answers/R15-S7 A removed student and the student of a deactivated teacher are not found
- **GIVEN** the students "Anna" of teacher A and "Вера" of teacher B, each assigned to a course with a lesson open for them and an answered item, and each with a valid session
- **WHEN** teacher A removes Anna from their students and the admin deactivates teacher B, and then each student sends the item `DELETE` and the lesson `DELETE`
- **THEN** all four responses are 404 `NOT_FOUND` with no `errors` property and equal bodies (as in R2-S6), and `answers` has no row of either student

#### Scenario: answers/R15-S8 A teacher, an admin and a visitor are refused before the lookup
- **GIVEN** teacher A with a student assigned to a course with a lesson open for them holding an answered item, an admin, and a client with no session
- **WHEN** teacher A, the admin and the client send the item `DELETE` and the lesson `DELETE` as for a student, and teacher A and the admin send them for an unknown item id and an unknown lesson id
- **THEN** the responses of teacher A and the admin are 403 `FORBIDDEN`, those of the client are 401 `UNAUTHENTICATED`, and the student's answer is unchanged

#### Scenario: answers/R15-S9 A close, an unassign, a student removal or a teacher deactivation racing a delete never gives a 500
- **GIVEN** the students "Anna", "Борис" and "Вера", Anna and Борис assigned to a course of teacher A and Вера to a course of teacher B, each with a lesson open for them and a voice-recording item answered with a file, and for each case the test holding the item row `FOR UPDATE` in its own transaction (no production hook), or for the lesson endpoint the lesson's `lesson_access` row of the student `FOR UPDATE`
- **WHEN** in five separate runs the student sends the item `DELETE`, the test waits until it waits on that lock (`pg_blocking_pids`, no sleep), and then teacher A closes Anna's lesson; the same with teacher A unassigning Anna; the same with teacher A removing Борис from their students; and the same with the admin deactivating teacher B for Вера; in the fifth run Anna sends the lesson `DELETE` against the held access row and then teacher A closes her lesson; each time the test waits until the second request waits too (the close and the other endings wait at the teacher row, which the delete holds `FOR SHARE`) and then releases the lock
- **THEN** in each run the delete is 204 and the ending is its normal 204, never a 500; afterwards the ended student has no answer, and no file row or link of the answer that was deleted; for the close, the lesson holds no answer of Anna and her other lessons are unchanged; the answers of other students are unchanged

#### Scenario: answers/R15-S10 A delete arriving while the ending is already in progress ends 204 or the uniform 404
- **GIVEN** a logged-in student "Борис" assigned to a course of teacher A with a lesson open for him holding a voice-recording item answered with a file, and the test holding a `FOR SHARE` lock on his `lesson_access` row in its own transaction, which stops the delete cascade after the assignment row is deleted
- **WHEN** teacher A removes Борис's assignment, the test waits until that request waits on the lock, Борис sends the item `DELETE`, the test waits until that request waits too, and the test releases the lock
- **THEN** the unassign is 204, the delete is 204 or the uniform 404 `NOT_FOUND` with no `errors` property and never a 500, and no answer, `lesson_access` row or assignment of Борис exists; when the delete is 404 his answer file row stays for media-cleanup, as answers R6-S5, and when it is 204 the delete has removed it

#### Scenario: answers/R15-S11 No answer, comment or file content reaches the log
- **GIVEN** a logged-in student with a lesson open for them holding a gap-fill item with the title "секретныйключ" answered with ["секретныйответ"] and a voice-recording item answered with a file, a comment "секретныйкомментарий" set by the teacher, and the log output being captured
- **WHEN** the student deletes the voice answer, deletes the lesson's answers, and sends the item `DELETE` for an unknown item id
- **THEN** the responses are 204, 204 and 404, and the captured log output contains none of "секретныйключ", "секретныйответ" and "секретныйкомментарий", and no file content, and may contain the ids

#### Scenario: answers/R15-S12 A locked item is refused by the item delete and kept by the lesson delete, with its files
- **GIVEN** a logged-in student "Anna Smith" and a student "Boris" assigned to the course "English B1" (instruction "en", target "en") of teacher A, the lesson "Greetings" open for both holding the gap-fill items "Cats", "Dogs" and "Fish" (unanswered), none with an attempt limit, and the voice-recording items "Скажи привет" and "Say bye", Anna's answers to all four (the voice answers with the files F1 for "Скажи привет" and F2 for "Say bye"), Boris's answers to the same items, a homework of Anna with the status `on review` holding "Cats" and "Скажи привет", a homework of Anna with the status `returned` holding "Say bye" with the state `redo`, an `on review` homework of hers holding "Fish", and a lesson "Shut" closed for her holding an answered item of an `on review` homework of hers
- **WHEN** Anna sends the item `DELETE` for "Cats", "Скажи привет", "Fish", the item of "Shut" and "Dogs", and then the lesson `DELETE` for "Greetings"
- **THEN** the first three are 409 `HOMEWORK_LOCKED` with no `errors` property and change nothing ("Fish" is refused though it has no answer), the item of "Shut" is 404 `NOT_FOUND`, "Dogs" is 204, and the lesson delete is 204; afterwards Anna has the rows of "Cats" and "Скажи привет" with the link and the file F1 unchanged, and no row, link or file for "Dogs" and "Say bye" (F2 goes as in `item-voice-recording` R2), and Boris's four rows and the answer of "Shut" are unchanged

#### Scenario: answers/R15-S13 A teacher-only item cannot be restarted and survives a lesson restart
- **GIVEN** a student with answers, one of them a voice answer with a file, to a visible and two hidden items, none with an attempt limit, of an open Russian lesson, one hidden item also in a `completed` homework
- **WHEN** the student sends the item `DELETE` for each hidden item and then the lesson `DELETE`
- **THEN** the item deletes are 404 `NOT_FOUND`, not 409; the lesson delete is 204 and removes only the visible item's answer; the hidden items' rows, links and files are unchanged

#### Scenario: answers/R15-S14 A restart waiting behind a hide keeps the answer
- **GIVEN** an answered item with no attempt limit of an open lesson, in one run for the item `DELETE` and one for the lesson `DELETE`, with the test holding the teacher row `FOR UPDATE`
- **WHEN** the flag `PUT` waits at the row, then the student's delete waits, and the row is released
- **THEN** the `PUT` is 200, the item delete is 404 and the lesson delete 204, and the answer is still stored

#### Scenario: answers/R15-S15 An item restart deletes the unfinished answer with or without an answer
- **GIVEN** a student with two items with no attempt limit, one with an answer and an unfinished row and one with a row only, and an item with `maxAttempts` 3 with a row only
- **WHEN** the student sends the item `DELETE` for each, and again
- **THEN** all are 204 and no item has an answer or a row

#### Scenario: answers/R15-S16 A lesson restart removes the unfinished answers it may
- **GIVEN** unfinished rows of a student for: a plain item with no answer, a limited item with no answer, a limited item with an answer, a locked item, a teacher-only item, an item of a hidden part, and a plain item of another open lesson
- **WHEN** the student sends the lesson `DELETE` of the lesson that holds the first six
- **THEN** it is 204, the first two rows are gone and the other five stay

#### Scenario: answers/R15-S17 A refused restart keeps the unfinished answer
- **GIVEN** a locked item and a limited item with a stored answer, each with an unfinished row
- **WHEN** the student sends the item `DELETE` for each
- **THEN** the responses are 409 `HOMEWORK_LOCKED` and 409 `RESTART_NOT_ALLOWED` and both rows stay

### Requirement: R16 A teacher resets one own student's answers of an item or a lesson
`DELETE /api/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}/items/{itemId}/answer` and `DELETE .../lessons/{lessonId}/answers` SHALL delete the answer and unfinished answer (R25) of one item, or all of one lesson, of an assigned student of the caller's course, in an open, a closed or a never opened lesson, with 204, also when nothing is stored, as R15. Every miss is the 404 of R9-S6, a student or admin gets 403, a visitor or deactivated teacher 401.

#### Scenario: answers/R16-S1 The teacher resets one item in an open and in a closed lesson
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, the lesson "Greetings" open for her and the lesson "Food" closed for her, each holding a voice-recording item answered with a file, a verdict `correct` and a comment on it
- **WHEN** teacher A sends `DELETE .../students/{studentId}/lessons/{lessonId}/items/{itemId}/answer` for the item of "Greetings" and for the item of "Food"
- **THEN** both responses are 204 with no body and Anna has no row, no `answer_media` link and no file row for either item

#### Scenario: answers/R16-S2 The teacher resets a lesson that is open, closed or never opened
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target), the student "Анна Иванова" assigned to it, the lesson "Сказки" open for her, "Басни" closed for her and "Поэмы" never opened for her, the first two each holding a gap-fill item and a voice-recording item answered (with a file and a verdict), and "Поэмы" holding a gap-fill item with no answer
- **WHEN** teacher A sends `DELETE .../lessons/{lessonId}/answers` for "Сказки", for "Басни" and for "Поэмы"
- **THEN** the three responses are 204 and Анна has no answer, no link and no file row in any of the three lessons

#### Scenario: answers/R16-S3 204 when nothing is stored, on a repeat, and for an answerable item with no answer
- **GIVEN** a logged-in teacher A with a student assigned to a course with a lesson open for them holding a gap-fill item with no answer and a voice-recording item answered with a file
- **WHEN** teacher A resets the gap-fill item, resets the voice item twice, and resets the lesson twice
- **THEN** all five responses are 204 with no body, and after the second the voice answer, its link and its file row are gone and nothing else has changed

#### Scenario: answers/R16-S4 Other students, lessons and courses stay, and the files go by the replace rule
- **GIVEN** the test limits of media-files R4-S5 (student quota 3000), a logged-in teacher A with the students "Anna Smith" and "Boris Black" assigned to the course "English B1" and Anna also to "English B2", the lessons "Greetings" and "Food" of B1 open for both, each with a voice-recording item answered by both with a file (Anna 1000 bytes each, Boris 800), and Anna's answered voice item in "B2" with a file of 1000 bytes (3000 bytes of answer files in all), the injected clock fixed
- **WHEN** teacher A resets Anna's voice item of "Greetings", and then resets Anna's "Food" lesson
- **THEN** Anna's rows, links and file rows of "Greetings" and "Food" are gone in the same transaction as the request and their bytes after the commit (a failed byte delete is left to media-cleanup R2), reading the files gives 404 and her quota is freed at once (her answer files hold 2000 bytes after the item reset and 1000 after the lesson reset, the file of "B2"); her answer in "B2" and all of Boris's rows, links and files are unchanged

#### Scenario: answers/R16-S5 After the reset both reads show no answer and the student can answer again
- **GIVEN** a logged-in student "Anna Smith" assigned to a course of teacher A with a lesson open for her holding a voice-recording item answered with a file, a verdict and a comment, and a second file of hers
- **WHEN** teacher A resets the item, Anna reads her results of the lesson, teacher A reads Anna's answers of the lesson and her unchecked list, and Anna submits the second file to the item
- **THEN** the reset is 204, both lesson reads are 200 with no entry for the item, the unchecked list is `[]`, and the submit is 200 `unchecked` with a new row with no verdict and no comment

#### Scenario: answers/R16-S6 Another teacher's course, student, lesson or item, an unassigned or removed student, a wrong course or lesson, a non-answerable item and malformed ids are one identical 404
- **GIVEN** teacher A with the students "Anna" and "Вера" ("Вера" assigned to the course "English B2" only), the courses "English B1" (Anna assigned, the lessons "Greetings" and "Articles" open for her, each with an answered voice-recording item, and "Greetings" also holding a theory item) and "English B2" (Anna and "Вера" assigned, the lesson "Travel" with an answered item), and teacher B with the course "Грамматика", the lesson "Глагол" with an answered item, the student "Борис" assigned to it, and a removed student "Глеб" of teacher B, and a student "Гриша" of teacher A assigned to no course
- **WHEN** teacher A sends the item `DELETE` and the lesson `DELETE` through B's course, B's lesson, B's item, B's student, for "Вера" and "Greetings", for the item of "Travel" through "Greetings", the item of "Articles" through "Greetings" and the item of "Greetings" through "Articles", for the theory item, for an unknown course, student, lesson and item id, and for the malformed ids "abc" and "123" in each place; teacher B sends both for "Борис" with A's lesson id; and teacher A sends both for the removed "Глеб" and for "Гриша"
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and a `Cache-Control` containing `no-store`, the bodies are equal to each other and to the 404 of R9-S6, none contains a title or an answer, and no row of any student has changed

#### Scenario: answers/R16-S7 A student and an admin get 403, a deactivated teacher and a visitor get 401, and the check order holds
- **GIVEN** teacher A and a student assigned to a course with a lesson open for them holding an answered item, another student of teacher A, an admin, a client with no session, and teacher B deactivated after login with a valid session
- **WHEN** the student, the other student and the admin send the item `DELETE` and the lesson `DELETE` for the answered item and lesson and for an unknown item id and lesson id; the client and deactivated teacher B send the same; and teacher A sends both for an unknown item id and an unknown lesson id
- **THEN** the responses of the students and the admin are 403 `FORBIDDEN`, those of the client and teacher B are 401 `UNAUTHENTICATED`, none containing a stored answer; teacher A's are 404 `NOT_FOUND`; no row has changed

#### Scenario: answers/R16-S8 A submit, an unassign, a student removal, a deactivation or a close racing a reset never gives a 500
- **GIVEN** the students "Anna", "Борис" and "Вера", Anna and Борис assigned to a course of teacher A and Вера to a course of teacher B, each with a lesson open for them and a voice-recording item answered with a file, and for each case the test holding the answer row `FOR UPDATE` in its own transaction
- **WHEN** in five separate runs teacher A sends the item reset for Anna, the test waits until it waits on that lock (`pg_blocking_pids`, no sleep), and then Anna submits the item again; the same with teacher A unassigning Anna; the same with teacher A removing Борис; the same with the admin deactivating teacher B for Вера; and the same with teacher A closing Anna's lesson; each time the test waits until the second request waits too and then releases the lock
- **THEN** in each run the reset is 204 and the other request is its normal outcome (200 for the submit, which writes a fresh row after the reset, and 204 for the endings), never a 500; afterwards the ended student has no answer, link or file row, and other students' answers are unchanged

#### Scenario: answers/R16-S9 A reset arriving while the ending is already in progress ends 204 or the uniform 404
- **GIVEN** a student "Борис" assigned to a course of teacher A with a lesson open for him holding a voice-recording item answered with a file, and the test holding a `FOR SHARE` lock on his `lesson_access` row in its own transaction, which stops the delete cascade after the assignment row is deleted
- **WHEN** teacher A removes Борис's assignment, the test waits until that request waits on the lock, teacher A sends the item reset for Борис, the test waits until that request waits too, and the test releases the lock
- **THEN** the unassign is 204, the reset is 204 or the uniform 404 `NOT_FOUND` with no `errors` property and never a 500, and no answer or assignment of Борис exists; when the reset is 404 his answer file row stays for media-cleanup, as answers R6-S5, and when it is 204 the reset has removed it

#### Scenario: answers/R16-S10 No answer, comment or file content reaches the log
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a gap-fill item with the title "секретныйключ" answered with ["секретныйответ"] and a voice-recording item answered with a file, a comment "секретныйкомментарий" on it, and the log output being captured
- **WHEN** teacher A resets the voice item, resets the lesson, and resets an unknown item id
- **THEN** the responses are 204, 204 and 404, and the captured log output contains none of "секретныйключ", "секретныйответ" and "секретныйкомментарий", and no file content, and may contain the ids

#### Scenario: answers/R16-S11 A reset removes an unfinished answer that has no answer, locked and teacher-only included
- **GIVEN** a student with unfinished rows and no answers for a plain item, a locked item and a teacher-only item of one lesson and for an item of another lesson, and a row of another student
- **WHEN** teacher A resets the plain item twice and then the lesson
- **THEN** all are 204, the three rows of the first lesson are gone and the other two stay

#### Scenario: answers/R16-S12 A reset racing a save ends in one order
- **GIVEN** a student's item with an unfinished row, the test holding the teacher row
- **WHEN** the item reset and a save are sent in each order and released
- **THEN** both are 204, with the reset last no row remains and with the save last the row holds the saved value

### Requirement: R23 A student cannot restart a limited stored answer
The item `DELETE` of R15 on an item with `maxAttempts` that has a stored answer of the caller SHALL be 409 `RESTART_NOT_ALLOWED` and change nothing, unfinished answer included, also with attempts left and for a `redo` item, checked after `HOMEWORK_LOCKED`; with no stored answer it is 204. The lesson `DELETE` SHALL give 204 and keep such answers and their unfinished answers. The current limit decides. The teacher reset (R16) removes them as before.

#### Scenario: answers/R23-S1 A restart is refused with attempts left, with the last one used and after a correct answer
- **GIVEN** a student with English and Russian gap-fill items with `maxAttempts` 3: one answered wrong once with a teacher's comment and `previous`, one answered wrong three times, one answered correctly, and the student's and the teacher's streams open on an active session
- **WHEN** the student sends the item `DELETE` for each
- **THEN** each response is 409 `RESTART_NOT_ALLOWED` with no `errors` property, every row is unchanged (answer, result, `submittedAt`, `attempts`, comment, `previous`), and no stream receives `answer-saved` or `answer-updated`

#### Scenario: answers/R23-S2 A limited item with no stored answer is restarted with 204
- **GIVEN** a student with an open lesson holding a gap-fill item with `maxAttempts` 3 and no answer, and a second student with a stored answer to the same item
- **WHEN** the first student sends the item `DELETE` twice
- **THEN** both responses are 204, the first student has no row and the second student's row is unchanged

#### Scenario: answers/R23-S3 After the teacher removes the limit the restart works and the count starts again
- **GIVEN** a wrong answer with `attempts` 2 to a gap-fill item with `maxAttempts` 3
- **WHEN** teacher A removes the limit, the student sends the item `DELETE` and submits
- **THEN** the delete is 204 and the submit is 200 with `attempts` 1

#### Scenario: answers/R23-S4 The other refusals come first, and a redo item is refused too
- **GIVEN** stored answers of a student to limited gap-fill items: one in an `on review` homework, one then made teacher-only, one in a lesson then closed, and one with the state `redo` in a `returned` homework
- **WHEN** the student sends the item `DELETE` for each
- **THEN** the responses are 409 `HOMEWORK_LOCKED`, 404 `NOT_FOUND`, 404 `NOT_FOUND` and 409 `RESTART_NOT_ALLOWED`, and every row is unchanged

#### Scenario: answers/R23-S5 A lesson restart keeps the limited and the locked answers and removes the rest
- **GIVEN** an open lesson with a student's answers to a gap-fill item with `maxAttempts` 3, a gap-fill item with no limit, a voice-recording item with a file and a gap-fill item with no limit in an `on review` homework, and the student's stream open on an active session
- **WHEN** the student sends the lesson `DELETE`
- **THEN** the response is 204, the limited and the locked answers are unchanged, the other two rows and the file are gone, and the stream receives exactly one `answer-updated` for each of those two

#### Scenario: answers/R23-S6 The teacher reset removes limited answers and the count starts at 1
- **GIVEN** used-up wrong answers of a student to two gap-fill items with `maxAttempts` 1 in two lessons
- **WHEN** teacher A resets the first item and the lesson of the second, and the student submits to each
- **THEN** both resets are 204 and both submits are 200 with `attempts` 1

#### Scenario: answers/R23-S7 A submit and a student restart of a limited item never lose the answer
- **GIVEN** gap-fill items with `maxAttempts` 3, two with a wrong answer with `attempts` 1 and two with no answer, the test holding each stored answer row `FOR UPDATE`, or for the items with no answer the `answers` table in `SHARE ROW EXCLUSIVE` mode
- **WHEN** for each item the student submits, the test sees the submit waiting, the student sends the item `DELETE` for one item of each pair and the lesson `DELETE` for the other, the test sees the restart waiting too, and releases the lock
- **THEN** each restart waits behind its submit; each submit is 200; then each item `DELETE` is 409 `RESTART_NOT_ALLOWED` and each lesson `DELETE` 204; afterwards every item has one row with the submitted answer, with `attempts` 2 where one was stored and 1 elsewhere

#### Scenario: answers/R23-S8 Two restarts at once keep a limited answer
- **GIVEN** a stored answer of a student to a gap-fill item with `maxAttempts` 3
- **WHEN** the student sends the item `DELETE` twice at once, and then the item `DELETE` and the lesson `DELETE` at once
- **THEN** every item `DELETE` is 409 `RESTART_NOT_ALLOWED`, the lesson `DELETE` is 204, the row is unchanged and no response is 500

#### Scenario: answers/R23-S9 A restart and the teacher setting or removing the limit are ordered
- **GIVEN** stored answers to four gap-fill items, two with no limit and two with `maxAttempts` 3, and the test holding the teacher row `FOR UPDATE`
- **WHEN** in separate runs the teacher's request (the limit `PUT` on an unlimited item, the limit `DELETE` on a limited one) and the student's item `DELETE` wait, in each order, and the row is released
- **THEN** every teacher request is 200; with the `PUT` first the restart is 409 and the answer stays; with the limit `DELETE` first the restart is 204 and the row is gone; with the restart first it is 204 and the row gone on the unlimited item, and 409 with the row kept on the limited one
