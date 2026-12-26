# parts Specification

## Purpose
Defines parts: the ordered sections of a lesson that hold its content, which a
teacher creates, lists, renames, moves and deletes. A teacher can also hide a part,
and show one or all hidden parts of a lesson: a hidden part and everything in it is
kept from students and share visitors, and nothing of it is lost.

## Requirements

### Requirement: R1 A teacher creates a part in a lesson
`POST /api/teacher/courses/{courseId}/lessons/{lessonId}/parts` with `{title}` SHALL add a part at the end of the caller's lesson: 201 `{id, title, position, hidden, createdAt, updatedAt}`, `hidden` false. The title follows courses R1, not unique. A 21st part is 409 `PART_LIMIT_REACHED`; a foreign, unknown or malformed course or lesson 404. Order: CSRF and role (403), deactivated (401), malformed id (404), input (400), unknown or foreign id (404), limit (409).

#### Scenario: parts/R1-S1 Create an English part
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with the lesson "Present Simple"
- **WHEN** teacher A creates a part in it with the title "Warm-up"
- **THEN** the response is 201 with a new `id`, the title "Warm-up", `position` 1, a `createdAt` time an `updatedAt` equal to `createdAt` and `hidden` false, exactly these properties and no `lessonId`, `courseId` or `teacherId`, and the part is stored owned by teacher A in that lesson at position 1

#### Scenario: parts/R1-S2 Create a Russian part
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target) with the lesson "Падежи"
- **WHEN** teacher A creates a part in it with the title "Разминка: именительный, родительный?"
- **THEN** the response is 201 with exactly that title and `position` 1, and the stored part has the same title

#### Scenario: parts/R1-S3 Parts are added at the end, per lesson
- **GIVEN** a logged-in teacher A with a course with the lessons "Grammar" and "Reading", where "Grammar" already has the parts "One" and "Two" created at a time T, and the clock advanced by one hour
- **WHEN** teacher A creates the part "Three" in "Grammar" and the part "First" in "Reading"
- **THEN** the responses are 201 with `position` 3 and `position` 1, "Grammar" has the positions 1, 2, 3 without gaps, the parts "One" and "Two" keep their positions 1 and 2 and their `updatedAt` T, and the `updatedAt` of the course and of both lessons is unchanged

#### Scenario: parts/R1-S4 The title is normalised
- **GIVEN** a logged-in teacher A with a lesson
- **WHEN** teacher A creates a part with the title "  Грамматика&#8203;  " (the text `&#8203;` stands for a zero-width space, U+200B, written before the two trailing spaces)
- **THEN** the response is 201 with the title "Грамматика", and the stored part has the same title

#### Scenario: parts/R1-S5 A title must have 1-200 characters and a letter or digit
- **GIVEN** a logged-in teacher A with a lesson
- **WHEN** teacher A creates parts with each title "   ", 201 Cyrillic letters ("Я"), "!!!", and 200 Cyrillic letters ("Я"), with the body `{}` and the body `{"title": null}`, and with the bodies `{"title":` and no body
- **THEN** the first, the fifth and the sixth responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "title", code: "REQUIRED"}]`, the second is `[{field: "title", code: "TOO_LONG"}]`, the third is `[{field: "title", code: "INVALID_FORMAT"}]`, the fourth is 201, the seventh and the eighth are 400 with code `MALFORMED_REQUEST` and no `errors` property, and the lesson has exactly one part

#### Scenario: parts/R1-S6 Wrong JSON types and a number or a boolean are rejected
- **GIVEN** a logged-in teacher A with a lesson
- **WHEN** teacher A creates a part with the title `["Grammar"]`, then with the title `123`, then with the title `true`
- **THEN** every response is 400 with code `VALIDATION_FAILED` and `errors` exactly the array `[{field: "title", code: "INVALID_TYPE"}]`, no body has a `rejectedValue`, and the lesson has no part

#### Scenario: parts/R1-S7 Titles are not unique
- **GIVEN** a logged-in teacher A with the lessons "Grammar" and "Reading", where "Grammar" has the part "Warm-up"
- **WHEN** teacher A creates the parts "Warm-up" and "WARM-UP" in "Grammar", and "Warm-up" in "Reading"
- **THEN** all three responses are 201, and "Grammar" has three parts at the positions 1, 2, 3

#### Scenario: parts/R1-S8 At most 20 parts per lesson
- **GIVEN** a logged-in teacher A with a lesson "Full" with 20 parts and a lesson "Other" with 19 parts
- **WHEN** teacher A creates the part "Part 21" in "Full", then a part with a blank title in "Full", and then the part "Part 20" in "Other"
- **THEN** the first response is 409 with code `PART_LIMIT_REACHED` and no `errors` property, the second is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "title", code: "REQUIRED"}]`, the third is 201 with `position` 20, "Full" has 20 parts and "Other" has 20 parts

#### Scenario: parts/R1-S9 Parallel requests keep positions distinct and the limit (the teacher, course and lesson row locks serialise them)
- **GIVEN** a logged-in teacher A with a lesson with 17 parts
- **WHEN** teacher A sends 6 create requests at the same time with the titles "New 1" to "New 6"
- **THEN** exactly 3 responses are 201 with the distinct positions 18, 19 and 20, the other 3 are 409 `PART_LIMIT_REACHED`, and the lesson has exactly 20 parts with the positions 1 to 20 without gaps

#### Scenario: parts/R1-S10 Another teacher's, unknown, malformed and wrong-course ids are not found
- **GIVEN** teacher A logged in with the courses "English B1" and "Maths" and the lesson "Fractions" in "Maths", and a course "Грамматика" of teacher B with a lesson "Падежи" that has 20 parts
- **WHEN** teacher A creates a part with the title "Intruder" in teacher B's lesson (under teacher B's course, and under "English B1"), in a lesson with an unknown id, in the lesson "not-a-uuid", in "Fractions" under "English B1", in "Fractions" under teacher B's course, and in "Fractions" under the course "not-a-uuid" and under an unknown course id
- **THEN** all responses are 404 with code `NOT_FOUND` and no `errors` property (so ownership is checked before the limit), none contains "Грамматика" or "Падежи", teacher B's lesson still has exactly 20 parts, and "Fractions" has no part

