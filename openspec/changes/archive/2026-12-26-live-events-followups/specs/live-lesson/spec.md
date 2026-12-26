# Spec Delta

## MODIFIED Requirements

### Requirement: R2 A teacher reads the current session, reads one by id and ends it
`GET /api/teacher/live-sessions/current` SHALL return 200 with the caller's active session, else 204 with an empty body; `GET /{id}` 200 with the caller's session (also ended, shape of R1) or 404; `POST /{id}/end` 204, also when already ended or expired (the first end time is kept). Active: not ended and started less than `teachdash.live.max-duration` (4 h) ago; an older one has `endedAt` = `startedAt` + max-duration. `current` (200, 204) and `/{id}` (200) carry `no-store`.

#### Scenario: live-lesson/R2-S1 The current session is returned, or 204
- **GIVEN** a logged-in teacher A with no session, a logged-in teacher B with an active session, and the clock fixed
- **WHEN** teacher A reads the current session, then starts a session with a student, reads the current session again, ends it and reads the current session a third time
- **THEN** the first read is 204 with an empty body, the second is 200 with the started session and `endedAt` null, the third is 204, teacher B's session is never returned to teacher A, and the three reads of teacher A (204, 200, 204) have a `Cache-Control` containing `no-store`

#### Scenario: live-lesson/R2-S2 A session is read by id, also after it ended
- **GIVEN** a logged-in teacher A with an ended session and an active session, each with participants, and teacher B with a session and a Cyrillic-named student "Борис"
- **WHEN** teacher A reads both sessions by id, teacher B's session, a session with an unknown id and the id "not-a-uuid"
- **THEN** the own reads are 200 with the full shape of R1, the ended one with its `endedAt`, the active one with `endedAt` null, both with `no-store`, and the last three are 404 with code `NOT_FOUND` and no `errors` property, none containing "Борис"

#### Scenario: live-lesson/R2-S3 Ending a session is idempotent and frees the teacher to start another
- **GIVEN** a logged-in teacher A with an active session, teacher B with an active session, and the clock fixed at T
- **WHEN** teacher A ends the session, the clock advances by one hour, teacher A ends it again, teacher A ends teacher B's session, a session with an unknown id and the id "not-a-uuid", and then starts a new session
- **THEN** the first two ends are 204 with an empty body and the session's `endedAt` is T after both, the next three are 404 with code `NOT_FOUND` and teacher B's session is still active, and the new start is 201

#### Scenario: live-lesson/R2-S4 A session expires after the maximum duration without a job
- **GIVEN** a logged-in teacher A with an active session started at T with a student who takes part, `teachdash.live.max-duration` of 4 hours, and a clock that advances
- **WHEN** the clock is at T plus 3 hours 59 minutes and teacher A reads the current session, then at T plus 4 hours teacher A reads the current session and the session by id, and the student reads the student session, and then teacher A starts a new session
- **THEN** the first read is 200 with `endedAt` null, the later reads of teacher A are 204 and 200 with `endedAt` equal to T plus 4 hours, the student's read is 204, and the new start is 201 with the earlier session stored as ended at T plus 4 hours

#### Scenario: live-lesson/R2-S5 Only active teachers read and end, and checks run in a fixed order
- **GIVEN** a session of teacher A, a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** each of them reads the current session and the session by id, and ends it, with teacher B ending it without a CSRF token, and the admin and teacher A then read and end the session "not-a-uuid"
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's are 401 with code `UNAUTHENTICATED`, teacher B's end is 403 with code `CSRF_INVALID`, for "not-a-uuid" the admin's responses are 403 and teacher A's are 401, neither a 404, and the session is still active

#### Scenario: live-lesson/R2-S6 Ending an expired session keeps the computed end
- **GIVEN** a logged-in teacher A with an active session started at T, `teachdash.live.max-duration` of 4 hours, and a clock at T plus 5 hours
- **WHEN** teacher A ends the session, and then reads it by id
- **THEN** the end is 204 with an empty body, and the read is 200 with `endedAt` equal to T plus 4 hours, not the clock value

### Requirement: R4 A teacher and a participant open the event stream of a live session
`GET /api/teacher/live-sessions/{id}/events` (owner) and `GET /api/student/live-session/events` (participant) SHALL answer 200 `text/event-stream` with `Cache-Control: no-store`, send `state` `{sessionId, lessonId, endedAt, partId, itemId, presence}` first (`presence` as R9, no names), `ping` each heartbeat (R18), and `ended` `{sessionId, endedAt}` then close; `Last-Event-ID` is ignored. Others get the 404 `NOT_FOUND` of an unknown session; roles and 401 as `course-assignment` R1.

#### Scenario: live-lesson/R4-S1 The teacher opens the stream and gets the state first
- **GIVEN** a logged-in teacher A with the course "English B1", its lesson "Past simple" and an active session with the students "Anna" and "Boris"
- **WHEN** teacher A opens `/api/teacher/live-sessions/{id}/events` with `Accept: text/event-stream`
- **THEN** the response is 200 with `Content-Type` starting with `text/event-stream` and `Cache-Control` containing `no-store`, and the first event is `state` whose data is exactly `sessionId`, `lessonId`, `endedAt` null, `partId` null, `itemId` null and `presence`, with the ids of the session and the lesson and `presence` holding `teacherConnected` true and `participants` with "Anna" and "Boris", each `connected` false

