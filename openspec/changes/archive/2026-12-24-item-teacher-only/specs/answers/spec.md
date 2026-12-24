# Spec Delta

## MODIFIED Requirements

### Requirement: R2 A student submits an answer to an answerable item of an open lesson
`PUT /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/answer` SHALL refuse a body over 64 KiB (413), look the item up in an open lesson (one identical 404 `NOT_FOUND` for any miss, teacher-only or non-answerable), validate the body (400), refuse an item locked by `homework` R6 with 409 `HOMEWORK_LOCKED`, and return 200 `{itemId, result, submittedAt}` only. A refusal changes nothing, `previous_*` included. Teacher or admin: 403. The lookup locks the access row `FOR SHARE`.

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
`GET /api/student/courses/{courseId}/lessons/{lessonId}/answers` SHALL give 200 for an open lesson: an array in part and item order, `[]` if none, one entry per answered item that is not teacher-only, exactly `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks`, `checkedAt`, `comment`, `commentedAt`, `previous` (R22), `locked` (`homework` R6, on this read only; R9 has none); `acceptedAnswers` and `marks` come per unit from the snapshot, `null` without units. `no-store`. Not open: 404; teacher or admin 403, no session 401, first.

#### Scenario: answers/R8-S1 An English lesson gives the answered items in position order with the exact properties and all three results
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with the lesson "Greetings" open for her, holding the part "Warm-up" (position 1) with the gap-fill item "Cats" (position 1, gaps ("cat", "kitty") and ("mat", "rug")) and the voice-recording item with no title and no `text` (position 2), and the part "Practice" (position 2) with the photo-answer item "Photo of your room"; Anna has answered "Photo of your room" with one file, then the untitled voice item with one file, then "Cats" with ["kitty", "rug"] and then "Cats" again with ["dog", "rug"], the injected clock advanced by a minute before each submit
- **WHEN** Anna reads the answers of "Greetings"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store` and three entries in the order "Cats", the untitled voice item, "Photo of your room", each with exactly the properties `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks`, `checkedAt`, `comment`, `commentedAt`, `previous` and `locked`, with `checkedAt`, `comment`, `commentedAt` and `previous` null and `locked` false in all three; the first has the result `wrong`, the answer ["dog", "rug"], `itemChanged` false, `acceptedAnswers` [["cat", "kitty"], ["mat", "rug"]] and `marks` ["wrong", "correct"]; the second has the result `unchecked`, the answer `{mediaId}` of its file, `acceptedAnswers` null and `marks` null; the third has the result `unchecked`, the answer `{mediaIds}` of its file, `acceptedAnswers` null and `marks` null; `submittedAt` of "Photo of your room" and of the voice item equals the time of their submit, and that of "Cats" the time of its second submit, which is later than the first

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
`GET /api/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}/answers` SHALL return 200 for a lesson of the caller's course and an assigned student, open or closed: R8's array, teacher-only items included, each entry with R8's properties except `locked`, plus the item's current `teacherOnly` and `item` `{type, title, payload}` from the snapshot. `no-store`. Any other course, student or lesson: one identical 404; student or admin 403; deactivated or no session 401; role first.

#### Scenario: answers/R9-S1 An English lesson gives the answered items with the exact properties, the item as answered and all three results
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, and the lesson "Greetings" holding the part "Warm-up" (position 1) with the gap-fill item "Cats" (gaps ("cat", "kitty") and ("mat", "rug")) and the voice-recording item with no title and no `text`, and the part "Practice" (position 2) with the photo-answer item "Photo of your room"; Anna has answered all three, "Cats" with ["kitty", "dog"], and the lesson is open for her
- **WHEN** teacher A reads Anna's answers of "Greetings"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store` and three entries in the order "Cats", the untitled voice item, "Photo of your room", each with exactly the properties `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks`, `checkedAt`, `comment`, `commentedAt`, `previous`, `teacherOnly` and `item`, `checkedAt`, `comment`, `commentedAt` and `previous` being null in all three; `item` has exactly `type`, `title` and `payload`; the first has the result `wrong`, the answer ["kitty", "dog"], `acceptedAnswers` [["cat", "kitty"], ["mat", "rug"]], `marks` ["correct", "wrong"], `item.type` "gap-fill", `item.title` "Cats" and a payload equal to the item payload with the accepted answers ("cat", "kitty") and ("mat", "rug"); the others have the result `unchecked`, `acceptedAnswers` null, `marks` null and the types "voice-recording" (with `item.title` present and null and a payload without `text`) and "photo-answer"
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

