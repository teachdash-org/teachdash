## ADDED Requirements

### Requirement: R19 Submits are counted, and an attempt limit refuses a further one
The system SHALL count in `attempts` every stored submit of an answer (1 on the first, at most 2147483647); deleting the answer resets it. When the item has `maxAttempts` and the stored answer is `correct` or has `attempts` >= `maxAttempts`, a submit SHALL be 409 `NO_ATTEMPTS_LEFT` and change nothing, checked after `HOMEWORK_LOCKED` (R2) against the current limit. The refusal does not apply to an item whose current homework (`homework` R6) is `returned` with the item `redo`.

#### Scenario: answers/R19-S1 Every stored submit is counted, also without a limit, and an edit keeps the count
- **GIVEN** a logged-in student with an open English lesson holding a gap-fill item (gap ("cat")) with no limit
- **WHEN** the student submits ["dog"], ["dog"] again, ["cat"] and ["cat"] again, reading the answers (R8) after each, then teacher A edits the item's payload and reads the results (R9), and the student submits once more
- **THEN** every submit is 200, the R8 entry has `attempts` 1, 2, 3 and 4 with `maxAttempts` null, the R9 entry has `attempts` 4 after the edit, and after the last submit `attempts` is 5

#### Scenario: answers/R19-S2 A submit after the last attempt is refused and changes nothing
- **GIVEN** a Russian gap-fill item (gap ("кот")) with `maxAttempts` 2, answered wrong twice by a student, the teacher's comment on the answer, and the student's and the teacher's streams open on an active session
- **WHEN** the student submits ["кот"], and then ["пёс"]
- **THEN** both are 409 `NO_ATTEMPTS_LEFT` with no `errors` property, the row is unchanged (answer, result, `submitted_at`, `attempts` 2, comment and `previous_*`), and no stream receives `answer-saved` or `answer-updated`

#### Scenario: answers/R19-S3 With a limit a correct answer takes no further submit
- **GIVEN** English gap-fill items with a student: "One" with `maxAttempts` 5, "Two" with no limit
- **WHEN** the student submits the correct answer to both, then submits to both again; teacher A then sets `maxAttempts` 10 on "Two" and the student submits to it again
- **THEN** "One" refuses the second submit with 409 `NO_ATTEMPTS_LEFT` although attempts are left; "Two" accepts it (`attempts` 2) and refuses the third with 409 after the limit is set

#### Scenario: answers/R19-S4 The other refusals come before the attempt limit
- **GIVEN** a student whose answers have used up `maxAttempts` 1 on gap-fill items: one open, one in an `on review` homework, one then made teacher-only, one in a lesson then closed
- **WHEN** the student submits to the open item a body of 65537 bytes, then `{"answer": 5}`, then a valid answer, and submits a valid answer to each of the other three; teacher A submits to the open item
- **THEN** the responses are 413 `FILE_TOO_LARGE`, 400 `VALIDATION_FAILED` and 409 `NO_ATTEMPTS_LEFT`, then 409 `HOMEWORK_LOCKED`, 404 `NOT_FOUND` and 404 `NOT_FOUND`, and 403 `FORBIDDEN`; every row is unchanged

#### Scenario: answers/R19-S5 The current limit counts, not the one at the time of an answer
- **GIVEN** a gap-fill item with no limit, answered wrong twice by a student
- **WHEN** the student submits a wrong answer after each of these: teacher A sets `maxAttempts` 2, raises it to 3, lowers it to 1, clears it
- **THEN** the responses are 409 `NO_ATTEMPTS_LEFT`, 200, 409 and 200, and the row ends with `attempts` 4

#### Scenario: answers/R19-S6 Deleting the answer resets the count
- **GIVEN** a student who has used up `maxAttempts` 1 on five gap-fill items, each in its own open lesson, the lesson of the fifth having a second part
- **WHEN** the student restarts the first item and the lesson of the second, teacher A resets the third item and the lesson of the fourth and moves the fifth to the second part, and the student submits to each; teacher A then moves the fifth to another open lesson and the student submits there
- **THEN** the first four submits are 200 with `attempts` 1, the fifth is 409 `NO_ATTEMPTS_LEFT` after the move inside the lesson and 200 with `attempts` 1 after the move to another lesson

