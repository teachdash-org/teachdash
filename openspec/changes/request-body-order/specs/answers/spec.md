## MODIFIED Requirements

### Requirement: R2 A student submits an answer to an answerable item of an open lesson
`PUT /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/answer` SHALL look the item up in an open lesson (one identical 404 `NOT_FOUND` for any miss, teacher-only or non-answerable), refuse a body over 64 KiB (413), validate the body (400), refuse an item locked by `homework` R6 (409 `HOMEWORK_LOCKED`), then R19 (409 `NO_ATTEMPTS_LEFT`), else 200 `{itemId, result, submittedAt}` only. A refusal changes nothing. Teacher or admin: 403. The lookup locks the access row `FOR SHARE`.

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

### Requirement: R10 The teacher of the student sets and takes back the verdict on an answer the system does not check
`PUT` and `DELETE /api/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}/items/{itemId}/answer/verdict` SHALL let the student's teacher, in any lesson, on a type not auto-checked, set `result` `correct` or `wrong` (PUT `{result, submittedAt}`) or reset it (DELETE), 204, setting or clearing `checkedAt`. Refusals in order: 403, 401, 404, 413 as answers R2, 400, 409 `ANSWER_AUTO_CHECKED`, 409 `ANSWER_CHANGED`. A repeated PUT renews `checkedAt`; the answers R1 overwrite clears it.

#### Scenario: answers/R10-S1 The teacher sets a verdict on a voice answer, changes and repeats it, and only the verdict columns change
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en"), the students "Anna Smith" and "Boris Black" assigned to it, the lesson "Greetings" open for both, holding a voice-recording item "Say hello" that both have answered with a file, and the injected clock fixed
- **WHEN** teacher A reads Anna's answers, sends `PUT .../answer/verdict` with `{"result": "correct", "submittedAt": <the submittedAt read>}`, the clock is advanced by one minute, teacher A sends `{"result": "wrong", "submittedAt": <the same value>}`, the clock is advanced by one more minute, and teacher A sends `wrong` again with the same `submittedAt`
- **THEN** all three responses are 204 with no body; after the first Anna's row has the result `correct` and `checked_at` equal to the clock at millisecond precision, after the second the result `wrong` and `checked_at` one minute later, after the third (the same result) the result `wrong` and `checked_at` two minutes after the first; the answer, the item version, the snapshot and `submitted_at` of Anna's row are unchanged, and Boris's row is unchanged with the result `unchecked` and `checked_at` null

#### Scenario: answers/R10-S2 A verdict on a Russian photo answer is stored, and unknown properties are ignored
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target), the student "Анна Иванова" assigned to it, the lesson "Сочинение" open for her, holding the photo-answer item "Фото тетради" with the title in Cyrillic, answered with one photo, and the injected clock fixed
- **WHEN** teacher A sends `PUT .../answer/verdict` with `{"result": "wrong", "submittedAt": <the submittedAt read>, "comment": "ёлка", "extra": 1}`
- **THEN** the response is 204 and the row has the result `wrong` and `checked_at` equal to the clock; the unknown properties are ignored and stored nowhere, and the item title, the answer and the snapshot are unchanged

#### Scenario: answers/R10-S3 DELETE takes the verdict back, and DELETE on an unchecked answer is 204 too
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item answered with a file and a photo-answer item answered with a photo, with a verdict `correct` set on the voice answer, and the injected clock fixed
- **WHEN** teacher A sends `DELETE .../answer/verdict` for the voice item, then again for the voice item, and then for the photo item, which has no verdict
- **THEN** all three responses are 204 with no body; the voice row has the result `unchecked` and `checked_at` null, the photo row is unchanged with the result `unchecked` and `checked_at` null, and the answers, snapshots and `submitted_at` of both rows are unchanged

#### Scenario: answers/R10-S4 A verdict on an answer of an auto-checked type is 409 ANSWER_AUTO_CHECKED, for PUT and DELETE, and stores nothing
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a gap-fill item answered with ["cat"] (result `correct`) and a gap-fill item answered with ["dog"] (result `wrong`)
- **WHEN** teacher A sends `PUT .../answer/verdict` with `{"result": "wrong", "submittedAt": <the submittedAt read>}` for the first item, with `{"result": "correct", "submittedAt": <the submittedAt of an older version of the answer>}` for the second item, and `DELETE .../answer/verdict` for both
- **THEN** all four responses are 409 with the code `ANSWER_AUTO_CHECKED` (the second PUT too, not `ANSWER_CHANGED`) and no `errors` property; both rows are unchanged with their results and `checked_at` null