### Requirement: R14 The teacher lists the answers of one student that wait for a check
`GET /api/teacher/courses/{courseId}/students/{studentId}/answers/unchecked` SHALL return 200 for own course and assigned student: the `unchecked` answers of open and closed lessons, teacher-only items too, oldest `submittedAt` first (ties by lessonId, itemId as lowercase text), at most 200, each exactly `lessonId`, `lessonTitle`, `itemId`, `itemType`, `itemTitle` (nullable; both from the snapshot) and `submittedAt`, no content; `[]` if none; `no-store`. Others: one 404; 403, 401 first.

#### Scenario: answers/R14-S1 The list gives the unchecked answers of one student oldest first, with the exact properties and no answer content
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en"), the students "Anna Smith" and "Boris Black" assigned to it, the lesson "Greetings" open for Anna holding the voice-recording item "Say hello", the gap-fill item "Cats" (gap ("cat")) and the voice-recording item "Say goodbye"; the lesson "Travel" closed for Anna holding the photo-answer item "Photo of your room"; Anna has answered "Photo of your room", then "Say hello", then "Cats" with ["cat"] (result `correct`), then "Say goodbye", the injected clock advanced by a minute before each submit, and teacher A has set the verdict `correct` on "Say goodbye"; Boris has answered "Say hello"
- **WHEN** teacher A reads Anna's unchecked answers of the course
- **THEN** the response is 200 with a `Cache-Control` containing `no-store` and two entries in the order "Photo of your room" then "Say hello", each with exactly the properties `lessonId`, `lessonTitle`, `itemId`, `itemType`, `itemTitle` and `submittedAt`; the first has `lessonTitle` "Travel", `itemType` "photo-answer" and the time of its submit, the second "Greetings", "voice-recording" and "Say hello"; the response contains no file id, answer, comment or item payload and nothing of Boris

#### Scenario: answers/R14-S2 A Russian course gives the title of the item as answered and the current lesson title, and a null item title stays null
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target), the student "Анна Иванова" assigned to it, the lesson "Сочинение" closed for her holding the photo-answer item "Фото тетради" and a voice-recording item with no title, both answered by her; teacher A then renames the lesson to "Эссе" and the item "Фото тетради" to "Тетрадь"
- **WHEN** teacher A reads Анна's unchecked answers
- **THEN** the response is 200 with two entries with `lessonTitle` "Эссе" and `itemTitle` "Фото тетради" for the photo item (not "Тетрадь") and the property `itemTitle` present and null for the untitled voice item

#### Scenario: answers/R14-S3 An empty list is 200, a verdict removes the answer from the list and taking it back restores it, and a resubmit and other courses count as they should
- **GIVEN** a logged-in teacher A with the students "Anna" and "Boris" assigned to the courses "English B1" and "English B2", a lesson in each holding a voice-recording item; Anna has answered the item of "English B1" and Boris both, and Anna has no answer in "English B2"
- **WHEN** teacher A reads Anna's unchecked answers of "English B2", reads those of "English B1", sets the verdict `wrong` on Anna's answer and reads again, takes the verdict back and reads again, and after Anna submits the item again with another file reads again
- **THEN** the first response is 200 with `[]`; the second has one entry; the third is `[]` (a verdict removes the answer); the fourth has the entry again with the original `submittedAt`; the fifth has it with the later `submittedAt`; no response shows Boris's answers