#### Scenario: answers/R19-S7 An item to redo in a returned homework takes submits until the homework is sent again
- **GIVEN** a `returned` homework of a student with two Russian gap-fill items in the state `redo`: "Раз" with `maxAttempts` 1 and a used-up wrong answer, "Два" with `maxAttempts` 3 and a correct answer; and a third, "Три", in `redo` with `maxAttempts` 3 and one wrong answer
- **WHEN** the student reads the answers (R8) and the homework, submits twice to "Раз" and "Два", restarts "Раз" and submits to it twice, then sends the homework and submits to both
- **THEN** the first four submits are 200 and the counter goes on (3 for "Раз", 3 for "Два"), after the restart the two are 200 with `attempts` 1 and 2, and after the send both are 409 `HOMEWORK_LOCKED`; in both reads before the submits "Раз" has `acceptedAnswers` and `marks` as the snapshot gives them and "Три" has both null

#### Scenario: answers/R19-S8 Only a redo item of a returned current homework is exempt
- **GIVEN** used-up wrong answers to gap-fill items with `maxAttempts` 1: "A" with the state `redo` in an `on review` homework, "B" with `todo` in a `returned` one, "C" in a `new` one, "D" with `redo` in an older `returned` homework and also in a newer `new` one, "E" in a `completed` one
- **WHEN** the student submits to each
- **THEN** "A" and "E" are 409 `HOMEWORK_LOCKED`, "B", "C" and "D" are 409 `NO_ATTEMPTS_LEFT`, and no row changes

#### Scenario: answers/R19-S9 Two submits at once cannot both take the last attempt
- **GIVEN** a gap-fill item: in one run with `maxAttempts` 3 and a wrong answer with `attempts` 2, the test holding that answer row `FOR UPDATE`; in another with `maxAttempts` 1 and no answer, the test holding the `answers` table in `SHARE ROW EXCLUSIVE` mode
- **WHEN** the student sends two submits, the test sees both waiting and releases
- **THEN** in each run one response is 200 and the other 409 `NO_ATTEMPTS_LEFT`, and the row holds the answer of the accepted one with `attempts` 3 in the first run and 1 in the second

#### Scenario: answers/R19-S10 A limit change and a submit are ordered
- **GIVEN** a gap-fill item with a stored wrong answer with `attempts` 1
- **WHEN** (submit first) the test holds the `answers` table in `SHARE ROW EXCLUSIVE` mode, the submit waits, then teacher A sends the `PUT` with 1, or for an item with `maxAttempts` 3 the `DELETE`; (change first) the test holds the item row `FOR UPDATE`, teacher A sends the `PUT` with 1, or for an item with `maxAttempts` 1 the `DELETE`, then the submit is sent; and the lock is released
- **THEN** with the submit first the teacher's request waits for it and both are 200; with the change first the submit after the `PUT` is 409 `NO_ATTEMPTS_LEFT` and after the `DELETE` 200

#### Scenario: answers/R19-S11 A submit and a restart at once are ordered
- **GIVEN** a gap-fill item with `maxAttempts` 1 and a used-up answer, and a second with `maxAttempts` 3 and `attempts` 1
- **WHEN** the test deletes the first row in an open transaction, the submit waits and the test commits; then, the test holding the second row `FOR UPDATE`, a submit and then the item restart wait, and the row is released
- **THEN** the first submit is 200 with `attempts` 1; in the second case the submit is 200, the restart 204 and no row is left

#### Scenario: answers/R19-S12 A submit waits for a return of the homework and then has the redo exemption
- **GIVEN** an `on review` homework with a gap-fill item in the state `todo`, its `maxAttempts` 1 used up, and the test holding the homework row `FOR UPDATE`
- **WHEN** teacher A returns the homework, the test sees the return waiting, the student submits, the test sees the submit waiting and releases
- **THEN** the return is 204 and the submit is 200 with `attempts` 2