#### Scenario: live-lesson/R4-S2 A participant opens the student stream, with a Cyrillic session
- **GIVEN** the teacher "Мария Петрова" with the course "Литература 9 класс", the lesson "Падежи и склонения" and an active session with the students "Анна Иванова" and "Ёлка", and the student "Вера" of the same teacher who is not in the session
- **WHEN** "Анна Иванова" opens `/api/student/live-session/events` with `Accept: text/event-stream`, then "Вера" does
- **THEN** "Анна Иванова"'s response is 200 `text/event-stream` with `no-store` and a first event `state` with the session id, the lesson id, `endedAt` null, `partId` null and `itemId` null, containing no name, and "Вера"'s response is 404 with code `NOT_FOUND`

#### Scenario: live-lesson/R4-S3 A keepalive comment follows each heartbeat
- **GIVEN** a stream of an active session opened by its teacher, and the heartbeat of the test profile
- **WHEN** the stream is read for three heartbeats without any other event
- **THEN** after the `state` event the stream holds `ping` at least three times, each as the lines `event:ping`, `data:{}` and an empty line, with no `id:` line and no comment line, and no other event

#### Scenario: live-lesson/R4-S4 Ending the session sends ended to every stream and closes them
- **GIVEN** an active session of teacher A with the student "Anna", two open teacher streams of teacher A (two tabs) and one open stream of "Anna", and a second teacher B with an active session and an open stream
- **WHEN** teacher A ends the session
- **THEN** each of the three streams receives `ended` whose data is exactly `sessionId` and `endedAt` (the stored end time), and is then closed by the server, and teacher B's stream receives no `ended` and stays open

#### Scenario: live-lesson/R4-S5 Last-Event-ID is ignored
- **GIVEN** an active session of teacher A with a student "Boris" who has saved an answer, and a logged-in teacher A
- **WHEN** teacher A opens the stream with `Last-Event-ID: 41` and with `Last-Event-ID: not-a-number`
- **THEN** both responses are 200 and each stream starts with exactly one `state` event and nothing replayed

#### Scenario: live-lesson/R4-S6 Other sessions, unknown, ended and malformed ids give the same 404
- **GIVEN** teacher A with an active session and the student "Anna", teacher B with an active session and the student "Борис", an ended session of teacher A, a student "Вера" of teacher A who is in no session, and a student "Глеб" of teacher A whose session was ended
- **WHEN** teacher A opens the stream of teacher B's session, of an unknown id, of the ended session and of "not-a-uuid", and "Вера" and "Глеб" open the student stream, all with `Accept: text/event-stream`
- **THEN** the six responses are 404 with `Content-Type` `application/problem+json`, code `NOT_FOUND` and no `errors` property, none contains "Борис", and no stream is opened, and teacher A's open stream is unaffected

#### Scenario: live-lesson/R4-S7 Roles and sessions are checked before the id, as in course-assignment R1
- **GIVEN** a live session of teacher A, a logged-in admin, a logged-in student, a logged-in teacher A, a second logged-in teacher who is then deactivated, a logged-in teacher, a client with no session, and an open stream of teacher A
- **WHEN** the admin and the student open the teacher stream, the teacher and the admin open the student stream, the deactivated teacher and the client open both streams, and the admin and the student open the teacher stream of "not-a-uuid", all with `Accept: text/event-stream`
- **THEN** the admin's and the student's responses on the teacher stream, and the teacher's and the admin's on the student stream, are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's four responses are 401 with code `UNAUTHENTICATED`, the two for "not-a-uuid" are 403, none is a 404, all are JSON problem bodies and no stream is opened, and teacher A's open stream stays open and still receives its next `ping`

#### Scenario: live-lesson/R4-S8 A stream opened after the teacher set a part and an item starts with them
- **GIVEN** an active session of the teacher "Мария Петрова" on the lesson "Падежи и склонения" with the student "Анна Иванова", whose part "Именительный падеж" and item "Задание 2" are stored as the shared state, set directly in the database with `state_updated_at` at a known time (setup, not through the `PUT`)
- **WHEN** the teacher opens her stream and then "Анна Иванова" opens the student stream, both with `Accept: text/event-stream`
- **THEN** on each stream the first event is `state` whose data is exactly `sessionId`, `lessonId`, `endedAt` null, `partId` of that part, `itemId` of that item and `presence`, containing no name, and each stream is read until the second `ping` after its response and holds exactly one `state` event and no `state-changed`

