# notifications Specification

## Purpose
In-app notifications for every signed-in user: producers add them together with the event (opened lessons, homework sent, assigned, returned or completed, and answers checked or commented), each user reads and marks only their own, and they go away when the teacher-student assignment they are about ends.

## Requirements

### Requirement: R1 A producer adds a notification with its event
A notification SHALL be added only in the producer's transaction; if adding fails, the event is undone. Every call that opens lessons SHALL notify, also one that opens a lesson for several students: a student gets one `LESSON_OPENED` per newly opened lesson, but opening all lessons of a course for a student gives one `LESSONS_OPENED` counting the newly opened ones, none when 0. An already open lesson and a refused call add nothing. Names and titles are stored as at the open.

#### Scenario: notifications/R1-S1 Opening one lesson notifies the student once
- **GIVEN** the clock fixed, teacher "Maria Jones" with the course "English B1" (instruction "en", target "en"), its lesson "Greetings" closed, and the assigned student "Anna Smith"; teacher "Ольга Петрова" with the course "Литература 9 класс" (instruction "ru"), its lesson "Басни Крылова" closed, and the assigned student "Анна Иванова"
- **WHEN** each teacher opens their lesson for their student, and then opens it a second time
- **THEN** all responses are 204, and exactly two notifications are stored, one per student: recipient the student, type `LESSON_OPENED`, the pair that teacher and that student, `created_at` the fixed clock value, `read_at` null, and `params` exactly `lessonId`, `courseId`, `lessonTitle` and `teacherName` with the ids, "Greetings" and "Maria Jones" for the first and "Басни Крылова" and "Ольга Петрова" for the second

#### Scenario: notifications/R1-S2 A lesson closed and opened again notifies again
- **GIVEN** a student for whom teacher A opened a lesson, with the one `LESSON_OPENED` of that open
- **WHEN** teacher A closes the lesson and opens it again
- **THEN** the student has two `LESSON_OPENED` notifications with equal `params`, and the first one is unchanged (same `id`, `created_at` and `read_at`)

#### Scenario: notifications/R1-S3 Opening all lessons gives one notification with the count
- **GIVEN** teacher "Ольга Петрова" with the course "Русский язык" of three lessons, one already open for the student "Анна Иванова" (stored directly, no notification), the course "English B1" of one closed lesson and a course "Empty course" without lessons, the student assigned to all three
- **WHEN** the teacher opens all lessons for the student in each course, and then does the same three calls again
- **THEN** all six responses are 204, and exactly two notifications are stored, both for the student with the pair, type `LESSONS_OPENED` and `params` exactly `courseId`, `courseTitle`, `count` and `teacherName`: "Русский язык" with `count` 2 (a JSON number) and "English B1" with `count` 1, each with "Ольга Петрова"; none is for "Empty course"

#### Scenario: notifications/R1-S4 Opening a lesson for all students notifies the newly opened ones
- **GIVEN** teacher "Maria Jones" with the students "Anna Smith", "Борис Орлов" and "Kate Brown" assigned to the course "English B1", "Tom Gray" who is the teacher's student but not assigned to it, and the lesson "Greetings" open only for "Kate Brown" (stored directly, no notification)
- **WHEN** the teacher opens "Greetings" for all students, and then once more
- **THEN** both responses are 204, and exactly two notifications are stored, one each for "Anna Smith" and "Борис Орлов", type `LESSON_OPENED`, each with that student's pair and `params` exactly `lessonId`, `courseId`, `lessonTitle` "Greetings" and `teacherName` "Maria Jones"; "Kate Brown" and "Tom Gray" have none

#### Scenario: notifications/R1-S5 A refused open notifies nobody
- **GIVEN** teacher A with a course, a closed lesson, an assigned student, a student of theirs not assigned to the course and a second course with its own lesson, and teacher B with a course, a lesson and an assigned student
- **WHEN** teacher A opens one lesson in teacher B's course, for the unassigned student, and for the second course's lesson in the first course; opens all lessons in teacher B's course and for the unassigned student; and opens one lesson for all students in teacher B's course and for the second course's lesson in the first course
- **THEN** every response is 404 with code `NOT_FOUND`, and no notification and no new access is stored
- **AND** when teacher A then opens the closed lesson for the assigned student, the response is 204 and exactly one notification is stored in total, for that student