#### Scenario: answers/R10-S5 A verdict on an answer the student has submitted again is 409 ANSWER_CHANGED and stores nothing
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item answered with a file, the answer read by teacher A, and then answered again by the student with another file after the clock is advanced by a minute
- **WHEN** teacher A sends `PUT .../answer/verdict` with `{"result": "correct", "submittedAt": <the submittedAt read before the resubmit>}`
- **THEN** the response is 409 with the code `ANSWER_CHANGED` and no `errors` property, and the row is unchanged: the result `unchecked`, `checked_at` null and the second file

#### Scenario: answers/R10-S6 submittedAt is compared at millisecond precision
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a photo-answer item answered with a photo at the time "2026-03-01T10:00:00.123Z" (the injected clock), and the item row's `submitted_at` stored at that millisecond
- **WHEN** teacher A sends `PUT .../answer/verdict` with `"submittedAt": "2026-03-01T10:00:00.123987Z"`, then with `"2026-03-01T10:00:00.124Z"`, then with `"2026-03-01T10:00:00.123Z"`
- **THEN** the first response is 204 (the digits below the millisecond are cut off) and sets the verdict `correct`; the second is 409 `ANSWER_CHANGED` and the row keeps the verdict of the first; the third is 204

#### Scenario: answers/R10-S7 A missing or invalid result or submittedAt is 400 VALIDATION_FAILED at that field, and a refused value is never echoed
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item answered with a file, with the verdict `correct` already set
- **WHEN** teacher A sends `PUT .../answer/verdict` with each body in turn: `{"submittedAt": <the submittedAt read>}`, `{"result": null, "submittedAt": ...}`, `{"result": "unchecked", "submittedAt": ...}`, `{"result": "Correct", "submittedAt": ...}`, `{"result": 1, "submittedAt": ...}`, `{"result": "секретныйсбой", "submittedAt": ...}`, `{"result": "wrong"}`, `{"result": "wrong", "submittedAt": null}`, `{"result": "wrong", "submittedAt": "yesterday"}`, `{"result": "wrong", "submittedAt": 1767225600000}`, `{"result": "wrong", "submittedAt": "2026-03-01"}`, `{"result": "bad", "submittedAt": "yesterday"}`, `{"result": 1}` and, for a year outside 0001 to 9999, `{"result": "wrong", "submittedAt": "+300000-01-01T00:00:00Z"}`, `{"result": "wrong", "submittedAt": "-9999-01-01T00:00:00Z"}` and `{"result": "wrong", "submittedAt": "+999999999-01-01T00:00:00Z"}`
- **THEN** every response is 400 `VALIDATION_FAILED`; the first eleven have exactly one entry in `errors`: `REQUIRED` at `result` for the first and second body, `INVALID_FORMAT` at `result` for the third to sixth, `REQUIRED` at `submittedAt` for the seventh and eighth and `INVALID_FORMAT` at `submittedAt` for the ninth to eleventh; the twelfth has both entries, `INVALID_FORMAT` at `result` and then `INVALID_FORMAT` at `submittedAt`, the thirteenth `INVALID_FORMAT` at `result` and then `REQUIRED` at `submittedAt`, and the last three (a year outside 0001 to 9999) exactly one entry, `INVALID_FORMAT` at `submittedAt` (all errors come together, sorted by field, as answers R2-S9); no body contains "секретныйсбой", and the row is unchanged with the result `correct`

#### Scenario: answers/R10-S8 An item with no answer row is 404, and the lookup comes before the input check
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item that the student has not answered and a voice-recording item answered with a file
- **WHEN** teacher A sends `PUT .../answer/verdict` with a valid body and with the body `{"result": "bad"}` for the unanswered item, and `DELETE .../answer/verdict` for it
- **THEN** all three responses are 404 `NOT_FOUND` with no `errors` property and equal bodies, no row exists for the unanswered item, and the answered item's row is unchanged