#### Scenario: live-lesson/R4-S9 The first state carries the presence of the caller's role
- **GIVEN** an active session of teacher A with the students "Anna", "Boris" and "Вера", "Anna" and the teacher having no open stream, "Boris" having one open stream, and "Вера" with none
- **WHEN** "Вера" opens the student stream, then teacher A opens the teacher stream, both with `Accept: text/event-stream`
- **THEN** the first event of "Вера"'s stream is `state` whose `presence` is exactly `teacherConnected` false and holds no `studentId`, no `participants` and no name, and the first event of teacher A's stream is `state` whose `presence` has `teacherConnected` true and `participants` with "Anna" false, "Boris" true and "Вера" true, each with exactly `studentId` and `connected`

### Requirement: R6 Streams close when access ends, are capped per user and start from the current state
Each tick SHALL just close a stream whose user is deactivated, version changed or HTTP session gone; else send `ended` then close if its session is deleted, ended or expired; else just close it if the participant is removed. Max 5 streams per user, checked after access; a sixth is 429 `RATE_LIMITED`. A client close frees a slot within two heartbeats. Shutdown SHALL close all streams, no `ended`, before the graceful wait. Events after the hub stopped SHALL be dropped without error.

#### Scenario: live-lesson/R6-S1 A deactivated user's streams close at the next tick
- **GIVEN** a teacher A with an open stream on an active session with the students "Anna" and "Boris", each with an open student stream
- **WHEN** the admin deactivates teacher A
- **THEN** within one heartbeat teacher A's stream is closed with no further event, and the streams of "Anna" and "Boris" are closed too because their participant rows are gone, with no `ended` event on any of them

#### Scenario: live-lesson/R6-S2 A password change elsewhere closes the stream
- **GIVEN** a logged-in teacher A with an open stream on an active session, and a second login of teacher A
- **WHEN** the password of teacher A is changed from the second login, so that `session_version` increases
- **THEN** within one heartbeat the stream opened with the first login is closed with no further event, and a new stream opened with the first login's session is 401 `UNAUTHENTICATED`

#### Scenario: live-lesson/R6-S3 Logging out closes the stream without a late error body
- **GIVEN** a logged-in teacher A with an open stream on an active session
- **WHEN** teacher A logs out
- **THEN** within one heartbeat the stream is closed by the server, the bytes read from it after the first `state` hold only `ping` events, no `UNAUTHENTICATED` and no error body

#### Scenario: live-lesson/R6-S4 An expired HTTP session closes the stream
- **GIVEN** a logged-in student "Анна" with an open student stream, and the HTTP session of "Анна" removed from the session store as an idle expiry does
- **WHEN** one heartbeat passes
- **THEN** the stream is closed with no further event and no error body

#### Scenario: live-lesson/R6-S5 A participant removed from the lesson loses the stream, the session goes on
- **GIVEN** an active session of teacher A with the students "Anna" and "Борис", an open stream of each and an open teacher stream
- **WHEN** teacher A closes the lesson for "Борис"
- **THEN** within one heartbeat the stream of "Борис" is closed with no further event, the streams of "Anna" and teacher A stay open and still receive `ping`, and "Борис" opening the student stream is 404 `NOT_FOUND`

#### Scenario: live-lesson/R6-S6 An expired or deleted session sends ended and closes the streams
- **GIVEN** teacher A with an active session started at T with the student "Anna" and open streams of both, `teachdash.live.max-duration` of 4 hours, and teacher B with an active session with the student "Борис", an open teacher stream and an open stream of "Борис", whose lesson is then deleted
- **WHEN** the clock reaches T plus 4 hours and a heartbeat passes, and teacher B deletes the lesson and a heartbeat passes
- **THEN** both streams of teacher A's session receive `ended` whose data is exactly `sessionId` and `endedAt` and are closed, teacher B's stream and "Борис"'s stream receive `ended` with the same two fields and are closed (the student's participant row is gone with the lesson, yet `ended` comes first), and a new stream request on each of the two sessions is 404 `NOT_FOUND`

#### Scenario: live-lesson/R6-S7 At most five streams per user, the sixth is 429
- **GIVEN** a logged-in teacher A with five open streams on an active session, a logged-in teacher B with one open stream, and the heartbeat of the test profile
- **WHEN** teacher A opens a sixth stream with `Accept: text/event-stream`, then closes one of the five, then polls opening a stream until it is 200 within three heartbeats, and teacher B opens a second stream, and teacher A, at five streams again, opens the stream of an unknown session id
- **THEN** the sixth is 429 with `Content-Type` `application/problem+json`, code `RATE_LIMITED`, no `errors` property and a `Retry-After` equal to the heartbeat in whole seconds, the next is 200 with a first `state` event, teacher B's second is 200, teacher A's request for the unknown id is 404 `NOT_FOUND`, not 429, and a student "Анна" with five streams gets 429 on the sixth in the same way

#### Scenario: live-lesson/R6-S8 A reconnect starts with the current state and replays nothing
- **GIVEN** an active session of teacher A with the student "Anna" and an open teacher stream that is then closed by the client, and "Anna" has saved an answer while no stream was open
- **WHEN** teacher A opens the stream again
- **THEN** the first event is `state` with the session id, the lesson id and `endedAt` null, the missed `answer-saved` is not sent, and a second reconnect gives the same single `state`