#### Scenario: answers/R14-S4 The list holds at most 200 entries, oldest first, ties by lesson id and item id in their lowercase text order
- **GIVEN** a logged-in teacher A with a student assigned to a course, 201 unchecked voice-recording answers of the student in three lessons, all with the same `submitted_at` except the newest, one millisecond later (rows set up directly, with fixed lesson and item ids, so that their lowercase text order is known)
- **WHEN** teacher A reads the student's unchecked answers
- **THEN** the response is 200 with exactly 200 entries, the 200 older ones sorted by lesson id and then item id, each compared in its canonical lowercase text order, and the newest answer is not in the list

#### Scenario: answers/R14-S5 Another teacher's course, an unassigned or removed student and malformed ids are one identical 404
- **GIVEN** teacher A with the courses "English B1" (Anna assigned, with an unchecked answer) and "English B2" (Anna not assigned there, "Вера" assigned), a student of A not assigned to any course, and teacher B with the course "Грамматика", the student "Борис" assigned to it with an unchecked answer, a student "Глеб" of teacher B who has been removed
- **WHEN** teacher A reads the unchecked answers for Anna through B's course, for "Борис" through A's course, for Anna through "English B2", for an unassigned student, for "Глеб", for unknown course and student ids and for the malformed ids "abc" and "123" in each place; and teacher B reads them for Anna through "English B1"
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and equal bodies, equal to the 404 of R9-S6, none containing a title or an id of the answers; the same student with no answers in a course of the caller is 200 `[]`, not 404

#### Scenario: answers/R14-S6 A student and an admin get 403, a deactivated teacher and a visitor get 401, and the check order holds
- **GIVEN** teacher A and a student assigned to a course with an unchecked answer, another student of teacher A, an admin, a client with no session, and teacher B deactivated after login, with a valid session
- **WHEN** the student, the other student and the admin read the unchecked answers of the student, and of an unknown student id; the client and teacher B read the same; and teacher A reads those of the unknown student
- **THEN** the responses of the students and the admin are 403 `FORBIDDEN`, those of the client and teacher B are 401 `UNAUTHENTICATED`, none containing an answer or a title; teacher A's response is 404 `NOT_FOUND`

#### Scenario: answers/R14-S7 An unchecked answer of a teacher-only item stays listed
- **GIVEN** a student's unchecked answers to an English and a Russian free-text item, the Russian one then hidden
- **WHEN** the teacher reads the unchecked list
- **THEN** it holds both entries with the same properties as before

### Requirement: R15 A student restarts one item or a lesson by deleting their own answers
`DELETE /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/answer` and `DELETE .../answers` SHALL delete the caller's answer to one answerable item, or all their answers of one open lesson, with 204, also if none is stored; the whole row goes, files as in `item-voice-recording` R2. A locked item (`homework` R6), answered or not, is refused by the item delete with 409 `HOMEWORK_LOCKED`; its answer, and that of a teacher-only item, is kept whole by the lesson delete. Every miss, a teacher-only item included, is the 404 of R2, teacher or admin 403, a race never a 500.

#### Scenario: answers/R15-S1 Deleting one item removes its row with the result, verdict, comment and file links, and nothing else
- **GIVEN** a logged-in student "Anna Smith" and a student "Boris Black" assigned to the course "English B1" (instruction "en", target "en") of teacher A, the lesson "Greetings" open for both, holding the voice-recording item "Say hello" and the gap-fill item "Cats", Anna's answer to "Say hello" with a recorded file, the verdict `correct` and the comment "Good", Anna's answer to "Cats", and Boris's answer to "Say hello" with a file
- **WHEN** Anna sends `DELETE .../lessons/{lessonId}/items/{itemId}/answer` for "Say hello"
- **THEN** the response is 204 with no body, Anna's row for "Say hello" and its `answer_media` link are gone, Anna's answer to "Cats" and Boris's row and link are unchanged, and the lesson read of the teacher shows no entry for "Say hello" for Anna

#### Scenario: answers/R15-S2 Deleting a lesson removes all the student's answers of that lesson only
- **GIVEN** a logged-in student "Анна Иванова" and a student "Борис" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, the lessons "Сказки" and "Басни" open for both, each with a gap-fill item and a voice-recording item, Анна's answers to all four items (the voice answers with files, one with a verdict and a comment), Борис's answers to the same items, and Анна's answer in a second course of teacher A
- **WHEN** Анна sends `DELETE .../lessons/{lessonId}/answers` for "Сказки"
- **THEN** the response is 204, Анна has no row, no `answer_media` link and no file row for the two items of "Сказки", her two answers of "Басни" and her answer in the second course are unchanged, and Борис's four rows are unchanged

