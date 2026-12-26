# content-sharing Specification

## Purpose
Lets a teacher read, create and disable one share link for each own course and lesson. A link is stored hashed, never expires, ends with its owner or target, and can be looked up by its token. A signed-in teacher previews a shared course or lesson, copies a shared lesson into an own course, and copies a shared course as a new own course.

## Requirements

### Requirement: R1 A teacher reads, creates and disables the share link of an own course
`GET`, `POST` and `DELETE` `/api/teacher/courses/{courseId}/share-link` SHALL manage the one share link of the caller's own course. Responses carry `active`, `createdAt` and `link`. GET is 200 with `link` always null. POST creates or replaces the link and is 200 with the full `link` (`<APP_BASE_URL>/share#token=<token>`), shown only then. DELETE is 204, also with no link. A foreign, unknown or malformed id is 404 `NOT_FOUND`. Checks: CSRF and role 403, session 401, then 404; GET needs no CSRF.

#### Scenario: content-sharing/R1-S1 A teacher creates and reads the link of a course, in en and ru
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") and the course "Литература 9 класс" (instruction "ru", no target)
- **WHEN** teacher A reads the link of "English B1", creates it, reads it again, and creates and reads the link of "Литература 9 класс"
- **THEN** the first read is 200 with `active` false, `createdAt` null and `link` null; each create is 200 with `active` true, a `createdAt` and a `link` starting with the base URL and `/share#token=` followed by a 43-character token, and the two tokens differ; each later read is 200 with `active` true, the same `createdAt` and `link` null

#### Scenario: content-sharing/R1-S2 Regenerating gives a new link and revokes the old one at once
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" and its link L1
- **WHEN** teacher A creates the link again (L2), and the lookup by token is run for the tokens of L1 and L2
- **THEN** the create is 200 with a `link` different from L1, the lookup of L1's token finds nothing, the lookup of L2's token finds the course, and the course has exactly one link

#### Scenario: content-sharing/R1-S3 Disabling removes the link, and disabling twice is still 204
- **GIVEN** a logged-in teacher A with the course "English B1" and its link L1, and the course "Maths" with no link
- **WHEN** teacher A disables the link of "English B1", disables it again, disables the link of "Maths", and reads the link of "English B1"
- **THEN** the three disables are 204, the read is 200 with `active` false, `createdAt` null and `link` null, the lookup of L1's token finds nothing, and no row of the course remains

#### Scenario: content-sharing/R1-S4 Another teacher's, unknown and malformed course ids are not found
- **GIVEN** teacher A logged in with the course "English B1", and teacher B's course "Грамматика" with a link
- **WHEN** teacher A reads, creates and disables the link of: (1) "Грамматика", (2) an unknown course id, (3) the course id "not-a-uuid"
- **THEN** all nine responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Грамматика", no link is created for any course of teacher A, and teacher B's link is unchanged and still found by its token

#### Scenario: content-sharing/R1-S5 Only active teachers manage the link, and a missing CSRF token is rejected
- **GIVEN** a course of teacher A, a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client each read, create and disable the link of the course, and teacher B creates and disables it without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's are 401 with code `UNAUTHENTICATED`, teacher B's create and disable are 403 with code `CSRF_INVALID`, and no link exists for the course

#### Scenario: content-sharing/R1-S6 Checks run in a fixed order
- **GIVEN** a logged-in admin, a logged-in teacher A who is then deactivated, and a logged-in teacher B
- **WHEN** the admin and teacher A each create the link of the course "not-a-uuid", and teacher B reads and creates it
- **THEN** the admin's response is 403 with code `FORBIDDEN` and teacher A's is 401 with code `UNAUTHENTICATED`, and teacher B's two responses are 404 with code `NOT_FOUND`, none is a different code

### Requirement: R2 A teacher reads, creates and disables the share link of an own lesson
`GET`, `POST` and `DELETE` `/api/teacher/courses/{courseId}/lessons/{lessonId}/share-link` SHALL behave as R1 for the one share link of a lesson of the caller's own course: the same response properties, the same 200 and 204 results, the full link shown only by POST. A foreign, unknown, malformed or misplaced course or lesson id gives 404 `NOT_FOUND` naming no resource and changes nothing. Checks: as R1.

#### Scenario: content-sharing/R2-S1 A teacher creates and reads the link of a lesson, in en and ru
- **GIVEN** a logged-in teacher A with the course "English B1" with the lesson "Greetings", and the course "Литература 9 класс" with the lesson "Басни Крылова"
- **WHEN** teacher A reads the link of "Greetings", creates it, reads it again, and creates and reads the link of "Басни Крылова"
- **THEN** the first read is 200 with `active` false, `createdAt` null and `link` null; each create is 200 with `active` true, a `createdAt` and a `link` of the form `<base URL>/share#token=<43-character token>`, and the two tokens differ; each later read is 200 with `active` true, the same `createdAt` and `link` null

#### Scenario: content-sharing/R2-S2 Regenerating gives a new link and revokes the old one at once
- **GIVEN** a logged-in teacher A with the lesson "Басни Крылова" and its link L1
- **WHEN** teacher A creates the link again (L2), and the lookup by token is run for the tokens of L1 and L2
- **THEN** the create is 200 with a `link` different from L1, the lookup of L1's token finds nothing, the lookup of L2's token finds the lesson, and the lesson has exactly one link

#### Scenario: content-sharing/R2-S3 Disabling removes the link, and disabling twice is still 204
- **GIVEN** a logged-in teacher A with the lessons "Greetings" (with a link L1) and "Food" (no link) in the course "English B1"
- **WHEN** teacher A disables the link of "Greetings", disables it again, disables the link of "Food", and reads the link of "Greetings"
- **THEN** the three disables are 204, the read is 200 with `active` false, `createdAt` null and `link` null, the lookup of L1's token finds nothing, and no row of the lesson remains

#### Scenario: content-sharing/R2-S4 Another teacher's, unknown, malformed and misplaced ids are not found
- **GIVEN** teacher A logged in with the courses "English B1" (lesson "Greetings") and "Maths" (lesson "Algebra"), and teacher B's course "Грамматика" with the lesson "Падежи" and a link
- **WHEN** teacher A reads, creates and disables the link of: (1) "Падежи" under "Грамматика", (2) "Падежи" under "English B1", (3) "Greetings" under "Грамматика", (4) "Algebra" under "English B1", (5) an unknown lesson id under "English B1", (6) the lesson id "not-a-uuid" under "English B1", (7) "Greetings" under an unknown course id, (8) "Greetings" under the course "not-a-uuid"
- **THEN** all 24 responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Грамматика" or "Падежи", no link is created for any lesson of teacher A, and teacher B's link is unchanged and still found by its token

#### Scenario: content-sharing/R2-S5 Only active teachers manage the link, and a missing CSRF token is rejected
- **GIVEN** a lesson of teacher A, a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client each read, create and disable the link of the lesson, and teacher B creates and disables it without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's are 401 with code `UNAUTHENTICATED`, teacher B's create and disable are 403 with code `CSRF_INVALID`, and no link exists for the lesson

#### Scenario: content-sharing/R2-S6 Checks run in a fixed order
- **GIVEN** a logged-in admin, a logged-in teacher A who is then deactivated, and a logged-in teacher B
- **WHEN** the admin and teacher A each create the link of the lesson "not-a-uuid" in the course "not-a-uuid", and teacher B reads and creates it
- **THEN** the admin's response is 403 with code `FORBIDDEN` and teacher A's is 401 with code `UNAUTHENTICATED`, and teacher B's two responses are 404 with code `NOT_FOUND`

### Requirement: R3 A share link is stored hashed, never expires, ends with its owner or target, and can be looked up by token
A share link SHALL be stored only as the SHA-256 hash of its token, have no expiry, and be independent of the links of its course's lessons. It SHALL be deleted with its course or lesson and on teacher deactivation (not restored by reactivation, kept if the deactivation fails). A domain lookup by token (for #371, no endpoint here) SHALL return exactly the target kind, course id, lesson id and owner teacher id, and nothing for an unknown, blank, revoked or inactive-owner token.

#### Scenario: content-sharing/R3-S1 Only the hash of the token is stored
- **GIVEN** a logged-in teacher A with the course "English B1" and its lesson "Greetings"
- **WHEN** teacher A creates the link of the course and the link of the lesson
- **THEN** each stored row holds a 64-character `token_hash` equal to the SHA-256 hex of the token in the response link, no stored column holds the token or the full link, the lookup of each token finds its own target, and the lookup of the hash string as a token finds nothing

#### Scenario: content-sharing/R3-S2 A link never expires
- **GIVEN** a logged-in teacher A with the lesson "Басни Крылова" and its link L1 and the course link C1
- **WHEN** the test sets `created_at` of both link rows back 400 days directly in SQL and teacher A reads both links
- **THEN** both reads are 200 with `active` true, and the lookup of L1's and C1's tokens still finds the lesson and the course

#### Scenario: content-sharing/R3-S3 The links of a course and of its lessons are independent
- **GIVEN** a logged-in teacher A with the course "English B1" with the lessons "Greetings" and "Food", the course link C1, and the lesson links G1 and F1
- **WHEN** teacher A regenerates the course link (C2), disables "Greetings"'s link, then regenerates "Food"'s link (F2) and disables the course link
- **THEN** after the regenerate of C2 G1 and F1 still resolve; after the disable of G1 C2 and F1 still resolve; after F2 C2 still resolves and F1 does not; after the course link is disabled F2 still resolves and the lessons keep their own reads (`active` true for "Food", false for "Greetings")

#### Scenario: content-sharing/R3-S4 Deleting a lesson or a course removes its links
- **GIVEN** a logged-in teacher A with the course "English B1" with the lessons "Greetings" and "Food" and the course "Литература 9 класс" with the lesson "Басни Крылова", each of the five with a link, and teacher B's course with a link
- **WHEN** teacher A deletes the lesson "Greetings", then deletes the course "English B1", and then runs the lookup for every token
- **THEN** after the lesson delete only "Greetings"'s token is gone; after the course delete the tokens of "English B1" and "Food" are gone too; the tokens of "Литература 9 класс", "Басни Крылова" and teacher B's course still resolve, and no orphan row remains