#### Scenario: parts/R1-S11 Only active teachers create parts
- **GIVEN** a lesson of teacher A, a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client each create a part in the lesson with the title "Part", and teacher B does so without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's responses are 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, and the lesson has no part

#### Scenario: parts/R1-S12 Checks run in a fixed order
- **GIVEN** teacher A logged in with a lesson, a lesson "Падежи" of teacher B, a logged-in admin, and a logged-in teacher A2 who is then deactivated
- **WHEN** teacher A creates a part with a blank title in the lesson "not-a-uuid", then a part with a blank title in teacher B's lesson, then a part with a blank title in the lesson of a course "not-a-uuid"; and the admin and the deactivated teacher A2 each create a part with a blank title in the lesson "not-a-uuid" of the course "not-a-uuid"
- **THEN** teacher A's first response is 404 with code `NOT_FOUND` and no `errors` property, the second is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "title", code: "REQUIRED"}]` and does not contain "Падежи", the third is 404 with code `NOT_FOUND`, the admin's response is 403 with code `FORBIDDEN` and the deactivated teacher's is 401 with code `UNAUTHENTICATED` (neither is 404 or 400), and teacher B's lesson has no new part

#### Scenario: parts/R1-S13 Creating parts while the lesson is deleted
- **GIVEN** a logged-in teacher A with a lesson with 5 parts
- **WHEN** 1 request deleting the lesson and 4 requests creating a part in it are sent at the same time (`support.Parallel.run`)
- **THEN** the delete response is 204, each create response is 201 or 404 and none is 500, the lesson is not stored, and no part row references it

#### Scenario: parts/R1-S14 A title with an unpaired surrogate is rejected
- **GIVEN** a logged-in teacher A with a lesson
- **WHEN** teacher A creates a part with the title "a\uD800b" (an unpaired high surrogate between two letters, sent as the JSON escape), then a part with the title "a\uDC00b" (an unpaired low surrogate)
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "title", code: "INVALID_FORMAT"}]`, no body has a `rejectedValue`, and the lesson has no part (rejected at JSON parsing by the existing NUL/surrogate rule, so items R1-S18 and the course and lesson titles follow it)

#### Scenario: parts/R1-S15 A hidden flag in the body does not hide a new part
- **GIVEN** a logged-in teacher A with a lesson
- **WHEN** teacher A creates a part with the body `{"title": "Разминка", "hidden": true}`
- **THEN** the response is 201 with `hidden` false, and the stored part is not hidden

### Requirement: R2 A teacher lists the parts of a lesson
`GET /api/teacher/courses/{courseId}/lessons/{lessonId}/parts` SHALL return 200 with the parts of the caller's lesson only, as an unpaginated JSON array ordered by `position`, each with the fields R1 returns, hidden parts included. No parts gives an empty array; a foreign, unknown or malformed course or lesson, or a lesson of another course of the caller, gives 404 `NOT_FOUND`. Checks run in order as R1, without the input and limit steps.

#### Scenario: parts/R2-S1 Parts are listed by position
- **GIVEN** a logged-in teacher A with a lesson with the parts "Разминка" at position 2, "Grammar" at position 3 and "Warm-up" at position 1, inserted in that order
- **WHEN** teacher A lists the parts of the lesson
- **THEN** the response is 200 with the titles "Warm-up", "Разминка", "Grammar" in that order, with the positions 1, 2, 3

#### Scenario: parts/R2-S2 A list item has the part fields
- **GIVEN** a logged-in teacher A with a lesson with the part "Разминка" created at one time
- **WHEN** teacher A lists the parts of the lesson
- **THEN** the item has exactly the properties `id`, `title`, `position`, `hidden`, `createdAt` and `updatedAt`, with the title "Разминка", `position` 1, `hidden` false, and `updatedAt` equal to `createdAt`

#### Scenario: parts/R2-S3 A lesson without parts gives an empty list
- **GIVEN** a logged-in teacher A with a lesson with no parts and another lesson with one part
- **WHEN** teacher A lists the parts of the first lesson
- **THEN** the response is 200 with an empty array

#### Scenario: parts/R2-S4 The list shows only that lesson's parts
- **GIVEN** a logged-in teacher A with the lessons "Grammar" with the part "Warm-up" and "Reading" with the part "Text", and a teacher B with a lesson with the part "Warm-up"
- **WHEN** teacher A lists the parts of "Grammar"
- **THEN** the response is 200 with exactly one item, the part "Warm-up" of "Grammar"

#### Scenario: parts/R2-S5 Another teacher's, unknown, malformed and wrong-course ids are not found
- **GIVEN** teacher A logged in with the courses "English B1" and "Maths" and the lesson "Fractions" in "Maths", and a course "Грамматика" of teacher B with the lesson "Падежи" that has the part "Разминка"
- **WHEN** teacher A lists the parts of teacher B's lesson (under teacher B's course, and under "English B1"), of a lesson with an unknown id, of the lesson "not-a-uuid", of "Fractions" under "English B1", of "Fractions" under teacher B's course, and of "Fractions" under the course "not-a-uuid" and under an unknown course id
- **THEN** all responses are 404 with code `NOT_FOUND` and no `errors` property, and none contains "Грамматика", "Падежи" or "Разминка"

#### Scenario: parts/R2-S6 Only active teachers list parts
- **GIVEN** a lesson of teacher A with a part, a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, and a client with a CSRF cookie and no session
- **WHEN** each of them lists the parts of the lesson
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, and the deactivated teacher's and the client's responses are 401 with code `UNAUTHENTICATED`

#### Scenario: parts/R2-S7 Checks run in a fixed order
- **GIVEN** a logged-in admin, and a logged-in teacher A who is then deactivated
- **WHEN** the admin and teacher A each list the parts of the lesson "not-a-uuid" in the course "not-a-uuid"
- **THEN** the admin's response is 403 with code `FORBIDDEN` and teacher A's is 401 with code `UNAUTHENTICATED`, neither is a 404

#### Scenario: parts/R2-S8 Hidden parts are listed and marked
- **GIVEN** a logged-in teacher A with a lesson with the parts "Warm-up", "Разминка" (hidden) and "Grammar"
- **WHEN** teacher A lists the parts of the lesson
- **THEN** the response is 200 with all three parts in position order, `hidden` true for "Разминка" and false for the other two

### Requirement: R3 A teacher renames a part
`PATCH /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}` with `{title}` SHALL rename a part of the caller's lesson and return 200 with `{id, title, position, hidden, createdAt, updatedAt}`. The title follows R1. Only that part's title and `updatedAt` change; `hidden` stays. A foreign, unknown or misplaced id gives 404 `NOT_FOUND`. Checks run in order: CSRF and role (403), deactivated (401), malformed id (404), input (400), unknown or foreign id (404).

#### Scenario: parts/R3-S1 Rename an English part, also to the same title, titles are not unique
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with the lesson "Present Simple" that has the parts "One", "Two" and "Three" created at a time T, and the clock advanced by one hour
- **WHEN** teacher A renames the part "Two" to "Warm-up", then advances the clock by one more hour and renames it to "Warm-up" again, and then renames the part "Three" to "Warm-up"
- **THEN** the first response is 200 with the same `id`, the title "Warm-up", `position` 2, `createdAt` T and `updatedAt` T plus one hour, exactly the properties `id`, `title`, `position`, `hidden` (false), `createdAt` and `updatedAt`, the second is 200 with `updatedAt` T plus two hours, the third is 200 with the title "Warm-up" and `position` 3, the lesson has two parts titled "Warm-up" at the positions 2 and 3, the part "One" keeps its title, position and `updatedAt` T, and the `updatedAt` of the lesson and of the course is unchanged

#### Scenario: parts/R3-S2 Rename a Russian part, the title is normalised
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target) with the lesson "Падежи" that has the part "Разминка"
- **WHEN** teacher A renames the part to "  Склонение имён&#8203;  " (the text `&#8203;` stands for a zero-width space, U+200B, written before the two trailing spaces)
- **THEN** the response is 200 with the title "Склонение имён", and the stored part has the same title

