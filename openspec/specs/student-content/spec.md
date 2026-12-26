# student-content Specification

## Purpose
Lets a student list the courses assigned to them and the lessons of an assigned course, and read the lessons open for them, in position order, with answers never sent. The lesson list shows the titles of all lessons of an assigned course, closed ones included; only the lesson read is limited to open lessons.

## Requirements

### Requirement: R1 A student lists their courses
`GET /api/student/courses` SHALL return 200 with the courses assigned to the logged-in student, and only those, as an unpaginated array of `{id, title, instructionLanguage, targetLanguage}` (`targetLanguage` null when none), most recently assigned first, then by `id`. No assignments gives an empty array. `Cache-Control` SHALL contain `no-store`. Teacher and admin get 403 `FORBIDDEN`; no session and an inactive student get 401 `UNAUTHENTICATED`.

#### Scenario: student-content/R1-S1 Courses are listed most recently assigned first with the exact properties
- **GIVEN** a logged-in student "Anna Smith" of teacher A, assigned to the courses "English B1" (instruction "en", target "en") at the oldest time, "Литература 9 класс" (instruction "ru", no target) at the newest time and "Maths" (instruction "en", no target) at a middle time, where the courses were created in the opposite order
- **WHEN** Anna lists her courses
- **THEN** the response is 200 with a `Cache-Control` containing `no-store` and the titles "Литература 9 класс", "Maths", "English B1" in that order; every item has exactly `id`, `title`, `instructionLanguage` and `targetLanguage`, with the course's own values, `targetLanguage` present and null for the two courses without a target; and there is no `createdAt`, `teacherId` or `assignedAt` anywhere in the body

#### Scenario: student-content/R1-S2 Courses assigned at the same time are ordered by id
- **GIVEN** a logged-in student with three courses of teacher A assigned at the same time, with the fixed course ids ending in 0001, 0002 and 0003, assigned in the order 0002, 0003, 0001
- **WHEN** the student lists their courses
- **THEN** the response is 200 with the three courses in the order of ids 0001, 0002, 0003

#### Scenario: student-content/R1-S3 Only the courses assigned to the student are listed
- **GIVEN** teacher A with the courses "English B1" and "Maths" and the students "Anna" (assigned to "English B1" only) and "Борис" (assigned to "Maths" only), and teacher B with the course "Грамматика" and the student "Вера" assigned to it
- **WHEN** "Anna" lists her courses, then "Борис", then "Вера"
- **THEN** "Anna" gets only "English B1", "Борис" gets only "Maths", "Вера" gets only "Грамматика", and no response contains a title of a course that is not in its own list

#### Scenario: student-content/R1-S4 No assignments, a removed student and a student of a deactivated teacher get an empty list
- **GIVEN** teacher A with the students "Anna" (assigned to a course), "Борис" (assigned to the same course) and "Вера" (assigned to no course), and teacher B with a student "Дина" assigned to a course
- **WHEN** "Вера" lists her courses; teacher A removes "Борис" as a student and "Борис" lists his courses; the admin deactivates teacher B and "Дина" lists her courses; and "Anna" lists her courses
- **THEN** the responses for "Вера", "Борис" and "Дина" are 200 with an empty array and a `Cache-Control` containing `no-store`, and the response for "Anna" has her course

#### Scenario: student-content/R1-S5 The list follows the teacher's assignments on the next read
- **GIVEN** a logged-in student of teacher A with the course "English B1" assigned and the teacher's assignment endpoints, and a second course "Maths" not assigned
- **WHEN** the student lists their courses, the teacher assigns "Maths", the student lists again, the teacher removes the assignment of "English B1", and the student lists a third time
- **THEN** the three lists are "English B1"; "Maths" then "English B1"; and "Maths"

#### Scenario: student-content/R1-S6 Only students read, and only with an active session
- **GIVEN** a logged-in teacher A, a logged-in admin, a client with no session, and a logged-in student with an assigned course whose account is then set inactive directly in the database
- **WHEN** teacher A, the admin and the client each list the courses, and the student lists them with the old session
- **THEN** the teacher's and the admin's responses are 403 `FORBIDDEN`, and the client's and the student's responses are 401 `UNAUTHENTICATED`

