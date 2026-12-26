# Spec Delta

## ADDED Requirements

### Requirement: R23 A student cannot restart a limited stored answer
The item `DELETE` of R15 on an item with `maxAttempts` that has a stored answer of the caller SHALL be 409 `RESTART_NOT_ALLOWED` and change nothing, also with attempts left and for a `redo` item, checked after `HOMEWORK_LOCKED`; with no stored answer it is 204. The lesson `DELETE` SHALL give 204 and keep such answers. The current limit decides. The teacher reset (R16) removes them as before.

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
- **WHEN** for each item the student submits, the test sees the submit waiting, the student sends the item `DELETE` for one item of each pair and the lesson `DELETE` for the other, and after that response the test releases the lock
- **THEN** each restart answers while its submit waits: 409 `RESTART_NOT_ALLOWED` for the item `DELETE` of a stored answer, else 204; each submit is 200; afterwards every item has one row with the submitted answer, with `attempts` 2 where one was stored and 1 elsewhere

#### Scenario: answers/R23-S8 Two restarts at once keep a limited answer
- **GIVEN** a stored answer of a student to a gap-fill item with `maxAttempts` 3
- **WHEN** the student sends the item `DELETE` twice at once, and then the item `DELETE` and the lesson `DELETE` at once
- **THEN** every item `DELETE` is 409 `RESTART_NOT_ALLOWED`, the lesson `DELETE` is 204, the row is unchanged and no response is 500

#### Scenario: answers/R23-S9 A restart and the teacher setting or removing the limit are ordered
- **GIVEN** stored answers to four gap-fill items, two with no limit and two with `maxAttempts` 3, and the test holding the teacher row `FOR UPDATE`
- **WHEN** in separate runs the teacher's request (the limit `PUT` on an unlimited item, the limit `DELETE` on a limited one) and the student's item `DELETE` wait, in each order, and the row is released
- **THEN** every teacher request is 200; with the `PUT` first the restart is 409 and the answer stays; with the limit `DELETE` first the restart is 204 and the row is gone; with the restart first it is 204 and the row gone on the unlimited item, and 409 with the row kept on the limited one

### Requirement: R24 A repeat of the same answer is not counted
A submit for an automatically checked item is a repeat when answer and item version equal the stored ones and the stored result is `correct` or equals what checking now gives. A repeat SHALL be 200 with the stored `result` and `submittedAt`, also after the last attempt, write nothing (not the overwrite of R1 or the `previous` of R21) and send no event. A `redo` item of a `returned` current homework has no repeat. `HOMEWORK_LOCKED` (R2) is checked first.

#### Scenario: answers/R24-S1 A repeat of a wrong and of a correct answer writes nothing
- **GIVEN** a student with English and Russian gap-fill items, limited (`maxAttempts` 3) and unlimited, each answered once, wrong or correct, one with a teacher's comment and `previous`, and the clock then advanced by one minute
- **WHEN** the student submits the stored answer to each again
- **THEN** every response is 200 with exactly `itemId`, the stored `result` and the stored `submittedAt`, and every row is unchanged (`attempts`, `submittedAt`, comment and `previous` included)

#### Scenario: answers/R24-S2 A repeat on the last attempt is not refused
- **GIVEN** a wrong answer with `attempts` 3 to a gap-fill item with `maxAttempts` 3
- **WHEN** the student submits the stored answer, then another one
- **THEN** the first response is 200 with the result `wrong`, the second is 409 `NO_ATTEMPTS_LEFT`, and the row is unchanged

#### Scenario: answers/R24-S3 A new item version makes the same answer a new submit
- **GIVEN** stored answers of a student: wrong with `attempts` 1 to a gap-fill item with `maxAttempts` 3, and correct to a second such item
- **WHEN** teacher A saves both items again, the clock is advanced, and the student submits the stored answers
- **THEN** the first response is 200 and its row has `attempts` 2, the new item version and the new `submittedAt`; the second is 409 `NO_ATTEMPTS_LEFT` and its row is unchanged

#### Scenario: answers/R24-S4 On a redo item the same answer is counted
- **GIVEN** a `returned` homework with a gap-fill item in the state `redo` with `maxAttempts` 3 and one with no limit, each answered once, with a teacher's comment
- **WHEN** the clock is advanced and the student submits the stored answers
- **THEN** both are 200, each row has `attempts` 2, a new `submittedAt` and the comment moved to `previous`

