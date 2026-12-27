# items Specification

## Purpose
A teacher adds items (lesson tasks and content) to a part of a lesson, lists them, edits an item's payload and optional title with an optimistic version, moves items to another position in the part or to another own part, in the same lesson, another lesson or another course (a move to another lesson deletes the students' answers and unfinished answers to the item), and deletes them. Each item has a registered type, such as `theory`, an optional title, and a JSON payload that the type validates. An automatically checked item gets an attempt limit of 3, which holds for each of its units, when it is created; the teacher changes or removes it, and also sets a hint and a teacher-only flag on an item. An item says whether the model proposed its answers, until the teacher confirms or edits them.

## Requirements

### Requirement: R1 A teacher adds an item to a part
`POST .../parts/{partId}/items` with `{type, payload, title}` SHALL add an item at the end of the caller's part and return 201 with the item (R1-S1), `version` 1. The optional `title` is normalised as a part title (parts R1): null or blank is stored as null, else it needs 1-200 characters and a letter or digit. A non-string `title` is a binding error (R1-S17). A 51st item gives 409 `ITEM_LIMIT_REACHED`; a foreign, unknown, malformed or mismatched id gives 404. Checks run in the order of R1-S9.

#### Scenario: items/R1-S1 Add an English item
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with the lesson "Present Simple" that has the part "Warm-up", the item type `test-note`, and another teacher B
- **WHEN** teacher A adds an item with the type `test-note` and the payload `{"text": "Read the story aloud."}` to the part, with the extra body fields `teacherId` (teacher B's id) and `position` (7)
- **THEN** the response is 201 with a new `id`, the type `test-note`, the payload `{"text": "Read the story aloud."}`, `title` null (always returned, null when unset), `teacherOnly` false, `hint` null, `maxAttempts` null, `answersSuggested` false, `position` 1, `version` 1, a `createdAt` time and an `updatedAt` equal to `createdAt`, exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `answersSuggested`, `position`, `version`, `createdAt` and `updatedAt` and no `partId`, `lessonId`, `courseId` or `teacherId`, and the item is stored owned by teacher A (not teacher B) in that part at position 1 with no title

#### Scenario: items/R1-S2 Add a Russian item, Cyrillic text is kept exactly
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target) with the lesson "Падежи" that has the part "Разминка"
- **WHEN** teacher A adds an item of the type `test-note` with the payload `{"text": "Просклоняйте слово «мышь»: именительный, родительный?  Ёж & ёлка."}` to the part
- **THEN** the response is 201 with `position` 1 and a payload whose `text` is exactly that text, and the stored payload has the same `text`

#### Scenario: items/R1-S3 Items are added at the end, per part
- **GIVEN** a logged-in teacher A with a lesson with the parts "Reading" and "Writing", where "Reading" already has the items "One" and "Two" created at a time T, and the clock advanced by one hour
- **WHEN** teacher A adds the item "Three" to "Reading" and the item "First" to "Writing"
- **THEN** the responses are 201 with `position` 3 and `position` 1, "Reading" has the positions 1, 2, 3 without gaps, the items "One" and "Two" keep their positions 1 and 2, their `version` 1 and their `updatedAt` T, and the `updatedAt` of the course, of the lesson and of both parts is unchanged

#### Scenario: items/R1-S4 At most 50 items per part
- **GIVEN** a logged-in teacher A with a part "Full" with 50 items and a part "Other" with 49 items
- **WHEN** teacher A adds an item of the type `test-note` with the text "Fifty-one" to "Full", then an item of the type `test-note` with the payload `{}` to "Full", and then an item of the type `test-note` with the text "Fiftieth" to "Other"
- **THEN** the first response is 409 with code `ITEM_LIMIT_REACHED` and no `errors` property, the second is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.text", code: "REQUIRED"}]` (input is checked before the limit), the third is 201 with `position` 50, "Full" has 50 items and "Other" has 50 items

#### Scenario: items/R1-S5 Parallel requests keep positions distinct and the limit (the lock chain serialises them)
- **GIVEN** a logged-in teacher A with a part with 47 items
- **WHEN** teacher A sends 6 add requests at the same time with the texts "New 1" to "New 6"
- **THEN** exactly 3 responses are 201 with the distinct positions 48, 49 and 50, the other 3 are 409 `ITEM_LIMIT_REACHED`, and the part has exactly 50 items with the positions 1 to 50 without gaps

#### Scenario: items/R1-S6 Another teacher's, unknown and malformed course, lesson and part ids are not found
- **GIVEN** teacher A logged in with the courses "English B1" and "Maths", the lessons "Fractions" in "Maths" and "Decimals" in "Maths" with the parts "Halves" in "Fractions" and "Tenths" in "Decimals", and a course "Грамматика" of teacher B with the lesson "Падежи" and the part "Разминка", which has 50 items
- **WHEN** teacher A adds a valid item of the type `test-note` to: (1) teacher B's part under teacher B's course and lesson, (2) teacher B's part under teacher A's own course "Maths" and lesson "Fractions", (3) teacher B's part under "English B1" and teacher B's lesson, (4) teacher A's own part "Halves" under teacher B's course and lesson, (5) a part with an unknown id under "Maths" and "Fractions", (6) the part id "not-a-uuid" under "Maths" and "Fractions", (7) "Halves" under "Maths" and an unknown lesson id, (8) "Halves" under "Maths" and the lesson "not-a-uuid", (9) "Halves" under an unknown course id, (10) "Halves" under the course "not-a-uuid"
- **THEN** all responses are 404 with code `NOT_FOUND` and no `errors` property (so ownership is checked before the limit), none contains "Грамматика", "Падежи" or "Разминка", teacher B's part still has exactly 50 items, and "Halves" and "Tenths" have no item

#### Scenario: items/R1-S7 A part of another lesson or course of the same teacher is not found under the wrong parent
- **GIVEN** teacher A logged in with the courses "English B1" and "Maths", the lessons "Fractions" and "Decimals" in "Maths" with the parts "Halves" in "Fractions" and "Tenths" in "Decimals", and a lesson "Tenses" in "English B1"
- **WHEN** teacher A adds a valid item to "Tenths" under "Maths" and "Fractions", to "Halves" under "Maths" and "Decimals", to "Halves" under "English B1" and "Fractions", and to "Halves" under "English B1" and "Tenses"
- **THEN** all responses are 404 with code `NOT_FOUND` and no `errors` property, and "Halves" and "Tenths" have no item

#### Scenario: items/R1-S8 Only active teachers add items
- **GIVEN** a part of teacher A, a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client each add a valid item to the part, and teacher B does so without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's responses are 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, and the part has no item

#### Scenario: items/R1-S9 Checks run in a fixed order
- **GIVEN** teacher A logged in with a part, a part of teacher B with the lesson "Падежи", a logged-in admin, and a logged-in teacher A2 who is then deactivated
- **WHEN** teacher A adds an item of the type `test-note` with the payload `{}` to the part "not-a-uuid", then to teacher B's part, then to the part under the course "not-a-uuid"; and the admin and the deactivated teacher A2 each add an item of the type `test-note` with the payload `{}` to the part "not-a-uuid" of the lesson "not-a-uuid" of the course "not-a-uuid"
- **THEN** teacher A's first response is 404 with code `NOT_FOUND` and no `errors` property, the second is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.text", code: "REQUIRED"}]` and does not contain "Падежи", the third is 404 with code `NOT_FOUND`, the admin's response is 403 with code `FORBIDDEN` and the deactivated teacher's is 401 with code `UNAUTHENTICATED` (neither is 404 or 400), and teacher B's part has no new item; the fixed order is CSRF and role (403), deactivated (401), malformed id (404), input (400: R2 and the title rule), unknown or foreign id (404), limit (409)

#### Scenario: items/R1-S10 Adding items while the part is deleted
- **GIVEN** a logged-in teacher A with a part with 5 items
- **WHEN** 1 request deleting the part and 4 requests adding an item to it are sent at the same time (`support.Parallel.run`)
- **THEN** the delete response is 204, each add response is 201 or 404 and none is 500, the part is not stored, and no item row references it

#### Scenario: items/R1-S11 Add an English item with a title
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with a part, and the item types `test-note` and `theory`
- **WHEN** teacher A adds an item of the type `test-note` with the title "Reading aloud" and the payload `{"text": "Read the story aloud."}`, and then an item of the type `theory` with the title "Present Simple rules" and the payload `{"text": "Use **do/does**."}`
- **THEN** both responses are 201 with the titles "Reading aloud" and "Present Simple rules", `position` 1 and 2, the payloads exactly as sent (the title is not part of the payload), the stored items have the same titles, and listing the part returns the same titles

#### Scenario: items/R1-S12 Add a Russian item with a title, Cyrillic is kept exactly
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target) with a part
- **WHEN** teacher A adds an item of the type `theory` with the title "Немного теории" and the payload `{"text": "Падежи: **именительный**, родительный."}`
- **THEN** the response is 201 with the title exactly "Немного теории", the payload exactly as sent, and the stored item has the same title

#### Scenario: items/R1-S13 The title is normalised, and a missing, null or blank title is stored as null
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test-note` with the title "  Грамматика&#8203;  " (the text `&#8203;` stands for a zero-width space, U+200B, written before the two trailing spaces), with no `title`, with `"title": null`, with the title "" and with the title "   "
- **THEN** every response is 201, the first has the title "Грамматика" (the stored title is the same), the other four have `title` null (the property is present) and the stored `title` column is NULL for them (not ""), and the part has 5 items

#### Scenario: items/R1-S14 A title must have 1-200 characters and a letter or digit
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test-note` with a valid payload and the title of 201 Cyrillic letters ("Я"), then "!!!", then "a\u0000b" (an inner NUL), then "a\nb" (an inner newline), then 200 Cyrillic letters ("Я"), then 200 English letters ("a")
- **THEN** the first response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "title", code: "TOO_LONG"}]`, the next three are 400 with `errors` exactly `[{field: "title", code: "INVALID_FORMAT"}]` ("!!!" is not blank, so it is not stored as null; a control character inside the title is part of the title rule, Clarification 2), no body has a `rejectedValue`, the last two are 201 with the title exactly as sent, and the part has exactly 2 items

#### Scenario: items/R1-S15 A title that is not a string is rejected
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test-note` with a valid payload and the title `123`, then `true`, then `["Intro"]`, then `{"a": "Intro"}`
- **THEN** every response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "title", code: "INVALID_TYPE"}]`, no body contains "Intro" or a `rejectedValue`, and the part has no item

#### Scenario: items/R1-S16 A title error joins the envelope errors and is reported before the payload checks
- **GIVEN** a logged-in teacher A with a part, and the type `test-note` whose `text` is required
- **WHEN** teacher A adds an item of the type `test-note` with the title "!!!" and no payload, then an item of the type `test-note` with the title "!!!" and the payload `{}`, then an item with no type, no payload and a title of 201 Cyrillic letters ("Я")
- **THEN** the first response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "REQUIRED"}, {field: "title", code: "INVALID_FORMAT"}]` (sorted by field), the second has `errors` exactly `[{field: "title", code: "INVALID_FORMAT"}]` (no `payload.text` entry: the payload is checked by its type only after the envelope), the third has `errors` exactly `[{field: "payload", code: "REQUIRED"}, {field: "title", code: "TOO_LONG"}, {field: "type", code: "REQUIRED"}]`, and the part has no item

#### Scenario: items/R1-S17 A non-string title is a binding error and hides the other envelope errors
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds an item of the type `test-note` with the title `123` and no payload
- **THEN** the response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "title", code: "INVALID_TYPE"}]` (no `payload` entry: binding stops at the first error, so a non-string title hides the other envelope errors, and an earlier binding error hides a title error), and the part has no item

#### Scenario: items/R1-S18 A title with an unpaired surrogate is rejected
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test-note` with a valid payload and the title "a\uD800b" (an unpaired high surrogate between two letters, sent as the JSON escape), then "a\uDC00b" (an unpaired low surrogate)
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "title", code: "INVALID_FORMAT"}]` (rejected at JSON parsing by the existing NUL/surrogate rule, Clarification 12), no body has a `rejectedValue`, and the part has no item

### Requirement: R2 An item payload follows the generic rules and its type's rules
`type` SHALL be a registered code and `payload` a JSON object, else 400 `VALIDATION_FAILED` with `REQUIRED`, `UNKNOWN_TYPE` or `INVALID_TYPE`. A NUL or lone surrogate in a payload string gives `payload` `INVALID_FORMAT`, an unknown property `payload` `UNKNOWN_FIELD`. Other errors keep the path `payload.<path>`, sorted by field, indexes as numbers. A JSON integer out of `Integer` range, also in the body, gives `INVALID_TYPE`. The rules of each other type are in its `item-<type>` capability.

#### Scenario: items/R2-S1 A missing, null, blank, wrongly typed or unknown type is rejected
- **GIVEN** a logged-in teacher A with a part, and the item type `test-note` (no type `poll` is registered)
- **WHEN** teacher A adds items with the body `{"payload": {"text": "Hi"}}`, with `{"type": null, "payload": {"text": "Hi"}}`, with the types "" and "  ", with the type `123`, with the type "poll", and with the body `{}`
- **THEN** all responses are 400 with code `VALIDATION_FAILED`, `errors` are exactly `[{field: "type", code: "REQUIRED"}]` for the first four, `[{field: "type", code: "INVALID_TYPE"}]` for `123`, `[{field: "type", code: "UNKNOWN_TYPE"}]` for "poll", `[{field: "payload", code: "REQUIRED"}, {field: "type", code: "REQUIRED"}]` for `{}` (sorted by field), and the part has no item