### Requirement: R2 A student lists the lessons of an assigned course
`GET /api/student/courses/{courseId}/lessons` SHALL return 200 with all lessons of a course assigned to the logged-in student, as an unpaginated array in `position` order of `{id, title, open}`; `open` is true only when the teacher opened the lesson for this student. Titles of closed lessons are visible, their content is not (R4). Any other course id gives 404 `NOT_FOUND` with no `errors` property. `Cache-Control` SHALL contain `no-store`. 403 and 401 come before the 404.

#### Scenario: student-content/R2-S1 Lessons are listed in position order with this student's open mark
- **GIVEN** teacher A with the course "English B1" with the lessons "Greetings" (position 1), "Food" (position 2) and "Travel" (position 3), created in the order "Greetings", "Food", "Travel" and then "Travel" moved to position 2, the students "Anna" and "Борис" assigned to it, "Food" open for "Anna" only and "Greetings" open for "Борис" only, and a second course "Maths" of teacher A with the lesson "Algebra" open for "Anna"
- **WHEN** "Anna" lists the lessons of "English B1"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store` and the lessons "Greetings", "Travel", "Food" in that order, `open` false for "Greetings" and "Travel" and true for "Food", every item with exactly `id`, `title` and `open`, no `position`, `openedAt`, `parts`, `items` or `content` anywhere in the body, the titles of the closed lessons present, and nothing about "Algebra"

#### Scenario: student-content/R2-S2 A Russian course with Cyrillic lesson titles
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with the lessons "Басни Крылова" (open for her) and "Пушкин" (closed), each with a part and an item
- **WHEN** "Анна Иванова" lists the lessons of the course
- **THEN** the response is 200 with "Басни Крылова" with `open` true and "Пушкин" with `open` false, both titles returned exactly as stored, readable as UTF-8, and no part or item title of either lesson in the body

#### Scenario: student-content/R2-S3 Lessons are closed by default and the mark follows the teacher's open and close
- **GIVEN** a logged-in student with a course assigned, with the lessons "Greetings" and "Food" never opened for them, and the teacher's lesson-access endpoints
- **WHEN** the student lists the lessons, the teacher opens "Greetings", the student lists again, the teacher closes "Greetings", and the student lists a third time
- **THEN** `open` is false for both lessons in the first list, true for "Greetings" only in the second, and false for both in the third, with the same two titles each time

#### Scenario: student-content/R2-S4 A course without lessons gives an empty list
- **GIVEN** a logged-in student with an assigned course that has no lessons
- **WHEN** the student lists the lessons of the course
- **THEN** the response is 200 with an empty array and a `Cache-Control` containing `no-store`

#### Scenario: student-content/R2-S5 A course that is not assigned to the student is not found
- **GIVEN** teacher A with the courses "English B1" (lesson "Greetings") and "Maths" (lesson "Algebra") and the students "Anna" (assigned to "English B1" only) and "Вера" (assigned to no course), and teacher B with the course "Грамматика" (lesson "Глагол") and the student "Борис" assigned to it
- **WHEN** "Anna" lists the lessons of "Maths", of "Грамматика", of an unknown course id and of the course id "not-a-uuid"; "Вера" lists the lessons of "English B1"; and "Борис" lists the lessons of "English B1"
- **THEN** all six responses are 404 `NOT_FOUND` with no `errors` property and a `Cache-Control` containing `no-store`, and none contains "Greetings", "Algebra", "Глагол", "English B1", "Maths" or "Грамматика"

#### Scenario: student-content/R2-S6 A removed student and a student of a deactivated teacher get not found
- **GIVEN** teacher A with two students "Anna" and "Борис" assigned to a course with a lesson, and teacher B with a student "Вера" assigned to a course with a lesson
- **WHEN** teacher A removes "Борис" as a student, the admin deactivates teacher B, and then "Борис" lists the lessons of teacher A's course, "Вера" lists the lessons of teacher B's course, and "Anna" lists the lessons of teacher A's course
- **THEN** the responses for "Борис" and "Вера" are 404 `NOT_FOUND` with no `errors` property and contain no title of a lesson or a course, and the response for "Anna" is 200 with the lesson

#### Scenario: student-content/R2-S7 Only active students read, and a role or session error comes before a malformed id
- **GIVEN** a course with a lesson assigned to a logged-in student, a logged-in teacher A, a logged-in admin, a client with no session, and a second logged-in student of the same course whose account is then set inactive directly in the database
- **WHEN** teacher A, the admin and the client each list the lessons of the course, then each lists the lessons of the course "not-a-uuid", and the second student lists the lessons of the course with the old session
- **THEN** the teacher's and the admin's responses are 403 `FORBIDDEN`, the client's responses are 401 `UNAUTHENTICATED`, in both calls, none is a 404, and the second student's response is 401 `UNAUTHENTICATED`

### Requirement: R3 A student reads an open lesson
`GET /api/student/courses/{courseId}/lessons/{lessonId}` SHALL return 200 for an open lesson: `{id, title, parts}`, parts `{id, title, items}`, items `{id, type, title, hint, maxAttempts, content}`, in position order, nothing else; no teacher-only item (its part stays) and no hidden part. `content` SHALL be the type's student view, so answers are never sent. The response SHALL be `no-store`. An item that cannot be projected makes it 500 `INTERNAL_ERROR` with no stored value in body or log.

#### Scenario: student-content/R3-S1 An English lesson is returned in position order with the exact properties
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, the lesson "Greetings" open for her, with the parts "Hello" (position 1) and "Goodbye" (position 2) created in the order "Goodbye", "Hello" and then "Hello" moved to position 1, "Hello" holding a theory item "Rule" and a link item without a title, "Goodbye" holding one item, and another lesson "Food" of the course that is closed
- **WHEN** Anna reads "Greetings"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store`; its properties are exactly `id`, `title` and `parts`; the parts are "Hello" then "Goodbye", each with exactly `id`, `title` and `items`; the items of "Hello" are in position order, each with exactly `id`, `type`, `title`, `hint`, `maxAttempts` and `content`, `hint` and `maxAttempts` are null in each, the item title "Rule" is present and the title of the link item is present and null; there is no `position`, `createdAt`, `updatedAt`, `version`, `teacherId`, `courseId` or `payload` anywhere in the body; and nothing about "Food" appears

