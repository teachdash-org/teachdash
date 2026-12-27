# live-lesson Specification

## Purpose
Lets a teacher start a live session on one lesson of one own course with 1 to 30 own students who have the lesson open, read the current session or one by id, and end it; one active session per teacher, and a session older than the max duration (4 h) counts as ended. A student reads the active session they take part in. Participants are removed with their lesson access, and deleting the lesson or the course deletes the session. The open streams of a session are told, with ids only, when a participant's answer is stored or deleted and when their unfinished answer changes.

## Requirements

### Requirement: R1 A teacher starts a live session on a lesson
`POST /api/teacher/live-sessions` with `{courseId, lessonId, studentIds}` SHALL start a session on the caller's lesson for 1 to `teachdash.live.max-participants` (30) distinct students, each assigned to the course with the lesson open, and return 201 `{id, courseId, lessonId, startedAt, endedAt, participants: [{studentId, name}]}`, `endedAt` null, participants ordered by name as student-enrolment R2, then `studentId`. A teacher has one active session at most.

#### Scenario: live-lesson/R1-S1 Start a session on an English lesson with two students
- **GIVEN** a logged-in teacher A with the course "English B1", its lesson "Past simple", the students "Boris" and "anna" assigned to the course with the lesson open for both, and the clock fixed
- **WHEN** teacher A starts a session on the lesson with the ids of "Boris" and "anna"
- **THEN** the response is 201 with `courseId`, `lessonId`, `startedAt` equal to the fixed clock value, `endedAt` null and the participants "anna" and "Boris" in that order, each with exactly `studentId` and `name`; exactly one session and two participants are stored, and the lesson and its items are not copied

#### Scenario: live-lesson/R1-S2 Start a session on a Russian course with Cyrillic names
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target), its lesson "Падежи и склонения", and the students "Яна Орлова", "Ёлка" and "Анна Иванова" assigned to it with the lesson open for all three
- **WHEN** teacher A starts a session on the lesson with the three student ids
- **THEN** the response is 201 with the participants "Анна Иванова", "Ёлка", "Яна Орлова" in that order, and the names are the students' own names

#### Scenario: live-lesson/R1-S3 The number of students is limited to 30
- **GIVEN** a logged-in teacher A with a course and a lesson, 31 students assigned to the course with the lesson open, and a second teacher A2 in the same state with 30 students
- **WHEN** teacher A starts a session with all 31 students, and teacher A2 starts a session with all 30
- **THEN** teacher A's response is 400 with code `VALIDATION_FAILED` and `errors` with the code `TOO_LONG` at field `studentIds`, no session is stored for teacher A, and teacher A2's response is 201 with 30 participants

#### Scenario: live-lesson/R1-S4 A malformed body is rejected with field errors
- **GIVEN** a logged-in teacher A with a course, a lesson and a student "Anna" assigned with the lesson open
- **WHEN** teacher A starts a session with each of these bodies: no `studentIds`, `studentIds` null, `studentIds` a string, `studentIds` empty, `studentIds` with the id of "Anna" twice, `studentIds` with the id of "Anna" and null, `studentIds` with the id of "Anna" and an empty object, no `courseId`, `courseId` null and no `lessonId`
- **THEN** each response is 400 with code `VALIDATION_FAILED`: `REQUIRED` at `studentIds` for the missing, the null and the empty one, `INVALID_TYPE` at `studentIds` for the string, `INVALID_FORMAT` at `studentIds` for the duplicate and the null element, `INVALID_TYPE` at `studentIds[1]` for the object element, `REQUIRED` at `courseId` for the eighth and ninth, `REQUIRED` at `lessonId` for the tenth; and no session is stored

#### Scenario: live-lesson/R1-S5 Another teacher's, unknown and malformed ids are not found
- **GIVEN** teacher A logged in with the course "English B1", its lesson "Past simple" and a second lesson "Грамматика" in the course "Литература 9 класс", the student "Anna" assigned to "English B1" with "Past simple" open, a student "Борис" of teacher B, a student "Вера" with no teacher, a student "Глеб" of teacher A assigned to no course, an admin, and teacher B's course "Maths" with its lesson "Алгебра"
- **WHEN** teacher A starts a session with teacher B's course, with a course with an unknown id, with the course "not-a-uuid", with teacher B's lesson, with a lesson with an unknown id, with the lesson "not-a-uuid", with the lesson "Грамматика" of another own course, and then with "Anna" together with each of "Борис", "Вера", "Глеб", the admin's id, an unknown id and "not-a-uuid"
- **THEN** all thirteen responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Борис", "Вера", "Глеб", "Алгебра", "Maths" or "Грамматика", and no session is stored

#### Scenario: live-lesson/R1-S6 A student without the lesson open refuses the whole start
- **GIVEN** a logged-in teacher A with a course, a lesson, and the students "Anna" (lesson open) and "Борис" (assigned, lesson closed)
- **WHEN** teacher A starts a session with "Anna" and "Борис"
- **THEN** the response is 409 with code `LESSON_NOT_OPEN`, and no session and no participant is stored; after teacher A opens the lesson for "Борис" the same start returns 201

#### Scenario: live-lesson/R1-S7 A second session is refused while one is active
- **GIVEN** a logged-in teacher A with two lessons open for the students "Anna" and "Борис", an active session of teacher A on the first lesson with "Anna", and teacher B with an own lesson and student
- **WHEN** teacher A starts a session on the second lesson with "Борис", and teacher B starts a session
- **THEN** teacher A's response is 409 with code `LIVE_SESSION_ACTIVE` and no `errors` property, only the first session is stored for teacher A, and teacher B's response is 201

#### Scenario: live-lesson/R1-S8 Two starts at the same time give one session
- **GIVEN** a logged-in teacher A with a course, a lesson and a student "Anna" with the lesson open, and no session
- **WHEN** teacher A sends two starts with the same body at the same time
- **THEN** one response is 201 and the other is 409 with code `LIVE_SESSION_ACTIVE`, none is a 500, and exactly one active session of teacher A is stored

#### Scenario: live-lesson/R1-S9 Only active teachers start, and a write needs the CSRF token
- **GIVEN** a course, a lesson and a student with the lesson open of teacher A, a logged-in admin, a logged-in student, a logged-in teacher A who is then deactivated, a client with a CSRF cookie and no session, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client each start a session on the lesson, and teacher B does so without a CSRF token
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's responses are 401 with code `UNAUTHENTICATED`, teacher B's is 403 with code `CSRF_INVALID`, and no session is stored

#### Scenario: live-lesson/R1-S10 Checks run in a fixed order
- **GIVEN** a logged-in admin, a logged-in teacher A who is then deactivated, and a logged-in teacher B with an own course, an own lesson and two students with the lesson open, one of whom is in an active session, and a lesson of teacher A's
- **WHEN** the admin and teacher A each start a session with an empty `studentIds` and the ids "not-a-uuid", and teacher B starts a session with an empty `studentIds` and teacher A's lesson, then with teacher A's lesson and the active student, and then with an own lesson in which one student has the lesson closed and the other is in the active session
- **THEN** the admin's response is 403 with code `FORBIDDEN`, teacher A's is 401 with code `UNAUTHENTICATED`, teacher B's responses are in turn 400 `VALIDATION_FAILED`, 404 `NOT_FOUND` and 409 `LIVE_SESSION_ACTIVE`, and no new session is stored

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

### Requirement: R3 A student reads the session they take part in, and participants end with their access
`GET /api/student/live-session` SHALL return 200 `{id, courseId, lessonId, lessonTitle, teacherName, startedAt}` for the active session the caller takes part in, else 204; `Cache-Control` SHALL contain `no-store` on the 200 and the 204; no other participant is visible. Closing the lesson, unassigning or removing the student and deactivating the teacher SHALL remove the participant, the session goes on; deleting the lesson or the course deletes the session. Teacher, admin 403; no login 401.

#### Scenario: live-lesson/R3-S1 A student reads the session with a Cyrillic lesson title and sees no one else
- **GIVEN** a teacher "Мария Петрова" with the course "Литература 9 класс", the lesson "Падежи и склонения" and an active session started at T with the students "Анна Иванова" and "Boris", and the student "Вера" of the same teacher who is not in the session
- **WHEN** "Анна Иванова", "Boris" and "Вера" each read the student session
- **THEN** the first two responses are 200 with exactly `id`, `courseId`, `lessonId`, `lessonTitle` "Падежи и склонения", `teacherName` "Мария Петрова" and `startedAt` T, and a `Cache-Control` containing `no-store`; "Вера"'s response is 204 with an empty body and `no-store`; and no response contains the other participant's name or id

