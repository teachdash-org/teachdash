## MODIFIED Requirements

### Requirement: R10 A teacher moves an item to another part, lesson or course
`POST .../items/{itemId}/move` with `{targetCourseId, targetLessonId, targetPartId, position?}` SHALL move the item to an own target part: 200 as R1; only its place and `updatedAt` change. `position`: null or absent is the end, else an R6 integer, clamped. Order: 403, 401, bad id 404, input 400, unknown or foreign 404, same part 400 (`targetPartId` `INVALID_FORMAT`), `LANGUAGE_PAIR_MISMATCH` 409, `ITEM_LIMIT_REACHED` 409, hidden target and item of an open homework 409 `ITEM_IN_HOMEWORK`.

#### Scenario: items/R10-S1 Move an item to another part of the same lesson, an English and a Russian item
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with the lesson "Present Simple" that has the parts "Warm-up" (items "One", "Two", "Three" of the type `test-note`, "Two" with the title "Second" and a media link) and "Reading" (items "Four" and "Five"), and the course "Литература 9 класс" (instruction "ru", no target) with the lesson "Падежи" that has the parts "Разминка" (items "Один" and "Два") and "Итоги" (the item "Три"), all items created at a time T with `version` 1, a teacher B with a part with two items created at T, and the clock advanced by one hour
- **WHEN** teacher A moves "Two" to the part "Reading" at position 2, and moves "Один" to the part "Итоги" with no `position`
- **THEN** the first response is 200 with the text "Two", the title "Second", `position` 2, `version` 1, `createdAt` T and `updatedAt` T plus one hour, exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `position`, `version`, `createdAt` and `updatedAt`, with the same `id` as before and the same media link; the second is 200 with "Один" at `position` 2; "Warm-up" holds "One" and "Three" at the positions 1 and 2, "Reading" holds "Four", "Two", "Five" at the positions 1 to 3, "Разминка" holds "Два" at position 1 and "Итоги" holds "Три", "Один"; the shifted and closed-over items have `updatedAt` T and `version` 1; the `updatedAt` of the parts, the lessons and the courses and the items of teacher B are unchanged
- **AND** `teacherOnly` is false and `hint` and `maxAttempts` null in both responses

#### Scenario: items/R10-S2 Move an item to a lesson of another course, the row is updated and not copied
- **GIVEN** a logged-in teacher A with the courses "Грамматика" and "Лексика" (both instruction "ru", no target), the lesson "Падежи" in "Грамматика" with the part "Разминка" holding the items "Один", "Два", "Три" at the positions 1 to 3, each with a media link, and the lesson "Слова" in "Лексика" with the part "Новые" holding the items "Ещё" and "Конец", all created at a time T, and the clock advanced by one hour
- **WHEN** teacher A moves "Два" to "Лексика", "Слова", "Новые" at position 1
- **THEN** the response is 200 with the text "Два", `position` 1, the same `id`, `version` 1, `createdAt` T and `updatedAt` T plus one hour; "Разминка" holds "Один" and "Три" at the positions 1 and 2, "Новые" holds "Два", "Ещё", "Конец" at the positions 1 to 3, the items table holds the same number of rows as before, the media links of "Два" are the same rows, and "Один", "Три", "Ещё" and "Конец" have `updatedAt` T and `version` 1

#### Scenario: items/R10-S3 The position is clamped to the target part, an absent or null position means the end
- **GIVEN** a logged-in teacher A with a part "Source" holding the items "A", "B", "C", "D", "E", "F", a part "Target" holding "X", "Y", "Z" at the positions 1 to 3, a part "Empty" with no items, and a teacher B with a part with three items, all created at a time T
- **WHEN** teacher A moves "A" to "Target" at position 99999999999999999999, then "B" at position -5, then "C" at position 0, then "D" with no `position`, then "E" with `{"position": null}` into "Target", and then moves "F" to "Empty" at position 7
- **THEN** the responses are 200 with the positions 4, 1, 1, 7, 8 and 1, "Target" holds "C", "B", "X", "Y", "Z", "A", "D", "E" at the positions 1 to 8 without gaps, "Source" is empty, "Empty" holds "F" at position 1, and the order and `updatedAt` T of teacher B's items are unchanged