#### Scenario: notifications/R1-S6 A failed notification undoes the open
- **GIVEN** teacher "Ольга Петрова" with the lesson "Басни Крылова" closed in the course "Литература 9 класс", two assigned students, and a database trigger that fails the insert into `notifications` for the student with the higher id only
- **WHEN** the teacher opens the lesson for that student, then opens it for all students, and then opens all lessons of the course for that student
- **THEN** all three responses are 500, the lesson is closed for both students and no notification is stored, and neither a response body nor the log contains "Басни Крылова", "Литература 9 класс" or "Ольга Петрова"
- **AND** calling the internal add operation outside a transaction fails and stores nothing

#### Scenario: notifications/R1-S7 A notification keeps the names of the moment of the open
- **GIVEN** teacher A with a course and a lesson whose titles are 200 characters each (Cyrillic for the lesson), opened one lesson at a time for one student and with all lessons for another, so that each has one notification
- **WHEN** the lesson, the course and the teacher are renamed, and then the lesson is deleted
- **THEN** every response succeeds, and both notifications are unchanged: the 200-character titles in full, the old `teacherName` and the same ids, `created_at` and `read_at`

#### Scenario: notifications/R1-S8 Two parallel opens of one lesson notify once
- **GIVEN** teacher A with a closed lesson and an assigned student
- **WHEN** two calls that open the lesson for the student run at the same moment
- **THEN** both responses are 204, the lesson is stored as open once, and exactly one notification is stored

#### Scenario: notifications/R1-S9 An open waiting behind a removal or a deactivation notifies nobody removed
- **GIVEN** teacher A with a course, a closed lesson and the assigned students "Anna Smith" and "Борис Орлов", and a not yet committed transaction that holds teacher A's row and removes "Anna Smith" (and, in a second run of each call, one that holds it and deactivates teacher A)
- **WHEN** each of the three calls (one lesson for "Anna Smith", all lessons for "Anna Smith", one lesson for all students), each run on fresh data, waits behind that transaction, which then commits
- **THEN** behind the removal the responses are 404 `NOT_FOUND`, 404 `NOT_FOUND` and 204, "Anna Smith" has no notification and no access, and only the open-for-all call gives "Борис Орлов" one `LESSON_OPENED`
- **AND** behind the deactivation all three responses are 401 `UNAUTHENTICATED`, no notification is stored and no lesson is opened; no response is 500

#### Scenario: notifications/R1-S10 Opening a lesson for a group notifies the newly opened members once
- **GIVEN** teacher "Maria Jones" with the course "English B1" (instruction "en", target "en") recorded for the group "Morning"; its members "Anna Smith", "Борис Орлов" and "Kate Brown" assigned to the course, its member "Tom Gray" not assigned to it, the student "Lena White" assigned but in no group; the lesson "Greetings" open only for "Kate Brown" (stored directly, no notification)
- **WHEN** the teacher opens "Greetings" for the group, and then once more
- **THEN** both responses are 204, and exactly two notifications are stored, one each for "Anna Smith" and "Борис Орлов", type `LESSON_OPENED`, each with that student's pair and `params` exactly `lessonId`, `courseId`, `lessonTitle` "Greetings" and `teacherName` "Maria Jones"; the others have none

#### Scenario: notifications/R1-S11 Joining a group notifies the new member of each lesson the join opened
- **GIVEN** teacher "Ольга Петрова" with the group "9 класс" with the member "Борис Орлов", holding the course "Литература 9 класс" (instruction "ru"; the lessons "Басни Крылова" and "Пушкин" open for the group, "Лермонтов" closed) and the course "English B1" (the lesson "Greetings" open for the group); the student "Анна Иванова" outside the group, assigned to the literature course with "Пушкин" already open (stored directly, no notification)
- **WHEN** the teacher adds "Анна Иванова" to the group, and then adds her again
- **THEN** both responses are 204, and exactly two notifications are stored, both hers, with the pair and type `LESSON_OPENED`, one for "Басни Крылова" and one for "Greetings", each with `params` exactly `lessonId`, `courseId`, `lessonTitle` and `teacherName` with its own ids and title and "Ольга Петрова"; "Борис Орлов" has none