#### Scenario: answers/R19-S13 A verdict and a comment do not touch the count
- **GIVEN** a used-up wrong answer to a gap-fill item with `maxAttempts` 1
- **WHEN** teacher A sends a verdict, puts and removes a comment, and the student submits
- **THEN** the verdict is 409 `ANSWER_AUTO_CHECKED`, the comment calls are 204, `attempts` stays 1 and the submit is 409 `NO_ATTEMPTS_LEFT`

#### Scenario: answers/R19-S14 The count stops at the largest integer
- **GIVEN** a gap-fill item with no limit and a stored answer whose `attempts` is set to 2147483646 directly in the database
- **WHEN** the student submits twice
- **THEN** both are 200 and `attempts` is 2147483647 after each

### Requirement: R20 The accepted answers of a limited item are shown only after a correct answer or the last attempt
For an item with `maxAttempts`, an R8 entry, also as a `homework` R4 `answer`, SHALL have `acceptedAnswers` and `marks` null while the result is not `correct` and `attempts` < `maxAttempts`, computed at each read from the current limit. Otherwise, and always for the teacher (R9, `homework` R7), they are given. No other student or share response carries them. Entries of R8 and R9 carry `attempts` and the item's current `maxAttempts` (null without a limit).

#### Scenario: answers/R20-S1 While attempts are left no response or event of the student carries the accepted answers or marks
- **GIVEN** a student with an open English lesson holding a true-false item and an open Russian lesson holding a gap-fill item (gap ("ёлка")), both with `maxAttempts` 3, each item in a `new` homework of its course, and the student's stream open on an active session on the English lesson
- **WHEN** the student submits a wrong answer to each, reads the answers and the lessons of both, the homeworks and the progress of both courses, and teacher A puts a comment on each answer
- **THEN** the submit responses have exactly `itemId`, `result` and `submittedAt`; every R8 entry and homework `answer` has `acceptedAnswers` null, `marks` null, `attempts` 1 and `maxAttempts` 3; no lesson, homework item or progress response has an `acceptedAnswers` or `marks` value, the Russian ones not "ёлка"; and every `answer-updated` event holds only `itemId`

#### Scenario: answers/R20-S2 A correct answer or the last attempt shows them, and an item without a limit shows them as before
- **GIVEN** a student with a true-false item and a Russian gap-fill item with `maxAttempts` 2, another of each, also with `maxAttempts` 2, answered correctly at the first attempt, a wrong answer to an item with no limit, and a homework holding them all
- **WHEN** the student answers the first two wrong twice and reads the answers and the homework; then the homework, holding also a limited item answered wrong once, is set `completed` directly and the student reads again
- **THEN** every entry of the used-up, the correct and the unlimited items has `acceptedAnswers` and `marks` as the snapshot gives them, equal in both reads, the correct ones with `attempts` 1 and `maxAttempts` 2; the item with attempts left has both null, also in the `completed` homework

#### Scenario: answers/R20-S3 The current limit decides at every read
- **GIVEN** a Russian gap-fill item with a wrong answer with `attempts` 2 and `maxAttempts` 3
- **WHEN** the student reads the answers after each of these: nothing; teacher A sets 2; sets 4; clears the limit; sets 5 and edits the payload; sets 2
- **THEN** `acceptedAnswers` and `marks` are null, given, null, given, null and given, the last with the accepted answers of the snapshot and `itemChanged` true; `attempts` stays 2 and `maxAttempts` is 3, 2, 4, null, 5 and 2

#### Scenario: answers/R20-S4 The teacher always sees the answer in full
- **GIVEN** a student's wrong answer with `attempts` 1 to an item with `maxAttempts` 3, and an answered voice-recording item, both in a homework
- **WHEN** teacher A reads the results (R9) and the homework (R7)
- **THEN** the limited item's entry has `acceptedAnswers` and `marks` given, `attempts` 1 and `maxAttempts` 3; the voice entry has `attempts` 1 and `maxAttempts` null; both reads give the same entries

## MODIFIED Requirements

### Requirement: R2 A student submits an answer to an answerable item of an open lesson
`PUT /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/answer` SHALL refuse a body over 64 KiB (413), look the item up in an open lesson (one identical 404 `NOT_FOUND` for any miss, teacher-only or non-answerable), validate the body (400), refuse an item locked by `homework` R6 (409 `HOMEWORK_LOCKED`), then R19 (409 `NO_ATTEMPTS_LEFT`), else 200 `{itemId, result, submittedAt}` only. A refusal changes nothing. Teacher or admin: 403. The lookup locks the access row `FOR SHARE`.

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