#### Scenario: live-lesson/R3-S2 No session, an ended session and other roles
- **GIVEN** a student "Anna" with no session, a student "Борис" whose session was ended by the teacher, a logged-in teacher, a logged-in admin, a student who is then deactivated and a client with no session
- **WHEN** each of them reads the student session
- **THEN** the responses of "Anna" and "Борис" are 204 with an empty body and `no-store`, the teacher's and the admin's are 403 with code `FORBIDDEN`, and the deactivated student's and the client's are 401 with code `UNAUTHENTICATED`

#### Scenario: live-lesson/R3-S3 Closing the lesson removes the participant and the session goes on
- **GIVEN** an active session of teacher A with the students "Anna" and "Борис", both with the lesson open
- **WHEN** teacher A closes the lesson for "Борис", and then "Борис" and "Anna" read the student session and teacher A reads the current session
- **THEN** "Борис"'s read is 204, "Anna"'s read is 200, and teacher A's current session is 200 with `endedAt` null and the participant "Anna" only

#### Scenario: live-lesson/R3-S4 Unassigning and removing a student remove the participant
- **GIVEN** an active session of teacher A with the students "Anna", "Борис" and "Вера"
- **WHEN** teacher A unassigns the course from "Anna", removes "Борис" from their students, and then reads the current session and "Вера" reads the student session
- **THEN** the current session is 200 with the participant "Вера" only and `endedAt` null, "Вера"'s read is 200, and no participant row of "Anna" or "Борис" is stored

#### Scenario: live-lesson/R3-S5 Deactivating the teacher removes the participants
- **GIVEN** a teacher A with a password, an active session with the students "Anna" and "Анна", and teacher B with an active session and the student "Глеб"
- **WHEN** the admin deactivates teacher A, and then "Anna", "Анна" and "Глеб" read the student session
- **THEN** the deactivation response is 204, the responses of "Anna" and "Анна" are 204, "Глеб"'s response is 200, and no participant of teacher A's session is stored

#### Scenario: live-lesson/R3-S6 Deleting the lesson or the course of an active session deletes the session
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс", the lesson "Падежи и склонения" and a second lesson, an active session on the first lesson with the student "Анна", and the lesson open for her
- **WHEN** teacher A deletes the first lesson, and then reads the session by id and the current session, "Анна" reads the student session, and teacher A starts a session on the second lesson, and then, with the new session active, teacher A deletes the course
- **THEN** the deletion succeeds, the read by id is 404 with code `NOT_FOUND`, the current session is 204, "Анна"'s read is 204, no session and no participant row of the lesson is stored, the new start is 201, the course deletion succeeds and no session and no participant row of the course is stored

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

#### Scenario: live-lesson/R4-S3 A ping event follows each heartbeat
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

### Requirement: R5 A saved answer is announced to the teacher's streams after commit
A submit SHALL after commit send `answer-saved` `{studentId, itemId}` to every stream of the owning teacher, not to a student (R15), only for a participant of an active session on that lesson; one that is rejected, rolled back or writes nothing (`answers` R31) sends none. An unfinished answer (`answers` R25) stored or removed with no answer write sends `unfinished-changed` with those ids in the same way. Ids only, no text, name or result. `answer-saved` means: read both again.

#### Scenario: live-lesson/R5-S1 A participant's saved answer reaches the teacher after commit
- **GIVEN** an active session of teacher A on the lesson "Past simple" with the students "Anna" and "Boris", open streams of teacher A, "Anna" and "Boris", and a gap-fill item "I ___ to school yesterday."
- **WHEN** "Anna" submits the answer "went" to the item
- **THEN** the teacher's stream receives `answer-saved` whose data is exactly `studentId` of "Anna" and `itemId`; when it arrives the stored answer is already readable by teacher A through `answers` R9; the streams of "Anna" receive `answer-updated` (`live-lesson` R15) and no `answer-saved`, and the stream of "Boris" receives nothing

#### Scenario: live-lesson/R5-S2 Every tab of the owning teacher gets it and no other teacher does
- **GIVEN** an active session of teacher A with the student "Anna" and two open teacher streams of teacher A, and teacher B with an active session on another course with an open stream
- **WHEN** "Anna" submits an answer to an item of the lesson
- **THEN** both streams of teacher A receive one `answer-saved` with the ids of "Anna" and the item, and teacher B's stream receives nothing

#### Scenario: live-lesson/R5-S3 A rejected submit sends nothing
- **GIVEN** an active session of teacher A with the student "Анна", an open teacher stream, an item of the lesson of type text in a Russian course, an item locked by homework (`HOMEWORK_LOCKED`) and an unknown item id
- **WHEN** "Анна" submits an invalid body to the text item, an answer to the locked item and an answer to the unknown item
- **THEN** the responses are 400 `VALIDATION_FAILED`, 409 `HOMEWORK_LOCKED` and 404 `NOT_FOUND`, and the teacher's stream receives no `answer-saved` for any of them, only keepalive comments

#### Scenario: live-lesson/R5-S4 Only a participant of an active session on that lesson is announced
- **GIVEN** teacher A with the students "Anna" (in the active session), "Вера" (not in the session) and "Boris" (in the session, a second lesson of the course is open for him), and an open teacher stream
- **WHEN** "Вера" submits an answer to an item of the session's lesson, "Boris" submits an answer to an item of the second lesson, the session is ended and "Anna" submits an answer, and a new session is started in which the clock then passes the maximum duration and "Anna" submits a different answer
- **THEN** all four submits are 200 and stored, and the teacher's streams receive no `answer-saved` for them

#### Scenario: live-lesson/R5-S5 The event of a Russian answer holds ids only
- **GIVEN** an active session of teacher "Мария Петрова" on the lesson "Падежи и склонения" with the student "Анна Иванова" and an open teacher stream
- **WHEN** "Анна Иванова" submits the answer "родительный" to a text item
- **THEN** the stream receives `answer-saved` with exactly `studentId` and `itemId` and the whole event text contains neither "Анна Иванова" nor "родительный"

#### Scenario: live-lesson/R5-S6 A new session after an ended one is announced
- **GIVEN** teacher A with the student "Anna", an ended session of teacher A on the lesson in which "Anna" took part, a new active session on the same lesson with "Anna" and an open teacher stream of the new session
- **WHEN** "Anna" submits an answer to an item of the lesson
- **THEN** the new session's teacher stream receives exactly one `answer-saved` with the ids of "Anna" and the item

#### Scenario: live-lesson/R5-S7 A rolled-back submit sends nothing
- **GIVEN** an active session of teacher A with the student "Anna", an open teacher stream and a gap-fill item of the lesson
- **WHEN** "Anna"'s submit runs inside a transaction that is rolled back after the submit returned, and then "Anna" submits again normally
- **THEN** no answer of the rolled-back submit is stored, the teacher's stream receives no `answer-saved` for it, and it receives exactly one `answer-saved` for the committed submit

#### Scenario: live-lesson/R5-S8 A repeated submit is announced to nobody
- **GIVEN** an active session of teacher A with the student "Anna", who has answered a gap-fill item wrongly, and open streams of teacher A and "Anna"
- **WHEN** "Anna" submits the stored answer again, and then a different one
- **THEN** both are 200, and each stream receives exactly one event for the item, after the second submit: `answer-saved` for the teacher and `answer-updated` for "Anna"

#### Scenario: live-lesson/R5-S9 A save and a delete tell the teacher that the unfinished answer changed
- **GIVEN** an active session of teacher A with the student "Анна", two teacher streams and a student stream, and teacher B with a stream of another session
- **WHEN** "Анна" saves "родительный" to a text item and then deletes it
- **THEN** each teacher A stream gets `unfinished-changed` twice with exactly `studentId` and `itemId`, the value is readable when the first arrives, no event text holds "родительный" or "Анна", and the student stream and teacher B get nothing

#### Scenario: live-lesson/R5-S10 A save or delete that changes nothing sends nothing
- **GIVEN** an active session with a student, a teacher stream and an item with no unfinished row, and items locked by homework and used up
- **WHEN** the student saves a value with nothing filled, saves the stored answer of an item with no row, deletes with no row and is refused with 400, `HOMEWORK_LOCKED` and `NO_ATTEMPTS_LEFT`
- **THEN** no stream receives anything but `ping`

