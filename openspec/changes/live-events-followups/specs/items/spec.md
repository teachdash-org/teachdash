# Spec Delta

## MODIFIED Requirements

### Requirement: R11 A move to another lesson deletes the answers and homework of the item
A move inside one lesson SHALL keep the answers and homework of the item. A move to another lesson (of the same or another course) SHALL delete the answers to the item of every student, also with the lesson closed, with their media links and files, and remove the item from every homework (a homework left empty is deleted); other answers and homework are unchanged. A live focus on the moved item is cleared.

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

### Requirement: R13 A teacher sets and clears the hint of an item
`PUT` with `{text}` and `DELETE` on `.../parts/{partId}/items/{itemId}/hint` SHALL set and clear `hint` (null on create) of the caller's item, in any homework or answer state, and return 200 with the item as R1, also on a repeat. `version` stays; `updatedAt` is now. `text` is 1 to 500 UTF-16 units, not blank, stored as sent. Checks: 403, 401, malformed id 404, body 400, unknown or mismatched id 404. The hint is not part of an answer; a write sends `content-changed` (`live-lesson` R19).

#### Scenario: items/R13-S1 Set the hint of an English item, replace it and send it again
- **GIVEN** teacher A with the course "English B1" (instruction "en", target "en") with a part holding the `theory` items "Rule" (position 1) and "Task" (position 2), created at a time T with `version` 1, and the clock advanced by one hour
- **WHEN** teacher A sends `PUT` `.../parts/{partId}/items/{itemId}/hint` for "Rule" with `{"text": "Think of the third person."}`, advances the clock by one hour and sends `{"text": "Add -s or -es."}`, advances the clock by one hour and sends the same text again, and lists the part
- **THEN** the three responses are 200 with exactly the properties `id`, `type`, `title`, `payload`, `teacherOnly`, `hint`, `maxAttempts`, `position`, `version`, `createdAt` and `updatedAt`, `hint` is the text just sent, the title, payload, `position` 1, `version` 1 and `createdAt` T are unchanged, and `updatedAt` is T plus one, two and then three hours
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

#### Scenario: items/R13-S14 A hint is not part of an answer, sends no live event and adds no translatable words
- **GIVEN** an open English lesson (instruction "en", target "en") of teacher A with a gap-fill item without the word "chimney", a student with the native language "ru" whose answer to it is stored, a `new` homework holding it, and the student's and the teacher's live event streams open for that lesson; and, in another lesson with no live session, another answered item in an `on review` and one in a `completed` homework
- **WHEN** teacher A sends the `PUT` with the text "Think of a chimney.", the student and the teacher read the answers, the student reads the lesson and translates the selection "chimney" with the context "chimney" for that item; and teacher A sends the `PUT` and then the `DELETE` for the items of the `on review` and the `completed` homework
- **THEN** the `PUT` is 200; both answer reads equal what they were before (`itemChanged` false and no hint); each of the two streams receives exactly one `content-changed` whose data is exactly `{}` and no other event besides `ping`; the lesson read shows the hint; and the translation is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "context", code: "NOT_IN_ITEM"}]`; for both other items the `PUT` is 200 with the hint and the `DELETE` 200 with `hint` null

#### Scenario: items/R13-S15 Only ids reach the log
- **GIVEN** the log output captured and an item of teacher A
- **WHEN** teacher A sets a hint with a distinctive text, clears it, and is refused with `TOO_LONG` for 501 units that hold the distinctive text
- **THEN** the responses are 200, 200 and 400 `VALIDATION_FAILED` with `TOO_LONG`, the log has a line with the teacher id and the item id for the set and for the clear, and it holds no part of the hint texts
