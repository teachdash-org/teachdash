# homework Specification

## Purpose
Lets a teacher give one own student, in an assigned course, a homework of 1 to 50 items from lessons open for that student, with a title, an optional instruction and an optional due date, and list, read, edit, change the items of and delete it while its status is `new`. A homework is deleted with its last item and by the cascades of its assignment, course, student or teacher; an item moved to another lesson is removed from every homework (items R11); answers are never deleted by it. The student lists and reads their own homework and sends it to review, which first submits their valid unfinished answers and then locks its items against the student's changes; the teacher reads it with the student's answers and unfinished answers and marks its items.

## Requirements

### Requirement: R1 The teacher creates, lists and reads a homework of one own student
Under `/api/teacher/courses/{courseId}/students/{studentId}/homework`, `POST` SHALL create a homework of 1 to 50 distinct items for the teacher's assigned student, 201; `GET` SHALL list the student's homework in this course, newest first; `GET /{homeworkId}` SHALL read one with its items in order. Create, edit and item changes return the homework with status `new`.

#### Scenario: homework/R1-S1 A homework is created with title, instruction, due date and items of two lessons, in en and ru
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") and the course "Литература 9 класс" (instruction "ru"), the student "Anna Smith" assigned to both, in "English B1" the lessons "Greetings" and "Урок два" both open for her, holding a gap-fill item "Fill the gaps" and a voice-recording item "Скажи привет", and the injected clock fixed
- **WHEN** teacher A sends `POST .../homework` in "English B1" with `{"title": "Неделя 1", "instruction": "Do both, then say it aloud 🙂", "dueDate": "2026-03-20", "itemIds": [<"Скажи привет">, <"Fill the gaps">]}`
- **THEN** the response is 201 with a `Cache-Control` containing `no-store`, `id`, `title` "Неделя 1", `instruction` as sent, `dueDate` "2026-03-20", `status` "new", `createdAt` equal to the clock, `sentAt`, `completedAt`, `reviewComment` and `reviewCommentAt` null and `items` in the order sent, each exactly `{itemId, lessonId, lessonTitle, type, title, state}` with `state` "todo", the first holding `lessonTitle` "Урок два", `type` "voice-recording" and `title` "Скажи привет"; the rows hold teacher A, the course and Anna, `sent_at`, `completed_at` and the review columns null, and the positions in the order sent

#### Scenario: homework/R1-S2 A homework with only itemIds has no title, instruction or due date, and creating it touches no answer
- **GIVEN** teacher A with a student assigned to a course, a lesson open for them holding a gap-fill item the student has answered, and a photo-answer item
- **WHEN** teacher A sends `POST .../homework` with `{"itemIds": [<the answered item>, <the photo item>]}` and then the same body plus `"title": null, "instruction": null, "dueDate": null`
- **THEN** the first response is 201 with `title`, `instruction` and `dueDate` null, `status` "new" and two items; the second is 409 `ITEM_IN_HOMEWORK` at `itemIds[0]` (the items are taken, and null title, instruction and due date are accepted as none); the answer row of the answered item is unchanged

#### Scenario: homework/R1-S3 A body of the wrong shape is 400 with the field and the code, and creates nothing
- **GIVEN** teacher A with a student assigned to a course and a lesson open for them holding gap-fill items, and a valid item id I
- **WHEN** teacher A sends `POST .../homework` with each body in turn: `{"itemIds": [I], "title": "   "}`, `"title"` of 201 characters, `"title"` of 200 characters of "ё" (accepted), `"instruction": "  "`, `"instruction"` of 2001 times "ё", of 1001 emoji, of 2000 times "ё" and of 1000 emoji (the last two accepted), `"instruction": "a\u0000b"`, `"instruction": 5`, `"dueDate": 20260320`, `"dueDate": "2026-13-01"`, `"dueDate": "2026-02-30"`, `"dueDate": "20.03.2026"`, `"dueDate": "+2026-03-20"`, `"dueDate": "12026-03-20"`, `"dueDate": "2026-3-5"`, `{}`, `{"itemIds": null}`, `{"itemIds": []}`, `{"itemIds": [I x 51 distinct ids]}`, `{"itemIds": [null]}`, `{"itemIds": ["abc"]}`, `{"itemIds": ["1-1-1-1-1"]}`, `{"itemIds": ["<I without hyphens>"]}` and `{"itemIds": [I, I]}`
- **THEN** the refused bodies are 400 `VALIDATION_FAILED` with exactly these entries in `errors`: `REQUIRED` at `title` for the first (the rule of a part title), `TOO_LONG` at `title` for the 201 characters, `REQUIRED` at `instruction` for the blank, `TOO_LONG` at `instruction` for the two long ones, `INVALID_FORMAT` at `instruction` for the NUL, `INVALID_TYPE` at `instruction` and at `dueDate` for the numbers, `INVALID_FORMAT` at `dueDate` for the six bad dates, `REQUIRED` at `itemIds` for the next three, `TOO_LONG` at `itemIds` for the 51, `REQUIRED` at `itemIds[0]`, `INVALID_FORMAT` at `itemIds[0]` for each of "abc", "1-1-1-1-1" and the id without hyphens, and `INVALID_FORMAT` at `itemIds[1]`; the three accepted bodies are 201; no refused body creates a row and none echoes a sent value

