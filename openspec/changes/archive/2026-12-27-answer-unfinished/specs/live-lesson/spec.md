## MODIFIED Requirements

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