#### Scenario: parts/R3-S3 A title must have 1-200 characters and a letter or digit, wrong types are rejected
- **GIVEN** a logged-in teacher A with a lesson with the part "Разминка"
- **WHEN** teacher A renames it to each title "   ", 201 Cyrillic letters ("Я"), "!!!" and 200 Cyrillic letters ("Я"), with the body `{}` and the body `{"title": null}`, with the bodies `{"title":` and no body, and with the title `["Grammar"]`, then `123`, then `true`
- **THEN** the first, the fifth and the sixth responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "title", code: "REQUIRED"}]`, the second is `[{field: "title", code: "TOO_LONG"}]`, the third is `[{field: "title", code: "INVALID_FORMAT"}]`, the fourth is 200, the seventh and the eighth are 400 with code `MALFORMED_REQUEST` and no `errors` property, the ninth to the eleventh are 400 with `errors` exactly `[{field: "title", code: "INVALID_TYPE"}]` and no `rejectedValue`, and the stored title is the 200-letter title

#### Scenario: parts/R3-S4 Another teacher's, unknown, malformed and misplaced ids are not found
- **GIVEN** teacher A logged in with the courses "English B1" and "Maths", the lessons "Fractions" and "Decimals" in "Maths" with the parts "Halves" in "Fractions" and "Tenths" in "Decimals", and a course "Грамматика" of teacher B with the lesson "Падежи" that has the part "Разминка"
- **WHEN** teacher A renames, each time to "Changed": (1) teacher B's part under teacher B's course and lesson, (2) teacher B's part under "English B1" and teacher B's lesson, (3) teacher B's part under teacher A's own course "Maths" and lesson "Fractions", (4) teacher A's own part "Halves" under teacher B's course and lesson, (5) a part with an unknown id under "Maths" and "Fractions", (6) the part id "not-a-uuid" under "Maths" and "Fractions", (7) "Tenths" under "Maths" and "Fractions", (8) "Halves" under "English B1" and "Fractions", (9) "Halves" under "Maths" and the lesson "not-a-uuid", (10) "Halves" under "Maths" and an unknown lesson id, (11) "Halves" under the course "not-a-uuid", (12) "Halves" under an unknown course id
- **THEN** all responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Грамматика", "Падежи" or "Разминка", and the titles and `updatedAt` of "Halves", "Tenths" and "Разминка" are unchanged

#### Scenario: parts/R3-S5 Only active teachers rename parts
- **GIVEN** a lesson of teacher A with the part "Part", a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client each rename the part to "Changed", and teacher B does so without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's responses are 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, and the part is still titled "Part"

#### Scenario: parts/R3-S6 Checks run in a fixed order
- **GIVEN** teacher A logged in with a course C with a lesson L that has the part P, a course "Грамматика" of teacher B with the lesson "Падежи" that has the part "Разминка", a logged-in admin, and a logged-in teacher A2 who is then deactivated
- **WHEN** teacher A renames with a blank title (1) the part "not-a-uuid" under C and L, (2) teacher B's part "Разминка" under teacher B's course and lesson, (3) a part with an unknown id under C and L, and (4) P under C and the lesson "not-a-uuid"; and the admin and the deactivated teacher A2 each rename the part "not-a-uuid" with a blank title in the lesson "not-a-uuid" of the course "not-a-uuid"
- **THEN** teacher A's first response is 404 with code `NOT_FOUND` and no `errors` property, the second and the third are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "title", code: "REQUIRED"}]` and do not contain "Падежи" or "Разминка", the fourth is 404 with code `NOT_FOUND`, the admin's response is 403 with code `FORBIDDEN` and the deactivated teacher's is 401 with code `UNAUTHENTICATED` (neither is 404 or 400), and teacher B's part is unchanged

### Requirement: R4 A teacher moves a part to a position
`PATCH /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/position` with `{position}` SHALL move the part there and return 200 with the moved part as in R3. `position` is a required JSON integer, clamped to 1..count (any integer within the JSON number-length limit); floats and strings are rejected. Parts in between shift by one; only the moved part's `updatedAt` is set, also on a same-position move. Errors and checks as R3.

