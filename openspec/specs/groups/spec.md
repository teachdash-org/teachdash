# groups Specification

## Purpose
Lets a teacher keep their own students in named groups: create, list, read, rename and delete groups, add or remove members, assign courses to a group, open or close lessons for it, and read how its members did on a lesson.

## Requirements

### Requirement: R1 A teacher creates, lists and reads own groups
`POST /api/teacher/groups` `{name}` SHALL create the caller's group: 201 `{id, name, createdAt, memberCount}`. `GET` there lists own groups unpaginated; `GET .../{id}` adds `members` `{id, name}`. Both order by name as student-enrolment R2, then id. `name` follows the course title rule, unique per teacher ignoring case; at most 50 groups. Another's, unknown or malformed id: 404. Checks: CSRF, session, role, malformed id, input, group, limit, duplicate.

#### Scenario: groups/R1-S1 Create a group in English
- **GIVEN** a logged-in teacher A, a teacher B, and the clock fixed at a time T
- **WHEN** teacher A creates a group with the name "Beginners A1" and the extra body field `teacherId` set to teacher B's id
- **THEN** the response is 201 with exactly the properties `id`, `name`, `createdAt` and `memberCount`, with `name` "Beginners A1", `createdAt` T and `memberCount` 0, and exactly one group is stored, with that id and name, created at T and owned by teacher A; teacher B has none

#### Scenario: groups/R1-S2 A Cyrillic name is trimmed
- **GIVEN** a logged-in teacher A
- **WHEN** teacher A creates a group with the name "  Начинающие\u200B  " (ending in a zero-width space)
- **THEN** the response is 201 with `name` "Начинающие", and the stored name is "Начинающие"