#### Scenario: items/R2-S2 A missing or null payload is rejected, a broken body is malformed
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items with the bodies `{"type": "test-note"}`, `{"type": "test-note", "payload": null}`, `{"type": "test-note", "payload":` and no body
- **THEN** the first two responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "REQUIRED"}]`, the last two are 400 with code `MALFORMED_REQUEST` and no `errors` property, and the part has no item

#### Scenario: items/R2-S3 A payload that is not an object is rejected before the type is checked, the first binding error wins
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test-note` with the payload `[]`, `["Hi"]`, `"Hi"`, `""`, `123` and `true`, and an item of the type "poll" (not registered) with the payload `[]`, one with a blank type and the payload `[]`, and the body `{"type":123,"payload":[]}` (the `type` key first)
- **THEN** every response is 400 with code `VALIDATION_FAILED`; all but the last have `errors` exactly `[{field: "payload", code: "INVALID_TYPE"}]` (no `payload.text` entry and no `type` entry: the type is not checked), the last has `errors` exactly `[{field: "type", code: "INVALID_TYPE"}]` (binding stops at the first error, `type`, and `payload` is not reported), no body contains "Hi" as a value, and the part has no item

#### Scenario: items/R2-S5 A NUL character or a lone surrogate in a string value is rejected as `payload`
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `test-note` with the payloads `{"text": "a\u0000b"}`, `{"text": "ok", "hint": "a\u0000"}` and `{"text": "a\ud800b"}` (JSON escapes: the NUL and the lone high surrogate are characters of the string)
- **THEN** every response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "INVALID_FORMAT"}]` (not 500; the field is cut at the `Map` key, also for the known fields `text` and `hint`), no body contains the rejected value, and the part has no item

#### Scenario: items/R2-S6 A NUL character in an object key is an unknown property reported as `payload`
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds an item of the type `test-note` with the payload `{"text": "ok", "ke\u0000y": 1}`
- **THEN** the response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]` (not 500; the key is not echoed), and the part has no item

#### Scenario: items/R2-S7 The record's constraints report errors under `payload.`
- **GIVEN** a logged-in teacher A with a part, and the type `test-note` whose `text` is required, a string of at most 1000 characters, and whose optional `hint` is at most 200 characters
- **WHEN** teacher A adds items of the type `test-note` with the payloads `{}`, `{"text": null}`, `{"text": 42}`, `{"text": ["Привет"]}`, `{"text": "<1001 Cyrillic letters>"}` and `{"text": "ok", "hint": "<201 Cyrillic letters>"}`
- **THEN** the responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.text", code: "REQUIRED"}]`, `[{field: "payload.text", code: "REQUIRED"}]`, `[{field: "payload.text", code: "INVALID_TYPE"}]`, `[{field: "payload.text", code: "INVALID_TYPE"}]`, `[{field: "payload.text", code: "TOO_LONG"}]` and `[{field: "payload.hint", code: "TOO_LONG"}]`, no body contains a `rejectedValue` or "Привет", and the part has no item

#### Scenario: items/R2-S8 A payload at the type's limit is accepted in both languages
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds an item of the type `test-note` with a `text` of 1000 Cyrillic letters ("Я"), then one with a `text` of 1000 English letters ("a")
- **THEN** both responses are 201 with the `text` exactly as sent and `position` 1 and 2

#### Scenario: items/R2-S9 The stored payload is the serialised record, without null fields, in its jsonb form
- **GIVEN** a logged-in teacher A with a part, and the type `test-note`
- **WHEN** teacher A adds an item of the type `test-note` with the body text `{"type": "test-note", "payload": {"hint":  "Ответ: «мышь»", "text":  "Привет", "text": "Мир"}}` (extra spaces, the key `text` twice), and an item with the payload `{"text": "Hi"}` (no `hint`)
- **THEN** the first response is 201 with the payload equal, as a JSON object, to `{"text": "Мир", "hint": "Ответ: «мышь»"}` (the last duplicate wins, the key order is not specified), `version` 1, and the stored row has the same payload read from jsonb and the type `test-note`; the second response and its stored payload are exactly `{"text": "Hi"}` (no `"hint": null`)

#### Scenario: items/R2-S10 An unknown payload property is rejected and stops further checks
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds an item of the type `test-note` with the payload `{"hint": "Ok", "extra": {"deep": [1]}}` (no `text`)
- **THEN** the response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]` (the property name is not echoed; no `payload.text` entry: reading the payload stops at the first Jackson error), the body contains neither "extra" nor "deep", and the part has no item

#### Scenario: items/R2-S11 A property of the request body outside the payload is still ignored
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds an item with the body `{"type": "test-note", "payload": {"text": "Hi"}, "extra": 1}`
- **THEN** the response is 201 and the payload is `{"text": "Hi"}`

#### Scenario: items/R2-S12 Decimals keep their precision, out-of-range decimals and a non-integer rating are rejected
- **GIVEN** a logged-in teacher A with a part, and the type `test-note` whose optional `rating` is an `Integer` and optional `weight` a `BigDecimal` with `@Digits(integer = 10, fraction = 20)`
- **WHEN** teacher A adds items of the type `test-note` with the payloads `{"text": "ok", "weight": 0.12345678901234567890, "rating": 3}`, then `{"text": "ok", "weight": 1e400}`, `{"text": "ok", "weight": 1e200000}` and `{"text": "ok", "weight": 1e-200000}`, then `{"text": "ok", "rating": 1.5}`, `{"text": "ok", "rating": 1e400}` and `{"text": "ok", "rating": "5"}`
- **THEN** the first response is 201 with `weight` numerically equal to 0.12345678901234567890 (all 20 digits), the stored payload has the same value, and `rating` 3, the next three are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.weight", code: "INVALID_FORMAT"}]` (not 500), the last three are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.rating", code: "INVALID_TYPE"}]`, and the part has exactly 1 item

#### Scenario: items/R2-S13 A key is never echoed, even when its value is rejected
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items with the bodies `{"type": "test-note", "payload": {"text": "ok", "secretKey": "a\u0000"}}` and `{"type": "test-note", "payload": {"text": "ok", "secretKey": "a\ud800"}}` (JSON escapes: a NUL and a lone high surrogate in the value)
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "INVALID_FORMAT"}]` (not `payload.secretKey`, not 500), no body contains "secretKey", and the part has no item

#### Scenario: items/R2-S14 A JSON integer outside the range of an Integer field is rejected as INVALID_TYPE
- **GIVEN** a logged-in teacher A with a part, and the type `test-note` whose optional `rating` is an `Integer`
- **WHEN** teacher A adds items of the type `test-note` with the payloads `{"text": "ok", "rating": 2147483648}`, `{"text": "ok", "rating": -2147483649}` and `{"text": "ok", "rating": 99999999999999999999}`, and then one with `{"text": "ok", "rating": 2147483647}`, and then edits that item (version 1) with `{"version": 99999999999999999999, "payload": {"text": "New"}}`, and a test-only endpoint with an `Integer` field in the top-level request body receives a value outside the `Integer` range
- **THEN** the first three responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.rating", code: "INVALID_TYPE"}]` (not 500, the same as a float in an integer field), the last is 201 with `rating` 2147483647, and the edit response is 400 with `errors` exactly `[{field: "version", code: "INVALID_TYPE"}]` (a field of the request body, not of the payload), the test-only endpoint answers 400 `VALIDATION_FAILED` with `INVALID_TYPE` at that field, the item is unchanged (its payload text, `rating` 2147483647 and `version` 1 as stored), and the part has exactly 1 item

### Requirement: R3 A teacher lists the items of a part
`GET /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/items` SHALL return 200 with the items of the caller's part only, as an unpaginated JSON array ordered by `position`, each with the fields R1 returns; no items gives `[]`. A foreign, unknown, malformed or mismatched id gives 404 `NOT_FOUND`. Checks run in order: role (403, no CSRF on a GET), deactivated (401), malformed id (404), unknown or foreign id (404).

#### Scenario: items/R3-S1 Items are listed by position with the item fields
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with the lesson "Present Simple" that has the part "Warm-up" with the items of the type `test-note` "Hi" at position 1 (no title), "Read the story aloud." at position 2 (the title "Reading aloud") and "Прочитайте текст вслух: ёж & ёлка." at position 3 (the title "Немного теории" and `version` 3), inserted in the order 3, 1, 2 at a time T
- **WHEN** teacher A lists the items of the part
- **THEN** the response is 200 with the texts in the order "Hi", "Read the story aloud.", "Прочитайте текст вслух: ёж & ёлка." with the positions 1, 2, 3, every element has exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `answersSuggested`, `position`, `version`, `createdAt` and `updatedAt` (no `partId`, `lessonId`, `courseId` or `teacherId`), the type `test-note`, the titles null, "Reading aloud" and "Немного теории" (the title is not in the payload), the versions 1, 1 and 3, `updatedAt` equal to `createdAt`, and every payload is exactly the stored payload with the Cyrillic text unchanged
- **AND** `teacherOnly` and `answersSuggested` are false and `hint` and `maxAttempts` null in every element

#### Scenario: items/R3-S2 A part without items gives an empty list, and only that part's items are listed
- **GIVEN** a logged-in teacher A with the lesson "Падежи" with the part "Пусто" with no items, the part "Разминка" with the item "Один", and a teacher B with a part with the item "Один"
- **WHEN** teacher A lists the items of "Пусто", then of "Разминка"
- **THEN** the first response is 200 with an empty array, the second is 200 with exactly one element, the item "Один" of "Разминка"

#### Scenario: items/R3-S3 Another teacher's, unknown, malformed and wrong-parent ids are not found
- **GIVEN** teacher A logged in with the courses "English B1" and "Maths", the lessons "Fractions" and "Decimals" in "Maths" with the parts "Halves" in "Fractions" (with an item) and "Tenths" in "Decimals", and a course "Грамматика" of teacher B with the lesson "Падежи" and the part "Разминка" with an item "Секрет"
- **WHEN** teacher A lists the items of: (1) teacher B's part under teacher B's course and lesson, (2) teacher B's part under teacher A's own course "Maths" and lesson "Fractions", (3) teacher B's part under "English B1" and teacher B's lesson, (4) teacher A's own part "Halves" under teacher B's course and lesson, (5) a part with an unknown id under "Maths" and "Fractions", (6) the part id "not-a-uuid" under "Maths" and "Fractions", (7) "Halves" under "Maths" and an unknown lesson id, (8) "Halves" under "Maths" and the lesson "not-a-uuid", (9) "Tenths" under "Maths" and "Fractions", (10) "Halves" under "English B1" and "Fractions", (11) "Halves" under an unknown course id, (12) "Halves" under the course "not-a-uuid"
- **THEN** all responses are 404 with code `NOT_FOUND` and no `errors` property, and none contains "Грамматика", "Падежи", "Разминка" or "Секрет"

#### Scenario: items/R3-S4 Only active teachers list items
- **GIVEN** a part of teacher A with an item, a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, and a client with a CSRF cookie and no session
- **WHEN** each of them lists the items of the part
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, and the deactivated teacher's and the client's responses are 401 with code `UNAUTHENTICATED`

#### Scenario: items/R3-S5 Checks run in a fixed order
- **GIVEN** a logged-in admin, and a logged-in teacher A2 who is then deactivated
- **WHEN** the admin and teacher A2 each list the items of the part "not-a-uuid" of the lesson "not-a-uuid" of the course "not-a-uuid"
- **THEN** the admin's response is 403 with code `FORBIDDEN` and teacher A2's is 401 with code `UNAUTHENTICATED`, neither is a 404

### Requirement: R4 A teacher edits an item's payload and title with its version
`PATCH .../parts/{partId}/items/{itemId}` with `{version, payload, title}` SHALL replace the payload and title of the caller's item together, 200 with the item (R1). The title follows R1 (missing or null clears it). A success adds 1 to `version` and sets `updatedAt` to now even if unchanged; nothing else changes (R4-S1), but `answersSuggested` turns false (R16) and an unchecked item loses its limit (R12). A stale `version` gives 409 `VERSION_CONFLICT` (R4-S5). Checks run in the order of R4-S8.

#### Scenario: items/R4-S1 Edit an English item: the payload is replaced, the type and position are kept
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with a part with the items "One" and "Two" and a third item of the type `test-note` at position 3 with the payload `{"text": "Read the story aloud.", "hint": "Page 3"}`, all created at a time T with `version` 1, a teacher B, and the clock advanced by one hour
- **WHEN** teacher A edits the third item with `{"version": 1, "payload": {"text": "Read it twice."}, "type": "poll", "position": 1, "teacherId": <teacher B's id>}`, then advances the clock by one more hour and edits it with `{"version": 2, "payload": {"text": "Read it twice."}}`
- **THEN** the first response is 200 with the same `id`, the type `test-note`, the payload exactly `{"text": "Read it twice."}` (replaced, not merged: no `hint`, no `"hint": null`), `position` 3, `version` 2, `createdAt` T and `updatedAt` T plus one hour, `title` null and exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `answersSuggested`, `position`, `version`, `createdAt` and `updatedAt`, the second is 200 with `version` 3 and `updatedAt` T plus two hours (the payload is unchanged and the version still increases), the stored item has the same type, payload, `version` and times, listing the part shows the new payload at position 3 with `version` 2 after the first edit (and `version` 3 after the second), the items "One" and "Two" keep their positions, `version` 1 and `updatedAt` T, and the `updatedAt` of the part, the lesson and the course is unchanged
- **AND** `teacherOnly` and `answersSuggested` are false and `hint` and `maxAttempts` null in both responses

#### Scenario: items/R4-S2 Edit a Russian item: Cyrillic text is kept exactly, the version grows
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target) with a part with an item of the type `test-note` with the payload `{"text": "Просклоняйте слово «мышь»."}`, created at a time T with `version` 1, and the clock advanced by one hour
- **WHEN** teacher A edits it with `{"version": 1, "payload": {"text": "  Ёж & ёлка: именительный, родительный?  ", "hint": "Ответ: «ёж»"}}`
- **THEN** the response is 200 with a payload whose `text` is exactly "  Ёж & ёлка: именительный, родительный?  " (no trimming) and `hint` "Ответ: «ёж»", `version` 2 and `updatedAt` T plus one hour, and the stored payload has the same values

