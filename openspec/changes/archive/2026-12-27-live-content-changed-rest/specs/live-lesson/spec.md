## MODIFIED Requirements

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