#### Scenario: parts/R4-S1 Move a part down and up
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru") with the lessons "Падежи" and "Роды", each with four parts at the positions 1 to 4, where "Падежи" has the parts "Один", "Два", "Три" and "Четыре", all created at a time T, a teacher B with a lesson with four parts at the positions 1 to 4 created at T, and the clock advanced by one hour
- **WHEN** teacher A moves "Один" to position 3, then advances the clock by one more hour and moves "Четыре" to position 1
- **THEN** the first response is 200 with the title "Один", `position` 3 and `updatedAt` T plus one hour, the second is 200 with the title "Четыре", `position` 1 and `updatedAt` T plus two hours, the final order of "Падежи" is "Четыре", "Два", "Три", "Один" at the positions 1, 2, 3, 4, the shifted parts "Два" and "Три" have `updatedAt` T, "Один" keeps `updatedAt` T plus one hour, the order and the `updatedAt` of the parts of "Роды" and of teacher B's lesson are unchanged, and the `updatedAt` of the lessons and of the course is unchanged

#### Scenario: parts/R4-S2 Moving to the same position bumps updatedAt
- **GIVEN** a logged-in teacher A with the course "English B1" with a lesson with the parts "One", "Two" and "Three" created at a time T, and the clock advanced by one hour
- **WHEN** teacher A moves "Two" to position 2
- **THEN** the response is 200 with `position` 2 and `updatedAt` T plus one hour, the order is unchanged, "One" and "Three" have `updatedAt` T, and the `updatedAt` of the lesson and of the course is unchanged

#### Scenario: parts/R4-S3 Any integer is clamped to the lesson range
- **GIVEN** a logged-in teacher A with a lesson "Main" with the parts "A", "B", "C" at the positions 1, 2, 3, a lesson "Single" with the one part "Only" at position 1, a lesson "Sibling" with four parts at the positions 1 to 4, and a teacher B with a lesson with four parts at the positions 1 to 4, all created at a time T, and the clock advanced by one hour
- **WHEN** teacher A moves "A" to position 99999999999999999999, then moves "A" to position -5, then moves "C" to position 0, then moves "C" to position 4, and moves "Only" to position 7, then to 0, then to -3
- **THEN** the first four responses are 200 with the positions 3, 1, 1 and 3, the final order of "Main" is "A", "B", "C" without gaps, the last three responses are 200 with `position` 1, "Single" has exactly one part at position 1, and the order and `updatedAt` T of the parts of "Sibling" and of teacher B's lesson are unchanged

#### Scenario: parts/R4-S4 The position must be an integer
- **GIVEN** a logged-in teacher A with a lesson with the parts "A" and "B"
- **WHEN** teacher A moves "A" with the body `{}`, with `{"position": null}`, with the position `"2"`, with the position `""`, with `{"position": {"n": 2}}`, with the positions `1.5`, `2.0` and `1e2`, with the position `true`, and with the bodies `{"position":` and no body
- **THEN** the first and the second responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "position", code: "REQUIRED"}]`, the third to the ninth are 400 with `errors` exactly `[{field: "position", code: "INVALID_TYPE"}]`, the tenth and the eleventh are 400 with code `MALFORMED_REQUEST` and no `errors` property, and the order is still "A", "B"

#### Scenario: parts/R4-S5 Another teacher's, unknown, malformed and misplaced ids are not found
- **GIVEN** teacher A logged in with the courses "English B1" and "Maths", the lessons "Fractions" and "Decimals" in "Maths" with the parts "Halves", "Quarters" in "Fractions" and "Tenths" in "Decimals", and a course "Грамматика" of teacher B with the lesson "Падежи" that has the part "Разминка"
- **WHEN** teacher A moves each to position 1: (1) teacher B's part under teacher B's course and lesson, (2) teacher B's part under "English B1" and teacher B's lesson, (3) teacher B's part under teacher A's own course "Maths" and lesson "Fractions", (4) teacher A's own part "Halves" under teacher B's course and lesson, (5) a part with an unknown id under "Maths" and "Fractions", (6) the part id "not-a-uuid" under "Maths" and "Fractions", (7) "Tenths" under "Maths" and "Fractions", (8) "Halves" under "English B1" and "Fractions", (9) "Halves" under "Maths" and the lesson "not-a-uuid", (10) "Halves" under "Maths" and an unknown lesson id, (11) "Halves" under the course "not-a-uuid", (12) "Halves" under an unknown course id
- **THEN** all responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Грамматика", "Падежи" or "Разминка", and the orders and `updatedAt` of all three lessons are unchanged

#### Scenario: parts/R4-S6 Only active teachers move parts
- **GIVEN** a lesson of teacher A with the parts "One" and "Two", a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client each move "Two" to position 1, and teacher B does so without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's responses are 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, and the order is still "One", "Two"

#### Scenario: parts/R4-S7 Checks run in a fixed order
- **GIVEN** teacher A logged in with a course C with a lesson L that has the part P, a course "Грамматика" of teacher B with the lesson "Падежи" that has the part "Разминка", a logged-in admin, and a logged-in teacher A2 who is then deactivated
- **WHEN** teacher A sends the body `{}` for (1) the part "not-a-uuid" under C and L, (2) teacher B's part "Разминка" under teacher B's course and lesson, (3) a part with an unknown id under C and L, and (4) P under C and the lesson "not-a-uuid"; and the admin and the deactivated teacher A2 each move the part "not-a-uuid" to position 1 under the lesson "not-a-uuid" of the course "not-a-uuid"
- **THEN** teacher A's first response is 404 with code `NOT_FOUND` and no `errors` property, the second and the third are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "position", code: "REQUIRED"}]` and do not contain "Падежи" or "Разминка", the fourth is 404 with code `NOT_FOUND`, the admin's response is 403 with code `FORBIDDEN` and the deactivated teacher's is 401 with code `UNAUTHENTICATED` (neither is 404 or 400), and teacher B's part is unchanged

#### Scenario: parts/R4-S8 Parallel moves keep positions distinct (the teacher, course and lesson row locks serialise them)
- **GIVEN** a logged-in teacher A with a lesson with 10 parts at the positions 1 to 10, whose ids are read in GIVEN
- **WHEN** teacher A sends 10 move requests at the same time, each moving a different part, addressed by its id, to position 5, 1, 10, 3, 7, 2, 9, 4, 8 or 6
- **THEN** every response is 200, and the lesson has exactly 10 parts with the positions 1 to 10 without gaps and without duplicates