### Requirement: R2 A user lists own notifications and reads the unread count
`GET /api/notifications` SHALL return the caller's own notifications, newest first (equal times by `id` descending), as `{items, total}` with items `{id, type, params, createdAt, read}`; `page` (default 0) and `size` (1 to 100, default 20) work and fail as in list-paging R1. `GET /api/notifications/unread-count` SHALL return `{count}` of the caller's unread ones. Both serve any signed-in role and never list or count another user's rows.

#### Scenario: notifications/R2-S1 The list is newest first with exact properties
- **GIVEN** a logged-in student with three notifications stored at different times: a read `LESSON_OPENED` for "Greetings", an unread `LESSONS_OPENED` with `count` 3 for "Русский язык" and an unread `LESSON_OPENED` for "Басни Крылова", newest last
- **WHEN** the student calls `GET /api/notifications` and `GET /api/notifications/unread-count`
- **THEN** both are 200 with a `Cache-Control` header that contains `no-store`; the list body has exactly `items` and `total` 3, the items are in the order "Басни Крылова", "Русский язык", "Greetings", each has exactly `id`, `type`, `params`, `createdAt` and `read`, `params` is a JSON object equal to the stored one with `count` a number, `createdAt` is the stored time, and `read` is false, false, true
- **AND** the count body is exactly `{count: 2}`

#### Scenario: notifications/R2-S2 Pages, defaults and equal times
- **GIVEN** a logged-in student with 25 notifications, three of which have the same `created_at` and are stored lowest `id` first
- **WHEN** the student lists with no parameters, with `page` 0 and `size` 20, with `size` 10 and `page` 0, 1, 2 and 3
- **THEN** every response is 200 with `total` 25; the first two have the same 20 items; the pages of 10 hold 10, 10, 5 and 0 items, together all 25 without repeats; the order is by `created_at` descending and, for the three equal times, by `id` descending

#### Scenario: notifications/R2-S3 Bad and unusual paging parameters
- **GIVEN** a logged-in student with two notifications
- **WHEN** the student lists with `page` -1, `size` 0, `size` 101, `size` 1.5, `page` abc, `size` 2147483648, then with `page` 2147483647 and `size` 100, with `size=1&size=abc`, with empty `page=` and `size=`, with the unknown parameter `limit=1`, and with `size` 100
- **THEN** the first six responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "page", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_TYPE"}]`, `[{field: "page", code: "INVALID_TYPE"}]` and `[{field: "size", code: "INVALID_TYPE"}]`, and no body contains "abc"
- **AND** the rest are 200 with `total` 2 and, in order, 0 items, 1 item (the first value is used), 2 items, 2 items and 2 items

#### Scenario: notifications/R2-S4 A user never sees or counts another user's notifications
- **GIVEN** teacher A with the students "Anna Smith" and "Борис Орлов", teacher B with a student, and unread notifications: two for "Anna Smith", one for "Борис Орлов" and one for teacher B's student
- **WHEN** each of the three students lists and reads the unread count
- **THEN** each response is 200 with exactly that student's own ids in `items`, and `total` and `count` 2, 1 and 1

#### Scenario: notifications/R2-S5 Admin and teacher have their own inbox
- **GIVEN** a logged-in admin, a logged-in teacher A, a logged-in teacher B, and a logged-in student of teacher A with one notification that carries teacher A's pair
- **WHEN** the admin and teacher A list and read the unread count, then a notification with the pair of teacher A and that student is added for teacher A through the internal add operation in a transaction, and all four list and count again
- **THEN** at first both get 200 with empty `items`, `total` 0 and `count` 0
- **AND** afterwards teacher A gets exactly that one notification with `total` 1 and `count` 1, the student gets exactly the student's own one with `total` 1 and `count` 1, and the admin and teacher B get none

#### Scenario: notifications/R2-S6 No session and a deactivated teacher
- **GIVEN** a client with no session, and a teacher who logged in and was then deactivated
- **WHEN** each calls `GET /api/notifications` and `GET /api/notifications/unread-count`
- **THEN** every response is 401 with code `UNAUTHENTICATED`
- **AND** an active logged-in teacher gets 200 from both