#### Scenario: student-content/R3-S2 A Russian lesson with Cyrillic content is returned unchanged
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, the lesson "Басни Крылова" open for her, with the part "Ворона и лисица" holding a theory item "Сыр" whose text is Cyrillic
- **WHEN** "Анна Иванова" reads the lesson
- **THEN** the response is 200, and the lesson title, the part title, the item title and the item `content` are returned with the Cyrillic text exactly as stored, readable as UTF-8

#### Scenario: student-content/R3-S3 An empty lesson and an empty part
- **GIVEN** a logged-in student assigned to a course of teacher A, with two lessons open for them: "Empty" with no parts, and "Half" with a part "Nothing here" with no items and a part "Something" with one item
- **WHEN** the student reads "Empty" and then "Half"
- **THEN** both responses are 200; "Empty" has `parts` equal to an empty array; in "Half" the part "Nothing here" has `items` equal to an empty array and "Something" has its one item

#### Scenario: student-content/R3-S4 Every item type returns its student view and no stored answer
- **GIVEN** a logged-in student assigned to a course of teacher A, with a lesson open for them that holds one item of each of the 19 item types (theory, link, video, image, audio, embed, free-text, gap-fill, gap-fill-word-box, dropdown, test, numeric, true-false, matching, sort, reorder, label-pictures, voice-recording, photo-answer), where in each type that has answers the stored answer values are distinctive strings that appear nowhere else, the `audio` item has `scriptHidden` true and a distinctive script string that appears nowhere else, the `label-pictures` item has the mode "pick", three pictures with distinctive labels and one distinctive extra label, the `voice-recording` item has a prompt, a text and a time limit of 90, and the `photo-answer` item has a prompt and `maxPhotos` 3
- **WHEN** the student reads the lesson
- **THEN** the response is 200, the `content` of each item equals that item type's student view of its stored payload (for `image`: exactly `url` "/api/media/{mediaId}", with `caption` and `alt` when stored; for `audio`: exactly `url` "/api/media/{mediaId}", with `script` when stored and not hidden, and never `scriptHidden`; for `label-pictures`: exactly `mode`, `pictures` (each exactly `url` and, when stored, `alt`) and `labels`, with `labels` holding the stored labels and extra labels once each, compared as a multiset without order because the view shuffles them on every call), and none of the distinctive answer strings and not the hidden audio script appears anywhere in the body, no answer key such as `correct` appears, and the labels of the `label-pictures` item appear only in its `labels` array, not next to any picture; for `voice-recording`: exactly `prompt`, `text` and `timeLimitSeconds`, and no media id; for `photo-answer`: exactly `prompt` and `maxPhotos`, and no media id

