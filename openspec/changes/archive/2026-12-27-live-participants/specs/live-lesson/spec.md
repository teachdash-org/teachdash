# Spec Delta

## ADDED Requirements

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