#### Scenario: answers/R15-S3 204 when nothing is stored, and on a repeat, on both endpoints
- **GIVEN** a logged-in student "Anna Smith" assigned to a course of teacher A with a lesson open for her holding a gap-fill item and a theory item, no answer of Anna, and another student's answer to the gap-fill item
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
- **GIVEN** a logged-in student "Anna Smith" and a student "Boris" assigned to the course "English B1" (instruction "en", target "en") of teacher A, the lesson "Greetings" open for both holding the gap-fill items "Cats", "Dogs" and "Fish" (unanswered) and the voice-recording items "Скажи привет" and "Say bye", Anna's answers to all four (the voice answers with the files F1 for "Скажи привет" and F2 for "Say bye"), Boris's answers to the same items, a homework of Anna with the status `on review` holding "Cats" and "Скажи привет", a homework of Anna with the status `returned` holding "Say bye" with the state `redo`, an `on review` homework of hers holding "Fish", and a lesson "Shut" closed for her holding an answered item of an `on review` homework of hers
- **WHEN** Anna sends the item `DELETE` for "Cats", "Скажи привет", "Fish", the item of "Shut" and "Dogs", and then the lesson `DELETE` for "Greetings"
- **THEN** the first three are 409 `HOMEWORK_LOCKED` with no `errors` property and change nothing ("Fish" is refused though it has no answer), the item of "Shut" is 404 `NOT_FOUND`, "Dogs" is 204, and the lesson delete is 204; afterwards Anna has the rows of "Cats" and "Скажи привет" with the link and the file F1 unchanged, and no row, link or file for "Dogs" and "Say bye" (F2 goes as in `item-voice-recording` R2), and Boris's four rows and the answer of "Shut" are unchanged

#### Scenario: answers/R15-S13 A teacher-only item cannot be restarted and survives a lesson restart
- **GIVEN** a student with answers, one of them a voice answer with a file, to a visible and two hidden items of an open Russian lesson, one hidden item also in a `completed` homework
- **WHEN** the student sends the item `DELETE` for each hidden item and then the lesson `DELETE`
- **THEN** the item deletes are 404 `NOT_FOUND`, not 409; the lesson delete is 204 and removes only the visible item's answer; the hidden items' rows, links and files are unchanged

#### Scenario: answers/R15-S14 A restart waiting behind a hide keeps the answer
- **GIVEN** an answered item of an open lesson, in one run for the item `DELETE` and one for the lesson `DELETE`, with the test holding the teacher row `FOR UPDATE`
- **WHEN** the flag `PUT` waits at the row, then the student's delete waits, and the row is released
- **THEN** the `PUT` is 200, the item delete is 404 and the lesson delete 204, and the answer is still stored

### Requirement: R17 A teacher reads one own assigned student's progress of a course
`GET /api/teacher/courses/{courseId}/students/{studentId}/progress` SHALL return 200 `{lessons, total}` for an own course and assigned student: all lessons in position order, with `lessonId`, `title`, `position`, `open` and the counts `answerable`, `correct`, `wrong`, `unchecked` (stored results), `unanswered` of the answerable items not teacher-only; `total` sums. `no-store`. Any other course or student: one identical 404; student or admin 403; no session or deactivated 401; role first.

#### Scenario: answers/R17-S1 An English course gives the counts of every result kind, with the exact properties
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, and the lesson "Greetings" (position 1), open for her, holding the part "Warm-up" with the gap-fill items "Cats" and "Dogs", the free-text items "Essay" and "Letter" and the numeric item "Age", and the part "Notes" with a theory item; Anna has answered "Cats" correctly, "Dogs" wrongly, "Essay" (waiting for the teacher) and "Letter", which teacher A has then set to correct; "Age" and the theory item have no answer
- **WHEN** teacher A reads Anna's progress of "English B1"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store`, exactly the properties `lessons` and `total`, one lesson with exactly `lessonId`, `title`, `position`, `open`, `answerable`, `correct`, `wrong`, `unchecked` and `unanswered`, the values "Greetings", 1, true, 5, 2, 1, 1, 1, and a `total` with exactly `answerable`, `correct`, `wrong`, `unchecked` and `unanswered` of 5, 2, 1, 1, 1