#### Scenario: items/R4-S3 The version and the payload must be present and of the right JSON type
- **GIVEN** a logged-in teacher A with an item of the type `test-note` with the payload `{"text": "Hi"}` and `version` 1
- **WHEN** teacher A edits it with the bodies `{"payload": {"text": "New"}}`, `{"version": null, "payload": {"text": "New"}}`, `{"version": "1", "payload": {"text": "New"}}`, `{"version": 1.0, "payload": {"text": "New"}}`, `{"version": true, "payload": {"text": "New"}}`, `{"version": 99999999999999999999, "payload": {"text": "New"}}`, `{"version": 1}`, `{"version": 1, "payload": null}`, `{"version": 1, "payload": []}`, `{"version": 1, "payload": "New"}`, `{}`, `{"version": "1", "payload": []}` (the `version` key first), `{"version": 1, "payload":` and no body
- **THEN** the first two responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "version", code: "REQUIRED"}]`, the next four are 400 with `errors` exactly `[{field: "version", code: "INVALID_TYPE"}]`, the seventh and the eighth are 400 with `errors` exactly `[{field: "payload", code: "REQUIRED"}]`, the ninth and the tenth are 400 with `errors` exactly `[{field: "payload", code: "INVALID_TYPE"}]`, the eleventh is 400 with `errors` exactly `[{field: "payload", code: "REQUIRED"}, {field: "version", code: "REQUIRED"}]` (sorted by field), the twelfth is 400 with `errors` exactly `[{field: "version", code: "INVALID_TYPE"}]` (binding stops at the first error), the last two are 400 with code `MALFORMED_REQUEST` and no `errors` property, no body contains "New" as a value, and the item is unchanged with `version` 1

#### Scenario: items/R4-S4 The payload is validated by the stored type, and a bad payload changes nothing
- **GIVEN** a logged-in teacher A with an item of the type `test-note` (a `text` of at most 1000 characters, an optional `hint`) with the payload `{"text": "Hi"}`, the title "Keep", `version` 1 and `updatedAt` T
- **WHEN** teacher A edits it with `version` 1, the title "Changed" and the payloads `{}`, `{"text": 42}`, `{"text": "<1001 Cyrillic letters>"}`, `{"text": "ok", "extra": {"deep": [1]}}` and `{"text": "a\u0000b"}`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.text", code: "REQUIRED"}]`, `[{field: "payload.text", code: "INVALID_TYPE"}]`, `[{field: "payload.text", code: "TOO_LONG"}]`, `[{field: "payload", code: "UNKNOWN_FIELD"}]` and `[{field: "payload", code: "INVALID_FORMAT"}]`, no body contains "extra", "deep" or a `rejectedValue`, and the item still has the payload `{"text": "Hi"}`, the title "Keep", `version` 1 and `updatedAt` T

#### Scenario: items/R4-S5 A stale version is a conflict and changes nothing
- **GIVEN** a logged-in teacher A with an item of the type `test-note` with the payload `{"text": "Привет"}`, the title "Старый", `version` 3 and `updatedAt` T, and the clock advanced by one hour
- **WHEN** teacher A edits it with the payload `{"text": "Мир"}`, the title "Новый" and `version` 2, then 4, then 0, then -1, and then 3
- **THEN** the first four responses are 409 with code `VERSION_CONFLICT` and no `errors` property, and none contains "Привет" or "Мир" (the conflict does not return the stored payload), after them the item still has the payload `{"text": "Привет"}`, the title "Старый", `version` 3 and `updatedAt` T, and the last response is 200 with the text "Мир", the title "Новый", `version` 4 and `updatedAt` T plus one hour

#### Scenario: items/R4-S6 Another teacher's, unknown, malformed and wrong-parent ids are not found
- **GIVEN** teacher A logged in with the courses "English B1" and "Maths", the lessons "Fractions" and "Decimals" in "Maths" with the parts "Halves" and "Quarters" in "Fractions" and "Tenths" in "Decimals", each with one item (`version` 1), and a course "Грамматика" of teacher B with the lesson "Падежи", the part "Разминка" and its item "Секрет"
- **WHEN** teacher A edits each time with `{"version": 1, "payload": {"text": "Changed"}}`: (1) teacher B's item under teacher B's course, lesson and part, (2) teacher B's item under teacher A's own course "Maths", lesson "Fractions" and part "Halves", (3) teacher A's item of "Halves" under teacher B's course, lesson and part, (4) the item of "Halves" under "Maths", "Fractions" and teacher B's part, (5) an item with an unknown id under "Maths", "Fractions" and "Halves", (6) the item id "not-a-uuid" there, (7) the item of "Quarters" under "Halves", (8) the item of "Tenths" under "Maths", "Fractions" and "Halves", (9) the item of "Halves" under "Maths", "Fractions" and the part "not-a-uuid", (10) under an unknown part id, (11) under the lesson "not-a-uuid", (12) under an unknown lesson id, (13) under "English B1" with "Fractions", (14) under the course "not-a-uuid", (15) under an unknown course id
- **THEN** all responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Грамматика", "Падежи", "Разминка" or "Секрет", and the payload, `version` and `updatedAt` of every item are unchanged

#### Scenario: items/R4-S7 Only active teachers edit items
- **GIVEN** an item of teacher A with the payload `{"text": "Hi"}`, a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client each edit it with `{"version": 1, "payload": {"text": "Changed"}}`, and teacher B does so without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's responses are 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, and the item still has the payload `{"text": "Hi"}` and `version` 1

#### Scenario: items/R4-S8 Checks run in a fixed order
- **GIVEN** teacher A logged in with an item I of type `test-note` with the payload `{"text": "Hi"}` and `version` 1, a course "Грамматика" of teacher B with a part with the item "Секрет", a logged-in admin, and a logged-in teacher A2 who is then deactivated
- **WHEN** teacher A sends `{}` for (1) the item "not-a-uuid" under A's own course, lesson and part, (2) teacher B's item, (3) an unknown item id; then `{"version": 1, "payload": {}}` for (4) teacher B's item; then `{"version": 9, "payload": {}}` for (5) I; then `{"version": 9, "payload": {"text": "New"}}` for (6) I; and the admin and the deactivated teacher A2 each send `{}` for the item "not-a-uuid" of the part, lesson and course "not-a-uuid"
- **THEN** (1) is 404 with code `NOT_FOUND` and no `errors` property, (2) and (3) are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "REQUIRED"}, {field: "version", code: "REQUIRED"}]` and do not contain "Секрет", (4) is 404 with code `NOT_FOUND` (not 400 and not 409), (5) is 400 with `errors` exactly `[{field: "payload.text", code: "REQUIRED"}]` (the payload is checked before the version), (6) is 409 with code `VERSION_CONFLICT`, the admin's response is 403 with code `FORBIDDEN` and the deactivated teacher's is 401 with code `UNAUTHENTICATED` (neither is 404 or 400), and I and teacher B's item are unchanged; the fixed order is 403, 401, id 404, envelope 400 (`version`, `payload` presence and `title`), item 404, payload 400 (R2), 409

#### Scenario: items/R4-S9 Parallel edits with the same version: one wins
- **GIVEN** a logged-in teacher A with an item of the type `test-note` with the title "Original" and `version` 1
- **WHEN** teacher A sends 6 edit requests at the same time (`support.Parallel.run`), all with `version` 1, with the texts "Edit 1" to "Edit 6" and the titles "Title 1" to "Title 6"
- **THEN** exactly one response is 200 with `version` 2, the other 5 are 409 `VERSION_CONFLICT`, none is 500, and the item has `version` 2 and the text and the title of the successful response (no title of a losing request is stored)

#### Scenario: items/R4-S10 Editing items while the part is deleted
- **GIVEN** a logged-in teacher A with a part with 5 items
- **WHEN** 1 request deleting the part and 4 requests editing one of its items with the current version are sent at the same time (`support.Parallel.run`)
- **THEN** the delete response is 204, each edit response is 200, 404 or 409, at most one is 200, none is 500, the part is not stored, and no item row references it

#### Scenario: items/R4-S11 Edit an English item: the title is set, replaced and cleared with the payload
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with an item of the type `test-note` with the payload `{"text": "Hi"}`, no title and `version` 1, created at a time T, and the clock advanced by one hour
- **WHEN** teacher A edits it with `{"version": 1, "payload": {"text": "Hi"}, "title": "Greeting"}`, then advances the clock by one more hour and edits it with `{"version": 2, "payload": {"text": "Hello"}, "title": "Greeting 2"}`, then with `{"version": 3, "payload": {"text": "Hello"}}` (no `title`), then with `{"version": 4, "payload": {"text": "Hello"}, "title": "Back"}` and then with `{"version": 5, "payload": {"text": "Hello"}, "title": null}`
- **THEN** the responses are 200 with the titles "Greeting", "Greeting 2", null, "Back" and null, `version` 2, 3, 4, 5 and 6, the payloads as sent (the title is not in the payload), `type`, `position` and `createdAt` unchanged, `updatedAt` T plus one hour for the first and T plus two hours for the others, the stored item has the last title and `version`, and listing the part shows the same title

#### Scenario: items/R4-S12 Edit a Russian item: a Cyrillic title is kept exactly, a title-only change still needs the payload
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target) with an item of the type `theory` with the payload `{"text": "Падежи"}`, the title "Теория" and `version` 1, created at a time T, and the clock advanced by one hour
- **WHEN** teacher A edits it with `{"version": 1, "payload": {"text": "Падежи"}, "title": "  Немного теории&#8203;  "}` (the text `&#8203;` stands for a zero-width space, U+200B, written before the two trailing spaces) and then with `{"version": 2, "title": "Итоги"}` (no payload)
- **THEN** the first response is 200 with the title "Немного теории", the payload `{"text": "Падежи"}`, `version` 2 and `updatedAt` T plus one hour, the second is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "REQUIRED"}]`, and the stored item still has the title "Немного теории" and `version` 2

#### Scenario: items/R4-S13 An invalid title is rejected and changes nothing
- **GIVEN** a logged-in teacher A with an item of the type `test-note` with the payload `{"text": "Hi"}`, the title "Keep" and `version` 1
- **WHEN** teacher A edits it with a valid payload, `version` 1 and the title of 201 Cyrillic letters ("Я"), then "!!!", then `123`, then `true`, then `["Keep"]`, then `{"a": "Keep"}`, and then with the title "   " (blank)
- **THEN** the first response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "title", code: "TOO_LONG"}]`, the second `[{field: "title", code: "INVALID_FORMAT"}]`, the next four `[{field: "title", code: "INVALID_TYPE"}]`, no body has a `rejectedValue`, the item still has the title "Keep", the payload `{"text": "Hi"}` and `version` 1 after those six, and the last response is 200 with `title` null (a blank title clears it) and `version` 2

#### Scenario: items/R4-S14 A title error joins the envelope errors, before the item lookup and the payload checks
- **GIVEN** teacher A logged in with an item I of the type `test-note` with the payload `{"text": "Hi"}` and `version` 1, and a course "Грамматика" of teacher B with a part with the item "Секрет"
- **WHEN** teacher A sends `{"title": "!!!"}` for (1) teacher B's item and (2) an unknown item id; then `{"version": 1, "payload": {}, "title": "!!!"}` for (3) I; then `{"version": 9, "payload": {}, "title": ""}` for (4) I
- **THEN** (1) and (2) are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "REQUIRED"}, {field: "title", code: "INVALID_FORMAT"}, {field: "version", code: "REQUIRED"}]` (sorted by field; not 404) and do not contain "Секрет", (3) is 400 with `errors` exactly `[{field: "title", code: "INVALID_FORMAT"}]` (no `payload.text` entry), (4) is 400 with `errors` exactly `[{field: "payload.text", code: "REQUIRED"}]` (a blank title is valid, and the payload is checked before the version), and I and teacher B's item are unchanged

#### Scenario: items/R4-S15 A non-string title is a binding error and hides the other envelope errors
- **GIVEN** a logged-in teacher A with an item of the type `test-note` with the payload `{"text": "Hi"}`, the title "Keep" and `version` 1
- **WHEN** teacher A edits it with `{"version": 1, "title": 123}` (no payload)
- **THEN** the response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "title", code: "INVALID_TYPE"}]` (no `payload` entry: binding stops at the first error), and the item still has the title "Keep", the payload `{"text": "Hi"}` and `version` 1

### Requirement: R5 The theory item type holds Markdown text
The first registered type, `theory`, SHALL have the payload `{text}`, follow R2, and be listed by R3 and edited by R4. `text` is required and not blank (`REQUIRED` otherwise; blank means only characters for which `Character.isWhitespace` is true, in every `item-<type>` capability) and has at most 20000 characters (`TOO_LONG`; UTF-16 code units, Java `String.length`). It is stored and returned exactly as sent: not trimmed, raw HTML and `$...$` untouched, as showing it is the client's job.

#### Scenario: items/R5-S1 Add an English theory item, Markdown and a formula are kept exactly
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with a part
- **WHEN** teacher A adds an item of the type `theory` with the payload `{"text": "## Present Simple\n\nUse **do/does** with *I, you, we*.\n\n- I work\n- She works\n\nThe formula is $x^2 + y^2 = z^2$ and $$E = mc^2$$.\n"}` (with a trailing newline)
- **THEN** the response is 201 with the type `theory`, `position` 1, `version` 1 and a payload with exactly the property `text`, equal to that text character by character (the newlines, the `$` signs and the trailing newline included), and the stored payload and the listed payload have the same `text`

#### Scenario: items/R5-S2 Add a Russian theory item, Cyrillic Markdown is kept exactly
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target) with a part
- **WHEN** teacher A adds an item of the type `theory` with the payload `{"text": "  ## Падежи\n\nСклоняйте слово **«мышь»**: `ёж` & ёлка.\n\nФормула: $a^2 + b^2 = c^2$.  "}` (with spaces at both ends)
- **THEN** the response is 201 with a `text` exactly equal to the sent text, the leading and trailing spaces included, and the stored payload has the same `text`

#### Scenario: items/R5-S3 Raw HTML is stored as text, not removed
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds an item of the type `theory` with the text `<script>alert(1)</script><b>Hi</b> <img src=x onerror=alert(1)>`
- **THEN** the response is 201 with a `text` exactly equal to the sent text, the stored payload has the same `text`, and the list of the part returns it unchanged