#### Scenario: answers/R2-S13 A body over 64 KiB is refused before the lookup
- **GIVEN** a logged-in student with a lesson "Open" open for them holding a gap-fill item and a theory item, and a lesson "Shut" closed for them holding a gap-fill item
- **WHEN** the student submits a body of exactly 65536 bytes (the valid JSON `{"answer": ["cat"]}` padded with spaces) to the gap-fill item of "Open", and a body of 65537 bytes to that item, to the theory item, to an unknown item id and to the item of "Shut", and a form-urlencoded body (`application/x-www-form-urlencoded`) of 65537 bytes to that item
- **THEN** the first response is 200, the other five are 413 `FILE_TOO_LARGE` with `limitBytes` 65536, no `errors` property and equal bodies (the existing too-large code and shape of media-files R2), and `answers` has only the row of the first submit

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

### Requirement: R8 A student reads their own results of an open lesson, with the accepted answers of what they answered
`GET /api/student/courses/{courseId}/lessons/{lessonId}/answers` SHALL give 200 for an open lesson: an array in part and item order, `[]` if none, one entry per answered, not teacher-only item, exactly `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks`, `checkedAt`, `comment`, `commentedAt`, `previous`, `locked`, `attempts`, `maxAttempts`; accepted answers and marks are per snapshot unit or `null`, and hidden as R20. `no-store`. Not open: 404; 403, 401 first.

