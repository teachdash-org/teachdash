# api-errors Specification

## Purpose
Defines the field-level details that API problem responses carry, so that a client can
show each error next to the field it belongs to, and how a malformed path id is answered.

## Requirements

### Requirement: R1 Validation errors name each failing field
A 400 `VALIDATION_FAILED` response SHALL carry `errors`: one `{field, code}` per failing
field, sorted by field (list indexes compared as numbers), then code. `field` is the dotted body path (`[i]` for
list items) or the query parameter name. Several broken rules give the first of
`REQUIRED`, `TOO_SHORT`/`TOO_LONG`, `INVALID_FORMAT`/`UNSUPPORTED_COURSE_LANGUAGE`/`UNKNOWN_TYPE`/`UNKNOWN_FIELD`.
NUL and a lone surrogate are `INVALID_FORMAT`, a wrong type `INVALID_TYPE` (a string, a fraction or `1e400` for an `Integer` or `Long` too; scenario items R2-S12 exercises the strict `Integer`), a Jackson path is cut at the first `Map` key, so a key is never echoed in `field` (a NUL or a lone surrogate in any string value of an item payload, a known field or not, is found at body binding and gives the field `payload`; scenarios items R2-S5 and R2-S13), an unknown item payload property `UNKNOWN_FIELD` with the field `payload` (the property name is never echoed); in a body these (`INVALID_FORMAT`, `INVALID_TYPE` and `UNKNOWN_FIELD`) stop reading, so
only that field is listed. Rejected values MUST NOT be in the response.

#### Scenario: api-errors/R1-S1 Missing and blank fields are required
- **GIVEN** a logged-in admin
- **WHEN** the admin creates a teacher with the name "   ", no email and the time zone "Europe/Berlin", and once more with the name "Anna", the email `null` and a blank time zone
- **THEN** both responses are 400 with code `VALIDATION_FAILED`, `errors` is exactly `[{field: "email", code: "REQUIRED"}, {field: "name", code: "REQUIRED"}]` and `[{field: "email", code: "REQUIRED"}, {field: "timeZone", code: "REQUIRED"}]`, and no account is created

#### Scenario: api-errors/R1-S2 Too-long values in Cyrillic and Latin
- **GIVEN** a logged-in admin and a logged-in teacher
- **WHEN** the admin creates a teacher with a name of 201 Cyrillic letters ("Я") and an email of 321 characters, the teacher updates the profile with a name of 201 Latin letters ("a"), and someone logs in with an email of 321 characters
- **THEN** the first response is 400 with `errors` exactly `[{field: "email", code: "TOO_LONG"}, {field: "name", code: "TOO_LONG"}]`, the second and third are 400 with `errors` exactly `[{field: "name", code: "TOO_LONG"}]` and `[{field: "email", code: "TOO_LONG"}]`, and nothing is created or changed and no session is started

#### Scenario: api-errors/R1-S3 Invalid formats are reported without the values
- **GIVEN** a logged-in teacher
- **WHEN** the teacher registers a student with the name "ㅤ", the email "anna@" and the time zone "Mars/Olympus"
- **THEN** the response is 400 with code `VALIDATION_FAILED`, `errors` is exactly `[{field: "email", code: "INVALID_FORMAT"}, {field: "name", code: "INVALID_FORMAT"}, {field: "timeZone", code: "INVALID_FORMAT"}]`, the body contains none of "anna@" and "Mars/Olympus", and no student is created

#### Scenario: api-errors/R1-S4 Password rules have separate codes
- **GIVEN** a logged-in teacher with the password "old-password-1"
- **WHEN** the teacher changes the password with current password "old-password-1" and each new password "", "1234567", 73 ASCII characters and 37 Cyrillic characters (74 bytes), and once more with a blank current password and new password "new-password-1"
- **THEN** each response is 400 with code `VALIDATION_FAILED` and `errors` is exactly `[{field: "newPassword", code: "REQUIRED"}]`, `[{field: "newPassword", code: "TOO_SHORT"}]`, `[{field: "newPassword", code: "TOO_LONG"}]`, `[{field: "newPassword", code: "TOO_LONG"}]` and `[{field: "currentPassword", code: "REQUIRED"}]` in that order, and the teacher still logs in with "old-password-1"

