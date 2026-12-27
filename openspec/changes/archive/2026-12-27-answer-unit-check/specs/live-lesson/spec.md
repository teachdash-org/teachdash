# Spec Delta

## MODIFIED Requirements

### Requirement: R5 A saved answer is announced to the teacher's streams after commit
`AnswerService.submit` SHALL, after its transaction commits, send `answer-saved` `{studentId, itemId}` to every open stream of the owning teacher on the session, only when the student takes part in an active session on that lesson. A student's stream never gets `answer-saved` (it gets `answer-updated`, `live-lesson` R15), a rejected or rolled-back submit or one that writes nothing (`answers` R31) sends nothing, and the event holds ids only, no answer text, name or result.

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
A student's submit and item or lesson restart (`answers` R15) SHALL, after commit, send `answer-updated` `{itemId}` (ids only) to every open stream of that student on the lesson's active session, the calling tab included, one per stored or deleted answer; one for an item hidden just after the commit may still arrive. Nobody else gets it. A submit writing nothing (`answers` R31), a refused or rolled-back call, a restart that deletes nothing and a student with no session send nothing.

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
