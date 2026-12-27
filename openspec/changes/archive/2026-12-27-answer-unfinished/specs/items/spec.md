## MODIFIED Requirements

### Requirement: R11 A move to another lesson deletes the answers and homework of the item
A move inside one lesson SHALL keep the answers, unfinished answers (`answers` R25) and homework of the item. A move to another lesson (of the same or another course) SHALL delete the answers and unfinished answers to the item of every student, also with the lesson closed, with their media links and files, and remove the item from every homework (a homework left empty is deleted); others are unchanged. A live focus on the moved item is cleared.

#### Scenario: items/R11-S1 A move inside one lesson keeps the answers and the homework
- **GIVEN** a logged-in teacher A with the student "Anna" assigned to the course "English B1" (instruction "en", target "en"), the lesson "Present Simple" open for her with the parts "Warm-up" (the photo-answer item "One" answered by Anna with a photo and its file) and "Reading" (the item "Two"), and a homework of Anna holding "One"
- **WHEN** teacher A moves "One" to "Reading" at position 1
- **THEN** the response is 200; Anna's answer to "One" still exists with its verdict, comments and media link and its file, her homework still holds "One" with its position, and the answer's `course_id` is unchanged

#### Scenario: items/R11-S2 A move to another lesson of the same course deletes the answers of every student
- **GIVEN** a logged-in teacher A with the students "Anna" (lesson "Падежи" open) and "Борис" (the lesson closed after answering, the answer kept by answers R1-S8) assigned to the course "Литература 9 класс" (instruction "ru", no target) with the lessons "Падежи" (part "Разминка" holding the photo-answer item "Один" and the gap-fill item "Два", both answered by both students, "Один" with a photo and its file for Anna) and "Слова" (part "Новые" holding "Три"), and the answer of Anna to "Три" and a student "Вера" of teacher B assigned to a course with an answer
- **WHEN** teacher A moves "Один" to "Слова", "Новые"
- **THEN** the response is 200; the answers of Anna and "Борис" to "Один" are gone, with the answer media link rows and, after the response, the media file; their answers to "Два" and "Три" are unchanged, as are "Вера"'s answer and the lesson access rows of both students

#### Scenario: items/R11-S3 A move to a lesson of another course deletes the answers
- **GIVEN** a logged-in teacher A with the student "Anna" assigned to the courses "English B1" and "English B2" (both instruction "en", target "en"), each with a lesson open for her and a part, the part of "English B1" holding the photo-answer item "One" and the gap-fill item "Two", both answered by Anna, "One" with a photo and its file, and the part of "English B2" holding the item "Three" answered by Anna
- **WHEN** teacher A moves "One" to the part of "English B2" at position 1
- **THEN** the response is 200, Anna's answer to "One" and its media links and file are gone, her answers to "Two" and "Three" are unchanged, and Anna reads "One" in "English B2" as not answered

#### Scenario: items/R11-S4 A move to another lesson removes the item from every homework and deletes a homework left empty
- **GIVEN** a logged-in teacher A with the students "Anna" and "Boris" assigned to a course, the lesson "Verbs" open for both holding the items "One" and "Two", the lesson "Nouns" with a part, a homework of Anna in the status "new" holding "One" and "Two", a homework of Anna in the status "returned" holding "One", a homework of Boris in the status "review" holding "One", a homework of Boris in the status "completed" holding "One" and "Two", and a homework of Boris holding only "Two"
- **WHEN** teacher A moves "One" to the lesson "Nouns"
- **THEN** the response is 200; the homework of Anna "new" holds "Two" only, the homework of Boris "completed" holds "Two" only, the "returned" homework of Anna and the "review" homework of Boris and their item rows are gone, Boris's homework holding only "Two" is unchanged, and the statuses and `updated_at` of the remaining homework are unchanged