### Requirement: R5 A teacher deletes a part
`DELETE /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}` SHALL delete the part of the caller's lesson and return 204 with no body. Parts after it move up by one and keep their `updatedAt`, so positions stay 1..count; the `updatedAt` of the lesson and of the course do not change. A second delete gives 404, and a deletion frees a slot under the R1 limit. Not found cases and the order of checks are as R3, without the input step.

#### Scenario: parts/R5-S1 Delete a Russian part in the middle
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target) with the lessons "Падежи" and "Роды", each with four parts at the positions 1 to 4, where "Падежи" has the parts "Один", "Два", "Три" and "Четыре", a teacher B with a lesson with four parts at the positions 1 to 4, all created at a time T, and the clock advanced by one hour
- **WHEN** teacher A deletes "Два"
- **THEN** the response is 204 with an empty body, "Два" is no longer stored, the list of "Падежи" shows "Один", "Три", "Четыре" at the positions 1, 2, 3, all with `updatedAt` T, the order and `updatedAt` of the parts of "Роды" and of teacher B's lesson are unchanged, and the `updatedAt` of the lessons and of the course is unchanged

#### Scenario: parts/R5-S2 A second delete is not found, and a slot is freed
- **GIVEN** a logged-in teacher A with the course "English B1" with a lesson with 20 parts, where the id of the part at position 10 is read in GIVEN
- **WHEN** teacher A deletes that part by its id, deletes it again by the same id, and then creates the part "Part 21" in the lesson
- **THEN** the first response is 204, the second is 404 with code `NOT_FOUND` and no `errors` property, the third is 201 with `position` 20, and the lesson has 20 parts with the positions 1 to 20 without gaps

#### Scenario: parts/R5-S3 Another teacher's, unknown, malformed and misplaced ids are not found
- **GIVEN** teacher A logged in with the courses "English B1" and "Maths", the lessons "Fractions" and "Decimals" in "Maths" with the parts "Halves" in "Fractions" and "Tenths" in "Decimals", and a course "Грамматика" of teacher B with the lesson "Падежи" that has the part "Разминка"
- **WHEN** teacher A deletes: (1) teacher B's part under teacher B's course and lesson, (2) teacher B's part under "English B1" and teacher B's lesson, (3) teacher B's part under teacher A's own course "Maths" and lesson "Fractions", (4) teacher A's own part "Halves" under teacher B's course and lesson, (5) a part with an unknown id under "Maths" and "Fractions", (6) the part id "not-a-uuid" under "Maths" and "Fractions", (7) "Tenths" under "Maths" and "Fractions", (8) "Halves" under "English B1" and "Fractions", (9) "Halves" under "Maths" and the lesson "not-a-uuid", (10) "Halves" under "Maths" and an unknown lesson id, (11) "Halves" under the course "not-a-uuid", (12) "Halves" under an unknown course id
- **THEN** all responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Грамматика", "Падежи" or "Разминка", and all three parts are still stored

#### Scenario: parts/R5-S4 Only active teachers delete parts
- **GIVEN** a lesson of teacher A with a part, a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client each delete the part, and teacher B does so without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's responses are 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, and the part is still stored

#### Scenario: parts/R5-S5 Checks run in a fixed order
- **GIVEN** a logged-in admin, and a logged-in teacher A who is then deactivated
- **WHEN** the admin and teacher A each delete the part "not-a-uuid" in the lesson "not-a-uuid" of the course "not-a-uuid"
- **THEN** the admin's response is 403 with code `FORBIDDEN` and teacher A's is 401 with code `UNAUTHENTICATED`, neither is a 404

#### Scenario: parts/R5-S6 Parallel deletes and moves end with positions dense and no error
- **GIVEN** a logged-in teacher A with a lesson with 10 parts at the positions 1 to 10, whose ids are read in GIVEN
- **WHEN** teacher A sends at the same time 3 delete requests for the parts that were at the positions 2, 5 and 8, and 4 move requests for the parts that were at the positions 1, 3, 6 and 10, each to position 1, all addressed by id
- **THEN** none of the responses is 500, the delete responses are 204 and the move responses are 200, and the lesson ends with exactly 7 parts with the positions 1 to 7 without gaps and without duplicates

#### Scenario: parts/R5-S7 Parallel deletes and creates end within the limit, with positions dense and no error
- **GIVEN** a logged-in teacher A with a lesson with 20 parts, whose ids are read in GIVEN
- **WHEN** teacher A sends at the same time 3 delete requests for the parts that were at the positions 2, 9 and 15, addressed by id, and 5 create requests with the titles "New 1" to "New 5"
- **THEN** none of the responses is 500, the delete responses are 204, each create response is 201 or 409 `PART_LIMIT_REACHED`, the lesson ends with at most 20 parts, and its positions are 1 to the number of its parts without gaps and without duplicates

### Requirement: R6 A teacher hides and shows a part
`PUT` and `DELETE /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/hidden` SHALL set and clear `hidden` of the caller's part and return 200 with the part as R2, also on a repeat, with `updatedAt` now. Setting it on a part with an item of a homework not yet completed is 409 `ITEM_IN_HOMEWORK` with no `errors`, and nothing changes. Follow and focus: `live-lesson` R7. Order: CSRF and role (403), deactivated (401), malformed id (404), unknown or mismatched id (404), homework (409).

#### Scenario: parts/R6-S1 Hide an English part, and hide it again
- **GIVEN** teacher A with a lesson of the course "English B1" (instruction "en", target "en") with the parts "Warm-up" and "Reading", "Reading" holding a plain item and a teacher-only item, all created at a time T, and the clock advanced by one hour
- **WHEN** teacher A sends `PUT` `.../parts/{partId}/hidden` for "Reading", advances the clock by one hour and sends it again
- **THEN** both responses are 200 with exactly the properties `id`, `title`, `position`, `hidden`, `createdAt` and `updatedAt`, `hidden` true, the title, position and `createdAt` unchanged, `updatedAt` T plus one hour and then T plus two hours; the items keep `teacherOnly`, `version` and `updatedAt`; "Warm-up", the lesson and the course are unchanged

