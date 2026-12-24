# Spec Delta

## ADDED Requirements

### Requirement: R7 A teacher reads a group's results of a lesson per item
`GET /api/teacher/groups/{groupId}/lessons/{lessonId}/results` SHALL return 200 `{members: {total, withLessonOpen}, items}`, one state, for an own group and own course's lesson: answerable, not teacher-only items by part, then position, with current titles (null if none), counting stored results of current members with own access (not the group record); the four counts add up to `withLessonOpen`. `no-store`. Else identical 404; student or admin 403; no session or deactivated 401; role first.

#### Scenario: groups/R7-S1 An English lesson over two parts gives all four counts with the exact properties
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") and the lesson "Greetings" holding the part "Warm-up" (position 1) with the gap-fill item "Cats" (position 1), a theory item (position 2) and a free-text item with no title (position 3), and the part "Practice" (position 2) with the photo-answer item "Room", the part "Practice" and the free-text item having been created first; a group with neither the course nor a lesson record, with the members "Anna", "Boris", "Clara" and "Dina", all with the lesson open; stored results for "Cats": Anna correct, Boris correct, Clara wrong; for the free-text item: Anna unchecked, Boris correct, Clara wrong; for "Room": Anna unchecked
- **WHEN** teacher A reads the results of "Greetings" for the group
- **THEN** the response is 200 with a `Cache-Control` containing `no-store` and exactly the properties `members` and `items`; `members` is exactly `{total: 4, withLessonOpen: 4}`; `items` are "Cats", the free-text item and "Room" in that order, each with exactly `itemId`, `partId`, `type`, `title`, `correct`, `wrong`, `unchecked` and `notAnswered` and the stored id, part id and type, the free-text `title` present and null, and the counts (2, 1, 0, 1), (1, 1, 1, 1) and (0, 0, 1, 3) as (`correct`, `wrong`, `unchecked`, `notAnswered`)

#### Scenario: groups/R7-S2 A Russian lesson counts a Cyrillic gap-fill answered correctly and wrongly
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target), a lesson holding the gap-fill item "Лес" (gap ("ёлка")), and a group with the members "Анна" and "Борис", both with the lesson open, "Анна" with the stored answer ["ёлка"] (correct) and "Борис" with ["ель"] (wrong)
- **WHEN** teacher A reads the results of the lesson for the group
- **THEN** the response is 200 with `members` `{total: 2, withLessonOpen: 2}` and one item with `title` "Лес", `correct` 1, `wrong` 1, `unchecked` 0 and `notAnswered` 0, and the body contains none of "Анна", "Борис", "ёлка" and "ель"

#### Scenario: groups/R7-S3 A verdict moves an answer and an item edit does not re-check one
- **GIVEN** a logged-in teacher A with a group of one member "Anna" with a lesson open, holding the free-text item "Essay", answered and waiting for a check, and the gap-fill item "Cats" (gap ("cat")), answered "cat" and stored as correct
- **WHEN** teacher A reads the results, sets the verdict wrong on Anna's "Essay", edits "Cats" to the gap ("lion") and the title "Lions", and reads the results again
- **THEN** the first response has (`correct`, `wrong`, `unchecked`, `notAnswered`) of (0, 0, 1, 0) for "Essay" and (1, 0, 0, 0) for "Cats", and the edit is 200 and the second (0, 1, 0, 0) for "Essay" and, for the item now titled "Lions", (1, 0, 0, 0)

#### Scenario: groups/R7-S4 A teacher-only item is left out until shown, and a deleted item is gone
- **GIVEN** a logged-in teacher A with a group of one member with a lesson open holding the gap-fill items "Cats", "Dogs" and "Age" in that order, all answered and stored as correct, wrong and correct
- **WHEN** "Cats" is made teacher-only and teacher A reads the results, "Cats" is made visible again and "Dogs" is deleted, and teacher A reads again
- **THEN** the first response has exactly the items "Dogs" (`wrong` 1) and "Age" (`correct` 1), the second exactly "Cats" (`correct` 1) and "Age" (`correct` 1), each with `notAnswered` 0 and `withLessonOpen` 1