#### Scenario: items/R5-S4 A theory text of 20000 characters is accepted, 20001 is too long
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `theory` with a `text` of 20000 Cyrillic letters ("Я"), then one of 20001 Cyrillic letters ("Я"), then one of 20000 English letters ("a"), then one of 10001 emoji "😀" (20002 UTF-16 code units)
- **THEN** the first response is 201 with the `text` exactly as sent and `position` 1, the second and the fourth are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.text", code: "TOO_LONG"}]` and no `rejectedValue`, the third is 201 with `position` 2, and the part has exactly 2 items

#### Scenario: items/R5-S5 A blank, wrongly typed or unknown payload is rejected
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `theory` with the payloads `{}`, `{"text": null}`, `{"text": ""}`, `{"text": "   "}`, `{"text": "\n\t  "}`, `{"text": 5}`, `{"text": ["Привет"]}` and `{"text": "ok", "title": "Intro"}` and `{"text": "\u00A0"}` (only a no-break space, U+00A0)
- **THEN** the first five responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.text", code: "REQUIRED"}]`, the next two are 400 with `errors` exactly `[{field: "payload.text", code: "INVALID_TYPE"}]`, the eighth is 400 with `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]` (the property name is not echoed), the last is 201 with the `text` exactly as sent (U+00A0 is not whitespace for `Character.isWhitespace`, so it is stored, not trimmed), no body of the rejected ones contains "Привет" or "Intro", and the part has exactly one item, the last

#### Scenario: items/R5-S6 Editing a theory item follows the theory rules
- **GIVEN** a logged-in teacher A with an item of the type `theory` with the payload `{"text": "Old"}` and `version` 1, created at a time T, and the clock advanced by one hour
- **WHEN** teacher A edits it with `version` 1 and the payloads `{"text": "   "}`, `{"text": "<20001 Cyrillic letters>"}` and `{"text": "ok", "hint": "x"}` (`hint` is a property of another type), and then with `{"text": "<b>Привет</b> $x^2$"}`
- **THEN** the first response is 400 with `errors` exactly `[{field: "payload.text", code: "REQUIRED"}]`, the second `[{field: "payload.text", code: "TOO_LONG"}]`, the third `[{field: "payload", code: "UNKNOWN_FIELD"}]`, the item is unchanged after them, and the last response is 200 with the type `theory`, the `text` exactly as sent, `version` 2 and `updatedAt` T plus one hour

### Requirement: R6 A teacher moves an item to a position
`PATCH /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/items/{itemId}/position` with `{position}` SHALL move the item and return 200 with the item as R1. `position` is a required JSON integer, clamped to 1..count (any integer within the JSON number-length limit); floats and strings are rejected. Shifted items are unchanged; the moved item gets a new `updatedAt`, also on a same-position move, and keeps `version`. Checks: 403, 401, malformed id 404, input 400, unknown id 404.

#### Scenario: items/R6-S1 Move an item down and up, a Russian payload is unchanged
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru") with the lesson "Падежи" that has the parts "Разминка" and "Итоги", where "Разминка" has four items of the type `test-note` with the texts "Один", "Два", "Три" and "Четыре" at the positions 1 to 4, all created at a time T with `version` 1, "Один" with the title "Начало" and the others with no title, "Итоги" has four items at the positions 1 to 4 created at T, a teacher B with a part with four items created at T, and the clock advanced by one hour
- **WHEN** teacher A moves "Один" to position 3, then advances the clock by one more hour and moves "Четыре" to position 1
- **THEN** the first response is 200 with the text "Один", the type `test-note`, the title "Начало", `position` 3, `version` 1 and `updatedAt` T plus one hour, exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `answersSuggested`, `position`, `version`, `createdAt` and `updatedAt`, `createdAt` T; the second is 200 with the text "Четыре", `title` null, `position` 1 and `updatedAt` T plus two hours; the final order of "Разминка" is "Четыре", "Два", "Три", "Один" at the positions 1, 2, 3, 4; the shifted items "Два" and "Три" have `updatedAt` T and `version` 1; "Один" keeps `updatedAt` T plus one hour and its title, payload and `version` 1; the order and the `updatedAt` of the items of "Итоги" and of teacher B's part are unchanged; and the `updatedAt` of the parts, the lesson and the course is unchanged
- **AND** `teacherOnly` and `answersSuggested` are false and `hint` and `maxAttempts` null in both responses

#### Scenario: items/R6-S2 Moving to the same position bumps updatedAt, not version
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with a part with the items of the type `test-note` with the texts "One", "Two" and "Three" created at a time T with `version` 1, and the clock advanced by one hour
- **WHEN** teacher A moves "Two" to position 2
- **THEN** the response is 200 with `position` 2, `version` 1 and `updatedAt` T plus one hour, the order is unchanged, "One" and "Three" have `updatedAt` T and `version` 1, and the `updatedAt` of the part, the lesson and the course is unchanged

#### Scenario: items/R6-S3 Any integer is clamped to the part range
- **GIVEN** a logged-in teacher A with a part "Main" with the items "A", "B", "C" at the positions 1, 2, 3, a part "Single" with the one item "Only" at position 1, a part "Sibling" with four items at the positions 1 to 4, and a teacher B with a part with four items at the positions 1 to 4, all created at a time T, and the clock advanced by one hour
- **WHEN** teacher A moves "A" to position 99999999999999999999, then moves "A" to position -5, then moves "C" to position 0, then moves "C" to position 4, and moves "Only" to position 7, then to 0, then to -3
- **THEN** the first four responses are 200 with the positions 3, 1, 1 and 3, the final order of "Main" is "A", "B", "C" without gaps, the last three responses are 200 with `position` 1, "Single" has exactly one item at position 1, and the order and `updatedAt` T of the items of "Sibling" and of teacher B's part are unchanged

#### Scenario: items/R6-S4 The position must be an integer
- **GIVEN** a logged-in teacher A with a part with the items "A" and "B"
- **WHEN** teacher A moves "A" with the body `{}`, with `{"position": null}`, with the position `"2"`, with the position `""`, with `{"position": {"n": 2}}`, with the positions `1.5`, `2.0` and `1e2`, with the position `true`, and with the bodies `{"position":` and no body
- **THEN** the first and the second responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "position", code: "REQUIRED"}]`, the third to the ninth are 400 with `errors` exactly `[{field: "position", code: "INVALID_TYPE"}]`, the tenth and the eleventh are 400 with code `MALFORMED_REQUEST` and no `errors` property, and the order is still "A", "B" with `updatedAt` and `version` unchanged

#### Scenario: items/R6-S5 Another teacher's, unknown, malformed and misplaced ids are not found
- **GIVEN** teacher A logged in with the courses "English B1" and "Maths", the lessons "Fractions" and "Decimals" in "Maths" with the parts "Halves" and "Quarters" in "Fractions" and "Tenths" in "Decimals", the items "Half" in "Halves" and "Tenth" in "Tenths", and a course "Грамматика" of teacher B with the lesson "Падежи", the part "Разминка" and its item "Вопрос"
- **WHEN** teacher A moves each to position 1: (1) teacher B's item under teacher B's course, lesson and part, (2) teacher B's item under teacher A's own course "Maths", lesson "Fractions" and part "Halves", (3) teacher B's item under "Maths", "Fractions" and teacher B's part, (4) teacher B's item under "Maths", teacher B's lesson and teacher B's part, (5) teacher A's own item "Half" under teacher B's course, lesson and part, (6) an item with an unknown id under "Maths", "Fractions" and "Halves", (7) the item id "not-a-uuid" under the same, (8) "Half" under "Maths", "Fractions" and the part "Quarters" (another part of the same lesson), (9) "Tenth" under "Maths", "Fractions" and "Halves" (a part of another lesson), (10) "Half" under "English B1", "Fractions" and "Halves" (a lesson of another course), (11) "Half" under "Maths", "Fractions" and an unknown part id, (12) "Half" under "Maths", "Fractions" and the part "not-a-uuid", (13) "Half" under "Maths", an unknown lesson id and "Halves", (14) "Half" under "Maths", the lesson "not-a-uuid" and "Halves", (15) "Half" under an unknown course id, (16) "Half" under the course "not-a-uuid"
- **THEN** all responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Грамматика", "Падежи", "Разминка" or "Вопрос", and the order, `updatedAt` and `version` of all items are unchanged

#### Scenario: items/R6-S6 Only active teachers move items
- **GIVEN** a part of teacher A with the items "One" and "Two", a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client each move "Two" to position 1, and teacher B does so without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's responses are 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, and the order is still "One", "Two"

#### Scenario: items/R6-S7 Checks run in a fixed order
- **GIVEN** teacher A logged in with a course C with a lesson L that has the part P with the item I, a logged-in teacher B with a course "Грамматика" with the lesson "Падежи", the part "Разминка" and its item "Вопрос", a logged-in admin, and a logged-in teacher A2 who is then deactivated
- **WHEN** teacher A sends the body `{}` for (1) the item "not-a-uuid" under C, L and P, (1a) the body `{"position":` and (1b) no body under the item "not-a-uuid" under C, L and P, (2) teacher B's item "Вопрос" under teacher B's course, lesson and part, (3) an item with an unknown id under C, L and P, and (4) I under C, L and the part "not-a-uuid"; and the admin and the deactivated teacher A2 each move the item "not-a-uuid" to position 1 under the part "not-a-uuid", the lesson "not-a-uuid" and the course "not-a-uuid"
- **THEN** teacher A's first, (1a) and (1b) responses are 404 with code `NOT_FOUND` and no `errors` property, the second and the third are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "position", code: "REQUIRED"}]` and do not contain "Падежи", "Разминка" or "Вопрос", the fourth is 404 with code `NOT_FOUND`, the admin's response is 403 with code `FORBIDDEN` and the deactivated teacher's is 401 with code `UNAUTHENTICATED` (neither is 404 or 400), teacher B's item is unchanged, and teacher B without a CSRF token moving the item "not-a-uuid" under the part "not-a-uuid", the lesson "not-a-uuid" and the course "not-a-uuid" gets 403 with code `CSRF_INVALID`

#### Scenario: items/R6-S8 Parallel moves keep positions distinct (the lock chain serialises them)
- **GIVEN** a logged-in teacher A with a part with 10 items at the positions 1 to 10, whose ids are read in GIVEN
- **WHEN** teacher A sends 10 move requests at the same time (`support.Parallel.run`), each moving a different item, addressed by its id, to position 5, 1, 10, 3, 7, 2, 9, 4, 8 or 6
- **THEN** every response is 200, and the part has exactly 10 items with the positions 1 to 10 without gaps and without duplicates, and the final order is a permutation of the original ids

### Requirement: R7 A teacher deletes an item
`DELETE /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/items/{itemId}` SHALL delete the item of the caller's part and return 204 with no body. Items after it move up by one and keep their `updatedAt` and `version`, so positions stay 1..count; the `updatedAt` of the part, the lesson and the course does not change. A second delete gives 404, and a deletion frees a slot under the R1 limit. Not found cases and the order of checks are as R6, without the input step.

#### Scenario: items/R7-S1 Delete a Russian item in the middle
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target) with the lesson "Падежи" that has the parts "Разминка" and "Итоги", where "Разминка" has four items of the type `test-note` with the texts "Один", "Два", "Три" and "Четыре" at the positions 1 to 4, all created at a time T with `version` 1, "Итоги" has four items at the positions 1 to 4, a teacher B with a part with four items at the positions 1 to 4, all created at T, and the clock advanced by one hour
- **WHEN** teacher A deletes "Два"
- **THEN** the response is 204 with an empty body, "Два" is no longer stored, "Разминка" has "Один", "Три", "Четыре" at the positions 1, 2, 3, all with `updatedAt` T and `version` 1, the order and `updatedAt` of the items of "Итоги" and of teacher B's part are unchanged, and the `updatedAt` of the parts, the lesson and the course is unchanged

#### Scenario: items/R7-S2 A second delete is not found, and a slot is freed
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with a part with 50 items, where the id of the item at position 10 is read in GIVEN, and the item type `test-note`
- **WHEN** teacher A deletes that item by its id, deletes it again by the same id, and then adds an item of the type `test-note` with the text "Item 51" to the part
- **THEN** the first response is 204, after it the 49 remaining items are at the positions 1 to 49 before the add, the second is 404 with code `NOT_FOUND` and no `errors` property, the third is 201 with `position` 50, and the part has 50 items with the positions 1 to 50 without gaps

#### Scenario: items/R7-S3 Another teacher's, unknown, malformed and misplaced ids are not found
- **GIVEN** teacher A logged in with the courses "English B1" and "Maths", the lessons "Fractions" and "Decimals" in "Maths" with the parts "Halves" and "Quarters" in "Fractions" and "Tenths" in "Decimals", the items "Half" in "Halves" and "Tenth" in "Tenths", and a course "Грамматика" of teacher B with the lesson "Падежи", the part "Разминка" and its item "Вопрос"
- **WHEN** teacher A deletes: (1) teacher B's item under teacher B's course, lesson and part, (2) teacher B's item under teacher A's own course "Maths", lesson "Fractions" and part "Halves", (3) teacher B's item under "Maths", "Fractions" and teacher B's part, (4) teacher B's item under "Maths", teacher B's lesson and teacher B's part, (5) teacher A's own item "Half" under teacher B's course, lesson and part, (6) an item with an unknown id under "Maths", "Fractions" and "Halves", (7) the item id "not-a-uuid" under the same, (8) "Half" under "Maths", "Fractions" and the part "Quarters", (9) "Tenth" under "Maths", "Fractions" and "Halves", (10) "Half" under "English B1", "Fractions" and "Halves", (11) "Half" under "Maths", "Fractions" and an unknown part id, (12) "Half" under "Maths", "Fractions" and the part "not-a-uuid", (13) "Half" under "Maths", an unknown lesson id and "Halves", (14) "Half" under "Maths", the lesson "not-a-uuid" and "Halves", (15) "Half" under an unknown course id, (16) "Half" under the course "not-a-uuid"
- **THEN** all responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Грамматика", "Падежи", "Разминка" or "Вопрос", and all three items are still stored