#### Scenario: items/R10-S4 The position must be an integer
- **GIVEN** a logged-in teacher A with a part "Source" holding the item "A" and a part "Target" holding the item "B"
- **WHEN** teacher A moves "A" to "Target" with the position `"2"`, with `""`, with `{"n": 2}`, with the positions `1.5`, `2.0` and `1e2`, with `true`, and with the bodies `{"targetCourseId":` and no body
- **THEN** the first seven responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "position", code: "INVALID_TYPE"}]`, the last two are 400 with code `MALFORMED_REQUEST` and no `errors` property, and "A" is still in "Source" with `updatedAt` and `version` unchanged

#### Scenario: items/R10-S5 The three target ids are required, canonical and strings
- **GIVEN** a logged-in teacher A with a part "Source" holding the item "A" and a part "Target"
- **WHEN** teacher A moves "A" with the body `{}`, with the three ids `null`, with the three ids `""` and `"   "`, with the three ids `"not-a-uuid"`, with the three ids in upper case, with a valid `targetLessonId` and `targetPartId` and the `targetCourseId` `5`, with a valid `targetCourseId` and `targetPartId` and the `targetLessonId` `true`, with a valid `targetCourseId` and `targetLessonId` and the `targetPartId` `{}`, and with a valid `targetCourseId` and `targetLessonId` and the `targetPartId` `[]`
- **THEN** the responses are 400 with code `VALIDATION_FAILED` and `errors` exactly the three fields `targetCourseId`, `targetLessonId` and `targetPartId` (sorted by field) with the code `REQUIRED` for the first four bodies and `INVALID_FORMAT` for the next two, exactly `[{field: "targetCourseId", code: "INVALID_TYPE"}]`, `[{field: "targetLessonId", code: "INVALID_TYPE"}]` and `[{field: "targetPartId", code: "INVALID_TYPE"}]` for the next three, and `[{field: "targetPartId", code: "INVALID_TYPE"}]` for the last, and "A" is still in "Source" unchanged

#### Scenario: items/R10-S6 Another teacher's, unknown, malformed and misplaced ids are not found at every level
- **GIVEN** teacher A logged in with the courses "English B1" and "Maths", "Maths" with the lessons "Fractions" and "Decimals", "Fractions" with the parts "Halves" and "Quarters", "Decimals" with the part "Tenths", the item "Half" in "Halves", "English B1" with the lesson "Verbs" and its part "Forms", and a course "Грамматика" of teacher B with the lesson "Падежи", the part "Разминка" and its item "Вопрос"
- **WHEN** teacher A moves "Half" under "Maths", "Fractions" and "Halves" to the own target "Maths", "Decimals", "Tenths" with these changes: (1) the source course is teacher B's, (2) the source lesson is teacher B's, (3) the source part is teacher B's, (4) the source part is "Quarters", (5) the source course is "English B1", (6) the source ids are unknown (course, lesson, part, item, one at a time), (7) the source ids are "not-a-uuid" (course, lesson, part, item, one at a time); and with the source unchanged and the target changed: (8) teacher B's course, lesson and part, (9) teacher B's part under the own course and lesson, (10) teacher B's lesson under the own course, (11) an unknown course, lesson or part id (one at a time), (12) the lesson "Verbs" with the course "Maths" (a lesson not in the course), (13) the part "Forms" with the lesson "Decimals" (a part not in the lesson); and teacher A moves teacher B's item "Вопрос" under teacher B's ids to the own target
- **THEN** all responses are 404 with code `NOT_FOUND`, no `errors` property and one identical body, none contains "Грамматика", "Падежи", "Разминка" or "Вопрос", and all items are still in their parts with `updatedAt` and `version` unchanged

#### Scenario: items/R10-S7 Only active teachers move items
- **GIVEN** a part of teacher A with the items "One" and "Two", a part "Target", a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client each move "Two" to "Target", and teacher B does so without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's are 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, and "Two" is still in its part

#### Scenario: items/R10-S8 Checks run in a fixed order
- **GIVEN** teacher A logged in with a course C (instruction "en", target "en") with a lesson L that has the parts P (holding the item I) and Q, a course D (instruction "en", target "en") with a part F holding 50 items, a course E (instruction "ru", no target) with a part G holding 50 items, a logged-in teacher B with a course "Грамматика" with the lesson "Падежи", the part "Разминка" and its item "Вопрос", a logged-in admin, and a logged-in teacher A2 who is then deactivated
- **WHEN** teacher A sends (1) the item "not-a-uuid" under C, L and P with the body `{}`, (2) the same with the body `{"position":`, (3) teacher B's item "Вопрос" with the body `{}`, (4) an unknown item id under C, L and P with the body `{}`, (5) I with a valid target Q and the position `"x"`, (6) I with an unknown target part id and the position `"x"`, (7) I with an unknown target part id, (8) I with the target P and a position, (9) I with the target G in the course E, (10) I with the target F, (11) I with the position `"x"` and the `targetCourseId` "not-a-uuid" and valid other target ids; and the admin and the deactivated teacher A2 each send the body `{}` for the item "not-a-uuid" under the part, lesson and course "not-a-uuid"
- **THEN** (1) and (2) are 404 `NOT_FOUND` with no `errors` property, (3) and (4) are 400 `VALIDATION_FAILED` with `errors` exactly the three `REQUIRED` errors for the target ids and do not contain "Падежи", "Разминка" or "Вопрос", (5) and (6) are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "position", code: "INVALID_TYPE"}]`, (7) is 404 `NOT_FOUND`, (8) is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "targetPartId", code: "INVALID_FORMAT"}]`, (9) is 409 `LANGUAGE_PAIR_MISMATCH` (before the limit, though G is full), (10) is 409 `ITEM_LIMIT_REACHED`, (11) is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "position", code: "INVALID_TYPE"}]` (a wrong type stops reading the body, as `api-errors` says), the admin's response is 403 `FORBIDDEN` and the deactivated teacher's is 401 `UNAUTHENTICATED`, and I is still in P