#### Scenario: groups/R7-S5 Only current members with the lesson open are counted, and reopening brings them back
- **GIVEN** a logged-in teacher A with a course with a lesson holding one gap-fill item, and a group holding the course, with the lesson recorded as open for the group, with the members "Anna" (lesson open, stored correct), "Direct" (given access one by one, stored wrong), "Never" (never assigned to the course), "Closed" (assigned, lesson closed, a kept correct answer) and "Unassigned" (had the lesson open and a correct answer, then was unassigned from the course); and the own students "Removed" (removed from the group, lesson still open, stored correct) and "Outsider" (never a member, lesson open, stored wrong)
- **WHEN** teacher A reads the results, opens the lesson for "Closed", and reads again
- **THEN** the first response has `members` `{total: 5, withLessonOpen: 2}` and (`correct`, `wrong`, `unchecked`, `notAnswered`) of (1, 1, 0, 0), and the second `{total: 5, withLessonOpen: 3}` and (2, 1, 0, 0)

#### Scenario: groups/R7-S6 An empty group, a lesson nobody has open and a lesson without counted items
- **GIVEN** a logged-in teacher A with a course with the lessons "Quiz" (one gap-fill item) and "Theory" (one theory item only), the group "Empty" without members, and the group "Morning" with the members "Anna" and "Boris", both assigned to the course, "Theory" open for Anna only and "Quiz" for neither
- **WHEN** teacher A reads the results of "Quiz" for "Empty" and for "Morning", and of "Theory" for "Morning"
- **THEN** all three responses are 200; the first has `members` `{total: 0, withLessonOpen: 0}` and the second `{total: 2, withLessonOpen: 0}`, each with the one item of "Quiz" with `correct`, `wrong`, `unchecked` and `notAnswered` 0; the third has `{total: 2, withLessonOpen: 1}` and `items` `[]`

#### Scenario: groups/R7-S7 The results show one state when access changes during the read
- **GIVEN** a logged-in teacher A with a group whose members "Анна" and "Борис" have a lesson open, holding one gap-fill item, answered by Анна correctly and by Борис wrongly, and another transaction holding the `answers` table locked in ACCESS EXCLUSIVE mode
- **WHEN** teacher A reads the results, the request is seen waiting, and the holding transaction closes the lesson for "Борис" and commits
- **THEN** the response is 200 with `members` `{total: 2, withLessonOpen: 1}` and (`correct`, `wrong`, `unchecked`, `notAnswered`) of (1, 0, 0, 0)

#### Scenario: groups/R7-S8 Another teacher's, unknown and malformed ids are one 404
- **GIVEN** a logged-in teacher A with the group "Morning" with a member and a course with the lesson "Greetings", and a teacher B with the group "Секрет" whose member is "Глеб" and the course "Грамматика" with the lesson "Глагол" holding an item
- **WHEN** teacher A sends the results and the members request with, in turn, as group and lesson: B's group and B's lesson; B's group and "Greetings"; "Morning" and B's lesson; an unknown group id and "Greetings"; "Morning" and an unknown lesson id; "not-a-uuid" and then `%20` as the group id with "Greetings"; and "Morning" with "not-a-uuid" and then `%20` as the lesson id
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property and a `Cache-Control` containing `no-store`, the bodies are equal apart from `instance`, and none contains "Секрет", "Глеб", "Грамматика" or "Глагол"

#### Scenario: groups/R7-S9 Only active teachers read the results and the member list
- **GIVEN** a group of teacher A with a member and a lesson of teacher A's course, a logged-in admin, a logged-in student, a logged-in teacher A, and a client with no session
- **WHEN** teacher A sends the results and the members request with those ids, teacher A's account is then marked inactive directly in the database (so the group stays), and the admin, the student, the deactivated teacher A and the client each send both requests with those ids and with "not-a-uuid" for both ids
- **THEN** teacher A's two responses before the deactivation are 200, all of the admin's and the student's responses are 403 with code `FORBIDDEN`, all of the deactivated teacher's and the client's are 401 with code `UNAUTHENTICATED` (for "not-a-uuid" too, never 404), and every response has a `Cache-Control` containing `no-store`

### Requirement: R8 A teacher reads a summary of each member's work on a lesson
`GET /api/teacher/groups/{groupId}/lessons/{lessonId}/members` SHALL, ignoring query parameters, return 200, one state, with one `{studentId, name, open, answered, correct, wrong, unchecked}` per current member, ordered as in R1: `open` is the member's own access to the lesson; counts cover R7's items, are 0 when `open` is false; `answered` is the sum of the other three. Access, 404 and `no-store` as R7. Neither read shows anything to students or logs names, titles or answers.