#### Scenario: items/R7-S4 Only active teachers delete items
- **GIVEN** a part of teacher A with an item, a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client each delete the item, and teacher B does so without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's responses are 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, and the item is still stored

#### Scenario: items/R7-S5 Checks run in a fixed order
- **GIVEN** a logged-in admin, a logged-in teacher A who is then deactivated, and a logged-in teacher B
- **WHEN** the admin and teacher A each delete the item "not-a-uuid" in the part "not-a-uuid" of the lesson "not-a-uuid" of the course "not-a-uuid", and teacher B does so without a CSRF token
- **THEN** the admin's response is 403 with code `FORBIDDEN`, teacher A's is 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, and none is a 404

#### Scenario: items/R7-S6 Parallel deletes and moves end with positions dense and no error
- **GIVEN** a logged-in teacher A with a part with 10 items at the positions 1 to 10, whose ids are read in GIVEN
- **WHEN** teacher A sends at the same time 3 delete requests for the items that were at the positions 2, 5 and 8, and 4 move requests for the items that were at the positions 1, 3, 6 and 10, each to position 1, all addressed by id
- **THEN** none of the responses is 500, the delete responses are 204 and the move responses are 200, and the part ends with exactly 7 items with the positions 1 to 7 without gaps and without duplicates, the three deleted ids are gone, and the 7 remaining ids are a permutation of the 7 survivors

#### Scenario: items/R7-S7 Parallel deletes and adds end within the limit, with positions dense and no error
- **GIVEN** a logged-in teacher A with a part with 50 items, whose ids are read in GIVEN, and the item type `test-note`
- **WHEN** teacher A sends at the same time 3 delete requests for the items that were at the positions 2, 9 and 15, addressed by id, and 5 add requests of the type `test-note` with the texts "New 1" to "New 5"
- **THEN** none of the responses is 500, the delete responses are 204, each add response is 201 or 409 `ITEM_LIMIT_REACHED`, the final count is 47 plus the number of 201 responses and at most 50, every text of a 201 response is in the part, and its positions are 1 to the number of its items without gaps and without duplicates

#### Scenario: items/R7-S8 Deleting items while the part is deleted
- **GIVEN** a logged-in teacher A with a part with 5 items, whose ids are read in GIVEN
- **WHEN** 1 request deleting the part and 4 requests deleting different items of it are sent at the same time (`support.Parallel.run`)
- **THEN** the part delete response is 204, each item delete response is 204 or 404 and none is 500, the part is not stored, and no item row references it

### Requirement: R10 A teacher moves an item to another part, lesson or course
`POST .../items/{itemId}/move` with `{targetCourseId, targetLessonId, targetPartId, position?}` SHALL move the item to an own target part: 200 as R1; only its place and `updatedAt` change. `position`: null or absent is the end, else an R6 integer, clamped. Order: 403, 401, bad id 404, input 400, unknown or foreign 404, same part 400 (`targetPartId` `INVALID_FORMAT`), `LANGUAGE_PAIR_MISMATCH` 409, `ITEM_LIMIT_REACHED` 409, hidden target and item of an open homework 409 `ITEM_IN_HOMEWORK`.

#### Scenario: items/R10-S1 Move an item to another part of the same lesson, an English and a Russian item
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with the lesson "Present Simple" that has the parts "Warm-up" (items "One", "Two", "Three" of the type `test-note`, "Two" with the title "Second" and a media link) and "Reading" (items "Four" and "Five"), and the course "Литература 9 класс" (instruction "ru", no target) with the lesson "Падежи" that has the parts "Разминка" (items "Один" and "Два") and "Итоги" (the item "Три"), all items created at a time T with `version` 1, a teacher B with a part with two items created at T, and the clock advanced by one hour
- **WHEN** teacher A moves "Two" to the part "Reading" at position 2, and moves "Один" to the part "Итоги" with no `position`
- **THEN** the first response is 200 with the text "Two", the title "Second", `position` 2, `version` 1, `createdAt` T and `updatedAt` T plus one hour, exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `answersSuggested`, `position`, `version`, `createdAt` and `updatedAt`, with the same `id` as before and the same media link; the second is 200 with "Один" at `position` 2; "Warm-up" holds "One" and "Three" at the positions 1 and 2, "Reading" holds "Four", "Two", "Five" at the positions 1 to 3, "Разминка" holds "Два" at position 1 and "Итоги" holds "Три", "Один"; the shifted and closed-over items have `updatedAt` T and `version` 1; the `updatedAt` of the parts, the lessons and the courses and the items of teacher B are unchanged
- **AND** `teacherOnly` and `answersSuggested` are false and `hint` and `maxAttempts` null in both responses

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

### Requirement: R11 A move to another lesson deletes the answers and homework of the item
A move inside one lesson SHALL keep the answers, unfinished answers (`answers` R25) and homework of the item. A move to another lesson (of the same or another course) SHALL delete the answers and unfinished answers to the item of every student, also with the lesson closed, with their media links and files, and remove the item from every homework (a homework left empty is deleted); others are unchanged. A live focus on the moved item is cleared.

#### Scenario: items/R11-S1 A move inside one lesson keeps the answers and the homework
- **GIVEN** a logged-in teacher A with the student "Anna" assigned to the course "English B1" (instruction "en", target "en"), the lesson "Present Simple" open for her with the parts "Warm-up" (the photo-answer item "One" answered by Anna with a photo and its file) and "Reading" (the item "Two"), and a homework of Anna holding "One"
- **WHEN** teacher A moves "One" to "Reading" at position 1
- **THEN** the response is 200; Anna's answer to "One" still exists with its verdict, comments and media link and its file, her homework still holds "One" with its position, and the answer's `course_id` is unchanged

#### Scenario: items/R11-S2 A move to another lesson of the same course deletes the answers of every student
- **GIVEN** a logged-in teacher A with the students "Anna" (lesson "Падежи" open) and "Борис" (the lesson closed after answering, the answer kept by answers R1-S8) assigned to the course "Литература 9 класс" (instruction "ru", no target) with the lessons "Падежи" (part "Разминка" holding the photo-answer item "Один" and the gap-fill item "Два", both answered by both students, "Один" with a photo and its file for Anna) and "Слова" (part "Новые" holding "Три"), and the answer of Anna to "Три" and a student "Вера" of teacher B assigned to a course with an answer
- **WHEN** teacher A moves "Один" to "Слова", "Новые"
- **THEN** the response is 200; the answers of Anna and "Борис" to "Один" are gone, with the answer media link rows and, after the response, the media file; their answers to "Два" and "Три" are unchanged, as are "Вера"'s answer and the lesson access rows of both students

#### Scenario: items/R11-S3 A move to a lesson of another course deletes the answers
- **GIVEN** a logged-in teacher A with the student "Anna" assigned to the courses "English B1" and "English B2" (both instruction "en", target "en"), each with a lesson open for her and a part, the part of "English B1" holding the photo-answer item "One" and the gap-fill item "Two", both answered by Anna, "One" with a photo and its file, and the part of "English B2" holding the item "Three" answered by Anna
- **WHEN** teacher A moves "One" to the part of "English B2" at position 1
- **THEN** the response is 200, Anna's answer to "One" and its media links and file are gone, her answers to "Two" and "Three" are unchanged, and Anna reads "One" in "English B2" as not answered

#### Scenario: items/R11-S4 A move to another lesson removes the item from every homework and deletes a homework left empty
- **GIVEN** a logged-in teacher A with the students "Anna" and "Boris" assigned to a course, the lesson "Verbs" open for both holding the items "One" and "Two", the lesson "Nouns" with a part, a homework of Anna in the status "new" holding "One" and "Two", a homework of Anna in the status "returned" holding "One", a homework of Boris in the status "review" holding "One", a homework of Boris in the status "completed" holding "One" and "Two", and a homework of Boris holding only "Two"
- **WHEN** teacher A moves "One" to the lesson "Nouns"
- **THEN** the response is 200; the homework of Anna "new" holds "Two" only, the homework of Boris "completed" holds "Two" only, the "returned" homework of Anna and the "review" homework of Boris and their item rows are gone, Boris's homework holding only "Two" is unchanged, and the statuses and `updated_at` of the remaining homework are unchanged

#### Scenario: items/R11-S5 A move to another lesson clears a focus on the item and drops its drafts
- **GIVEN** an active live session of teacher A on the lesson "Past simple" whose stored state is the part "Reading" and the item "Exercise 2" (set directly in the database, `state_updated_at` at a known time), an open teacher stream and an open stream of the student "Anna" who has sent a draft for "Exercise 2", the item "Exercise 1" in "Reading", a lesson "Future" with a part, and teacher B with an active session and an open stream
- **WHEN** teacher A moves "Exercise 1" to the part of "Future", and then moves "Exercise 2" to it
- **THEN** both responses are 200; after the first the stored state is unchanged and no `state-changed` was sent; after the second the streams of teacher A and "Anna" each receive `state-changed` with `partId` of "Reading" and `itemId` null, sent by the move and not by a heartbeat, teacher B's stream is read until the second `ping` after the response and holds no `state-changed`, the stored state is "Reading" with no item and the same `updatedAt` as before, and the teacher reads no draft for "Exercise 2"

#### Scenario: items/R11-S6 A move inside one lesson clears a focus on the moved item and keeps its drafts
- **GIVEN** an active live session of teacher A on the lesson "Past simple" focused on the part "Reading" and the item "Exercise 2", the lesson's parts "Reading" and "Writing", and an open stream of the student "Anna" who has sent a draft for "Exercise 2"
- **WHEN** teacher A moves "Exercise 2" to the part "Writing"
- **THEN** the response is 200, "Anna"'s stream receives `state-changed` with `partId` of "Reading" and `itemId` null, the stored state is "Reading" with no item and the same `updatedAt` as before, and the teacher still reads the draft for "Exercise 2"

#### Scenario: items/R11-S7 A submit racing a move to another lesson ends without deadlock and with no answer to the moved item
- **GIVEN** a logged-in teacher A with the student "Anna" assigned to a course, the lesson "Verbs" open for her holding the gap-fill item "One", the lesson "Nouns" with a part, and "One" unanswered
- **WHEN** Anna submits an answer to "One" and teacher A moves "One" to "Nouns" at the same time (`support.Parallel.run`), repeated for 10 fresh items
- **THEN** no response is a server error, each move is 200, each submit is a success or a 404 `NOT_FOUND` (the item left the lesson), and after all requests no answer row of any moved item exists

#### Scenario: items/R11-S9 A first answer in flight when a move to another lesson starts is removed by the move
- **GIVEN** a logged-in teacher A with the student "Anna" assigned to a course, the lesson "Verbs" open for her holding the gap-fill item "One" with no answer, and the lesson "Nouns" with a part
- **WHEN** a transaction of Anna's first answer to "One" has locked the item as the answer submit does and inserted the answer but not committed, and teacher A moves "One" to "Nouns"
- **THEN** the move does not finish while that transaction is open, and after it commits the move is 200 and no answer row of "One" exists