#### Scenario: items/R11-S5 A move to another lesson clears a focus on the item and drops its drafts
- **GIVEN** an active live session of teacher A on the lesson "Past simple" whose stored state is the part "Reading" and the item "Exercise 2" (set directly in the database, `state_updated_at` at a known time), an open teacher stream and an open stream of the student "Anna" who has sent a draft for "Exercise 2", the item "Exercise 1" in "Reading", a lesson "Future" with a part, and teacher B with an active session and an open stream
- **WHEN** teacher A moves "Exercise 1" to the part of "Future", and then moves "Exercise 2" to it
- **THEN** both responses are 200; after the first the stored state is unchanged and no `state-changed` was sent; after the second the streams of teacher A and "Anna" each receive `state-changed` with `partId` of "Reading" and `itemId` null, sent by the move and not by a heartbeat, teacher B's stream is read until the second `ping` after the response and holds no `state-changed`, the stored state is "Reading" with no item and the same `updatedAt` as before, and the teacher reads no draft for "Exercise 2"

#### Scenario: items/R11-S6 A move inside one lesson clears a focus on the moved item and keeps its drafts
- **GIVEN** an active live session of teacher A on the lesson "Past simple" focused on the part "Reading" and the item "Exercise 2", the lesson's parts "Reading" and "Writing", and an open stream of the student "Anna" who has sent a draft for "Exercise 2"
- **WHEN** teacher A moves "Exercise 2" to the part "Writing"
- **THEN** the response is 200, "Anna"'s stream receives `state-changed` with `partId` of "Reading" and `itemId` null, the stored state is "Reading" with no item and the same `updatedAt` as before, and the teacher still reads the draft for "Exercise 2"

#### Scenario: items/R11-S7 A submit racing a move to another lesson ends without deadlock and with no answer to the moved item
- **GIVEN** a logged-in teacher A with the student "Anna" assigned to a course, the lesson "Verbs" open for her holding the gap-fill item "One", the lesson "Nouns" with a part, and "One" unanswered
- **WHEN** Anna submits an answer to "One" and teacher A moves "One" to "Nouns" at the same time (`support.Parallel.run`), repeated for 10 fresh items
- **THEN** no response is a server error, each move is 200, each submit is a success or a 404 `NOT_FOUND` (the item left the lesson), and after all requests no answer row of any moved item exists

#### Scenario: items/R11-S9 A first answer in flight when a move to another lesson starts is removed by the move
- **GIVEN** a logged-in teacher A with the student "Anna" assigned to a course, the lesson "Verbs" open for her holding the gap-fill item "One" with no answer, and the lesson "Nouns" with a part
- **WHEN** a transaction of Anna's first answer to "One" has locked the item as the answer submit does and inserted the answer but not committed, and teacher A moves "One" to "Nouns"
- **THEN** the move does not finish while that transaction is open, and after it commits the move is 200 and no answer row of "One" exists

#### Scenario: items/R11-S8 Other teachers' content and answers are not touched by a move
- **GIVEN** teacher A with the student "Anna" and the answered item "One" in the lesson "Verbs", the lesson "Nouns" with a part, and teacher B with a student "Вера" with an answered item "Вопрос" and a homework holding it
- **WHEN** teacher B moves "One" (teacher A's item) under teacher B's own session, and then teacher A moves "One" to "Nouns"
- **THEN** teacher B's move is 404 `NOT_FOUND` and changes nothing, teacher A's is 200, and "Вера"'s answer to "Вопрос" and her homework are unchanged

#### Scenario: items/R11-S10 A move to another lesson deletes the unfinished answers, also of students with no answer
- **GIVEN** an item with an answer of "Anna", an unfinished row of "Борис" who has no answer, and a row of "Anna" for another item
- **WHEN** teacher A moves the first item to another lesson of the same course, and in a second run of another course
- **THEN** it is 200, both students' rows of the moved item are gone and the other row stays

#### Scenario: items/R11-S11 A move inside one lesson keeps the unfinished answers
- **GIVEN** an item with an unfinished row
- **WHEN** teacher A moves it to another part of the same lesson
- **THEN** the row stays unchanged

#### Scenario: items/R11-S12 A save racing a move leaves no row for the moved item
- **GIVEN** an item with no unfinished row
- **WHEN** the student saves and teacher A moves it to another lesson at the same time, repeated for 10 fresh items
- **THEN** no response is a server error, each save is 204 or 404, each move is 200 and no unfinished row of a moved item remains