#### Scenario: groups/R8-S1 Each member's counts have the exact properties and add up to the item results
- **GIVEN** the setup of groups/R7-S1
- **WHEN** teacher A reads the member list of "Greetings" for the group
- **THEN** the response is 200 with a `Cache-Control` containing `no-store` and four entries "Anna", "Boris", "Clara" and "Dina", each with exactly `studentId`, `name`, `open`, `answered`, `correct`, `wrong` and `unchecked`, the student's id, `open` true, and (`answered`, `correct`, `wrong`, `unchecked`) of (3, 1, 0, 2), (2, 2, 0, 0), (2, 0, 2, 0) and (0, 0, 0, 0)

#### Scenario: groups/R8-S2 A member without the lesson open has zeros, and a removed student disappears
- **GIVEN** the setup of groups/R7-S5
- **WHEN** teacher A reads the member list, removes "Direct" from their students, and reads it again
- **THEN** the first response has exactly the entries "Anna", "Closed", "Direct", "Never" and "Unassigned"; "Anna" has `open` true and (`answered`, `correct`, `wrong`, `unchecked`) of (1, 1, 0, 0), "Direct" `open` true and (1, 0, 1, 0), and the other three `open` false and all four 0; the second has the same entries without "Direct"

#### Scenario: groups/R8-S3 Members are ordered by name, then id, and query parameters are ignored
- **GIVEN** a logged-in teacher A with a lesson and a group with the members "Boris", "anna", "Ёлка", "Анна", "яна" and two students both named "Zed" (the one added first has the greater id), added in that order
- **WHEN** teacher A reads the member list with the query `?open=true&open=x&sort=id`
- **THEN** the response is 200 with seven entries named "anna", "Boris", "Zed", "Zed", "Анна", "Ёлка", "яна" in that order, the two "Zed" entries ordered by `studentId`

#### Scenario: groups/R8-S4 A teacher-only item is not counted and an edited item keeps its result
- **GIVEN** a logged-in teacher A with a group of one member with a lesson open holding the gap-fill items "Cats" and "Dogs", both answered and stored as correct; "Dogs" is then made teacher-only and the gap of "Cats" is changed
- **WHEN** teacher A reads the member list
- **THEN** the response is 200 with one entry with `answered` 1, `correct` 1, `wrong` 0 and `unchecked` 0

#### Scenario: groups/R8-S5 An empty group and a lesson without counted items
- **GIVEN** a logged-in teacher A with a course with the lessons "Theory" (one theory item only) and "Quiz" (one gap-fill item), the group "Empty" without members, and the group "Morning" with the members "Anna", with "Theory" open, and "Boris", assigned with "Theory" closed, both with "Quiz" open and a stored correct answer to its item
- **WHEN** teacher A reads the member list of "Theory" for "Empty" and for "Morning"
- **THEN** both responses are 200; the first is `[]`; the second has "Anna" with `open` true and "Boris" with `open` false, both with `answered`, `correct`, `wrong` and `unchecked` 0

#### Scenario: groups/R8-S6 The member list shows one state when access changes during the read
- **GIVEN** the setup of groups/R7-S7
- **WHEN** teacher A reads the member list, the request is seen waiting, and the holding transaction closes the lesson for "Борис" and commits
- **THEN** the response is 200 with "Анна" with `open` true, `answered` 1 and `correct` 1, and "Борис" with `open` false and `answered`, `correct`, `wrong` and `unchecked` 0

#### Scenario: groups/R8-S7 No name, title or answer reaches the logs, and no answer text is returned
- **GIVEN** a logged-in teacher A with the group "Секретная группа" with the member "Анна Иванова", who has the lesson "Тайный урок" open with the gap-fill item "Лес" and the stored answer ["ёлка"], and the application log captured
- **WHEN** teacher A reads the results and the member list of the lesson for the group, and then both with an unknown group id
- **THEN** the first two responses are 200 and the last two 404, the captured log contains none of "Секретная группа", "Анна Иванова", "Тайный урок", "Лес" and "ёлка", and neither 200 body contains "ёлка"