#### Scenario: api-errors/R1-S5 Join-link input names the failing fields
- **GIVEN** teacher A with a join link, and a client with a CSRF cookie and no session
- **WHEN** the client previews with a blank token, joins through the link with the name "", the email "anna@example.com", the time zone "Europe/Moscow" and the password "short", and joins with a blank token, the name "Анна", the email "anna@", no time zone and the password "password-1"
- **THEN** the preview response is 400 with `errors` exactly `[{field: "token", code: "REQUIRED"}]`, the first join response is 400 with `errors` exactly `[{field: "name", code: "REQUIRED"}, {field: "password", code: "TOO_SHORT"}]`, the second is 400 with `errors` exactly `[{field: "email", code: "INVALID_FORMAT"}, {field: "timeZone", code: "REQUIRED"}, {field: "token", code: "REQUIRED"}]`, and no account is created

#### Scenario: api-errors/R1-S6 A NUL character names its field
- **GIVEN** a logged-in teacher
- **WHEN** someone logs in with an email containing a NUL character, and the teacher registers a student with the name "Ан\u0000на", a blank email and the time zone "Europe/Moscow"
- **THEN** both responses are 400 with code `VALIDATION_FAILED`, `errors` is exactly `[{field: "email", code: "INVALID_FORMAT"}]` and `[{field: "name", code: "INVALID_FORMAT"}]`, the second body does not contain "Ан", no session is started and no student is created

#### Scenario: api-errors/R1-S7 A wrong JSON type is a validation error
- **GIVEN** a logged-in admin
- **WHEN** the admin creates a teacher with the name `["Anna"]`, the email "anna@example.com" and the time zone "Europe/Berlin", and once more with the name "Анна", the email `{"value": "anna@example.com"}` and the time zone "Europe/Berlin"
- **THEN** both responses are 400 with code `VALIDATION_FAILED`, `errors` is exactly `[{field: "name", code: "INVALID_TYPE"}]` and `[{field: "email", code: "INVALID_TYPE"}]`, neither body contains "Anna" or "anna@example.com", and no account is created

#### Scenario: api-errors/R1-S8 Broken JSON stays a malformed request
- **GIVEN** a logged-in admin
- **WHEN** the admin creates a teacher with the body `{"name":`, with the body `[]`, and with no body
- **THEN** each response is 400 with code `MALFORMED_REQUEST` and no `errors` property, and no account is created

#### Scenario: api-errors/R1-S9 Query parameters are named
- **GIVEN** an endpoint with a required numeric query parameter `page` and an optional text query parameter `q` of at most 10 characters, and a logged-in teacher
- **WHEN** the teacher calls it with no `page`, with `page=abc`, and with `page=1` and `q` of 11 Cyrillic letters ("Ж")
- **THEN** each response is 400 with code `VALIDATION_FAILED` and `errors` is exactly `[{field: "page", code: "REQUIRED"}]`, `[{field: "page", code: "INVALID_TYPE"}]` and `[{field: "q", code: "TOO_LONG"}]`, and no body contains "abc" or "Ж"

#### Scenario: api-errors/R1-S10 A course in an unsupported language is rejected with its own code
- **GIVEN** a logged-in teacher, and the language list with "de" marked `content` false
- **WHEN** the teacher creates a course with the title "Course", the instruction language "de" and the target language "xx"
- **THEN** the response is 400 with code `VALIDATION_FAILED`, `errors` is exactly `[{field: "instructionLanguage", code: "UNSUPPORTED_COURSE_LANGUAGE"}, {field: "targetLanguage", code: "INVALID_FORMAT"}]`, the body does not contain "xx", and no course is created

