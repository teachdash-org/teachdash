## ADDED Requirements

### Requirement: R10 The send submits the unfinished answers that are valid
Before the status changes, the send of R5 SHALL submit, as `answers` R2 and in homework order, the unfinished answer (`answers` R25) of each available, not locked item. It skips one saved for another payload or barred by R25, with every unit finished, with nothing filled or refused by the type; a skipped one is kept and the item's answer stays as it is. No item fails the send; a database error fails it whole.

#### Scenario: homework/R10-S1 The send checks the unfinished answers and counts an attempt
- **GIVEN** an English homework `new` with a two-gap item with a stored wrong gap one and an unfinished row ["", "dog"], a numeric item with no answer and a row ["5"], an item with no row, the student's teacher with open streams and an active session
- **WHEN** the student sends the homework
- **THEN** it is 204; each filled unit is checked and counted once, the stored units of the other gap stay, both rows are gone, the homework is `on review` with `sentAt` set, the teacher gets the one `HOMEWORK_SENT` notification, and after commit `answer-saved` for each of the two items and the student `answer-updated`

#### Scenario: homework/R10-S2 A redo item of a returned homework is submitted before it locks
- **GIVEN** a `returned` Russian homework with a `redo` item whose gap is wrong and used up and an unfinished row ["кот"], and a `done` item with a row
- **WHEN** the student sends the homework
- **THEN** it is 204, the redo item holds "кот" with a new `submittedAt` and the review moved to `previous`, its row is gone, and the `done` item's answer and row are unchanged

#### Scenario: homework/R10-S3 A value saved for another payload is not checked
- **GIVEN** a `new` homework with a two-gap item whose row was saved before the gaps were edited, and one whose row was saved before a title-only edit
- **WHEN** the student sends the homework
- **THEN** it is 204, the first item has no answer, keeps its row and counts as not answered, and the second is checked and its row gone

#### Scenario: homework/R10-S4 A finished, empty, closed, locked or unavailable item is skipped and keeps its row
- **GIVEN** a `new` homework with: an item with every unit finished, one whose row holds only blanks, one of a lesson closed after the save, one that a newer `completed` homework of the student locks, one then made teacher-only and one of a part then hidden, each with a row
- **WHEN** the student sends the homework
- **THEN** it is 204, no answer is written or counted for any of them, every row is unchanged, and no `answer-saved` is sent

#### Scenario: homework/R10-S5 A value the type refuses keeps the whole row and does not stop the others
- **GIVEN** a `new` homework whose first item is a free-text item with `minLength` 20 and row "Hi", second a matching item with a row that uses one right value twice, third a gap-fill item with a row ["cat"]
- **WHEN** the student sends the homework
- **THEN** it is 204, the first two have no answer and keep their rows, the third is checked and its row gone

#### Scenario: homework/R10-S6 Empty units are normalised to the form of the type
- **GIVEN** a `new` homework with a reorder item of two sentences with a row whose first sentence is built and the second `[]`, a numeric item with a row ["5", "  "], a dropdown item with a row [1, ""], a sort item with one of its three words placed, a blank word beside it and a blank text as its second column, and a two-gap gap-fill item with a row [null, "dog"]
- **WHEN** the student sends the homework
- **THEN** it is 204, each built or filled unit is checked, no attempt is counted for an empty one, each answer is stored not complete and each row is gone

#### Scenario: homework/R10-S7 A free text and an unchecked test are submitted whole
- **GIVEN** a `new` homework with a free-text item and an unchecked test with rows
- **WHEN** the student sends the homework
- **THEN** it is 204, both answers are stored as `unchecked` with the sent values and both rows are gone

#### Scenario: homework/R10-S8 A corrupt stored answer skips that item only
- **GIVEN** a `new` homework with an item whose stored answer is damaged so that it cannot be read and an item after it, both with rows, and the log output being captured
- **WHEN** the student sends the homework
- **THEN** it is 204, the damaged answer and its row are unchanged, the other item is checked, and the log holds the item and student ids and no answer or payload text

#### Scenario: homework/R10-S9 A corrupt stored answer of a redo item is left as it is
- **GIVEN** a `returned` homework with a `redo` item whose stored answer is damaged, with an unfinished row
- **WHEN** the student sends the homework
- **THEN** it is 204 and the damaged row has the same `submittedAt`, `previous_*` and answer

#### Scenario: homework/R10-S10 A database error fails the whole send
- **GIVEN** a `new` homework with two items with rows, the database made to raise on the write of the second answer
- **WHEN** the student sends the homework
- **THEN** it is 500, the homework is still `new`, neither item has an answer, both rows are unchanged and no notification or event is sent