#### Scenario: items/R11-S8 Other teachers' content and answers are not touched by a move
- **GIVEN** teacher A with the student "Anna" and the answered item "One" in the lesson "Verbs", the lesson "Nouns" with a part, and teacher B with a student "Вера" with an answered item "Вопрос" and a homework holding it
- **WHEN** teacher B moves "One" (teacher A's item) under teacher B's own session, and then teacher A moves "One" to "Nouns"
- **THEN** teacher B's move is 404 `NOT_FOUND` and changes nothing, teacher A's is 200, and "Вера"'s answer to "Вопрос" and her homework are unchanged

#### Scenario: items/R11-S10 A move to another lesson deletes the unfinished answers, also of students with no answer
- **GIVEN** an item with an answer of "Anna", an unfinished row of "Борис" who has no answer, and a row of "Anna" for another item
- **WHEN** teacher A moves the first item to another lesson of the same course, and in a second run of another course
- **THEN** it is 200, both students' rows of the moved item are gone and the other row stays

#### Scenario: items/R11-S11 A move inside one lesson keeps the unfinished answers
- **GIVEN** an item with an unfinished row
- **WHEN** teacher A moves it to another part of the same lesson
- **THEN** the row stays unchanged

#### Scenario: items/R11-S12 A save racing a move leaves no row for the moved item
- **GIVEN** an item with no unfinished row
- **WHEN** the student saves and teacher A moves it to another lesson at the same time, repeated for 10 fresh items
- **THEN** no response is a server error, each save is 204 or 404, each move is 200 and no unfinished row of a moved item remains

### Requirement: R8 A teacher sets and clears the teacher-only flag of an item
`PUT` and `DELETE /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/items/{itemId}/teacher-only` SHALL set and clear `teacherOnly` (false on create) of the caller's item and return 200 with the item as R1, also on a repeat. `version` stays; `updatedAt` is now. Setting it on an item of a homework not yet completed is 409 `ITEM_IN_HOMEWORK` with no `errors`. Checks: 403, 401, malformed id 404, unknown or mismatched id 404, homework 409.

#### Scenario: items/R8-S1 Set the flag on an English item, and set it again
- **GIVEN** teacher A with the course "English B1" (instruction "en", target "en") with a part holding the `theory` items "Teacher note" (position 1) and "Rule" (position 2), created at a time T with `version` 1, and the clock advanced by one hour
- **WHEN** teacher A sends `PUT` `.../parts/{partId}/items/{itemId}/teacher-only` for "Teacher note", then advances the clock by one hour and sends it again, and lists the part
- **THEN** both responses are 200 with exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `answersSuggested`, `position`, `version`, `createdAt` and `updatedAt`, `teacherOnly` true, `hint` null, `maxAttempts` null, `answersSuggested` false, the title, payload, `position` 1, `version` 1 and `createdAt` T unchanged, and `updatedAt` T plus one hour and then T plus two hours; the list shows "Teacher note" with `teacherOnly` true and "Rule" with `teacherOnly` false and `updatedAt` T; the `updatedAt` of the part, the lesson and the course is unchanged

#### Scenario: items/R8-S2 Clear the flag on a Russian item, also on an item that never had it
- **GIVEN** teacher A with a course "Литература 9 класс" (instruction "ru", no target) with a part holding the hidden `theory` item "Заметка учителя" and the never hidden item "Правило", both at time T, and the clock advanced by one hour
- **WHEN** teacher A sends `DELETE` `.../parts/{partId}/items/{itemId}/teacher-only` for each, and repeats the first
- **THEN** every response is 200 with `teacherOnly` false, `version` 1 and `updatedAt` T plus one hour, and the Cyrillic title and payload are unchanged

#### Scenario: items/R8-S3 No request body is used and the query is ignored
- **GIVEN** an item of teacher A that is not hidden
- **WHEN** teacher A sends the `PUT` with, in turn, no body; the JSON body `{"teacherOnly": false, "teacherId": "x"}`; the body `{` as `text/plain`; and the query `?teacherOnly=false&teacherOnly=x&y=%zz`; then sends the `DELETE` with the body `{"teacherOnly": true}`
- **THEN** every `PUT` is 200 with `teacherOnly` true and the `DELETE` is 200 with `teacherOnly` false

#### Scenario: items/R8-S4 Creating and editing never set or clear the flag
- **GIVEN** teacher A with a part and a hidden item of the type `test-note` with `version` 1
- **WHEN** teacher A adds an item with the extra body field `teacherOnly` true, edits the hidden item with `{"version": 1, "payload": {"text": "Новый текст"}, "teacherOnly": false}`, and adds an item whose payload has the property `teacherOnly`
- **THEN** the add is 201 with `teacherOnly` false; the edit is 200 with `teacherOnly` true, `version` 2 and the new text; the third is 400 `VALIDATION_FAILED` as for any unknown payload property (items R2) and stores nothing

#### Scenario: items/R8-S5 Every move keeps the flag
- **GIVEN** a hidden item of teacher A in a part, and other own parts in the same lesson and in a lesson of a second course of the same language pair
- **WHEN** teacher A moves it to another position (R6), then to the other part and then to the lesson of the other course (R10)
- **THEN** each response is 200 with `teacherOnly` true, and listing the last part shows it hidden

#### Scenario: items/R8-S6 A foreign, unknown, malformed or mismatched id is not found at every level
- **GIVEN** teacher A with two courses, lessons, parts and items of their own, and teacher B with a course, lesson, part and item
- **WHEN** teacher A sends `PUT` and `DELETE` with, in turn, B's course, B's lesson, B's part and B's item among own ids, all four ids of B, an unknown id and `abc` at each level, and an own lesson, part or item under the wrong own parent; and teacher B sends both with A's ids
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and no title of the other teacher, and no item row changes

#### Scenario: items/R8-S7 An id with encoded control characters or surrogates changes nothing
- **GIVEN** an item of teacher A
- **WHEN** teacher A sends the `PUT` with, at each path level in turn, the ids `%20`, `%01` and `%EF%BF%BF`, and then `%00`, `%0A` and the lone surrogate `%ED%A0%80`
- **THEN** the first three are 404 `NOT_FOUND`, the last three are 400 or 404 (the server may refuse such a URL before routing), none is a 5xx, and the item is unchanged

#### Scenario: items/R8-S8 Only an active teacher sets or clears the flag
- **GIVEN** an item of teacher A, an admin, a student of teacher A, a client with a CSRF cookie and no session, and teacher A who is then deactivated
- **WHEN** each sends the `PUT` and the `DELETE`, and teacher A, before the deactivation, sends both without a CSRF token
- **THEN** the admin and the student get 403 `FORBIDDEN`, the calls without a token 403 `CSRF_INVALID`, the deactivated teacher and the visitor 401 `UNAUTHENTICATED`, and the item is unchanged

#### Scenario: items/R8-S9 Checks run in a fixed order
- **GIVEN** an item of teacher A in a homework with the status `new`, a student, and a deactivated teacher
- **WHEN** the `PUT` is sent: by the student with a malformed id; by the deactivated teacher with a malformed id; by teacher A with a malformed id; by teacher A with an unknown item id; and with the real ids
- **THEN** the responses are in turn 403, 401, 404, 404 and 409 `ITEM_IN_HOMEWORK`

#### Scenario: items/R8-S10 An item of a homework not yet completed cannot be hidden
- **GIVEN** teacher A with the students "Анна Иванова" and "Boris" and four answerable items of a Russian lesson, one in a `new` homework, one in an `on review` homework, one in a `returned` homework of Boris and one only in a `completed` homework
- **WHEN** teacher A sends the `PUT` for each, and then the `DELETE` for the first
- **THEN** the first three are 409 `ITEM_IN_HOMEWORK` with no `errors` property and change neither the items nor the homework; the fourth is 200 with `teacherOnly` true; the `DELETE` is 200

#### Scenario: items/R8-S11 Hiding racing a homework create or an added item never leaves both
- **GIVEN** two runs each for a homework create and for adding an item to a `new` homework, with the test holding the teacher row of teacher A `FOR UPDATE`
- **WHEN** the flag `PUT` and the homework call are sent in both orders, each waiting at the held row before the next is sent, and the row is released
- **THEN** with the flag first it is 200 and the homework call 409 `ITEM_TEACHER_ONLY` and stores no homework item; with the homework call first it succeeds and the flag `PUT` is 409 `ITEM_IN_HOMEWORK`; never a hidden item in a homework not completed and never a 500

#### Scenario: items/R8-S12 A teacher deactivated while the call waits is refused
- **GIVEN** the test holding teacher A's user row in its own transaction
- **WHEN** teacher A sends the flag `PUT`, the test waits until it waits on that row, deactivates teacher A and commits
- **THEN** the response is 401 `UNAUTHENTICATED` and the item is not hidden

#### Scenario: items/R8-S13 Hiding racing a delete is 200 or 404
- **GIVEN** an item of teacher A, in separate runs for deleting the item, its part, its lesson and its course
- **WHEN** the delete and then the flag `PUT` are sent while the test holds the teacher row, so the delete goes first; and in another run the `PUT` goes first
- **THEN** with the delete first the `PUT` is 404 `NOT_FOUND`; with the `PUT` first it is 200 and the delete succeeds; never a 500

#### Scenario: items/R8-S14 Only ids reach the log
- **GIVEN** the log output captured and a hidden candidate item with a distinctive title and text
- **WHEN** teacher A sets the flag, clears it, and is refused with `ITEM_IN_HOMEWORK` for another such item
- **THEN** the log holds no title or payload text

### Requirement: R9 A teacher-only item is kept from students and share visitors only
A teacher-only item SHALL NOT be sent or announced to, or acted on by, a student or share visitor, as each capability states. Teacher and admin endpoints keep it; it counts toward a part's 50 items. Stored answers, vocabulary entries and completed homework rows are kept and show again once cleared. A read begun before the hide may still return it, an open media stream is not cut, and `answer-updated` for an own submit or restart committed just before may still arrive (`live-lesson` R15).

#### Scenario: items/R9-S1 Clearing the flag brings back everything kept
- **GIVEN** teacher A with the course "Русский язык для начинающих" (instruction "en", target "ru"), a student of teacher A with the native language "en" for whom a lesson of the course is open, an answered `free-text` item with a teacher comment and a verdict, a `completed` homework holding it, and a vocabulary entry added from it
- **WHEN** teacher A hides the item, then clears the flag, and the student reads the lesson, their answers, progress, the homework and their vocabulary after each step
- **THEN** while hidden the item, its answer and its `itemId` are absent from all five reads; after clearing all five equal what they were before, with the same answer, verdict and comment

#### Scenario: items/R9-S2 The teacher still has the hidden item everywhere, and it counts toward 50
- **GIVEN** a part of teacher A with 50 items, one of them a hidden `image` item with an uploaded file
- **WHEN** teacher A lists the part, reads the file and adds another item, and an admin reads the lesson (admin-content R3)
- **THEN** the list and the admin read hold all 50 items, the hidden one with `teacherOnly` true; the file is 200 for both; the add is 409 `ITEM_LIMIT_REACHED`

### Requirement: R13 A teacher sets and clears the hint of an item
`PUT` with `{text}` and `DELETE` on `.../parts/{partId}/items/{itemId}/hint` SHALL set and clear `hint` (null on create) of the caller's item, in any homework or answer state, and return 200 with the item as R1, also on a repeat. `version` stays; `updatedAt` is now. `text` is 1 to 500 UTF-16 units, not blank, stored as sent. Checks: 403, 401, malformed id 404, body 400, unknown or mismatched id 404. The hint is not part of an answer; a write sends `content-changed` (`live-lesson` R19).

#### Scenario: items/R13-S1 Set the hint of an English item, replace it and send it again
- **GIVEN** teacher A with the course "English B1" (instruction "en", target "en") with a part holding the `theory` items "Rule" (position 1) and "Task" (position 2), created at a time T with `version` 1, and the clock advanced by one hour
- **WHEN** teacher A sends `PUT` `.../parts/{partId}/items/{itemId}/hint` for "Rule" with `{"text": "Think of the third person."}`, advances the clock by one hour and sends `{"text": "Add -s or -es."}`, advances the clock by one hour and sends the same text again, and lists the part
- **THEN** the three responses are 200 with exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `answersSuggested`, `position`, `version`, `createdAt` and `updatedAt`, `hint` is the text just sent, `answersSuggested` is false, the title, payload, `position` 1, `version` 1 and `createdAt` T are unchanged, and `updatedAt` is T plus one, two and then three hours
- **AND** the list shows "Rule" with the hint "Add -s or -es." and "Task" with `hint` null and `updatedAt` T, and the `updatedAt` of the part, the lesson and the course is unchanged

#### Scenario: items/R13-S2 Clear the hint of a Russian item, again, and on an item that never had one
- **GIVEN** teacher A with the course "Литература 9 класс" (instruction "ru", no target) with a part holding the `theory` items "Правило" with the hint "Вспомните падежи." and "Задание" without a hint, both at a time T, and the clock advanced by one hour
- **WHEN** teacher A sends `DELETE` `.../parts/{partId}/items/{itemId}/hint` for "Правило", advances the clock by one hour and repeats it, and sends it for "Задание"
- **THEN** every response is 200 with `hint` null and `version` 1, `updatedAt` is T plus one hour, then T plus two hours twice, and the Cyrillic titles and payloads are unchanged

#### Scenario: items/R13-S3 The text is stored and returned exactly as sent
- **GIVEN** three Russian items of teacher A
- **WHEN** teacher A sends the `PUT` for the first with the text "  Вспомните правило:\r\n\tёж <b>и</b> **ёлка**\u0001  " (JSON escapes: two leading and two trailing spaces, a CRLF, a tab and the character U+0001), for the second with the text "\u200B" (only a zero-width space) and for the third with the text "\u0435\u0308лка" (a decomposed "ё"), and lists the part
- **THEN** the three responses are 200, and each `hint` in the response, in the list and in the stored row is exactly the text sent: nothing is trimmed, normalised or removed, and the markup stays plain text

#### Scenario: items/R13-S4 The length is 1 to 500 UTF-16 units of the text as sent
- **GIVEN** an item of teacher A
- **WHEN** teacher A sends the `PUT` with, in turn, the text "я", 500 letters "a" and 250 emoji "🙂" (500 units); then 501 letters "a", 250 emoji and one letter, and one space, 498 letters "я" and two spaces
- **THEN** the first three are 200 with `hint` exactly the text; the last three are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "text", code: "TOO_LONG"}]` (nothing is trimmed before counting) and the stored hint is still the 250 emoji

#### Scenario: items/R13-S5 A missing, blank, wrongly typed or unreadable body changes nothing
- **GIVEN** an item of teacher A with the hint "Old hint" and `updatedAt` T
- **WHEN** teacher A sends the `PUT` with the JSON bodies `{}`, `{"text": null}`, and the texts "", "  \n\r\n ", "\u00a0" and 501 spaces; then `text` `1`, `true`, `["a"]` and `{"a": "b"}`; then the texts "a\u0000b" and "a\ud800b" (JSON escapes: a NUL and a lone surrogate); then no body, `{`, `[]` and `null`; and `{"text": "New"}` as `text/plain`
- **THEN** the first six are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "text", code: "REQUIRED"}]` (also for 501 spaces), the next four have `[{field: "text", code: "INVALID_TYPE"}]` and the next two `[{field: "text", code: "INVALID_FORMAT"}]`; the next four are 400 `MALFORMED_REQUEST` with no `errors`; the last is 415 `UNSUPPORTED_MEDIA_TYPE`; no body has a `rejectedValue`; the hint is still "Old hint" and `updatedAt` still T

#### Scenario: items/R13-S6 Unknown properties and the query are ignored, and DELETE reads no body
- **GIVEN** an item of teacher A with `version` 1
- **WHEN** teacher A sends the `PUT` with the body `{"text": "Hint", "hint": "other", "teacherId": "x", "version": 99}` and the query `?text=a&text=b&y=%zz`; then the `DELETE` with the same query and the body `{"text": "keep"}`; then sets the hint again and sends the `DELETE` with the body `{` as `text/plain`
- **THEN** the `PUT` is 200 with `hint` "Hint" and `version` 1, and both `DELETE` calls are 200 with `hint` null

#### Scenario: items/R13-S7 Creating and editing never set or clear the hint
- **GIVEN** teacher A with a part and a `theory` item with the hint "Old hint" and `version` 1
- **WHEN** teacher A adds a `theory` item with the extra body field `hint` "New", edits the first item with `{"version": 1, "payload": {"text": "Новый текст"}, "hint": "Other"}`, and adds a `theory` item with the payload `{"text": "a", "hint": "b"}`
- **THEN** the add is 201 with `hint` null; the edit is 200 with `hint` "Old hint", `version` 2 and the new text; the third is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]` (items R2) and stores nothing

#### Scenario: items/R13-S8 Moves, the teacher-only flag and edits keep the hint
- **GIVEN** an item of teacher A with a hint, and other own parts in the same lesson and in a lesson of a second course of the same language pair
- **WHEN** teacher A moves it to another position (R6), to the other part and to the lesson of the other course (R10), sets the teacher-only flag, sends the hint `PUT` with a new text on the hidden item, clears the flag and edits the item (R4); and an admin reads that lesson (admin-content R3)
- **THEN** every response up to the hint `PUT` is 200 with the first hint; the hint `PUT` is 200 with `teacherOnly` true and the new text; clearing, editing and the admin read return the new text

#### Scenario: items/R13-S9 A foreign, unknown, malformed or mismatched id is not found at every level
- **GIVEN** teacher A with two courses, lessons, parts and items of their own, and teacher B with a course, lesson, part and item with a hint
- **WHEN** teacher A sends the `PUT` with a valid body and the `DELETE` with, in turn, B's course, B's lesson, B's part and B's item among own ids, all four ids of B, an unknown id and `abc` at each level, and an own lesson, part or item under the wrong own parent; teacher B sends both with A's ids; and teacher A sends both with, at each path level in turn, the ids `%20`, `%01` and `%EF%BF%BF`, and then `%00`, `%0A` and the lone surrogate `%ED%A0%80`
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and no title or hint of the other teacher, except that the last three ids may give 400 or 404 (the server may refuse such a URL before routing); none is a 5xx and no item row changes

#### Scenario: items/R13-S10 Only an active teacher sets or clears the hint
- **GIVEN** an item of teacher A with a hint, an admin, a student of teacher A, a client with a CSRF cookie and no session, and teacher A who is then deactivated
- **WHEN** each sends the `PUT` and the `DELETE`, and teacher A, before the deactivation, sends both without a CSRF token
- **THEN** the admin and the student get 403 `FORBIDDEN`, the calls without a token 403 `CSRF_INVALID`, the deactivated teacher and the visitor 401 `UNAUTHENTICATED`, and the item is unchanged

#### Scenario: items/R13-S11 Checks run in a fixed order
- **GIVEN** an item of teacher A, an item of teacher B, a student, and a deactivated teacher
- **WHEN** the `PUT` with the body `{}` is sent by the student with a malformed item id, by the deactivated teacher with a malformed item id, by teacher A with a malformed item id, and by teacher A with an unknown and with B's item id; the `PUT` with a valid body is sent by teacher A with the unknown and with B's item id; and the `DELETE` is sent by the student and the deactivated teacher with a malformed item id, and by teacher A with a malformed and an unknown item id
- **THEN** the `PUT` responses with `{}` are in turn 403, 401, 404, and 400 `REQUIRED` twice; the valid `PUT` calls are 404; the `DELETE` responses are 403, 401, 404 and 404

#### Scenario: items/R13-S12 A teacher deactivated while the call waits is refused
- **GIVEN** an item of teacher A without a hint, and the test holding teacher A's user row in its own transaction
- **WHEN** teacher A sends the hint `PUT`, the test waits until it waits on that row, deactivates teacher A and commits
- **THEN** the response is 401 `UNAUTHENTICATED` and the item has no hint

#### Scenario: items/R13-S13 Setting a hint racing a delete or an edit of the item
- **GIVEN** items of teacher A, one for each run, each in its own course, and the test holding the teacher row
- **WHEN** the hint `PUT` and a delete (in separate runs of the item, its part, its lesson and its course) are sent in both orders, and the hint `PUT` and an edit of the item (R4) in both orders, each waiting at the held row before the next is sent, and the row is released
- **THEN** with the delete first it succeeds and the `PUT` is 404 `NOT_FOUND`; with the `PUT` first it is 200 and the delete succeeds; in both edit orders both calls are 200 and the stored item has the new payload, the new hint and `version` 2; never a 500

#### Scenario: items/R13-S14 A hint is not part of an answer, sends content-changed and adds no translatable words
- **GIVEN** an open English lesson (instruction "en", target "en") of teacher A with a gap-fill item without the word "chimney", a student with the native language "ru" whose answer to it is stored, a `new` homework holding it, and the student's and the teacher's live event streams open for that lesson; and, in another lesson with no live session, another answered item in an `on review` and one in a `completed` homework
- **WHEN** teacher A sends the `PUT` with the text "Think of a chimney.", the student and the teacher read the answers, the student reads the lesson and translates the selection "chimney" with the context "chimney" for that item; and teacher A sends the `PUT` and then the `DELETE` for the items of the `on review` and the `completed` homework
- **THEN** the `PUT` is 200; both answer reads equal what they were before (`itemChanged` false and no hint); each of the two streams receives exactly one `content-changed` whose data is exactly `{}` and no other event besides `ping`; the lesson read shows the hint; and the translation is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "context", code: "NOT_IN_ITEM"}]`; for both other items the `PUT` is 200 with the hint and the `DELETE` 200 with `hint` null

