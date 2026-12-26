## MODIFIED Requirements

### Requirement: R7 The teacher sets and clears the shared follow state
`PUT .../live-sessions/{id}/state` SHALL set `partId`, `itemId` (uuid|null), 204. Order: session 404, ended/expired 409 `LIVE_SESSION_ENDED`, body or lone `itemId` 400, outside lesson 404, other part's item 400, teacher-only or hidden-part item 409 `ITEM_TEACHER_ONLY`, else hidden part 409 `PART_HIDDEN`. Hiding the followed part nulls both. A change (delete, hide too) sends all streams `state-changed` after commit (may coalesce); `updatedAt` moves only on change. Roles: `course-assignment` R1.

#### Scenario: live-lesson/R7-S1 The teacher sets a part and an item and every stream of the session is told
- **GIVEN** a logged-in teacher A with the course "English B1", its lesson "Past simple" with the part "Reading" and its item "Exercise 2", an active session with the student "Anna", two open teacher streams of teacher A (two tabs) and one open stream of "Anna", the clock fixed, and a teacher B with an active session and an open stream
- **WHEN** teacher A sends `PUT /api/teacher/live-sessions/{id}/state` with the ids of "Reading" and "Exercise 2"
- **THEN** the response is 204 with no body, each of the three streams receives `state-changed` whose data is exactly `partId` and `itemId` with those ids, sent by the PUT and not by a heartbeat (the tick sends only `:keepalive`), teacher B's stream is read until the second keepalive after the response and holds no `state-changed`, and the stored state is that part and item with `updatedAt` equal to the fixed clock value

#### Scenario: live-lesson/R7-S2 The teacher sets a part without an item, replaces it and clears it, with Cyrillic data
- **GIVEN** the teacher "Мария Петрова" with the course "Литература 9 класс", the lesson "Падежи и склонения" with the parts "Именительный падеж" and "Родительный падеж", the item "Задание 1" in the second part, an active session with the student "Анна Иванова", and an open stream of "Анна Иванова"
- **WHEN** the teacher sends `PUT` state with the first part and `itemId` null, then with the second part and "Задание 1", then with `partId` null and `itemId` null, each sent after the previous `state-changed` was received on the stream
- **THEN** all three responses are 204 and "Анна Иванова"'s stream receives three `state-changed` events in that order, sent by the PUTs, with data exactly `partId` and `itemId`: the first part and null, the second part and the item, then null and null, none containing a name or a title, and the stored state is then empty

#### Scenario: live-lesson/R7-S3 An item without a part, or in another part, is a 400 on itemId
- **GIVEN** an active session of teacher A on the lesson "Past simple" with the parts "Reading" and "Writing", the item "Exercise 2" in "Reading", an open teacher stream of teacher A and the state already set to "Writing" with no item
- **WHEN** teacher A sends `PUT` state with `partId` null and the id of "Exercise 2", and then with the id of "Writing" and the id of "Exercise 2"
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and an `errors` entry on `itemId`, the stored state is still "Writing" with no item, and the stream is read until the second keepalive after the responses and holds no `state-changed`

#### Scenario: live-lesson/R7-S4 A part or item outside the lesson, other teachers' and unknown ids are not found
- **GIVEN** teacher A with an active session on the lesson "Past simple", another lesson "Present perfect" of the same course with a part "Grammar" and an item "Quiz 1", teacher B's course "Грамматика" with a lesson, a part "Склонение" and an item "Тест", a lesson part "Reading" of "Past simple", and an open teacher stream of teacher A
- **WHEN** teacher A sends `PUT` state with the part "Grammar", with the part "Склонение", with an unknown part id, with the part id "not-a-uuid", with "Reading" and the item "Quiz 1", with "Reading" and the item "Тест", and with "Reading" and an unknown item id, and sends `PUT` state to the session ids of teacher B's session, an unknown session and "not-a-uuid"
- **THEN** all ten responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Grammar", "Quiz 1", "Склонение" or "Тест", the stored state is unchanged, and the stream is read until the second keepalive after the responses and holds no `state-changed`

#### Scenario: live-lesson/R7-S5 Setting the same state again is a 204 with no event and the same updatedAt
- **GIVEN** an active session of teacher A with a state already stored (set directly in the database, with `state_updated_at` at a known time, as setup), an open teacher stream and an open stream of the student "Anna", and the clock advanced by one minute
- **WHEN** teacher A sends `PUT` state with the same part and item, then clears the state, then clears it again
- **THEN** every response is 204, the first clearing sends one `state-changed` with both ids null (sent by the PUT, not by a heartbeat), the same-state set and the second clearing send none (each stream is read until the second keepalive after the response), and `updatedAt` is the time of the PUT that cleared first, not of the repeated ones