#### Scenario: live-lesson/R5-S11 A submit that writes no answer but changes the unfinished one tells the teacher
- **GIVEN** a participant with an open teacher stream and student stream, a stored answer to an item and an unfinished row, and another item with a row
- **WHEN** the student submits the stored value to the first and a new value to the second
- **THEN** for the first the teacher gets `unfinished-changed` and no `answer-saved`, for the second `answer-saved` and no `unfinished-changed`; the student stream gets nothing for the first and one `answer-updated` for the second

#### Scenario: live-lesson/R5-S12 A restart or reset that removes only an unfinished answer tells teacher and student
- **GIVEN** a participant with an open teacher stream and student stream, items with a row and no answer, one of them teacher-only
- **WHEN** the student restarts one item, teacher A resets another and the teacher-only one; then, with a row on each of the three again, the student restarts the lesson; then, with a row on each again, teacher A resets the lesson
- **THEN** each time the teacher gets one `unfinished-changed` for each removed row and no `answer-saved`, and the student one `answer-updated` for each removed row but the teacher-only one's; the lesson restart keeps the teacher-only row and sends nothing for it

#### Scenario: live-lesson/R5-S13 A restart or reset that removes an answer sends today's events only
- **GIVEN** a participant with an item that has an answer and a row
- **WHEN** teacher A resets it, and after the student answers and saves again the student restarts it
- **THEN** each time the teacher gets one `answer-saved` and no `unfinished-changed`, and the student one `answer-updated`

#### Scenario: live-lesson/R5-S14 Only a participant of an active session on the lesson is announced
- **GIVEN** a student not in the session, a participant saving in another lesson, an ended session and a session past the max duration
- **WHEN** each saves and deletes an unfinished answer
- **THEN** no teacher stream receives `unfinished-changed`

#### Scenario: live-lesson/R5-S15 A lesson restart or reset that removes an answer sends today's events only
- **GIVEN** a participant with an open teacher stream and student stream and an item that has an answer and a row
- **WHEN** teacher A resets the lesson, and with an answer and a row there again the student restarts the lesson
- **THEN** each time the answer and the row are gone, the teacher gets one `answer-saved` and no `unfinished-changed`, and the student one `answer-updated`

#### Scenario: live-lesson/R5-S16 A send that writes no answer but removes the unfinished one tells the teacher only
- **GIVEN** a participant with an open teacher stream and student stream and a `new` homework with one item with no attempt limit, a stored wrong answer ["x"] and an unfinished row ["x"]
- **WHEN** the student sends the homework
- **THEN** it is 204, the answer is unchanged with its attempts and the row is gone, the teacher gets one `unfinished-changed` and no `answer-saved`, and the student stream no `answer-updated`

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

### Requirement: R7 The teacher sets and clears the shared follow state
`PUT .../{id}/state` SHALL set `partId`, `itemId` (both, uuid|null), 204. Order: session 404, ended/expired 409 `LIVE_SESSION_ENDED`, body or lone `itemId` 400, outside lesson 404, other part's item 400, teacher-only or hidden-part item 409 `ITEM_TEACHER_ONLY`, else hidden part 409 `PART_HIDDEN`. Hiding the followed part nulls both. A change (delete, hide too) sends all streams `state-changed` after commit (may coalesce); `updatedAt` moves only on change. Roles: `course-assignment` R1.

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

### Requirement: R9 Presence is read per role
`GET /api/teacher/live-sessions/{id}/presence` (owner) SHALL answer 200 `{participants: [{studentId, name, connected}], teacherConnected}` ordered as R1; `GET /api/student/live-session/presence` (participant) answers 200 `{teacherConnected}` only. A user is connected while a stream of theirs is open or the last one closed less than `teachdash.live.presence-grace` ago. Both send `no-store`. Others, ended or expired sessions and removed students get the 404 `NOT_FOUND`; roles and 401 as in R4.

#### Scenario: live-lesson/R9-S1 The teacher reads who is connected, ordered by name
- **GIVEN** an active session of teacher A with the students "Boris", "anna" and "Вера", an open stream of "Boris" and "Вера", an open stream of teacher A, and no stream of "anna"
- **WHEN** teacher A reads `/api/teacher/live-sessions/{id}/presence`
- **THEN** the response is 200 with `Cache-Control` containing `no-store` and a body of exactly `participants` and `teacherConnected` true, the participants "anna" (false), "Boris" (true) and "Вера" (true) in that order, each with exactly `studentId`, `name` and `connected`

#### Scenario: live-lesson/R9-S2 A student reads only whether the teacher is connected
- **GIVEN** an active session of the teacher "Мария Петрова" with the students "Анна Иванова" and "Ёлка", an open stream of "Ёлка" and no stream of the teacher
- **WHEN** "Анна Иванова" reads `/api/student/live-session/presence`, then the teacher opens her stream and "Анна Иванова" reads it again
- **THEN** both responses are 200 with `no-store` and a body of exactly `teacherConnected`, false then true, containing no `studentId`, no name and no `participants`

#### Scenario: live-lesson/R9-S3 Others, ended and expired sessions and malformed ids give the same 404
- **GIVEN** teacher A with an active session and the student "Anna", teacher B with an active session and the student "Борис", an ended session of teacher A, a teacher E whose only session is older than `teachdash.live.max-duration` and unmarked, a student "Вера" of teacher A who is in no session and a student "Глеб" whose session was ended
- **WHEN** teacher A reads the presence of teacher B's session, an unknown id, the ended session and "not-a-uuid", teacher E reads the presence of her expired session, and "Вера" and "Глеб" read the student presence
- **THEN** the seven responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Борис", and teacher A's own presence read still answers 200

#### Scenario: live-lesson/R9-S4 Roles and sessions are checked before the id on both reads
- **GIVEN** a live session of teacher A, a logged-in admin, a logged-in student, a logged-in teacher, a teacher C who is then deactivated, and a client with no session
- **WHEN** the admin and the student read the teacher presence, the teacher and the admin read the student presence, teacher C and the client read both, and the admin reads the teacher presence of "not-a-uuid"
- **THEN** the admin's and the student's responses on the teacher read, and the teacher's and the admin's on the student read, are 403 with code `FORBIDDEN`, teacher C's and the client's four are 401 with code `UNAUTHENTICATED`, the one for "not-a-uuid" is 403, none is a 404

#### Scenario: live-lesson/R9-S5 A removed participant leaves the list at once and the student read is 404
- **GIVEN** an active session of teacher A with the students "Anna" and "Борис", both with an open stream, and the participant row of "Борис" removed (setup, directly in the database)
- **WHEN** teacher A reads the teacher presence and "Борис" and "Anna" read the student presence
- **THEN** the teacher's body lists only "Anna" (true), "Борис"'s response is 404 with code `NOT_FOUND` and no `errors` property, and "Anna"'s is 200 with exactly `teacherConnected`

### Requirement: R10 Presence changes are announced after a grace period and never stored
A user's first stream (none open, no grace pending) SHALL send `presence-changed` at once: `{studentId, connected: true}` to teacher streams, `{teacherConnected: true}` to student streams. The `false` event follows only `teachdash.live.presence-grace` (10 s) after a user's last stream is seen closed, if none opened since. Tabs are one presence; students never see another student's; removed participants and ended sessions cause none. The "nothing" statements of R4 to R8 concern their own events.

#### Scenario: live-lesson/R10-S1 A connect is announced at once to the teacher
- **GIVEN** an active session of teacher A with the students "Anna" and "Борис", an open stream of teacher A and no stream of either student
- **WHEN** "Anna" opens the student stream
- **THEN** teacher A's stream receives `presence-changed` whose data is exactly `studentId` of "Anna" and `connected` true, without waiting for the grace, and no event for "Борис"

#### Scenario: live-lesson/R10-S2 The teacher's connect is announced to the students and not to other teachers
- **GIVEN** an active session of the teacher "Мария Петрова" with the students "Анна Иванова" and "Ёлка" with open streams, and a teacher B with an active session and an open stream
- **WHEN** the teacher opens her stream
- **THEN** both students' streams receive `presence-changed` whose data is exactly `teacherConnected` true, teacher B's stream receives nothing, and the teacher's own stream receives no `presence-changed`

#### Scenario: live-lesson/R10-S3 A disconnect is announced only after the grace period
- **GIVEN** an active session of teacher A with the student "Anna", an open stream of teacher A and one of "Anna", the clock fixed, and the grace of 10 s
- **WHEN** "Anna"'s stream is closed by the client and the test waits until the hub has seen the close (Anna's open-stream count in the hub is 0), then the clock is advanced by 9 s and a heartbeat tick passes, then advanced by 2 s more and a heartbeat tick passes again
- **THEN** after the first tick teacher A's stream has received no `presence-changed` and the teacher presence read shows "Anna" connected, after the second it receives `presence-changed` with exactly `studentId` of "Anna" and `connected` false, once, and the read shows her false