### Requirement: R3 Notifications are marked read and end with their assignment
`POST /api/notifications/{id}/read` and `POST /api/notifications/read-all` SHALL mark the caller's one or all unread notifications read, return 204 and keep a first read time; an id not the caller's is 404 `NOT_FOUND`. When an assignment ends (student removal, teacher deactivation), that pair's notifications SHALL be deleted in the same transaction. A pair is both ids of an existing assignment or none. Deleting a user deletes the user's notifications.

#### Scenario: notifications/R3-S1 Marking one notification
- **GIVEN** the clock fixed and a logged-in student with three unread notifications
- **WHEN** the student marks one read, the clock then advances by one hour, and the student marks the same one again
- **THEN** both responses are 204 with an empty body, the list shows that item with `read` true and the others with `read` false, the count is 2, and the stored `read_at` is the first clock value

#### Scenario: notifications/R3-S2 An id that is not the caller's is not found
- **GIVEN** a logged-in teacher A with the logged-in students "Anna Smith" and "Борис Орлов", and one unread notification of "Борис Орлов" that carries teacher A's pair
- **WHEN** "Anna Smith" calls the read endpoint with that notification's id, with an unknown id, with `not-a-uuid` and with `%20`, and teacher A calls it with that notification's id
- **THEN** every response is 404 with code `NOT_FOUND` and no `errors`, and the notification of "Борис Орлов" is still unread

#### Scenario: notifications/R3-S3 Read all marks only the caller's unread notifications
- **GIVEN** the clock fixed, a logged-in student of a logged-in teacher A with two unread notifications and one read at an earlier time, all three carrying teacher A's pair, another student with an unread one, and a logged-in student with none
- **WHEN** teacher A calls read-all, the first student then finds a count of 2 and calls read-all, the clock then advances and they call it again, and the student with none calls it
- **THEN** every response is 204 with an empty body; the first student's count is 0, the two now read have the first clock value as `read_at`, the one read before keeps its `read_at`, and the other student's notification is still unread

#### Scenario: notifications/R3-S4 Read all does not wait for a notification being added
- **GIVEN** a logged-in student with one unread notification, and a not yet committed transaction that has inserted a second one for the student
- **WHEN** the student calls read-all while the transaction is open, and the transaction commits after the response
- **THEN** the response is 204 before the commit, the first notification is read, the second is unread and the count is 1

#### Scenario: notifications/R3-S5 Refused marking changes nothing
- **GIVEN** a student with one unread notification and a teacher with one unread notification
- **WHEN** both read endpoints are called by the logged-in student without a CSRF token, by a client with a CSRF token and no session, and by the teacher after being deactivated
- **THEN** the responses are 403 `CSRF_INVALID` without the token, 401 `UNAUTHENTICATED` with no session and 401 `UNAUTHENTICATED` for the deactivated teacher, and both notifications are still unread
- **AND** with a session and a CSRF token the student's mark of their notification is 204 and it is read

#### Scenario: notifications/R3-S6 Removing a student deletes the pair's notifications
- **GIVEN** teacher A with the students "Anna Smith" and "Борис Орлов"; notifications of the pair A and "Anna Smith" (two for the student, one for teacher A), one of the pair A and "Борис Орлов", and one for "Anna Smith" without a pair
- **WHEN** teacher A removes "Anna Smith", and she then joins teacher A again through a join link
- **THEN** the removal is 204 and the three notifications of her pair are gone, also after the join; the notification of "Борис Орлов" and the one without a pair remain
- **AND** `GET /api/notifications` of the logged-in "Anna Smith" lists exactly the one without a pair, and that of the logged-in "Борис Орлов" exactly his one

#### Scenario: notifications/R3-S7 Deactivating a teacher deletes the notifications of all their pairs
- **GIVEN** teacher A with two students, notifications of both pairs (one with teacher A as recipient) and one of a student of A without a pair, and teacher B with a student and a notification of that pair
- **WHEN** an admin deactivates teacher A and then reactivates teacher A
- **THEN** every notification with teacher A's pair is gone, also after the reactivation; the one without a pair and teacher B's remain
- **AND** `GET /api/notifications` of the logged-in student of A who has the one without a pair, and of teacher B's logged-in student, lists exactly that student's surviving one