#### Scenario: answers/R10-S9 Another teacher's course, student, lesson, item or answer and malformed ids are one identical 404
- **GIVEN** teacher A with the students "Anna" and "Вера" ("Вера" assigned to the course "English B2" only) and the courses "English B1" (Anna assigned, the lessons "Greetings" and "Articles" open for her, each holding an answered voice-recording item) and "English B2" (Anna and "Вера" assigned, the lesson "Travel" with an answered photo-answer item), and teacher B with the course "Грамматика", the lesson "Глагол" with an answered voice-recording item, the student "Борис" assigned to it, and a student "Глеб" of teacher B who has been removed
- **WHEN** teacher A sends `PUT` (with a valid body) and `DELETE` on the verdict of Anna's item through B's course, B's lesson, B's item, B's student, "Вера" for "Greetings" and the item of "Travel" through "Greetings", the item of "Articles" through "Greetings" and the item of "Greetings" through "Articles" (one course, one student, the lesson and the item not matching), an unknown course, student, lesson and item id, and the malformed ids "abc" and "123" in each place; teacher B sends the same for "Борис" with A's lesson id; and teacher A sends them for the removed "Глеб" and for an unassigned student of A
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property, the bodies are equal to each other and to the 404 of R9-S6, none contains a title or an answer, and no row of any student has changed

#### Scenario: answers/R10-S10 The verdict works in an open and in a closed lesson
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson holding a voice-recording item answered with a file, closed for the student, and the lesson-access endpoints
- **WHEN** teacher A sets the verdict `wrong` on the closed lesson, opens the lesson and sets `correct`, closes it again and takes the verdict back
- **THEN** the three responses are 204 and the row shows `wrong`, `correct` and then `unchecked`, with `checked_at` null after the last step

#### Scenario: answers/R10-S11 A student and an admin get 403, a deactivated teacher and a visitor get 401, and the check order holds
- **GIVEN** teacher A and a student assigned to a course with a lesson open for them holding an answered voice-recording item and an answered gap-fill item, another student of teacher A, an admin, a client with no session, and teacher B deactivated after login, with a valid session
- **WHEN** the student, the other student and the admin send `PUT` (valid body) and `DELETE` on the verdict of the answered voice item and of an unknown item id; the client and deactivated teacher B send the same; and teacher A sends in turn the body `{"result": "bad"}` for an unknown item, the body `{"result": "bad"}` for the gap-fill item, and a valid body with an older `submittedAt` for the gap-fill item
- **THEN** the responses of the students and the admin are 403 `FORBIDDEN`, those of the client and teacher B are 401 `UNAUTHENTICATED`, none containing a stored answer; teacher A's three are 404 `NOT_FOUND`, 400 `VALIDATION_FAILED` and 409 `ANSWER_AUTO_CHECKED` in this order; no row has changed

#### Scenario: answers/R10-S12 A new submit after a verdict resets the result to the type's check and checkedAt to null, and the old read is refused
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with a lesson open for her holding a voice-recording item answered with a file, and a verdict `correct` set by teacher A on that answer, with the injected clock fixed
- **WHEN** the clock is advanced by a minute, Anna submits the item again with another file, and teacher A sends `PUT .../answer/verdict` with `{"result": "wrong", "submittedAt": <the submittedAt of the first answer>}`
- **THEN** after the submit Anna's row has the result `unchecked`, `checked_at` null, the second file and the new `submitted_at`; the verdict request is 409 `ANSWER_CHANGED` and the row is still `unchecked` with `checked_at` null

#### Scenario: answers/R10-S13 A submit arriving during a verdict queues behind it, and the verdict does not survive the submit
- **GIVEN** a logged-in student "Anna Smith" assigned to a course of teacher A, with a lesson open for her holding a voice-recording item answered with a file, the answer read by teacher A, the injected clock fixed, and the test holding Anna's answer row `FOR UPDATE` in its own transaction
- **WHEN** teacher A sends `PUT .../answer/verdict` with `{"result": "correct", "submittedAt": <the submittedAt read>}`, the test waits until it waits on that lock (`pg_blocking_pids`, no sleep), the clock is advanced by a minute, Anna submits the item again with another file, the test waits until that request waits too, and the test releases the lock
- **THEN** the verdict is 204 (it holds the earlier locks and the row lock queue serves it first) and the submit is 200, never a 500; the row ends with the second file, the result `unchecked`, `checked_at` null and the new `submitted_at`