#### Scenario: content-sharing/R3-S5 Deactivation deletes the links for good
- **GIVEN** teacher A with a course link C1 and a lesson link L1, and teacher B with a course link C2
- **WHEN** the admin deactivates teacher A, the lookup of C1 and L1 is run, the admin reactivates teacher A, teacher A logs in and reads both links, and the lookup of C1 and L1 is run again
- **THEN** both lookups find nothing, both reads are 200 with `active` false and `link` null, and the lookup of C2 still finds teacher B's course

#### Scenario: content-sharing/R3-S6 A failed deactivation keeps the links
- **GIVEN** teacher A with a course link C1 and a lesson link L1, and a failure in the deactivation after the links are deleted
- **WHEN** the admin deactivates teacher A, and the lookup of C1 and L1 is run
- **THEN** the deactivation response is 500, both lookups still find their targets, and teacher A is still active

#### Scenario: content-sharing/R3-S7 The lookup returns the target and its owner for a valid token
- **GIVEN** teacher A with the course "English B1" (link C1) with the lesson "Greetings" (link G1), the course "Литература 9 класс" with the lesson "Басни Крылова" (link K1), the students "Анна Иванова" and "Борис" assigned with answers and lesson access, and teacher B with a course and a link C2
- **WHEN** the lookup is run for the tokens of C1, G1, K1 and C2
- **THEN** C1 gives kind course, the id of "English B1", no lesson id and teacher A; G1 gives kind lesson, the id of "Greetings", the id of "English B1" as the course and teacher A; K1 gives kind lesson, the id of "Басни Крылова", the course "Литература 9 класс" and teacher A; C2 gives teacher B's course and teacher B; and each result has exactly the fields kind, course id, lesson id and owner teacher id

#### Scenario: content-sharing/R3-S8 The lookup finds nothing for an unknown, blank, revoked or inactive-owner token
- **GIVEN** teacher A with a course link C1 (regenerated once, so C0 is the old one), a lesson link L1 (then disabled), and teacher B who is deactivated with a link row stored directly for them
- **WHEN** the lookup is run for the tokens of C0, L1 and teacher B's link, for a random 43-character token, for an empty string and for a blank string
- **THEN** every lookup finds nothing, and C1's token still finds the course

### Requirement: R4 A signed-in teacher previews a shared course and opens its lessons
`POST /api/teacher/share/preview` with a course link's `{token}` SHALL return `{kind: "course", title, instructionLanguage, targetLanguage, teacherName, lessons}`, `lessons` `{id, title, position}` by position. `POST /api/teacher/share/preview/lesson` with `{token, lessonId}` SHALL return `{kind: "lesson", teacherName, instructionLanguage, targetLanguage, lesson}` for a lesson of that course in the student projection (`student-content` R3), whatever its student access. The two languages are those of the course; `targetLanguage` is null for a course without a target. No student data, no teacher item payload, `no-store`.

#### Scenario: content-sharing/R4-S1 Teacher B previews a course link, in en and ru
- **GIVEN** teacher A "Ольга Петрова" with the course "English B1" (instruction "en", target "en") with the lessons "Food" (position 2) and "Greetings" (position 1) and the course "Литература 9 класс" (instruction "ru", no target) with the lesson "Басни Крылова", each course with a share link, and a logged-in teacher B
- **WHEN** teacher B previews each course link
- **THEN** both responses are 200 with exactly the properties `kind` "course", `title`, `instructionLanguage`, `targetLanguage`, `teacherName` and `lessons`; the first has "English B1", "en", "en", "Ольга Петрова" and the lessons "Greetings" (position 1) then "Food" (position 2), the second has "Литература 9 класс", "ru", `targetLanguage` null and the one lesson "Басни Крылова"; each lesson has exactly `id`, `title` and `position`; `Cache-Control` contains `no-store`; and teacher A's course is unchanged