#### Scenario: live-lesson/R6-S9 A session that was ended while the stream connected still sends ended
- **GIVEN** an active session of teacher A with the student "Anna", an open teacher stream and an open stream of "Anna", whose `ended_at` is then set directly in the database with no event published, as when `end` commits between the access check and the registration of a stream
- **WHEN** one heartbeat passes
- **THEN** both streams receive `ended` whose data is exactly `sessionId` and `endedAt` (the stored end time) and are closed by the server

#### Scenario: live-lesson/R6-S10 A shutdown completes the open streams at once
- **GIVEN** an application context of its own with an active session of teacher A with the student "Anna", an open teacher stream and an open stream of "Anna"
- **WHEN** the application context is closed
- **THEN** both streams are closed by the server with no further event within one heartbeat of the close starting, and the close finishes in less than half of `spring.lifecycle.timeout-per-shutdown-phase`, so the graceful shutdown does not wait for the streams

#### Scenario: live-lesson/R6-S11 An event committed after shutdown began is dropped without an error log
- **GIVEN** the application is shutting down and the hub has stopped, its streams already completed as in R6-S10, and, as a second case, a hub whose scheduler is shut down while the stopped flag is still false (the window inside `stop()`)
- **WHEN** a submit, a follow-state change, a lesson content change or a lesson content deletion commits and `LiveEventListener` announces its event
- **THEN** the announcing call completes normally, so nothing reaches Spring's after-commit error handling, and nothing is logged at WARN or ERROR anywhere

### Requirement: R8 The state is read on join and after a reconnect
`GET /api/teacher/live-sessions/{id}/state` (owner, active session) and `GET /api/student/live-session/state` (participant) SHALL answer 200 `{partId, itemId, updatedAt}` (nulls when never set) with `no-store`; others, ended or expired sessions and removed students get the 404 `NOT_FOUND` of an unknown session. A stream's `state` event, first and also after a reconnect, holds the current state, before any `state-changed`. Roles and 401 as `course-assignment` R1.

#### Scenario: live-lesson/R8-S1 A session with no state returns nulls to the teacher and to a participant
- **GIVEN** an active session of teacher A with the student "Anna" and no state ever set
- **WHEN** teacher A reads `/api/teacher/live-sessions/{id}/state` and "Anna" reads `/api/student/live-session/state`
- **THEN** both responses are 200 with `Cache-Control` containing `no-store` and a body of exactly `partId`, `itemId` and `updatedAt`, all null

#### Scenario: live-lesson/R8-S2 The state is returned as set, with Cyrillic data and no names
- **GIVEN** the teacher "Мария Петрова" with an active session on the lesson "Падежи и склонения" with the student "Анна Иванова", and the state stored directly in the database (setup, not the PUT) as the part "Родительный падеж" and its item "Задание 1" with `state_updated_at` at a fixed known time
- **WHEN** the teacher reads the teacher state and "Анна Иванова" reads the student state
- **THEN** both responses are 200 with `no-store` and a body of exactly `partId`, `itemId` and `updatedAt` with the two ids and the stored `state_updated_at`, containing no name and no title

#### Scenario: live-lesson/R8-S3 Others, ended and expired sessions and malformed ids give the same 404
- **GIVEN** teacher A with an active session and the student "Anna", teacher B with an active session and the student "Борис", an ended session of teacher A, a teacher E whose only session was started longer ago than `teachdash.live.max-duration` and left unmarked (inserted directly; teacher A cannot also have one, as the one-active-session index forbids two unended sessions of a teacher), a student "Вера" of teacher A who is in no session, and a student "Глеб" whose session was ended
- **WHEN** teacher A reads the state of teacher B's session, an unknown id, the ended session and "not-a-uuid", teacher E reads the state of her expired session, and "Вера" and "Глеб" read the student state
- **THEN** the seven responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Борис", and teacher A's own state read still answers 200

#### Scenario: live-lesson/R8-S4 Roles and sessions are checked before the id on both reads
- **GIVEN** a live session of teacher A, a logged-in admin, a logged-in student, a logged-in teacher, a teacher C who is then deactivated, and a client with no session
- **WHEN** the admin and the student read the teacher state, the teacher and the admin read the student state, teacher C and the client read both, and the admin reads the teacher state of "not-a-uuid"
- **THEN** the admin's and the student's responses on the teacher state, and the teacher's and the admin's on the student state, are 403 with code `FORBIDDEN`, teacher C's and the client's four are 401 with code `UNAUTHENTICATED`, the one for "not-a-uuid" is 403, none is a 404