#### Scenario: notifications/R3-S8 A failed removal keeps the notifications
- **GIVEN** a student without a password, assigned to teacher A, with an unused set-password link issued by teacher A, two notifications of the pair, and a database trigger that fails the update that voids this student's unused links (`one_time_tokens`) for this student only
- **WHEN** teacher A removes the student
- **THEN** the response is 500, the student is still assigned, both notifications are stored unchanged, and `GET /api/notifications` of the student lists exactly the two

#### Scenario: notifications/R3-S9 Marking in parallel with a removal or a deactivation
- **GIVEN** a student of teacher A with several unread notifications of the pair, the one with the lowest `id` having the oldest `created_at` and written after all the others
- **WHEN** a transaction of the test holds the row with the lowest `id`, the student calls read-all and then teacher A removes the student (and, on fresh data, an admin deactivates teacher A instead), and both requests wait for that row
- **THEN** while they wait, none of the other notifications of the pair is locked; after the release read-all and the removal (or the deactivation) are both 204, and no notification of the pair is left
- **AND** when the student marks one notification read while a not yet committed removal of the student has deleted it, the call waits and, after the commit, is 404 `NOT_FOUND`

#### Scenario: notifications/R3-S10 The database keeps the pair and the recipient valid
- **GIVEN** an assigned pair, a teacher and a student who are not assigned to each other, and notifications of a student, with and without a pair, and of another user
- **WHEN** a row is inserted directly with the unassigned pair, with only a teacher id and with only a student id, and the first student's account is deleted directly
- **THEN** each of the three inserts is refused by the database, the deleted user's notifications are gone, the other user's remain, and `GET /api/notifications` of that other logged-in user lists exactly them

### Requirement: R4 The teacher is notified of a homework sent to review
Each successful send of a homework (`homework` R5), the first or one after a return, SHALL give the teacher one `HOMEWORK_SENT` in the send's transaction, with the teacher-student pair and `params` exactly `homeworkId`, `studentId`, `studentName` and `courseId`, as at the send. A refused send adds nothing; if adding fails, the send is undone.

#### Scenario: notifications/R4-S1 A send notifies the teacher, in en and ru
- **GIVEN** the clock fixed; teacher A with the logged-in student "Anna Smith" assigned to the course "English B1" and teacher B with the logged-in student "Анна Иванова" assigned to the course "Литература 9 класс", both teachers logged in; each student has one `new` homework stored directly, the Russian one titled, with items of two lessons
- **WHEN** each student sends their homework
- **THEN** both responses are 204 and exactly two notifications are stored, one per send: recipient that student's teacher, type `HOMEWORK_SENT`, the pair, `created_at` the clock value, `read_at` null, and `params` exactly `homeworkId`, `studentId`, `studentName` and `courseId` with the ids and the student's name
- **AND** `GET /api/notifications` of each teacher lists exactly their own one, and the students' lists are empty

#### Scenario: notifications/R4-S2 Sending again after a return notifies again
- **GIVEN** a student whose `new` homework was sent, with the one `HOMEWORK_SENT` of that send
- **WHEN** the teacher returns the homework, the student is renamed, and the student sends it again
- **THEN** the send is 204 and the teacher has two `HOMEWORK_SENT`: the first unchanged (same `id`, `params` with the old name, `created_at` and `read_at`), the second with the new name

#### Scenario: notifications/R4-S3 A refused send notifies nobody
- **GIVEN** a logged-in student with a homework `on review`, one `completed` and one `new`, and another student with a homework
- **WHEN** the student sends the `on review` one, the `completed` one, the other student's, an unknown id and a malformed id
- **THEN** the responses are 409, 409, 404, 404 and 404, and no notification is stored
- **AND** when the student then sends the `new` one, the response is 204 and exactly one notification is stored in total

#### Scenario: notifications/R4-S4 A failed notification undoes the send
- **GIVEN** teachers A and B, each with a logged-in student with a titled `new` homework, and a database trigger that fails the insert into `notifications` with teacher A as recipient only
- **WHEN** the student of teacher A sends the homework
- **THEN** the response is 500, the homework is still `new` with `sent_at` null, no notification is stored, and neither the response body nor the log contains the student's name or the homework title
- **AND** the send of teacher B's student is 204 and stores one notification

#### Scenario: notifications/R4-S5 Two parallel sends of one homework notify once
- **GIVEN** a logged-in student with a `new` homework
- **WHEN** two sends of it run at the same moment
- **THEN** one response is 204 and the other 409 `HOMEWORK_NOT_SENDABLE`, and exactly one notification is stored