#### Scenario: homework/R1-S4 The list holds only this student's homework of this course, newest first
- **GIVEN** teacher A with the students "Anna" and "Boris" and the courses "English B1" and "English B2" (both students assigned to both), homework of Anna in "English B1" created at 10:00, 11:00 and (two) 12:00 (ties ordered by id), one homework of Anna in "English B2" and one of Boris in "English B1", the first with title "Неделя 1" and due date "2026-03-20", the others untitled, and a student "Вера" assigned to "English B1" with no homework
- **WHEN** teacher A sends `GET .../homework` for Anna in "English B1" and for "Вера"
- **THEN** the first response is 200 with a `Cache-Control` containing `no-store` and a plain array of four entries, each exactly `{id, title, dueDate, status, itemCount, createdAt}`, ordered 12:00 (smaller id first), 11:00, 10:00, the last holding `title` "Неделя 1", `dueDate` "2026-03-20", `status` "new" and its `itemCount`; the second is 200 `[]`

#### Scenario: homework/R1-S5 One homework is read with its items in order, with lesson and item titles in ru
- **GIVEN** teacher A with the course "Литература 9 класс" (instruction "ru"), the student "Анна Иванова" assigned to it, the lessons "Сочинение" and "Диктант" open for her, and a homework of hers with the items "Фото тетради" (photo-answer, in "Диктант", position 1), an untitled voice-recording item (in "Сочинение", position 2) and "Лес" (gap-fill, in "Сочинение", position 3), created directly, one of them with the state `done` and the homework having a `review_comment` and `review_comment_at` set directly
- **WHEN** teacher A sends `GET .../homework/{homeworkId}`
- **THEN** the response is 200 with `no-store` and exactly `{id, title, instruction, dueDate, status, createdAt, sentAt, completedAt, reviewComment, reviewCommentAt, items}`, the three items in the order of their positions, each exactly `{itemId, lessonId, lessonTitle, type, title, state}`, with `lessonTitle` "Диктант" for the first, `title` null for the voice item, the stored `state` of each and `reviewComment` and `reviewCommentAt` as set

