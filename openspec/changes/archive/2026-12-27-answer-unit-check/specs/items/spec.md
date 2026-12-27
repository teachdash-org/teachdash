# Spec Delta

## MODIFIED Requirements

### Requirement: R12 A teacher sets and clears the attempt limit of an item
`PUT {maxAttempts}` and `DELETE` on `.../items/{itemId}/attempts` SHALL set and clear `maxAttempts` (1 to 10; on create R14; per unit, `answers` R31) of the caller's item in any homework or answer state: 200, the item as R1. An add ignores a sent value. `version` stays, `updatedAt` is now, no live event. Unless checked automatically (item-test R5), `PUT` is 400 `INVALID_FORMAT` at `maxAttempts`, `DELETE` changes nothing and an edit making an item unchecked clears it. Order: R12-S4.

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
