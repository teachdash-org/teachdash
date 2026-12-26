# Spec Delta

## MODIFIED Requirements

### Requirement: R4 The student lists and reads their own homework
`GET /api/student/homework` SHALL list `{id, courseId, courseTitle, title, dueDate, status, createdAt, itemCount, answeredCount}`, counting complete answers (`answers` R32); `GET .../{homeworkId}` reads one: `createdAt`, `teacherName`, `instruction`, `sentAt`, `completedAt`, `reviewComment`, `reviewCommentAt` and `items` with `hint`, `maxAttempts` (both null if the lesson is closed; `type`, `title`, `lessonTitle` stay). No teacher-only item in items or counts. Else 404 (403, 401); `no-store`.

#### Scenario: homework/R4-S1 The list holds all courses and statuses newest first, with the item and answered counts
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") and to the course "Литература 9 класс" (instruction "ru") of teacher A, a student "Boris" assigned to "English B1" with a homework, a student "Вера" with no homework, and homework of Anna created directly: in "English B1" at 10:00 titled "Неделя 1" with the due date "2026-03-20", status `completed` and three items of which two are answered (one answer row `wrong`, one `unchecked`); in "English B1" at 12:00 untitled, status `new`, one item, unanswered; in "Литература 9 класс" at 12:00 titled "Сочинение", status `on review`, two items, both answered
- **WHEN** "Anna Smith" sends `GET /api/student/homework` and "Вера" sends it
- **THEN** the first response is 200 with a `Cache-Control` containing `no-store` and a plain array of three entries, each exactly `{id, courseId, courseTitle, title, dueDate, status, createdAt, itemCount, answeredCount}`, in the order 12:00 (smaller id first), 12:00, 10:00, with `createdAt` the creation instant of each (12:00, 12:00 and 10:00); the last has `courseTitle` "English B1", `title` "Неделя 1", `dueDate` "2026-03-20", `status` "completed", `itemCount` 3 and `answeredCount` 2; the entry of "Сочинение" has `courseTitle` "Литература 9 класс", `status` "on review" and `answeredCount` 2; the untitled one has `title` and `dueDate` null and `answeredCount` 0; Boris's homework is absent; "Вера" gets 200 `[]`

#### Scenario: homework/R4-S2 One homework is read with the teacher, the review comment and items that carry the student projection and the answer entry of R8, in ru
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of the teacher "Мария Петрова", the lessons "Сказки" and "Басни" open for her, and a homework of hers created directly with the status `returned`, the title "Неделя 1", the instruction "Сделай оба, ёлка", the due date "2026-03-20", `sent_at` and `review_comment` "Перепиши ещё раз" with `review_comment_at` set, holding in this order the gap-fill item "Лес" (in "Басни", gaps ("кот") and ("сидит", "лежит"), state `redo`), the untitled voice-recording item (in "Сказки", state `todo`, unanswered) and the gap-fill item "Дом" (in "Сказки", state `done`); Анна's answers created directly: "Лес" with `previous_*` set (the earlier teacher's comment "Проверь окончания") and "Дом"
- **WHEN** "Анна Иванова" sends `GET /api/student/homework/{homeworkId}`, and then reads the answers of "Басни" and of "Сказки" with `GET .../lessons/{lessonId}/answers`
- **THEN** the first response is 200 with `no-store` and exactly `{id, courseId, courseTitle, teacherName, title, instruction, dueDate, status, createdAt, sentAt, completedAt, reviewComment, reviewCommentAt, items}` with `teacherName` "Мария Петрова", `courseTitle` "Литература 9 класс", `status` "returned", `completedAt` null, and `title`, `instruction`, `dueDate`, `createdAt`, `sentAt`, `reviewComment` and `reviewCommentAt` as stored; `items` has three entries in position order, each exactly `{id, type, title, hint, maxAttempts, content, lessonId, lessonTitle, available, state, locked, answer}`, with `available` true, `state` "redo", "todo" and "done", `locked` false, false and true, `lessonTitle` "Басни", "Сказки" and "Сказки", and `title` null for the voice item; `hint` and `maxAttempts` are null in each, `id`, `type`, `title`, `hint`, `maxAttempts` and `content` equal the student's lesson read for the same item and the `content` of "Лес" holds no accepted answers; `answer` of "Лес" and of "Дом" equals, property for property, the entry of the lesson answers read, including `previous` and `locked`, and is null for the voice item

#### Scenario: homework/R4-S3 An item of a closed lesson is listed without content and without answer, and counts as answered in the list
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, the lessons "Greetings" and "Articles" with a gap-fill item with a hint each, both answered by Anna, and a homework of hers created directly with the status `returned` holding both items, the item of "Greetings" with the state `done` and that of "Articles" with the state `redo`, and then "Articles" closed for her
- **WHEN** Anna reads the homework and lists her homework, and then teacher A opens "Articles" again and Anna reads the homework
- **THEN** the first read is 200 with two items, the first with `available` true, `hint` and `content` as in the lesson read and `answer` the entry; the second with `id`, `type`, `title`, `lessonId` and `lessonTitle` "Articles", `available` false, `hint` null, `maxAttempts` null, `content` null, `answer` null, `state` "redo" and `locked` false; the list entry has `itemCount` 2 and `answeredCount` 2; after the lesson is opened again the second item has `available` true, its `hint`, its `content` and its `answer`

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

### Requirement: R7 The teacher reads a homework with the student's answers and marks its items
`GET .../homework/{homeworkId}` SHALL give each item the R1 properties (`itemId`, `lessonId`, `lessonTitle`, `type`, `title`, `state`) plus `answer`, the student's current `answers` R9 entry in any status, or null. This extends R1-S5; other teacher homework responses have only the six. `PUT .../items/{itemId}/state` with `{state}` SHALL set it, 204, while `on review`, else 409 `HOMEWORK_NOT_ON_REVIEW`; an item not in the homework is 404 before the body 400; other teachers' data is one 404.

#### Scenario: homework/R7-S1 The read holds each item's answer as the R9 entry, null when unanswered
- **GIVEN** teacher A with the course "English B1" (instruction "en", target "en"), the student "Anna Smith" assigned to it, a lesson "Greetings" open for her holding the gap-fill items "Cats" (gaps ("cat", "kitty")) and "Dogs" and a voice-recording item "Say hi", a lesson "Birds" holding a gap-fill item with no title (null), an `on review` homework of hers holding the four items with the states `todo`, `done`, `todo` and `todo`, Anna's answers to "Cats" (answered twice, the first reviewed with the comment "Add the article"), to "Say hi" (one audio file) and to the untitled item, none to "Dogs", teacher A's verdict `wrong` on "Cats", and the lesson "Birds" closed for Anna after she answered
- **WHEN** teacher A reads the homework, and reads the answers of each lesson with the endpoint of `answers` R9
- **THEN** the homework read is 200 with a `Cache-Control` containing `no-store`, the four items in order with their `state`, `lessonId` and the existing properties (the untitled item with `title` null), the `answer` of "Cats", of "Say hi" and of the untitled item of the closed lesson each equal property for property to the entry of the same item in the R9 read (exactly `itemId`, `result`, `answer`, `submittedAt`, `itemChanged`, `acceptedAnswers`, `marks`, `checkedAt`, `comment`, `commentedAt`, `previous`, `attempts`, `maxAttempts`, `complete`, `units`, `teacherOnly` and `item`, and no `locked`), the one of "Cats" with the result `wrong` and a `previous` holding the comment "Add the article", and the `answer` of "Dogs" null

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