#### Scenario: live-lesson/R10-S4 A reconnect within the grace period sends nothing
- **GIVEN** an active session of teacher A with the student "Anna", an open stream of teacher A and one of "Anna", and the grace of 10 s
- **WHEN** "Anna"'s stream is closed by the client and the test waits until the hub has seen the close, the clock is advanced by 5 s, "Anna" opens the stream again, and the clock is advanced by 20 s with a heartbeat tick passing after each step
- **THEN** teacher A's stream receives no `presence-changed` after the first one for "Anna"'s connect, and the teacher presence read shows "Anna" connected

#### Scenario: live-lesson/R10-S5 Several tabs count as one presence
- **GIVEN** an active session of teacher A with the student "Anna" with two open streams (two tabs), an open stream of teacher A, and the grace of 10 s
- **WHEN** "Anna" closes the first tab and the test waits until the hub has seen the close, the clock is advanced by 30 s with a heartbeat tick passing, then she closes the second tab, the test waits until the hub has seen that close, and the clock is advanced by 11 s with a heartbeat tick passing
- **THEN** teacher A's stream receives no `presence-changed` for "Anna" after her first connect until the second close, and then exactly one with `connected` false

#### Scenario: live-lesson/R10-S6 Students never receive another student's presence
- **GIVEN** an active session of teacher A with the students "Anna", "Boris" and "Вера", with an open stream of "Anna" and of "Boris", and an open stream of teacher A
- **WHEN** "Вера" opens a stream and closes it and the test waits until the hub has seen the close, the clock is advanced by 11 s with a heartbeat tick passing, and teacher A opens a second tab and closes it, the test waits until the hub has seen that close, and the clock is advanced by 11 s with a heartbeat tick passing
- **THEN** the streams of "Anna" and "Boris" receive no `presence-changed` carrying a `studentId` and no `connected`, only `teacherConnected` events, none for the second tab of teacher A, and teacher A's stream receives the events of "Вера" with her `studentId`

#### Scenario: live-lesson/R10-S7 A removed participant sends no event when their stream ends
- **GIVEN** an active session of teacher A with the students "Anna" and "Борис", an open stream of teacher A and one of "Борис", and the participant row of "Борис" removed (setup, directly in the database)
- **WHEN** "Борис"'s stream is closed and the test waits until the hub has seen the close, then the clock is advanced by 11 s and a heartbeat tick passes
- **THEN** teacher A's stream receives no `presence-changed` for "Борис" and the teacher presence read lists only "Anna"

#### Scenario: live-lesson/R10-S8 The hub stopping sends no presence event and a restart starts empty
- **GIVEN** an active session of teacher A with the student "Anna", an open stream of teacher A and one of "Anna"
- **WHEN** the hub is stopped, the clock is advanced by 11 s with a heartbeat tick passing, the hub is started again, and teacher A reads the teacher presence and "Anna" reads the student presence before any stream is reopened
- **THEN** at the stop the per-user counts are cleared and no offline entry and no `presence-changed` event is created, the teacher read shows "Anna" false and `teacherConnected` false, the student read shows `teacherConnected` false, and when "Anna" opens a stream again the teacher read shows her true

#### Scenario: live-lesson/R10-S9 The teacher's disconnect is announced to the students only after the grace period
- **GIVEN** an active session of the teacher "Мария Петрова" with the students "Анна Иванова" and "Ёлка" with open streams, an open stream of the teacher, a teacher B with an open stream in her own session, the clock fixed, and the grace of 10 s
- **WHEN** the teacher's stream is closed by the client and the test waits until the hub has seen the close, the clock is advanced by 9 s and a heartbeat tick passes, "Анна Иванова" reads the student presence, the clock is advanced by 2 s and a heartbeat tick passes, then the teacher opens her stream again, closes it, the test waits until the hub has seen that close, and a read follows after the clock is advanced by 5 s with a tick
- **THEN** after the first tick the students' streams have received no `presence-changed` and "Анна Иванова"'s read shows `teacherConnected` true, after the second both students' streams receive `presence-changed` with exactly `teacherConnected` false, once, teacher B's stream and the teacher's own receive none, the teacher's reopen sends `teacherConnected` true, the 5 s after her second close send nothing, and the teacher read and the student read show the same `teacherConnected`

#### Scenario: live-lesson/R10-S10 An ended session sends no presence event and keeps no entry
- **GIVEN** an active session of teacher A with the students "Anna" and "Борис", an open stream of teacher A, of "Anna" and of "Борис", the clock fixed, and the grace of 10 s
- **WHEN** "Anna"'s stream is closed by the client and the test waits until the hub has seen the close, teacher A ends the session, and the clock is advanced by 11 s with a heartbeat tick passing
- **THEN** each remaining stream received `ended` and then closed, no stream received `presence-changed` after the end, the teacher presence read and the student presence read are 404 `NOT_FOUND`, and a new session of teacher A opened afterwards with the same students shows "Anna" false and receives no `presence-changed` for her

### Requirement: R11 A deleted answer is announced to the teacher's streams after commit
A student's restart (`answers` R15) and a teacher's reset (`answers` R16) of an item or a lesson SHALL, after commit, send `answer-saved` `{studentId, itemId}` to every open stream of the owning teacher, one event per deleted answer (locked ones too for a reset), in any order, only when the student takes part in an active session on that lesson (as R5). A call deleting no answer, a skipped locked item, a refused or rolled-back call sends none. Ids only. An unfinished answer removed alone: R5.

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

### Requirement: R13 A student sends the draft of an unsent answer
`PUT /api/student/live-session/drafts/{itemId}` with `{"answer": <any JSON>}` SHALL keep the draft of an answerable, not teacher-only item of the lesson of the caller's active session in memory only (never in the database, logs, traces or metrics; a restart loses it) and return 204. Checks in order: body over 8 KiB 413, session, participant or item 404 (one identical), over 60 requests a minute 429, not a JSON object 400. At most 50 drafts per student; a further item replaces the oldest.

#### Scenario: live-lesson/R13-S1 A draft is kept as sent, with Cyrillic text, and a newer one replaces it
- **GIVEN** an active session of the teacher "Мария Петрова" on the lesson "Падежи и склонения" with the student "Анна Иванова", a text item and a gap-fill item of the lesson, and the clock fixed
- **WHEN** "Анна Иванова" sends `{"answer": "родительный падеж"}` for the text item, then `{"answer": ["в", "на"]}` for the gap-fill item (a body that does not match the item type), then `{}` for a third send to the text item, and after each send the teacher reads her drafts through `live-lesson` R14
- **THEN** each send answers 204 with an empty body; after the first the teacher reads one draft with `answer` exactly "родительный падеж", after the second two drafts, the gap-fill one with `answer` exactly `["в", "на"]`, and after the third the text item's draft has `answer` null, no draft is doubled, and `updatedAt` is the fixed clock value

#### Scenario: live-lesson/R13-S2 A draft is never stored and never logged
- **GIVEN** an active session of teacher A with the student "Анна Иванова" and a text item, and the application log captured
- **WHEN** "Анна Иванова" sends the draft `{"answer": "секретный черновик"}`, then a refused one with that text (an oversized body, an unknown item and a body that is not an object)
- **THEN** the sends answer 204, 413, 404 and 400, no row of any table (including `answers`) and no column holds "секретный черновик", and the captured log contains neither "секретный черновик" nor the student's name

#### Scenario: live-lesson/R13-S3 Every miss is one identical 404
- **GIVEN** a student "Boris" with an active session on the lesson "Past simple" holding a gap-fill item, a theory item, and a second lesson of the same teacher with a gap-fill item; a student "Anna" with a session of another teacher; a student "Вера" in no session; and a student "Глеб" with a session on a lesson holding the item "Ended", which session is then ended
- **WHEN** "Глеб" sends a draft for the item of his ended session, "Вера" sends one for an item of her lesson, "Anna" sends one for the item of the session of "Boris", "Boris" sends one (in a running session) for the theory item, for the item of the second lesson, for an unknown item and for the item "not-a-uuid"
- **THEN** all seven responses are 404 with code `NOT_FOUND`, no `errors` property and equal bodies, and no draft is kept for any of them