#### Scenario: live-lesson/R8-S5 A reconnect starts with the current state and replays nothing
- **GIVEN** an active session of teacher A with the student "Anna" and the lesson "Past simple" with the parts "Reading" and "Writing" and the items "Exercise 2" in "Reading" and "Exercise 5" in "Writing", a state stored as "Reading" and "Exercise 2", an open stream of "Anna" and a teacher stream that are then closed by the client, after which the stored state is replaced directly in the database by "Writing" and "Exercise 5" (setup)
- **WHEN** "Anna" opens the student stream and teacher A opens the teacher stream, each is then closed and opened a second time, and both state reads are made
- **THEN** on every connection the first event is `state` whose `partId` and `itemId` are the ids of "Writing" and "Exercise 5", the earlier state is not sent, each connection is read until the second `ping` after its response and holds exactly one `state` event and no `state-changed`, and both state reads return the same two ids

#### Scenario: live-lesson/R8-S6 A delete-cleared state is read as cleared and keeps updatedAt
- **GIVEN** an active session of teacher A with the state set to the part "Reading" and its item "Exercise 2" stored directly in the database with `state_updated_at` at a known time (setup), and the clock advanced by one hour
- **WHEN** teacher A deletes the part "Reading" and then reads the state
- **THEN** the read is 200 with `partId` null, `itemId` null and `updatedAt` equal to the stored time, not of the delete

#### Scenario: live-lesson/R8-S7 A student removed from the session gets 404 on the student read
- **GIVEN** an active session of teacher A with the students "Anna" and "Борис", a stored state, and the participant row of "Борис" removed from the session (setup, directly in the database)
- **WHEN** "Борис" reads `/api/student/live-session/state` and "Anna" reads it
- **THEN** "Борис"'s response is 404 with code `NOT_FOUND`, no `errors` property and no state, and "Anna"'s is 200 with the stored `partId`, `itemId` and `updatedAt`

#### Scenario: live-lesson/R8-S8 A stream opened while a state change is being sent ends on the latest state
- **GIVEN** an active session of teacher A whose only stream has just closed, a stored state A, and a state change to B that is being sent: the sender is inside the session's state step, waiting to read the stored state, and the new stream's first state is held after it read the stored state
- **WHEN** a new stream of the session opens, reads the stored state and is held before it sends its first state, and the sender then continues and finishes
- **THEN** the new stream receives `state` with the older value A and then `state-changed` with B, or `state` with B directly, and the last state the stream receives is the latest stored state B and never A

### Requirement: R11 A deleted answer is announced to the teacher's streams after commit
A student's restart (`answers` R15) and a teacher's reset (`answers` R16) of an item or a lesson SHALL, after commit, send `answer-saved` `{studentId, itemId}` to every open stream of the owning teacher, one event per deleted answer (locked ones too for a reset), in any order, only when the student takes part in an active session on that lesson (as R5). A delete that removes nothing, a locked item the student's lesson restart skips, a refused or rolled-back call sends nothing. Ids only.

#### Scenario: live-lesson/R11-S1 A student's restart of an item reaches the teacher
- **GIVEN** an active session of teacher A on the lesson "Past simple" with the students "Anna" and "Boris", open streams of teacher A, "Anna" and "Boris", and a gap-fill item "I ___ to school yesterday." that "Anna" has answered
- **WHEN** "Anna" restarts the item through `answers` R15
- **THEN** the teacher's stream receives one `answer-saved` whose data is exactly `studentId` of "Anna" and `itemId`; when it arrives the answer is already gone; the streams of "Anna" receive `answer-updated` (`live-lesson` R15) and no `answer-saved`, and the stream of "Boris" receives nothing

#### Scenario: live-lesson/R11-S2 A student's restart of a lesson sends one event per deleted answer, with Cyrillic data
- **GIVEN** an active session of teacher "Мария Петрова" on the lesson "Падежи и склонения" with the student "Анна Иванова", an open teacher stream, three text items of which "Анна Иванова" answered two with "родительный" and "дательный", the third unanswered, and a fourth answered item locked by homework
- **WHEN** "Анна Иванова" restarts the lesson through `answers` R15
- **THEN** the teacher's stream receives exactly two `answer-saved`, one for each deleted answer, none for the unanswered item and none for the locked one that was kept, and the whole text of the events contains neither "Анна Иванова" nor "родительный"

#### Scenario: live-lesson/R11-S3 A teacher's reset of an item and of a lesson reaches every tab of that teacher only
- **GIVEN** an active session of teacher A on the lesson "Past simple" with the student "Anna" who answered three items, the third locked by homework, two open teacher streams of teacher A, and teacher B with an active session on another course and an open stream
- **WHEN** teacher A resets the first answer through `answers` R16 and then resets the lesson
- **THEN** each stream of teacher A receives three `answer-saved`, one for each of the three items with the id of "Anna", the locked one included, in any order, and teacher B's stream receives nothing

#### Scenario: live-lesson/R11-S4 A delete that removes nothing sends nothing
- **GIVEN** an active session of teacher A with the student "Anna", an open teacher stream and items of the lesson that "Anna" has not answered
- **WHEN** "Anna" restarts an unanswered item and the lesson, and teacher A resets an unanswered item and the lesson
- **THEN** all four calls answer 204 and the teacher's stream receives no `answer-saved`, only `ping` events