#### Scenario: live-lesson/R7-S6 An ended session and an expired one refuse a write with 409
- **GIVEN** teacher A with a session that teacher A ended, a student "Anna" of teacher A with a second session on the same lesson, started and left unmarked, then the clock advanced past `teachdash.live.max-duration`, and a state stored on each directly in the database before it ended
- **WHEN** teacher A sends `PUT` state with a valid part to the ended session and to the expired session
- **THEN** both responses are 409 with code `LIVE_SESSION_ENDED`, the stored states are unchanged, and no `state-changed` is sent

#### Scenario: live-lesson/R7-S7 A write racing the end gives 204 before it or 409 after it
- **GIVEN** an active session of teacher A with an open teacher stream, and a valid part of the lesson
- **WHEN** teacher A sends `PUT` state and ends the session at the same time from two threads, many times over with fresh sessions
- **THEN** in each round the PUT is 204 or 409; on 204 the state is stored and, if `state-changed` is received, it comes before `ended`; on 409 the code is `LIVE_SESSION_ENDED`, no `state-changed` is received and the stored state is unchanged; no round gives 204 with the state not stored, or 409 after a `state-changed` was sent

#### Scenario: live-lesson/R7-S8 Only active teachers write, a student is refused and a write needs the CSRF token
- **GIVEN** an active session of teacher A with the student "Anna" and an open stream of "Anna", a logged-in admin, a logged-in teacher C who is then deactivated, a client with a CSRF cookie and no session, and teacher A without a CSRF token
- **WHEN** "Anna" sends `PUT` state to the session, the admin does, teacher C does, the client does, and teacher A sends it with no CSRF token
- **THEN** "Anna"'s and the admin's responses are 403 with code `FORBIDDEN`, teacher C's and the client's are 401 with code `UNAUTHENTICATED`, teacher A's is 403 with code `CSRF_INVALID`, the stored state is unchanged, and "Anna"'s stream is read until the second keepalive after the responses and holds no `state-changed`

#### Scenario: live-lesson/R7-S9 Checks run in a fixed order
- **GIVEN** an admin, a teacher C who is then deactivated, teacher A with an active session on a lesson with the parts "Reading" and "Writing" and the item "Exercise 2" in "Writing", an ended session of teacher A, and teacher B logged in
- **WHEN** the admin and teacher C send `PUT` state to the session id "not-a-uuid" with `itemId` and no `partId`, teacher B sends that body to teacher A's session, teacher A sends `{}` to the ended session, then to the active session `{}`, then `partId` null with an item id, then an unknown part with an item, then "Reading" with an unknown item, then "Reading" with "Exercise 2"
- **THEN** the admin's response is 403, teacher C's is 401, teacher B's is 404 `NOT_FOUND`, the ended session gives 409 `LIVE_SESSION_ENDED`, and on the active session the five responses are, in order, 400 on `partId` and `itemId` (the body check, which the ended session's 409 precedes), 400 on `itemId`, 404, 404 and 400 on `itemId`, so no check hides one that runs after it

#### Scenario: live-lesson/R7-S10 Deleting the focused item clears the item and tells the streams
- **GIVEN** an active session of teacher A on the lesson "Past simple" whose stored state (set directly in the database as setup, `state_updated_at` at a known time) is the part "Reading" and the item "Exercise 2", an open teacher stream and an open stream of the student "Anna", and teacher B with an active session and an open stream
- **WHEN** teacher A deletes the item "Exercise 2" through the item delete endpoint
- **THEN** the delete is 204, the streams of teacher A and "Anna" each receive `state-changed` with `partId` of "Reading" and `itemId` null, sent by the delete and not by a heartbeat, teacher B's stream is read until the second keepalive after the response and holds no `state-changed`, and the stored state is "Reading" with no item and the same `updatedAt` as before

#### Scenario: live-lesson/R7-S11 Deleting the followed part clears the part and the item, with Cyrillic data
- **GIVEN** the teacher "Мария Петрова" with an active session on the lesson "Падежи и склонения" whose stored state (set directly as setup) is the part "Родительный падеж" and its item "Задание 1", an open teacher stream, an open stream of "Анна Иванова", and a second part "Именительный падеж" of the lesson
- **WHEN** the teacher deletes the part "Родительный падеж" through the part delete endpoint
- **THEN** the delete succeeds, both streams receive `state-changed` with `partId` null and `itemId` null, sent by the delete and not by a heartbeat, containing no title, and the stored state is empty