#### Scenario: api-errors/R1-S11 An unregistered item type is rejected with its own code
- **GIVEN** a logged-in teacher with a part, and no item type `poll` registered
- **WHEN** the teacher adds an item with the type "poll" and the payload `{"text": "Hi"}`
- **THEN** the response is 400 with code `VALIDATION_FAILED`, `errors` is exactly `[{field: "type", code: "UNKNOWN_TYPE"}]`, the body does not contain "poll" as a value, and no item is created

#### Scenario: api-errors/R1-S12 An unknown payload property is rejected with its own code
- **GIVEN** a logged-in teacher with a part, and the item type `test-note`
- **WHEN** the teacher adds an item with the type `test-note` and the payload `{"text": "Hi", "answer": 42}`
- **THEN** the response is 400 with code `VALIDATION_FAILED`, `errors` is exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]`, the body does not contain "answer", and no item is created

#### Scenario: api-errors/R1-S13 A lone surrogate is invalid format on every endpoint
- **GIVEN** a logged-in admin
- **WHEN** the admin creates a teacher with the name "Анна\ud800" (JSON escape: a lone high surrogate), the email "anna@example.com" and the time zone "Europe/Berlin"
- **THEN** the response is 400 with code `VALIDATION_FAILED`, `errors` is exactly `[{field: "name", code: "INVALID_FORMAT"}]`, the body does not contain "Анна", and no account is created

### Requirement: R2 Single-field rejections name the field
`EMAIL_TAKEN`, `WRONG_PASSWORD` and `TITLE_TAKEN` responses SHALL keep status and code and carry one `errors` entry with that code: field `email`, `currentPassword`, and `title` (`name` for a group). The homework create's `LESSON_NOT_OPEN`, `ITEM_TEACHER_ONLY`, `ITEM_NOT_ANSWERABLE` and `ITEM_IN_HOMEWORK` SHALL carry one such entry, field `itemIds[i]` (`i`: the first failing item's index). All other responses except `VALIDATION_FAILED`, these codes elsewhere included, MUST NOT carry `errors`.

#### Scenario: api-errors/R2-S1 Taken email at teacher creation
- **GIVEN** a logged-in admin and a teacher with email "t@example.com"
- **WHEN** the admin creates another teacher with the email " T@example.com "
- **THEN** the response is 409 with code `EMAIL_TAKEN` and `errors` exactly `[{field: "email", code: "EMAIL_TAKEN"}]`

#### Scenario: api-errors/R2-S2 Taken email at student registration
- **GIVEN** a logged-in teacher B and an admin with email "a@example.com"
- **WHEN** teacher B registers a student with the name "Анна", the email "a@example.com" and the time zone "Europe/Moscow"
- **THEN** the response is 409 with code `EMAIL_TAKEN` and `errors` exactly `[{field: "email", code: "EMAIL_TAKEN"}]`, and nothing is assigned

#### Scenario: api-errors/R2-S3 Taken email when joining through a link
- **GIVEN** teacher A with a join link, a teacher with email "t@example.com", and a client with a CSRF cookie and no session
- **WHEN** the client joins through the link with the name "Anna", the email "t@example.com", the time zone "Europe/Berlin" and the password "password-1"
- **THEN** the response is 409 with code `EMAIL_TAKEN` and `errors` exactly `[{field: "email", code: "EMAIL_TAKEN"}]`, and no account is created

#### Scenario: api-errors/R2-S4 Wrong current password
- **GIVEN** a logged-in teacher with the password "пароль-старый-1"
- **WHEN** the teacher changes the password with current password "пароль-неверный-1" and new password "new-password-1"
- **THEN** the response is 400 with code `WRONG_PASSWORD` and `errors` exactly `[{field: "currentPassword", code: "WRONG_PASSWORD"}]`, and the old password still works

#### Scenario: api-errors/R2-S5 Other errors carry no field list
- **GIVEN** teacher A with a student assigned to them, and a logged-in teacher A
- **WHEN** someone logs in with a wrong password, teacher A registers the assigned student's email again, and teacher A opens `/api/teacher/students/not-a-uuid`
- **THEN** the responses are 401 `INVALID_CREDENTIALS`, 409 `ALREADY_ENROLLED` and 404 `NOT_FOUND`, and none has an `errors` property

#### Scenario: api-errors/R2-S6 Taken course title
- **GIVEN** a logged-in teacher with a course titled "Грамматика"
- **WHEN** the teacher creates a course titled " ГРАММАТИКА " with the instruction language "ru"
- **THEN** the response is 409 with code `TITLE_TAKEN` and `errors` exactly `[{field: "title", code: "TITLE_TAKEN"}]`

#### Scenario: api-errors/R2-S7 Homework create item rules name the failing item
- **GIVEN** a logged-in teacher A with a student assigned to a course, a lesson open for them holding a gap-fill item, and a lesson closed for them holding a gap-fill item
- **WHEN** teacher A creates a homework with `itemIds` [the open item, the closed item], and then sends `PUT` of the closed item to a homework of the student
- **THEN** the create is 409 `LESSON_NOT_OPEN` with `errors` exactly `[{field: "itemIds[1]", code: "LESSON_NOT_OPEN"}]`, and the `PUT` is 409 `LESSON_NOT_OPEN` with no `errors` property

#### Scenario: api-errors/R2-S8 A teacher-only refusal names the item only on the homework create
- **GIVEN** a student with an open lesson holding a visible and a hidden gap-fill item, a `new` homework and an active live session on the lesson
- **WHEN** the teacher creates a homework with `itemIds` [visible, hidden], `PUT`s the hidden item to the homework and follows it in the session
- **THEN** all are 409 `ITEM_TEACHER_ONLY`; only the create has `errors`, exactly `[{field: "itemIds[1]", code: "ITEM_TEACHER_ONLY"}]`

### Requirement: R3 A malformed path id is not found
On every endpoint the caller is allowed to use, a path id that cannot be read as an id
SHALL return 404 with code `NOT_FOUND` and no `errors`, the same as an id that does not
exist, and MUST change nothing. A caller without access to the endpoint still gets 401
or 403 first.

#### Scenario: api-errors/R3-S1 Malformed id on admin endpoints
- **GIVEN** a logged-in admin and a logged-in teacher
- **WHEN** the admin deactivates, reactivates and issues a reset link for the id "not-a-uuid", and the teacher deactivates the id "not-a-uuid"
- **THEN** each of the admin's responses is 404 with code `NOT_FOUND` and no `errors` property, and the teacher's response is 403

#### Scenario: api-errors/R3-S2 Malformed id on enrolment endpoints stays not found
- **GIVEN** a logged-in teacher and a logged-in admin
- **WHEN** the teacher requests the details of the id "not-a-uuid", and the admin lists the students of the id "not-a-uuid"
- **THEN** each response is 404 with code `NOT_FOUND` and no `errors` property

#### Scenario: api-errors/R3-S3 A blank encoded id is not found
- **GIVEN** a logged-in teacher and a logged-in admin
- **WHEN** the teacher requests the student details of the blank encoded id `%20`, the admin deactivates the teacher id `%20`, and the teacher deactivates the teacher id `%20`
- **THEN** the teacher's details request and the admin's deactivation are each 404 with code `NOT_FOUND` and no `errors` property, and the teacher's deactivation is 403 with code `FORBIDDEN`

### Requirement: R4 A body over the limit is refused after the not-found checks
Nine writes (answer submit, verdict PUT, comment PUT, homework create, PATCH, item state PUT, return, complete, wordlist add) SHALL refuse a body over 64 KiB with 413 `FILE_TOO_LARGE`, `limitBytes` and no `errors`. Order: 403, 401, the 404 of the path ids, 413, 400, 409. No database lock or transaction is held while the body arrives. The live draft (`live-lesson` R13) keeps 413 first.

#### Scenario: api-errors/R4-S1 A homework create of 65537 bytes is not found unless the student is the teacher's own and assigned
- **GIVEN** a logged-in teacher A with the courses "English B1" (instruction "en", target "en"), where "Anna Smith" is assigned, and "Литература 9 класс" (instruction "ru"), where "Анна Иванова" is assigned, each with a lesson open for that student holding a gap-fill item; a student of A assigned to neither course; teacher B with a course and an assigned student; and a client with no session
- **WHEN** teacher A sends `POST .../homework` with a valid body padded with spaces to 65537 bytes, and the unpadded body, for an unknown course, B's course with B's student, the unassigned student and the malformed ids "abc" as course and as student; sends the 65537 bytes for each own course and assigned student, then the body padded to exactly 65536 bytes; and the student "Anna Smith", the client and teacher A without the CSRF header send the 65537 bytes for "Anna Smith"
- **THEN** every response for a target that is not the teacher's own assigned student is 404 `NOT_FOUND` with no `errors`, the large body's equal to the small body's; the 65537 bytes for an own assigned student are 413 `FILE_TOO_LARGE` with `limitBytes` 65536 and no `errors` and create nothing; the 65536 bytes are 201; the student gets 403 `FORBIDDEN`, the client 401 `UNAUTHENTICATED` and the call without the header 403 `CSRF_INVALID`

#### Scenario: api-errors/R4-S2 An over-limit write to a missing target is 404, and on an own target 413 comes before every 409
- **GIVEN** teacher A with the students "Анна Иванова" and "Boris Black" assigned to a course, homework of both with status `new` and `on review` holding items of an open lesson (the items of Anna's `on review` one locked by it), an item that is in none of them, and an answer of Anna to a gap-fill item
- **WHEN** teacher A sends 65537-byte bodies (PATCH, item state PUT, return, complete) for an unknown homework id and for Boris's homework under Anna's path; the item state PUT for an own homework with an item not in it; then on Anna's own homework the PATCH to the `on review` one and the item state PUT, return and complete to the `new` one; a 65537-byte verdict PUT on the gap-fill answer; and Anna sends a 65537-byte submit to an item of an open lesson that is locked by her `on review` homework
- **THEN** every response for an unknown or another student's homework and for the item not in the homework is 404 `NOT_FOUND` with no `errors`; every response on an own target is 413 `FILE_TOO_LARGE` with `limitBytes` 65536 and no `errors`, not 409 `HOMEWORK_LOCKED`, `HOMEWORK_NOT_ON_REVIEW` or `ANSWER_AUTO_CHECKED`; no homework, item state or answer has changed

#### Scenario: api-errors/R4-S3 An over-limit wordlist add is 404 for a hidden item, else 413, and its words stay out of the log
- **GIVEN** a student assigned to the courses "English B1" (instruction "en", target "en") and "Русский язык A1" (instruction "en", target "ru"), with an open lesson in each holding a wordlist item, a closed lesson with a wordlist item, and a teacher-only wordlist item and a theory item in an open lesson; a course of teacher A that the student is not assigned to and a course of teacher B, each with a lesson holding a wordlist item; the student's native language is "en", so an add in "English B1" is 409 `TRANSLATION_NOT_APPLICABLE`; the log output is captured
- **WHEN** the student posts a 65537-byte body holding the text "секретноеслово" to the item of the closed lesson, to the teacher-only item, to an unknown item id, to the theory item and to each open wordlist item of their two courses; and posts that body and `{"all": true}` to the wordlist item of the course of teacher B and of the unassigned course of teacher A
- **THEN** the first four are 404 `NOT_FOUND` with no `errors`, the two open wordlists answer 413 `FILE_TOO_LARGE` with `limitBytes` 65536 and no `errors`, every response for the course of teacher B and the unassigned course is 404 `NOT_FOUND` with no `errors`, the large body's equal to the small body's; no entry is added and the log does not contain "секретноеслово"

#### Scenario: api-errors/R4-S4 A body that is still arriving holds no lock
- **GIVEN** teacher A with a student assigned to a course, a `new` homework of the student, and an answer of the student to a voice-recording item; and a second student of A assigned to the course, with a lesson open for them holding a gap-fill item; a teacher B with a student assigned to a course and a `new` homework of that student; and a logged-in admin
- **WHEN** teacher A sends the headers and a part of a 65537-byte homework PATCH and, while the server waits for the rest, deletes that homework, then sends the rest; and then does the same with a 65537-byte comment PUT on the answer, unassigning the student from the course while it is pending; and then the second student does the same with a 65537-byte submit to their item, teacher A closing that lesson for them while it is pending; and then teacher B does the same with a 65537-byte PATCH of their homework, the admin deactivating teacher B while it is pending
- **THEN** the delete, the unassign, the close and the deactivation answer 204 while the body of the held request is still unsent; the first three held requests then answer 404 `NOT_FOUND` with no `errors`, teacher B's answers 401 `UNAUTHENTICATED`, and the homework of teacher B is gone with the assignment (`homework/R2-S10`)

#### Scenario: api-errors/R4-S5 An over-limit write at another teacher's target or an unassigned course is 404
- **GIVEN** teacher A with the student "Анна Иванова" assigned to a course, a homework of hers, an answer of hers to a gap-fill item, and a second course of A that she is not assigned to; and teacher B with a course, an assigned student, a homework and an answer of that student; the second course of A and the course of B each have a lesson with a gap-fill item
- **WHEN** teacher A sends the homework PATCH, item state PUT, return, complete, verdict PUT and comment PUT, each with a small valid body and with a 65537-byte body, for B's course, student and homework or answer, and for "Анна Иванова" and her homework or answer under the path of A's second course; and "Анна Иванова" sends the answer submit with the same two bodies to the gap-fill item of A's second course and of B's course
- **THEN** every response is 404 `NOT_FOUND` with no `errors`, the large body's equal to the small body's, and no homework, item state or answer has changed

### Requirement: R5 A refused form field name is a malformed request
On every endpoint that reads the form fields, a form body (`application/x-www-form-urlencoded`) with a field name the security firewall refuses SHALL return 400 with code `MALFORMED_REQUEST` and no `errors`, and MUST change nothing, before any ownership or existence check, as for `VALIDATION_FAILED`. At the default log level no log line SHALL hold the sent name or value. What the firewall refuses does not change. A caller without access still gets 401 or 403 first.

#### Scenario: api-errors/R5-S1 A refused field name on a public endpoint
- **GIVEN** a client with a CSRF cookie and no session
- **WHEN** the client logs in with a form body whose field name holds a NUL character (`X%00=1`), and once more with the field name `secret%00` and the value "value-marker", and once with the ordinary form body `X=1`
- **THEN** the first two responses are 400 with code `MALFORMED_REQUEST` and no `errors` property, no log line holds "secret" or "value-marker"; the third is 415, as before

#### Scenario: api-errors/R5-S2 A refused field name on a logged-in endpoint, and the access checks first
- **GIVEN** a logged-in admin, a logged-in teacher, and a client with a CSRF cookie and no session
- **WHEN** each sends the form body `secret%00=value-marker` to create a teacher (`POST /api/admin/teachers`): the admin once with and once without the XSRF header, the teacher and the client with it
- **THEN** the admin's request with the header is 400 with code `MALFORMED_REQUEST` and no `errors` property, and no log line at the default log level holds "secret" or "value-marker"; the admin's request without the header is 403 `CSRF_INVALID`, the teacher's is 403 `FORBIDDEN`, the client's without a session is 401 `UNAUTHENTICATED`, as before