#### Scenario: live-lesson/R11-S5 Only a participant of an active session on that lesson is announced
- **GIVEN** teacher A with the students "Anna" (in the active session), "Вера" (not in the session) and "Boris" (in the session, a second lesson of the course is open for him), each with an answer, and an open teacher stream
- **WHEN** "Вера" restarts her item, "Boris" restarts the item of the second lesson, the session is ended and "Anna" restarts her item, and in a new session the clock then passes the maximum duration and teacher A resets the answer of "Anna"
- **THEN** all calls answer 204, the answers are gone, and the teacher's streams receive no `answer-saved` for them

#### Scenario: live-lesson/R11-S6 A refused or rolled-back delete sends nothing
- **GIVEN** an active session of teacher A with the student "Anna", an open teacher stream, a gap-fill item locked by homework that "Anna" has answered and a second answered item
- **WHEN** "Anna" restarts the locked item, restarts an unknown item, and the restart of the second item runs inside a transaction that is rolled back after it returned
- **THEN** the responses are 409 `HOMEWORK_LOCKED` and 404 `NOT_FOUND`, the rolled-back restart leaves the answer stored, and the teacher's stream receives no `answer-saved` for any of them, only `ping` events

### Requirement: R12 A teacher's change to an answer is announced to the student and to the teacher's streams after commit
A teacher's verdict/comment set or removed, or reset (`answers` R10, R12, R16) SHALL after commit send `answer-updated` with only `{itemId}` to all the student's streams, one per change or deletion, only if the student is in an active session on the lesson and the item is not teacher-only; a verdict/comment also sends `answer-saved` to the teacher (reset: R11). No other stream gets any. An empty clear still announces; a refused (e.g. 409 `ANSWER_CHANGED`) or rolled-back change sends nothing.

#### Scenario: live-lesson/R12-S1 A verdict set reaches the student and the teacher's streams
- **GIVEN** an active session of teacher A on the lesson "Greetings" with the students "Anna" and "Boris", open streams of teacher A (two tabs), "Anna" (two tabs) and "Boris", and a voice-recording item answered by both
- **WHEN** teacher A sets the verdict `correct` on the answer of "Anna" through `answers` R10
- **THEN** both streams of "Anna" receive one `answer-updated` whose data is exactly `itemId`, both streams of teacher A receive one `answer-saved` with the ids of "Anna" and the item, the verdict is already readable by "Anna" through `answers` R8 (her own answers) when the event arrives, and the stream of "Boris" receives nothing

#### Scenario: live-lesson/R12-S2 A verdict taken back is announced, with Cyrillic data
- **GIVEN** an active session of teacher "Мария Петрова" on the lesson "Падежи и склонения" with the student "Анна Иванова", open streams of the teacher and the student, and a voice-recording item whose answer has the verdict `wrong`
- **WHEN** the teacher takes the verdict back through `answers` R10
- **THEN** the student's stream receives one `answer-updated` with exactly `itemId`, the teacher's stream receives one `answer-saved`, and the whole text of both events contains neither "Анна Иванова" nor "wrong"

#### Scenario: live-lesson/R12-S3 A comment set is announced
- **GIVEN** an active session of teacher A on the lesson "Greetings" with the student "Anna", open streams of teacher A and "Anna", and an answered item
- **WHEN** teacher A sets the comment "Хорошо, but check the verb" on the answer through `answers` R12
- **THEN** the student's stream receives one `answer-updated` with exactly `itemId`, the teacher's stream receives one `answer-saved`, and the whole text of both events does not contain the comment

#### Scenario: live-lesson/R12-S4 A comment removed is announced
- **GIVEN** the session and streams of R12-S3 and an answer that has the comment "Good"
- **WHEN** teacher A removes the comment through `answers` R12
- **THEN** the student's stream receives one `answer-updated` and the teacher's stream receives one `answer-saved`, with the ids of the item and of "Anna"

#### Scenario: live-lesson/R12-S5 A teacher's reset is announced to the student per deleted answer
- **GIVEN** an active session of teacher A on the lesson "Greetings" with the student "Anna" who answered three items, the third locked by homework (as R11-S3 words it), open streams of teacher A and "Anna"
- **WHEN** teacher A resets the answer of the first item and then resets the lesson through `answers` R16
- **THEN** the student's stream receives one `answer-updated` for each of the three items, the locked one included, in any order, the teacher's stream gets its `answer-saved` as R11-S3 says, and the student's stream never receives `answer-saved`

#### Scenario: live-lesson/R12-S6 A non-participant and a session that is ended or expired get nothing
- **GIVEN** teacher A with the students "Anna" (in the active session) and "Вера" (not in the session), each with an answered item, an open stream of "Anna" and an open teacher stream
- **WHEN** teacher A sets a verdict and a comment on the answer of "Вера", then the session is ended and teacher A sets a verdict on the answer of "Anna", and in a new session the clock passes the maximum duration and teacher A resets the answer of "Anna"
- **THEN** all calls answer 204 and neither the student streams nor the teacher's streams receive `answer-updated` or `answer-saved` for them

