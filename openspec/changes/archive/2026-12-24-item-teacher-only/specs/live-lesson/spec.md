# Spec Delta

## MODIFIED Requirements

### Requirement: R7 The teacher sets and clears the shared follow state
`PUT /api/teacher/live-sessions/{id}/state` with `partId` and `itemId` (both, uuid or null) SHALL set the state, 204. Order: session 404, ended/expired 409 `LIVE_SESSION_ENDED`, body 400, `itemId` but no `partId` 400, part/item outside the lesson 404, item of another part 400, teacher-only 409 `ITEM_TEACHER_ONLY`. `updatedAt` changes only on change. A change, delete or hiding of the focus sends all streams `state-changed` after commit; quick changes may coalesce. Roles as `course-assignment` R1.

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
- **THEN** the responses are 409 `ANSWER_AUTO_CHECKED` and 409 `ANSWER_CHANGED`, the rolled-back comment is not stored, and neither stream receives `answer-updated` or `answer-saved` for any of them, only keepalive comments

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
`GET /api/teacher/live-sessions/{id}/drafts?studentId=` SHALL return 200 `[{itemId, answer, updatedAt}]` for a participant of own session. A change sends `draft-changed {studentId, itemId}` to the teacher's streams at most once a second per student and item, a drop at once. A draft is dropped, with `draft-changed`, on submit, a restart or reset that deleted an answer, delete or hiding of its item, delete of its part, removal and 30 min idle; silently at end or expiry. Students never get drafts.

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

### Requirement: R15 A student's own submit or restart is announced to the student's own streams after commit
A student's own submit (R5) and item or lesson restart (`answers` R15) SHALL, after commit, send `answer-updated` `{itemId}` (ids only) to every open stream of that student on the lesson's active session, the calling tab included, one per stored or deleted answer; one for an item hidden just after the commit may still arrive. Other students and every teacher get no `answer-updated`. A refused or rolled-back call, a restart that deletes nothing and a student with no session send nothing.

#### Scenario: live-lesson/R15-S1 A submit reaches every tab of the student and nobody else
- **GIVEN** an active session of teacher A on the lesson "Past simple" with the students "Anna" and "Boris", two open streams of "Anna", one of "Boris" and one of teacher A, and a gap-fill item "I ___ to school yesterday."
- **WHEN** "Anna" submits the answer "went" to the item
- **THEN** both streams of "Anna" receive one `answer-updated` whose data is exactly `itemId` and no `answer-saved`, when it arrives the stored answer is already readable by "Anna" through `answers` R8, the stream of "Boris" receives nothing, and the teacher's stream receives `answer-saved` as R5 says and no `answer-updated`

#### Scenario: live-lesson/R15-S2 A restart of an item reaches every tab of the student
- **GIVEN** an active session of teacher A on the lesson "Past simple" with the students "Anna" and "Boris", two open streams of "Anna", one of "Boris" and an item that "Anna" has answered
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
- **WHEN** "Вера" submits an answer, "Boris" submits an answer to an item of the second lesson, the session is ended and "Anna" submits and restarts an answer, and in a new session the clock then passes the maximum duration and "Anna" submits again
- **THEN** all calls succeed, the answers are stored or deleted, and no stream receives `answer-updated`

#### Scenario: live-lesson/R15-S6 Another student and the owning teacher never get the student's event
- **GIVEN** an active session of teacher A with the students "Anna" and "Boris", and open streams of "Anna", "Boris", teacher A and a teacher B with an active session on another course
- **WHEN** "Anna" submits an answer and restarts it
- **THEN** only the streams of "Anna" receive `answer-updated` and no `answer-saved`, the streams of "Boris" and teacher B receive nothing, and the stream of teacher A receives no `answer-updated`