#### Scenario: answers/R24-S5 A stored result that the check no longer gives is stored again, and correct stays correct
- **GIVEN** answers to gap-fill items with `maxAttempts` 3 whose stored result the test sets directly in the database: `wrong` for an answer that is right, `unchecked` for another right one, and `correct` for an answer that is wrong
- **WHEN** the student submits each stored answer again
- **THEN** the first two are 200 `correct`, stored with `attempts` 2; the third is 200 `correct` and its row is unchanged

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
- **THEN** the submit response has exactly `itemId`, `result` and `submittedAt`, both reads have `acceptedAnswers` and `marks` null and `attempts` 1, and no body holds "ёлка"

#### Scenario: answers/R24-S9 Two equal submits at once are counted once
- **GIVEN** a gap-fill item with no answer and `maxAttempts` 1, a second with a wrong answer with `attempts` 2 of 3, and a third with no limit and a wrong answer with `attempts` 1, the test holding the `answers` table or the answer row so that both submits of an item wait
- **WHEN** for each item the student sends the same new answer twice and the test releases the lock
- **THEN** both responses of each item are 200 with the same `result` and `submittedAt`, and the rows have `attempts` 1, 3 and 2

#### Scenario: answers/R24-S10 An equal and a different submit at once are applied one after the other
- **GIVEN** a gap-fill item with no limit and a stored answer ["x"] with `attempts` 1, the test holding the row `FOR UPDATE`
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
- **WHEN** for one item an edit waits and then a submit of the stored answer, for the other the submit and then the edit, and the rows are released
- **THEN** all requests are 200; with the edit first the row has `attempts` 2 and the new item version; with the submit first the row is unchanged

## MODIFIED Requirements

### Requirement: R2 A student submits an answer to an answerable item of an open lesson
`PUT /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/answer` SHALL look the item up in an open lesson (one identical 404 `NOT_FOUND` for any miss), refuse a body over 64 KiB (413), validate it (400), refuse an item locked by `homework` R6 (409 `HOMEWORK_LOCKED`), answer a repeat by R24, then apply R19 (409 `NO_ATTEMPTS_LEFT`), else 200 `{itemId, result, submittedAt}` only. A refusal changes nothing. Teacher or admin: 403. The lookup locks the access row `FOR SHARE`.

#### Scenario: answers/R2-S1 A correct submit returns only the item, the result and the time
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with a lesson open for her holding a gap-fill item with the gaps ("кот") and ("сидит", "лежит"), and the injected clock fixed
- **WHEN** "Анна Иванова" submits ["кот", "лежит"] to the item
- **THEN** the response is 200 with exactly the properties `itemId`, `result` and `submittedAt`, `itemId` is the item, `result` is "correct", `submittedAt` equals the fixed clock at millisecond precision, and the body contains none of "кот", "сидит", "лежит", `answer`, `snapshot`, `version` or `courseId`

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
- **THEN** the first three and the last responses are 200 with the result `wrong`, the fourth to sixth are 400 with `errors` exactly `[{field: "answer[0]", code: "TOO_LONG"}]` and no change to the row, and the stored answer is the blank string "   " exactly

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
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") and to the course "Литература 9 класс" (instruction "ru") of teacher A, with the lesson "Greetings" open for her holding the answered gap-fill items "One", "Two", "Three", "Four", "Five" and "Six" (gaps ("cat")), the lesson "Shut" closed for her holding an answered gap-fill item "Seven", the unanswered gap-fill item "Eight" in "Greetings", and in the Russian course a lesson open for her holding an answered gap-fill item "Лес" (gaps ("кот")); homework of Anna created directly: `on review` holding "One" and "Лес", `completed` holding "Two", `returned` holding "Three" with the state `done` and "Four" with the state `redo`, `new` holding "Five", `on review` holding "Seven" and "Eight", and "Six" in no homework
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

