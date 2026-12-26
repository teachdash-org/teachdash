## MODIFIED Requirements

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
