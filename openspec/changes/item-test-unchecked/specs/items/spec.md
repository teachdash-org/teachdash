# Spec Delta

## MODIFIED Requirements

### Requirement: R4 A teacher edits an item's payload and title with its version
`PATCH .../parts/{partId}/items/{itemId}` with `{version, payload, title}` SHALL replace the payload and title of the caller's item together, 200 with the item (R1). The title follows R1; a missing or null `title` clears it. A success adds 1 to `version` and sets `updatedAt` to now even if unchanged; nothing else changes (R4-S1), but an unchecked item loses its limit (R12). A stale `version` gives 409 `VERSION_CONFLICT`, no `errors`, no payload. Checks run in the order of R4-S8.

#### Scenario: items/R4-S1 Edit an English item: the payload is replaced, the type and position are kept
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with a part with the items "One" and "Two" and a third item of the type `test-note` at position 3 with the payload `{"text": "Read the story aloud.", "hint": "Page 3"}`, all created at a time T with `version` 1, a teacher B, and the clock advanced by one hour
- **WHEN** teacher A edits the third item with `{"version": 1, "payload": {"text": "Read it twice."}, "type": "poll", "position": 1, "teacherId": <teacher B's id>}`, then advances the clock by one more hour and edits it with `{"version": 2, "payload": {"text": "Read it twice."}}`
- **THEN** the first response is 200 with the same `id`, the type `test-note`, the payload exactly `{"text": "Read it twice."}` (replaced, not merged: no `hint`, no `"hint": null`), `position` 3, `version` 2, `createdAt` T and `updatedAt` T plus one hour, `title` null and exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `position`, `version`, `createdAt` and `updatedAt`, the second is 200 with `version` 3 and `updatedAt` T plus two hours (the payload is unchanged and the version still increases), the stored item has the same type, payload, `version` and times, listing the part shows the new payload at position 3 with `version` 2 after the first edit (and `version` 3 after the second), the items "One" and "Two" keep their positions, `version` 1 and `updatedAt` T, and the `updatedAt` of the part, the lesson and the course is unchanged
- **AND** `teacherOnly` is false and `hint` and `maxAttempts` null in both responses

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

### Requirement: R12 A teacher sets and clears the attempt limit of an item
`PUT` with `{maxAttempts}` and `DELETE` on `.../parts/{partId}/items/{itemId}/attempts` SHALL set and clear `maxAttempts` (1 to 10, null on create) of the caller's item, in any homework or answer state, and return 200 with the item as R1. `version` stays; `updatedAt` is now; no live event. On a type or item (item-test R5) not checked automatically `PUT` is 400 `INVALID_FORMAT` at `maxAttempts` and `DELETE` changes nothing; an edit making an item unchecked clears its limit. Check order: R12-S4.

#### Scenario: items/R12-S1 Set, lower and clear the limit of an English and a Russian item
- **GIVEN** teacher A with an English part holding the gap-fill items "Cats" and "Dogs" and a Russian part holding the true-false item "Верно или нет", all created at a time T with `version` 1 and no limit
- **WHEN** for "Cats" and for "Верно или нет", with the clock advanced by one hour before each call, teacher A sends `PUT` `.../items/{itemId}/attempts` with `{"maxAttempts": 3}`, the same again, `{"maxAttempts": 1}`, then `DELETE` twice, listing the part after the third call and at the end
- **THEN** the five responses are 200 with exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `position`, `version`, `createdAt` and `updatedAt`, `maxAttempts` is 3, 3, 1, null and null, `version` stays 1, title, payload, position and `createdAt` are unchanged and `updatedAt` is the time of each call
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
- **GIVEN** an English and a Russian gap-fill item of teacher A, both answered by a student, the English one in an `on review` homework and in a `completed` one, the Russian one teacher-only, with teacher A's event stream and the student's open on an active session
- **WHEN** teacher A sets `maxAttempts` 5, raises it to 10, lowers it to 1 and clears it on both items, then sets 3, and an admin reads the lessons (`admin-content` R3)
- **THEN** every response is 200, both items keep `version` 1, the answer rows are unchanged, the teacher's results (`answers` R9) show `itemChanged` false, no stream receives an event, and the admin read shows `maxAttempts` 3

#### Scenario: items/R12-S6 Other writes keep the limit, and an add never sets one
- **GIVEN** a gap-fill item of teacher A with `maxAttempts` 3, and two own parts, lessons and courses of the same language pair
- **WHEN** teacher A edits its payload and title, sets a hint, sets and clears the teacher-only flag, moves it to another position, to another part, to another lesson and to another course, and adds an item with the extra body field `maxAttempts` 3
- **THEN** every response for the item shows `maxAttempts` 3, and the add is 201 with `maxAttempts` null

#### Scenario: items/R12-S7 A limit set racing the teacher's deactivation is 401
- **GIVEN** a gap-fill item of teacher A, and the test holding an uncommitted deactivation of teacher A
- **WHEN** teacher A sends the `PUT`, the test sees it waiting and commits
- **THEN** the response is 401 `UNAUTHENTICATED` and the item has no limit

#### Scenario: items/R12-S8 A limit set racing a delete or an edit of the item loses nothing
- **GIVEN** a gap-fill item of teacher A, the test holding its part row `FOR UPDATE`
- **WHEN** in one run the item `DELETE` and then the limit `PUT` wait and the row is released; in two more runs the limit `PUT` and an item edit wait, in each order
- **THEN** in the first run the delete is 204 and the `PUT` 404; in the others both are 200 and the stored item has both the new limit and the new payload