#### Scenario: items/R13-S15 Only ids reach the log
- **GIVEN** the log output captured and an item of teacher A
- **WHEN** teacher A sets a hint with a distinctive text, clears it, and is refused with `TOO_LONG` for 501 units that hold the distinctive text
- **THEN** the responses are 200, 200 and 400 `VALIDATION_FAILED` with `TOO_LONG`, the log has a line with the teacher id and the item id for the set and for the clear, and it holds no part of the hint texts

### Requirement: R12 A teacher sets and clears the attempt limit of an item
`PUT {maxAttempts}` and `DELETE` on `.../items/{itemId}/attempts` SHALL set and clear `maxAttempts` (1 to 10; on create R14; per unit, `answers` R31) of the caller's item in any homework or answer state: 200, the item as R1. An add ignores a sent value. `version` stays, `updatedAt` is now, `content-changed` is sent. Unless checked automatically (item-test R5), `PUT` is 400 `INVALID_FORMAT` at `maxAttempts`, `DELETE` changes and sends nothing and an edit to unchecked clears it. Order: R12-S4.

#### Scenario: items/R12-S1 Set, lower and clear the limit of an English and a Russian item
- **GIVEN** teacher A with an English part holding the gap-fill items "Cats" and "Dogs" and a Russian part holding the true-false item "Верно или нет", all created at a time T with `version` 1 and no limit
- **WHEN** for "Cats" and for "Верно или нет", with the clock advanced by one hour before each call, teacher A sends `PUT` `.../items/{itemId}/attempts` with `{"maxAttempts": 3}`, the same again, `{"maxAttempts": 1}`, then `DELETE` twice, listing the part after the third call and at the end
- **THEN** the five responses are 200 with exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `answersSuggested`, `position`, `version`, `createdAt` and `updatedAt`, `maxAttempts` is 3, 3, 1, null and null, `version` stays 1, title, payload, position and `createdAt` are unchanged and `updatedAt` is the time of each call
- **AND** the list shows the value of the last call before it, "Dogs" keeps `maxAttempts` null and `updatedAt` T, and the `updatedAt` of the part, the lesson and the course is unchanged

#### Scenario: items/R12-S2 Only a whole number from 1 to 10 is accepted
- **GIVEN** a gap-fill item of teacher A with `maxAttempts` 4 and `updatedAt` T
- **WHEN** teacher A sends the `PUT` with `maxAttempts` 1 and 10; then 0, 11 and -1; then `{}` and `{"maxAttempts": null}`; then 3.0, 3.5, "3", true, [], {} and 99999999999999; then no body, `{`, `[]` and `null`; then `{"maxAttempts": 2}` as `text/plain`; and last `{"maxAttempts": 5, "version": 9, "extra": true}` with the query `?maxAttempts=9&maxAttempts=x`
- **THEN** 1 and 10 are 200 and stored; 0, 11 and -1 are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "maxAttempts", code: "INVALID_FORMAT"}]`, the next two `[{field: "maxAttempts", code: "REQUIRED"}]`, the next seven `[{field: "maxAttempts", code: "INVALID_TYPE"}]`; the next four are 400 `MALFORMED_REQUEST` with no `errors`; `text/plain` is 415; none of the refused requests changes the item; the last is 200 with `maxAttempts` 5 and `version` 1

#### Scenario: items/R12-S3 A type that is not checked automatically has no limit
- **GIVEN** teacher A with one item of each of the types theory, link, video, image, audio, embed, wordlist, free-text, voice-recording and photo-answer, all with `updatedAt` T
- **WHEN** teacher A sends the `PUT` with `{"maxAttempts": 2}` and then the `DELETE` to each, with the clock advanced by one hour
- **THEN** every `PUT` is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "maxAttempts", code: "INVALID_FORMAT"}]`, every `DELETE` is 200 with the item and `maxAttempts` null, and each item keeps `updatedAt` T and `maxAttempts` null

#### Scenario: items/R12-S4 Only the owning teacher reaches the limit, and the checks keep their order
- **GIVEN** teacher A with two courses, each with a lesson, a part and a gap-fill item with `maxAttempts` 2, teacher B with the same, a student, an admin and a client with no session
- **WHEN** the student, the admin and the client send the `PUT` and the `DELETE` for A's item; teacher B sends them with A's ids, and with B's course, lesson and part and A's item, with B's course and lesson and A's part, and with B's course and A's lesson; teacher A sends them with an unknown id and with "abc" at each of the four levels, and with own ids that do not belong together at each level; teacher A sends `{"maxAttempts": 0}` to "abc" and to B's item, and `{"maxAttempts": 2}` to B's theory item
- **THEN** the student and the admin get 403 `FORBIDDEN`, the client 401 `UNAUTHENTICATED`, "abc" 404 `NOT_FOUND` even with the invalid body, the invalid body with B's ids 400 `VALIDATION_FAILED`, and every other request the same 404 `NOT_FOUND` with no `errors` (B's theory item too, not 400); no item changes

#### Scenario: items/R12-S5 The limit can be changed whatever the answers and homework are, and changes no answer
- **GIVEN** an English and a Russian gap-fill item of teacher A, both answered by a student, the English one in an `on review` homework and in a `completed` one, the Russian one teacher-only, with teacher A's event stream and the student's open on an active session of the English item's lesson
- **WHEN** teacher A sets `maxAttempts` 5, raises it to 10, lowers it to 1 and clears it on both items, then sets 3, and an admin reads the lessons (`admin-content` R3)
- **THEN** every response is 200, both items keep `version` 1, the answer rows are unchanged, the teacher's results (`answers` R9) show `itemChanged` false, each stream receives exactly one `content-changed` for each write of the English item, each read before the next write, and no other event besides `ping`, and nothing for the Russian item, whose lesson has no session, and the admin read shows `maxAttempts` 3

#### Scenario: items/R12-S6 Other writes keep the limit, and an add never sets one
- **GIVEN** a gap-fill item of teacher A with `maxAttempts` 3, and two own parts, lessons and courses of the same language pair
- **WHEN** teacher A edits its payload and title, sets a hint, sets and clears the teacher-only flag, moves it to another position, to another part, to another lesson and to another course, and then adds a new gap-fill item with the extra body field `maxAttempts` 7
- **THEN** every response for the item shows `maxAttempts` 3, and the add is 201 with `maxAttempts` 3, the default of R14 and not the 7 of the body

#### Scenario: items/R12-S7 A limit set racing the teacher's deactivation is 401
- **GIVEN** a gap-fill item of teacher A, and the test holding an uncommitted deactivation of teacher A
- **WHEN** teacher A sends the `PUT`, the test sees it waiting and commits
- **THEN** the response is 401 `UNAUTHENTICATED` and the item has no limit

#### Scenario: items/R12-S8 A limit set racing a delete or an edit of the item loses nothing
- **GIVEN** a gap-fill item of teacher A, the test holding its part row `FOR UPDATE`
- **WHEN** in one run the item `DELETE` and then the limit `PUT` wait and the row is released; in two more runs the limit `PUT` and an item edit wait, in each order
- **THEN** in the first run the delete is 204 and the `PUT` 404; in the others both are 200 and the stored item has both the new limit and the new payload

### Requirement: R14 A new automatically checked item gets an attempt limit of 3
Whatever creates a new item (editor add, import) SHALL store and return `maxAttempts` 3 when the item is checked automatically (type, and item-test R5), else null. A copy (content-copy, content-sharing) and a move keep the stored value, null included, and an edit never sets one. The migration that ships this sets 3 on each existing automatically checked item with no limit and changes no answer, `version` or `updatedAt`; no test proves only that it ran.

#### Scenario: items/R14-S1 Each automatically checked type gets 3, in English and Russian
- **GIVEN** teacher A with an English part and a Russian part
- **WHEN** teacher A adds to each part one item of each of the types gap-fill, gap-fill-word-box, dropdown, test (checked), numeric, true-false, matching, sort, reorder and label-pictures, and lists the parts
- **THEN** every add is 201 with `maxAttempts` 3 and `version` 1, and every listed item has `maxAttempts` 3

#### Scenario: items/R14-S2 An item that is not checked automatically gets no limit
- **GIVEN** teacher A with a part
- **WHEN** teacher A adds one item of each of the types theory, link, video, image, audio, embed, wordlist, free-text, voice-recording and photo-answer and a `test` item with `"unchecked": true`, and lists the part
- **THEN** every add is 201 and every item, in the responses and in the list, has `maxAttempts` null

#### Scenario: items/R14-S3 A page saved from an import follows the same rule
- **GIVEN** teacher A with an import whose drafted page holds a gap-fill exercise and a theory block
- **WHEN** the draft run saves the page into a lesson (content-import R15) and teacher A lists its items
- **THEN** the gap-fill item has `maxAttempts` 3 and the theory item `maxAttempts` null

#### Scenario: items/R14-S4 An edit never sets the limit again
- **GIVEN** two gap-fill items just added by teacher A, with `maxAttempts` 3
- **WHEN** teacher A removes the limit of the first and sets 7 on the second, then edits the payload of both
- **THEN** both edits are 200 with `version` 2, the first item has `maxAttempts` null and the second 7

#### Scenario: items/R14-S5 A copy keeps the value of the source, null included
- **GIVEN** an English and a Russian lesson of teacher A, each with a gap-fill item with `maxAttempts` 7 and one with no limit, a second part in each and a third lesson of teacher A, and teacher B with a lesson link to each of the first two
- **WHEN** teacher A copies each of the two lessons (content-copy R1) and teacher B copies each shared lesson (content-sharing), and teacher A then moves each source item with no limit to the second part of its lesson and then to the third lesson
- **THEN** every copy has the items with `maxAttempts` 7 and null as the source, none with 3
- **AND** every move is 200 and each moved item keeps `maxAttempts` null

