# content-copy Specification

## Purpose
Lets a teacher copy one own lesson, with its parts and items in order, into an own course with the same language pair. The copy is independent of the original, reuses its media and carries nothing student-related.

## Requirements

### Requirement: R1 A teacher copies an own lesson into an own course
`POST /api/teacher/courses/{courseId}/lessons/copy` with `{sourceLessonId}` SHALL deep-copy one own lesson, with its parts and items in order, to the end of the caller's course (may be the same) and return 201, the lesson-create body. The copy keeps each part's `hidden`, titles (also none), type, payload, `teacherOnly`, `hint` and `maxAttempts`; ids are new, item version is 1. Media is reused. The copy is independent of the original. Nothing student-related is copied.

#### Scenario: content-copy/R1-S1 Copy an English lesson into another course
- **GIVEN** a logged-in teacher A with the courses "English B1" (instruction "en", target "en") and "English B2" (instruction "en", target "en"), where "English B2" has the lesson "Intro", and "English B1" has the lesson "Present Simple" with the part "Warm-up" holding the items "true-false" (with the title "Is it true?") and "free-text" (with no title) in this order and the part "Practice" holding one "gap-fill" item, with payloads as stored
- **WHEN** teacher A copies "Present Simple" into "English B2"
- **THEN** the response is 201 with a new `id`, the title "Present Simple", `position` 2, `createdAt` and `updatedAt` equal, exactly the lesson-create properties; the copy has the parts "Warm-up" at position 1 and "Practice" at position 2, and the items in the same order with the same type, title ("Is it true?" and none, not an empty string) and payload as the original, version 1, all ids different from the original ones; the original lesson, its parts and items are unchanged, and "Intro" is unchanged at position 1

#### Scenario: content-copy/R1-S2 Copy a Russian lesson into the same course
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target) holding the lessons "Падежи: именительный, родительный?" and "Сказуемое", the first having the part "Разминка" with a "free-text" item whose payload has Russian text
- **WHEN** teacher A copies "Падежи: именительный, родительный?" into "Литература 9 класс"
- **THEN** the response is 201 with exactly that title and `position` 3, the course has the lessons at positions 1, 2, 3 without gaps, and the copy has the part "Разминка" and the item with the same Russian payload byte for byte, with new ids

#### Scenario: content-copy/R1-S3 An empty lesson and a lesson with an empty part are copied
- **GIVEN** a logged-in teacher A with a course holding the lesson "Empty" with no parts and the lesson "Parts only" with one part "Notes" and no items
- **WHEN** teacher A copies "Empty" and then "Parts only" into the same course
- **THEN** both responses are 201 with the same titles and the `position` values 3 and 4, the first copy has no parts, and the second has the part "Notes" with no items

#### Scenario: content-copy/R1-S4 Media is reused and kept after the original is deleted
- **GIVEN** a logged-in teacher A with a lesson whose "image" item refers to the media file M (stored once, owned by teacher A, created longer ago than the cleanup grace), a copy of it made into another course of teacher A, and a student Mila assigned to that course with the copy open for her
- **WHEN** teacher A deletes the original lesson, the clock passes the grace period and media cleanup runs, and Mila then requests `GET /api/media/{M}`
- **THEN** before the deletion the copy's item already has its own `item_media` row for M (no new media file is stored); after the cleanup file M is still stored and Mila's request is 200 with the bytes; once the copied lesson is deleted too and cleanup runs again, file M is removed

#### Scenario: content-copy/R1-S5 The copy and the original are independent
- **GIVEN** a logged-in teacher A with the lesson "Grammar" with one part and one item, and its copy "Grammar" in the same course
- **WHEN** teacher A renames the original to "Grammar 1", edits the item of the original, adds a part to the original, and then deletes the original; and in a second case edits the copy, adds an item to it and deletes the copy
- **THEN** in the first case the copy keeps its title "Grammar", its item and its parts as copied and its position follows the normal gap closing; in the second case the original is unchanged