#### Scenario: parts/R6-S2 Show a Russian part, also one that was never hidden
- **GIVEN** teacher A with a Russian lesson with the hidden part "Разминка" holding a teacher-only item and a plain item, and the visible part "Итоги", created at a time T, and the clock advanced by one hour
- **WHEN** teacher A sends `DELETE` `.../parts/{partId}/hidden` for each, and repeats the first
- **THEN** every response is 200 with `hidden` false and `updatedAt` T plus one hour, the Cyrillic titles are unchanged, and the teacher-only item is still teacher-only

#### Scenario: parts/R6-S3 No request body is used and the query is ignored
- **GIVEN** a part of teacher A that is not hidden
- **WHEN** teacher A sends the `PUT` with no body, with the body `{"hidden": false}`, with the body `{` as `text/plain` and with the query `?hidden=false`, and then the `DELETE` with the body `{"hidden": true}`
- **THEN** every `PUT` is 200 with `hidden` true and the `DELETE` is 200 with `hidden` false

#### Scenario: parts/R6-S4 A foreign, unknown, malformed or mismatched id is not found at every level
- **GIVEN** teacher A with two courses, lessons and parts of their own, and teacher B with a course "Грамматика", a lesson and a visible and a hidden part
- **WHEN** teacher A sends `PUT` and `DELETE` with, in turn, B's course, B's lesson and B's part among own ids, all three ids of B, an unknown id and `abc` at each level, and an own lesson or part under the wrong own parent; and teacher B sends both with A's ids
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and none of the other teacher's titles, and no part, live session or homework row changes

#### Scenario: parts/R6-S5 Only an active teacher hides or shows a part
- **GIVEN** a visible and a hidden part of teacher A, an admin, a student of teacher A, a client with a CSRF cookie and no session, and teacher A2 who is then deactivated
- **WHEN** each of them sends the `PUT` for the visible part and the `DELETE` for the hidden one, teacher A sends both without a CSRF token, and then teacher A sends both with it
- **THEN** the admin and the student get 403 `FORBIDDEN`, the calls without a token 403 `CSRF_INVALID`, the deactivated teacher and the visitor 401 `UNAUTHENTICATED`, the parts are unchanged after all of these, and the two last calls are 200

#### Scenario: parts/R6-S6 Checks run in a fixed order
- **GIVEN** a part of teacher A with an item in a homework with the status `new`, a student, and a deactivated teacher
- **WHEN** the `PUT` is sent by the student with a malformed id, by the deactivated teacher with a malformed id, by teacher A with a malformed id, by teacher A with an unknown part id, and by teacher A with the real ids
- **THEN** the responses are in turn 403, 401, 404, 404 and 409 `ITEM_IN_HOMEWORK`

#### Scenario: parts/R6-S7 A part with an item of a homework not yet completed cannot be hidden
- **GIVEN** teacher A with the students "Анна Иванова" and "Boris" and four parts of a Russian lesson, holding an item of a `new` homework, of an `on review` homework, of a `returned` homework of Boris and only of a `completed` homework, the first part followed by an active session
- **WHEN** teacher A sends the `PUT` for each, and then the `DELETE` for the first
- **THEN** the first three are 409 `ITEM_IN_HOMEWORK` with no `errors` property and change no part, homework row or live state and send no `state-changed`; the fourth is 200 with `hidden` true; the `DELETE` is 200

#### Scenario: parts/R6-S8 Hiding racing a homework create or an added item never leaves both
- **GIVEN** two runs each for a homework create and for adding an item to a `new` homework, with the test holding the teacher row of teacher A `FOR UPDATE`
- **WHEN** the hide `PUT` and the homework call are sent in both orders, each waiting behind the held row before the next is sent, and the row is released
- **THEN** with the hide first it is 200 and the homework call 409 `ITEM_TEACHER_ONLY` and stores no homework item; with the homework call first it succeeds and the `PUT` is 409 `ITEM_IN_HOMEWORK`; never an item of a hidden part in a homework not completed and never a 500

#### Scenario: parts/R6-S9 Hiding racing a delete is 200 or 404
- **GIVEN** a part of teacher A, in separate runs for deleting the part, its lesson and its course, with the test holding the teacher row `FOR UPDATE`
- **WHEN** the delete and the hide `PUT` are sent in both orders, each waiting behind the held row before the next is sent, and the row is released
- **THEN** with the delete first the `PUT` is 404 `NOT_FOUND`; with the `PUT` first it is 200 and the delete succeeds; never a 500

#### Scenario: parts/R6-S10 A teacher deactivated while the call waits is refused
- **GIVEN** the test holding teacher A's user row in its own transaction
- **WHEN** teacher A sends the hide `PUT`, the test waits until it waits on that row, deactivates teacher A and commits
- **THEN** the response is 401 `UNAUTHENTICATED` and the part is not hidden

#### Scenario: parts/R6-S11 Renaming and moving a hidden part keep it hidden
- **GIVEN** a lesson of teacher A with a hidden part "Разминка" and a visible part
- **WHEN** teacher A renames the hidden part with the body `{"title": "Warm-up", "hidden": false}` and then moves it to the other position
- **THEN** both responses are 200 with `hidden` true, and the stored part is still hidden

#### Scenario: parts/R6-S12 No title reaches the log
- **GIVEN** the log output captured, a Russian part with a distinctive title and a distinctive item, and another such part whose item is in an open homework
- **WHEN** teacher A hides and shows the first part and tries to hide the second
- **THEN** the responses are 200, 200 and 409, and the log holds none of the titles or item texts

### Requirement: R7 A teacher shows all hidden parts of a lesson
`POST /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/show-all`, with no body, SHALL clear `hidden` of every hidden part of the caller's lesson and return 200 with the parts as R2, also when none is hidden. Only the parts that were hidden get a new `updatedAt`; item flags do not change. Order: CSRF and role (403), deactivated (401), malformed id (404), unknown or foreign course or lesson (404).

#### Scenario: parts/R7-S1 Every hidden part of the lesson is shown, others are untouched
- **GIVEN** teacher A with an English lesson with the hidden parts "Page 1" (holding a teacher-only item) and "Page 2" and the visible part "Warm-up", another lesson with a hidden part, all created at a time T, and the clock advanced by one hour
- **WHEN** teacher A sends show-all for the lesson
- **THEN** the response is 200 with the three parts in position order, each with the R2 properties and `hidden` false; "Page 1" and "Page 2" have `updatedAt` T plus one hour and "Warm-up" T; the teacher-only item is still teacher-only; the part of the other lesson is still hidden; the lesson and the course are unchanged