#### Scenario: groups/R1-S3 A name has 1-200 characters and a letter or digit
- **GIVEN** a logged-in teacher A
- **WHEN** teacher A creates groups with, in turn, the name ""; "   "; no `name` property; `null`; 201 Cyrillic letters "Я"; "!!!"; and 200 Cyrillic letters "Я"
- **THEN** the first six responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "name", code: "REQUIRED"}]` for the first four, `[{field: "name", code: "TOO_LONG"}]` for the fifth and `[{field: "name", code: "INVALID_FORMAT"}]` for the sixth, the seventh is 201, and teacher A has exactly that one group

#### Scenario: groups/R1-S4 A name of a wrong type or with invalid characters is rejected
- **GIVEN** a logged-in teacher A
- **WHEN** teacher A creates groups with, in turn, the `name` `123`; `true`; `["x"]`; `{"a": "x"}`; "Груп\u0000па" (a NUL inside); and "Group\ud800" (a lone surrogate)
- **THEN** each response is 400 with code `VALIDATION_FAILED`, `errors` is exactly `[{field: "name", code: "INVALID_TYPE"}]` for the first four and `[{field: "name", code: "INVALID_FORMAT"}]` for the last two, and teacher A has no group

#### Scenario: groups/R1-S5 A malformed request creates nothing
- **GIVEN** a logged-in teacher A
- **WHEN** teacher A posts, in turn, the body `{"name":`; no body; the body `[{"name": "Group A"}]`; and the body `{"name": "Group A"}` with the content type `text/plain`
- **THEN** the first three responses are 400 with code `MALFORMED_REQUEST` and the fourth is 415 with code `UNSUPPORTED_MEDIA_TYPE`, none has an `errors` property, and teacher A has no group

#### Scenario: groups/R1-S6 A name is unique per teacher, ignoring case
- **GIVEN** logged-in teachers A and B, where teacher A has the groups "Group A" and "Йога" (with a composed "Й")
- **WHEN** teacher A creates the groups "GROUP A", "йОГА", "Group  A" (two inner spaces) and "Йога" written with a decomposed "Й" (U+0418 U+0306), and teacher B creates "Group A" and "Йога"
- **THEN** teacher A's first two responses are 409 with code `TITLE_TAKEN` and `errors` exactly `[{field: "name", code: "TITLE_TAKEN"}]`, the other four responses are 201, teacher A has exactly four groups with the names as sent for the two new ones, and teacher B has two

#### Scenario: groups/R1-S7 At most 50 groups per teacher
- **GIVEN** logged-in teacher A with 50 groups, one of them "Group 1", and logged-in teacher B with 49 groups
- **WHEN** teacher A creates the groups "Group 51", "Group 1" and "   ", and teacher B creates the group "Group 1 of B"
- **THEN** teacher A's first two responses are 409 with code `GROUP_LIMIT_REACHED` and no `errors` property, the third is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "name", code: "REQUIRED"}]`, teacher B's is 201, and teachers A and B each have 50 groups

#### Scenario: groups/R1-S8 Parallel creates respect the limit
- **GIVEN** a logged-in teacher A with 49 groups
- **WHEN** teacher A sends 5 create requests at the same time, with the names "New 1" to "New 5"
- **THEN** exactly one response is 201, the other four are 409 with code `GROUP_LIMIT_REACHED`, and teacher A has exactly 50 groups

#### Scenario: groups/R1-S9 Parallel creates of one name give one group
- **GIVEN** a logged-in teacher A with no group
- **WHEN** teacher A sends 6 create requests at the same time, with the names "Same", "same", "SAME", "Группа", "группа" and "ГРУППА"
- **THEN** exactly one of the three "Same" responses and exactly one of the three "Группа" responses are 201, the other four are 409 with code `TITLE_TAKEN` and `errors` exactly `[{field: "name", code: "TITLE_TAKEN"}]`, none is a 500, and exactly two groups are stored

#### Scenario: groups/R1-S10 The list is ordered by name, in English and Russian, with member counts
- **GIVEN** a logged-in teacher A with the groups "Zebra", "alpha", "Beta", "яблоко", "Ёлки" and "арбуз", created in that order, where "alpha" has the members "Anna" and "Борис", "Ёлки" has the member "Anna" and the others have none, and a teacher B with the group "Секрет" with a member
- **WHEN** teacher A lists the groups
- **THEN** the response is 200 with exactly six items named "alpha", "Beta", "Zebra", "арбуз", "Ёлки", "яблоко" in that order, each with exactly the properties `id`, `name`, `createdAt` and `memberCount` holding the stored values, `memberCount` 2 for "alpha", 1 for "Ёлки" and 0 for the others, and no item for "Секрет"

#### Scenario: groups/R1-S11 A teacher without groups gets an empty list
- **GIVEN** a logged-in teacher A with no group, and a teacher B with a group
- **WHEN** teacher A lists the groups
- **THEN** the response is 200 with an empty array

#### Scenario: groups/R1-S12 A group is read with its members in order
- **GIVEN** a logged-in teacher A with the group "Разговорный клуб" and the members "Boris", "anna", "Ёлка", "Анна", "яна" and two students both named "Zed" (the one added first has the greater id), added in that order, each with an email, and an own student who is not a member
- **WHEN** teacher A reads the group
- **THEN** the response is 200 with exactly the properties `id`, `name`, `createdAt`, `memberCount` and `members`, `memberCount` 7, the member names "anna", "Boris", "Zed", "Zed", "Анна", "Ёлка", "яна" in that order with the two "Zed" items ordered by id, each item with exactly `id` and `name`, and no email anywhere in the body

#### Scenario: groups/R1-S13 A group without members
- **GIVEN** a logged-in teacher A with the group "Beginners" without members
- **WHEN** teacher A reads the group
- **THEN** the response is 200 with `name` "Beginners", `memberCount` 0 and `members` an empty array

#### Scenario: groups/R1-S14 Another teacher's, unknown and malformed ids are not found
- **GIVEN** a logged-in teacher A with a group, and a teacher B with the group "Секрет" whose member is "Глеб"
- **WHEN** teacher A reads teacher B's group, a group with an unknown id, the group "not-a-uuid" and a group with the blank encoded id `%20`
- **THEN** all four responses are 404 with code `NOT_FOUND` and no `errors` property, and none contains "Секрет" or "Глеб"

#### Scenario: groups/R1-S15 Only active teachers create, list and read groups
- **GIVEN** a group of teacher A, a logged-in admin, a logged-in student, a logged-in teacher A whose account is then marked inactive directly in the database (so the group stays), a client with a CSRF cookie and no session, a client with neither session nor CSRF token, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client with the CSRF cookie each create the group "New", list the groups, and read teacher A's group and the group "not-a-uuid"; and teacher B and the client with neither each create the group "New" without a CSRF token, and teacher B then creates the group "Control" with the token
- **THEN** all of the admin's and the student's responses are 403 with code `FORBIDDEN`, all of the deactivated teacher's and the client's are 401 with code `UNAUTHENTICATED` (for "not-a-uuid" too, never 404), the two creates without a CSRF token are 403 with code `CSRF_INVALID`, the create of "Control" is 201, no group named "New" is stored, and exactly teacher A's group and teacher B's "Control" are stored

### Requirement: R2 A teacher renames and deletes an own group
`PATCH /api/teacher/groups/{id}` `{name}` SHALL rename the caller's group under R1's name rules and return 200 `{id, name, createdAt, memberCount}`; the own name, also in another case, is allowed. `DELETE` there returns 204 and deletes only the group, its memberships and its course and lesson records. Another teacher's, unknown or malformed id, and a second delete, give 404 `NOT_FOUND`. Checks run as in R1, without the group limit.

#### Scenario: groups/R2-S1 Rename to a Cyrillic name keeps the group and its members
- **GIVEN** a logged-in teacher A with the group "Beginners", created at a time T, with two members, and the clock advanced by one hour
- **WHEN** teacher A renames it to "  Начинающие  " with the extra body fields `createdAt`, `id` and `memberCount`
- **THEN** the response is 200 with exactly the properties `id`, `name`, `createdAt` and `memberCount`: the unchanged id, "Начинающие", T and 2; the stored group has that id and name, `created_at` T and owner teacher A, and both memberships are unchanged

#### Scenario: groups/R2-S2 The own name and a change of case are allowed, also at the group limit
- **GIVEN** a logged-in teacher A with 50 groups, among them "Beginners" and "Начинающие"
- **WHEN** teacher A renames "Beginners" to "Beginners", then to "BEGINNERS", and "Начинающие" to "начинающие"
- **THEN** all three responses are 200 with the names "Beginners", "BEGINNERS" and "начинающие", the stored names are "BEGINNERS" and "начинающие", and teacher A has 50 groups

#### Scenario: groups/R2-S3 An invalid rename changes nothing
- **GIVEN** a logged-in teacher A with the group "Группа"
- **WHEN** teacher A renames it with, in turn, the name ""; "   "; no `name` property; `null`; 201 Cyrillic letters "Я"; "!!!"; `123`; `true`; `["x"]`; `{"a": "x"}`; a name with a NUL inside; a name with a lone surrogate; the body `{"name":`; no body; the body `[{"name": "New"}]`; and `{"name": "New"}` as `text/plain`
- **THEN** the first twelve responses are 400 with code `VALIDATION_FAILED` and `errors` exactly one entry for `name`: `REQUIRED` for the first four, then `TOO_LONG`, `INVALID_FORMAT`, `INVALID_TYPE` four times and `INVALID_FORMAT` twice; the next three are 400 `MALFORMED_REQUEST` and the last 415 `UNSUPPORTED_MEDIA_TYPE`, those four without `errors`; and the stored name is still "Группа"

#### Scenario: groups/R2-S4 A taken name is refused, and another teacher's group stays hidden
- **GIVEN** a logged-in teacher A with the groups "Grammar", "Грамматика" and "Speaking", and a teacher B with the group "Секрет"
- **WHEN** teacher A renames "Speaking" to "GRAMMAR" and to "грамматика", and renames teacher B's group to "Grammar"
- **THEN** the first two responses are 409 with code `TITLE_TAKEN` and `errors` exactly `[{field: "name", code: "TITLE_TAKEN"}]`, the third is 404 with code `NOT_FOUND` and no `errors` property and does not contain "Секрет", and all four stored names are unchanged

#### Scenario: groups/R2-S5 Parallel renames to one name have one winner
- **GIVEN** a logged-in teacher A with the groups "One", "Two", "Three" and "Four"
- **WHEN** teacher A renames them at the same time to "Same", "same", "SAME" and "sAme"
- **THEN** exactly one response is 200, the other three are 409 with code `TITLE_TAKEN` and `errors` exactly `[{field: "name", code: "TITLE_TAKEN"}]`, none is a 500, and the three losing groups keep their names

#### Scenario: groups/R2-S6 Deleting a group keeps its members' courses, lessons and answers
- **GIVEN** a logged-in teacher A with the groups "Evening" and "Вечерняя", both with the member "Анна", who has an assigned course, an open lesson and a stored answer, and a teacher B with a group with a member
- **WHEN** teacher A deletes "Evening"
- **THEN** the response is 204 with an empty body; "Evening" and its memberships are not stored; "Анна" is still teacher A's student with the same course assignment, lesson access and answer; "Вечерняя" with its membership and teacher B's group and membership are unchanged

#### Scenario: groups/R2-S7 A deleted group frees its name and its slot
- **GIVEN** a logged-in teacher A with 50 groups, one of them "Вечерняя"
- **WHEN** teacher A deletes "Вечерняя", deletes the same id again, and then creates a group "Вечерняя"
- **THEN** the first response is 204, the second is 404 with code `NOT_FOUND` and no `errors` property, the create is 201 with a new id, and teacher A has 50 groups

#### Scenario: groups/R2-S8 Another teacher's, unknown and malformed ids are not found
- **GIVEN** a logged-in teacher A, and a teacher B with the group "Секрет" with a member
- **WHEN** teacher A renames to "New" and deletes teacher B's group, a group with an unknown id, the group "not-a-uuid" and a group with the blank encoded id `%20`; renames "not-a-uuid" with the name "" and with the body `{"name":`; and renames teacher B's group with the name ""
- **THEN** the first ten responses are 404 with code `NOT_FOUND` and no `errors` property, the last is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "name", code: "REQUIRED"}]`, no body contains "Секрет", and teacher B's group and membership are unchanged

#### Scenario: groups/R2-S9 Only active teachers rename and delete
- **GIVEN** a group "Beginners" of teacher A, a logged-in admin, a logged-in student, a logged-in teacher A whose account is then marked inactive directly in the database (so the group stays), a client with a CSRF cookie and no session, a client with neither session nor CSRF token, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client with the CSRF cookie each rename and delete the group and the group "not-a-uuid", and teacher B and the client with neither each rename and delete the group without a CSRF token, and teacher B then renames and deletes the group with the token
- **THEN** all of the admin's and the student's responses are 403 with code `FORBIDDEN`, all of the deactivated teacher's and the client's are 401 with code `UNAUTHENTICATED` (never 404), teacher B's and the last client's requests without a token are 403 with code `CSRF_INVALID`, teacher B's rename and delete with the token are 404 with code `NOT_FOUND`, and the group is still stored with the name "Beginners"

#### Scenario: groups/R2-S10 Deleting a group with courses and open lessons deletes its records
- **GIVEN** a logged-in teacher A with the groups "Evening" and "Вечерняя", both with the member "Анна" and both with the courses "English B1" and "Литература 9 класс" and an open lesson in each, and "Анна" assigned to both courses with both lessons open and a stored answer
- **WHEN** teacher A deletes "Evening"
- **THEN** the response is 204 with an empty body, no course or lesson record of "Evening" is stored, "Анна" keeps both assignments, both lesson accesses and the answer, and the course and lesson records of "Вечерняя" are unchanged

### Requirement: R3 A teacher manages the members of an own group
`PUT` and `DELETE /api/teacher/groups/{id}/students/{studentId}` SHALL add and remove an own student (204), at most 30 per group. A joiner gets the group's courses and open lessons (R6). Adding a member again is 204 and keeps the first time. A group or student not the caller's, unknown or malformed, or removing a non-member, is 404. Checks: R1's, then group, student, membership, limit (409 `GROUP_FULL`). Removing the student deletes the memberships; deactivating the teacher deletes the groups.

#### Scenario: groups/R3-S1 Add students to groups
- **GIVEN** a logged-in teacher A with the groups "Morning" and "Утро", neither with a course, the students "Anna" and "Борис", each with an assigned course and an open lesson, and the clock fixed
- **WHEN** teacher A adds "Anna" to "Morning", "Борис" to "Утро" with the broken body `{` and the query `?x=1`, and "Anna" to "Утро"
- **THEN** all responses are 204 with an empty body, exactly those three memberships are stored, owned by teacher A with the fixed time, and both students' course assignments and lesson access are unchanged

#### Scenario: groups/R3-S2 Adding a member again keeps the first time
- **GIVEN** a logged-in teacher A with a group whose member "Анна" was added at a time T, and the clock advanced by one hour
- **WHEN** teacher A adds "Анна" again
- **THEN** the response is 204, exactly one membership is stored, and its time is still T

#### Scenario: groups/R3-S3 Remove one membership
- **GIVEN** a logged-in teacher A with the groups "Morning" and "Утро", both with the members "Anna" and "Борис", and an own student "Вера" in no group
- **WHEN** teacher A removes "Anna" from "Morning", removes "Anna" from "Morning" again, and removes "Вера" from "Morning"
- **THEN** the first response is 204 with an empty body, the other two are 404 with code `NOT_FOUND` and no `errors` property, "Anna" is still in "Утро" and teacher A's student, "Борис" is in both groups, and both groups are stored

#### Scenario: groups/R3-S4 At most 30 members per group
- **GIVEN** a logged-in teacher A with the group "Full" with 30 members, one of them "Анна" added at a time T, a second group "Other" without members, an own student "Boris" in no group, and a student of teacher B
- **WHEN** teacher A adds to "Full" in turn "Boris", "Анна" and teacher B's student, adds "Boris" to "Other", removes "Анна" from "Full" and then adds "Boris" to "Full"
- **THEN** the responses are 409 with code `GROUP_FULL` and no `errors` property; 204; 404 `NOT_FOUND`; 204; 204; and 204; "Full" has exactly 30 members, "Boris" among them and "Анна" not, and the time of "Анна" was still T before the removal

#### Scenario: groups/R3-S5 Parallel adds respect the limit
- **GIVEN** a logged-in teacher A with a group with 29 members and 5 more own students
- **WHEN** teacher A adds the 5 students to the group at the same time
- **THEN** exactly one response is 204, the other four are 409 with code `GROUP_FULL`, none is a 500, and the group has exactly 30 members

#### Scenario: groups/R3-S6 Only own students join own groups
- **GIVEN** a logged-in teacher A with the group "Morning" and the student "Anna", a teacher B with the group "Секрет" and the student "Глеб", a student "Вера" with no teacher, and an admin
- **WHEN** teacher A adds to "Morning" the ids of "Глеб", "Вера", the admin, teacher B, teacher A, an unknown id, "not-a-uuid" and the blank encoded id `%20`, and adds "Anna" to "Секрет", to a group with an unknown id, to the group "not-a-uuid" and to a group with the blank encoded id `%20`
- **THEN** all twelve responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Секрет", "Глеб" or "Вера", and no membership is stored

#### Scenario: groups/R3-S7 Removing from a foreign group or a foreign student is not found
- **GIVEN** a logged-in teacher A with the group "Morning" with the member "Anna", and a teacher B with the group "Секрет" with the member "Глеб"
- **WHEN** teacher A removes "Глеб" from "Секрет", "Глеб" from "Morning", "Anna" from "Секрет", "Anna" from a group with an unknown id, from the group "not-a-uuid" and from a group with the blank encoded id `%20`, and an unknown id, "not-a-uuid" and the blank encoded id `%20` from "Morning"
- **THEN** all nine responses are 404 with code `NOT_FOUND` and no `errors` property, none contains "Секрет" or "Глеб", and both memberships are still stored

#### Scenario: groups/R3-S8 Only active teachers change members
- **GIVEN** a group of teacher A with the member "Anna", a second student "Борис" of teacher A, a logged-in admin, a logged-in student, a logged-in teacher A whose account is then marked inactive directly in the database (so the group and the membership stay), a client with a CSRF cookie and no session, a client with neither session nor CSRF token, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client with the CSRF cookie each add "Борис", remove "Anna", and add and remove the student "not-a-uuid" in the group "not-a-uuid", and teacher B and the client with neither each add "Борис" and remove "Anna" without a CSRF token, and teacher B then adds "Борис" and removes "Anna" with the token
- **THEN** all of the admin's and the student's responses are 403 with code `FORBIDDEN`, all of the deactivated teacher's and the client's are 401 with code `UNAUTHENTICATED` (never 404), teacher B's and the last client's requests without a token are 403 with code `CSRF_INVALID`, teacher B's add and removal with the token are 404 with code `NOT_FOUND`, and exactly the membership of "Anna" is stored

#### Scenario: groups/R3-S9 Removing a student ends the student's memberships
- **GIVEN** a logged-in teacher A with the groups "Morning" and "Утро", both with the members "Анна" and "Boris", and a teacher B with a group with a member
- **WHEN** teacher A removes the student "Анна", then registers "Анна" again with the same email
- **THEN** the removal is 204, no membership of "Анна" is stored, also after the registration, "Boris" is still in both groups, teacher B's membership is unchanged, and teacher A reads both groups with `memberCount` 1 and only "Boris"

#### Scenario: groups/R3-S10 Deactivating a teacher deletes the groups
- **GIVEN** teacher A with a password and the groups "Morning" and "Утро" with members, and a teacher B with the group "Morning" with a member
- **WHEN** the admin deactivates teacher A and reactivates teacher A, and teacher A then logs in, lists the groups and creates the group "Утро"
- **THEN** the deactivation is 204, no group or membership of teacher A is stored after it, teacher B's group and membership are unchanged, the list after the reactivation is empty, and the create is 201

#### Scenario: groups/R3-S11 Adds and removals racing the student's removal
- **GIVEN** a logged-in teacher A with 6 groups and the student "Анна", who is a member of 3 of them
- **WHEN** teacher A removes the student, adds the student to the 3 other groups and removes the student from the 3 groups she is in, all at the same time
- **THEN** the student's removal is 204, each other response is 204 or 404 `NOT_FOUND`, none is a 500, and no membership of "Анна" is stored

#### Scenario: groups/R3-S12 Creates and adds racing the teacher's deactivation
- **GIVEN** a logged-in teacher A with 3 groups without members and 3 students, and a logged-in admin
- **WHEN** the admin deactivates teacher A while teacher A creates 3 groups and adds one student to each of the 3 groups, all at the same time
- **THEN** the deactivation is 204, each create is 201 or 401, each add is 204, 401 or 404, none is a 500, and no group or membership of teacher A is stored

#### Scenario: groups/R3-S13 Adds and a rename racing the group's deletion
- **GIVEN** a logged-in teacher A with the group "Morning" and 4 students
- **WHEN** teacher A deletes the group, adds the 4 students to it and renames it to "Утро", all at the same time
- **THEN** the deletion is 204, each add is 204 or 404 `NOT_FOUND`, the rename is 200 or 404 `NOT_FOUND`, none is a 500, and neither the group nor any membership of it is stored

### Requirement: R4 A teacher assigns courses to a group
`PUT /api/teacher/groups/{groupId}/courses/{courseId}` SHALL record an own course for an own group and assign it to every member as course-assignment R1; `DELETE` removes only that record and the group's open lessons of the course; both 204. `GET .../courses` returns `[{courseId, title, assignedAt}]` by title, then id. A foreign, unknown or malformed id, or removing a course the group lacks, is 404 `NOT_FOUND`. Checks as course-assignment R1. A write stores all or nothing.

#### Scenario: groups/R4-S1 Assign an English course to a group, also to one without members
- **GIVEN** a logged-in teacher A with the course "English B1" with two lessons, the group "Morning" with the members "Anna" and "Boris", the group "Empty" without members, the group "Evening" whose only member is "Clara", and the clock fixed
- **WHEN** teacher A assigns the course to "Morning" with the body `{` and the query `?x=1&x=2`, and then to "Empty"
- **THEN** both responses are 204 with an empty body, "Morning" and "Empty" each have exactly one course record with the fixed time, "Anna" and "Boris" are each assigned to the course at that time, no other assignment is stored, none for "Clara", and no lesson access and no lesson record is stored

#### Scenario: groups/R4-S2 A repeated assignment keeps times and assigns an unassigned member again
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" with the lesson "Басни Крылова", and the group "Утро" with "Анна", assigned to the course at a time T0, and "Борис"
- **WHEN** teacher A assigns the course to the group at a time T, opens the lesson for the group, unassigns "Борис" one by one, and one hour later assigns the course to the group again
- **THEN** every response is 204, exactly one course record is stored and its time is T, the assignment time of "Анна" is T0, "Борис" is assigned again with the later time, the lesson is still recorded as open for the group and open for "Анна", and it is closed for "Борис"

#### Scenario: groups/R4-S3 Removing a course removes only the group's records of it
- **GIVEN** a logged-in teacher A with the courses "English B1" and "Литература 9 класс", both recorded with an open lesson for the groups "Morning" and "Утро", and the member "Anna" of "Morning" assigned to both with both lessons open and a stored answer in "English B1"
- **WHEN** teacher A removes "English B1" from "Morning", removes it again, assigns it to "Morning" again and lists its lessons for the group
- **THEN** the first response is 204 with an empty body and the second 404 with code `NOT_FOUND` and no `errors` property; after the first, "Morning" has no record of "English B1" or of its lesson, "Anna" keeps her assignments, accesses and answer, and the records of "Литература 9 класс" and of "Утро" are unchanged; after the new assignment every lesson of "English B1" is listed with `open` false

#### Scenario: groups/R4-S4 The courses of a group are listed by title with current titles
- **GIVEN** a logged-in teacher A with the group "Morning" holding the courses "Zebra", "alpha", "Beta", "яблоко", "Ёлки" and "арбуз", recorded in that order at known times, the group "Empty" without courses, and another course of teacher A not recorded
- **WHEN** teacher A lists the courses of "Morning", renames "Zebra" to "Gamma", lists them again, and lists the courses of "Empty"
- **THEN** the first list is 200 with exactly "alpha", "Beta", "Zebra", "арбуз", "Ёлки", "яблоко" in that order, each item with exactly `courseId`, `title` and `assignedAt` holding the stored values, the second has "alpha", "Beta", "Gamma" and then the same Cyrillic titles, and the list of "Empty" is 200 with an empty array

#### Scenario: groups/R4-S5 Another teacher's, unknown and malformed ids are not found
- **GIVEN** a logged-in teacher A with the group "Morning" with a member and the course "English B1", the group "Empty" without members, and a teacher B with the group "Секрет" with a member and the recorded course "Грамматика" and the group "Пусто" without members with the same course recorded
- **WHEN** teacher A sends `PUT`, `DELETE` and `GET` for teacher B's group, a group with an unknown id, the group "not-a-uuid" and the group `%20` (with the course "English B1" on the writes), `PUT` "English B1" on "Пусто", `DELETE` "Грамматика" from "Пусто", `PUT` and `DELETE` on "Empty" for the course "Грамматика", and `PUT` and `DELETE` on "Morning" for the course "Грамматика", a course with an unknown id, the course "not-a-uuid" and the course `%20`
- **THEN** every response is 404 with code `NOT_FOUND` and no `errors` property, none contains "Секрет", "Пусто" or "Грамматика", and no course record, assignment or lesson access is added or removed

#### Scenario: groups/R4-S6 Records go with the lesson, the course and the teacher's deactivation
- **GIVEN** teacher A with the group "Morning" holding the courses "English B1" (open lessons "Greetings" and "Food") and "Литература 9 класс" (open lesson "Басни Крылова"), and teacher B with a group holding a course with an open lesson
- **WHEN** teacher A deletes the lesson "Food", then deletes the course "English B1", and then the admin deactivates teacher A
- **THEN** all three responses are successful; after the first only the record of "Food" is gone, after the second only the records of "Литература 9 класс" and "Басни Крылова" remain for teacher A, and after the third teacher A has no course or lesson record; teacher B's records are unchanged throughout

#### Scenario: groups/R4-S7 Only active teachers use the courses of a group
- **GIVEN** a group of teacher A with a member and a recorded course, a second unrecorded course of teacher A, a logged-in admin, a logged-in student, a logged-in teacher A whose account is then marked inactive directly in the database, a client with a CSRF cookie and no session, a client with neither session nor CSRF token, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client with the CSRF cookie each assign the second course, remove the recorded one, list the courses, and do the same with the ids "not-a-uuid", teacher B and the client with neither each assign and remove without a CSRF token, and teacher B then assigns, removes and lists with the token
- **THEN** all of the admin's and the student's responses are 403 with code `FORBIDDEN`, all of the deactivated teacher's and the client's are 401 with code `UNAUTHENTICATED` (never 404), teacher B's and the last client's writes without a token are 403 with code `CSRF_INVALID`, teacher B's three requests with the token are 404 with code `NOT_FOUND`, and the records and assignments are unchanged

#### Scenario: groups/R4-S8 A failure at one member stores nothing
- **GIVEN** a logged-in teacher A with a course and a group with two members, and the database set to fail the assignment of the second member in id order
- **WHEN** teacher A assigns the course to the group
- **THEN** the response is 500, and no course record and no assignment is stored

#### Scenario: groups/R4-S9 Assigning waits for a student removal
- **GIVEN** a logged-in teacher A with a course and a group with the members "Анна" and "Boris", "Анна" first in id order, and teacher A's user row held locked by another transaction
- **WHEN** teacher A assigns the course to the group, the request is seen waiting, and "Анна" is removed from teacher A's students in the holding transaction, which commits
- **THEN** the response is 204, the course record is stored, "Boris" is assigned, and no assignment and no membership of "Анна" is stored

#### Scenario: groups/R4-S10 Removing a course waits for the course's deletion
- **GIVEN** a logged-in teacher A with a group holding the courses "English B1" and "Литература 9 класс", and teacher A's user row held locked by another transaction
- **WHEN** teacher A removes "English B1" from the group, the request is seen waiting, and the course "English B1" is deleted in the holding transaction, which commits
- **THEN** the response is 404 with code `NOT_FOUND`, no record of "English B1" is stored, and the record of "Литература 9 класс" stays

### Requirement: R5 A teacher opens and closes lessons for a group
`PUT` and `DELETE /api/teacher/groups/{groupId}/courses/{courseId}/lessons/{lessonId}/access` SHALL record or remove the lesson as open for the group and open or close it, as lesson-access R1, for every member assigned to the course; both 204. `GET .../courses/{courseId}/lessons` returns `[{id, title, position, open}]` by position, `open` being the group's record. A foreign, unknown or malformed id, a course not the group's or another course's lesson is 404. Checks as R4. All or nothing.

#### Scenario: groups/R5-S1 Open a lesson for every member, a repeat changes nothing
- **GIVEN** a logged-in teacher A with the course "English B1" with the lessons "Greetings" and "Food" recorded for the group "Morning", its members "Anna" and "Boris" assigned, "Greetings" open for "Anna" since a time T, the group "Empty" without members and the group "Evening" with the only member "Clara", both holding the course, "Clara" assigned to it, and the clock fixed later
- **WHEN** teacher A opens "Greetings" for "Morning", one hour later opens it again, and opens it for "Empty"
- **THEN** all three responses are 204 with an empty body, exactly one lesson record is stored for "Morning" and one for "Empty", none for "Evening", "Greetings" is open for "Anna" with `openedAt` T and for "Boris" with the time of the first call, "Food" is closed for both, and "Greetings" and "Food" are closed for "Clara"

#### Scenario: groups/R5-S2 Closing closes the lesson for every member and keeps their work
- **GIVEN** a logged-in teacher A with the Russian course "Литература 9 класс" with the lessons "Басни" and "Пушкин" recorded for the groups "Утро" and "Вечер"; "Анна" in "Утро", "Борис" in both, both assigned, "Басни" open for both with a stored answer and homework of "Анна" on the lesson, "Басни" recorded as open for both groups, and "Пушкин" opened for "Анна" one by one and recorded for no group; "Вера", a member of "Вечер" only, assigned, with "Басни" open; and the group "Пусто" without members holding the course with "Басни" recorded as open
- **WHEN** teacher A closes "Басни" and then "Пушкин" for "Утро", and closes "Басни" for "Пусто"
- **THEN** every response is 204, both lessons are closed for "Анна" and "Борис", "Утро" and "Пусто" have no lesson record, the record of "Басни" for "Вечер" stays, "Басни" stays open for "Вера", and the answer, the homework and the assignments are unchanged

#### Scenario: groups/R5-S3 Closing removes the member from a live session of the lesson
- **GIVEN** a logged-in teacher A with a lesson recorded as open for a group whose member is "Anna", a student "Борис" outside the group, and a live session on that lesson with both as participants
- **WHEN** teacher A closes the lesson for the group, and then both students read the student session and teacher A reads the current session
- **THEN** the close is 204, the read of "Anna" is 204, the read of "Борис" is 200, and teacher A's current session is 200 with `endedAt` null and the participant "Борис" only

#### Scenario: groups/R5-S4 A member without the course assignment is skipped until assigned again
- **GIVEN** a logged-in teacher A with a course recorded for a group with the members "Anna" and "Борис", and "Борис" unassigned from the course one by one
- **WHEN** teacher A opens a lesson of the course for the group, assigns "Борис" to the course one by one, opens the lesson for the group again, and then closes it
- **THEN** all four responses are 204, the status of the single-student assign (course-assignment R1); after the first open "Anna" has the lesson open, "Борис" has no assignment and no access, and the group's record is stored; after the second open the lesson is open for "Борис" too and the access time of "Anna" is unchanged; after the close neither has access and the group has no record

#### Scenario: groups/R5-S5 The lessons of a group's course are listed with the group's state
- **GIVEN** a logged-in teacher A with a course with the lessons "Greetings", "Food" and "Travel" recorded for a group, "Food" open for the group, and "Food" then closed for one member one by one
- **WHEN** teacher A lists the lessons for the group, adds the lesson "Москва" to the course, moves "Travel" to position 1, and lists them again
- **THEN** the first list is 200 with the three lessons at positions 1 to 3, each item with exactly `id`, `title`, `position` and `open`, `open` true for "Food" only; the second is in the new order with `open` true for "Food" only and false for "Москва"

#### Scenario: groups/R5-S6 Ids that do not belong are not found and change nothing
- **GIVEN** a logged-in teacher A with a group holding the course "English B1" (lesson "Greetings", open for the group and its member), the own course "Maths" (lesson "Algebra") not recorded for the group, the group "Empty" without members holding "English B1" with "Greetings" open for it, and a teacher B with the group "Секрет" with a member and the group "Пусто" without members, both holding the course "Грамматика" with the lesson "Глагол" open for the group
- **WHEN** teacher A sends `PUT`, `DELETE` and the list request with, in turn, teacher B's group, an unknown, "not-a-uuid" and `%20` group id, the courses "Maths" and "Грамматика", an unknown, "not-a-uuid" and `%20` course id, and `PUT` and `DELETE` with the lessons "Algebra" and "Глагол", an unknown, "not-a-uuid" and `%20` lesson id in "English B1"; on "Секрет" and "Пусто" all three requests use "Грамматика" and "Глагол", on the unknown and malformed group ids "English B1" and "Greetings"; and on "Empty" sends the three requests with "Maths" and "Algebra" and with "Грамматика" and "Глагол", and `PUT` and `DELETE` in "English B1" with "Algebra" and "Глагол"
- **THEN** every response is 404 with code `NOT_FOUND` and no `errors` property, none contains "Секрет", "Пусто", "Грамматика" or "Глагол", and every record and access is unchanged

#### Scenario: groups/R5-S7 Only active teachers use the lessons of a group
- **GIVEN** a group of teacher A with a member and a second group of teacher A without members, both holding a course with one lesson open for the group and one closed, a logged-in admin, a logged-in student, a logged-in teacher A whose account is then marked inactive directly in the database, a client with a CSRF cookie and no session, a client with neither session nor CSRF token, and a logged-in teacher B
- **WHEN** the admin, the student, teacher A and the client with the CSRF cookie each open the closed lesson, close the open one, list the lessons, and do the same with the ids "not-a-uuid", teacher B and the client with neither each open and close without a CSRF token, and teacher B then opens, closes and lists with the token, on the group with the member and on the group without members
- **THEN** all of the admin's and the student's responses are 403 with code `FORBIDDEN`, all of the deactivated teacher's and the client's are 401 with code `UNAUTHENTICATED` (never 404), teacher B's and the last client's writes without a token are 403 with code `CSRF_INVALID`, teacher B's three requests with the token on each group are 404 with code `NOT_FOUND`, and the records and access are unchanged

#### Scenario: groups/R5-S8 A failure at one member changes nothing
- **GIVEN** a logged-in teacher A with a group of two members holding a course with the lesson "Greetings" closed and the lesson "Food" open for the group and both members, and the database set to fail the change of the second member's access in id order
- **WHEN** teacher A opens "Greetings" for the group, and then closes "Food" for the group
- **THEN** both responses are 500, "Greetings" has no record and no access, and "Food" keeps its record and both accesses

#### Scenario: groups/R5-S9 Opening waits for a one-by-one unassign
- **GIVEN** a logged-in teacher A with a course recorded for a group with the members "Анна" and "Boris", "Анна" first in id order, and teacher A's user row held locked by another transaction
- **WHEN** teacher A opens a lesson for the group, the request is seen waiting, and the assignment of "Анна" is deleted in the holding transaction, which commits
- **THEN** the response is 204, the lesson record is stored, the lesson is open for "Boris", and no access of "Анна" is stored

#### Scenario: groups/R5-S10 Closing waits for the group's deletion
- **GIVEN** a logged-in teacher A with a lesson open for a group and both its members, and teacher A's user row held locked by another transaction
- **WHEN** teacher A closes the lesson for the group, the request is seen waiting, and the group is deleted in the holding transaction, which commits
- **THEN** the response is 404 with code `NOT_FOUND`, both members still have the lesson open, and no record of the group is stored

#### Scenario: groups/R5-S11 Closing one lesson keeps the group's other open lessons
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" with the lessons "Басни" and "Пушкин", both recorded as open for the group "Утро" and open for its member "Анна"
- **WHEN** teacher A closes "Басни" for "Утро" and then lists the lessons for the group
- **THEN** the close is 204, "Басни" has no record and is closed for "Анна", "Пушкин" keeps its record and "Анна" keeps her access to it, and the list has `open` true for "Пушкин" only

#### Scenario: groups/R5-S12 A course held only by another group of the teacher is not found
- **GIVEN** a logged-in teacher A with the group "Morning" holding the course "English B1", the group "Evening" holding the course "Maths" with the lesson "Algebra" open for it, and "Anna", a member of "Morning" only, assigned to both courses with "Algebra" open one by one
- **WHEN** teacher A sends `PUT`, `DELETE` and the list request for "Maths" and "Algebra" on "Morning"
- **THEN** every response is 404 with code `NOT_FOUND`, and the records of both groups and the access of "Anna" are unchanged

#### Scenario: groups/R5-S13 Closing skips a member unassigned from the course
- **GIVEN** a logged-in teacher A with a course recorded for the group "Утро" with the members "Анна" and "Борис", both assigned, a lesson of the course opened for the group, and "Борис" then unassigned from the course one by one and not assigned again
- **WHEN** teacher A closes the lesson for the group
- **THEN** the close is 204, the lesson is closed for "Анна", the group has no lesson record, and "Борис" still has no assignment and no access

### Requirement: R6 Group membership applies courses and lessons and takes nothing away
Adding a student to a group SHALL assign its courses and then open its open lessons, keeping existing times and closing nothing; adding a member again applies nothing. A student leaving the group keeps assignments, access and answers, and later group changes skip them. A join is stored whole or not at all. Group writes racing other writes give their normal answers or 401, never 500, and leave no orphan row. A student SHALL NOT read another member's answers or use the R4 and R5 endpoints (403).

#### Scenario: groups/R6-S1 A joiner gets the group's courses and open lessons only
- **GIVEN** a logged-in teacher A with a group holding "English B1" (lesson "Greetings" open for the group, "Food" and "Travel" closed), "Литература 9 класс" (lesson "Басни Крылова" open) and "Maths" (only the lesson "Algebra", closed), with the member "Борис", assigned only to "English B1" since a time T and with no access; another group "Вечер" of teacher A holding "English B1" with "Travel" open for it and "History" with the lesson "Rome" open for it; the student "Анна", already assigned to "English B1" at T with "Food" open since T and "Travel" not open; and the clock fixed later
- **WHEN** teacher A adds "Анна" to the group
- **THEN** the response is 204, "Анна" is assigned to "English B1" since T and to "Литература 9 класс" and "Maths" since the fixed time, "Greetings" and "Басни Крылова" are open for her since the fixed time, "Food" is still open since T, "Travel", "Algebra" and "Rome" are closed for her, she has no assignment to "History", and "Борис" still has only his assignment to "English B1" since T and no access

#### Scenario: groups/R6-S2 A repeated or refused add applies nothing
- **GIVEN** a logged-in teacher A with the group "Full" of 30 members holding a course with an open lesson, its member "Анна" unassigned from the course one by one, an own student "Boris" outside it, and a student of teacher B
- **WHEN** teacher A adds to "Full" in turn "Анна", "Boris" and teacher B's student
- **THEN** the responses are 204, 409 with code `GROUP_FULL` and 404 with code `NOT_FOUND`, and no assignment and no access is stored for any of the three

#### Scenario: groups/R6-S3 Leaving the group or the teacher
- **GIVEN** a logged-in teacher A with a group holding a course with the open lesson "Greetings" and the closed lesson "Food", and the members "Anna" and "Борис", both with "Greetings" open and a stored answer
- **WHEN** teacher A removes "Anna" from the group, then closes "Greetings" and opens "Food" for the group, removes "Борис" from their students, and assigns another course to the group
- **THEN** every response is 204, "Anna" keeps her assignment, "Greetings" open, "Food" closed, her answer and no assignment of the other course, "Борис" has no membership, assignment or access, and the group's course and lesson records are stored

#### Scenario: groups/R6-S4 A failure during a join stores nothing
- **GIVEN** a logged-in teacher A with a group holding a course with an open lesson, an own student "Анна" outside it, and the database set to fail the lesson access of "Анна"
- **WHEN** teacher A adds "Анна" to the group
- **THEN** the response is 500, and no membership, assignment or access of "Анна" is stored

#### Scenario: groups/R6-S5 A member sees nothing of another member
- **GIVEN** a group of teacher A holding a Russian course with a lesson with an item, open for the group, and the members "Анна" and "Boris" who both saved answers
- **WHEN** "Boris" reads the lesson and his own answers, reads the teacher's answers of "Анна" for the lesson, and sends each R4 and R5 request for the group, and teacher A then opens the lesson for the group
- **THEN** the lesson and the answers of "Boris" are 200 and contain neither the name, the id nor the answer of "Анна", every teacher request of "Boris" is 403 with code `FORBIDDEN`, nothing is changed, and teacher A's request is 204

#### Scenario: groups/R6-S6 A join waits for the deletion of one of the group's courses
- **GIVEN** a logged-in teacher A with a group holding "English B1" and "Литература 9 класс", each with an open lesson, an own student "Анна" outside it, and teacher A's user row held locked by another transaction
- **WHEN** teacher A adds "Анна" to the group, the request is seen waiting, and "English B1" is deleted in the holding transaction, which commits
- **THEN** the response is 204, "Анна" is a member, is assigned to "Литература 9 класс" with its open lesson, and has nothing of "English B1"

#### Scenario: groups/R6-S7 Parallel group calls, one-by-one calls and a student removal
- **GIVEN** a logged-in teacher A with a course with two lessons recorded for the groups "Morning" and "Утро", which share three members, and a further member "Анна" of both
- **WHEN** teacher A opens, closes and assigns for both groups in opposite order, adds and removes members, opens, closes and unassigns single students, and removes "Анна", all at the same time
- **THEN** the removal is 204, every other response is 204 or 404 `NOT_FOUND`, none is a 500, and no membership, assignment or access of "Анна" is stored

#### Scenario: groups/R6-S8 Group writes waiting for the teacher's deactivation
- **GIVEN** a logged-in teacher A with a group with the member "Анна", an own student "Boris" outside it, the group's course "English B1" with the lesson "Greetings" open for the group and "Food" closed, "Анна" assigned to "English B1" with only "Greetings" open for her, a course "Литература 9 класс" that is not the group's, and teacher A's user row held locked by another transaction
- **WHEN** teacher A assigns "Литература 9 класс" to the group, removes "English B1" from it, opens "Food", closes "Greetings" and adds "Boris", all five requests are seen waiting, and teacher A is marked inactive in the holding transaction, which commits
- **THEN** all five responses are 401 with code `UNAUTHENTICATED`, and every membership, assignment, access and group record is as before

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