#### Scenario: content-sharing/R4-S2 Teacher B opens a lesson through a course link in the student projection
- **GIVEN** teacher A with the course "English B1" (instruction "ru", target "en") with the lesson "Greetings" (part "Hello" with a theory item and a gap-fill item whose stored answer is the distinctive string "ZXQ-answer", a part "Listen" with an audio item with a hidden script "ZXQ-script" and a label-pictures item with three labelled pictures) and the course "Литература 9 класс" (instruction "en", target "ru") with the lesson "Басни Крылова" (a part "Ворона и лисица" with a test item and a gap-fill item whose stored answer is the distinctive string "ZXQ-верно"), each course with a link, no lesson open for any student, and a logged-in teacher B
- **WHEN** teacher B opens "Greetings" through the first link and "Басни Крылова" through the second
- **THEN** both responses are 200 with exactly the properties `kind` "lesson", `teacherName`, `instructionLanguage`, `targetLanguage` and `lesson`; the first has "ru" and "en", the second "en" and "ru"; each `lesson` equals the student projection of that lesson (the `content` of each item is that item type's student view, parts and items in position order, the `labels` of the label-pictures item compared as a multiset without order, as in student-content R3); none of "ZXQ-answer", "ZXQ-script" and "ZXQ-верно" and no answer key appears in the body; the labels of the label-pictures item appear only in its `labels` array, not next to a picture; the body has no `payload`; and `Cache-Control` contains `no-store`

#### Scenario: content-sharing/R4-S3 A preview carries no student data
- **GIVEN** teacher A with the course "English B1" with the lesson "Greetings" and a link to the course, the students "Анна Иванова" and "Borys" assigned to the course with the lesson open for them, stored answers, results and lesson access of both, and a logged-in teacher B
- **WHEN** teacher B previews the link and opens "Greetings" through it
- **THEN** both responses are 200, their bodies contain no student name or id, no email, no answer, no result and no assignment or access information, and the properties are exactly those of R4

#### Scenario: content-sharing/R4-S4 A lesson outside the linked course is not found
- **GIVEN** teacher A with the courses "English B1" (link C1, lesson "Greetings") and "Maths" (lesson "Algebra", no link), teacher B's course "Грамматика" with the lesson "Падежи" and its own link, and a logged-in teacher B
- **WHEN** teacher B opens through C1 the lessons: (1) "Algebra", (2) "Падежи", (3) an unknown lesson id
- **THEN** all three responses are 404 with code `NOT_FOUND` and no `errors` property, equal apart from `instance`, none contains "Algebra", "Падежи" or "Грамматика", and opening "Greetings" through C1 is 200

#### Scenario: content-sharing/R4-S5 A teacher previews their own link
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" with the lesson "Басни Крылова" and a link
- **WHEN** teacher A previews the link and opens the lesson through it
- **THEN** both responses are 200 as for another teacher

#### Scenario: content-sharing/R4-S6 A lesson of a course without a target carries its instruction language and a null target
- **GIVEN** teacher A with the course "Maths" (instruction "en", no target) with the lesson "Algebra" and the course "Литература 9 класс" (instruction "ru", no target) with the lesson "Басни Крылова", each course with a link, and a logged-in teacher B
- **WHEN** teacher B opens "Algebra" through the first link and "Басни Крылова" through the second
- **THEN** both responses are 200 with exactly the properties `kind` "lesson", `teacherName`, `instructionLanguage`, `targetLanguage` and `lesson`; the first has `instructionLanguage` "en", the second "ru"; in both `targetLanguage` is present and null; and each `lesson` has the title of the opened lesson

### Requirement: R5 A signed-in teacher previews a shared lesson
`POST /api/teacher/share/preview` with `{token}` of a lesson link SHALL return 200 `{kind: "lesson", teacherName, instructionLanguage, targetLanguage, lesson}` as in R4 (the languages of the lesson's course), `lesson` in the student projection, the current content, the same response rules (no student data, no teacher item payload, `no-store`). `POST /api/teacher/share/preview/lesson` with `{token, lessonId}` of a lesson link SHALL return the same only when `lessonId` is the linked lesson; any other lesson id, in the same course or another, SHALL be 404 as in R6.

#### Scenario: content-sharing/R5-S1 Teacher B previews a lesson link, in en and ru
- **GIVEN** teacher A "Ольга Петрова" with the lesson "Greetings" in the course "English B1" (instruction "ru", target "en") (a part with a theory item and a gap-fill item with the stored answer "ZXQ-answer") and the lesson "Басни Крылова" in the course "Литература 9 класс" (instruction "en", target "ru") (a part "Ворона и лисица" with a test item and a gap-fill item whose stored answer is the distinctive string "ZXQ-верно"), each lesson with a link, no course link, and a logged-in teacher B
- **WHEN** teacher B previews each lesson link
- **THEN** both responses are 200 with exactly the properties `kind` "lesson", `teacherName` "Ольга Петрова", `instructionLanguage`, `targetLanguage` and `lesson`; the first has "ru" and "en", the second "en" and "ru"; each `lesson` equals the student projection of that lesson (the `labels` of a label-pictures item compared as a multiset without order, as in student-content R3); neither "ZXQ-answer" nor "ZXQ-верно" appears in the body; the body has no student data and no `payload`; and `Cache-Control` contains `no-store`

#### Scenario: content-sharing/R5-S2 A lesson link opens only its own lesson
- **GIVEN** teacher A with the course "English B1" (instruction "ru", target "en") with the lessons "Greetings" (link G1) and "Food" (no link), teacher B's course "Грамматика" with the lesson "Падежи", and a logged-in teacher B
- **WHEN** teacher B opens through G1 the lessons: (1) "Greetings", (2) "Food", (3) "Падежи", (4) an unknown lesson id
- **THEN** (1) is 200 with "Greetings" in the student projection, `instructionLanguage` "ru" and `targetLanguage` "en", and (2), (3) and (4) are 404 with code `NOT_FOUND`, no `errors` property, equal apart from `instance`, containing none of the other lessons' titles

#### Scenario: content-sharing/R5-S3 The preview shows the current content
- **GIVEN** teacher A with the lesson "Басни Крылова" with a link, and a logged-in teacher B
- **WHEN** teacher B previews the link, teacher A renames the lesson to "Басни Крылова, 2 часть", and teacher B previews the link again
- **THEN** the first response is 200 with the old title and the second is 200 with the new title

#### Scenario: content-sharing/R5-S4 A lesson link of a course without a target carries a null target
- **GIVEN** teacher A with the lesson "Algebra" in the course "Maths" (instruction "en", no target) and the lesson "Басни Крылова" in the course "Литература 9 класс" (instruction "ru", no target), each lesson with a link, and a logged-in teacher B
- **WHEN** teacher B previews each lesson link
- **THEN** both responses are 200 with exactly the properties `kind` "lesson", `teacherName`, `instructionLanguage`, `targetLanguage` and `lesson`; the first has `instructionLanguage` "en", the second "ru"; in both `targetLanguage` is present and null; and each `lesson` has the title of the linked lesson

### Requirement: R6 One error for every invalid link, teachers only, and a shared rate limit
Both previews SHALL answer every invalid link, and a lesson not in the link, with one identical 404 `NOT_FOUND`, invalid input with 400, and other callers with 401 or 403 (R6-S3). They share one per-IP budget with both copies (R14 key); over it: 429 `RATE_LIMITED` with `Retry-After`. A new key that finds the key store full drops expired windows first, then below-limit ones (lowest count, then oldest start), never one at or over its limit; if none can be dropped, it gets 429 with `Retry-After`.

#### Scenario: content-sharing/R6-S1 Every invalid link gives the identical 404 on both endpoints
- **GIVEN** teacher A with a course link C0 (then regenerated to C1, so C0 is old), a lesson link L1 (then disabled), a course link C2 of teacher D who is then deactivated, a valid course link C3 whose lesson "Greetings" is used for the lesson endpoint, and a logged-in teacher B
- **WHEN** teacher B previews the tokens of C0, L1, C2, a random 43-character token and a 64-character token not stored, and opens "Greetings" through each of them
- **THEN** all ten responses are 404 with code `NOT_FOUND`, no `errors` property, bodies equal apart from `instance`, no `ETag`, and none contains a title, a teacher name or a language

#### Scenario: content-sharing/R6-S2 An invalid token or lesson id is a 400
- **GIVEN** a logged-in teacher B and a valid course link of teacher A
- **WHEN** teacher B posts the preview with a token that is empty, blank, missing, and 65 characters long, and posts the lesson endpoint with a valid token and no `lessonId`, and with a valid token and the `lessonId` "not-a-uuid"
- **THEN** all six responses are 400 with code `VALIDATION_FAILED` and an `errors` property naming the field, and none contains content of the link

#### Scenario: content-sharing/R6-S3 Only active teachers open a link, and a missing CSRF token is rejected
- **GIVEN** a valid course link of teacher A with a lesson, a logged-in admin, a logged-in student of teacher A, a logged-in teacher D who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher D and the client each post both endpoints with the valid token, and teacher B posts both without a CSRF token
- **THEN** the admin's and the student's four responses are 403 with code `FORBIDDEN`, teacher D's and the client's are 401 with code `UNAUTHENTICATED`, teacher B's two are 403 with code `CSRF_INVALID`, and none contains content of the link

#### Scenario: content-sharing/R6-S4 A request over the limit is rejected, and both endpoints share one budget
- **GIVEN** a preview limit of 3 requests per 10 minutes, a valid course link of teacher A with a lesson, and a logged-in teacher B on one IP
- **WHEN** teacher B posts the preview twice with an unknown token, opens the lesson with the valid token once (third request), and then posts the preview with the valid token
- **THEN** the first three responses are 404, 404 and 200, the fourth is 429 with code `RATE_LIMITED`, a `Retry-After` header between 1 and 600 and no content of the link

#### Scenario: content-sharing/R6-S5 The limit is per IP and resets after the window
- **GIVEN** a preview limit of 3 requests per 10 minutes, a valid link of teacher A, and teacher B who has used up the limit with 3 requests from IP 1
- **WHEN** teacher C requests the preview from IP 2, teacher B requests the lesson endpoint from IP 1 and the join preview from IP 1, and then 10 minutes pass and teacher B requests the preview from IP 1
- **THEN** teacher C's response is 200, teacher B's lesson request is 429 with code `RATE_LIMITED`, the join preview is not 429, and the last response is 200

#### Scenario: content-sharing/R6-S6 A full key store drops a below-limit key for a new key, and the key at its limit stays blocked on every share path
- **GIVEN** `max-keys` set to 2, a preview limit of 2 requests per 10 minutes, a valid course link of teacher A with a lesson, teacher B who has made two requests (a preview and a lesson preview) from IP 1, and teacher C who has made one preview from IP 2
- **WHEN** teacher D requests the preview from IP 3, and teacher B requests the preview, the lesson preview, a lesson copy and a course copy from IP 1
- **THEN** teacher D's response is 200, and teacher B's four responses are 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600

#### Scenario: content-sharing/R6-S7 With equal counts the oldest window is dropped
- **GIVEN** `max-keys` set to 2, a preview limit of 2 requests per 10 minutes, a valid course link of teacher A, a request from IP 1, and a minute later a request from IP 2 (both counts are 1)
- **WHEN** a request from IP 3, and then two requests from IP 2
- **THEN** the request from IP 3 is 200, the first request from IP 2 is 200, and the second is 429 with code `RATE_LIMITED`

#### Scenario: content-sharing/R6-S8 A request from a new key is rejected when the key store is full and every window is at its limit
- **GIVEN** `max-keys` set to 2, a preview limit of 2 requests per 10 minutes, a valid course link of teacher A, and clients from IP 1 and IP 2 that have each made two requests
- **WHEN** a client from IP 3 requests the preview, and the clients from IP 1 and IP 2 request it again
- **THEN** the request from IP 3 is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600, and the requests from IP 1 and IP 2 are 429

### Requirement: R7 A signed-in teacher copies a shared lesson into an own course
`POST /api/teacher/share/copy` with `{token, lessonId, targetCourseId}` SHALL deep-copy the lesson of a valid link (linked, or of the linked course) with its parts and items to the end of the caller's own course of the same language pair, and return 201, the lesson-create body. Content, parts' `hidden`, `teacherOnly`, `hint` and `maxAttempts` are kept, ids new. Each library file of the lesson is copied once, bytes included, into a new caller file, counted in quota. No student data is copied.

#### Scenario: content-sharing/R7-S1 Teacher B copies an English lesson with image and audio, the bytes are copied
- **GIVEN** teacher A with the lesson "Greetings" in the course "English B1" (instruction "en", target "en") with the part "Hello" holding a gap-fill item with the stored answer "ZXQ-answer" and an image item with a title and the image file P (PNG, 300 bytes), the part "Listen" holding an audio item with the audio file S (MP3, 500 bytes) and a hidden script, with a lesson link, and a logged-in teacher B with the course "My English" (instruction "en", target "en") holding one lesson and a library of 1000 bytes
- **WHEN** teacher B copies "Greetings" into "My English" with the lesson link
- **THEN** the response is 201 with a new `id`, the title "Greetings", `position` 2 and exactly the lesson-create properties; the copy has the parts "Hello" and "Listen" and the items in order with the same type, title, payload (including "ZXQ-answer" and the script) and version 1, all ids new, owned by teacher B; the image and audio items refer to two new files owned by teacher B with the same kind, content type, size and SHA-256 as P and S, and new storage keys; the bytes of the new files equal the bytes of P and S; the media ids in the image payload and in the audio payload, and the `item_media` rows of the copy, are the new ids; teacher A's lesson, files and rows are unchanged; and teacher B's `usedBytes` is 1800

#### Scenario: content-sharing/R7-S2 A Russian lesson is copied through a course link, text verbatim
- **GIVEN** teacher A "Ольга Петрова" with the course "Литература 9 класс" (instruction "ru", no target) with the lessons "Сказуемое" and "Басни Крылова: «Ворона и лисица»?" (a part "Разминка" with a free-text item whose payload has Russian text and a picture item with a Russian title and the file P), and a course link; and teacher B with the course "Мой русский" (instruction "ru", no target) with two lessons
- **WHEN** teacher B copies "Басни Крылова: «Ворона и лисица»?" into "Мой русский" with the course link
- **THEN** the response is 201 with exactly that title and `position` 3, and the copy has the part "Разминка", the Russian item title and payload byte for byte, and its picture item refers to a new file of teacher B with the bytes of P; the lessons of "Мой русский" are at positions 1, 2, 3 without gaps, and "Сказуемое" was not copied

#### Scenario: content-sharing/R7-S3 A file used by several items is copied once, and every media id of the payload is rewritten
- **GIVEN** teacher A with a lesson link to a lesson whose image item uses the image file P (200 bytes), whose label-pictures item has three labelled pictures, two with the file Q (100 bytes) and one with P, and whose audio item uses the audio file S (50 bytes), and a logged-in teacher B with an empty library and a course of the same language pair
- **WHEN** teacher B copies the lesson into that course
- **THEN** the response is 201, exactly three new files exist for teacher B (copies of P, Q and S, `usedBytes` 350), the media ids in the payloads of the image, label-pictures and audio items of the copy are the ids of those three files only (the three pictures of the label-pictures item point to the copies of Q, Q and P), none is an id of teacher A, and the `item_media` rows of the copy items point to those three files

#### Scenario: content-sharing/R7-S4 No student data is copied or readable through the link
- **GIVEN** teacher A with the course "English B1" assigned to the students "Анна Иванова" and "Borys" with the lesson "Greetings" open for both, stored answers and results of both, an answer file of "Borys" in A's library, a lesson link, and a logged-in teacher B with a course of the same language pair
- **WHEN** teacher B copies "Greetings" and reads the copy
- **THEN** the response is 201, its body and the read of the copy contain no student name, id, email, answer, result or assignment, the copy has no `lesson_access` row, no answer and no answer file, teacher B's library holds no file with a student, A's answers, results, access rows and answer file are unchanged, and no new file of teacher B has the SHA-256 of the answer file

#### Scenario: content-sharing/R7-S5 The copy and its files survive every change of the original and of the link
- **GIVEN** teacher A with a lesson "Greetings" with an image item (file P, created longer ago than the cleanup grace) and a lesson link, teacher B's copy of it in the course "My English" with a student Mila of teacher B assigned and the copy open for her, and the copy's file P' owned by teacher B
- **WHEN** teacher A renames "Greetings", edits its item, regenerates then disables the link, deletes the lesson, the clock passes the grace period and media cleanup runs, and then Mila requests `GET /api/media/{P'}`
- **THEN** the copy keeps its title, parts, items and payload, file P' is still stored and linked, Mila's request is 200 with the bytes of P, and teacher A's file P is removed by the cleanup while P' stays

#### Scenario: content-sharing/R7-S6 A lesson with no media needs no quota room
- **GIVEN** a lesson link to a lesson with one part and a free-text item and no media, and a logged-in teacher B whose library already holds the whole quota (5000 bytes in the test profile) and a course of the same language pair
- **WHEN** teacher B copies the lesson
- **THEN** the response is 201 with the part and the item, no file is stored, and `usedBytes` is still 5000

#### Scenario: content-sharing/R7-S7 Reaching the quota exactly is accepted
- **GIVEN** a lesson link to a lesson with the image file P of 100 bytes, and a logged-in teacher B whose library holds 4900 bytes (the quota is 5000 in the test profile)
- **WHEN** teacher B copies the lesson
- **THEN** the response is 201, the new file is stored, and `usedBytes` is exactly 5000

#### Scenario: content-sharing/R7-S8 The owner copies their own shared lesson
- **GIVEN** teacher A with the lesson "Басни Крылова" in the course "Литература 9 класс" with an image item (file P, 100 bytes), a lesson link, and a library of 100 bytes
- **WHEN** teacher A copies the lesson into the same course with the link
- **THEN** the response is 201 with the title "Басни Крылова" and `position` 2, the copy refers to a new file of teacher A with the bytes of P (not the file P), and `usedBytes` is 200

#### Scenario: content-sharing/R7-S9 Changes and deletion of the copy do not touch the original
- **GIVEN** teacher A with a lesson "Greetings" with an image item (file P) and a lesson link, and teacher B's copy of it in the course "My English" with the copy's file P'
- **WHEN** teacher B renames the copy, edits its item and then deletes the copy, and then teacher A previews the link
- **THEN** teacher A's lesson keeps its title, parts, item and payload, file P is still stored, linked and readable by teacher A, the link still works (the preview is 200), and no row or file of teacher A changed

#### Scenario: content-sharing/R7-S10 A share copy carries the hidden items, still hidden
- **GIVEN** teacher A with a Russian course holding a lesson with a visible item and a hidden `image` item, a lesson link and a course link, and teacher B
- **WHEN** teacher B copies the lesson through the lesson link and the whole course through the course link (R9), and reads the copies
- **THEN** both copies hold the hidden item at the same position with `teacherOnly` true and its own copied file, which teacher B reads

#### Scenario: content-sharing/R7-S11 A share copy keeps the hints
- **GIVEN** teacher A with a Russian course holding a lesson with an item with a Cyrillic hint and an item without one, a lesson link and a course link, and teacher B
- **WHEN** teacher B copies the lesson through the lesson link and the whole course through the course link (R9), and lists the items of the copies
- **THEN** both copies have the same `hint` values, null included, at the same positions as the original

#### Scenario: content-sharing/R7-S12 A share copy keeps the attempt limits
- **GIVEN** teacher A with a Russian course holding a lesson with an item with `maxAttempts` 3 and an item without a limit, a lesson link and a course link, and teacher B
- **WHEN** teacher B copies the lesson through each link (`content-sharing` R7) and copies the course through the course link (R9)
- **THEN** every copy has the same `maxAttempts` values, null included, at the same positions as the original

#### Scenario: content-sharing/R7-S13 A share copy carries the hidden parts, still hidden
- **GIVEN** teacher A with a Russian course holding a lesson with a visible part and a hidden part with an `image` item, a lesson link and a course link, and teacher B with a student
- **WHEN** teacher B copies the lesson through the lesson link and the whole course through the course link (R9), reads the copies, and opens one copied lesson for the student, who reads it
- **THEN** both copies hold the hidden part at the same position with `hidden` true and its item with its own copied file, which teacher B reads; the student reads neither the part nor the file

### Requirement: R8 A share copy is refused as a whole, teachers only, with a shared rate limit
The copy endpoint SHALL refuse a request as a whole, writing nothing, in this order: 429 (the budget of R6), 403, 401, 400, the identical 404 `NOT_FOUND` of R6 (link, lesson, target course), 409 `LANGUAGE_PAIR_MISMATCH`, 409 `LESSON_LIMIT_REACHED`, 404 for a reference to a file that is not an owner library file or for an item that cannot be read (corrupt payload, unknown type; the same 404, detected while the source file list is built), 409 `MEDIA_QUOTA_EXCEEDED`, then 404 for a source file with missing bytes or whose stored bytes differ in size from its row (detected while copying). A failure while copying rolls back and deletes the new files. The copy SHALL resolve the token again after the owner's course lock is taken and refuse with the same 404 when the link is gone or now points to another target (other course, other lesson, other kind); it SHALL NOT hold the owner's course or lesson row locks or the copier's user-row lock while it streams the bytes of a file it pre-copied (the bytes are first copied to new storage keys before any row lock, then the checks run again under the locks and the pre-copied files are reused); a source file that was not pre-copied (added or changed while the pre-copy ran, or whose pre-copy found missing or size-mismatched bytes) is streamed under the locks, and a pre-copied file that is no longer a source under the locks has its new bytes deleted. The pre-copy SHALL run only when every check that needs no lock has passed (caller active, link valid, owner active, target course own, lesson limit, same language pair, quota roughly fits) and only for one copy of a copier at a time (a non-blocking per-copier lock; a copy that does not get it skips the pre-copy and streams under the locks); the pre-check SHALL never fail the request or mark the transaction rollback-only (any failure in it only means no pre-copy), so the checks under the locks decide every response in the order above.

#### Scenario: content-sharing/R8-S1 Every invalid link gives the identical 404 and writes nothing
- **GIVEN** teacher A with the course "English B1" holding the lessons "Greetings" and "Food", a course link C0 (then regenerated to C1, so C0 is old), a lesson link L1 on "Food" (then disabled), teacher D with the course "Курс D" holding the lesson "Drinks D" and a course link C2 (D is then deactivated), and a logged-in teacher B with a course of the same language pair
- **WHEN** teacher B copies "Greetings" with the token C0, "Food" with L1, "Drinks D" with C2, "Greetings" with a random 43-character token and "Greetings" with a 64-character token not stored
- **THEN** all five responses are 404 with code `NOT_FOUND`, no `errors` property, bodies equal apart from `instance`, none contains a title, a teacher name or a language, and teacher B's course gains no lesson, part, item or file; and copying "Greetings" with C1 is 201

#### Scenario: content-sharing/R8-S2 A lesson not in the link is not found, at the course and lesson level
- **GIVEN** teacher A with the courses "English B1" (course link C1, lesson "Greetings", lesson link G on "Food", no link on "Drinks") and "Maths" (lesson "Algebra", no link), teacher B's own course "Грамматика" with the lesson "Падежи" and its own link, teacher B's course "My English", and a logged-in teacher B
- **WHEN** teacher B copies into "My English" with C1 the lessons "Algebra", "Падежи" and an unknown lesson id, and with G the lessons "Greetings" and "Drinks"
- **THEN** all five responses are 404 with code `NOT_FOUND` and no `errors` property, equal apart from `instance`, none contains "Algebra", "Падежи", "Грамматика" or "Drinks", nothing is written, and copying "Greetings" with C1 and "Food" with G are 201

#### Scenario: content-sharing/R8-S3 Another teacher's target course, and a target course of the owner, are not found
- **GIVEN** teacher A "Ольга Петрова" with the course "English B1" with a valid course link and the lesson "Greetings", teacher B with the course "My English" and teacher C with the course "Course of C", and a logged-in teacher B
- **WHEN** teacher B copies "Greetings" with the link into "Course of C", into "English B1" (teacher A's course) and into a random unknown course id
- **THEN** all three responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Course of C", "English B1" or "Ольга Петрова", and no lesson, part, item, media row or file is created for any teacher; and the copy into "My English" is 201

#### Scenario: content-sharing/R8-S4 Only the linked lesson's own files are copied
- **GIVEN** teacher A with the lessons "Greetings" (image file P) and "Food" (image file Q) in one course with a course link, an unreferenced file U in A's library, an answer file R of a student of A, and a logged-in teacher B with a course of the same language pair
- **WHEN** teacher B copies "Greetings" with the link
- **THEN** the response is 201, teacher B owns exactly one new file with the bytes of P, no copy of Q, U or R exists in B's library or storage, no payload id or `item_media` row of the copy equals Q, U or R, and the items of "Food" and of every other lesson of A are not in B's course

#### Scenario: content-sharing/R8-S14 A reference to a file that is not the owner's library file refuses the copy
- **GIVEN** teacher A with the lesson "Greetings" with an image item (file P) and a second image item whose payload and `item_media` row (written directly in SQL) refer to teacher C's file X, a lesson "Quiz" whose item refers in the same way to an answer file R of a student of A, a lesson "Payload" whose item has X only in its payload (its `item_media` row is P), a lesson "Rows" whose item has X only in an `item_media` row (its payload refers to P), a course link, and a logged-in teacher B with a course of the same language pair
- **WHEN** teacher B copies "Greetings", "Quiz", "Payload" and "Rows" with the link
- **THEN** all four responses are 404 with code `NOT_FOUND` and no `errors` property, bodies equal apart from `instance`, none contains a title, a name or a language, nothing is written (no lesson, part, item, `item_media` or `media_files` row, no stored file, `usedBytes` unchanged), so no payload id or `item_media` row of any copy equals X, R or any file that was not copied

#### Scenario: content-sharing/R8-S15 A reference to a file that is not the owner's library file is refused before the quota
- **GIVEN** teacher A with a lesson link to the lesson "Greetings" (instruction "en", target "en") with an image item (file P, 300 bytes) and a second image item whose payload and `item_media` row (written directly in SQL) refer to teacher C's file X, and a logged-in teacher B with the course "Free" (en, en) and a library of 4900 bytes (the quota is 5000 in the test profile)
- **WHEN** teacher B copies "Greetings" with the link into "Free"
- **THEN** the response is 404 with code `NOT_FOUND` and no `errors` property (not 409 `MEDIA_QUOTA_EXCEEDED`), and nothing is written (no lesson, part, item, `item_media` or `media_files` row, no stored file, `usedBytes` still 4900)

#### Scenario: content-sharing/R8-S16 A source file whose stored bytes differ in size from its row is a 404 and leaves no new bytes
- **GIVEN** teacher A with a lesson link to a lesson with an image item whose stored bytes are shorter than its `media_files` row says, a lesson link to a second lesson whose image file's stored bytes are longer than its row says, and a logged-in teacher B with a course of the same language pair
- **WHEN** teacher B copies each lesson with its link
- **THEN** each response is 404 with code `NOT_FOUND` and no `errors` property, nothing is written and no new stored file remains (the partly written copy is deleted on rollback)

#### Scenario: content-sharing/R8-S17 An item with a corrupt payload or an unknown type refuses the copy with the uniform 404
- **GIVEN** teacher A with lessons whose item payload has a `mediaId` that is not a UUID, a null `mediaId`, a label-pictures item with `"pictures": null` or a null picture element, or an item with an unknown type, a link to each, and a logged-in teacher B with a course of the same language pair
- **WHEN** teacher B copies each lesson with the link
- **THEN** each response is the uniform 404 `NOT_FOUND` of R6 and nothing is written

#### Scenario: content-sharing/R8-S5 Input errors
- **GIVEN** a valid link of teacher A with a lesson, and a logged-in teacher B with the course "My English"
- **WHEN** teacher B posts with an empty, blank, missing and 65-character token, with no `lessonId`, with `lessonId` "not-a-uuid", with no `targetCourseId`, with `targetCourseId` "not-a-uuid", and with no body
- **THEN** the first eight responses are 400 with code `VALIDATION_FAILED` and an `errors` property naming the field, the last is 400 `MALFORMED_REQUEST` with no `errors`, none contains content of the link, and "My English" gains nothing

#### Scenario: content-sharing/R8-S6 A language pair mismatch and a full course are refused
- **GIVEN** teacher A with the lesson "Greetings" (instruction "en", target "en") with a link and the lesson "Басни Крылова" (instruction "ru", no target) with a link, and teacher B with the courses "English B1" (en, en), "Английский B1" (ru, en), "Reading" (en, no target), "Литература" (ru, no target), and "Full" (en, en) holding 100 lessons
- **WHEN** teacher B copies "Greetings" into "Английский B1", "Reading" and "Литература", "Басни Крылова" into "English B1", and "Greetings" into "Full"
- **THEN** the first four responses are 409 with code `LANGUAGE_PAIR_MISMATCH`, the fifth is 409 with code `LESSON_LIMIT_REACHED`, none has an `errors` property, nothing is written, and the copy of "Greetings" into "English B1" and of "Басни Крылова" into "Литература" is 201

#### Scenario: content-sharing/R8-S7 A copy over the quota is refused as a whole, with nothing stored
- **GIVEN** a lesson link to a lesson with the image file P (300 bytes) and the audio file S (500 bytes) in two items, a logged-in teacher B whose library holds 4300 bytes (the quota is 5000), and a storage that records every write
- **WHEN** teacher B copies the lesson
- **THEN** the response is 409 with code `MEDIA_QUOTA_EXCEEDED`, `limitBytes` 5000 and no `errors` property, the storage received no write, no lesson, part, item, `item_media` or file row was created and `usedBytes` is still 4300

#### Scenario: content-sharing/R8-S8 A source file with missing bytes refuses the whole copy before any write
- **GIVEN** a lesson link to a lesson with the image files P and S in two items, where the stored bytes of S are missing from the storage, a logged-in teacher B with a course of the same language pair, and a storage that records every write
- **WHEN** teacher B copies the lesson
- **THEN** the response is 404 with code `NOT_FOUND` and no `errors` property, the storage received no write, no lesson, part, item, `item_media` or `media_files` row is created, and `usedBytes` is unchanged

#### Scenario: content-sharing/R8-S9 A failure while copying files rolls everything back
- **GIVEN** a lesson link to a lesson with two image items (files P and Q), a storage that fails the second file write (whichever file that is), and a logged-in teacher B with a course of the same language pair
- **WHEN** teacher B copies the lesson
- **THEN** the response is 500 with code `INTERNAL_ERROR` and no internal details in the body, no lesson, part, item, `item_media` or `media_files` row is created, no new stored file remains in the storage (the one written before the failure is deleted), and a later copy with a working storage is 201

#### Scenario: content-sharing/R8-S10 Parallel copies cannot exceed the quota
- **GIVEN** a lesson link to a lesson with one image of 100 bytes, a logged-in teacher B whose library holds 4750 bytes (the quota is 5000), and a course of the same language pair with room for 6 lessons
- **WHEN** teacher B copies the lesson 6 times in parallel (`support/Parallel`)
- **THEN** exactly 2 responses are 201, the other 4 are 409 `MEDIA_QUOTA_EXCEEDED`, none is 500, `usedBytes` is 4950, and the storage holds exactly 2 new files

#### Scenario: content-sharing/R8-S11 Only active teachers copy, and a missing CSRF token is rejected
- **GIVEN** a valid link of teacher A with a lesson, a logged-in admin, a logged-in student of teacher A, a logged-in teacher D who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B with a course of the same language pair
- **WHEN** the admin, the student, teacher D and the client each post the copy with the valid token, a valid lesson and a target course, and teacher B posts it without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, teacher D's and the client's are 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, nothing is written, and none contains content of the link

#### Scenario: content-sharing/R8-S12 The copy shares one per-IP budget with the previews
- **GIVEN** a preview limit of 3 requests per 10 minutes, a valid course link of teacher A with a lesson, and a logged-in teacher B on one IP with a course of the same language pair
- **WHEN** teacher B posts the preview once, copies with an unknown token once, previews the lesson once (third request), and then copies with the valid token; then teacher C copies from IP 2; then 10 minutes pass and teacher B copies from IP 1
- **THEN** the first three responses are 200, 404 and 200, the fourth is 429 with code `RATE_LIMITED`, a `Retry-After` header between 1 and 600, no content of the link and no lesson written, teacher C's response is 201, and the last response is 201

#### Scenario: content-sharing/R8-S13 The checks run in the documented order
- **GIVEN** teacher A with a lesson link L to the lesson "Greetings" (instruction "en", target "en") with the image file P of 300 bytes and a lesson link L2 to the lesson "Broken" (en, en) with the image file M of 300 bytes whose stored bytes are missing, and teacher B with the course "Литература" (instruction "ru", no target), the full course "Full" (en, en, 100 lessons), the full course "Полный" (ru, no target, 100 lessons), the course "Free" (en, en) and a library of 4900 bytes (the quota is 5000), and teacher C's course "Course of C"
- **WHEN** teacher B copies with L an unknown lesson id into "Free"; "Greetings" into "Course of C"; "Greetings" into "Литература"; into "Полный"; into "Full"; into "Free"; and with L2 "Broken" into "Free"
- **THEN** the responses are in order 404 `NOT_FOUND` (the lesson), 404 `NOT_FOUND` (the target, whose language pair is unknown to B), 409 `LANGUAGE_PAIR_MISMATCH`, 409 `LANGUAGE_PAIR_MISMATCH` (the full course with the wrong pair, so the pair comes before the lesson limit), 409 `LESSON_LIMIT_REACHED` (before the quota) and 409 `MEDIA_QUOTA_EXCEEDED` and 409 `MEDIA_QUOTA_EXCEEDED` (the quota before the 404 for the missing bytes of M); and nothing is written

#### Scenario: content-sharing/R8-S18 A lesson link regenerated or disabled while a copy waits for the course lock is refused
- **GIVEN** teacher A with a course with the lesson "Greetings" holding one image file P, a lesson link L1 on it, and a logged-in teacher B with a course of the same language pair; teacher A's transaction holds the lock of A's course
- **WHEN** teacher B copies "Greetings" with L1 and, while that request waits for the course lock, teacher A's link is regenerated to L2 (a second case: disabled) and the lock is released
- **THEN** the copy response is 404 with code `NOT_FOUND` and no `errors` property, no lesson, part, item, `item_media` or `media_files` row is created for teacher B, no new stored file remains in the storage (any pre-copied bytes are deleted), `usedBytes` is unchanged, and copying "Greetings" with L2 is 201 (second case: the response is 404)

#### Scenario: content-sharing/R8-S19 The owner is not blocked while a lesson copy streams file bytes
- **GIVEN** teacher A with a course with the lesson "Greetings" holding one image file P and a lesson link L1, a logged-in teacher B with a course of the same language pair, and a storage that blocks while it streams the bytes of P
- **WHEN** teacher B copies "Greetings" with L1, and while the storage is streaming the bytes of P teacher A locks and edits the source course (renames the course or the lesson); then the storage is released
- **THEN** teacher A's edit finishes without waiting for the copy, and the copy response is 201 with a lesson that holds the image with its own new file (new id and storage key, the bytes of P)

#### Scenario: content-sharing/R8-S20 A file removed or added while the pre-copy runs is handled under the locks
- **GIVEN** teacher A with a course with the lesson "Greetings" holding one image item with file P and a lesson link L1, a logged-in teacher B with a course of the same language pair, and a storage that blocks the first put (the pre-copy of P) until released
- **WHEN** teacher B copies "Greetings" with L1, and while the storage is blocked teacher A removes the item that uses P and adds an image item with a new file Q; then the storage is released
- **THEN** the copy response is 201 with a lesson that holds exactly one image item whose file is its own new copy of Q (new id and storage key, the bytes of Q), teacher B has no `media_files` row for P and the storage holds no key with the bytes of P other than teacher A's own, no pre-copied key is left behind, and `usedBytes` of teacher B is the size of Q

#### Scenario: content-sharing/R8-S21 A bad file reference fixed by the owner while the copy waits for the lock does not fail the copy
- **GIVEN** teacher A with a course with the lesson "Greetings" holding an image item with file P and a second image item whose payload and `item_media` row (written directly in SQL) refer to teacher C's file X, a lesson link L1, and a logged-in teacher B with a course of the same language pair; teacher A's transaction holds the lock of A's course
- **WHEN** teacher B copies "Greetings" with L1 and, while that request waits for the course lock, teacher A fixes the second item inside the transaction that holds the lock (it now refers to A's own file Q) and commits
- **THEN** the copy response is 201 (not 404, not 500) with a lesson that holds both image items with their own new files (the bytes of P and of Q, new ids and storage keys), no row or key of teacher B refers to X, and `usedBytes` of teacher B is the size of P plus the size of Q

#### Scenario: content-sharing/R8-S22 A copy refused by the lesson limit or the language pair writes no stored bytes at any time
- **GIVEN** teacher A with a course with the lesson "Greetings" holding one image file P and a lesson link L1, a logged-in teacher B with a course that holds the maximum number of lessons and a second course of another language pair, and a storage that records every put
- **WHEN** teacher B copies "Greetings" with L1 into the full course, and into the course of the other pair
- **THEN** the responses are 409 `LESSON_LIMIT_REACHED` and 409 `LANGUAGE_PAIR_MISMATCH`, the storage received no put at any time (not during the requests either), and teacher B has no new lesson, part, item, `item_media` or `media_files` row and `usedBytes` unchanged

#### Scenario: content-sharing/R8-S23 Two parallel copies of one teacher pre-copy at most once at a time
- **GIVEN** teacher A with a course with the lesson "Greetings" holding one image file P and a lesson link L1, a logged-in teacher B with a course of the same language pair and `usedBytes` 0, and a storage that records every put and blocks the first put (the pre-copy of P) until released
- **WHEN** teacher B copies "Greetings" with L1; while the storage is blocked, teacher B copies "Greetings" with L1 a second time and that request finishes; then the storage is released
- **THEN** the second copy does not pre-copy (it streams its file under the locks, so it finishes while the first is blocked), both responses are 201, the storage received exactly two puts in total, no key is left behind, teacher B's stored files are exactly the two copies' files (two `media_files` rows and two keys) and `usedBytes` of teacher B is twice the size of P

#### Scenario: content-sharing/R8-S24 A read failure in the pre-copy does not fail the lesson copy
- **GIVEN** teacher A with a course with the lesson "Greetings" holding two files, an image P and an audio file Q, and a lesson link L1, a logged-in teacher B with a course of the same language pair and `usedBytes` 0, and a storage whose first open of the bytes of P fails once, or the stream of its first open fails once in the middle (a read error), every later open and read working
- **WHEN** teacher B copies "Greetings" with L1
- **THEN** the response is 201, the copy is complete (both files copied, the new lesson refers to two new files, the bytes of each equal its source), P is not pre-copied and is streamed again under the locks, `usedBytes` of teacher B equals the total size of P and Q, and no stored key is left behind that no row refers to

### Requirement: R9 A signed-in teacher copies a shared course as a new own course
`POST /api/teacher/share/copy-course` with `{token, title}` SHALL deep-copy the course of a valid course link, with all lessons (in order), parts and items, into a new course of the caller with that title (rules of `courses` R1) and the source's languages as stored (no languages-list re-check), and return 201 with the course-create body. Each distinct library file is copied once, bytes included, into a new file of the caller, counted against their quota. No student data or share link is copied.

#### Scenario: content-sharing/R9-S1 Teacher B copies an English course with two lessons, image and audio, the bytes are copied
- **GIVEN** teacher A with the course "English B1" (instruction "en", target "en") with the lessons "Greetings" (part "Hello" holding a gap-fill item with the stored answer "ZXQ-answer" and an image item with a title and the image file P, PNG, 300 bytes) and "Food" (part "Listen" holding an audio item with the audio file S, MP3, 500 bytes, and a hidden script), with a course link, and a logged-in teacher B with a library of 1000 bytes and one other course
- **WHEN** teacher B copies the course with the course link and the title "My English"
- **THEN** the response is 201 with a new `id`, the title "My English", `instructionLanguage` "en", `targetLanguage` "en", `createdAt` equal to `updatedAt` and exactly the properties of the course-create body; the new course is owned by teacher B and has the lessons "Greetings" at position 1 and "Food" at position 2 with their parts and items in order with the same type, title, payload (including "ZXQ-answer" and the script) and version 1, all ids new; the image and audio items refer to two new files owned by teacher B with the same kind, content type, size and SHA-256 as P and S, new storage keys and equal bytes; the media ids in the payloads and the `item_media` rows of the copy are the new ids; teacher A's course, lessons, files and rows are unchanged; and teacher B's `usedBytes` is 1800

#### Scenario: content-sharing/R9-S2 A Russian course without a target language is copied through a course link, text verbatim
- **GIVEN** teacher A "Ольга Петрова" with the course "Литература 9 класс" (instruction "ru", no target) with the lessons "Сказуемое" and "Басни Крылова: «Ворона и лисица»?" (a part "Разминка" with a free-text item whose payload has Russian text and a picture item with a Russian title and the file P), and a course link, and a logged-in teacher B with a course "Мой русский"
- **WHEN** teacher B copies the course with the title "Литература: копия"
- **THEN** the response is 201 with exactly that title, `instructionLanguage` "ru" and `targetLanguage` `null`; the new course has the two lessons at positions 1 and 2 with their titles byte for byte, the part "Разминка", the Russian item title and payload byte for byte, and its picture item refers to a new file of teacher B with the bytes of P; and "Мой русский" is unchanged

#### Scenario: content-sharing/R9-S3 A file used in several lessons is copied once, and every media id is rewritten
- **GIVEN** teacher A with a course link to a course with the lesson "One" (an image item with the image file P, 200 bytes, and an audio item with the file S, 50 bytes) and the lesson "Two" (a label-pictures item with three labelled pictures, two with the file Q, 100 bytes, and one with P), and a logged-in teacher B with an empty library
- **WHEN** teacher B copies the course with the title "Copy of Two Lessons"
- **THEN** the response is 201, exactly three new files exist for teacher B (copies of P, Q and S, `usedBytes` 350), the media ids in the payloads of the copied image, audio and label-pictures items are the ids of those three files only (the three pictures point to the copies of Q, Q and P), none is an id of teacher A, and the `item_media` rows of the copied items point to those three files

#### Scenario: content-sharing/R9-S4 Nothing of the course level is copied or readable through the link
- **GIVEN** teacher A with the course "English B1" assigned to the students "Анна Иванова" and "Borys", with the lesson "Greetings" open for both, stored answers and results of both, an answer file of "Borys" in A's library, a course link and a lesson link, and a logged-in teacher B
- **WHEN** teacher B copies the course with the title "English copy" and reads the new course (`GET /api/teacher/courses/{id}`) and its lessons (`GET /api/teacher/courses/{id}/lessons`)
- **THEN** the response is 201, its body and the two reads contain no student name, id, email, answer, result or assignment, the new course has no `course_assignments` row, its lessons have no `lesson_access` row, no answer, no answer file and no `share_links` row for the new course or its lessons, teacher B's library holds no file with a student, teacher A's assignments, access rows, answers, results, answer file and links are unchanged, and no new file of teacher B has the SHA-256 of the answer file

#### Scenario: content-sharing/R9-S5 Renaming, editing and unlinking the original does not change the copy
- **GIVEN** teacher A with the course "English B1" with the lesson "Greetings" with an image item (file P) and a course link, and teacher B's copy "My English" of it with the file P' owned by teacher B; a snapshot S0 of the copy is taken (the titles of its course, lesson, part and item, the payload JSON of the item, the ids of its rows and the storage key and bytes of P')
- **WHEN** teacher A renames the course and "Greetings", edits the item, regenerates the course link and then disables it
- **THEN** a new snapshot of the copy is equal to S0 (titles, payload, row ids, storage key and bytes of P')

#### Scenario: content-sharing/R9-S6 Deleting the original and cleaning up its media keeps the copy's file and its student reads
- **GIVEN** teacher A with the course "English B1" with the lesson "Greetings" with an image item (file P, 100 bytes, created longer ago than the cleanup grace in the database) and a course link, teacher B's copy "My English" of it with the file P' and a student Mila of teacher B assigned and the lesson open for her, and Mila logged in; a snapshot S0 of the copy is taken (titles, payload JSON, row ids, storage key and bytes of P')
- **WHEN** teacher A deletes the course and media cleanup runs (no clock change: the files are already older than the grace), and then Mila requests `GET /api/media/{P'}`
- **THEN** teacher A's file P is removed by the cleanup, P' is still stored and linked, Mila's request is 200 with the bytes of P, and a new snapshot of the copy is equal to S0

#### Scenario: content-sharing/R9-S7 Changing or deleting a second copy does not change the original or the first copy
- **GIVEN** teacher A with the course "English B1" with the lesson "Greetings" with an image item (file P) and a course link, teacher B's copy "My English" of it with the file P', and teacher C's copy of it with the file P''; snapshots of the original (with P) and of teacher B's copy (with P') are taken, each with the titles, the payload JSON, the row ids and the storage key and bytes of its file
- **WHEN** teacher C renames the second copy and its lesson, edits its item and deletes its course
- **THEN** a new snapshot of the original and a new snapshot of teacher B's copy are each equal to the one taken in the GIVEN, and P and P' are still stored

#### Scenario: content-sharing/R9-S8 Only the owner reads the copy, at every level
- **GIVEN** teacher A with the course "English B1" with a lesson, a part, an image item (file P) and a course link, teacher B's copy "My English" with the copy's course c', lesson l', part p', item i' and file P', teacher A's own course a and teacher C's own course g each with a lesson, a part and an item, and the three teachers logged in
- **WHEN** teacher B reads `GET /api/teacher/courses/{c'}`, `.../{c'}/lessons`, `.../{c'}/lessons/{l'}/parts`, `.../{c'}/lessons/{l'}/parts/{p'}/items` and `GET /api/media/{P'}`; and teacher A and teacher C each read the same five URLs and, with their own course id and the copy's ids, `.../{own course}/lessons/{l'}/parts` and `.../{own course}/lessons/{l'}/parts/{p'}/items`
- **THEN** all five reads of teacher B are 200 (the media read with the bytes of P), and all other reads of teacher A and teacher C are 404 with code `NOT_FOUND` and no `errors` property, bodies equal apart from `instance` and containing none of the copy's titles

#### Scenario: content-sharing/R9-S9 Only the owner changes the copy, at every level
- **GIVEN** the copy c', l', p', i' of teacher B and the courses of teachers A and C as in R9-S8, the three teachers logged in, and a snapshot S0 of the copy (titles, payload JSON, row ids)
- **WHEN** teacher A and teacher C each, with a valid body in every request, rename the copy's course (`PATCH /api/teacher/courses/{c'}`), delete the copy's lesson (`DELETE /api/teacher/courses/{c'}/lessons/{l'}`), and with their own course id edit the copy's part (`PATCH .../{own course}/lessons/{l'}/parts/{p'}`) and the copy's item (`PATCH .../{own course}/lessons/{l'}/parts/{p'}/items/{i'}`)
- **THEN** all eight writes are 404 with code `NOT_FOUND` and no `errors` property, and a new snapshot of the copy is equal to S0

#### Scenario: content-sharing/R9-S10 The owner copies their own shared course
- **GIVEN** teacher A with the course "Литература 9 класс" with the lesson "Басни Крылова" with an image item (file P, 100 bytes), a course link and a library of 100 bytes
- **WHEN** teacher A copies the course with the link and the title "Литература 9 класс (копия)"
- **THEN** the response is 201 with exactly that title, the new course has the lesson "Басни Крылова" at position 1 whose image item refers to a new file of teacher A with the bytes of P (not the file P), `usedBytes` is 200, and the course "Литература 9 класс" is unchanged

#### Scenario: content-sharing/R9-S11 A course with no lessons is copied with no quota room
- **GIVEN** teacher A with the empty course "Draft" (instruction "en", target "en") with a course link, and a logged-in teacher B whose library already holds the whole quota (5000 bytes in the test profile)
- **WHEN** teacher B copies the course with the title "Draft copy"
- **THEN** the response is 201 with the title "Draft copy", `instructionLanguage` "en" and `targetLanguage` "en", the new course has no lesson, no file is stored, and `usedBytes` is still 5000

#### Scenario: content-sharing/R9-S12 Reaching the quota exactly is accepted
- **GIVEN** a course link to a course whose lessons use the image file P of 60 bytes in two lessons and the file Q of 40 bytes, and a logged-in teacher B whose library holds 4900 bytes (the quota is 5000 in the test profile)
- **WHEN** teacher B copies the course with the title "Exact fit"
- **THEN** the response is 201, exactly two new files are stored (P once and Q once), and `usedBytes` is exactly 5000

### Requirement: R10 A course share copy is refused as a whole, teachers only, with the shared rate limit
The course copy endpoint SHALL refuse a request as a whole, writing nothing (no row, no stored file), in this order: 429 (the budget of R6), 403, 401, 400, the identical 404 `NOT_FOUND` of R6 (also for a lesson link), 409 `COURSE_LIMIT_REACHED`, 409 `TITLE_TAKEN`, the same 404 for a reference to a file that is not an owner library file, 409 `MEDIA_QUOTA_EXCEEDED`, then 404 for a source file with missing bytes. A failure while copying rolls back and deletes the new files. The copy SHALL resolve the token again after the owner's course lock is taken and refuse with the same 404 when the link is gone or now points to another target (other course, other lesson, other kind); it SHALL NOT hold the owner's course row lock or the copier's user-row lock while it streams the bytes of a file it pre-copied (the bytes are first copied to new storage keys before any row lock, then the checks run again under the locks and the pre-copied files are reused); a source file that was not pre-copied (added or changed while the pre-copy ran, or whose pre-copy found missing or size-mismatched bytes) is streamed under the locks, and a pre-copied file that is no longer a source under the locks has its new bytes deleted. The pre-copy SHALL run only when every check that needs no lock has passed (caller active, link valid, owner active, course limit, title free, quota roughly fits) and only for one copy of a copier at a time (a non-blocking per-copier lock; a copy that does not get it skips the pre-copy and streams under the locks); the pre-check SHALL never fail the request or mark the transaction rollback-only (any failure in it only means no pre-copy), so the checks under the locks decide every response in the order above.

#### Scenario: content-sharing/R10-S1 Every invalid link gives the identical 404 and writes nothing
- **GIVEN** teacher A with the course "English B1" with the lesson "Greetings", a course link C0 (then regenerated to C1, so C0 is old), a second course "Food course" with a course link F1 (then disabled), teacher D with the course "Курс D" with a course link C2 (D is then deactivated), and a logged-in teacher B with two courses
- **WHEN** teacher B copies with the token C0, F1, C2, a random 43-character token and a 64-character token not stored, each with the title "Copy"
- **THEN** all five responses are 404 with code `NOT_FOUND`, no `errors` property, bodies equal apart from `instance`, none contains a title, a teacher name or a language, and teacher B still has exactly two courses and no new lesson, part, item or file; and copying with C1 and the title "Copy" is 201

#### Scenario: content-sharing/R10-S2 A lesson link is not accepted
- **GIVEN** teacher A with the course "English B1" with the lesson "Greetings" and a lesson link G on it, and a logged-in teacher B with two courses
- **WHEN** teacher B copies with the token G and the title "Greetings copy", and with a random unknown token and the same title
- **THEN** both responses are 404 with code `NOT_FOUND`, no `errors` property, bodies equal apart from `instance`, none contains "Greetings" or "English B1", and teacher B still has exactly two courses and no new lesson, part, item or file

#### Scenario: content-sharing/R10-S3 Only active teachers copy, and a missing CSRF token is rejected
- **GIVEN** a valid course link of teacher A, a logged-in admin, a logged-in student of teacher A, a logged-in teacher D who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B with one course
- **WHEN** the admin, the student, teacher D and the client each post the copy with the valid token and a valid title, and teacher B posts it without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, teacher D's and the client's are 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, no course, lesson or file is created, teacher B still has one course, and none contains content of the link

#### Scenario: content-sharing/R10-S4 Input errors
- **GIVEN** a valid course link of teacher A, and a logged-in teacher B with one course
- **WHEN** teacher B posts with an empty, blank, missing and 65-character token (each with a valid title), with a missing title, a blank title "   ", a title of 201 Cyrillic letters ("Я") and a title "!!!" (each with the valid token), and with no body; and then posts the valid token with the title "  Грамматика​  " (ending in a zero-width space)
- **THEN** the first eight responses are 400 with code `VALIDATION_FAILED` and an `errors` property naming the field (`token` or `title`; for the last three title cases exactly `[{field: "title", code: "REQUIRED"}]`, `[{field: "title", code: "TOO_LONG"}]` and `[{field: "title", code: "INVALID_FORMAT"}]`), the ninth is 400 `MALFORMED_REQUEST` with no `errors`, none contains content of the link, teacher B still has exactly one course before the last request, and the last response is 201 with the title "Грамматика"

#### Scenario: content-sharing/R10-S5 A teacher with 20 courses cannot copy
- **GIVEN** a valid course link to a course with an image (file P), teacher B with 20 courses including one titled "Course 1" and a library of 100 bytes, and teacher E with 19 courses
- **WHEN** teacher B copies with the title "Course 21" and with the title "Course 1", and teacher E copies with the title "Course 20"
- **THEN** teacher B's two responses are 409 with code `COURSE_LIMIT_REACHED` and no `errors` property, teacher B still has 20 courses and `usedBytes` 100 with no new file, and teacher E's response is 201 and teacher E has 20 courses

#### Scenario: content-sharing/R10-S6 A title the teacher already uses is refused, ignoring case
- **GIVEN** a valid course link to a course with an image (file P), and a logged-in teacher B with the courses "Grammar" and "Грамматика" and a library of 100 bytes, and teacher C with a course "Grammar"
- **WHEN** teacher B copies with the titles "GRAMMAR", "  грамматика " and "Grammar", and teacher C copies with the title "Грамматика"
- **THEN** teacher B's three responses are 409 with code `TITLE_TAKEN` and `errors` exactly `[{field: "title", code: "TITLE_TAKEN"}]`, teacher B still has exactly two courses, no lesson or new file and `usedBytes` 100, and teacher C's response is 201

#### Scenario: content-sharing/R10-S7 Parallel copies with the same new title give one course
- **GIVEN** a valid course link to a course with an image of 100 bytes in one lesson, and a logged-in teacher B with one course and a library of 0 bytes
- **WHEN** teacher B copies the course 4 times in parallel (`support/Parallel`) with the title "Shared copy"
- **THEN** exactly one response is 201, the other three are 409 with code `TITLE_TAKEN`, none is 500, teacher B has exactly two courses and one titled "Shared copy", `usedBytes` is 100, and the storage holds exactly one new file

#### Scenario: content-sharing/R10-S8 A copy over the quota is refused as a whole, with nothing stored, and parallel copies cannot exceed it
- **GIVEN** a course link to a course with the image file P (300 bytes) in one lesson and the audio file S (500 bytes) in another, a logged-in teacher B with two courses and a library of 4300 bytes (the quota is 5000), a storage that records every write, and a second course link to a course with one image of 100 bytes and a teacher E with a library of 4750 bytes
- **WHEN** teacher B copies the first course with the title "Too big", and teacher E copies the second course 6 times in parallel (`support/Parallel`) with the titles "Copy 1" to "Copy 6"
- **THEN** teacher B's response is 409 with code `MEDIA_QUOTA_EXCEEDED`, `limitBytes` 5000 and no `errors` property, the storage received no write for it, teacher B still has two courses, no new lesson, part, item, `item_media` or `media_files` row and `usedBytes` 4300; and of teacher E's responses exactly 2 are 201 and 4 are 409 `MEDIA_QUOTA_EXCEEDED`, none is 500, `usedBytes` of teacher E is 4950, and the storage holds exactly 2 new files of teacher E

#### Scenario: content-sharing/R10-S9 A source file with missing bytes refuses the whole copy before any write
- **GIVEN** a course link to a course with the image file P in one lesson and the image file S in another, where the stored bytes of S are missing from the storage, a logged-in teacher B with two courses, and a storage that records every write
- **WHEN** teacher B copies the course with the title "Broken copy"
- **THEN** the response is 404 with code `NOT_FOUND` and no `errors` property, the storage received no write, teacher B still has two courses and no new lesson, part, item, `item_media` or `media_files` row, and `usedBytes` is unchanged

#### Scenario: content-sharing/R10-S10 A failure while copying files rolls everything back
- **GIVEN** a course link to a course with two image files P and Q in different lessons, a storage that fails the second file write (whichever file that is), and a logged-in teacher B with two courses
- **WHEN** teacher B copies the course with the title "Failing copy"
- **THEN** the response is 500 with code `INTERNAL_ERROR` and no internal details in the body, teacher B still has two courses, no new lesson, part, item, `item_media` or `media_files` row exists, no new stored file remains in the storage (the one written before the failure is deleted), and a later copy with the same title and a working storage is 201

#### Scenario: content-sharing/R10-S11 A reference to a file that is not the owner's library file refuses the copy
- **GIVEN** teacher A with a course "Mixed" with a lesson "Good" with an image item (file P) and a lesson "Bad" with a second image item whose payload and `item_media` row (written directly in SQL) refer to teacher C's file X, and a course link; a course "Quiz" whose item refers in the same way to an answer file R of a student of A, with a course link; a course "Payload" whose item has X only in its payload (its `item_media` row is P); a course "Rows" whose item has X only in an `item_media` row (its payload refers to P), each with a course link; a course "Overflow" with an image item (file P, 300 bytes) and a second item that refers to X (the 404 case) with a course link; and a logged-in teacher B with two courses and a library of 4900 bytes (the quota is 5000, so the copy would also exceed it)
- **WHEN** teacher B copies each of the five courses with a new title
- **THEN** all five responses are 404 with code `NOT_FOUND` and no `errors` property, bodies equal apart from `instance`, none contains a title, a name or a language, teacher B still has exactly two courses, nothing else is written (no lesson, part, item, `item_media` or `media_files` row, no stored file, `usedBytes` still 4900; the "Overflow" course gives 404, not `MEDIA_QUOTA_EXCEEDED`), so no payload id or `item_media` row of B equals X, R or any file that was not copied

#### Scenario: content-sharing/R10-S12 The checks run in the documented order
- **GIVEN** teacher A with a course link C to the course "Greetings course" (en, en) with the image file P of 300 bytes, and a course link C2 to a course with the image file M of 300 bytes whose stored bytes are missing, teacher B with 20 courses including one titled "Taken" and a library of 4900 bytes (the quota is 5000), and teacher E with 2 courses including one titled "Taken" and a library of 4900 bytes
- **WHEN** teacher B copies with an unknown token and the title "Taken", with C and a blank title, and with C and the title "Taken"; and teacher E copies with an unknown token and a blank title, with C and the title "Taken", with C and the title "Fresh", and with C2 and the title "Fresh"
- **THEN** the responses are in order 404 `NOT_FOUND` (the link before the course limit), 400 `VALIDATION_FAILED` (the title before the course limit), 409 `COURSE_LIMIT_REACHED` (before the title), then 400 `VALIDATION_FAILED` (the title before the link), 409 `TITLE_TAKEN` (before the quota), 409 `MEDIA_QUOTA_EXCEEDED` and 409 `MEDIA_QUOTA_EXCEEDED` (the quota before the 404 for the missing bytes of M); and teacher B has 20 courses, teacher E has 2 courses, and nothing else is written

#### Scenario: content-sharing/R10-S13 The course copy shares one per-IP budget with the previews and the lesson copy
- **GIVEN** a preview limit of 3 requests per 10 minutes, a valid course link of teacher A with a lesson, and a logged-in teacher B on one IP with one course
- **WHEN** teacher B posts the preview once, copies the course with an unknown token once, copies a lesson with an unknown token once (third request), and then copies the course with the valid token and the title "Budget copy"; then teacher C copies the course from IP 2 with the title "Budget copy"; then 10 minutes pass and teacher B copies the course from IP 1 with the title "Budget copy"
- **THEN** the first three responses are 200, 404 and 404, the fourth is 429 with code `RATE_LIMITED`, a `Retry-After` header between 1 and 600, no content of the link and no course written, teacher C's response is 201, and the last response is 201

#### Scenario: content-sharing/R10-S14 A course link regenerated or disabled while a copy waits for the course lock is refused
- **GIVEN** teacher A with a course "English B1" with a lesson holding one image file P and a course link C1, and a logged-in teacher B with two courses; teacher A's transaction holds the lock of that course
- **WHEN** teacher B copies the course with C1 and the title "Copy" and, while that request waits for the course lock, teacher A's link is regenerated to C2 (a second case: disabled) and the lock is released
- **THEN** the copy response is 404 with code `NOT_FOUND` and no `errors` property, teacher B still has exactly two courses, no lesson, part, item, `item_media` or `media_files` row is created, no new stored file remains in the storage (any pre-copied bytes are deleted), `usedBytes` is unchanged, and copying with C2 and the title "Copy" is 201 (second case: the response is 404)

#### Scenario: content-sharing/R10-S15 The owner is not blocked while a course copy streams file bytes
- **GIVEN** teacher A with a course "English B1" with a lesson holding one image file P and a course link C1, a logged-in teacher B with two courses, and a storage that blocks while it streams the bytes of P
- **WHEN** teacher B copies the course with C1 and the title "Copy", and while the storage is streaming the bytes of P teacher A locks and edits the source course (renames it or its lesson); then the storage is released
- **THEN** teacher A's edit finishes without waiting for the copy, and the copy response is 201 with a new course "Copy" whose lesson holds the image with its own new file (new id and storage key, the bytes of P)

#### Scenario: content-sharing/R10-S16 A file removed or added while the pre-copy runs is handled under the locks
- **GIVEN** teacher A with a course "English B1" with a lesson holding one image item with file P and a course link C1, a logged-in teacher B with two courses, and a storage that blocks the first put (the pre-copy of P) until released
- **WHEN** teacher B copies the course with C1 and the title "Copy", and while the storage is blocked teacher A removes the item that uses P and adds an image item with a new file Q; then the storage is released
- **THEN** the copy response is 201 with a new course "Copy" whose lesson holds exactly one image item whose file is its own new copy of Q (new id and storage key, the bytes of Q), teacher B has no `media_files` row for P and the storage holds no key with the bytes of P other than teacher A's own, no pre-copied key is left behind, and `usedBytes` of teacher B is the size of Q

#### Scenario: content-sharing/R10-S17 A bad file reference fixed by the owner while the copy waits for the lock does not fail the copy
- **GIVEN** teacher A with a course "English B1" with a lesson holding an image item with file P and a second image item whose payload and `item_media` row (written directly in SQL) refer to teacher C's file X, a course link C1, and a logged-in teacher B with two courses; teacher A's transaction holds the lock of that course
- **WHEN** teacher B copies the course with C1 and the title "Copy" and, while that request waits for the course lock, teacher A fixes the second item inside the transaction that holds the lock (it now refers to A's own file Q) and commits
- **THEN** the copy response is 201 (not 404, not 500) with a new course "Copy" whose lesson holds both image items with their own new files (the bytes of P and of Q, new ids and storage keys), no row or key of teacher B refers to X, and `usedBytes` of teacher B is the size of P plus the size of Q

#### Scenario: content-sharing/R10-S18 A copy refused by the course limit or a taken title writes no stored bytes at any time
- **GIVEN** a course link to a course with the image file P, a logged-in teacher B with 20 courses, a teacher E with 2 courses including one titled "Taken", and a storage that records every put
- **WHEN** teacher B copies the course with the title "Fresh" and teacher E copies it with the title "Taken"
- **THEN** the responses are 409 `COURSE_LIMIT_REACHED` and 409 `TITLE_TAKEN`, the storage received no put at any time (not during the requests either), and neither teacher has a new course, lesson, part, item, `item_media` or `media_files` row, `usedBytes` unchanged

#### Scenario: content-sharing/R10-S19 Two parallel course copies of one teacher pre-copy at most once at a time
- **GIVEN** a course link C1 to a course with the image file P, a logged-in teacher B with two courses and `usedBytes` 0, and a storage that records every put and blocks the first put (the pre-copy of P) until released
- **WHEN** teacher B copies the course with C1 and the title "Copy 1"; while the storage is blocked, teacher B copies it a second time with the title "Copy 2" and that request finishes; then the storage is released
- **THEN** the second copy does not pre-copy (it streams its file under the locks, so it finishes while the first is blocked), both responses are 201, the storage received exactly two puts in total, no key is left behind, teacher B's stored files are exactly the two copies' files (two `media_files` rows and two keys) and `usedBytes` of teacher B is twice the size of P

#### Scenario: content-sharing/R10-S20 A read failure in the pre-copy does not fail the course copy
- **GIVEN** a course link C1 to a course with two files, an image P and an audio file Q, a logged-in teacher B with two courses and `usedBytes` 0, and a storage whose first open of the bytes of P fails once, or the stream of its first open fails once in the middle (a read error), every later open and read working
- **WHEN** teacher B copies the course with C1 and the title "Fresh"
- **THEN** the response is 201, the copy is complete (both files copied, the new course refers to two new files, the bytes of each equal its source), P is not pre-copied and is streamed again under the locks, `usedBytes` of teacher B equals the total size of P and Q, and no stored key is left behind that no row refers to