#### Scenario: live-lesson/R7-S12 Deleting another item or part sends nothing
- **GIVEN** an active session of teacher A on the lesson "Past simple" whose stored state (set directly as setup) is the part "Reading" and the item "Exercise 2", the item "Exercise 3" in "Reading", the part "Writing", an open teacher stream and an open stream of "Anna", and a lesson "Present perfect" of teacher A with an item "Quiz 1" and no session
- **WHEN** teacher A deletes "Exercise 3", then the part "Writing", then "Quiz 1"
- **THEN** each delete succeeds, each stream is read until the second keepalive after the last response and holds no `state-changed`, and the stored state is still "Reading" and "Exercise 2"

#### Scenario: live-lesson/R7-S13 A body without both keys or with a wrong type is a 400
- **GIVEN** an active session of teacher A on the lesson "Past simple" with the part "Reading", an open teacher stream and a stored state "Reading" with no item (set directly as setup)
- **WHEN** teacher A sends `PUT` state with no body, with `{}`, with only `partId`, with only `itemId` null, with `partId` a number and `itemId` null, and with the id of "Reading" and `itemId` an object
- **THEN** all six responses are 400 with code `VALIDATION_FAILED`, the last five have an `errors` entry on each missing or mistyped field (`partId`, `itemId`), a missing key is never read as null, the stored state is still "Reading" with no item, and the stream is read until the second keepalive after the responses and holds no `state-changed`

#### Scenario: live-lesson/R7-S14 A teacher-only item cannot be followed
- **GIVEN** an active session on an English lesson and one on a Russian lesson, each with a hidden item
- **WHEN** the teacher sets the state with the hidden item and its part, and then with the hidden item and another part
- **THEN** the first is 409 `ITEM_TEACHER_ONLY` with no `errors` property and the second 400 on `itemId`; the state and `updatedAt` are unchanged and no event is sent

#### Scenario: live-lesson/R7-S15 Hiding the followed item clears it and tells the streams
- **GIVEN** an active session following an item, with the teacher and a student connected
- **WHEN** the teacher hides another item, then the followed one, then clears its flag
- **THEN** the first hide and the clear send no `state-changed`; the second hide sends one to both streams with the `partId` kept and `itemId` null; a state read gives the same with `updatedAt` unchanged

#### Scenario: live-lesson/R7-S16 Hiding racing a follow never leaves a hidden item followed
- **GIVEN** an active session, and the test holding the lesson row `FOR UPDATE`
- **WHEN** the flag `PUT` and the follow of that item wait at the lesson or an earlier row, in both orders, and the row is released
- **THEN** with the flag first the follow is 409 `ITEM_TEACHER_ONLY`; with the follow first it is 204 and the hide then clears `itemId`; the stored `itemId` is null in both

#### Scenario: live-lesson/R7-S17 A hidden part cannot be followed and its items cannot be focused
- **GIVEN** active sessions on an English and a Russian lesson, each with a visible part with an item and a hidden part with a plain and a teacher-only item
- **WHEN** the teacher sets the hidden part with no item, the hidden part with each of its items, the hidden part with the visible part's item, and the hidden part with an unknown item id
- **THEN** the responses are in turn 409 `PART_HIDDEN`, 409 `ITEM_TEACHER_ONLY` twice, 400 on `itemId` and 404; the 409s have no `errors` property; the state and `updatedAt` are unchanged and no event is sent

#### Scenario: live-lesson/R7-S18 Hiding the followed part clears follow and focus and tells the streams
- **GIVEN** two active sessions of different teachers, teacher A's following a part, one time with no item and one time focused on its item, with the teacher and a student connected
- **WHEN** teacher A hides another part, then the followed one, then shows it
- **THEN** the first hide and the show send no `state-changed`; the hide of the followed part sends one to the teacher's and the student's streams with `partId` and `itemId` null; the student's state read and the first state of a reconnected stream give the same, with `updatedAt` unchanged; the other teacher's session is untouched

#### Scenario: live-lesson/R7-S19 Hiding racing a follow never leaves a hidden part followed
- **GIVEN** an active session, in runs for following a part and for focusing its item, and the test holding the lesson row `FOR UPDATE`
- **WHEN** the hide `PUT` of the part and the state `PUT` wait at the lesson or an earlier row, in both orders, and the row is released
- **THEN** with the hide first the follow is 409 `PART_HIDDEN` and the focus 409 `ITEM_TEACHER_ONLY`; with the state `PUT` first it is 204 and the hide then clears it; the stored `partId` and `itemId` are null in every run