#### Scenario: notifications/R4-S6 A send waiting behind a removal or a deactivation notifies nobody
- **GIVEN** a logged-in student of teacher A with a `new` homework, and a not yet committed transaction that holds teacher A's row
- **WHEN** the student sends the homework and the call waits for that transaction, which then removes the student (in a second run on fresh data, deactivates teacher A and ends the assignments) and commits
- **THEN** the response is 404 `NOT_FOUND` in both runs, no notification is stored, and no response is 500

### Requirement: R5 The student is notified of homework and answer events
In the teacher call's transaction the student SHALL get, with the pair, one `HOMEWORK_ASSIGNED` per create (`homeworkId`, `courseId`, `title`, `dueDate`, `teacherName`; as at the call, null if not given), one `HOMEWORK_RETURNED` or `HOMEWORK_COMPLETED` (`homeworkId`, `teacherName`), one `ANSWER_CHECKED` or `ANSWER_COMMENTED` (`courseId`, `lessonId`, `itemId`, `teacherName`) per verdict or comment set to a new value. No other key. Repeats, removals, other changes and refused calls add nothing.

#### Scenario: notifications/R5-S1 A created homework notifies the student, with nulls when not given
- **GIVEN** the clock fixed, teacher "Maria Jones" with the assigned logged-in student "Anna Smith" and teacher "Ольга Петрова" with the assigned logged-in student "Анна Иванова", each student with answerable items in open lessons
- **WHEN** "Maria Jones" creates for Anna a homework with the title "Week 1", an instruction, `dueDate` "2027-01-15" and items of two lessons, and "Ольга Петрова" creates for Анна one titled "Неделя 1" without a date and one with only `itemIds` (other items)
- **THEN** all three responses are 201 and exactly three notifications are stored, each with the student as recipient, type `HOMEWORK_ASSIGNED`, the pair, `created_at` the clock value, `read_at` null and `params` exactly `homeworkId`, `courseId`, `title`, `dueDate` and `teacherName`; `dueDate` is the string "2027-01-15", a title or date not given is present as JSON null, and no instruction is there
- **AND** `GET /api/notifications` of each student shows their own with the nulls, and the teachers' lists are empty

#### Scenario: notifications/R5-S2 A return and a completion notify the student
- **GIVEN** a student with two homework `on review`, one with an item not `done` and one with every item `done`
- **WHEN** the teacher sends a state `PUT` to an item of each (the first keeps an item not `done`, the second keeps every item `done`), then returns the first with the comment "Перепиши ещё раз" and completes the second without a comment
- **THEN** every response is 204; the state `PUT`s add no notification; the student then has exactly one `HOMEWORK_RETURNED` and one `HOMEWORK_COMPLETED`, each with the pair and `params` exactly `homeworkId` and `teacherName`, and no comment

#### Scenario: notifications/R5-S3 A verdict notifies when set or changed
- **GIVEN** a student's answer of a type not checked automatically, with no verdict
- **WHEN** the teacher sends `PUT` `correct`, `PUT` `correct`, `PUT` `wrong`, `DELETE`, `DELETE` and `PUT` `wrong` of the verdict
- **THEN** every response is 204, the number of `ANSWER_CHECKED` notifications of the student after each step is 1, 1, 2, 2, 2 and 3, and all have the pair and equal `params` exactly `courseId`, `lessonId`, `itemId` and `teacherName`, with no verdict

#### Scenario: notifications/R5-S4 A comment notifies when set or changed, also on an auto-checked answer
- **GIVEN** a student's answer to a gap-fill item, with no comment, and the log output being captured
- **WHEN** the teacher sends `PUT` "Хорошо", `PUT` "Хорошо", `PUT` "Хорошо!", `DELETE` and `PUT` "Хорошо!" of the comment
- **THEN** every response is 204, the number of `ANSWER_COMMENTED` notifications of the student after each step is 1, 1, 2, 2 and 3, each with `params` exactly `courseId`, `lessonId`, `itemId` and `teacherName`, and neither the `params` nor the log contains "Хорошо"