#### Scenario: content-copy/R1-S6 Student data and access are not copied
- **GIVEN** a logged-in teacher A with the course "English B1" assigned to the student Mila, the lesson "Present Simple" open for Mila, and an answer of Mila to one of its items
- **WHEN** teacher A copies "Present Simple" into "English B1"
- **THEN** the response is 201, the copy is closed for Mila (no `lesson_access` row for the copy), the copy has no answers and no answer media, the original's access row and answer are unchanged, and the student's lesson list (`GET /api/student/courses/{courseId}/lessons`) shows both lessons with the title "Present Simple", the original open and the copy closed, and the read of the copy by Mila is 404 `NOT_FOUND` (student-content R4)

#### Scenario: content-copy/R1-S7 A copy keeps the teacher-only flag
- **GIVEN** an English and a Russian lesson of teacher A, each with a hidden item between two visible ones
- **WHEN** teacher A copies each, then clears the flag on the copy of the English one
- **THEN** each copy lists its items in the same positions with the same `teacherOnly` values, and the original item stays hidden

#### Scenario: content-copy/R1-S8 A copy keeps the hints, and its hints are its own
- **GIVEN** an English and a Russian lesson of teacher A, each with an item with a hint (the Russian one in Cyrillic) and an item without one
- **WHEN** teacher A copies each, lists the copies, then replaces the hint on the copy of the English one and clears it on the copy of the Russian one
- **THEN** each copy lists the same `hint` values, null included, as its original at the same positions, and after the changes both originals keep their hints

#### Scenario: content-copy/R1-S9 A copy keeps the attempt limits, and its limits are its own
- **GIVEN** an English and a Russian lesson of teacher A, each with an item with `maxAttempts` 2 that a student has used up and an item without a limit
- **WHEN** teacher A copies each, lists the copies, then sets another limit on the copy of the English one and clears it on the copy of the Russian one
- **THEN** each copy lists the same `maxAttempts` values, null included, at the same positions, the copies have no answers, and after the changes both originals keep their limits

#### Scenario: content-copy/R1-S10 A copy keeps hidden parts hidden
- **GIVEN** an English and a Russian lesson of teacher A, each with a hidden part between two visible ones, and a student for whom the copy is then opened
- **WHEN** teacher A copies each, lists the parts of the copies, the student reads them, and teacher A then shows the part of the English copy
- **THEN** each copy lists its parts in the same positions with the same `hidden` values, the student reads no hidden part of a copy, and the original part stays hidden

### Requirement: R2 A copy is refused unless the caller owns both ends and the language pairs match
The copy endpoint SHALL refuse a request without writing anything. Checks run in order: CSRF and role (403), deactivated (401), malformed course id (404), input (400), unknown or foreign target course (404), unknown or foreign source lesson (404), language pair mismatch (409 `LANGUAGE_PAIR_MISMATCH`), target at the lesson limit (409 `LESSON_LIMIT_REACHED`). Pairs match when instruction languages are equal and target languages are equal, two missing targets being equal.

#### Scenario: content-copy/R2-S1 Another teacher's target course or source lesson is not found
- **GIVEN** logged-in teacher A with the course "English B1" and the lesson "Mine", and teacher B with the course "Course of B" and the lesson "Secret of B", where "Secret of B" has a part and an item with media
- **WHEN** teacher A copies "Mine" into "Course of B", copies "Secret of B" into "English B1", copies "Secret of B" into "Course of B", copies "Mine" into a random unknown course id, copies an unknown lesson id into "English B1", and copies "Mine" into the course id "not-a-uuid"
- **THEN** every response is 404 with code `NOT_FOUND` and no `errors` property, no body contains "Course of B", "Secret of B" or "Mine", and no lesson, part, item or media reference is created for either teacher

