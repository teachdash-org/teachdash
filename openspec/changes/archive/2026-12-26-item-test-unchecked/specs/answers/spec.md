# Spec Delta

## MODIFIED Requirements

### Requirement: R10 The teacher of the student sets and takes back the verdict on an answer the system does not check
`PUT` and `DELETE /api/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}/items/{itemId}/answer/verdict` SHALL let the student's teacher, in any lesson, on an answer whose snapshot is not checked automatically (its type, or item-test R5), set `result` `correct` or `wrong` (PUT `{result, submittedAt}`) or reset it (DELETE), 204, setting or clearing `checkedAt`. Refusals in order: 403, 401, 404, 413 as answers R2, 400, 409 `ANSWER_AUTO_CHECKED`, 409 `ANSWER_CHANGED`.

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