#### Scenario: parts/R7-S2 A lesson with nothing hidden gives the same answer
- **GIVEN** a Russian lesson of teacher A with two visible parts and a lesson with no parts, created at a time T, and the clock advanced by one hour
- **WHEN** teacher A sends show-all for each, twice
- **THEN** every response is 200, with the two Cyrillic parts for the first lesson and `[]` for the second, and no `updatedAt` changes

#### Scenario: parts/R7-S3 A foreign, unknown, malformed or mismatched course or lesson is not found
- **GIVEN** teacher A with the courses "English B1" and "Maths" and a lesson of "Maths" with a hidden part, and teacher B with a course "Грамматика" and a lesson with a hidden part
- **WHEN** teacher A sends show-all for B's lesson under B's course and under an own course, for the own lesson under the other own course and under B's course, and with an unknown id and `abc` at each level
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and none of B's titles, and both parts are still hidden

#### Scenario: parts/R7-S4 Only an active teacher shows all parts
- **GIVEN** a lesson of teacher A with a hidden part, an admin, a student of teacher A, a client with a CSRF cookie and no session, and teacher A2 who is then deactivated
- **WHEN** each of them sends show-all, teacher A sends it without a CSRF token, and then teacher A sends it with one
- **THEN** the admin and the student get 403 `FORBIDDEN`, the call without a token 403 `CSRF_INVALID`, the deactivated teacher and the visitor 401 `UNAUTHENTICATED`, the part is still hidden after all of these, and the last call is 200

#### Scenario: parts/R7-S5 Checks run in a fixed order
- **GIVEN** a student and a deactivated teacher
- **WHEN** show-all with malformed ids is sent by the student, by the deactivated teacher and by teacher A, and then by teacher A with an unknown lesson id
- **THEN** the responses are in turn 403, 401, 404 and 404

#### Scenario: parts/R7-S6 Show-all racing a lesson delete or a deactivation
- **GIVEN** a lesson of teacher A with a hidden part and the test holding the teacher row `FOR UPDATE`
- **WHEN** in one run the lesson delete and show-all are sent in both orders; in another show-all is sent and, once it waits, teacher A is deactivated and the test commits
- **THEN** with the delete first show-all is 404, with show-all first it is 200 and the delete succeeds; after the deactivation it is 401 `UNAUTHENTICATED` and the part is still hidden; never a 500

#### Scenario: parts/R7-S7 No title reaches the log
- **GIVEN** the log output captured and a lesson with hidden parts with distinctive titles
- **WHEN** teacher A sends show-all
- **THEN** the response is 200 and the log holds none of the titles

### Requirement: R8 A hidden part is kept from students and share visitors
A hidden part and its items SHALL be treated as teacher-only items (`items` R9) wherever a student or share visitor reads, is told or acts, and in progress and group counts; the part and its title are not sent; a homework takes no item of it (409 `ITEM_TEACHER_ONLY`, `homework` R3). Teacher and admin reads of content and answers keep them; a teacher's answer entry of such an item has `teacherOnly` true, the item's own flag unchanged. Stored data is kept and shows again once the part is shown.

#### Scenario: parts/R8-S1 Answers of a hidden part are left out of the answers read and kept
- **GIVEN** a student of teacher A with an open English lesson and an open Russian lesson, answers to an item of a visible part and of a hidden part of the English one and to the only item of the Russian one, whose only part is hidden
- **WHEN** the student reads the answers of both lessons
- **THEN** the English read holds only the visible item's entry, the Russian read is 200 `[]` (not 404), and all answer rows are still stored

#### Scenario: parts/R8-S2 Progress does not count a hidden part, for the student and the teacher
- **GIVEN** an English lesson with an answered item in a visible part and a correct, a wrong and an unanswered item in a hidden part, and a Russian lesson whose only part is hidden
- **WHEN** the student and the teacher read the progress
- **THEN** both count only the visible item for the English lesson and give five zeros for the Russian lesson, both lessons still listed, and `total` sums them

#### Scenario: parts/R8-S3 An item of a hidden part cannot be answered or restarted
- **GIVEN** a student of teacher A with an open English lesson and an open Russian lesson, each with a hidden part with an answered gap-fill item
- **WHEN** the student submits to each, once with a valid body and once with `{`, restarts each, and submits to an unknown item id
- **THEN** every response is the identical 404 `NOT_FOUND`, and every answer row is unchanged

#### Scenario: parts/R8-S4 A lesson restart keeps the answers of a hidden part
- **GIVEN** a student with answers, one of them a voice answer with a file, to items without an attempt limit of a visible part and of a hidden part of an open Russian lesson
- **WHEN** the student restarts the lesson, and the teacher then shows the part and the student reads the answers
- **THEN** the restart is 204 and removes only the visible part's answer; the hidden part's rows, links and file are unchanged and its answers are read again

#### Scenario: parts/R8-S5 The teacher and the admin keep hidden parts, with the answer entry marked
- **GIVEN** a lesson of teacher A with a hidden part with a plain `image` item and a `free-text` item answered by a student, unchecked and in a `completed` homework, and an admin
- **WHEN** teacher A lists the parts and items, reads the file, the student's answers of the lesson, the homework, the unchecked list and translates a word of the item; the admin reads the lesson (`admin-content` R3)
- **THEN** every read is 200 and holds the part and its items; both answer entries have `teacherOnly` true, while each listed item keeps `teacherOnly` false; the admin part has no `hidden` property

#### Scenario: parts/R8-S6 A completed homework leaves a hidden part out
- **GIVEN** a student with a `completed` English homework with answered items of two parts, one part then hidden, and a `completed` Russian homework whose only item's part is then hidden
- **WHEN** the student lists their homework and reads both
- **THEN** the English one has `itemCount` 1, `answeredCount` 1 and only the visible item; the Russian one is listed and readable with `itemCount` 0, `answeredCount` 0 and `items` `[]`; no id or title of a hidden item appears