#### Scenario: live-lesson/R12-S7 Another teacher's student gets nothing
- **GIVEN** teacher A with an active session and the student "Anna", teacher B with the student "Boris" in an active session of teacher B, and open streams of both teachers and of both students
- **WHEN** teacher A sets a verdict on the answer of "Boris" through `answers` R10
- **THEN** the response is 404 `NOT_FOUND`, and no stream of "Boris", teacher B, teacher A or "Anna" receives an event

#### Scenario: live-lesson/R12-S8 A refused or rolled-back change sends nothing
- **GIVEN** an active session of teacher A with the student "Anna", open streams of teacher A and "Anna", an answered item and a gap-fill item whose answer is checked by the system
- **WHEN** teacher A sets a verdict on the auto-checked answer, sends a verdict with a `submittedAt` older than the answer's last change (409 `ANSWER_CHANGED`), and the comment of an answer runs inside a transaction that is rolled back after it returned
- **THEN** the responses are 409 `ANSWER_AUTO_CHECKED` and 409 `ANSWER_CHANGED`, the rolled-back comment is not stored, and neither stream receives `answer-updated` or `answer-saved` for any of them, only `ping` events

#### Scenario: live-lesson/R12-S9 A verdict clear and a comment clear with nothing set are still announced
- **GIVEN** an active session of teacher A with the student "Anna", open streams of teacher A and "Anna" and an answer with no verdict and no comment
- **WHEN** teacher A takes the verdict back and removes the comment through `answers` R10 and R12
- **THEN** both calls answer 204 and the student's stream receives two `answer-updated` and the teacher's stream two `answer-saved`, one for each call

#### Scenario: live-lesson/R12-S10 A change to an answer of a teacher-only item is not announced to the student
- **GIVEN** a student in an active session on a lesson, with open streams of the student and the teacher, and answers to two hidden `free-text` items and one visible `free-text` item
- **WHEN** the teacher sets a verdict and a comment on the answer of the first hidden item (`answers` R10, R12), then resets the lesson (R16)
- **THEN** all three answers are deleted; the teacher's streams get `answer-saved` for the verdict, for the comment and one per deleted answer; the student's streams get exactly one `answer-updated`, for the visible item

## ADDED Requirements

### Requirement: R18 Every stream gets a ping event each heartbeat
Each `teachdash.live.heartbeat` (20 s) every open stream SHALL get the event `ping`, data exactly `{}`, no `id:`, never before its first `state`; no comment line is sent. In this capability "keepalive", "keepalive comment" and `:keepalive` mean this event. Where a scenario's THEN says a stream gets "nothing", "no event" or "no further event", here or in another capability, it means no event but `ping`.

#### Scenario: live-lesson/R18-S1 A teacher stream and a student stream get ping as a named event
- **GIVEN** an active session of the teacher "Мария Петрова" on the lesson "Падежи и склонения" with the student "Анна Иванова", her open stream and the teacher's, and the heartbeat of the test profile
- **WHEN** both streams are read for three heartbeats with no other change
- **THEN** after its `state` each stream holds, at least three times, the lines `event:ping`, `data:{}` and an empty line, and holds no `id:` line, no line starting with `:` and no other event

#### Scenario: live-lesson/R18-S2 Ping stops with the stream
- **GIVEN** an active session of teacher A with the student "Anna" and the open streams of both, each having received a `ping` after its `state`
- **WHEN** teacher A ends the session
- **THEN** on each stream `state` came before the first `ping`, `ended` follows, nothing comes after `ended`, not even a `ping`, and the server closes the stream

### Requirement: R19 A change of lesson content is announced after commit
A committed lesson or part rename, part create, move or delete, item create, edit, move, delete, teacher-only or hint change, or import draft save SHALL send `content-changed` `{}` to the lesson's active session's streams (a move between lessons: both), even if unchanged. None for refused/rolled-back writes, copies, lesson create/move/delete, course rename or attempt limits. A stream queues at most one; one follows the last change. With none queued, a write's `state-changed` precedes it.

#### Scenario: live-lesson/R19-S1 Lesson and part writes reach every stream of the session
- **GIVEN** an active session of the teacher "Мария Петрова" on the lesson "Падежи и склонения" with the student "Анна Иванова", two open teacher streams and one open student stream
- **WHEN** the teacher renames the lesson to "Падежи", then creates the part "Дательный падеж", renames it, moves it to position 1 and deletes it, each after the previous event was received
- **THEN** after each of the five writes each of the three streams receives exactly one `content-changed` whose data is exactly `{}`, when it arrives the student lesson read already shows the change, and no stream receives any other event

#### Scenario: live-lesson/R19-S2 Item writes reach every stream of the session
- **GIVEN** an active session of teacher A on the lesson "Past simple" with the student "Anna", the parts "Reading" and "Writing", and the open streams of both, with no item followed and no draft
- **WHEN** teacher A adds an item to "Reading", edits it, sets its hint, clears the hint, moves it to another position, moves it to "Writing" and deletes it, each after the previous event was received
- **THEN** after each of the seven writes each stream receives exactly one `content-changed` with data `{}` and no other event