#### Scenario: live-lesson/R13-S4 The size limit is 8 KiB and is checked first
- **GIVEN** an active session of teacher A with the student "Anna", a text item and a gap-fill item
- **WHEN** "Anna" sends a body of exactly 8192 bytes whose `answer` is a string, a body of 8193 bytes, a body of 20000 bytes to an unknown item and a body of 20000 bytes in a broken JSON to the text item
- **THEN** the first answers 204 and the draft is read back whole, the other three answer 413 with code `FILE_TOO_LARGE` (the unknown item and the broken JSON do not change that), the 8193-byte body is not kept, and the first draft is unchanged

#### Scenario: live-lesson/R13-S5 A body that is not a JSON object is a validation error
- **GIVEN** an active session of teacher A with the student "Anna", a text item, a draft already kept for it, and an unknown item id
- **WHEN** "Anna" sends the broken JSON `{"answer":`, the JSON with trailing tokens `{"answer":"a"} xyz`, an empty body, the JSON `null`, the JSON `["a"]` and the JSON `"a"` to the text item, and the broken JSON to the unknown item
- **THEN** the first six answer 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "answer", code: "INVALID_FORMAT"}]`, the seventh answers 404 `NOT_FOUND`, and the kept draft is unchanged

#### Scenario: live-lesson/R13-S6 The 61st request in a minute is refused with Retry-After
- **GIVEN** an active session of teacher A with the students "Anna" and "Boris" and a text item, the clock fixed, and the limit of 60 a minute
- **WHEN** "Anna" sends 60 drafts, then a 61st, then an unknown item, then the clock is advanced by 20 s and she sends another, then the clock is advanced to 60 s after the first send and she sends again, while "Boris" sends one after the 61st
- **THEN** the first 60 answer 204, the 61st answers 429 with code `RATE_LIMITED` and a `Retry-After` of whole seconds between 1 and 60 (here 60), the unknown item still answers 404 (not 429), the send after 20 s answers 429 with `Retry-After` 40, the send after the window answers 204, "Boris"'s send answers 204, and the refused sends changed no draft

#### Scenario: live-lesson/R13-S7 A student keeps at most 50 drafts and the oldest is replaced
- **GIVEN** an active session of teacher A with the student "Anna" and 51 text items in the lesson, an open stream of teacher A, and the clock advanced by 1 s after each send
- **WHEN** "Anna" sends one draft for each of the 51 items in order, the teacher reads her drafts, and "Anna" then sends a new draft for the second item
- **THEN** all sends answer 204, the teacher's read holds 50 drafts and not the one of the first item, the teacher's stream received `draft-changed` for the first item when the 51st draft was kept, the second item's draft is replaced in place (still 50 drafts) and no draft of another student changed

#### Scenario: live-lesson/R13-S8 Only an active student sends, and the CSRF token is required
- **GIVEN** an active session of teacher A with the student "Anna" and a text item, a logged-in admin, a logged-in teacher A, a logged-in student "Anna" who is then deactivated, a client with a CSRF cookie and no session, and a logged-in student "Boris" of the session
- **WHEN** the admin, teacher A, the deactivated "Anna" and the client each send a draft with an id that is "not-a-uuid", and "Boris" sends a valid draft without a CSRF token
- **THEN** the admin's and the teacher's responses are 403 with code `FORBIDDEN` (the role is checked before the id), the deactivated student's and the client's are 401 with code `UNAUTHENTICATED`, "Boris"'s is 403 with code `CSRF_INVALID`, and no draft is kept

#### Scenario: live-lesson/R13-S9 A draft of a teacher-only item is not found, also when hidden during the call
- **GIVEN** a student in an active session, a hidden item and a visible item of its lesson
- **WHEN** the student sends a draft for the hidden item, and a draft for the visible item that is hidden between the first check and the keeping of the draft
- **THEN** both are the identical 404 `NOT_FOUND`, and the teacher reads no draft

### Requirement: R14 The teacher reads drafts, and a change is announced, throttled and dropped by rule
`GET /api/teacher/live-sessions/{id}/drafts?studentId=` SHALL return 200 `[{itemId, answer, updatedAt}]` for a participant of own session. A change sends `draft-changed {studentId, itemId}` to the teacher's streams at most once a second per student and item, a drop at once. A draft is dropped, with `draft-changed`, on a submit that writes, a restart or reset that deleted an answer, item delete or hide, part delete, removal and 30 min idle; silently at end or expiry. Students never get drafts.

#### Scenario: live-lesson/R14-S1 The teacher reads the drafts of one student, newest first, and an empty list
- **GIVEN** an active session of the teacher "Мария Петрова" with the students "Анна Иванова" and "Boris", three text items, drafts of "Анна Иванова" for the first item (sent at 10:00:00), the second and the third (both sent at 10:00:05) with the text "дательный падеж" in the third, and no draft of "Boris"
- **WHEN** the teacher reads the drafts of "Анна Иванова" and of "Boris"
- **THEN** both are 200 with `Cache-Control: no-store`; the first is a list of three entries with exactly `itemId`, `answer` and `updatedAt`, ordered by `updatedAt` descending and, for equal times, by `itemId`, with the third item's `answer` exactly "дательный падеж", and the second is `[]`

#### Scenario: live-lesson/R14-S2 Every miss on the read is one identical 404
- **GIVEN** teacher A with an active session with the student "Anna" and a draft of hers, a student "Борис" of teacher A who is not in the session, a teacher B with a session and a student "Вера", an ended session of teacher A and one past the maximum duration
- **WHEN** teacher A reads the drafts of the session of teacher B, of an unknown session id, of the id "not-a-uuid", of the ended session, of the expired session, and of the own session with the `studentId` of "Борис", of "Вера", of an unknown student id and of "not-a-uuid"
- **THEN** all nine responses are 404 with code `NOT_FOUND`, no `errors` property and equal bodies, none contains "Борис", "Вера" or the draft text

#### Scenario: live-lesson/R14-S3 A missing studentId, the roles and the session are checked in order
- **GIVEN** a logged-in admin, a logged-in student "Anna" of the session, a logged-in teacher A who owns an active session, a teacher A2 deactivated afterwards, and a client with no session
- **WHEN** the admin and the student read the drafts of the id "not-a-uuid", the deactivated teacher and the client read the drafts of the session, and teacher A reads them without `studentId`, with a blank `studentId` (`?studentId=`), and with the id of "Anna"
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the deactivated teacher's and the client's are 401 with code `UNAUTHENTICATED`, the two reads without a usable `studentId` (missing, blank) are 400 with code `VALIDATION_FAILED` and `errors` with code `REQUIRED` at `studentId`, and the last is 200

#### Scenario: live-lesson/R14-S4 A change reaches only the streams of the session's teacher, as ids
- **GIVEN** an active session of teacher "Мария Петрова" with the students "Анна Иванова" and "Boris", open streams of the teacher (two tabs), "Анна Иванова" and "Boris", a teacher B with an active session and a stream, a student "Вера" of teacher B with a stream, and an admin whose stream request is refused
- **WHEN** "Анна Иванова" sends the draft "дательный падеж" for a text item
- **THEN** both streams of the teacher receive one `draft-changed` whose data is exactly `studentId` of "Анна Иванова" and `itemId`, the whole event text contains neither the draft text nor the name, and the streams of "Анна Иванова", "Boris", teacher B and "Вера" receive nothing, only keepalive comments

#### Scenario: live-lesson/R14-S5 Changes inside one second are sent once, at the end of it
- **GIVEN** an active session of teacher A with the students "Anna" and "Boris" and two text items, an open stream of teacher A, the clock fixed, and the first send of "Anna" for the first item already announced
- **WHEN** "Anna" sends three more drafts for the first item within the same second and one for the second item, the drain runs while the clock is still inside the second, then the clock is advanced to the end of that second and the drain runs again, and "Boris" sends a draft for the first item in the same second
- **THEN** at the first run the stream has received only the `draft-changed` for the second item of "Anna" and the one of "Boris" (each first change is sent at once), after the second run it has received exactly one more `draft-changed` for the first item of "Anna", the read shows the last of the four texts, and no further event arrives for them

#### Scenario: live-lesson/R14-S6 A submit, a restart and a reset drop the draft, a verdict does not
- **GIVEN** an active session of teacher A on a lesson with the student "Anna", four text items each with a draft of "Anna", stored answers of "Anna" to the second, third and fourth items, the clock fixed, a second change sent for the first item within the same second (pending), and an open stream of teacher A opened after these sends
- **WHEN** "Anna" submits the first item through `answers` R2, restarts the second through `answers` R15, teacher A resets the third through `answers` R16, and sets a verdict and a comment on the answer of the fourth item, then the clock is advanced by 5 s and the drain runs
- **THEN** the stream receives one `draft-changed` for each of the first three items at once, outside the throttle, and no other event after the drain (the pending change of the first never arrives, the verdict and the comment send none), the teacher's read holds only the fourth draft with its text unchanged

#### Scenario: live-lesson/R14-S7 The end of the session drops the drafts without events
- **GIVEN** an active session of teacher A with the students "Anna" and "Boris", drafts of both for a text item, an open stream of teacher A, and a second teacher B with a session, a draft and a stream
- **WHEN** teacher A ends the session
- **THEN** the stream of teacher A receives `ended` and no `draft-changed` and is closed, a read of the ended session is 404, the `LiveDraftStore` holds no draft of that session, and teacher B's draft and stream are unaffected

#### Scenario: live-lesson/R14-S8 A removed participant is dropped by the next tick, an expired session silently
- **GIVEN** an active session of teacher A with the students "Anna" and "Boris" with drafts for a text item, and an open stream of teacher A
- **WHEN** "Boris" is removed from the session by closing his lesson access, a heartbeat tick passes, then the clock is advanced past `teachdash.live.max-duration` and a heartbeat tick passes again
- **THEN** the read of "Boris" is 404 already before the first tick; after it teacher A's stream has received one `draft-changed` with the ids of "Boris" and the item, and "Anna"'s draft remains; after the second tick the stream has received `ended` and no `draft-changed` for "Anna", the `LiveDraftStore` holds no draft of the session, and a new draft of "Anna" is refused with 404

#### Scenario: live-lesson/R14-S9 A draft unchanged for 30 minutes is dropped
- **GIVEN** an active session of teacher A with the student "Anna", drafts for the first and the second item sent at the same time, an open stream of teacher A and the clock fixed
- **WHEN** the clock is advanced by 20 min, "Anna" sends a new draft for the second item, the clock is advanced by 11 min and a heartbeat tick passes, then the clock is advanced by 20 min and a heartbeat tick passes again
- **THEN** after the first tick the stream has received one `draft-changed` for the first item and the read holds only the second draft with the new text; after the second tick the stream has received one more `draft-changed`, for the second item, and the read is `[]`

#### Scenario: live-lesson/R14-S10 A restart or a reset that deletes no answer keeps the draft
- **GIVEN** an active session of teacher A with the student "Anna", two text items each with a draft of "Anna" and no stored answer, and an open stream of teacher A opened after the sends
- **WHEN** "Anna" restarts the first item through `answers` R15 and the lesson through R15, and teacher A resets the second item and the lesson through `answers` R16
- **THEN** all four responses are 204, the teacher's read holds both drafts unchanged, and the stream has received no `draft-changed`

#### Scenario: live-lesson/R14-S11 The delete of an item, alone or with its part, drops its draft
- **GIVEN** an active session of teacher A with the student "Anna" and a lesson of three text items, the first the only item of its part and the second and the third in another part, drafts of "Anna" for all three items, and an open stream of teacher A opened after the sends
- **WHEN** teacher A deletes the second item through `items` R7, and then the part of the first item through `parts` R5
- **THEN** both deletes are 204; the stream has received exactly one `draft-changed` with the ids of "Anna" and the second item and exactly one with the ids of "Anna" and the first item, at once and in that order, and no other `draft-changed`; the teacher's read of the drafts of "Anna" holds only the third item's draft, with its text unchanged

#### Scenario: live-lesson/R14-S12 Hiding an item drops its drafts
- **GIVEN** a student's drafts for two items in an active session
- **WHEN** the teacher hides one item
- **THEN** the teacher's streams get `draft-changed` for it, and the draft read holds only the other draft

#### Scenario: live-lesson/R14-S13 A repeated submit keeps the draft
- **GIVEN** an active session of teacher A with the student "Anna", who has answered a gap-fill item and then sent another text as its draft, and an open teacher stream opened after that
- **WHEN** "Anna" submits the stored answer again
- **THEN** the response is 200, the stream receives no `draft-changed` and the teacher's read still holds the draft

### Requirement: R15 A student's own submit or restart is announced to the student's own streams after commit
A student's submit and item or lesson restart (`answers` R15) SHALL, after commit, send `answer-updated` `{itemId}` to every stream of that student on the lesson's active session, the calling tab too, one per stored or deleted answer, or unfinished answer a restart removes alone (R5); one for an item hidden just after may still arrive. Nobody else gets it. A submit writing no answer, a refused or rolled-back call, a restart deleting neither and a student with no session send none.

#### Scenario: live-lesson/R15-S1 A submit reaches every tab of the student and nobody else
- **GIVEN** an active session of teacher A on the lesson "Past simple" with the students "Anna" and "Boris", two open streams of "Anna", one of "Boris" and one of teacher A, and a gap-fill item "I ___ to school yesterday."
- **WHEN** "Anna" submits the answer "went" to the item
- **THEN** both streams of "Anna" receive one `answer-updated` whose data is exactly `itemId` and no `answer-saved`, when it arrives the stored answer is already readable by "Anna" through `answers` R8, the stream of "Boris" receives nothing, and the teacher's stream receives `answer-saved` as R5 says and no `answer-updated`

#### Scenario: live-lesson/R15-S2 A restart of an item reaches every tab of the student
- **GIVEN** an active session of teacher A on the lesson "Past simple" with the students "Anna" and "Boris", two open streams of "Anna", one of "Boris" and an item with no attempt limit that "Anna" has answered
- **WHEN** "Anna" restarts the item through `answers` R15
- **THEN** both streams of "Anna" receive one `answer-updated` with exactly `itemId`, the answer is already gone when it arrives, and the stream of "Boris" receives nothing

#### Scenario: live-lesson/R15-S3 A restart of a lesson sends one event per deleted answer, with Cyrillic data
- **GIVEN** an active session of teacher "Мария Петрова" on the lesson "Падежи и склонения" with the student "Анна Иванова" and an open stream of hers, three text items of which "Анна Иванова" answered two with "родительный" and "дательный", and a fourth answered item locked by homework
- **WHEN** "Анна Иванова" restarts the lesson through `answers` R15
- **THEN** her stream receives exactly two `answer-updated`, one for each deleted answer, none for the unanswered item and none for the locked one that was kept, and the whole text of the events contains neither "Анна Иванова" nor "родительный"

#### Scenario: live-lesson/R15-S4 A rejected, rolled-back or empty call sends nothing
- **GIVEN** an active session of teacher A with the student "Anna", an open stream of hers, a text item that is answered, a text item locked by homework that she has answered, and an unanswered text item
- **WHEN** "Anna" restarts the locked item, restarts an unknown item, submits an invalid body to the answered text item through the `answers` R2 submit, restarts the unanswered item and the restart of the answered text item runs inside a transaction that is rolled back after it returned
- **THEN** the responses are 409 `HOMEWORK_LOCKED`, 404 `NOT_FOUND`, 400 `VALIDATION_FAILED` and 204, the rolled-back restart leaves the answer stored, and her stream receives no `answer-updated`, only keepalive comments

#### Scenario: live-lesson/R15-S5 A student with no active session on the lesson gets nothing
- **GIVEN** teacher A with the students "Anna" (in the active session), "Вера" (not in the session) and "Boris" (in the session, a second lesson of the course is open for him), and an open stream of "Anna" and of "Boris"
- **WHEN** "Вера" submits an answer, "Boris" submits an answer to an item of the second lesson, the session is ended and "Anna" submits and restarts an answer to an item with no attempt limit, and in a new session the clock then passes the maximum duration and "Anna" submits again
- **THEN** all calls succeed, the answers are stored or deleted, and no stream receives `answer-updated`

#### Scenario: live-lesson/R15-S6 Another student and the owning teacher never get the student's event
- **GIVEN** an active session of teacher A with the students "Anna" and "Boris", and open streams of "Anna", "Boris", teacher A and a teacher B with an active session on another course
- **WHEN** "Anna" submits an answer to an item with no attempt limit and restarts it
- **THEN** only the streams of "Anna" receive `answer-updated` and no `answer-saved`, the streams of "Boris" and teacher B receive nothing, and the stream of teacher A receives no `answer-updated`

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
A committed lesson or part rename, part or item create, move or delete, part hide or show, item edit, teacher-only, hint or attempt-limit change, or import draft save SHALL send `content-changed` `{}` to the lesson's active session's streams (a move between lessons: both), even if unchanged. None if nothing is stored, nor for copies, lesson create/move/delete, course rename or `items` R16. A stream queues at most one; one follows the last change. With none queued, `state-changed` precedes it.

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
- **GIVEN** an active session of teacher A on the lesson "Past simple" with "Anna", the open streams of both, a gap-fill item and a theory item of the lesson, no part hidden, and teacher B with a share link to the lesson
- **WHEN** a part rename with a blank title, an item edit with a stale version and a delete of an unknown item are refused; an item create runs inside a transaction that is rolled back; teacher A creates, moves and deletes another lesson, copies this lesson, renames the course, sends the `DELETE` of the limit of the theory item and a limit `PUT` on it that is refused, shows all parts, and confirms the answers of the gap-fill item (`items` R16); teacher B copies the shared lesson; and teacher A then renames the session's lesson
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

#### Scenario: live-lesson/R19-S12 Hide and show of a part are announced
- **GIVEN** an active session of teacher A on the English lesson "Past simple" with "Anna", following the part "Reading", and the open streams of both
- **WHEN** teacher A hides "Reading", shows it and shows it again, each after the previous events were read
- **THEN** the hide gives each stream `state-changed` with both ids null and then one `content-changed`; each show gives each stream one `content-changed` and no other event; the student lesson read made after the event lacks the part after the hide and has it after each show

#### Scenario: live-lesson/R19-S13 Show-all announces once, and nothing when no part is hidden
- **GIVEN** an active session of the teacher "Мария Петрова" on the lesson "Падежи и склонения" with the student "Анна Иванова", two hidden parts and the open streams of both
- **WHEN** the teacher shows all parts, after the event was read shows all parts again, and renames the lesson only after each stream was read for a few heartbeats following the repeat
- **THEN** the first show-all gives each stream exactly one `content-changed`, and the student lesson read made after it has both parts; after the repeat each stream receives only keepalive comments for those heartbeats; then the rename gives each stream exactly one `content-changed`

#### Scenario: live-lesson/R19-S14 A change of an attempt limit is announced
- **GIVEN** an active session of teacher A with "Anna", the open streams of both, and a gap-fill item of the lesson
- **WHEN** teacher A sets a limit on the item, sets the same value again and clears the limit, each after the previous event was read
- **THEN** each of the three writes gives each stream exactly one `content-changed`, and the student lesson read made after the event shows the `maxAttempts` of that write

### Requirement: R16 A teacher adds students to a running session
`POST /api/teacher/live-sessions/{id}/participants` `{studentIds}` SHALL add own students to the caller's running session and return 200 as R1 with all participants; ids already in are ignored. Order: roles as `course-assignment` R1, session 404, ended/expired 409, body 400, student 404, `LESSON_NOT_OPEN` 409, over 30 in all 400. A refused call adds nobody. Each added student is announced after commit to the teacher's streams only, as `participant-added` `{studentId}`, and loses any held draft.

#### Scenario: live-lesson/R16-S1 Added students join a Russian session and the teacher's streams are told
- **GIVEN** the teacher "Мария Петрова" with the course "Литература 9 класс", the lesson "Падежи и склонения", an active session with "Анна Иванова", the students "Яна Орлова" and "Ёлка" with the lesson open, two teacher streams of the session, a stream of "Анна Иванова", and a teacher B with an active session and a stream
- **WHEN** the teacher adds "Яна Орлова" and "Ёлка", and then "Ёлка" reads the student session
- **THEN** the add is 200 with the shape of R1, `endedAt` null, `startedAt` unchanged and the participants "Анна Иванова", "Ёлка", "Яна Орлова" in that order; each teacher stream receives one `participant-added` per added student with data exactly `studentId` and no name; the streams of "Анна Иванова" and teacher B receive no event; and "Ёлка"'s read is 200 with that session

#### Scenario: live-lesson/R16-S2 Ids already in the session are ignored
- **GIVEN** an active session of teacher A with "Anna" and "Boris", a student "Vera" with the lesson open, and a teacher stream
- **WHEN** teacher A adds "Anna" and "Boris", and then adds "Anna" and "Vera"
- **THEN** both calls are 200; the first returns "Anna" and "Boris" and sends no event; the second returns "Anna", "Boris" and "Vera" and the stream receives exactly one `participant-added`, with the id of "Vera"

#### Scenario: live-lesson/R16-S3 Only an active teacher adds, and the write needs the CSRF token
- **GIVEN** an active session of teacher A with "Anna", a student "Boris" with the lesson open, a teacher stream, a logged-in admin, a logged-in student "Anna", a teacher C who is then deactivated, a client with a CSRF cookie and no session, and teacher A
- **WHEN** the admin and "Anna" add students to the id "not-a-uuid", teacher C and the client add "Boris" to the session, teacher A does so without a CSRF token, and then teacher A does so with it
- **THEN** the admin's and "Anna"'s responses are 403 `FORBIDDEN`, teacher C's and the client's are 401 `UNAUTHENTICATED`, teacher A's first is 403 `CSRF_INVALID`, and none of these adds anybody or sends an event; the last call is 200 and the stream receives one `participant-added` for "Boris"

#### Scenario: live-lesson/R16-S4 Checks run in a fixed order
- **GIVEN** teacher A with an active session with "Anna", an ended session of teacher A, a student "Boris" with the lesson closed, 30 further students with the lesson open, a student "Vera" of teacher B, and teacher B logged in
- **WHEN** teacher B sends `{}` to teacher A's session; teacher A sends `{}` to the ended session; then to the active session sends `{}`, then "Vera" with the 30 students, then "Boris" and "Vera", then "Boris" with 29 of the students
- **THEN** the responses are, in order, 404 `NOT_FOUND`, 409 `LIVE_SESSION_ENDED`, 400 `REQUIRED` at `studentIds`, 400 `TOO_LONG` at `studentIds` (31 ids in one body), 404 `NOT_FOUND`, and 409 `LESSON_NOT_OPEN` although the total would also exceed 30; nobody is added

#### Scenario: live-lesson/R16-S5 Another teacher's, unknown, ended and expired sessions are refused
- **GIVEN** teacher A with an ended session, a teacher E whose only session is older than `teachdash.live.max-duration` and unmarked, teacher B with an active session, and a student of each teacher with the lesson open
- **WHEN** teacher A adds the student to teacher B's session, an unknown session id, the id "not-a-uuid" and the ended session, teacher E adds to the expired session, and teacher A sends the broken JSON `{"studentIds":` to the ended session
- **THEN** the first three are 404 `NOT_FOUND` with no `errors` property, the next two are 409 `LIVE_SESSION_ENDED`, the last is 400 `MALFORMED_REQUEST`, no participant is added and no event is sent

#### Scenario: live-lesson/R16-S6 A malformed body is rejected as at the start
- **GIVEN** an active session of teacher A with "Anna", a student "Борис" with the lesson open, and a teacher stream
- **WHEN** teacher A sends: no body; `null`; `{}`; `studentIds` null, empty, a string, the id of "Борис" twice in two spellings, the id of "Борис" followed by a null element, the id of "Борис" followed by an empty object, and 31 distinct unknown ids; and the top-level values `[]`, `"x"` and `5`
- **THEN** each is 400: `REQUIRED` at `studentIds` for the first five, `INVALID_TYPE` at `studentIds` for the string, `INVALID_FORMAT` at `studentIds` for the duplicate and the null element, `INVALID_TYPE` at `studentIds[1]` for the object element, `TOO_LONG` at `studentIds` for the 31 ids, all with code `VALIDATION_FAILED`; the three top-level values give `MALFORMED_REQUEST` with no `errors`, as `live-lesson` R1 does; nobody is added and no event is sent

#### Scenario: live-lesson/R16-S7 A foreign or unknown student gives one identical 404
- **GIVEN** an active session of teacher A with "Anna", a student "Вера" of teacher A with the lesson open, a student "Борис" of teacher B, a student with no teacher, a student of teacher A not assigned to the course, an admin, and a teacher stream
- **WHEN** teacher A adds "Вера" together with each of "Борис", the student with no teacher, the unassigned student, the admin's id, an unknown id and "not-a-uuid"
- **THEN** all six responses are 404 `NOT_FOUND` with no `errors` property and equal bodies holding no "Борис", "Вера" is not added and no event is sent

#### Scenario: live-lesson/R16-S8 A closed lesson refuses the whole call
- **GIVEN** an active session of teacher A with "Anna", a student "Boris" with the lesson open and a student "Вера" assigned with the lesson closed, and a teacher stream
- **WHEN** teacher A adds "Boris" and "Вера", then opens the lesson for "Вера" and sends the same call
- **THEN** the first is 409 `LESSON_NOT_OPEN` with nobody added and no event, and the second is 200 with all three participants and one `participant-added` each for "Boris" and "Вера"

#### Scenario: live-lesson/R16-S9 A session holds at most 30 students
- **GIVEN** an active session of teacher A with 29 students, two further students X and Y with the lesson open, and a teacher stream
- **WHEN** teacher A adds X and Y, then adds the 29 current students together with X in one body of 30 ids, then adds Y
- **THEN** the first is 400 `VALIDATION_FAILED` `TOO_LONG` at `studentIds` with nobody added and no event, the second is 200 with 30 participants and one `participant-added` for X, and the third is 400 `TOO_LONG` with 30 participants still stored

#### Scenario: live-lesson/R16-S10 Parallel adds cannot pass the limit or add a student twice
- **GIVEN** an active session of teacher A with 29 students, two further students X and Y with the lesson open, teacher B with an active session with 1 student and a further student Z with the lesson open, and a teacher stream of each
- **WHEN** teacher A sends an add of X and an add of Y at the same time, and teacher B sends two adds of Z at the same time
- **THEN** of teacher A's calls one is 200 and the other 400 `TOO_LONG`, with 30 participants stored; both of teacher B's calls are 200 with Z stored once, and teacher B's stream receives exactly one `participant-added`; no response is a 500

#### Scenario: live-lesson/R16-S11 An add racing the end of the session is never a 500
- **GIVEN** two active sessions of two teachers, each with a further student with the lesson open
- **WHEN** on the first the add is queued before the end, and on the second the end is queued before the add, both calls being in flight at once
- **THEN** both ends are 204; on the first the add is 200 and the student is stored in the ended session; on the second the add is 409 `LIVE_SESSION_ENDED` and the student is not stored; no response is a 500

#### Scenario: live-lesson/R16-S12 An add racing a close of the lesson leaves nobody without access
- **GIVEN** two active sessions of two teachers, each with a further student "Борис" with the lesson open
- **WHEN** on the first the add of "Борис" is queued before the close of the lesson for him, and on the second the close is queued before the add, both calls being in flight at once
- **THEN** both closes are 204; the first add is 200 and the second 409 `LESSON_NOT_OPEN`; after both, neither session stores "Борис" as a participant; no response is a 500

#### Scenario: live-lesson/R16-S13 A student added again starts without the old drafts
- **GIVEN** an active session of teacher A with "Anna" and "Борис", a draft of each for a text item, a teacher stream, and the lesson closed and opened again for "Борис" with no heartbeat tick in between
- **WHEN** teacher A adds "Anna" and "Борис"
- **THEN** the response is 200, the stream receives `participant-added` for "Борис" only and one `draft-changed` with the ids of "Борис" and the item and no other `draft-changed`, the draft read of "Борис" is `[]`, and the draft of "Anna" is unchanged

### Requirement: R17 The teacher's streams learn of a participant who is gone
On each heartbeat tick, a teacher stream of a running session SHALL get `participant-removed` `{studentId}`, once per removal, for each student it knows, from its first `state` or a `participant-added`, who is no longer a participant, whatever removed them. Student streams never get it, and a stream that the tick closes gets none. "Nothing", "no event" and "no further event" elsewhere, in this capability or another, concern their own events.

#### Scenario: live-lesson/R17-S1 Every kind of removal is told to every teacher stream
- **GIVEN** an active session of teacher A with "Anna", "Борис", "Вера" and "Глеб", two teacher streams, a stream of "Anna", and a teacher B with an active session and a stream
- **WHEN** teacher A closes the lesson for "Борис", unassigns the course from "Вера" and removes "Глеб" from the teacher's students
- **THEN** within two heartbeats of each removal each teacher stream receives `participant-removed` with data exactly `studentId` of that student, once each and no more on later ticks; the streams of "Anna" and teacher B receive no `participant-removed`; and the session is still active with "Anna"

#### Scenario: live-lesson/R17-S2 A student announced by participant-added is told when removed, without a presence event
- **GIVEN** an active session of teacher A with "Anna", a teacher stream opened before the add, and a student "Борис" with the lesson open
- **WHEN** teacher A adds "Борис", "Борис" opens the student stream, teacher A closes the lesson for him, and then the presence grace passes with a further heartbeat tick
- **THEN** the teacher stream receives `participant-added`, `presence-changed` with `connected` true and then one `participant-removed` for "Борис", and no `presence-changed` with `connected` false; the stream of "Борис" is closed

#### Scenario: live-lesson/R17-S3 A stream the tick closes gets no participant-removed
- **GIVEN** teachers A, B, C and D, each with an active session with a student and an open teacher stream, and a teacher E in the same state as a control
- **WHEN** teacher A is deactivated, the lesson of teacher B's student is closed and teacher B then logs out, the lesson of teacher C's session is deleted, the session of teacher D, started earlier than the others, passes `teachdash.live.max-duration` with its student's lesson closed, and the lesson of teacher E's session is closed for the student
- **THEN** the streams of A and B are closed with no further event, those of C and D receive only `ended` and are closed, none of the four receives `participant-removed`, and E's stream stays open and receives one

#### Scenario: live-lesson/R17-S4 Removed and added again between two ticks gives no participant-removed
- **GIVEN** an active session of teacher A with "Anna" and "Борис", a teacher stream, a stream of "Борис", and no heartbeat tick running by itself
- **WHEN** teacher A closes the lesson for "Борис", opens it again, adds him, and two heartbeat ticks then pass
- **THEN** the teacher stream receives `participant-added` for "Борис" and no `participant-removed`, and the stream of "Борис" is still open

#### Scenario: live-lesson/R17-S5 An add racing a connect or a tick gives no false removal
- **GIVEN** a running session, a teacher stream, a student "X" who is added while the stream connects, after it is registered and before its first `state` is read, and a student "Y" who is added while a heartbeat tick of that stream is reading the participants
- **WHEN** further heartbeat ticks pass, and then "X" is removed from the session
- **THEN** no `participant-removed` names "X" or "Y" before the removal; "X" is named by the first `state`, by a `participant-added`, or both; and after the removal the stream receives exactly one `participant-removed`, for "X"

#### Scenario: live-lesson/R17-S6 A student removed again after being added again is told again
- **GIVEN** an active session of teacher A with "Anna" and "Борис", and a teacher stream
- **WHEN** teacher A closes the lesson for "Борис", after the stream's `participant-removed` opens it again and adds him, and after the `participant-added` closes it once more
- **THEN** the stream receives `participant-removed`, `participant-added` and a second `participant-removed`, each for "Борис", and no further one on later ticks

### Requirement: R20 A stream that falls too far behind is closed
An event queued for a stream with 64 or more events waiting SHALL close that stream alone, without `ended`, drop that event and the waiting ones, and free its place among the user's 5 (R6) at once. Publishers SHALL NOT wait for it; other streams are unaffected. A new stream starts with the current `state` (R6, R8). For the closed stream only, this overrides every promise of this spec that an event is sent to or received by a stream, such as those of R4, R5, R7, R10 to R12, R14 to R17 and R19.

#### Scenario: live-lesson/R20-S1 One event too many closes that stream alone
- **GIVEN** two open streams of one user on one session, one that receives and one that cannot be written to because its first `state` is still being read, and 64 events published to the session and waiting on the second, which is still open
- **WHEN** one more event is published
- **THEN** while that read is still held, the user's count of open streams has fallen by one and the response of the held stream is complete, with no `ended` and none of the 65 events; the other stream stays open and has received all 65

#### Scenario: live-lesson/R20-S2 A new stream starts from the current state
- **GIVEN** a stream closed because it fell too far behind, and a follow state set after that stream was opened
- **WHEN** the same user opens a new stream and another event is then published
- **THEN** the new stream's first event is `state` with the current `partId` and `itemId`, followed by the new event, and it receives none of the dropped events

#### Scenario: live-lesson/R20-S3 A blocked write does not hold the publisher back
- **GIVEN** an open stream on which the write of an event is blocked, and 64 events published to the session and waiting on it, which is still open
- **WHEN** one more event is published
- **THEN** while the write is still blocked, the publish has returned and the user's count of open streams has fallen by one; once the write finishes, the response of the stream is complete, with no `ended` and none of the 65 events