#### Scenario: notifications/R5-S5 The same verdict and comment on a new submission notify again
- **GIVEN** a student's answer of a type not checked automatically with the verdict `wrong` and a comment, each with its notification
- **WHEN** the student submits the item again, and the teacher sets the same verdict and the same comment on the new submission
- **THEN** every response succeeds, and the student has two `ANSWER_CHECKED` and two `ANSWER_COMMENTED`

#### Scenario: notifications/R5-S6 A closed lesson and a hidden item still notify, with ids only
- **GIVEN** a student's answers of types not checked automatically, one in a lesson closed since and one whose item was made teacher-only since, with Russian lesson and item titles
- **WHEN** the teacher sets a verdict and a comment on each
- **THEN** all four responses are 204, and the student has two `ANSWER_CHECKED` and two `ANSWER_COMMENTED`, each with `params` exactly `courseId`, `lessonId`, `itemId` and `teacherName` and no title

#### Scenario: notifications/R5-S7 Other changes of a homework notify nobody and leave the notification as it was
- **GIVEN** a homework created by the teacher, with its one `HOMEWORK_ASSIGNED`
- **WHEN** the teacher changes its title and due date with `PATCH`, adds an item and removes an item, is renamed, and deletes the homework
- **THEN** every response succeeds, and the student still has exactly that one notification, unchanged with the old title, date and teacher name

#### Scenario: notifications/R5-S8 A refused call notifies nobody
- **GIVEN** teacher A with a student, a `new` homework, an answer of a type not checked automatically and an answer of an auto-checked type, and teacher B with a student
- **WHEN** teacher A creates a homework with an unknown item, with empty `itemIds` and with an item in another open homework; returns and completes the `new` homework; sends a verdict with an old `submittedAt`, on the auto-checked answer and with an invalid result; sends a blank comment and a comment with an old `submittedAt`; and makes each of the five calls (create, return, complete, verdict `PUT`, comment `PUT`) for teacher B's student
- **THEN** the creates are 404 `NOT_FOUND`, 400 `VALIDATION_FAILED` and 409 `ITEM_IN_HOMEWORK`; return and complete are 409 `HOMEWORK_NOT_ON_REVIEW`; the verdicts are 409 `ANSWER_CHANGED`, 409 `ANSWER_AUTO_CHECKED` and 400 `VALIDATION_FAILED`; the comments are 400 `VALIDATION_FAILED` and 409 `ANSWER_CHANGED`; the five calls for teacher B's student are 404 `NOT_FOUND`; and no notification is stored
- **AND** when teacher A then makes a valid create, the response is 201 and exactly one notification is stored in total

#### Scenario: notifications/R5-S9 A failed notification undoes the call
- **GIVEN** a teacher with two students, fresh data for each of the five calls (create, return, complete, verdict `PUT`, comment `PUT`), and a database trigger that fails the insert into `notifications` for the first student only
- **WHEN** the teacher makes each of the five calls for the first student
- **THEN** every response is 500; no homework is created, and the statuses, item states, verdict and comment are as before; no notification is stored; and neither a response body nor the log contains the homework title, the comment or the teacher's name
- **AND** the same create for the second student is 201 and stores one notification

#### Scenario: notifications/R5-S10 Two parallel identical calls notify once
- **GIVEN** fresh data for each of the five calls of a teacher for a student
- **WHEN** two identical calls run at the same moment, for the create, the return, the completion, the verdict `PUT` and the comment `PUT` in turn
- **THEN** the creates are 201 and 409 `ITEM_IN_HOMEWORK`, the returns and the completions 204 and 409 `HOMEWORK_NOT_ON_REVIEW`, the verdict `PUT`s both 204 and the comment `PUT`s both 204, and each pair of calls stores exactly one notification

#### Scenario: notifications/R5-S11 A call waiting behind a removal or a deactivation notifies nobody
- **GIVEN** a student of teacher A, fresh data for each of the five calls, and a not yet committed transaction that holds teacher A's row
- **WHEN** teacher A makes the call and it waits for that transaction, which then removes the student (in a second run on fresh data, deactivates teacher A and ends the assignments) and commits
- **THEN** behind the removal every response is 404 `NOT_FOUND`, behind the deactivation every response is 401 `UNAUTHENTICATED`, no notification is stored, and no response is 500
- **AND** the same create for another student of an active teacher, with no held transaction, is 201 and stores one notification