#### Scenario: student-content/R3-S5 A corrupt stored item makes the whole request fail
- **GIVEN** a logged-in student assigned to a course of teacher A, with a lesson open for them with two parts, a valid item in the first and, in the second, an item whose stored payload its type cannot project, written directly to the database, with a distinctive text in that payload, and the log output being captured
- **WHEN** the student reads the lesson
- **THEN** the response is 500 with code `INTERNAL_ERROR` and a `Cache-Control` containing `no-store`, the body contains no part or item of the lesson and none of the stored payload text, the captured log output contains none of the stored payload text, and the valid item is not returned alone

#### Scenario: student-content/R3-S6 Teacher-only items are left out of the lesson and of both share previews
- **GIVEN** an open English lesson with the parts "Hello" (a visible item between two hidden ones) and "Notes" (only hidden items), a Russian lesson built the same way, each hidden item with a distinctive title and text, and teacher B with a course link and a lesson link to them
- **WHEN** the student reads each lesson and teacher B previews each through both links (content-sharing R4, R5)
- **THEN** every response is 200 and its `lesson` holds "Hello" with only the visible item and "Notes" with `items` `[]`; no hidden id, title or text appears in any body

#### Scenario: student-content/R3-S7 A hidden item is not projected at all
- **GIVEN** an open lesson with a valid item and a hidden item whose stored payload its type cannot project, written directly to the database
- **WHEN** the student reads the lesson
- **THEN** the response is 200 with the valid item only

#### Scenario: student-content/R3-S8 The hint is sent in the lesson and in both share previews
- **GIVEN** an open English lesson and an open Russian lesson, each with an item with a hint (the Russian one in Cyrillic), an item without a hint and a teacher-only item with a distinctive hint, and teacher B with a course link and a lesson link to them
- **WHEN** the student reads each lesson and teacher B previews each through both links (content-sharing R4, R5)
- **THEN** every response is 200, the `hint` of each visible item is exactly the stored text or null, and the distinctive hint of the teacher-only item appears in no body

#### Scenario: student-content/R3-S9 The attempt limit is sent in the lesson and in both share previews
- **GIVEN** an open English lesson and an open Russian lesson, each with an item with `maxAttempts` (2 and 10), an item without a limit and a teacher-only item with a limit, and teacher B with a course link and a lesson link to them
- **WHEN** the student reads each lesson and teacher B previews each through both links
- **THEN** every visible item has `maxAttempts` equal to the stored number or null, and no body holds the teacher-only item

#### Scenario: student-content/R3-S10 A hidden part is left out of the lesson and of both share previews, title included
- **GIVEN** an open English lesson with a visible part "Hello" and a hidden part with a distinctive title and items, an open Russian lesson whose parts are all hidden, and teacher B with a course link and a lesson link to them
- **WHEN** the student reads each lesson and teacher B previews each through both links (content-sharing R4, R5)
- **THEN** every response is 200; the English `lesson` holds only "Hello", the Russian one has `parts` `[]`; no id, title or text of a hidden part or its items appears in any body

### Requirement: R4 A student reads only what is open for them
The same endpoint SHALL return 404 `NOT_FOUND` with no `errors` property and a `Cache-Control` containing `no-store` for every lesson that is not open for the logged-in student (closed, unassigned, foreign, of another course, unknown or malformed id, removed student, deactivated teacher), without any name or title of the hidden content. A teacher or admin gets 403 `FORBIDDEN` and no session gets 401 `UNAUTHENTICATED`, both before the 404.

#### Scenario: student-content/R4-S1 A lesson is closed by default and closed lessons are not found
- **GIVEN** a logged-in student "Anna" and a student "Борис" of the same teacher A, both assigned to the course "English B1" with the lessons "Greetings" and "Food", and "Greetings" open for "Anna" only
- **WHEN** "Anna" reads "Food", "Борис" reads "Greetings", and "Anna" reads "Greetings"
- **THEN** the first two responses are 404 `NOT_FOUND` with no `errors` property and with a `Cache-Control` containing `no-store`, neither contains "Greetings" or "Food", and the third is 200