#### Scenario: homework/R1-S6 A list of more than 50 entries is one error, whatever its entries are
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru"), the student "Анна Иванова" assigned to it and a lesson open for her
- **WHEN** teacher A sends `POST .../homework` with `itemIds` of 51 entries: `"   "`, `"abc"`, `null`, `5`, the same id twice and 45 other distinct ids; and then with 50 entries: the same list without its last id
- **THEN** the first response is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "itemIds", code: "TOO_LONG"}]`; the second is 400 with `errors` exactly `INVALID_FORMAT` at `itemIds[0]` and `itemIds[1]`, `REQUIRED` at `itemIds[2]`, `INVALID_TYPE` at `itemIds[3]` and `INVALID_FORMAT` at `itemIds[5]`; neither creates a homework

### Requirement: R2 The teacher edits a homework, changes its items and deletes it
`PATCH /{homeworkId}` SHALL replace `title`, `instruction` and `dueDate` (all present, `null` clears); the item `PUT` SHALL add an item at the end and `DELETE` remove it, 200 with the homework; `DELETE /{homeworkId}` SHALL delete it, 204. A homework left with no items, or ended with its assignment, course, student or teacher, is deleted. An item moved to another lesson (items R11) is removed from every homework. These endpoints never delete answers.

#### Scenario: homework/R2-S1 PATCH replaces the three fields, null clears them, and the time of the change is renewed
- **GIVEN** teacher A with a student assigned to a course, a homework of theirs with the title "Неделя 1", the instruction "Do it" and the due date "2026-03-20", created directly at 10:00, and the injected clock at 11:00
- **WHEN** teacher A sends `PATCH .../homework/{homeworkId}` with `{"title": "Week 2", "instruction": "Сделай всё 🙂", "dueDate": "2026-04-01"}` and then with `{"title": null, "instruction": null, "dueDate": null}`
- **THEN** both responses are 200 with the homework, the first holding the new values, the second all three null, the items and `status` "new" unchanged in both; the row has `updated_at` 11:00 after the first and `created_at` 10:00 throughout, and the list of R1-S4 shows the title and due date as stored

#### Scenario: homework/R2-S2 PATCH with a missing or invalid field is 400 and changes nothing
- **GIVEN** teacher A with a homework with the title "Неделя 1", the instruction "Do it" and the due date "2026-03-20"
- **WHEN** teacher A sends `PATCH` with `{"title": "A", "instruction": "B"}`, `{"title": null, "dueDate": null}`, `{"title": "  ", "instruction": "", "dueDate": "2026-02-30"}` `{"title": 1, "instruction": ["a"], "dueDate": true}` and `{"title": "A", "instruction": "B", "dueDate": "+2026-03-20"}`
- **THEN** all five are 400 `VALIDATION_FAILED` with `errors` exactly `[{dueDate, REQUIRED}]`, `[{instruction, REQUIRED}]`, `[{dueDate, INVALID_FORMAT}, {instruction, REQUIRED}, {title, REQUIRED}]` and `[{dueDate, INVALID_TYPE}, {instruction, INVALID_TYPE}, {title, INVALID_TYPE}]` and `[{dueDate, INVALID_FORMAT}]` (sorted by field), and the row keeps its values and `updated_at`

#### Scenario: homework/R2-S3 PUT adds an item at the end
- **GIVEN** teacher A with a student assigned to a course, a lesson open for them holding the gap-fill items "One", "Two" and "Три", and a homework holding "One" at position 1 and "Two" at position 5 (a gap left by removals), the clock at 12:00
- **WHEN** teacher A sends `PUT .../homework/{homeworkId}/items/{id of "Три"}`
- **THEN** the response is 200 with the homework and three items in the order "One", "Two", "Три", the last with `state` "todo" and position 6 in the row, `updated_at` 12:00

#### Scenario: homework/R2-S4 PUT of an item already in the homework is 200 and changes nothing, whatever else is wrong with it
- **GIVEN** teacher A with a student assigned to a course, a homework holding a gap-fill item whose lesson has since been closed and a second item, with `updated_at` at 10:00, and the clock at 11:00
- **WHEN** teacher A sends `PUT .../homework/{homeworkId}/items/{id of the first item}`
- **THEN** the response is 200 with the homework as it was, and the rows (items, positions, states, `updated_at` 10:00) are unchanged

#### Scenario: homework/R2-S5 DELETE of an item removes it, and an item not in the homework is 404
- **GIVEN** teacher A with a student assigned to a course, a lesson open for them holding the gap-fill items "One", "Two", "Three" (answered by the student) and "Four", a homework holding the first three, a second homework of the same student holding "Four" and a homework of another student holding "One", and the clock at 12:00
- **WHEN** teacher A sends `DELETE .../homework/{homeworkId}/items/{id of "Two"}` and then the same again, and `DELETE` for "Four" through the first homework
- **THEN** the first response is 200 with the homework holding "One" and "Three" in that order, `updated_at` 12:00; the second and the third are 404 `NOT_FOUND` with no `errors` property and change nothing; the item "Two" still exists with its answer, the other homework are unchanged

#### Scenario: homework/R2-S6 Removing the last item deletes the homework with 204 and keeps the answer
- **GIVEN** teacher A with a student assigned to a course, a homework holding one gap-fill item the student has answered, and a second homework of the same student
- **WHEN** teacher A sends `DELETE .../homework/{homeworkId}/items/{itemId}` and then `GET .../homework/{homeworkId}`
- **THEN** the delete is 204 with no body, the `homework` and `homework_items` rows of that homework are gone, the read is 404 `NOT_FOUND`, the item and its answer are unchanged and the second homework is unchanged

#### Scenario: homework/R2-S7 DELETE of a homework is 204, removes only it, and keeps items and answers
- **GIVEN** teacher A with a student assigned to a course, two homework of theirs (the first holding two answered gap-fill items) and a homework of another student holding the same items
- **WHEN** teacher A sends `DELETE .../homework/{homeworkId}` for the first and then again
- **THEN** the first response is 204 with no body and the second is 404 `NOT_FOUND`; the first homework and its item rows are gone, the items and their answers exist, and the other two homework are unchanged

#### Scenario: homework/R2-S8 Deleting an item removes it from every homework and deletes a homework left empty
- **GIVEN** teacher A with the students "Anna" and "Boris" assigned to a course, a lesson open for both holding the gap-fill items "One" and "Two", a homework of Anna holding "One" and "Two", a homework of Boris holding only "One", and an answered "One" for both
- **WHEN** teacher A deletes the item "One" from its part
- **THEN** the deletion succeeds; Anna's homework exists with "Two" only, Boris's homework and its item rows are gone, and the answers of "One" are gone with the item as the answers rules say

#### Scenario: homework/R2-S9 Deleting a part deletes the homework that held only its items
- **GIVEN** teacher A with a student assigned to a course, a lesson open for them with the parts "Warm-up" (items "One" and "Two") and "Reading" (item "Three"), a homework holding "One" and "Two", a homework holding "Two" and "Three" (created directly, so that "Two" is in both), and a homework of another student holding only "One"
- **WHEN** teacher A deletes the part "Warm-up"
- **THEN** the part is deleted; the first homework and the other student's are gone with their item rows, the second homework exists holding "Three" only, and the item "Three" and its answers are unchanged

#### Scenario: homework/R2-S10 Ending the assignment, deleting the course, removing the student or deactivating the teacher deletes the student's homework
- **GIVEN** teacher A with the students "Anna" and "Борис" and teacher B with the student "Вера", each assigned to a course with a lesson open for them holding an answered gap-fill item and a homework holding it, and Anna also assigned to a second course of teacher A with a homework there
- **WHEN** in four separate runs teacher A removes Anna's assignment to the first course, teacher A deletes Anna's second course, teacher A removes "Борис" from their students, and the admin deactivates teacher B
- **THEN** after each run the homework and item rows of that student (of "Вера" and of teacher B) are gone, Anna's homework in the second course exists after the first run and is gone after its course is deleted, the other teacher's and student's homework are unchanged, and each answer exists or is gone as the answers and enrolment rules say (answers are deleted by their own cascade, not by the homework)

#### Scenario: homework/R2-S11 Moving an item to another lesson removes it from the homework, and the remaining homework is read as usual
- **GIVEN** teacher A with the students "Anna" and "Борис" assigned to a course, the lesson "Verbs" open for both holding the gap-fill items "One" and "Два", the lesson "Nouns" with a part, a homework of Anna holding "One" and "Два", a homework of Борис holding only "One", an answered "One" for both, and "Nouns" open for Anna
- **WHEN** teacher A moves "One" to the part of "Nouns", then reads Anna's homework and Борис's homework, and sends `PUT .../homework/{homeworkId}/items/{id of "One"}` for Anna's homework while "Nouns" is open for her
- **THEN** the move is 200; the read of Anna's homework is 200 with "Два" only, the read of Борис's homework is 404 `NOT_FOUND`, the `PUT` is 200 with "Два" and then "One" and no answer of "One" exists (the answers rules of the move delete them, the homework endpoints do not)

#### Scenario: homework/R2-S12 Moving an item inside one lesson leaves the homework as it is
- **GIVEN** teacher A with a student assigned to a course, a lesson open for them with the parts "Warm-up" and "Reading", the gap-fill item "One" in "Warm-up", a homework holding only "One" with `updated_at` at 10:00, and the injected clock moved to 11:00
- **WHEN** teacher A moves "One" to "Reading"
- **THEN** the homework exists holding "One" with `updated_at` 10:00

### Requirement: R3 The teacher is refused for access, item type, limits and a locked status
The system SHALL refuse in this order: 403, 401, 404 (path, homework and, for the item `PUT` and `DELETE`, item), 400 of the whole body, `HOMEWORK_LOCKED` (a write to a homework not `new`), then per item in the order sent its 404, `LESSON_NOT_OPEN`, `ITEM_TEACHER_ONLY`, `ITEM_NOT_ANSWERABLE`, `ITEM_IN_HOMEWORK`, then `HOMEWORK_ITEM_LIMIT_REACHED` (50 items) and `HOMEWORK_LIMIT_REACHED` (100 homework not yet completed). A create has no homework, so no `HOMEWORK_LOCKED`.

#### Scenario: homework/R3-S1 Another teacher's course, student, homework or item and malformed ids are one identical 404
- **GIVEN** teacher A with the students "Anna" (assigned to both courses) and "Вера" (assigned to "English B2" only), the courses "English B1" (a homework of Anna, a lesson open for her with a gap-fill item) and "English B2" (a homework of Anna, "Вера" assigned, a homework of "Вера", a lesson open holding a gap-fill item), and teacher B with the course "Грамматика", the student "Борис" assigned to it, a homework of "Борис" and a gap-fill item in an open lesson; and a student "Глеб" removed from teacher B
- **WHEN** teacher A sends `POST`, `GET` (list), `GET`, `PATCH`, `DELETE` of the homework and `PUT` and `DELETE` of an item (valid bodies) for B's course, B's student "Борис" in A's course, "Вера" in "English B1" (unassigned there), Anna's homework through "Вера"'s path and "Вера"'s homework through Anna's, Anna's homework of "English B1" through the "English B2" path and her homework of "English B2" through the "English B1" path, an unknown id and a malformed id ("abc", "123") at each place, B's item and an item of "English B2" for Anna's homework, and "Глеб"; and teacher B sends the same for A's course and homework
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property, the bodies are equal to each other, none contains a title or an instruction, and no row has changed or been created

#### Scenario: homework/R3-S2 A student and an admin get 403, a deactivated teacher and a visitor get 401, and the check order holds
- **GIVEN** teacher A with a student assigned to a course and a homework holding an item in an open lesson, another student, an admin, a client with no session, teacher B deactivated after login with a valid session, and a homework of status `on review`
- **WHEN** the student, the other student and the admin send `POST`, `GET` (list and one), `PATCH`, `DELETE` and the item `PUT` and `DELETE`; the client and deactivated teacher B send the same; and teacher A sends `PATCH` with an invalid body to an unknown homework, `PATCH` with an invalid body to the `on review` homework and `PATCH` with a valid body to it
- **THEN** the responses of the students and the admin are 403 `FORBIDDEN`, those of the client and of teacher B are 401 `UNAUTHENTICATED`, none containing a title or instruction; teacher A's three are 404 `NOT_FOUND`, 400 `VALIDATION_FAILED` and 409 `HOMEWORK_LOCKED`; no row has changed

#### Scenario: homework/R3-S3 An item of a closed lesson, of a lesson never opened or of another course is refused
- **GIVEN** teacher A with a student assigned to the course "English B1", the lesson "Greetings" open for them, the lesson "Articles" closed for them and the lesson "Travel" never opened, each holding a gap-fill item, a gap-fill item in a lesson of the course "English B2" open for them, and a second student for whom "Articles" is open
- **WHEN** teacher A sends `POST` with `itemIds` [the "Greetings" item, the "Articles" item], with [the "Travel" item], and `PUT` of the "Articles" item to a homework of the student, with [the "Articles" item, the item of "English B2"], and with `{"dueDate": "20.03.2026", "itemIds": [the item of "English B2"]}`
- **THEN** the first is 409 `LESSON_NOT_OPEN` with `errors` exactly `[{field: "itemIds[1]", code: "LESSON_NOT_OPEN"}]`, the second 409 with `[{field: "itemIds[0]", code: "LESSON_NOT_OPEN"}]`, the `PUT` is 409 `LESSON_NOT_OPEN` with no `errors` property, nothing is created or added; teacher A's `POST` with the item of "English B2" alone is 404 (not of this course); the one with ["Articles", the item of "English B2"] is 409 `LESSON_NOT_OPEN` at `itemIds[0]` (the first failing item wins); the one with the bad `dueDate` is 400 `INVALID_FORMAT` at `dueDate` (the input check comes before any item lookup); and the lesson open for the second student does not open it for the first

#### Scenario: homework/R3-S4 An item that is not answerable is refused
- **GIVEN** teacher A with a student assigned to a course, a lesson open for them holding a gap-fill item, a link item and an image item (content types, not answerable), and a homework of the student holding a second gap-fill item
- **WHEN** teacher A sends `POST` with `itemIds` [the gap-fill item, the link item] and [the image item], and `PUT` of the image item to the homework
- **THEN** the first is 409 `ITEM_NOT_ANSWERABLE` with `errors` exactly `[{field: "itemIds[1]", code: "ITEM_NOT_ANSWERABLE"}]`, the second is 409 `ITEM_NOT_ANSWERABLE` at `itemIds[0]`, the `PUT` is 409 `ITEM_NOT_ANSWERABLE` with no `errors` property, and nothing is created or added

#### Scenario: homework/R3-S5 An item of another open homework of the same student is refused, unless that homework is completed
- **GIVEN** teacher A with the students "Anna" and "Boris" assigned to a course, a lesson open for both holding the gap-fill items "One", "Two", "Three", "Four" and "Five", a homework of Anna with status `new` holding "One", one with status `on review` holding "Two", one with status `completed` holding "Three", one with status `new` holding "Five" (created directly), and a homework of Boris holding "Four"
- **WHEN** teacher A sends for Anna `POST` with [the "Four", "One"], with ["Two"] and with ["Three"], `PUT` of "One" to Anna's homework holding "Five", and for Boris `POST` with ["One"]
- **THEN** the first is 409 `ITEM_IN_HOMEWORK` with `errors` exactly `[{field: "itemIds[1]", code: "ITEM_IN_HOMEWORK"}]`, the second is 409 `ITEM_IN_HOMEWORK` at `itemIds[0]`, the third is 201 (the item of a completed homework is free), the `PUT` is 409 `ITEM_IN_HOMEWORK` with no `errors` property, and Boris's is 201; the refused requests create nothing

#### Scenario: homework/R3-S6 The limits of 50 items and 100 homework are refused
- **GIVEN** teacher A with the students "Anna" and "Boris" assigned to a course, a lesson open for both holding 52 gap-fill items, a homework of Anna holding 50 of them and 98 further homework of Anna (created directly, each holding a different item of another lesson), and a homework of Boris holding 1 item
- **WHEN** teacher A sends `PUT` of the 51st item to Anna's homework of 50 items, and `POST` with a free item for Anna, which gives her 100 homework, and then `POST` with another free item
- **THEN** the `PUT` is 409 `HOMEWORK_ITEM_LIMIT_REACHED` with no `errors` property and the homework still holds 50 items; the first `POST` is 201 and the second is 409 `HOMEWORK_LIMIT_REACHED`; Boris's homework count is unaffected (the limit is per student and course)

#### Scenario: homework/R3-S7 The 409 rules are checked in order and the first failing item names the error
- **GIVEN** teacher A with a student assigned to a course, a lesson open holding the gap-fill items "Free" and "Taken" (in another open homework of the student) and a link item, a closed lesson holding a gap-fill item "Shut", and the student already having 100 homework
- **WHEN** teacher A sends `POST` with ["Free", "Shut", "Taken"], with [the link item, "Taken"], with ["Shut"], with ["Taken"] and with ["Free"]
- **THEN** the responses are 409 `LESSON_NOT_OPEN` at `itemIds[1]`, 409 `ITEM_NOT_ANSWERABLE` at `itemIds[0]`, 409 `LESSON_NOT_OPEN` at `itemIds[0]`, 409 `ITEM_IN_HOMEWORK` at `itemIds[0]` and 409 `HOMEWORK_LIMIT_REACHED` with no `errors` property (the item rules come before the limit, and per item `LESSON_NOT_OPEN`, `ITEM_NOT_ANSWERABLE`, `ITEM_IN_HOMEWORK`); nothing is created

#### Scenario: homework/R3-S8 A homework that is not new refuses every edit, add, remove and delete
- **GIVEN** teacher A with a student assigned to a course, a lesson open for them holding the gap-fill items "One", "Two" and "Three", and three homework of the student created directly with the statuses `on review`, `returned` and `completed`, each holding "One" (created directly), and the clock moved on
- **WHEN** teacher A sends for each of them `PATCH` with a valid body, `PUT` of "Three", `DELETE` of its item and `DELETE` of the homework, and `GET` of it, `DELETE` of "Two" (not in it) and `PUT` of an unknown item id through the `on review` homework
- **THEN** every write is 409 `HOMEWORK_LOCKED` with no `errors` property and changes nothing (rows, items, `updated_at`), the read is 200 with the stored status ("on review", "returned", "completed") and the items; a `PUT` of an item already in a locked homework is 409 `HOMEWORK_LOCKED` too; the `DELETE` of "Two" is 404 `NOT_FOUND` and so is the `PUT` of the unknown item (every 404 comes before `HOMEWORK_LOCKED`)

#### Scenario: homework/R3-S9 The limit of 100 counts only homework that is not completed
- **GIVEN** teacher A with the students "Anna" and "Boris" assigned to a course, a lesson open for both holding free gap-fill items, 100 homework of Anna (created directly), 30 of them `completed` and 70 `new`, `on review` or `returned`, and 100 homework of Boris, none completed
- **WHEN** teacher A sends `POST` with a free item for Anna and for Boris, and then `DELETE` of one of Anna's `completed` homework
- **THEN** Anna's `POST` is 201 (70 counted, now 71) and Boris's is 409 `HOMEWORK_LIMIT_REACHED` with no `errors` property, and the `DELETE` is 409 `HOMEWORK_LOCKED` (a completed homework still cannot be deleted)

#### Scenario: homework/R3-S10 A teacher-only item is refused
- **GIVEN** a student of teacher A with an open English and an open Russian lesson holding a visible gap-fill item, a hidden gap-fill item and a hidden theory item, a closed lesson with a hidden item, and a `new` homework
- **WHEN** teacher A creates a homework with `itemIds` [visible, hidden gap-fill] and one with [hidden theory], `PUT`s the hidden gap-fill item to the homework, and creates one with the hidden item of the closed lesson
- **THEN** the first three are 409 `ITEM_TEACHER_ONLY` (the hidden theory item too, before `ITEM_NOT_ANSWERABLE`) and the last is 409 `LESSON_NOT_OPEN`; nothing is stored or changed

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

### Requirement: R8 The teacher returns or completes a homework with an overall comment

`POST .../homework/{homeworkId}/return` SHALL, on an `on review` homework with an item not `done`, set those items to `redo` and the status to `returned`; `POST .../complete`, with every item `done`, SHALL set `completed` and `completedAt`. Both answer 204 with an optional `comment` (1 to 2000 UTF-16 characters, kept with its time, else both null). Refusals: 400, then 409 `HOMEWORK_NOT_ON_REVIEW`, `HOMEWORK_ITEMS_ALL_DONE` or `HOMEWORK_ITEMS_OPEN`.

#### Scenario: homework/R8-S1 A return sets the items not done to redo and the comment on both sides, and answers stay as they were
- **GIVEN** teacher A with the student "Anna Smith" assigned to the course "English B1", an `on review` homework holding the answered items "One" (state `done`), "Two" (`todo`) and "Three" (`redo`), the verdict `correct` and the comment "Nice" on the answer of "One", the clock fixed at 12:00, and Anna logged in
- **WHEN** teacher A sends `POST .../return` with `{"comment": "Fix two and three, please"}`, then teacher A and Anna read the homework
- **THEN** the return is 204; both reads show the status `returned`, the states `done`, `redo` and `redo`, `completedAt` null, `reviewComment` "Fix two and three, please" and `reviewCommentAt` 12:00; the verdict and the comment of "One" and all answers are unchanged

#### Scenario: homework/R8-S2 A return can repeat, and each round replaces the comment and without one clears it
- **GIVEN** teacher A with the student "Анна Иванова" assigned to the course "Литература 9 класс", a homework `on review` with the items "А" (`done`) and "Б" (`todo`), the clock at 12:00, and Анна logged in
- **WHEN** teacher A returns it with `{"comment": "Исправь «Б» 🙂"}`, Анна sends it (the clock at 13:00), the clock moves to 14:00, teacher A sets "Б" to `done`, "А" to `todo` and returns it again with `{"comment": "Ещё раз"}`, Анна sends it again, and teacher A returns it with the body `{}` after setting "А" to `todo`
- **THEN** every return and send is 204; after the first return `reviewComment` is "Исправь «Б» 🙂" at 12:00, the send leaves it, after the second return it is "Ещё раз" at 14:00 with "А" `redo` and "Б" `done`, and after the last one `reviewComment` and `reviewCommentAt` are both null in the reads of both sides

#### Scenario: homework/R8-S3 A completion sets the status and time and the comment, and the student reads the outcome
- **GIVEN** teacher A with the student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru"), a homework `on review` with the answered items "А" and "Б" both `done`, a comment "Хорошо" put on the answer of "А", the clock at 15:00, and Анна logged in
- **WHEN** teacher A sends `POST .../complete` with `{"comment": "Молодец, ёлка!"}`, then Анна reads the homework with `GET /api/student/homework/{homeworkId}` and the list, and teacher A reads it
- **THEN** the completion is 204; the reads show `completed`, `completedAt` and `reviewCommentAt` 15:00, `reviewComment` "Молодец, ёлка!", both items `done` and the comment "Хорошо" of "А" in the entry, and the list of Анна shows the status `completed`

#### Scenario: homework/R8-S4 A return or completion with no body, an empty object, a null comment or a body that is not an object stores no comment
- **GIVEN** teacher A with a student assigned to a course, five `on review` homework, three with an item `todo` and two with an item `done`, each holding a stored `review_comment` "Old" and `review_comment_at` (created directly)
- **WHEN** teacher A sends `POST .../return` with no body, with `[]` and with `"x"` to the first three and `POST .../complete` with `{"comment": null}` and with `5` to the other two
- **THEN** all five are 204, the first three are `returned` with their item `redo`, the others `completed`, and in each the `reviewComment` and `reviewCommentAt` are null in the read

#### Scenario: homework/R8-S5 The comment is 1 to 2000 UTF-16 characters, not blank, and the same rule holds for both endpoints
- **GIVEN** teacher A with a student assigned to a course, and `on review` homework (created directly) each holding an item `todo`, for the returns, and each holding an item `done`, for the completions
- **WHEN** teacher A sends `return` and `complete` with `{"comment": ""}`, `{"comment": "   "}`, a comment of 2001 characters, a comment of 1000 emoji (2000 UTF-16 units), `{"comment": "a\u0000b"}`, `{"comment": "a\ud800b"}`, `{"comment": 5}` and the invalid JSON `{"comment":`
- **THEN** the comment of 2000 UTF-16 units gives 204, the others give 400 `VALIDATION_FAILED` with `errors` exactly `[{comment, REQUIRED}]` for the empty and blank ones, `[{comment, TOO_LONG}]`, `[{comment, INVALID_FORMAT}]` for the NUL and the lone surrogate `[{comment, INVALID_TYPE}]`, and for the invalid JSON 400 `MALFORMED_REQUEST` with no `errors` property, and the rows of the refused requests are unchanged; the stored comment of the accepted one equals the sent one, byte for byte

#### Scenario: homework/R8-S6 A homework that is not on review, a return with every item done and a completion with an open item are 409 in this order
- **GIVEN** teacher A with a student assigned to a course, homework created directly with the statuses `new`, `returned` and `completed` holding an item `done` or `todo`, an `on review` homework with all items `done`, and one `on review` with items `done` and `todo`
- **WHEN** teacher A sends `return` and `complete` to the `new`, `returned` and `completed` homework with a valid and with an invalid comment, `return` to the all-`done` homework, `complete` to the one with an open item, and the same two with an invalid comment
- **THEN** the valid-comment requests to a homework that is not `on review` are 409 `HOMEWORK_NOT_ON_REVIEW`, `return` to the all-`done` one is 409 `HOMEWORK_ITEMS_ALL_DONE`, `complete` to the open one is 409 `HOMEWORK_ITEMS_OPEN`, all with no `errors` property; the invalid-comment requests are 400 `VALIDATION_FAILED` (the body comes before every 409); nothing has changed in any row

#### Scenario: homework/R8-S7 Another teacher's course, student and homework and malformed ids are one identical 404 for return and complete
- **GIVEN** teacher A with the students "Anna" (assigned to both courses) and "Вера" ("English B2" only), the courses "English B1" and "English B2" with an `on review` homework of Anna in each and one of "Вера", and teacher B with the course "Грамматика", the student "Борис" and an `on review` homework of "Борис"
- **WHEN** teacher A sends `return` and `complete` (valid bodies, and an invalid one for B's homework) for B's course, B's student in A's course, "Вера" in "English B1", Anna's homework through the other student's and the other course's path, B's homework through A's path, an unknown id and a malformed id ("abc", "123") at each place; and teacher B sends the same for A's course, student and homework
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property (also for the invalid body: the 404 comes first), the bodies are equal to each other, none contains a title or a comment, and no row has changed

#### Scenario: homework/R8-S8 A student and an admin get 403, a deactivated teacher and a visitor get 401 for return and complete
- **GIVEN** teacher A with a student assigned to a course and an `on review` homework, another student, an admin, a client with no session, and teacher B deactivated after login with a valid session
- **WHEN** the students and the admin, then the client and teacher B, send `return` and `complete` with a comment, with an unknown homework id too
- **THEN** the responses of the students and the admin are 403 `FORBIDDEN` and those of the client and teacher B are 401 `UNAUTHENTICATED`, none containing a title or the comment, and no row has changed

#### Scenario: homework/R8-S9 No comment text reaches the log
- **GIVEN** teacher A with a student assigned to a course, two `on review` homework (one with an item `todo`, one with an item `done`), and the log output being captured
- **WHEN** teacher A returns the first with the comment "секретныйкомментарий", completes the second with "секретныйвывод", and sends a return with an invalid comment "секретный\u0000сбой" to an unknown homework and to the first
- **THEN** the responses are 204, 204, 404 and 400, and the captured log output contains none of "секретныйкомментарий", "секретныйвывод" and "секретный", and may contain the ids

#### Scenario: homework/R8-S10 A state PUT, a return, a completion and a send racing each other end in one order and never give a 500
- **GIVEN** teacher A with the student "Anna Smith" assigned to a course, and `on review` homework (created directly) of hers: the first holding the items "One" and "Two" both `done`, the second holding "Three" `done`, the third holding "Four" `todo`, and Anna logged in
- **WHEN** a `PUT` of the state `todo` for "Two" and a `complete` of the first homework are issued together, held behind a lock of the test so that both queue, once with the `PUT` released first and once with the `complete` first (on a fresh first homework); two `complete` of the second homework are issued together; and a `return` and Anna's send of the third homework are issued together, once with the return first and once with the send first (on a fresh third homework)
- **THEN** with the `PUT` first it is 204 and the `complete` is 409 `HOMEWORK_ITEMS_OPEN` with "Two" `todo`; with the `complete` first it is 204 and the `PUT` is 409 `HOMEWORK_NOT_ON_REVIEW` with "Two" `done`; of the two `complete` one is 204 and the other 409 `HOMEWORK_NOT_ON_REVIEW`; with the return first the return and the send are 204 and the status is `on review`, with the send first the send is 409 `HOMEWORK_NOT_SENDABLE`, the return is 204 and the status is `returned`; no response is a 500

### Requirement: R9 The teacher reads the count of homework waiting for review
`GET /api/teacher/homework/waiting` SHALL return 200 `{total, students: [{studentId, count, courses: [{courseId, courseTitle, count}]}]}` for the caller's homework with the status `on review`: students and courses with a count of 0 left out, students ordered by name and courses by title (ties by id), `total` the sum. It SHALL have `no-store`; a student or admin gets 403, a deactivated teacher or no session 401.

#### Scenario: homework/R9-S1 The count groups the on-review homework by student and course in name and title order, in en and ru
- **GIVEN** teacher A with the students "Борис Орлов" (assigned to the courses "English B1" and "Литература 9 класс"), "Anna Smith" (assigned to "English B1"), "anna smith" and a second "anna smith" (the same name in lower case, each assigned to "English B1", the one with the smaller id first), "Éva" and "eva" (each assigned to "English B1") and "Вера" (assigned to "English B1", with homework of statuses `new`, `returned` and `completed` only), with `on review` homework created directly: one for each of the students but "Вера", and 2 more for "Борис Орлов" in "English B1", and teacher B with a student and an `on review` homework
- **WHEN** teacher A reads `GET /api/teacher/homework/waiting`
- **THEN** it is 200 with a `Cache-Control` containing `no-store` and `total` 8, the students in the order "anna smith" (smaller id), "anna smith" (larger id, the tie by id), "Anna Smith", "eva", "Éva", "Борис Орлов" (`collate "und-x-icu"` puts lower case before upper case and the plain letter before the accented one), "Борис Орлов" with `count` 3 and the courses ("English B1", 2) and ("Литература 9 класс", 1), each object with exactly the properties named in the requirement, "Вера" and the homework of teacher B left out

#### Scenario: homework/R9-S2 The count is empty when nothing waits and follows the send, the return, the completion and the removal
- **GIVEN** teacher A with the students "Anna" and "Boris" assigned to a course, a `new` homework of Boris with an item `done` (created directly), and an `on review` homework of Anna with an item `todo`, and no other homework
- **WHEN** teacher A reads the count; Boris sends his homework and teacher A reads; teacher A returns Anna's and reads; teacher A completes Boris's (its item set `done` first) and reads; Anna sends hers again and teacher A reads; teacher A removes Anna's assignment to the course and reads
- **THEN** the reads give `total` 1 (Anna), 2 (Anna and Boris), 1 (Boris), 0 with `students` `[]`, 1 (Anna) and 0 with `students` `[]`, each response 200 with the groups as R9-S1 describes

#### Scenario: homework/R9-S3 A student and an admin get 403, a deactivated teacher and a visitor get 401, and another teacher's homework is not counted
- **GIVEN** teacher A with a student and an `on review` homework, teacher B with a student and two `on review` homework, a student, an admin, a client with no session, and teacher C deactivated after login with a valid session
- **WHEN** the student and the admin, then the client and teacher C, read the count, and teachers A and B read it
- **THEN** the responses of the student and the admin are 403 `FORBIDDEN` and those of the client and teacher C are 401 `UNAUTHENTICATED`, none containing a student name or a course title, and teacher A's total is 1 and teacher B's 2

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
