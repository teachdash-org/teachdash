# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: R12 A teacher sets and clears the attempt limit of an item
`PUT` with `{maxAttempts}` and `DELETE` on `.../parts/{partId}/items/{itemId}/attempts` SHALL set and clear `maxAttempts` (1 to 10; on create as R14) of the caller's item, in any homework or answer state, and return 200 with the item as R1. An add ignores a sent `maxAttempts`; only the default of R14 applies. `version` stays; `updatedAt` is now; no live event. On a type or item (item-test R5) not checked automatically `PUT` is 400 `INVALID_FORMAT` at `maxAttempts` and `DELETE` changes nothing; an edit making an item unchecked clears its limit. Check order: R12-S4.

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