#### Scenario: items/R14-S6 A test that becomes checked later keeps no limit
- **GIVEN** teacher A with a `test` item added checked, so with `maxAttempts` 3, and a `test` item added with `"unchecked": true`
- **WHEN** teacher A edits the first to unchecked and then back to checked, and edits the second to checked
- **THEN** every edit is 200 and both items have `maxAttempts` null

### Requirement: R15 An item remembers that the model proposed its answers
A page draft (`content-import` R15) SHALL set an item's `answersSuggested` true for a block with `answerSource` "suggested": the model proposed at least one answer. A new item is otherwise false; a sent value is ignored. Copies, moves and hint, attempt limit and teacher-only calls keep it; R16 clears it. The teacher item calls, R12's included, and the admin lesson read return it, besides the properties their scenarios list; no student, share, homework or live response does. It blocks nothing.

#### Scenario: items/R15-S1 A page draft sets it for each block
- **GIVEN** teacher A with an English course and a ready import of one page whose layout is, in reading order, a gap fill, a true or false exercise, a theory block and a second gap fill
- **WHEN** the draft runs with the answers: a gap fill of the text "The baker bakes ", a gap with the answers ["bread"] and the text " every morning." with `answerSource` "suggested"; a true or false exercise with `answerSource` "page"; a theory text; and, for the second gap fill, `answerSource` "suggested" with only the text "The shop is closed." and no gap, which the item rules refuse; and teacher A lists the items of "Page 1"
- **THEN** the items are `gap-fill`, `true-false`, `theory` and `image` with `answersSuggested` true, false, false and false, and each stored flag is the same

#### Scenario: items/R15-S2 A Russian page keeps the two sources apart
- **GIVEN** teacher A with a Russian course and a ready import of one page with a matching block, a gap fill and a theory block
- **WHEN** the draft runs with the pairs `{left "мука́", right "тесто"}` and `{left "печь", right "ещё горячая"}` and `answerSource` "suggested", the gap fill "Пекарь печёт " + gap ["хлеб"] + " по утрам." with `answerSource` "page", and the theory text "Пекарь встаёт рано.", and teacher A lists the items
- **THEN** the matching item has `answersSuggested` true and the other two false, and the Cyrillic payloads are stored as answered

#### Scenario: items/R15-S3 Joined and cut accepted answers keep the flag
- **GIVEN** teacher A with an English page of one gap-fill block
- **WHEN** the draft runs with `answerSource` "suggested", the text "I ", a gap with the answers ["can't", "can’t", "cannot", "could not", "can not", "am unable to", "may not"] and the text " go."
- **THEN** the stored gap has exactly the answers ["can't", "cannot", "could not", "can not", "am unable to"] (`content-import` R22) and the item has `answersSuggested` true

#### Scenario: items/R15-S4 An item added by hand or from a region draft is false, and a sent value is ignored
- **GIVEN** teacher A with a part and a ready import with a page
- **WHEN** teacher A adds a gap fill by hand with the extra body field `answersSuggested` true; extracts a region as `gap-fill`, gets `answerSource` "suggested" and adds the returned `payload`, again with `answersSuggested` true; and edits the first item with `{"version": 1, "payload": <the same payload>, "answersSuggested": true}`
- **THEN** both adds are 201 and the edit is 200, each with `answersSuggested` false, and both stored flags are false

#### Scenario: items/R15-S5 The teacher item responses carry the flag
- **GIVEN** teacher A with a part with a gap fill "Flagged" and a theory item "Plain", the flag of "Flagged" stored true, and another own part in the same lesson
- **WHEN** teacher A lists the part; moves "Flagged" to position 2; sends the `PUT` and the `DELETE` of its teacher-only flag, of its hint (with a text) and of its attempt limit (5); and moves it to the other part
- **THEN** every response is 200; the list shows `answersSuggested` true for "Flagged" and false for "Plain", and each of the other responses, the two attempt limit ones with `maxAttempts` 5 and null included, has `answersSuggested` true

#### Scenario: items/R15-S6 Moves, hint, attempt limit and teacher-only keep the stored flag
- **GIVEN** a gap fill of teacher A with the flag stored true, another part of the same lesson and a part in a lesson of another course of the same language pair
- **WHEN** teacher A moves it to another position, to the other part and to the lesson of the other course, sets and clears its teacher-only flag, sets and clears its hint, and sets and clears its attempt limit
- **THEN** every call is 200 and after each the stored flag is true

#### Scenario: items/R15-S7 The admin lesson read carries it
- **GIVEN** an English and a Russian item of teacher A in one lesson, the first with the flag stored true
- **WHEN** an admin reads the lesson (`admin-content` R3)
- **THEN** the response is 200 and the first item has `answersSuggested` true and the second false

#### Scenario: items/R15-S8 The student lesson and the share previews do not carry it
- **GIVEN** a student with an open lesson of teacher A whose item has the flag true, a lesson link and a course link to it, and teacher B
- **WHEN** the student reads the lesson, and teacher B opens the lesson preview and the preview of the lesson under the course link
- **THEN** each response is 200 with the item and none holds `answersSuggested`

#### Scenario: items/R15-S9 The student homework and the live state do not carry it
- **GIVEN** a student with a homework holding a flagged item of teacher A, and an active live session on that item's lesson with the focus on the item
- **WHEN** the student reads the homework and the live state
- **THEN** both responses are 200, name the item and hold no `answersSuggested`

#### Scenario: items/R15-S10 A lesson copy keeps each value
- **GIVEN** teacher A with an English lesson with a gap fill whose flag is true, a gap fill whose flag is false and an image item whose flag is true
- **WHEN** teacher A copies the lesson (content-copy R1)
- **THEN** the response is 201 and the three items of the copy have the flags true, false and true at the positions of the originals, which keep theirs

#### Scenario: items/R15-S11 A share copy of a lesson keeps each value
- **GIVEN** teacher A with a lesson link to a Russian lesson with a gap fill whose flag is true, a gap fill whose flag is false and an image item whose flag is true, and teacher B
- **WHEN** teacher B copies the shared lesson (content-sharing R7)
- **THEN** the response is 201, the copied items have the flags true, false and true (the image with teacher B's own file), and teacher A's are unchanged

#### Scenario: items/R15-S12 A share copy of a course keeps each value
- **GIVEN** teacher A with a course link to a course with two lessons, each with a gap fill whose flag is true and one whose flag is false, and teacher B
- **WHEN** teacher B copies the course
- **THEN** the response is 201 and in both copied lessons the flags are true and false as in the source

#### Scenario: items/R15-S13 The flag blocks nothing
- **GIVEN** a student of teacher A, and a flagged gap fill with one gap accepting "bread" in a hidden part
- **WHEN** teacher A shows the part, creates a homework with the item, starts a live session on the lesson and puts the focus on the item, and the student reads the lesson and submits `{"answer": ["bread"]}` to the item (`answers` R2)
- **THEN** the calls succeed as for an item without the flag (200, 201, 201, 204, 200 and 200), the student reads the item, the submit returns exactly `itemId`, `result` "correct", `submittedAt`, `complete` true and `units` (`answers` R32), and the stored flag stays true

### Requirement: R16 A teacher confirms proposed answers, and an edit clears the flag
`DELETE .../parts/{partId}/items/{itemId}/answers-suggested` SHALL set `answersSuggested` false on the caller's item, in any homework or answer state, and return 200 with the item as R1, also on a repeat; body and query are ignored. `version` stays; `updatedAt` is now; no live event. A successful edit (R4) sets it false too, whatever it changes; a refused one keeps it. Checks: 403, 401, malformed id 404, unknown or mismatched id 404.

#### Scenario: items/R16-S1 Clear the flag of an English item
- **GIVEN** teacher A with a part with the gap fills "Bread" and "Cakes", both with the flag true, `version` 1, created at a time T, "Bread" with a hint, and the clock advanced by one hour
- **WHEN** teacher A sends the `DELETE` for "Bread" and lists the part
- **THEN** the response is 200 with exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `answersSuggested`, `position`, `version`, `createdAt` and `updatedAt`, `answersSuggested` false, `version` 1, `updatedAt` T plus one hour, and the payload, title, hint and attempt limit as before
- **AND** the list shows "Cakes" still with `answersSuggested` true and `updatedAt` T

#### Scenario: items/R16-S2 Repeat, and an item that never had the flag
- **GIVEN** a Russian gap fill with the flag true and one with the flag false, both at a time T, and the clock advanced by one hour
- **WHEN** teacher A sends the `DELETE` for the first, advances the clock by one hour and repeats it, and sends it for the second
- **THEN** every response is 200 with `answersSuggested` false and `version` 1, `updatedAt` is T plus one hour, then T plus two hours twice, and the Cyrillic payloads are unchanged

#### Scenario: items/R16-S3 A successful edit clears the flag
- **GIVEN** three flagged gap fills of teacher A with `version` 1
- **WHEN** teacher A edits the first with a new payload, the second with the same payload and a new title, and the third with the same payload and no title
- **THEN** every response is 200 with `version` 2 and `answersSuggested` false, and each stored flag is false

#### Scenario: items/R16-S4 A refused edit keeps the flag
- **GIVEN** a flagged gap fill of teacher A with `version` 2
- **WHEN** teacher A edits it with `version` 1 and a valid payload, then with `version` 2 and the payload `{}`, then with `version` 2, a valid payload and the title "!!!"
- **THEN** the responses are 409 `VERSION_CONFLICT`, 400 `VALIDATION_FAILED` and 400 `VALIDATION_FAILED`, and the stored item is unchanged, its flag true

#### Scenario: items/R16-S5 Foreign, unknown, malformed and mismatched ids are not found
- **GIVEN** teacher A with two courses, lessons, parts and flagged items of their own, and teacher B with a course, lesson, part and flagged item
- **WHEN** teacher A sends the `DELETE` with, in turn, B's course, B's lesson, B's part and B's item among own ids, all four ids of B, an unknown id and `abc` at each level, and an own lesson, part or item under the wrong own parent; and teacher B sends it with A's ids
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and nothing of the other teacher's item, and no item row changes

#### Scenario: items/R16-S6 Only an active teacher clears the flag
- **GIVEN** a flagged item of teacher A, an admin, a student of teacher A, a client with a CSRF cookie and no session, and teacher A who is then deactivated
- **WHEN** each sends the `DELETE`, and teacher A, before the deactivation, sends it without a CSRF token
- **THEN** the admin and the student get 403 `FORBIDDEN`, the call without a token 403 `CSRF_INVALID`, the deactivated teacher and the visitor 401 `UNAUTHENTICATED`, and the item is unchanged

#### Scenario: items/R16-S7 Checks run in a fixed order
- **GIVEN** a flagged item of teacher A, a student, and a deactivated teacher
- **WHEN** the `DELETE` is sent by the student with a malformed item id, by the deactivated teacher with a malformed item id, and by teacher A with a malformed and with an unknown item id
- **THEN** the responses are in turn 403, 401, 404 and 404

#### Scenario: items/R16-S8 An item of an open homework is cleared, and body and query are ignored
- **GIVEN** teacher A with a flagged gap fill in a `new` homework, to which the student has submitted `{"answer": ["bread"]}`, and another flagged item, teacher-only and in no homework
- **WHEN** teacher A sends for each the `DELETE` with the JSON body `{"answersSuggested": true, "version": 9}` and the query `?answersSuggested=true&x=%zz`
- **THEN** both responses are 200 with `answersSuggested` false and `version` 1, `teacherOnly` false for the first and true for the second; the homework still holds the first item, the `answers` rows are unchanged in every column, and the second item stays teacher-only

#### Scenario: items/R16-S9 Clearing sends no live event
- **GIVEN** an active live session on a lesson of teacher A with a flagged item, the teacher's and the student's event streams open
- **WHEN** teacher A sends the `DELETE`, then sets a hint on the item
- **THEN** the `DELETE` is 200 and after it each stream receives only keepalive comments for a few heartbeats; then the hint is 200 and each stream receives exactly one `content-changed`

#### Scenario: items/R16-S10 Clearing racing an edit of the item
- **GIVEN** flagged items of teacher A, one for each run, and the test holding teacher A's user row
- **WHEN** the `DELETE` and an edit of the item (R4, `version` 1) are sent in both orders, each waiting at the held row before the next is sent, and the row is released
- **THEN** in both orders both calls are 200, and the stored item has the new payload, `version` 2 and the flag false

#### Scenario: items/R16-S11 Two clears at once
- **GIVEN** a flagged item of teacher A and the test holding teacher A's user row
- **WHEN** two `DELETE` calls wait at the row and it is released
- **THEN** both are 200 with `answersSuggested` false and the stored flag is false

#### Scenario: items/R16-S12 Clearing racing a delete of the item
- **GIVEN** flagged items of teacher A, one for each run, and the test holding teacher A's user row
- **WHEN** the `DELETE` of the flag and the delete of the item are sent in both orders, each waiting before the next, and the row is released
- **THEN** with the delete first it is 204 and the clear 404 `NOT_FOUND`; with the clear first it is 200 and the delete 204; never a 500

#### Scenario: items/R16-S13 A teacher deactivated while the call waits is refused
- **GIVEN** a flagged item of teacher A, and the test holding teacher A's user row in its own transaction
- **WHEN** teacher A sends the `DELETE`, the test waits until it waits on that row, deactivates teacher A and commits
- **THEN** the response is 401 `UNAUTHENTICATED` and the flag is still true

#### Scenario: items/R16-S14 An editor opened before a clear still saves
- **GIVEN** a flagged item of teacher A whose `version` 1 the teacher has read
- **WHEN** teacher A sends the `DELETE` and then an edit with `version` 1 and a new payload
- **THEN** both are 200, and the stored item has the new payload, `version` 2 and the flag false

#### Scenario: items/R16-S15 Only ids reach the log
- **GIVEN** the log output captured and a flagged item of teacher A with a distinctive title and text
- **WHEN** teacher A sends the `DELETE`
- **THEN** the log has a line with the teacher id and the item id, and holds no part of the title or payload