#### Scenario: answers/R17-S2 A Russian course gives the Russian titles unchanged, in position order
- **GIVEN** teacher A with the course "Литература 9 класс" (instruction "ru", no target), the student "Анна Иванова" assigned to it, and the lessons "Лес" and "Дом" created in this order and then "Дом" moved to position 1, so that "Дом" has position 1 and "Лес" position 2, each holding one gap-fill item, "Дом" answered correctly and "Лес" not answered
- **WHEN** teacher A reads her progress of the course
- **THEN** the response is 200 with the lessons "Дом" (position 1, `answerable` 1, `correct` 1, `unanswered` 0) and then "Лес" (position 2, `answerable` 1, `correct` 0, `unanswered` 1) in this order with their titles unchanged, and a `total` of `answerable` 2, `correct` 1, `wrong` 0, `unchecked` 0, `unanswered` 1

#### Scenario: answers/R17-S3 An item that cannot be answered is not counted, and a lesson with none gives zeros
- **GIVEN** teacher A with a student assigned to a course with the lesson "Theory" holding a theory item and a link item, the lesson "Empty" with no parts, and the lesson "Quiz" holding a gap-fill item answered correctly and a theory item
- **WHEN** teacher A reads the student's progress of the course
- **THEN** the response is 200 with "Theory" and "Empty" each with `answerable`, `correct`, `wrong`, `unchecked` and `unanswered` all 0, "Quiz" with `answerable` 1, `correct` 1 and `unanswered` 0, and a `total` of 1, 1, 0, 0, 0

#### Scenario: answers/R17-S4 A closed lesson is listed with its counts and counted in the total
- **GIVEN** teacher A with a student assigned to a course with the lessons "Open one" and "Closed one", each holding a gap-fill item answered correctly by the student, "Open one" open for the student and "Closed one" closed (the student answered it while it was open)
- **WHEN** teacher A reads the student's progress of the course
- **THEN** the response is 200 with "Open one" with `open` true and "Closed one" with `open` false, each with `answerable` 1 and `correct` 1, and a `total` with `answerable` 2 and `correct` 2

#### Scenario: answers/R17-S5 A verdict moves an answer between the counts, and taking it back moves it back
- **GIVEN** teacher A with a student assigned to a course with a lesson open for the student holding the free-text items "Essay" and "Letter", both answered and waiting for a check
- **WHEN** teacher A reads the progress, sets the verdict wrong on "Essay" and reads again, then takes the verdict back and reads again
- **THEN** the first response has `unchecked` 2, `wrong` 0 and `unanswered` 0, the second `unchecked` 1 and `wrong` 1, and the third `unchecked` 2 and `wrong` 0, the lesson and the `total` agreeing each time

#### Scenario: answers/R17-S6 A stored result is not re-checked after an item edit, and a removed item is not counted
- **GIVEN** teacher A with a student assigned to a course with a lesson open for the student holding the gap-fill items "Cats" (gap ("cat")) and "Dogs", both answered correctly with the answer "cat" and "dog"; teacher A then edits "Cats" to the gap ("lion") and deletes "Dogs"
- **WHEN** teacher A reads the student's progress of the course
- **THEN** the lesson has `answerable` 1, `correct` 1, `wrong` 0, `unchecked` 0 and `unanswered` 0, equal to the `total`