### Requirement: R15 A student restarts one item or a lesson by deleting their own answers
`DELETE /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/answer` and `DELETE .../answers` SHALL delete the caller's answer to one answerable item, or all of one open lesson, with 204, also if none is stored, except as R23; the whole row goes (files: `item-voice-recording` R2). A locked item (`homework` R6) is 409 `HOMEWORK_LOCKED` for the item delete; the lesson delete keeps its answer and a teacher-only item's. A miss is the 404 of R2, teacher or admin 403, a race never a 500.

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

### Requirement: R19 Submits are counted, and an attempt limit refuses a further one
The system SHALL count in `attempts` every stored submit (1 on the first, at most 2147483647); a repeat (R24) stores nothing. Deleting the answer resets it (limited items: R23). When the item has `maxAttempts` and the stored answer is `correct` or has `attempts` >= `maxAttempts`, a submit that is no repeat SHALL be 409 `NO_ATTEMPTS_LEFT` and change nothing, checked after `HOMEWORK_LOCKED` (R2) against the current limit. A `redo` item of a `returned` current homework (`homework` R6) is exempt.

#### Scenario: answers/R19-S1 Every stored submit is counted, also without a limit, and an edit keeps the count
- **GIVEN** a logged-in student with an open English lesson holding a gap-fill item (gap ("cat")) with no limit
- **WHEN** the student submits ["dog"], ["cow"], ["cat"] and ["hen"], reading the answers (R8) after each, then teacher A edits the item's payload and reads the results (R9), and the student submits once more
- **THEN** every submit is 200, the R8 entry has `attempts` 1, 2, 3 and 4 with `maxAttempts` null, the R9 entry has `attempts` 4 after the edit, and after the last submit `attempts` is 5

#### Scenario: answers/R19-S2 A submit after the last attempt is refused and changes nothing
- **GIVEN** a Russian gap-fill item (gap ("кот")) with `maxAttempts` 2, answered wrong twice by a student, the second time with ["пёс"], the teacher's comment on the answer, and the student's and the teacher's streams open on an active session
- **WHEN** the student submits ["кот"], and then ["кит"]
- **THEN** both are 409 `NO_ATTEMPTS_LEFT` with no `errors` property, the row is unchanged (answer, result, `submitted_at`, `attempts` 2, comment and `previous_*`), and no stream receives `answer-saved` or `answer-updated`

#### Scenario: answers/R19-S3 With a limit a correct answer takes no further submit
- **GIVEN** English gap-fill items (gap ("cat", "kitty")) with a student: "One" with `maxAttempts` 5, "Two" with no limit
- **WHEN** the student submits "cat" to both, then "kitty" to both; teacher A then sets `maxAttempts` 10 on "Two" and the student submits "cat" to it
- **THEN** "One" refuses the second submit with 409 `NO_ATTEMPTS_LEFT` although attempts are left; "Two" accepts it (`attempts` 2) and refuses the third with 409 after the limit is set

#### Scenario: answers/R19-S4 The other refusals come before the attempt limit
- **GIVEN** a student whose answers have used up `maxAttempts` 1 on gap-fill items: one open, one in an `on review` homework, one then made teacher-only, one in a lesson then closed
- **WHEN** the student submits to the open item a body of 65537 bytes, then `{"answer": 5}`, then a valid answer other than the stored one, and submits such an answer to each of the other three; teacher A submits to the open item
- **THEN** the responses are 413 `FILE_TOO_LARGE`, 400 `VALIDATION_FAILED` and 409 `NO_ATTEMPTS_LEFT`, then 409 `HOMEWORK_LOCKED`, 404 `NOT_FOUND` and 404 `NOT_FOUND`, and 403 `FORBIDDEN`; every row is unchanged

#### Scenario: answers/R19-S5 The current limit counts, not the one at the time of an answer
- **GIVEN** a gap-fill item with no limit, answered wrong twice by a student
- **WHEN** the student submits a new wrong answer after each of these: teacher A sets `maxAttempts` 2, raises it to 3, lowers it to 1, clears it
- **THEN** the responses are 409 `NO_ATTEMPTS_LEFT`, 200, 409 and 200, and the row ends with `attempts` 4