#### Scenario: homework/R10-S11 A homework that cannot be sent submits nothing
- **GIVEN** an `on review` and a `completed` homework holding items with rows, and another student's `new` homework
- **WHEN** the student sends each of the three
- **THEN** the responses are 409 `HOMEWORK_NOT_SENDABLE`, 409 `HOMEWORK_NOT_SENDABLE` and 404 `NOT_FOUND`, and no answer or row has changed

#### Scenario: homework/R10-S12 A send racing a save, a submit or a restart ends in one order
- **GIVEN** `new` homeworks each with one item with an unfinished row, the test holding a lock that queues both requests
- **WHEN** the send and a save, a submit of another value, an item restart and a lesson restart are sent in each order and released
- **THEN** with the other first it is applied and the send submits what is then unfinished; with the send first a save, a submit and an item restart are 409 `HOMEWORK_LOCKED` and the lesson restart is 204 and keeps the answer that the send stored; no attempt is counted twice and no response is a 500

#### Scenario: homework/R10-S13 A send racing an item edit ends in one order
- **GIVEN** a `new` homework with an item with an unfinished row, the test holding the teacher row
- **WHEN** the send and a payload edit of the item are sent in each order and released
- **THEN** with the send first the value is checked against the old payload, with the edit first it is skipped and kept; both requests succeed

#### Scenario: homework/R10-S14 The send logs no answer text
- **GIVEN** a `new` homework with an item with a row "секретныйчерновик" and one with a refused row "badsecret", and the log output being captured
- **WHEN** the student sends it
- **THEN** it is 204 and the log holds neither string nor the item payload

#### Scenario: homework/R10-S15 A newer submit keeps the value of other content out of the send, also after a reverted edit
- **GIVEN** a `new` homework with two two-gap items, each with an unfinished row ["a", "b"], the gaps of both then edited
- **WHEN** the student submits ["x", ""] to both, the teacher takes both edits back, and the student reads the homework, saves ["", "c"] to the second and sends the homework
- **THEN** the read holds `unfinished` ["a", "b"] with `itemChanged` true for both; the send is 204; the first item keeps its row, and its answer still holds ["x", ""] with the `submittedAt` and attempts of the submit; gap two of the second is checked with "c" and its row is gone

#### Scenario: homework/R10-S16 An empty test selection is sent as `answers` R31 decides
- **GIVEN** a `new` homework with a test item of two questions, the first with one right option and the second with none, with a row [[], []], a test item whose questions have right options with a row [[]], and an unchecked test with a row [[], null]
- **WHEN** the student sends the homework
- **THEN** it is 204; the first item's question two is checked and counted once, its answer holds [[], []] and its row is gone; the second and third have no answer and their rows are unchanged

#### Scenario: homework/R10-S17 A skipped item keeps its stored answer, which counts as before
- **GIVEN** a `new` homework with a `maxAttempts` 1 item with a complete wrong answer and a row, and an item with no answer and a row saved before a payload edit
- **WHEN** the student sends the homework and lists their homework
- **THEN** it is 204, the first answer and both rows are unchanged, and `answeredCount` is 1

#### Scenario: homework/R10-S18 A corrupt stored item does not fail the send
- **GIVEN** a `new` homework with a gap-fill item whose stored payload is damaged in the database (no `segments`), with a row saved for that payload, an item whose stored type is not known, with a row, and an item after them with a row, and the log output being captured
- **WHEN** the student sends the homework
- **THEN** it is 204, the damaged item and the one of unknown type have no answer and keep their rows, the last item is checked, and the log holds the ids of both skipped items and of the student and no exception message, cause, answer or payload text

#### Scenario: homework/R10-S19 A value typed after a stored answer is submitted
- **GIVEN** a `new` homework with a free-text item with a stored answer "old text" and a row "new text", and a one-gap item with `maxAttempts` 1 and a used-up wrong answer ["A"], corrected by the teacher so that "A" is accepted, with a row ["A"] saved after that
- **WHEN** the student sends the homework
- **THEN** it is 204, the first answer is "new text" and `unchecked`, the second is `correct` with one attempt of the present payload, and both rows are gone

## MODIFIED Requirements