#### Scenario: live-lesson/R19-S3 A change of a hidden item is announced to the students too
- **GIVEN** an active session of the teacher "Мария Петрова" with the student "Анна Иванова", the open streams of both, and the visible item "Задание 1" of the lesson, not followed
- **WHEN** the teacher sets the teacher-only flag of the item, edits the hidden item and then clears the flag, each after the previous event was received
- **THEN** after each of the three writes both streams receive one `content-changed` whose data is exactly `{}`, and the whole text of the student's stream contains neither "Задание 1" nor the item id

#### Scenario: live-lesson/R19-S4 A move to another lesson reaches the session of the source and of the target
- **GIVEN** teacher A with the lessons "Past simple" and "Present perfect" of one course, each with a part, an item in "Past simple" and another in "Present perfect", and an active session with "Anna" on "Past simple" with the open streams of both
- **WHEN** teacher A moves the item of "Past simple" to "Present perfect", and then, after the event was received, moves the item of "Present perfect" into "Past simple"
- **THEN** both moves succeed and after each of them each stream receives one `content-changed`: the first as the session of the source lesson, the second as the session of the target lesson

#### Scenario: live-lesson/R19-S5 An import draft saved into the lesson is announced
- **GIVEN** an active session of teacher A on an existing Russian lesson with the student "Анна Иванова", the open streams of both, and a PDF import draft whose page yields a part with several items in Russian
- **WHEN** the draft run saves the page into the lesson, each stream is read until the run is finished and a heartbeat has passed with no further `content-changed`, and the lesson is then read
- **THEN** each stream has received at least one `content-changed` with data `{}` and no other event besides `ping`, and the lesson read, made after the last event, shows the new part with all its items

#### Scenario: live-lesson/R19-S6 Writes that do not change the lesson send nothing
- **GIVEN** an active session of teacher A on the lesson "Past simple" with "Anna", the open streams of both, a gap-fill item of the lesson, and teacher B with a share link to the lesson
- **WHEN** a part rename with a blank title, an item edit with a stale version and a delete of an unknown item are refused; an item create runs inside a transaction that is rolled back; teacher A creates, moves and deletes another lesson, copies this lesson, renames the course, sets and clears the item's attempt limit; teacher B copies the shared lesson; and teacher A then renames the session's lesson
- **THEN** each stream receives exactly one `content-changed`, that of the last rename, and no other event

#### Scenario: live-lesson/R19-S7 Only the active session of the lesson is told
- **GIVEN** teacher A with an active session started at T on the lesson "Past simple" with "Anna", a second lesson, and teacher B with an active session, the streams of the active sessions open
- **WHEN** teacher A renames the second lesson; teacher B renames teacher B's lesson; and at T plus 3 hours 59 minutes teacher A renames "Past simple"
- **THEN** teacher A's streams receive no `content-changed` for the second lesson or teacher B's and exactly one for the rename of "Past simple"; teacher B's stream receives one, for teacher B's rename only

#### Scenario: live-lesson/R19-S8 A successful write that changes nothing visible is still announced
- **GIVEN** an active session of teacher A with "Anna", the open streams of both, the lesson "Past simple" and its only part "Reading"
- **WHEN** teacher A renames the lesson to "Past simple" and then moves "Reading" to position 1, each after the previous event was received
- **THEN** each of the two writes succeeds and each stream receives one `content-changed` for it

#### Scenario: live-lesson/R19-S9 A delete or hide of the followed item sends state-changed first
- **GIVEN** an active session of teacher A with "Anna", the open streams of both, and the state following the part "Reading" and the item "Exercise 2", with nothing queued on either stream
- **WHEN** teacher A hides "Exercise 2", and, in a second run with the item followed again, deletes it
- **THEN** in each run each stream receives `state-changed` with `partId` of "Reading" and `itemId` null and after it one `content-changed`, and no other event

#### Scenario: live-lesson/R19-S10 Changes close together give one queued event and the last is followed by one
- **GIVEN** an open stream of an active session that cannot be written to for the moment
- **WHEN** twenty changes of the lesson are announced to it, it then becomes writable, one more change is announced while the write of the queued `content-changed` is still in progress, that write finishes, and then another event is published to the stream
- **THEN** before that other event the stream receives exactly two `content-changed`: one for the twenty, and one after it for the change announced during the write

#### Scenario: live-lesson/R19-S11 A session past the maximum duration is not told while its streams are still open
- **GIVEN** an application context of its own with a heartbeat of 1 hour, `teachdash.live.max-duration` of 4 hours, an active session of teacher A started at T on the lesson "Past simple" with "Anna", and the open streams of both
- **WHEN** teacher A renames the lesson at T plus 3 hours 59 minutes and, after the event was received, again at T plus 4 hours, with no heartbeat run since the clock moved
- **THEN** each stream receives one `content-changed` for the first rename and no event for the second, and both streams are still open