#### Scenario: answers/R10-S14 An unassign, a student removal or a teacher deactivation arriving during a verdict queues behind it and never gives a 500
- **GIVEN** teacher A with the students "Anna", "Борис" and teacher B with the student "Вера", each assigned to a course with a lesson open for them holding a voice-recording item answered with a file, a verdict request prepared for each, and for each case the test holding the answer row `FOR UPDATE` in its own transaction
- **WHEN** in three separate runs teacher A sends the verdict for Anna, the test waits until the request waits on the lock, teacher A removes Anna's assignment, the test waits until that request waits too, and the test releases the lock; the same with the removal of "Борис" from A's students; and the same with teacher B's verdict for "Вера" and the admin deactivating teacher B
- **THEN** in each run the verdict is 204 (it holds the teacher, course and assignment locks, so the ending waits behind it) and the ending is 204, never a 500; afterwards no answer, `lesson_access` row or assignment of the ended student exists, and other students' answers are unchanged

#### Scenario: answers/R10-S15 No answer, comment or refused value reaches the log
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item with the title "секретныйключ", answered with a file, a gap-fill item with the gap ("секретныйключ") answered with ["секретныйответ"], and the log output being captured
- **WHEN** teacher A sets a verdict, takes it back, sends the body `{"result": "секретныйсбой", "submittedAt": "секретныйсбой"}`, and sends a verdict for the gap-fill item
- **THEN** the captured log output contains none of "секретныйключ", "секретныйответ" and "секретныйсбой", and no snapshot text, and may contain the ids

#### Scenario: answers/R10-S16 A body over 64 KiB, a malformed body and an empty or non-object body are refused with the codes and the order of the submit
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item answered with a file, and the answer read by teacher A
- **WHEN** teacher A sends `PUT .../answer/verdict` with a valid body padded with spaces to exactly 65536 bytes and then to 65537 bytes for the item; the same 65537 bytes, the broken JSON `{"result":` and the valid JSON with trailing tokens `{"result": "correct", "submittedAt": "..."} xyz` for an unknown item id; the broken JSON and the JSON with trailing tokens for the item; and an empty body, the JSON `null`, `[]`, `"x"`, `5` and `{}` for the item
- **THEN** the first response is 204; the 65537 bytes to the item are 413 `FILE_TOO_LARGE` with `limitBytes` 65536 and no `errors` property; the 65537 bytes to the unknown item id are 404 `NOT_FOUND` (the lookup comes before the size, as answers R2); the broken JSON and the trailing tokens to the unknown item id are 404 `NOT_FOUND` (the lookup comes before parsing); the broken JSON and the trailing tokens to the item are 400 `MALFORMED_REQUEST` with no `errors` property; the last six are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "result", code: "REQUIRED"}, {field: "submittedAt", code: "REQUIRED"}]`; only the first request changed the row

#### Scenario: answers/R10-S17 submittedAt accepts Z or a numeric offset and 0 to 9 fraction digits, and is compared in milliseconds
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a photo-answer item answered with a photo at the time "2026-03-01T10:00:00.000Z" (the injected clock)
- **WHEN** teacher A sends `PUT .../answer/verdict` with `"submittedAt"` set in turn to "2026-03-01T10:00:00Z", "2026-03-01T11:00:00.0+01:00", "2026-03-01T10:00:00.000000000Z", then "2026-03-01T10:00:00" (no offset), "2026-03-01T10:00:00.0000000000Z" (ten fraction digits) and "2026-03-01 10:00:00Z" (a space for the T)
- **THEN** the first three responses are 204 and set the verdict; the last three are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "submittedAt", code: "INVALID_FORMAT"}]`; the row is unchanged by the last three

### Requirement: R12 The teacher of the student sets, replaces and removes a comment on an answer
`PUT` and `DELETE /api/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}/items/{itemId}/answer/comment` SHALL let the student's teacher, in any lesson, on an answer of any type, set or replace the comment (PUT `{text, submittedAt}`, `text` 1 to 2000 UTF-16 units, not blank) or remove it (DELETE), 204. Refusals in order: 403, 401, 404, 413 as answers R2, 400, 409 `ANSWER_CHANGED`. The answers R1 overwrite clears the comment.