#### Scenario: answers/R19-S6 Deleting the answer resets the count
- **GIVEN** a student with five gap-fill items, each in its own open lesson, the lesson of the fifth having a second part: the first two with no limit, each answered twice, the other three with `maxAttempts` 1, used up
- **WHEN** the student restarts the first item and the lesson of the second, teacher A resets the third item and the lesson of the fourth and moves the fifth to the second part, and the student submits a new answer to each; teacher A then moves the fifth to another open lesson and the student submits there
- **THEN** the first four submits are 200 with `attempts` 1, the fifth is 409 `NO_ATTEMPTS_LEFT` after the move inside the lesson and 200 with `attempts` 1 after the move to another lesson

#### Scenario: answers/R19-S7 An item to redo in a returned homework takes submits until the homework is sent again
- **GIVEN** a `returned` homework of a student with two Russian gap-fill items in the state `redo`: "Раз" with `maxAttempts` 1 and a used-up wrong answer, "Два" with `maxAttempts` 3 and a correct answer; and a third, "Три", in `redo` with `maxAttempts` 3 and one wrong answer
- **WHEN** the student reads the answers (R8) and the homework, submits the same answer twice to "Раз" and twice to "Два", sends the item `DELETE` for "Раз" and submits to it twice, then sends the homework and submits to both
- **THEN** the first four submits are 200 and the counter goes on (3 for "Раз", 3 for "Два"), the `DELETE` is 409 `RESTART_NOT_ALLOWED` and changes nothing, the two submits after it are 200 with `attempts` 4 and 5, and after the send both are 409 `HOMEWORK_LOCKED`; in both reads before the submits "Раз" has `acceptedAnswers` and `marks` as the snapshot gives them and "Три" has both null

#### Scenario: answers/R19-S8 Only a redo item of a returned current homework is exempt
- **GIVEN** used-up wrong answers to gap-fill items with `maxAttempts` 1: "A" with the state `redo` in an `on review` homework, "B" with `todo` in a `returned` one, "C" in a `new` one, "D" with `redo` in an older `returned` homework and also in a newer `new` one, "E" in a `completed` one
- **WHEN** the student submits a new answer to each
- **THEN** "A" and "E" are 409 `HOMEWORK_LOCKED`, "B", "C" and "D" are 409 `NO_ATTEMPTS_LEFT`, and no row changes

#### Scenario: answers/R19-S9 Two submits at once cannot both take the last attempt
- **GIVEN** a gap-fill item: in one run with `maxAttempts` 3 and a wrong answer with `attempts` 2, the test holding that answer row `FOR UPDATE`; in another with `maxAttempts` 1 and no answer, the test holding the `answers` table in `SHARE ROW EXCLUSIVE` mode
- **WHEN** the student sends two submits with different answers, neither of them stored, the test sees both waiting and releases
- **THEN** in each run one response is 200 and the other 409 `NO_ATTEMPTS_LEFT`, and the row holds the answer of the accepted one with `attempts` 3 in the first run and 1 in the second

#### Scenario: answers/R19-S10 A limit change and a submit are ordered
- **GIVEN** a gap-fill item with a stored wrong answer with `attempts` 1, and a submit of another answer
- **WHEN** (submit first) the test holds the `answers` table in `SHARE ROW EXCLUSIVE` mode, the submit waits, then teacher A sends the `PUT` with 1, or for an item with `maxAttempts` 3 the `DELETE`; (change first) the test holds the item row `FOR UPDATE`, teacher A sends the `PUT` with 1, or for an item with `maxAttempts` 1 the `DELETE`, then the submit is sent; and the lock is released
- **THEN** with the submit first the teacher's request waits for it and both are 200; with the change first the submit after the `PUT` is 409 `NO_ATTEMPTS_LEFT` and after the `DELETE` 200

#### Scenario: answers/R19-S11 A submit and a restart at once are ordered
- **GIVEN** a gap-fill item with `maxAttempts` 1 and a used-up answer, and a second with no limit and `attempts` 1
- **WHEN** the test deletes the first row in an open transaction, the submit waits and the test commits; then, the test holding the second row `FOR UPDATE`, a submit and then the item restart wait, and the row is released
- **THEN** the first submit is 200 with `attempts` 1; in the second case the submit is 200, the restart 204 and no row is left

#### Scenario: answers/R19-S12 A submit waits for a return of the homework and then has the redo exemption
- **GIVEN** an `on review` homework with a gap-fill item in the state `todo`, its `maxAttempts` 1 used up, and the test holding the homework row `FOR UPDATE`
- **WHEN** teacher A returns the homework, the test sees the return waiting, the student submits, the test sees the submit waiting and releases
- **THEN** the return is 204 and the submit is 200 with `attempts` 2