### Requirement: R4 The student lists and reads their own homework
`GET /api/student/homework` SHALL list `{id, courseId, courseTitle, title, dueDate, status, createdAt, itemCount, answeredCount}` (complete: `answers` R32); `.../{homeworkId}` reads `createdAt`, `teacherName`, `instruction`, `sentAt`, `completedAt`, `reviewComment`, `reviewCommentAt`, `items` with `hint`, `maxAttempts`, `unfinished` (`answers` R26), null if the lesson is closed (`type`, `title`, `lessonTitle` stay). No teacher-only item in items or counts. Else 404 (403, 401); `no-store`.

#### Scenario: homework/R4-S1 The list holds all courses and statuses newest first, with the item and answered counts
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") and to the course "Литература 9 класс" (instruction "ru") of teacher A, a student "Boris" assigned to "English B1" with a homework, a student "Вера" with no homework, and homework of Anna created directly: in "English B1" at 10:00 titled "Неделя 1" with the due date "2026-03-20", status `completed` and three items of which two are answered (one answer row `wrong`, one `unchecked`); in "English B1" at 12:00 untitled, status `new`, one item, unanswered; in "Литература 9 класс" at 12:00 titled "Сочинение", status `on review`, two items, both answered
- **WHEN** "Anna Smith" sends `GET /api/student/homework` and "Вера" sends it
- **THEN** the first response is 200 with a `Cache-Control` containing `no-store` and a plain array of three entries, each exactly `{id, courseId, courseTitle, title, dueDate, status, createdAt, itemCount, answeredCount}`, in the order 12:00 (smaller id first), 12:00, 10:00, with `createdAt` the creation instant of each (12:00, 12:00 and 10:00); the last has `courseTitle` "English B1", `title` "Неделя 1", `dueDate` "2026-03-20", `status` "completed", `itemCount` 3 and `answeredCount` 2; the entry of "Сочинение" has `courseTitle` "Литература 9 класс", `status` "on review" and `answeredCount` 2; the untitled one has `title` and `dueDate` null and `answeredCount` 0; Boris's homework is absent; "Вера" gets 200 `[]`

#### Scenario: homework/R4-S2 One homework is read with the teacher, the review comment and items that carry the student projection and the answer entry of R8, in ru
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of the teacher "Мария Петрова", the lessons "Сказки" and "Басни" open for her, and a homework of hers created directly with the status `returned`, the title "Неделя 1", the instruction "Сделай оба, ёлка", the due date "2026-03-20", `sent_at` and `review_comment` "Перепиши ещё раз" with `review_comment_at` set, holding in this order the gap-fill item "Лес" (in "Басни", gaps ("кот") and ("сидит", "лежит"), state `redo`), the untitled voice-recording item (in "Сказки", state `todo`, unanswered) and the gap-fill item "Дом" (in "Сказки", state `done`); Анна's answers created directly: "Лес" with `previous_*` set (the earlier teacher's comment "Проверь окончания") and "Дом"
- **WHEN** "Анна Иванова" sends `GET /api/student/homework/{homeworkId}`, and then reads the answers of "Басни" and of "Сказки" with `GET .../lessons/{lessonId}/answers`
- **THEN** the first response is 200 with `no-store` and exactly `{id, courseId, courseTitle, teacherName, title, instruction, dueDate, status, createdAt, sentAt, completedAt, reviewComment, reviewCommentAt, items}` with `teacherName` "Мария Петрова", `courseTitle` "Литература 9 класс", `status` "returned", `completedAt` null, and `title`, `instruction`, `dueDate`, `createdAt`, `sentAt`, `reviewComment` and `reviewCommentAt` as stored; `items` has three entries in position order, each exactly `{id, type, title, hint, maxAttempts, content, lessonId, lessonTitle, available, state, locked, answer, unfinished}` with `unfinished` null, with `available` true, `state` "redo", "todo" and "done", `locked` false, false and true, `lessonTitle` "Басни", "Сказки" and "Сказки", and `title` null for the voice item; `hint` and `maxAttempts` are null in each, `id`, `type`, `title`, `hint`, `maxAttempts` and `content` equal the student's lesson read for the same item and the `content` of "Лес" holds no accepted answers; `answer` of "Лес" and of "Дом" equals, property for property, the entry of the lesson answers read, including `previous` and `locked`, and is null for the voice item