#### Scenario: answers/R12-S1 The teacher sets, replaces and repeats a comment, and only the comment columns change
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en"), the students "Anna Smith" and "Boris Black" assigned to it, the lesson "Greetings" open for both, holding a voice-recording item "Say hello" that both have answered with a file, a verdict `correct` set on Anna's answer, and the injected clock fixed
- **WHEN** teacher A reads Anna's answers, sends `PUT .../answer/comment` with `{"text": "Good, but say it slower", "submittedAt": <the submittedAt read>}`, the clock is advanced by one minute, teacher A sends `{"text": "Much better", "submittedAt": <the same value>}`, the clock is advanced by one more minute, and teacher A sends "Much better" again with the same `submittedAt`
- **THEN** all three responses are 204 with no body; after the first Anna's row has `comment_text` "Good, but say it slower" and `commented_at` equal to the clock at millisecond precision, after the second "Much better" and `commented_at` one minute later, after the third "Much better" and `commented_at` two minutes after the first (a repeated text renews the time); the result `correct`, `checked_at`, the answer, the snapshot and `submitted_at` of Anna's row are unchanged, and Boris's row has no comment

#### Scenario: answers/R12-S2 A Russian comment is stored as given in an open and in a closed lesson, on any type, and unknown properties are ignored
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target), the student "Анна Иванова" assigned to it, the lesson "Сочинение" closed for her, holding the photo-answer item "Фото тетради" answered with one photo and the gap-fill item "Лес" (gap ("ёлка")) answered with ["сосна"] (result `wrong`), and the injected clock fixed
- **WHEN** teacher A sends `PUT .../answer/comment` for "Фото тетради" with `{"text": "  Хорошо, ёлка 🙂\nНо проверь окончания  ", "submittedAt": <the submittedAt read>, "result": "wrong", "extra": 1}`, sends a comment for "Лес" with "Ёлка, а не сосна", opens the lesson and replaces the comment of "Фото тетради" with "Ещё раз"
- **THEN** all responses are 204; the first row, read after the first PUT, stores the text exactly as sent (leading and trailing spaces, the newline and the emoji kept) and, read again after the replace, stores "Ещё раз", the second row stores "Ёлка, а не сосна" with the result `wrong` and `checked_at` null unchanged (a comment never changes the result), `commented_at` equals the clock in each case, and the unknown properties are ignored and stored nowhere

#### Scenario: answers/R12-S3 DELETE removes the comment, and DELETE with no comment is 204 too
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item answered with a file, with a comment and the verdict `wrong` set, and a gap-fill item answered with ["cat"] with no comment, and the injected clock fixed
- **WHEN** teacher A sends `DELETE .../answer/comment` for the voice item, again for the voice item, and then for the gap-fill item
- **THEN** all three responses are 204 with no body; the voice row has `comment_text` and `commented_at` null and keeps the result `wrong` and its `checked_at`; the gap-fill row is unchanged with the result `correct`; the answers, snapshots and `submitted_at` of both rows are unchanged