#### Scenario: answers/R19-S13 A verdict and a comment do not touch the count
- **GIVEN** a used-up wrong answer to a gap-fill item with `maxAttempts` 1
- **WHEN** teacher A sends a verdict, puts and removes a comment, and the student submits another answer
- **THEN** the verdict is 409 `ANSWER_AUTO_CHECKED`, the comment calls are 204, `attempts` stays 1 and the submit is 409 `NO_ATTEMPTS_LEFT`

#### Scenario: answers/R19-S14 The count stops at the largest integer
- **GIVEN** a gap-fill item with no limit and a stored answer whose `attempts` is set to 2147483646 directly in the database
- **WHEN** the student submits two different answers, neither of them stored
- **THEN** both are 200 and `attempts` is 2147483647 after each

### Requirement: R20 The accepted answers of a limited item are shown only after a correct answer or the last attempt
For an item with `maxAttempts`, an R8 entry, also as a `homework` R4 `answer`, SHALL have `acceptedAnswers` and `marks` null while the result is not `correct` and `attempts` < `maxAttempts`, computed at each read from the current limit. Otherwise, and always for the teacher (R9, `homework` R7), they are given. No other student or share response carries them. Entries of R8 and R9 carry `attempts` and the item's current `maxAttempts` (null without a limit).

#### Scenario: answers/R20-S1 While attempts are left no response or event of the student carries the accepted answers or marks
- **GIVEN** a student with an open English lesson holding a true-false item and an open Russian lesson holding a gap-fill item (gap ("ёлка")), both with `maxAttempts` 3, each item in a `new` homework of its course, and the student's stream open on an active session on the English lesson
- **WHEN** the student submits a wrong answer to each, reads the answers and the lessons of both, the homeworks and the progress of both courses, and teacher A puts a comment on each answer
- **THEN** the submit responses have exactly `itemId`, `result` and `submittedAt`; every R8 entry and homework `answer` has `acceptedAnswers` null, `marks` null, `attempts` 1 and `maxAttempts` 3; no lesson, homework item or progress response has an `acceptedAnswers` or `marks` value, the Russian ones not "ёлка"; and every `answer-updated` event holds only `itemId`

#### Scenario: answers/R20-S2 A correct answer or the last attempt shows them, and an item without a limit shows them as before
- **GIVEN** a student with a true-false item and a Russian gap-fill item with `maxAttempts` 2, another of each, also with `maxAttempts` 2, answered correctly at the first attempt, a wrong answer to an item with no limit, and a homework holding them all
- **WHEN** the student answers each of the first two wrong twice, with two different answers, and reads the answers and the homework; then the homework, holding also a limited item answered wrong once, is set `completed` directly and the student reads again
- **THEN** every entry of the used-up, the correct and the unlimited items has `acceptedAnswers` and `marks` as the snapshot gives them, equal in both reads, the correct ones with `attempts` 1 and `maxAttempts` 2; the item with attempts left has both null, also in the `completed` homework

#### Scenario: answers/R20-S3 The current limit decides at every read
- **GIVEN** a Russian gap-fill item with a wrong answer with `attempts` 2 and `maxAttempts` 3
- **WHEN** the student reads the answers after each of these: nothing; teacher A sets 2; sets 4; clears the limit; sets 5 and edits the payload; sets 2
- **THEN** `acceptedAnswers` and `marks` are null, given, null, given, null and given, the last with the accepted answers of the snapshot and `itemChanged` true; `attempts` stays 2 and `maxAttempts` is 3, 2, 4, null, 5 and 2

#### Scenario: answers/R20-S4 The teacher always sees the answer in full
- **GIVEN** a student's wrong answer with `attempts` 1 to an item with `maxAttempts` 3, and an answered voice-recording item, both in a homework
- **WHEN** teacher A reads the results (R9) and the homework (R7)
- **THEN** the limited item's entry has `acceptedAnswers` and `marks` given, `attempts` 1 and `maxAttempts` 3; the voice entry has `attempts` 1 and `maxAttempts` null; both reads give the same entries