#### Scenario: homework/R4-S3 An item of a closed lesson is listed without content and without answer, and counts as answered in the list
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, the lessons "Greetings" and "Articles" with a gap-fill item with a hint each, both answered by Anna, and a homework of hers created directly with the status `returned` holding both items, the item of "Greetings" with the state `done` and that of "Articles" with the state `redo`, and then "Articles" closed for her
- **WHEN** Anna reads the homework and lists her homework, and then teacher A opens "Articles" again and Anna reads the homework
- **THEN** the first read is 200 with two items, the first with `available` true, `hint` and `content` as in the lesson read and `answer` the entry; the second with `id`, `type`, `title`, `lessonId` and `lessonTitle` "Articles", `available` false, `hint` null, `maxAttempts` null, `content` null, `answer` null, `unfinished` null, `state` "redo" and `locked` false; the list entry has `itemCount` 2 and `answeredCount` 2; after the lesson is opened again the second item has `available` true, its `hint`, its `content` and its `answer`

#### Scenario: homework/R4-S4 Another student's, an unknown and a malformed homework are one 404, and a teacher, an admin and a visitor are refused
- **GIVEN** teacher A with the students "Anna" and "Boris" assigned to a course with a homework each (titled "Неделя Анны" and "Неделя Бориса", with instructions), teacher B with a student "Глеб" with a homework, a student "Вера" of teacher A with a homework and a valid session whom teacher A then removes, a student "Ян" of teacher B with a homework and a valid session, whose teacher B the admin then deactivates, a client with no session and an admin
- **WHEN** "Anna" sends `GET /api/student/homework/{id}` for Boris's homework, for Глеб's homework, for an unknown id and for the ids "abc" and "123"; "Вера" and "Ян" send the list and the read of their own homework after the removal and the deactivation; teacher A, teacher B and the admin send the list and the read of Anna's homework; and the client sends both
- **THEN** Anna's five responses and the reads of "Вера" and of "Ян" are 404 `NOT_FOUND` with no `errors` property, with bodies equal to each other, the lists of "Вера" and "Ян" are 200 `[]` (their homework went with the assignment), and none contains "Неделя Бориса", "Неделя Анны" or an instruction; teacher A's and the admin's are 403 `FORBIDDEN`; teacher B's (the deactivation ended teacher B's session) and the client's are 401 `UNAUTHENTICATED`; Anna's list holds only her homework

#### Scenario: homework/R4-S5 No homework text, answer or comment reaches the log
- **GIVEN** a logged-in student "Анна Иванова" with a homework titled "секретныйзаголовок" with the instruction "секретнаяинструкция" and the review comment "секретныйотзыв", holding a gap-fill item answered with ["секретныйответ"] and commented "секретныйкомментарий" by the teacher, a second homework of hers with the status `on review`, and the log output being captured
- **WHEN** she lists her homework, reads the first one, sends it and sends the second one
- **THEN** the responses are 200, 200, 204 and 409, and the captured log output contains none of the five secret strings, and may contain the ids

#### Scenario: homework/R4-S6 A completed homework leaves teacher-only items out
- **GIVEN** a student with a `completed` English homework with two answered items, one then hidden, and a `completed` Russian homework whose only answered item is then hidden
- **WHEN** the student lists their homework and reads both
- **THEN** the English one has `itemCount` 1, `answeredCount` 1 and only the visible item; the Russian one is still listed and readable with `itemCount` 0, `answeredCount` 0 and `items` `[]`; no hidden title appears

#### Scenario: homework/R4-S7 The student's homework items carry the hints, the teacher's reads do not
- **GIVEN** a student of teacher A with an English homework and a Russian homework of open lessons, each with an item with a hint (the Russian one in Cyrillic) and an item without one
- **WHEN** the student reads both homeworks and the lessons, and teacher A reads both homeworks (R7)
- **THEN** each student item's `hint` equals the one of the lesson read for the same item, the stored text or null; the items of teacher A's reads have no `hint` property

#### Scenario: homework/R4-S8 A homework item carries the attempt limit and its answer the attempts
- **GIVEN** an English homework and a Russian homework of a student, each with an answered item with `maxAttempts` 2 and an answered item without a limit, and one more limited, answered item in a lesson then closed
- **WHEN** the student reads both homeworks and teacher A reads them (R7)
- **THEN** each open student item has `maxAttempts` 2 or null and its `answer` has `attempts` 1 and the same `maxAttempts`; the closed lesson's item has `maxAttempts` null and `answer` null; the teacher's `answer` entries have `attempts` and `maxAttempts`, and the teacher's items themselves no `maxAttempts`

#### Scenario: homework/R4-S9 The student reads the same creation time as the teacher, unchanged by an edit
- **GIVEN** teacher A and a student of teacher A with an English course and a Russian course, and an English homework and a Russian homework (with a Cyrillic title) that teacher A created for the student through the API; the clock is then moved on and teacher A edits the title of the Russian one while it is `new`, and the clock is moved on again
- **WHEN** the student lists their homework and reads both, and teacher A lists the student's homework of each course and reads both
- **THEN** for each homework `createdAt` of the student's list entry and of the student's read equals `createdAt` of teacher A's list entry and read; for both it is the instant of the creation, not of the edit

#### Scenario: homework/R4-S10 The student reads the unfinished answer of each available item
- **GIVEN** an `on review` homework of a student with an item with an unfinished row, a locked item with a row and an answer, an item with none and an item of a closed lesson with a row, one edited in its title, and another student's row for each of these items
- **WHEN** the student reads the homework
- **THEN** `unfinished` is exactly `{answer, savedAt, itemChanged}` with the student's own value for the first two, `itemChanged` true for the edited one, and null for the item with no row and the item of the closed lesson; the list counts are as with no rows

### Requirement: R5 The student sends a homework to review
`POST /api/student/homework/{homeworkId}/send` SHALL move the student's homework of status `new` or `returned` to `on review`, set `sentAt` to the current time and return 204; any other status is 409 `HOMEWORK_NOT_SENDABLE` and changes nothing. Unanswered items do not block it (unfinished ones: R10). Another student's or an unknown homework is the one 404 of R4, a teacher or admin 403, a visitor 401, and a send racing a submit or a restart never gives a 500.

#### Scenario: homework/R5-S1 A new homework is sent with unanswered items, and nothing else changes
- **GIVEN** a logged-in student "Anna Smith" assigned to a course of teacher A, a homework of hers with the status `new`, the title "Неделя 1" and three gap-fill items of which one is answered, `sent_at` null, and the injected clock fixed
- **WHEN** Anna sends `POST /api/student/homework/{homeworkId}/send`, and then reads the homework and lists her homework
- **THEN** the send is 204 with no body, the row has the status `on review`, `sent_at` equal to the clock at millisecond precision, and `completed_at`, `review_comment` and `review_comment_at` null; the three item states stay `todo`, the answered item's row is unchanged, the read shows `status` "on review" and `sentAt`, and the list shows `status` "on review"

#### Scenario: homework/R5-S2 A returned homework is sent again, the send time is renewed and the review comment stays
- **GIVEN** a logged-in student "Анна Иванова" with a homework with the status `returned`, `sent_at` at T1, `review_comment` "Перепиши ещё раз, ёлка" with `review_comment_at` set, `completed_at` null, and two items with the states `done` and `redo`, and the clock at T2 later than T1
- **WHEN** Анна sends the homework, and then sends it again
- **THEN** the first send is 204 and the row has the status `on review`, `sent_at` equal to T2, `review_comment` and `review_comment_at` as before, `completed_at` null, and the item states `done` and `redo` unchanged; the second send is 409 `HOMEWORK_NOT_SENDABLE` with no `errors` property and `sent_at` still T2

#### Scenario: homework/R5-S3 A homework that is on review or completed is not sendable
- **GIVEN** a logged-in student "Anna Smith" with a homework `on review` with `sent_at` T1 and one `completed` with `sent_at` T1 and `completed_at` set, and the clock at T2 later than T1
- **WHEN** Anna sends each of them
- **THEN** both responses are 409 `HOMEWORK_NOT_SENDABLE` with no `errors` property, and the rows are unchanged with `sent_at` T1

#### Scenario: homework/R5-S4 Another student's, an unknown and a malformed homework are one 404 before the status check, and a teacher, an admin and a visitor are refused
- **GIVEN** teacher A with the students "Anna" and "Boris" assigned to a course, Boris's homework with the status `on review` and Anna's with the status `new`, a student "Вера" of teacher A with a `new` homework and a valid session whom teacher A then removes, an admin and a client with no session
- **WHEN** "Anna" sends `POST .../send` for Boris's homework, for an unknown id and for "abc" and "123"; "Вера" sends it for her homework after the removal; teacher A and the admin send it for Anna's homework; and the client sends it
- **THEN** Anna's four responses and "Вера"'s are 404 `NOT_FOUND` with no `errors` property and equal bodies (Boris's is not 409), the teacher's and the admin's are 403 `FORBIDDEN`, the client's is 401 `UNAUTHENTICATED`, and no row has changed

#### Scenario: homework/R5-S5 A send racing a submit, a restart or another send ends in one order and never gives a 500
- **GIVEN** a logged-in student "Anna Smith" assigned to a course of teacher A, a lesson open for her, and four homework of hers with the status `new`, the first holding the answered gap-fill item "One", the second "Two", the third "Three" and the fourth no answered item
- **WHEN** a submit to "One" and the send of the first homework are issued together, held behind a lock of the test so that both queue, once with the submit released first and once with the send first, and the same for the item restart of "Two" and the send of the second homework, and for the lesson restart of the lesson holding "Three" and the send of the third homework; and two sends of the fourth homework are issued together
- **THEN** with the submit or the restart first, it is applied (200 with the new answer stored, 204 with the row gone) and the send is 204; with the send first, the send is 204, the submit and the item restart are 409 `HOMEWORK_LOCKED` with the answer row unchanged, and the lesson restart is 204 and keeps the row of "Three" (`answers` R15); of the two sends one is 204 and the other 409 `HOMEWORK_NOT_SENDABLE`; no response is a 500

### Requirement: R6 A homework locks its items against the student's own changes
The system SHALL lock an item against the student's own changes when its current homework, the newest by `createdAt` of the student's homework that holds it (ties: smaller id first, as R1), is `on review` or `completed`, or is `returned` and the item state is `done`. Items of a `new` homework, `redo` and `todo` items of a `returned` homework and items in no homework are open. `answers` R2, R15 and R25 refuse a locked item, R8 and R4 give `locked`; the teacher's endpoints are not locked.

#### Scenario: homework/R6-S1 The lock follows the status of the homework and the state of the item
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, a lesson open for her holding gap-fill items answered by her, and homework of hers created directly: `on review` holding "А", `completed` holding "Б", `returned` holding "В" with the state `done`, "Г" with the state `redo` and "Д" with the state `todo`, `new` holding "Е", and "Ж" in no homework
- **WHEN** Анна reads each of the four homework and the answers of the lesson
- **THEN** in the homework reads `locked` is true for "А", "Б" and "В" and false for "Г", "Д" and "Е", and the answers read gives `locked` true for "А", "Б" and "В" and false for the others including "Ж"

#### Scenario: homework/R6-S2 The newest homework that holds the item decides, and on a tie the smaller id
- **GIVEN** a logged-in student "Anna Smith" assigned to a course of teacher A, a lesson open for her holding the answered gap-fill items "X", "Y" and "W", and homework of hers created directly: "X" in a `completed` homework created at 10:00 and in a `new` one created at 11:00; "Y" in a `completed` homework created at 10:00 and in an `on review` one created at 11:00; "W" in two homework created at 12:00, the one with the smaller id `on review` and the other `new`
- **WHEN** Anna submits a new answer to "X", "Y" and "W" and reads the answers of the lesson
- **THEN** the submit to "X" is 200 and those to "Y" and "W" are 409 `HOMEWORK_LOCKED`, and the answers read gives `locked` false for "X" (now holding the new answer) and true for "Y" and "W"

#### Scenario: homework/R6-S3 The teacher's verdict, comment and reset are not locked
- **GIVEN** teacher A with a student "Анна Иванова" assigned to a course, a lesson open for her holding two voice-recording items "Скажи привет" and "Say bye" answered with files, both in a homework with the status `on review` (created directly), and a third answered voice item in a `completed` homework
- **WHEN** teacher A sends the verdict `PUT` (`correct`) and the comment `PUT` ("Хорошо, ёлка") for "Скажи привет", the student reads the answers of the lesson, and teacher A sends the item reset for "Say bye" and the lesson reset
- **THEN** every teacher response is 204 as for an item in no homework, the verdict and comment are stored and the student's read gives `locked` true for "Скажи привет", and after the lesson reset the student has no answer row for the lesson's items and the files go as in `item-voice-recording` R2

### Requirement: R7 The teacher reads a homework with the student's answers and marks its items
`GET .../homework/{homeworkId}` SHALL give each item the R1 properties plus `answer`, the student's current `answers` R9 entry in any status, or null, and `unfinished`, the `answers` R26 teacher entry without `itemId`, or null. This extends R1-S5; other teacher responses have only R1's six. `PUT .../items/{itemId}/state` `{state}` SHALL set it, 204, while `on review`, else 409 `HOMEWORK_NOT_ON_REVIEW`; an item not in the homework is 404 before the body 400; other teachers' data is one 404.

#### Scenario: homework/R7-S1 The read holds each item's answer as the R9 entry, null when unanswered
- **GIVEN** teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, a lesson "Greetings" open for her holding the gap-fill items "Cats" (gaps ("cat", "kitty")) and "Dogs" and a voice-recording item "Say hi", a lesson "Birds" holding a gap-fill item with no title (null), an `on review` homework of hers holding the four items with the states `todo`, `done`, `todo` and `todo`, Anna's answers to "Cats" (answered twice, the first reviewed with the comment "Add the article"), to "Say hi" (one audio file) and to the untitled item, none to "Dogs", teacher A's verdict `wrong` on "Cats", and the lesson "Birds" closed for Anna after she answered
- **WHEN** teacher A reads the homework, and reads the answers of each lesson with the endpoint of `answers` R9
- **THEN** the homework read is 200 with a `Cache-Control` containing `no-store`, the four items in order with their `state`, `lessonId` and the existing properties (the untitled item with `title` null), the `answer` of "Cats", of "Say hi" and of the untitled item of the closed lesson each equal property for property to the entry of the same item in the R9 read (exactly `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks`, `checkedAt`, `comment`, `commentedAt`, `previous`, `attempts`, `maxAttempts`, `complete`, `units`, `teacherOnly` and `item`, and no `locked`), the one of "Cats" with the result `wrong` and a `previous` holding the comment "Add the article", the `answer` of "Dogs" null, and `unfinished` null in each

#### Scenario: homework/R7-S2 A Russian homework shows the answer with the item as answered, the teacher's comment and the new state
- **GIVEN** teacher A with the course "Литература 9 класс" (instruction "ru", no target), the student "Анна Иванова" assigned to it, a lesson open for her holding the gap-fill item "Лес" (gaps ("ёлка") and ("Ёж", "ёж")) answered by her, a comment "Хорошо, ёлка 🙂" put by teacher A on the answer, an `on review` homework holding the item, and the item then edited to the title "Бор" and the gaps ("сосна") and ("ёж")
- **WHEN** teacher A reads the homework
- **THEN** it is 200 with one item whose `title` is "Бор", whose `answer` has `itemChanged` true, `comment` "Хорошо, ёлка 🙂" with a `commentedAt`, and `item.title` "Лес" with the gaps ("ёлка") and ("Ёж", "ёж"), not "Бор" or "сосна"

#### Scenario: homework/R7-S3 The item state is set while the homework is on review, changes only that item and may repeat
- **GIVEN** teacher A with a student assigned to a course, an `on review` homework (created directly) holding the answered gap-fill items "One" (state `todo`) and "Two" (state `todo`), the clock moved on
- **WHEN** teacher A sends `PUT` of the state `done` for "One", `done` for "One" again, `redo` for "Two" and `todo` for "One"
- **THEN** each response is 204 with no body; the states after each are `done`/`todo`, `done`/`todo`, `done`/`redo` and `todo`/`redo`, the status stays `on review`, no answer, verdict or comment of the student has changed, and the read of the homework shows the last states

#### Scenario: homework/R7-S4 An item not in the homework is 404 before a bad body, a bad body is 400 and any other status is 409
- **GIVEN** teacher A with a student assigned to a course, a lesson holding the gap-fill items "One" and "Two" open for them ("Two" in no homework), an `on review` homework holding "One" (created directly), and three more, each holding an item of its own, with the statuses `new`, `returned` and `completed`
- **WHEN** teacher A sends to the `on review` homework, for "One", `PUT` with `{}`, `{"state": null}`, `{"state": "finished"}`, `{"state": 1}`, no body, `[]`, `"x"`, `5`, the invalid JSON `{"state":` and `{"state": "done"} x`; for "Two", `{"state": "done"}` and `{"state": "finished"}`; and `{"state": "done"}` for the item of the `new`, `returned` and `completed` homework, and `{"state": "finished"}` for the item of the `completed` homework
- **THEN** the bodies `{}`, `{"state": null}`, no body, `[]`, `"x"` and `5` are 400 `VALIDATION_FAILED` with `errors` exactly `[{state, REQUIRED}]`, `{"state": "finished"}` is 400 with `[{state, INVALID_FORMAT}]`, `{"state": 1}` is 400 with `[{state, INVALID_TYPE}]`, the invalid JSON and the trailing text are 400 `MALFORMED_REQUEST` with no `errors` property; both requests for "Two" are 404 `NOT_FOUND` (the item 404 comes before the body 400); the three `{"state": "done"}` are 409 `HOMEWORK_NOT_ON_REVIEW` with no `errors` property, the last request is 400 (the body check comes before the status); and no state or `updated_at` has changed

#### Scenario: homework/R7-S5 Another teacher's course, student, homework and item and malformed ids are one identical 404 on the read and the state PUT
- **GIVEN** teacher A with the students "Anna" (assigned to both courses) and "Вера" (assigned to "English B2" only), the courses "English B1" and "English B2", each with an answered item in an open lesson and an `on review` homework of Anna, one of "Вера" in "English B2", and teacher B with the course "Грамматика", the student "Борис" assigned to it, an `on review` homework of "Борис" holding an answered item
- **WHEN** teacher A sends `GET` of the homework and `PUT` of the state (a valid body) for B's course, B's student "Борис" in A's course, "Вера" in "English B1", Anna's homework through "Вера"'s path and through the other course's path, B's homework through A's path, an item of B and an item of "English B2" for Anna's homework, an unknown id and a malformed id ("abc", "123") at each place; and teacher B sends the same for A's course, student and homework
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property, the bodies are equal to each other, none contains a title, an answer or a comment, and no row has changed

#### Scenario: homework/R7-S6 A student and an admin get 403, a deactivated teacher and a visitor get 401 on the read and the state PUT
- **GIVEN** teacher A with a student assigned to a course and an `on review` homework holding an answered item, another student, an admin, a client with no session, and teacher B deactivated after login with a valid session
- **WHEN** the students and the admin, then the client and teacher B, send `GET` of the homework and `PUT` of the state, with an unknown homework id too
- **THEN** the responses of the students and the admin are 403 `FORBIDDEN` and those of the client and teacher B are 401 `UNAUTHENTICATED`, none containing a title, an answer or a comment, and no row has changed

#### Scenario: homework/R7-S7 No answer, comment or title reaches the log on the read and the state PUT
- **GIVEN** teacher A with a student assigned to a course, an `on review` homework holding a gap-fill item with the gap ("секретныйключ") answered with ["секретныйответ"] and commented "секретныйкомментарий", and the log output being captured
- **WHEN** teacher A reads the homework and sends the state `done`, and the same requests are refused for an unknown homework
- **THEN** the responses are 200 and 204 and 404, and the captured log output contains none of "секретныйключ", "секретныйответ" and "секретныйкомментарий", nor the title of the item, and may contain the ids

#### Scenario: homework/R7-S8 A completed homework shows the student's current answer, not the reviewed one
- **GIVEN** teacher A with a student assigned to a course, a lesson open for them holding the gap-fill item "X", a `completed` homework 1 holding "X" with the state `done`, the student's answer to "X" with the teacher's verdict `correct`, a `new` homework 2 of the same student then given "X" by teacher A, teacher A then editing the gap of "X", and the student answering "X" again with a wrong answer
- **WHEN** teacher A reads homework 1
- **THEN** it is 200 with the status `completed` and the item "X" with the state `done` and an `answer` that is the new one (equal to the entry of the R9 read, with the result `wrong` of its automatic check, no teacher verdict (`checkedAt` null) and a `previous` holding the verdict `correct`), not the reviewed answer

#### Scenario: homework/R7-S9 The writes of a homework answer with the six R1 properties and no answer, even when a stored answer cannot be read
- **GIVEN** teacher A with a student assigned to a course, a lesson open for them holding the gap-fill items "Broken" and "Fine", the student's answer to "Broken" whose stored item snapshot is damaged so that it cannot be read, and the student's answer to "Fine"
- **WHEN** teacher A creates a homework holding "Broken", edits that `new` homework with `PATCH` (a title), adds "Fine" to it and removes "Broken" from it
- **THEN** the responses are 201, 200, 200 and 200, each with items of exactly `itemId`, `lessonId`, `lessonTitle`, `type`, `title` and `state` and no `answer`, and the homework stored after each call holds the change (the title, then "Broken" and "Fine", then "Fine" only)

#### Scenario: homework/R7-S10 The teacher still reads a hidden item of a completed homework, marked
- **GIVEN** a `completed` homework with an answered and an unanswered item, both then hidden
- **WHEN** the teacher reads the homework
- **THEN** it holds both items with their R1 properties; the answered one's `answer` has `teacherOnly` true and the unanswered one's `answer` is null

#### Scenario: homework/R7-S11 The teacher reads the unfinished answer of every item
- **GIVEN** a homework with an item with an unfinished row, an item with a row of a closed lesson, a teacher-only item with a row and an item with none, and another student's row for each of these items
- **WHEN** teacher A reads it
- **THEN** `unfinished` is exactly `{answer, savedAt, itemChanged, item}` with the current `item` and this student's value for the first three and null for the fourth, and teacher A's `PATCH` of a `new` homework answers items with no `unfinished`