#### Scenario: answers/R17-S7 Only this student's answers are counted, and a course with no lessons gives zeros
- **GIVEN** teacher A with the students "Anna" and "Борис" assigned to the course "English B1" with a lesson holding two gap-fill items, answered by "Борис" only (both correctly), and an assigned course "Empty course" with no lessons
- **WHEN** teacher A reads the progress of Anna and of "Борис" for "English B1" and of Anna for "Empty course"
- **THEN** the first response has `answerable` 2, `correct` 0 and `unanswered` 2, the second `answerable` 2, `correct` 2 and `unanswered` 0, and the third is 200 with `lessons` [] and a `total` of 0, 0, 0, 0, 0

#### Scenario: answers/R17-S8 Another teacher's course and student, an unassigned student and unknown ids are one 404
- **GIVEN** teacher A with the students "Anna" and "Вера" ("Вера" assigned to the course "English B2" only) and the courses "English B1" (Anna assigned) and "English B2" (Anna and "Вера" assigned), and teacher B with the course "Грамматика" and the student "Борис" assigned to it
- **WHEN** teacher A reads the progress of Anna through B's course, of "Борис" through B's course and through A's course, of "Вера" through "English B1", of an unknown student id and course id, and with the malformed ids "abc" and "123" in each place; and teacher B reads the progress of Anna through A's course
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and a `Cache-Control` containing `no-store`, the bodies are equal to each other, and none contains a title or a count

#### Scenario: answers/R17-S9 A removed student is not found, and a deactivated teacher is unauthenticated
- **GIVEN** the teachers A and B, each with a student assigned to a course, and each with a valid session
- **WHEN** teacher A removes their student, the admin deactivates teacher B, and each teacher reads their student's progress
- **THEN** the response of teacher A is 404 `NOT_FOUND` with no `errors` property and the response of teacher B is 401 `UNAUTHENTICATED`

#### Scenario: answers/R17-S10 A student, an admin and a visitor are refused before the lookup
- **GIVEN** teacher A with a student assigned to a course, an admin, and a client with no session
- **WHEN** the student, the admin and the client read the progress through the teacher endpoint, and the student and the admin read it for an unknown course id
- **THEN** the responses of the student and the admin are 403 `FORBIDDEN` and the response of the client is 401 `UNAUTHENTICATED`, and none contains a title or a count

#### Scenario: answers/R17-S11 Teacher-only items and their answers are not counted
- **GIVEN** an English course with a lesson with a correct, a wrong and an unanswered item, the correct and the unanswered one then hidden, and a Russian lesson whose only item is answered and hidden
- **WHEN** the teacher reads the progress
- **THEN** the first lesson has `answerable` 1, `wrong` 1 and the other counts 0; the second has five zeros, as a lesson with nothing to answer (R17-S3); `total` sums them

### Requirement: R18 A student reads own progress of an assigned course
`GET /api/student/courses/{courseId}/progress` SHALL return 200 `{lessons, total}` for the student's assigned course: every lesson in position order with `lessonId`, `title`, `position`, `open`; an open lesson also with the five counts of R17, a closed one without them; `total` sums the open lessons. `no-store`. An unknown, foreign or unassigned course, or a removed student: one identical 404; teacher or admin 403; no session 401; role check first.