#### Scenario: student-content/R4-S2 Closing a lesson makes the next read not found
- **GIVEN** a logged-in student with a lesson open for them, and the teacher's lesson-access endpoints
- **WHEN** the student reads the lesson, the teacher closes it, the student reads it again, the teacher opens it again, and the student reads it a third time
- **THEN** the first and the third responses are 200 and the second is 404 `NOT_FOUND` with no `errors` property, with a `Cache-Control` containing `no-store` and none of the lesson's titles in the body

#### Scenario: student-content/R4-S3 A lesson of a course the student is not assigned to is not found
- **GIVEN** teacher A with the courses "English B1" (lesson "Greetings") and "Maths" (lesson "Algebra") and the students "Anna" (assigned to "Maths" only, with "Algebra" open), "Вера" (assigned to no course) and "Дина" (assigned to "English B1" with "Greetings" open)
- **WHEN** "Anna" reads "Greetings" in "English B1"; "Вера" reads "Greetings" in "English B1"; "Дина" reads "Algebra" in "English B1"; and "Дина" reads "Algebra" in "Maths"
- **THEN** all four responses are 404 `NOT_FOUND` with no `errors` property, and none contains "Greetings", "Algebra", "English B1" or "Maths"

#### Scenario: student-content/R4-S4 Another teacher's data is not found at any level
- **GIVEN** teacher A with the student "Anna" assigned to the course "English B1" with the lesson "Greetings" open (a part "Hello" with an item "Rule"), and teacher B with a student "Борис" assigned to the course "Грамматика" with the lesson "Глагол" open (a part "Формы" with an item "Спряжение")
- **WHEN** "Anna" reads "Глагол" in "Грамматика"; "Anna" reads "Greetings" in "Грамматика"; "Anna" reads "Глагол" in "English B1"; "Борис" reads "Greetings" in "English B1"; and "Anna" reads "Greetings" in "English B1"
- **THEN** the first four responses are 404 `NOT_FOUND` with no `errors` property, and none contains "Глагол", "Грамматика", "Формы", "Спряжение", "Greetings", "Hello" or "Rule"; and the last is 200 and contains only teacher A's part "Hello" and item "Rule", nothing of teacher B's

#### Scenario: student-content/R4-S5 Unknown and malformed ids are not found
- **GIVEN** a logged-in student with a lesson open for them in an assigned course
- **WHEN** the student reads that lesson in an unknown course id, in the course id "not-a-uuid", reads an unknown lesson id in the assigned course, and the lesson id "not-a-uuid"
- **THEN** all four responses are 404 `NOT_FOUND` with no `errors` property and none contains a title of the course or the lesson

#### Scenario: student-content/R4-S6 A removed student and a student of a deactivated teacher get not found
- **GIVEN** teacher A with two students "Anna" and "Борис" assigned to a course with a lesson open for both, and teacher B with a student "Вера" assigned to a course with a lesson open for her
- **WHEN** teacher A removes "Борис" as a student, the admin deactivates teacher B, and then "Борис" reads teacher A's lesson, "Вера" reads teacher B's lesson, and "Anna" reads teacher A's lesson
- **THEN** the responses for "Борис" and "Вера" are 404 `NOT_FOUND` with no `errors` property and contain no title of the lesson or the course, and the response for "Anna" is 200

#### Scenario: student-content/R4-S7 Only active students read, and a role or session error comes before a malformed id
- **GIVEN** a course with an open lesson for an assigned student, a logged-in teacher A, a logged-in admin, a client with no session, and a second logged-in student of the same course with the lesson open whose account is then set inactive directly in the database
- **WHEN** teacher A, the admin and the client each read the lesson, then each reads the lesson "not-a-uuid" in the course "not-a-uuid", and that second student reads the still-open lesson with the old session
- **THEN** the teacher's and the admin's responses are 403 `FORBIDDEN`, the client's responses are 401 `UNAUTHENTICATED`, in both calls, none is a 404, and the second student's response is 401 `UNAUTHENTICATED`

#### Scenario: student-content/R4-S8 A read in parallel with a close gives the whole lesson or not found
- **GIVEN** a logged-in student with a lesson open for them with 3 parts of 5 items each, and the teacher logged in
- **WHEN** the student reads the lesson several times in parallel with the teacher closing it
- **THEN** every read is either 200 with all 3 parts and all 15 items or 404 `NOT_FOUND`, none is a 500 or a partial lesson, and a read after the close is 404