#### Scenario: parts/R8-S7 A homework takes no item of a hidden part
- **GIVEN** a student of teacher A, an open Russian lesson with a visible answerable item, a hidden part with an answerable and a theory item, and a `new` homework
- **WHEN** teacher A creates a homework with the visible item and the hidden answerable one, one with the theory item alone, and adds the hidden answerable item to the homework
- **THEN** all three are 409 `ITEM_TEACHER_ONLY` (the theory item too, before `ITEM_NOT_ANSWERABLE`), and nothing is stored or changed

#### Scenario: parts/R8-S8 Group results leave a hidden part out
- **GIVEN** a group whose members answered items of a visible and of a hidden part of an English lesson
- **WHEN** teacher A reads the results and the member list of the lesson for the group, then shows the part and reads them again
- **THEN** the first reads hold and count only the visible part's items; after the show they include the hidden part's items and answers

#### Scenario: parts/R8-S9 A file used only in hidden parts is not served to the student
- **GIVEN** a student who read an open lesson and its `ETag`s, then: image F1 used only in a part now hidden, audio F2 used in that part and in a visible one, image F3 used in that part and in a visible item of another open lesson, and a voice answer file of the student for an item of the part
- **WHEN** the student requests F1 plainly, with `If-None-Match` and with `Range`, then F2, F3 and the answer file; teacher A and the admin request F1; teacher A shows the part and the student requests F1
- **THEN** F1 is the uniform 404 with no `ETag` for all three (no 304 and no 206), F2, F3 and the answer file are 200, the teacher and the admin get 200, and after the show the student gets 200

#### Scenario: parts/R8-S10 A share visitor does not get the files of a hidden part
- **GIVEN** a lesson link and a course link to a lesson with an image used only in a hidden part and an image of a visible item, and teacher B who previewed them
- **WHEN** teacher B requests both files
- **THEN** the hidden part's file is the uniform 404 and the visible one is 200

#### Scenario: parts/R8-S11 An item of a hidden part is not translated for the student
- **GIVEN** an open `en`/`en` lesson and an open `ru`/`ru` lesson, each with a theory item in a hidden part
- **WHEN** the student asks for words of each
- **THEN** both are 404 `NOT_FOUND` with no `errors` property and no provider call

#### Scenario: parts/R8-S12 No dictionary entry or wordlist words come from a hidden part
- **GIVEN** a student with an open lesson with a hidden part holding a Russian wordlist
- **WHEN** the student adds an entry naming that item, and adds all words of the wordlist, once also with the body `{`
- **THEN** every response is 404 `NOT_FOUND` and nothing is stored

#### Scenario: parts/R8-S13 An older entry keeps its texts without the item id
- **GIVEN** a student with an English and a Russian dictionary entry, each added from an item whose part is then hidden
- **WHEN** the student lists their entries and edits one, the teacher lists the student's entries, the part is shown and the student lists again
- **THEN** the student's list and edit response give `itemId` null with the lesson and texts unchanged, the teacher's list gives the `itemId`, and after the show the student gets it again

#### Scenario: parts/R8-S14 Show brings back answers, dictionary links and homework rows
- **GIVEN** a student with an answered item with a comment and a verdict, held by a `completed` homework, and a vocabulary entry added from it
- **WHEN** teacher A hides the part and then shows it, and the student reads the lesson, their answers, progress, the homework and their vocabulary after each step
- **THEN** while hidden the item, its answer and its `itemId` are absent from all five reads; after the show all five equal what they were before

#### Scenario: parts/R8-S15 A live draft of an item of a hidden part is not found and held drafts are dropped
- **GIVEN** a student in an active session, a held draft for an item of a part, a visible item of another part, and a hidden part
- **WHEN** the student sends a draft for an item of the hidden part, and one for the visible item whose part is hidden between the first check and the keeping of the draft, and teacher A hides the part of the held draft
- **THEN** both sends are the identical 404 `NOT_FOUND`, the teacher gets `draft-changed` for the held draft and reads none of the three drafts

#### Scenario: parts/R8-S16 A change to an answer of an item of a hidden part is not announced to the student
- **GIVEN** a student in an active session with open streams of the student and the teacher, two answered `free-text` items in a hidden part and one in a visible part
- **WHEN** the teacher sets a verdict and a comment on the first hidden item's answer and then resets the lesson (`answers` R16)
- **THEN** all three answers are deleted, the teacher's streams get their `answer-saved` events, and the student's streams get exactly one `answer-updated`, for the visible item

#### Scenario: parts/R8-S17 Hiding racing a submit never stores an answer of a hidden part
- **GIVEN** answerable gap-fill items of two parts of an open lesson, the first part followed in an active session; in one run the test holds that `live_sessions` row `FOR UPDATE`, in the other the second item's row `FOR UPDATE`
- **WHEN** in the first run the hide `PUT` is sent and waits at the session row, having changed the part, and then the submit to its item; in the second the submit to the second item waits at the item row and then the hide `PUT` of its part; and the row is released
- **THEN** in the first run the submit does not answer while the `PUT` is pending, the `PUT` is 200, the submit 404 and no answer is stored; in the second the `PUT` does not answer while the submit is pending, the submit and the `PUT` are 200 and the stored answer stays

#### Scenario: parts/R8-S18 Hiding racing a restart never deletes an answer of a hidden part
- **GIVEN** a student with an answer to an item without an attempt limit of an open lesson, in two runs each for the item restart and the lesson restart, with the test holding the teacher row `FOR UPDATE`
- **WHEN** the hide `PUT` and the restart are sent in both orders, each waiting behind the held row before the next is sent, and the row is released
- **THEN** with the hide first the item restart is 404, the lesson restart is 204 and the answer is still stored; with the restart first it is 204 and removes the answer; the `PUT` is 200 in all runs

#### Scenario: parts/R8-S19 Hiding racing a dictionary add never adds from a hidden part
- **GIVEN** a student with an open lesson with a Russian wordlist, in two runs each for an entry naming that item and for adding its words, with the test holding the teacher row `FOR UPDATE`
- **WHEN** the hide `PUT` and the add are sent in both orders, each waiting behind the held row before the next is sent, and the row is released
- **THEN** with the hide first the add is 404 and stores nothing; with the add first it succeeds, the `PUT` is 200, the entries stay and the student's list gives them `itemId` null