#### Scenario: answers/R8-S1 An English lesson gives the answered items in position order with the exact properties and all three results
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with the lesson "Greetings" open for her, holding the part "Warm-up" (position 1) with the gap-fill item "Cats" (position 1, gaps ("cat", "kitty") and ("mat", "rug")) and the voice-recording item with no title and no `text` (position 2), and the part "Practice" (position 2) with the photo-answer item "Photo of your room"; Anna has answered "Photo of your room" with one file, then the untitled voice item with one file, then "Cats" with ["kitty", "rug"] and then "Cats" again with ["dog", "rug"], the injected clock advanced by a minute before each submit
- **WHEN** Anna reads the answers of "Greetings"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store` and three entries in the order "Cats", the untitled voice item, "Photo of your room", each with exactly the properties `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks`, `checkedAt`, `comment`, `commentedAt`, `previous`, `locked`, `attempts` and `maxAttempts`, with `checkedAt`, `comment`, `commentedAt`, `previous` and `maxAttempts` null and `locked` false in all three, `attempts` being 2 for "Cats" and 1 for the others; the first has the result `wrong`, the answer ["dog", "rug"], `itemChanged` false, `acceptedAnswers` [["cat", "kitty"], ["mat", "rug"]] and `marks` ["wrong", "correct"]; the second has the result `unchecked`, the answer `{mediaId}` of its file, `acceptedAnswers` null and `marks` null; the third has the result `unchecked`, the answer `{mediaIds}` of its file, `acceptedAnswers` null and `marks` null; `submittedAt` of "Photo of your room" and of the voice item equals the time of their submit, and that of "Cats" the time of its second submit, which is later than the first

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
- **THEN** the answers have exactly one entry, for "Cats", with `acceptedAnswers` [["cat"]], and nothing for "Dogs", so "dog" is nowhere in the body; the lesson read has no `acceptedAnswers` and no `marks` property and no accepted answer of either item; the submit response has exactly `itemId`, `result` and `submittedAt`

#### Scenario: answers/R8-S6 A type without a projection gives null, a gap-fill answer gives one array per gap, and a corrupt payload fails
- **GIVEN** an item type that overrides none of the accepted-answers hook, the marks hook and the auto-checked flag, the voice-recording, photo-answer, dropdown, test and true-false types, a gap-fill payload with the gaps ("cat", "kitty"), ("sat") and ("mat") with the answer ["kitty", "dog", "mat"] and an `en` course normalisation, and the gap-fill payloads with no segments, with a segment of an unknown type, with a gap whose `answers` is null and with a gap whose `answers` is empty
- **WHEN** the accepted-answers hook (payload and answer), the marks hook (payload, answer and context) and the auto-checked flag are read from the type with no overrides and from the gap-fill payloads, and the flag alone from the five named types
- **THEN** the first gives null, null and false; the flag is false for voice-recording and photo-answer and true for dropdown, test and true-false; the second gives [["cat", "kitty"], ["sat"], ["mat"]], strings only, in gap order, and none of the other payload properties, the marks ["correct", "wrong", "correct"] (the answers R4 match of each gap) and true; for each corrupt payload both hooks throw

#### Scenario: answers/R8-S7 After an edit the old accepted answers and itemChanged show for a correct and a wrong answer, and a resubmit shows the new ones
- **GIVEN** a logged-in student with an open lesson holding in one part the gap-fill items "Cats" (position 1, one gap ("cat")) and "Dogs" (position 2, one gap ("dog")), answered with ["cat"] (correct) and [""] (a blank answer, wrong) at version 1; teacher A then edits "Cats" to version 2 with the title "Lions" and two gaps ("lion") and ("tiger"), and edits "Dogs" to version 2 with the gap ("wolf")
- **WHEN** the student reads the answers, then teacher A moves "Dogs" before "Lions" and the student reads again, then the clock is advanced, the student submits ["lion", "tiger"] to "Lions" and reads again
- **THEN** the first read has the entries "Cats" (result `correct`, answer ["cat"], `itemChanged` true, `acceptedAnswers` [["cat"]], one array although the item now has two gaps) and "Dogs" (result `wrong`, answer [""], `itemChanged` true, `acceptedAnswers` [["dog"]]); the second read has the same two entries in the order "Dogs", "Cats" (a move does not change `itemChanged`); the third has "Lions" with the result `correct`, the answer ["lion", "tiger"], `itemChanged` false, `acceptedAnswers` [["lion"], ["tiger"]] and a `submittedAt` equal to the resubmit time, and "Dogs" unchanged; the entries have `marks` ["correct"] and ["wrong"] in the first and second reads (one mark although "Cats" now has two gaps), and ["correct", "correct"] and ["wrong"] in the third; no response before the resubmit contains "lion", "tiger" or "wolf"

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
`GET /api/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}/answers` SHALL return 200 for an own course's lesson and an assigned student, open or closed: R8's array, teacher-only items included, each entry with R8's properties except `locked`, unhidden (R20), plus current `teacherOnly` and `item` `{type, title, payload}` from the snapshot. `no-store`. Any other course, student or lesson: one identical 404; student or admin 403; deactivated or no session 401; role first.

#### Scenario: answers/R9-S1 An English lesson gives the answered items with the exact properties, the item as answered and all three results
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, and the lesson "Greetings" holding the part "Warm-up" (position 1) with the gap-fill item "Cats" (gaps ("cat", "kitty") and ("mat", "rug")) and the voice-recording item with no title and no `text`, and the part "Practice" (position 2) with the photo-answer item "Photo of your room"; Anna has answered all three, "Cats" with ["kitty", "dog"], and the lesson is open for her
- **WHEN** teacher A reads Anna's answers of "Greetings"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store` and three entries in the order "Cats", the untitled voice item, "Photo of your room", each with exactly the properties `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks`, `checkedAt`, `comment`, `commentedAt`, `previous`, `attempts`, `maxAttempts`, `teacherOnly` and `item`, `checkedAt`, `comment`, `commentedAt`, `previous` and `maxAttempts` being null and `attempts` 1 in all three; `item` has exactly `type`, `title` and `payload`; the first has the result `wrong`, the answer ["kitty", "dog"], `acceptedAnswers` [["cat", "kitty"], ["mat", "rug"]], `marks` ["correct", "wrong"], `item.type` "gap-fill", `item.title` "Cats" and a payload equal to the item payload with the accepted answers ("cat", "kitty") and ("mat", "rug"); the others have the result `unchecked`, `acceptedAnswers` null, `marks` null and the types "voice-recording" (with `item.title` present and null and a payload without `text`) and "photo-answer"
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