#### Scenario: answers/R18-S1 An English course gives the counts of the open lessons and no counts for a closed one
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with the lesson "Greetings" (position 1) open for her, holding the gap-fill items "Cats" and "Dogs", the free-text item "Essay", the numeric item "Age" and a theory item, answered with "Cats" correct, "Dogs" wrong and "Essay" waiting for the teacher, and the lesson "Food" (position 2), closed for her and holding one gap-fill item
- **WHEN** Anna reads her progress of "English B1"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store`, exactly `lessons` and `total`; "Greetings" with exactly `lessonId`, `title`, `position`, `open`, `answerable`, `correct`, `wrong`, `unchecked` and `unanswered` of "Greetings", 1, true, 4, 1, 1, 1, 1; "Food" with exactly `lessonId`, `title`, `position` and `open` of "Food", 2 and false, and no count property; and a `total` of 4, 1, 1, 1, 1

#### Scenario: answers/R18-S2 A Russian course gives the Russian titles unchanged, in position order
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target), with the lessons "Лес" and "Дом" created in this order and then "Дом" moved to position 1, so that "Дом" has position 1 and "Лес" position 2, both open for her, each holding one gap-fill item, "Дом" answered wrongly and "Лес" not answered
- **WHEN** she reads her progress of the course
- **THEN** the response is 200 with "Дом" (position 1, `wrong` 1, `unanswered` 0) and then "Лес" (position 2, `wrong` 0, `unanswered` 1) in this order with their titles unchanged, and a `total` of `answerable` 2, `correct` 0, `wrong` 1, `unchecked` 0, `unanswered` 1

#### Scenario: answers/R18-S3 A lesson closed after the student answered it has no counts and is not in the total, and opening it brings them back
- **GIVEN** a logged-in student assigned to a course with the lessons "One" and "Two", each holding a gap-fill item answered correctly, both open for the student; teacher A then closes "Two"
- **WHEN** the student reads the progress, and again after teacher A opens "Two" again
- **THEN** the first response has "One" with `correct` 1, "Two" with `open` false and no count property, and a `total` with `answerable` 1 and `correct` 1; the second has both lessons open with `correct` 1 and a `total` with `answerable` 2 and `correct` 2

#### Scenario: answers/R18-S4 Zeros for a lesson with nothing to answer, and an empty list for a course with no lessons
- **GIVEN** a logged-in student assigned to the course "Theory course" with an open lesson holding only a theory item, and assigned to the course "Empty course" with no lessons
- **WHEN** the student reads the progress of each course
- **THEN** the first response is 200 with the lesson having `answerable`, `correct`, `wrong`, `unchecked` and `unanswered` all 0 and a `total` of zeros, and the second is 200 with `lessons` [] and a `total` of 0, 0, 0, 0, 0

#### Scenario: answers/R18-S5 Only the student's own answers are counted, and a stored result is not re-checked after an item edit
- **GIVEN** students "Anna" and "Борис" assigned to one course with an open lesson for both holding the gap-fill items "Cats" (gap ("cat")) and "Dogs", "Борис" having answered both correctly and Anna "Cats" correctly with "cat"; teacher A then edits "Cats" to the gap ("lion")
- **WHEN** Anna and "Борис" read their progress of the course
- **THEN** Anna has `answerable` 2, `correct` 1 and `unanswered` 1, "Борис" has `answerable` 2, `correct` 2 and `unanswered` 0

#### Scenario: answers/R18-S6 A foreign, unassigned, unassigned-later or unknown course is one 404
- **GIVEN** the student "Anna" of teacher A assigned to the course "English B1" and, until the unassign, to "English B2", a course "English B3" of teacher A she is not assigned to, the course "Грамматика" of teacher B with the student "Борис" assigned to it
- **WHEN** Anna reads the progress of "English B3", of "Грамматика", of an unknown course id and of the malformed ids "abc" and "123", teacher A unassigns her from "English B2" and she reads it, and the admin deactivates teacher A and she reads "English B1"
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and a `Cache-Control` containing `no-store`, the bodies are equal to each other, and none contains a title or a count

#### Scenario: answers/R18-S7 A teacher, an admin and a visitor are refused before the lookup
- **GIVEN** a student assigned to a course, a teacher, an admin, and a client with no session
- **WHEN** the teacher and the admin read the progress through the student endpoint, for the course and for an unknown course id, and the client reads it
- **THEN** the responses of the teacher and the admin are 403 `FORBIDDEN` and the response of the client is 401 `UNAUTHENTICATED`, and none contains a title or a count

#### Scenario: answers/R18-S8 A removed student is not found
- **GIVEN** the student "Anna" assigned to a course of teacher A with an open lesson holding an answered item, with a valid session
- **WHEN** teacher A removes Anna from their students and she reads her progress of the course
- **THEN** the response is 404 `NOT_FOUND` with no `errors` property and no title or count in the body

#### Scenario: answers/R18-S9 The student's counts leave teacher-only items out
- **GIVEN** a student with an open English lesson with an answered visible and an answered hidden item, and an open Russian lesson whose only item is hidden
- **WHEN** the student reads the progress of each course
- **THEN** the English lesson counts only the visible item, the Russian lesson has five zeros, and `total` sums them