#### Scenario: answers/R12-S4 A comment on an answer the student has submitted again is 409 ANSWER_CHANGED, submittedAt is compared in milliseconds and only the strict forms are accepted
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item answered with a file and a photo-answer item answered with a photo at the time "2026-03-01T10:00:00.123Z" (the injected clock), and the voice answer read by teacher A and then answered again by the student after the clock is advanced by a minute
- **WHEN** teacher A sends `PUT .../answer/comment` for the voice item with the `submittedAt` read before the resubmit; and for the photo item with `"submittedAt"` set in turn to "2026-03-01T10:00:00.123987Z", "2026-03-01T10:00:00.124Z", "2026-03-01T10:00:00.123Z", "2026-03-01T11:00:00.123+01:00", then "2026-03-01T10:00:00.123" (no offset), "2026-03-01T10:00:00.1230000000Z" (ten fraction digits), "2026-03-01 10:00:00.123Z" (a space for the T) and "2026-03-01T10:00Z" (no seconds) and, for a year outside 0001 to 9999, "+300000-01-01T00:00:00Z", "-9999-01-01T00:00:00Z" and "+999999999-01-01T00:00:00Z"
- **THEN** the voice request is 409 `ANSWER_CHANGED` with no `errors` property and the voice row has no comment; the photo responses are 204, 409 `ANSWER_CHANGED`, 204 and 204, then seven times 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "submittedAt", code: "INVALID_FORMAT"}]`; the 409 and the 400s change nothing

#### Scenario: answers/R12-S5 A missing or invalid text or submittedAt is 400 VALIDATION_FAILED at that field, the limits count UTF-16 units, and a refused value is never echoed
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item answered with a file and the comment "Старый" already set, and the `submittedAt` read
- **WHEN** teacher A sends `PUT .../answer/comment` with each body in turn, the `submittedAt` read being S: `{"submittedAt": S}`, `{"text": null, ...}`, `{"text": "", ...}`, `{"text": "   ", ...}`, `{"text": "\n\t", ...}`, `{"text": "U+00A0", ...}` (one no-break space, not a plain space), `{"text": 1, ...}`, `{"text": ["a"], ...}`, `{"text": "a\u0000b", ...}`, `{"text": "a\ud800b", ...}`, `{"text": "<2001 times ё>", ...}`, `{"text": "<1001 emoji>", ...}`, `{"text": "ok"}`, `{"text": "ok", "submittedAt": null}`, `{"text": "ok", "submittedAt": "yesterday"}`, `{"text": 1, "submittedAt": "yesterday"}` and `{"text": "a\u0000секретныйсбой", ...}`; and then with the text of 2000 times "ё" and the text of 1000 emoji (2000 units)
- **THEN** every body of the first list gives 400 `VALIDATION_FAILED` with exactly these entries in `errors`: `REQUIRED` at `text` for the first to the sixth, `INVALID_TYPE` at `text` for the seventh and the eighth, `INVALID_FORMAT` at `text` for the ninth, tenth and the last, `TOO_LONG` at `text` for the two long ones, `REQUIRED` at `submittedAt` for the thirteenth and fourteenth, `INVALID_FORMAT` at `submittedAt` for the fifteenth, and both entries for the sixteenth, `INVALID_FORMAT` at `submittedAt` and then `INVALID_TYPE` at `text` (all errors come together, sorted by field); no body contains "секретныйсбой"; the row keeps "Старый" until the last two, which are 204 and store the texts exactly

#### Scenario: answers/R12-S6 An item with no answer row is 404, and the lookup comes before the input check
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item that the student has not answered and a voice-recording item answered with a file
- **WHEN** teacher A sends `PUT .../answer/comment` with a valid body and with the body `{"text": ""}` for the unanswered item, and `DELETE .../answer/comment` for it
- **THEN** all three responses are 404 `NOT_FOUND` with no `errors` property and equal bodies, no row exists for the unanswered item, and the answered item's row is unchanged

#### Scenario: answers/R12-S7 Another teacher's course, student, lesson, item or answer and malformed ids are one identical 404
- **GIVEN** teacher A with the students "Anna" and "Вера" ("Вера" assigned to the course "English B2" only) and the courses "English B1" (Anna assigned, the lessons "Greetings" and "Articles" open for her, each holding an answered voice-recording item) and "English B2" (Anna and "Вера" assigned, the lesson "Travel" with an answered photo-answer item), and teacher B with the course "Грамматика", the lesson "Глагол" with an answered voice-recording item, the student "Борис" assigned to it, a student "Глеб" of teacher B who has been removed
- **WHEN** teacher A sends `PUT` (with a valid body) and `DELETE` on the comment of Anna's item through B's course, B's lesson, B's item, B's student, "Вера" for "Greetings" and the item of "Travel" through "Greetings", the item of "Articles" through "Greetings" and the item of "Greetings" through "Articles", an unknown course, student, lesson and item id, and the malformed ids "abc" and "123" in each place; teacher B sends the same for "Борис" with A's lesson id; and teacher A sends them for the removed "Глеб" and for an unassigned student of A
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property, the bodies are equal to each other and to the 404 of R9-S6, none contains a title, an answer or a comment, and no row of any student has changed

#### Scenario: answers/R12-S8 A student and an admin get 403, a deactivated teacher and a visitor get 401, and the check order holds
- **GIVEN** teacher A and a student assigned to a course with a lesson open for them holding an answered voice-recording item, another student of teacher A, an admin, a client with no session, and teacher B deactivated after login, with a valid session
- **WHEN** the student, the other student and the admin send `PUT` (valid body) and `DELETE` on the comment of the answered item and of an unknown item id; the client and deactivated teacher B send the same; and teacher A sends in turn the body `{"text": ""}` for an unknown item, the body `{"text": ""}` for the item, and a valid body with an older `submittedAt` for the item
- **THEN** the responses of the students and the admin are 403 `FORBIDDEN`, those of the client and teacher B are 401 `UNAUTHENTICATED`, none containing a stored answer; teacher A's three are 404 `NOT_FOUND`, 400 `VALIDATION_FAILED` and 409 `ANSWER_CHANGED` in this order; no row has changed

#### Scenario: answers/R12-S9 A new submit after a comment clears the comment and the verdict, and the old read is refused
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with a lesson open for her holding a voice-recording item answered with a file, a verdict `correct` and the comment "Good" set by teacher A, and the injected clock fixed
- **WHEN** the clock is advanced by a minute, Anna submits the item again with another file, and teacher A sends `PUT .../answer/comment` with `{"text": "Again", "submittedAt": <the submittedAt of the first answer>}`
- **THEN** after the submit Anna's row has the result `unchecked`, `checked_at`, `comment_text` and `commented_at` null, the second file and the new `submitted_at`; the comment request is 409 `ANSWER_CHANGED` and the row still has no comment

#### Scenario: answers/R12-S10 A submit arriving during a comment queues behind it, and the comment does not survive the submit
- **GIVEN** a logged-in student "Anna Smith" assigned to a course of teacher A, with a lesson open for her holding a voice-recording item answered with a file, the answer read by teacher A, the injected clock fixed, and the test holding Anna's answer row `FOR UPDATE` in its own transaction
- **WHEN** teacher A sends `PUT .../answer/comment` with `{"text": "Good", "submittedAt": <the submittedAt read>}`, the test waits until it waits on that lock (`pg_blocking_pids`, no sleep), the clock is advanced by a minute, Anna submits the item again with another file, the test waits until that request waits too, and the test releases the lock
- **THEN** the comment is 204 and the submit is 200, never a 500; the row ends with the second file, the result `unchecked`, no comment, no `commented_at` and the new `submitted_at`

#### Scenario: answers/R12-S11 An unassign, a student removal or a teacher deactivation arriving during a comment queues behind it and never gives a 500
- **GIVEN** teacher A with the students "Anna", "Борис" and teacher B with the student "Вера", each assigned to a course with a lesson open for them holding a voice-recording item answered with a file, a comment request prepared for each, and for each case the test holding the answer row `FOR UPDATE` in its own transaction
- **WHEN** in three separate runs teacher A sends the comment for Anna, the test waits until the request waits on the lock, teacher A removes Anna's assignment, the test waits until that request waits too, and the test releases the lock; the same with the removal of "Борис" from A's students; and the same with teacher B's comment for "Вера" and the admin deactivating teacher B
- **THEN** in each run the comment is 204 and the ending is 204, never a 500; afterwards no answer, `lesson_access` row or assignment of the ended student exists, and other students' answers are unchanged

#### Scenario: answers/R12-S12 No answer, comment or refused value reaches the log
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item with the title "секретныйключ", answered with a file, a gap-fill item with the gap ("секретныйключ") answered with ["секретныйответ"], and the log output being captured
- **WHEN** teacher A sets the comment "секретныйкомментарий" on both answers, replaces and removes the comment of the voice item, and sends the bodies `{"text": "секретныйсбой", "submittedAt": "секретныйсбой"}` and `{"text": "a\u0000секретныйсбой", "submittedAt": <the submittedAt read>}`
- **THEN** the captured log output contains none of "секретныйключ", "секретныйответ", "секретныйкомментарий" and "секретныйсбой", and no snapshot text, and may contain the ids

#### Scenario: answers/R12-S13 A body over 64 KiB, a malformed body and an empty or non-object body are refused with the codes and the order of the submit
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a voice-recording item answered with a file, and the answer read by teacher A
- **WHEN** teacher A sends `PUT .../answer/comment` with a valid body padded with spaces to exactly 65536 bytes and then to 65537 bytes for the item; the same 65537 bytes, the broken JSON `{"text":` and the valid JSON with trailing tokens `{"text": "a", "submittedAt": "..."} xyz` for an unknown item id; the broken JSON and the JSON with trailing tokens for the item; and an empty body, the JSON `null`, `[]`, `"x"`, `5` and `{}` for the item
- **THEN** the first response is 204; the 65537 bytes to the item are 413 `FILE_TOO_LARGE` with `limitBytes` 65536 and no `errors` property; the 65537 bytes to the unknown item id are 404 `NOT_FOUND` (the lookup comes before the size, as answers R2); the broken JSON and the trailing tokens to the unknown item id are 404 `NOT_FOUND`; the broken JSON and the trailing tokens to the item are 400 `MALFORMED_REQUEST` with no `errors` property; the last six are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "submittedAt", code: "REQUIRED"}, {field: "text", code: "REQUIRED"}]`; only the first request changed the row