#### Scenario: items/R10-S9 The target part is the source part
- **GIVEN** a logged-in teacher A with a part "Main" holding the items "A", "B", "C" at the positions 1 to 3 created at a time T, and the clock advanced by one hour
- **WHEN** teacher A moves "A" to the part "Main" (the same course, lesson and part ids) at position 3, and moves "B" to "Main" with no `position`
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "targetPartId", code: "INVALID_FORMAT"}]`, and the order is "A", "B", "C" with `updatedAt` T and `version` 1; the position endpoint (R6) is the way to reorder inside a part

#### Scenario: items/R10-S10 Courses with different language pairs are refused
- **GIVEN** a logged-in teacher A with the courses "English B1" (instruction "en", target "en"), "Russian for English speakers" (instruction "en", target "ru"), "Литература 9 класс" (instruction "ru", no target) and "English B2" (instruction "en", target "en"), each with a lesson and a part, the part of "English B1" holding the item "One"
- **WHEN** teacher A moves "One" to the part of "Russian for English speakers", then to the part of "Литература 9 класс", and then to the part of "English B2"
- **THEN** the first two responses are 409 with code `LANGUAGE_PAIR_MISMATCH` and no `errors` property and the third is 200; before the third, "One" was still in "English B1" with `updatedAt` and `version` unchanged and the target parts had no item

#### Scenario: items/R10-S11 A target part with 50 items is full, with 49 the move is accepted
- **GIVEN** a logged-in teacher A with a part "Source" holding the items "A" and "B", a part "Full" holding 50 items and a part "Almost" holding 49 items
- **WHEN** teacher A moves "A" to "Full" at position 1, and then moves "B" to "Almost" at position 1
- **THEN** the first response is 409 with code `ITEM_LIMIT_REACHED` and no `errors` property, "A" is still in "Source" and "Full" still has 50 items; the second is 200, "Almost" has 50 items with "B" first, and moving "A" to "Almost" afterwards is 409 `ITEM_LIMIT_REACHED`

#### Scenario: items/R10-S12 Parallel moves in opposite directions end with dense positions and no error
- **GIVEN** a logged-in teacher A with the parts "P1" and "P2" in two lessons of two courses of the same language pair, each holding 5 items at the positions 1 to 5, whose ids are read in GIVEN
- **WHEN** teacher A sends 10 move requests at the same time (`support.Parallel.run`), each moving a different item to the other part at position 1, so that five go from "P1" to "P2" and five from "P2" to "P1"
- **THEN** every response is 200, the two parts together hold the 10 items, and each part holds the positions 1..count without gaps and without duplicates

#### Scenario: items/R10-S13 Moving into a hidden part hides the item and moving it out shows it
- **GIVEN** a student with an open Russian lesson with a visible part holding a plain item, answered by the student, and a teacher-only item, and a hidden part
- **WHEN** teacher A moves both items into the hidden part, the student reads the lesson and the answers, teacher A moves both back and the student reads again
- **THEN** every move is 200 with `teacherOnly` unchanged; while in the hidden part neither item nor its answer is read; after the move back the plain item and its answer are read as before and the teacher-only item stays out

#### Scenario: items/R10-S14 An item of a homework not yet completed cannot move into a hidden part, and nothing is lost
- **GIVEN** teacher A with items in a `new`, an `on review` and a `returned` homework, each item answered, and hidden parts in the same lesson, in another lesson of the course and in a lesson of another course of the same language pair
- **WHEN** teacher A moves each item into each hidden part, and then one of them into a visible part of the same lesson
- **THEN** every move into a hidden part is 409 `ITEM_IN_HOMEWORK` with no `errors` property, and every item, answer row, answer file link and homework row is unchanged; the last move is 200

#### Scenario: items/R10-S15 The homework refusal is the last check, and a completed homework does not block
- **GIVEN** an item in a `new` homework, a hidden part with 50 items, a hidden part of a course of another language pair, and an item in a `completed` homework only
- **WHEN** teacher A moves the first item to the full hidden part and to the part of the other language pair, and the second item into a hidden part of the same lesson
- **THEN** the responses are 409 `ITEM_LIMIT_REACHED`, 409 `LANGUAGE_PAIR_MISMATCH` and 200

#### Scenario: items/R10-S16 A move into a hidden part racing a homework create never leaves both
- **GIVEN** two runs each for a homework create and for adding an item to a `new` homework, with the test holding the teacher row `FOR UPDATE`
- **WHEN** the move of the item into a hidden part and the homework call are sent in both orders, each waiting behind the held row before the next is sent, and the row is released
- **THEN** with the move first it is 200 and the homework call 409 `ITEM_TEACHER_ONLY`; with the homework call first it succeeds and the move is 409 `ITEM_IN_HOMEWORK`; never an item of a hidden part in a homework not completed