#### Scenario: content-copy/R2-S2 Input errors
- **GIVEN** a logged-in teacher A with the course "English B1" and the lesson "Mine"
- **WHEN** teacher A copies into "English B1" with the body `{}`, with `{"sourceLessonId": null}`, with `{"sourceLessonId": "abc"}`, with the uppercase form of a valid lesson id, with `{"sourceLessonId": 123}` and with no body
- **THEN** the first and second responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "sourceLessonId", code: "REQUIRED"}]`, the third and the fourth (the id must be a lowercase, hyphenated UUID, as `CanonicalUuid` says) are `[{field: "sourceLessonId", code: "INVALID_FORMAT"}]`, the fifth is 400 `VALIDATION_FAILED` with `[{field: "sourceLessonId", code: "INVALID_TYPE"}]`, the sixth is 400 with code `MALFORMED_REQUEST` and no `errors` property, and "English B1" still has one lesson

#### Scenario: content-copy/R2-S3 A language pair mismatch is refused
- **GIVEN** a logged-in teacher A with the lesson "Mine" in the course "English B1" (instruction "en", target "en"), and the courses "Russian for English speakers" (instruction "en", target "ru"), "Английский B1" (instruction "ru", target "en"), "Литература" (instruction "ru", no target) and "Reading" (instruction "en", no target), each holding one lesson
- **WHEN** teacher A copies "Mine" into each of these four courses, and copies a lesson of "Литература" into "Reading" and a lesson of "Reading" into "English B1"
- **THEN** every response is 409 with code `LANGUAGE_PAIR_MISMATCH` and no `errors` property, and none of the five courses gains a lesson

#### Scenario: content-copy/R2-S4 Courses with no target language and the same instruction language match
- **GIVEN** a logged-in teacher A with the courses "Литература 9 класс" and "Литература 10 класс" (both instruction "ru", no target), the first holding the lesson "Сказуемое" with one part and one item
- **WHEN** teacher A copies "Сказуемое" into "Литература 10 класс"
- **THEN** the response is 201 with the title "Сказуемое" and `position` 1, and the copy has its part and item

#### Scenario: content-copy/R2-S5 A target course at the lesson limit is refused
- **GIVEN** a logged-in teacher A with the course "Full" holding the maximum number of lessons (100) and the lesson "Mine" with one part and one item in the course "Other" of the same language pair
- **WHEN** teacher A copies "Mine" into "Full", and then copies a lesson of "Full" into "Full"
- **THEN** both responses are 409 with code `LESSON_LIMIT_REACHED`, "Full" still has 100 lessons, and after teacher A deletes one lesson of "Full" a copy into "Full" is 201 with `position` 100

#### Scenario: content-copy/R2-S6 The checks run in the documented order
- **GIVEN** a logged-in teacher A with the full course "Full" (100 lessons, instruction "en", target "en"), the course "Литература" (instruction "ru", no target) and the lesson "Mine" in "Литература", and teacher B with the lesson "Secret of B"
- **WHEN** teacher A copies "Mine" into "Full" (both a mismatch and a full course), "Secret of B" into "Full", and a body `{}` into "Full"
- **THEN** the responses are 409 `LANGUAGE_PAIR_MISMATCH`, 404 `NOT_FOUND` and 400 `VALIDATION_FAILED` with `[{field: "sourceLessonId", code: "REQUIRED"}]`

#### Scenario: content-copy/R2-S7 Roles, CSRF and a deactivated teacher
- **GIVEN** a course and a lesson of teacher A, a logged-in student, an admin, and a deactivated teacher with a still valid session
- **WHEN** the student, the admin and an unauthenticated caller each copy the lesson, teacher A copies it without the CSRF token, and the deactivated teacher copies their own lesson into their own course
- **THEN** the student and the admin responses are 403, the unauthenticated one is 401, the one without the token is 403, the deactivated teacher's is 401, and no lesson is created in any course

#### Scenario: content-copy/R2-S8 Parallel copies into a course one below the limit
- **GIVEN** a logged-in teacher A with the course "Almost full" holding 99 lessons and the lesson "Mine" with one part and one item in the course "Other" of the same language pair
- **WHEN** teacher A sends two copies of "Mine" into "Almost full" at the same time
- **THEN** one response is 201 with `position` 100 and the other is 409 `LESSON_LIMIT_REACHED`, "Almost full" has 100 lessons with distinct positions 1..100, and exactly one new lesson with one part and one item exists
