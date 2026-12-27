# student-enrolment Specification

## Purpose

Links students to teachers. A student has at most one teacher. A teacher registers new
students or students with no teacher and no password, sees only their own, can issue them
password reset links and can remove them; a teacher also has a join link, through which a
new visitor registers or a student with no teacher joins; a student sees their teacher;
deactivating a teacher releases their students; and admins see all assignments and can
find a student by email. Every new student has a native language from the language list,
which their teacher can change.

## Requirements

### Requirement: R1 Teacher registers a new student
A teacher SHALL register a student by name, email and time zone. A new email, or that of a student with no teacher and no password, gives a passwordless student assigned to the teacher. The 201 carries the link in `response` mode, and `id` and `mailedTo` in `smtp` mode (accounts R17), where it is mailed in the student's language (R13). Any other existing email MUST return 409 and change nothing. Throttled mail (mail R3) answers 429 and a refused address 422; nothing is stored.

#### Scenario: student-enrolment/R1-S1 New email creates and assigns a student
- **GIVEN** a logged-in teacher
- **WHEN** the teacher registers a student with a new email and the returned set-password link is used to set the password "new-password-1"
- **THEN** the response to registering is 201 with the student's id and a set-password link that starts with the configured base URL (`APP_BASE_URL`) and carries the token in the URL fragment, the student appears in the teacher's student list, and the student logs in with "new-password-1" and has the role student

#### Scenario: student-enrolment/R1-S2 Existing student is not assigned
- **GIVEN** a student without a password, assigned to teacher B, with an unused set-password link
- **WHEN** teacher A registers a student with that email and a different name and time zone
- **THEN** the response is 409 with code `STUDENT_EXISTS`, the student is not in teacher A's list, the student is still in teacher B's list, the student's name and time zone are unchanged, and the unused link still sets the password

#### Scenario: student-enrolment/R1-S3 Email of a teacher or admin is rejected
- **GIVEN** a teacher account with email "t@example.com" and an admin account with email "a@example.com"
- **WHEN** another teacher registers a student with each of these emails
- **THEN** both responses are 409 with code `EMAIL_TAKEN`, and nothing is assigned

#### Scenario: student-enrolment/R1-S4 Already assigned student is rejected
- **GIVEN** a student assigned to teacher A
- **WHEN** teacher A registers a student with that email again
- **THEN** the response is 409 with code `ALREADY_ENROLLED` and there is still exactly one assignment between them

#### Scenario: student-enrolment/R1-S5 Email case is ignored
- **GIVEN** a student with email "student@example.com", assigned to teacher B
- **WHEN** teacher A registers a student with email "STUDENT@example.com"
- **THEN** the response is 409 with code `STUDENT_EXISTS`, the student is not in teacher A's list, and no account is created

#### Scenario: student-enrolment/R1-S6 Invalid input is rejected
- **GIVEN** a logged-in teacher
- **WHEN** the teacher registers a student with a blank name, then with an invalid email, then with an unknown time zone
- **THEN** each response is 400 with code `VALIDATION_FAILED`, and no account is created

#### Scenario: student-enrolment/R1-S7 Email with invisible characters is rejected
- **GIVEN** a logged-in teacher and a student account with email "nina@example.com" and no teacher
- **WHEN** the teacher registers a student with email "nina @example.com", then with email " @example.com"
- **THEN** each response is 400 with code `VALIDATION_FAILED`, no account is created, and the student is not in the teacher's list

#### Scenario: student-enrolment/R1-S8 Field limits apply
- **GIVEN** a logged-in teacher
- **WHEN** the teacher registers a student with a name of 201 characters, an email of 321 characters, a blank email, a blank time zone, no time zone, and a name of only " "
- **THEN** each response is 400 with code `VALIDATION_FAILED`, and no account is created

#### Scenario: student-enrolment/R1-S9 Surrounding whitespace is ignored
- **GIVEN** a logged-in teacher A and a student with email "nina@example.com", assigned to teacher B
- **WHEN** teacher A registers a student with a 199-character name followed by two spaces and email " anna@example.com ", then with email " nina@example.com "
- **THEN** the first response is 201 and the account stores the name and email without the whitespace, and the second response is 409 with code `STUDENT_EXISTS`

#### Scenario: student-enrolment/R1-S10 Submitted values are stored
- **GIVEN** a logged-in teacher
- **WHEN** the teacher registers a student with name "Анна", email "anna@example.com" and time zone "Europe/Moscow"
- **THEN** the student's details return that name, email and time zone

#### Scenario: student-enrolment/R1-S11 Request without a CSRF token is rejected
- **GIVEN** a logged-in teacher
- **WHEN** the teacher registers a student without a CSRF token
- **THEN** the response is 403 with code `CSRF_INVALID`, and no account is created

#### Scenario: student-enrolment/R1-S12 Failed registration leaves nothing behind
- **GIVEN** a logged-in teacher and a failure while the set-password link is issued
- **WHEN** the teacher registers a student with a new email
- **THEN** the response is 500, and neither an account nor an assignment is created

#### Scenario: student-enrolment/R1-S13 Parallel requests create one account
- **GIVEN** two logged-in teachers
- **WHEN** both send several parallel requests to register the same new email
- **THEN** exactly one response is 201, all others are 409, and there is exactly one account, one assignment and one unused link

#### Scenario: student-enrolment/R1-S14 Student with no teacher and a password is not assigned
- **GIVEN** a student with no teacher, with email "anna@example.com", name "Анна", time zone "Europe/Moscow", the password "old-password-1" and an unused reset link issued by an admin
- **WHEN** teacher A registers a student with email " ANNA@example.com ", name "Anna" and time zone "Europe/Berlin"
- **THEN** the response is 409 with code `STUDENT_EXISTS` and no link, there is still exactly one account with that email, the student is not in teacher A's list, teacher A's request for the student's details returns 404, the student has no teacher, name "Анна" and time zone "Europe/Moscow", the student logs in with "old-password-1", and the admin's link then sets the password "admin-password-1"

#### Scenario: student-enrolment/R1-S15 Registering a student with no teacher and no password assigns them with a new link
- **GIVEN** a student without a password and with email "nina@example.com", assigned to teacher B, with an unused set-password link
- **WHEN** teacher B removes the student, teacher A then registers a student with email "Nina@Example.com", and the link returned to teacher A is used to set the password "new-password-1"
- **THEN** the response to registering is 201 with the student's id and a set-password link, there is still exactly one account with that email, the student is in teacher A's list, and the student logs in with "new-password-1"

#### Scenario: student-enrolment/R1-S16 Parallel requests assign a student with no teacher once
- **GIVEN** a student without a password and with no teacher, and two logged-in teachers
- **WHEN** both teachers send several parallel requests to register that student's email
- **THEN** exactly one response is 201, the other responses to the winning teacher are 409 with code `ALREADY_ENROLLED`, the responses to the other teacher are 409 with code `STUDENT_EXISTS`, and the student has exactly one assignment and one unused link

#### Scenario: student-enrolment/R1-S17 Failed assignment leaves nothing behind
- **GIVEN** a logged-in teacher, a student without a password and with no teacher, and a failure while the set-password link is issued
- **WHEN** the teacher registers a student with that email
- **THEN** the response is 500, and the student is not in the teacher's list

#### Scenario: student-enrolment/R1-S18 New link keeps an admin's unused link until one is used
- **GIVEN** a student without a password and with no teacher, with an unused reset link issued by an admin
- **WHEN** teacher A registers a student with that email, the admin's link is then used to set the password "admin-password-1", and the link returned to teacher A to set the password "new-password-1"
- **THEN** the response to registering is 201 with a set-password link, the admin's link response is 200, the teacher's link response is 410 with code `LINK_INVALID`, and the student logs in with "admin-password-1"

#### Scenario: student-enrolment/R1-S19 In smtp mode a new student gets the set-password link by mail only
- **GIVEN** `smtp` mode and a logged-in teacher
- **WHEN** the teacher registers a student with a new email "anna.r1s19@example.com", the worker runs due jobs, and the mailed link is used to set the password "new-password-1"
- **THEN** the response is 201 with exactly the properties `id` and `mailedTo` ("anna.r1s19@example.com"), one mail goes to that address with an English text and a link that starts with `APP_BASE_URL` followed by `/set-password#token=`, the password response is 200, the student is in the teacher's list, and the student logs in with "new-password-1"

#### Scenario: student-enrolment/R1-S20 In smtp mode a student with no teacher and no password is assigned and mailed a new link
- **GIVEN** `smtp` mode, a logged-in teacher A, and a student without a password, with no teacher, with the stored email "nina.r1s20@example.com" and the time zone "Europe/Moscow"
- **WHEN** teacher A registers a student with email "Nina.R1S20@Example.com", a different name and the time zone "Europe/Berlin", the worker runs due jobs, and the mailed link is used to set the password "new-password-1"
- **THEN** the response is 201 with exactly the properties `id` and `mailedTo` ("nina.r1s20@example.com", as stored), one mail goes to that address with an English text and a link that starts with `APP_BASE_URL` followed by `/set-password#token=`, there is still exactly one account with that email, the student keeps their name and time zone, the student is in teacher A's list, and the student logs in with "new-password-1"

#### Scenario: student-enrolment/R1-S21 In smtp mode the mailed link keeps an admin's unused link until one is used
- **GIVEN** `smtp` mode, a student without a password and with no teacher, with an unused reset link issued by an admin, and a logged-in teacher A
- **WHEN** teacher A registers a student with that email, the worker runs due jobs, the admin's link is used to set the password "admin-password-1", and the mailed link to set the password "new-password-1"
- **THEN** the response is 201 with `mailedTo`, the admin's link response is 200, the mailed link's response is 410 with code `LINK_INVALID`, and the student logs in with "admin-password-1"

#### Scenario: student-enrolment/R1-S22 A Russian-speaking student gets the Russian text
- **GIVEN** `smtp` mode and a logged-in teacher
- **WHEN** the teacher registers a student with the native language "ru" and a new email, then registers a student with the native language "en" and another new email, and the worker runs due jobs
- **THEN** both responses are 201 with `mailedTo`, the first mail's subject and body are in Russian and carry a set-password link, and the second mail is in English

#### Scenario: student-enrolment/R1-S23 Registering answers 409 with the same code and order in smtp mode and sends no mail
- **GIVEN** `smtp` mode, a logged-in teacher A, a teacher account and an admin account, a student assigned to teacher A, a student assigned to teacher B, and a student with no teacher and a password
- **WHEN** teacher A registers a student with each of these five emails in turn and the worker runs due jobs
- **THEN** the responses are 409 with codes `EMAIL_TAKEN` (twice), `ALREADY_ENROLLED`, `STUDENT_EXISTS` (twice), no response carries `mailedTo` or a link, nothing is assigned or created, and no mail is sent

#### Scenario: student-enrolment/R1-S24 A throttled address cannot be registered or assigned
- **GIVEN** `smtp` mode, a logged-in teacher A, an address that has already used its 5 mails of the hour (mail R3), and a student without a password and with no teacher, with an unused set-password link issued by an admin, whose address has also used its 5 mails
- **WHEN** teacher A registers a student with the first address and then with the student's address
- **THEN** both responses are 429 with code `RATE_LIMITED` and a `Retry-After` header, no account is created for the first address, the second student is not in teacher A's list and has no assignment, no new link is stored, the admin's link still sets the password, and no mail is sent

#### Scenario: student-enrolment/R1-S25 An address the mail queue cannot take stores nothing
- **GIVEN** `smtp` mode, a logged-in teacher A, and a student without a password and with no teacher, with the email `"c,d"@example.com`
- **WHEN** teacher A registers a student with the email `"a,b"@example.com`, then with `"c,d"@example.com`
- **THEN** both responses are 422 with code `EMAIL_NOT_DELIVERABLE`, no account is created for the first address, the second student is not in teacher A's list and has no assignment and no new link, and no `mail.send` job exists

#### Scenario: student-enrolment/R1-S26 A failure after the mail is queued rolls everything back
- **GIVEN** `smtp` mode, a logged-in teacher and a failure after the mail for the set-password link is queued
- **WHEN** the teacher registers a student with a new email and the worker runs due jobs
- **THEN** the response is 500, neither an account nor an assignment is created, no `mail.send` job exists for that address, and no mail is sent

#### Scenario: student-enrolment/R1-S27 Admins and students cannot register in smtp mode
- **GIVEN** `smtp` mode, a logged-in admin and a logged-in student
- **WHEN** each registers a student with a new email through the teacher endpoint and the worker runs due jobs
- **THEN** both responses are 403, no account is created, and no mail is sent

#### Scenario: student-enrolment/R1-S28 A deactivated teacher cannot register in smtp mode
- **GIVEN** `smtp` mode, a teacher with a session who is then deactivated, and a student without a password and with no teacher
- **WHEN** the teacher registers a student with a new email and then with the student's email, and the worker runs due jobs
- **THEN** both responses are 401 with code `UNAUTHENTICATED`, no account is created, the student is not assigned and has no new link, and no mail is sent

### Requirement: R2 Teacher sees only own students
`GET /api/teacher/students` SHALL return a page `{items, total}` (list-paging R1) of the teacher's students, by name (ignoring case, per alphabet) then `id`; `q` matches name or email. Items, details and `PATCH` answers have id, name, email, time zone, active, native language and `hasPassword`: `false` until a password is set, never the hash. Any teacher request about an id that is not their assigned student, even malformed, MUST return 404. Teacher endpoints SHALL be allowed only for teachers.

#### Scenario: student-enrolment/R2-S1 List shows only own students
- **GIVEN** teacher A with students S1 and S2, and teacher B with student S3
- **WHEN** teacher A lists students
- **THEN** `items` contain S1 and S2 only, ordered by name, and `total` is 2

#### Scenario: student-enrolment/R2-S2 Another teacher's student is not found
- **GIVEN** a student assigned only to teacher B
- **WHEN** teacher A requests that student's details, and then the details of an id with no account
- **THEN** both responses are 404 with code `NOT_FOUND`

#### Scenario: student-enrolment/R2-S3 Student cannot call teacher endpoints
- **GIVEN** a logged-in student
- **WHEN** the student calls the teacher endpoint that lists students
- **THEN** the response is 403

#### Scenario: student-enrolment/R2-S4 Teacher reads own student's details
- **GIVEN** a student assigned to teacher A
- **WHEN** teacher A requests that student's details
- **THEN** the response is 200 with the student's id, name, email and time zone

#### Scenario: student-enrolment/R2-S5 Admin cannot call teacher endpoints
- **GIVEN** a logged-in admin
- **WHEN** the admin calls the teacher endpoint that lists students
- **THEN** the response is 403

#### Scenario: student-enrolment/R2-S6 Malformed id is not found
- **GIVEN** a logged-in teacher
- **WHEN** the teacher requests the details of the id "not-a-uuid"
- **THEN** the response is 404 with code `NOT_FOUND`

#### Scenario: student-enrolment/R2-S7 Students and admins cannot register or read details
- **GIVEN** a logged-in student and a logged-in admin
- **WHEN** each registers a student and requests a student's details
- **THEN** all responses are 403, and no account is created

#### Scenario: student-enrolment/R2-S8 Teacher endpoints require a session
- **GIVEN** no session
- **WHEN** a client calls the teacher endpoints that list students and read details
- **THEN** both responses are 401 with code `UNAUTHENTICATED`

#### Scenario: student-enrolment/R2-S9 Name order ignores case and follows the alphabet
- **GIVEN** a teacher with students "Boris", "anna", "Ёлка", "Анна" and "яна"
- **WHEN** the teacher lists students
- **THEN** the order of `items` is "anna", "Boris", "Анна", "Ёлка", "яна"

#### Scenario: student-enrolment/R2-S10 A teacher searches their students by name or email
- **GIVEN** teacher A with the students "Анна Петрова" (anna@example.com), "Boris Smith" (petrov.b@example.com) and "Clara Jones" (clara@example.com)
- **WHEN** teacher A lists students with `q` "ПЕТР", and then with `q` "petrov.b@"
- **THEN** the first response is 200 with `items` "Анна Петрова" only and `total` 1, and the second is 200 with `items` "Boris Smith" only and `total` 1

#### Scenario: student-enrolment/R2-S11 Search and paging never return another teacher's students
- **GIVEN** teacher A with the students "Anna 1", "Anna 2" and "Anna 3", and teacher B with the students "Anna B" and "Анна"
- **WHEN** teacher A lists students with `q` "anna", `size` 2 and `page` 0, then `page` 1, and then with no `q`
- **THEN** the first two responses hold two and one items, all assigned to teacher A, with `total` 3, and the third has `total` 3, so no student of teacher B is returned or counted

#### Scenario: student-enrolment/R2-S12 Name order holds across pages
- **GIVEN** teacher A with the students "Boris", "anna", "Ёлка", "Анна" and "яна"
- **WHEN** teacher A lists students with `size` 2 and `page` 0, 1 and 2
- **THEN** the pages hold "anna" and "Boris", then "Анна" and "Ёлка", then "яна", with `total` 5 each time

#### Scenario: student-enrolment/R2-S13 The admin's list of one teacher's students is not paged
- **GIVEN** a logged-in admin and a teacher with 25 students
- **WHEN** the admin lists that teacher's students (R3)
- **THEN** the response is 200 with a JSON array of all 25 students in name order, not an object with `items` and `total`

#### Scenario: student-enrolment/R2-S14 A student registered by the teacher has no password
- **GIVEN** a teacher A who registers a student with a new email
- **WHEN** teacher A lists students, requests the student's details, and changes the student's native language
- **THEN** the list item, the details and the `PATCH` answer are 200 and each has `hasPassword` `false`, and the other fields are as before

#### Scenario: student-enrolment/R2-S15 The flag turns true when the student sets the password
- **GIVEN** a student registered by teacher A, with an unused link
- **WHEN** the link is used to set the password "student-pass-1", and teacher A then lists students, requests the details and changes the native language
- **THEN** the link response is 200 and the list item, the details and the `PATCH` answer each have `hasPassword` `true`

#### Scenario: student-enrolment/R2-S16 A passwordless student assigned through registration shows false
- **GIVEN** a student without a password and with no teacher (made by registering the student with teacher B and then removing the student, R4), and teacher A
- **WHEN** teacher A registers a student with that student's email (R1) and then lists students and requests the details
- **THEN** the registration response is 201, and the list item and the details have `hasPassword` `false`

#### Scenario: student-enrolment/R2-S22 A student with a password joining through a join link shows true
- **GIVEN** a student with a password and no teacher, and an active join link of teacher A
- **WHEN** the student uses the join link (R10) and teacher A then lists students and requests the student's details
- **THEN** the join response is 200 and the list item and the details have `hasPassword` `true`

#### Scenario: student-enrolment/R2-S17 A reset link does not clear the flag
- **GIVEN** a student with a password, assigned to teacher A
- **WHEN** teacher A requests a reset link for the student (R12) and then lists students and requests the details
- **THEN** the reset-link response is 201 and the list item and the details have `hasPassword` `true`, and after the link is used to set a new password the details still have `true`

#### Scenario: student-enrolment/R2-S18 A deactivated student shows the real value
- **GIVEN** teacher A with two students, one with a password and one without, both deactivated by `update users set active = false`
- **WHEN** teacher A lists students and requests each student's details
- **THEN** both items have `active` `false`, and `hasPassword` is `true` for the first and `false` for the second, in the list and in the details

#### Scenario: student-enrolment/R2-S19 No response carries the hash
- **GIVEN** a student with a password and a student without one, both assigned to teacher A
- **WHEN** teacher A lists students, requests each student's details and changes each student's native language
- **THEN** no response body has a `passwordHash` property, and no body contains the `password_hash` value the test reads from the database; each answer has `hasPassword` `true` for the student with a password and `false` for the other

#### Scenario: student-enrolment/R2-S20 Admin student endpoints have no flag
- **GIVEN** a student with a password and a student without one, both assigned to teacher A, and a logged-in admin
- **WHEN** the admin lists teacher A's students (R3), lists each student's teachers (R3) and looks each student up by email (R6)
- **THEN** all responses are 200 and none has a `hasPassword` property, and no teacher entry in the lists of teachers has it

#### Scenario: student-enrolment/R2-S21 Another teacher cannot read or change the flag
- **GIVEN** a student without a password assigned only to teacher A, and teacher B with another student who has a password
- **WHEN** teacher B lists students, requests the student's details and changes the student's native language
- **THEN** the list holds teacher B's student only, with its own `hasPassword` true, the details and the `PATCH` responses are 404 with code `NOT_FOUND`, and the 404 bodies have no `hasPassword` property

### Requirement: R3 Admin sees a teacher's students and a student's teacher
An admin SHALL be able to list the students assigned to any teacher, in name order as in R2,
and the teachers of any student, a list with at most one entry. Each entry has id, name,
email, time zone and active flag, and a student's or a teacher's entry also the native language (R15). An id that is not a teacher or a student, respectively,
including a malformed id, MUST return 404.

#### Scenario: student-enrolment/R3-S1 Admin lists a teacher's students
- **GIVEN** teacher A with students S1 and S2, and teacher B with student S3
- **WHEN** the admin lists teacher A's students
- **THEN** the response is 200 and the list contains S1 and S2 only, ordered by name

#### Scenario: student-enrolment/R3-S2 Id that is not a teacher is not found
- **GIVEN** a logged-in admin and a student account
- **WHEN** the admin lists the students of the student's id, and then of an id with no account
- **THEN** both responses are 404 with code `NOT_FOUND`

#### Scenario: student-enrolment/R3-S3 Admin lists a student's teacher
- **GIVEN** a student assigned to teacher A, and teacher C with another student
- **WHEN** the admin lists the student's teachers
- **THEN** the response is 200 and the list contains A only, with id, name, email, time zone, active flag and `nativeLanguage`

#### Scenario: student-enrolment/R3-S4 Id that is not a student is not found
- **GIVEN** a logged-in admin and a teacher account
- **WHEN** the admin lists the teachers of the teacher's id, and then of an id with no account
- **THEN** both responses are 404 with code `NOT_FOUND`

#### Scenario: student-enrolment/R3-S5 Malformed id is not found
- **GIVEN** a logged-in admin
- **WHEN** the admin lists the students of the id "not-a-uuid", and then the teachers of the id "not-a-uuid"
- **THEN** both responses are 404 with code `NOT_FOUND`

#### Scenario: student-enrolment/R3-S6 Teachers and students cannot call admin endpoints
- **GIVEN** teacher A, teacher B with a student, and a logged-in student
- **WHEN** teacher A and the student list teacher B's students and the student's teachers through the admin endpoints
- **THEN** all responses are 403

#### Scenario: student-enrolment/R3-S8 Admin list of students uses the same name order
- **GIVEN** a teacher with students "Boris", "anna", "Ёлка", "Анна" and "яна"
- **WHEN** the admin lists the teacher's students
- **THEN** the students are in the order "anna", "Boris", "Анна", "Ёлка", "яна"

#### Scenario: student-enrolment/R3-S9 Student with no teacher has an empty list
- **GIVEN** a logged-in admin and a student with no teacher
- **WHEN** the admin lists the student's teachers
- **THEN** the response is 200 with an empty list

### Requirement: R4 Teacher removes their student
A teacher SHALL be able to remove a student assigned to them. Removal deletes the assignment and keeps the student's account, which then has no teacher. It MUST also invalidate the student's unused link if this teacher issued it, whether a set-password link (R1) or a reset link (R12); a link an admin issued stays usable. Removal is atomic: if it fails, the assignment and the links stay as they were. An id that is not a student assigned to the teacher MUST return 404, as in R2.

#### Scenario: student-enrolment/R4-S1 Removed student disappears from the lists
- **GIVEN** a student with a password, assigned to teacher A
- **WHEN** teacher A removes the student
- **THEN** the response is 204, the student is not in teacher A's list, teacher A is not in the student's list of teachers, and the student can still log in

#### Scenario: student-enrolment/R4-S3 Removal keeps the account and invalidates the unused link
- **GIVEN** a student without a password, assigned to teacher A, with an unused set-password link issued by teacher A, and a logged-in admin
- **WHEN** teacher A removes the student, the link is then used to set the password "new-password-1", and the admin looks up the student's email
- **THEN** the removal response is 204, the link response is 410 with code `LINK_INVALID`, logging in with "new-password-1" returns 401, and the lookup response is 200

#### Scenario: student-enrolment/R4-S4 Another teacher's student is not found
- **GIVEN** a student without a password, assigned to teacher B, with an unused set-password link issued by teacher B
- **WHEN** teacher A removes that student, and then an id with no account
- **THEN** both responses are 404 with code `NOT_FOUND`, the student is still in teacher B's list, and the link still sets the password

#### Scenario: student-enrolment/R4-S5 Removing twice is not found
- **GIVEN** a student assigned to teacher A
- **WHEN** teacher A removes the student twice
- **THEN** the first response is 204 and the second is 404 with code `NOT_FOUND`

#### Scenario: student-enrolment/R4-S6 Malformed id is not found
- **GIVEN** a logged-in teacher
- **WHEN** the teacher removes the id "not-a-uuid"
- **THEN** the response is 404 with code `NOT_FOUND`

#### Scenario: student-enrolment/R4-S7 Removed student can join another teacher
- **GIVEN** a student with a password and a session, assigned to teacher A, and teacher B with a session and a join link
- **WHEN** teacher A removes the student, teacher B registers a student with that email, the student then joins through teacher B's link, and teacher A then registers a student with that email
- **THEN** the removal response is 204, teacher B's registration response is 409 with code `STUDENT_EXISTS`, the join response is 200, teacher A's response is 409 with code `STUDENT_EXISTS`, the student is in teacher B's list and not in teacher A's, teacher B's request for the student's details returns 200 and teacher A's returns 404, and teacher B is the only entry in the student's list of teachers

#### Scenario: student-enrolment/R4-S8 Students and admins cannot remove
- **GIVEN** a student assigned to teacher A, a logged-in student and a logged-in admin
- **WHEN** the logged-in student and the admin each remove that student through the teacher endpoint
- **THEN** both responses are 403, and the student is still in teacher A's list

#### Scenario: student-enrolment/R4-S9 Removing requires a session
- **GIVEN** a student assigned to teacher A and a client with a valid CSRF token and no session
- **WHEN** the client removes that student
- **THEN** the response is 401 with code `UNAUTHENTICATED`, and the student is still in teacher A's list

#### Scenario: student-enrolment/R4-S10 Request without a CSRF token is rejected
- **GIVEN** a student assigned to teacher A
- **WHEN** teacher A removes the student without a CSRF token
- **THEN** the response is 403 with code `CSRF_INVALID`, and the student is still in teacher A's list

#### Scenario: student-enrolment/R4-S11 Teacher's other students stay
- **GIVEN** teacher A with students S1 and S2
- **WHEN** teacher A removes S1
- **THEN** the response is 204, and teacher A's list contains S2 only

#### Scenario: student-enrolment/R4-S13 Removal keeps an admin's reset link
- **GIVEN** a student with a password, assigned to teacher A, with an unused reset link issued by an admin
- **WHEN** teacher A removes the student and the link is then used to set the password "new-password-1"
- **THEN** the removal response is 204, the link response is 200, and the student logs in with "new-password-1"

#### Scenario: student-enrolment/R4-S14 Removed student can join the same teacher again
- **GIVEN** a student with a password and a session, assigned to teacher A, and teacher A's join link
- **WHEN** teacher A removes the student and then registers a student with that email, and the student then joins through teacher A's link
- **THEN** the removal response is 204, the registration response is 409 with code `STUDENT_EXISTS`, the join response is 200, and the student is in teacher A's list

#### Scenario: student-enrolment/R4-S15 Removal invalidates the teacher's reset link
- **GIVEN** a student with the password "old-password-1", assigned to teacher A, with an unused reset link issued by teacher A
- **WHEN** teacher A removes the student and the link is then used to set the password "new-password-1"
- **THEN** the removal response is 204, the link response is 410 with code `LINK_INVALID`, logging in with "new-password-1" returns 401, and the student logs in with "old-password-1"

#### Scenario: student-enrolment/R4-S16 Removal keeps an admin's link that the teacher's newer link did not void
- **GIVEN** a student with a password, assigned to teacher A, with an unused reset link issued by an admin
- **WHEN** teacher A requests a reset link for the student and then removes the student, the teacher's link is then used to set the password "teacher-password-1", and the admin's link to set the password "admin-password-1"
- **THEN** the removal response is 204, the teacher's link response is 410 with code `LINK_INVALID`, the admin's link response is 200, and the student logs in with "admin-password-1"

#### Scenario: student-enrolment/R4-S17 A failed removal changes nothing
- **GIVEN** a student without a password, assigned to teacher A, with an unused set-password link issued by teacher A, and a database trigger that fails the update that voids this student's unused links (`one_time_tokens`) for this student only
- **WHEN** teacher A removes the student and the link is then used to set the password "new-password-1"
- **THEN** the removal response is 500, the student is still in teacher A's list, the link response is 200, and the student logs in with "new-password-1"

### Requirement: R5 Student sees their teacher
A student SHALL be able to list their teachers: a list with at most one entry, which holds
their teacher with id and name only. The student endpoint SHALL be allowed only for
students.

#### Scenario: student-enrolment/R5-S1 Student sees only their own teacher
- **GIVEN** a student assigned to teacher A, and teacher C with another student
- **WHEN** the student lists their teachers
- **THEN** the response is 200, the list contains A only, and the entry has only the fields id and name

#### Scenario: student-enrolment/R5-S2 Student without teachers gets an empty list
- **GIVEN** a logged-in student with no teachers
- **WHEN** the student lists their teachers
- **THEN** the response is 200 with an empty list

#### Scenario: student-enrolment/R5-S6 Teachers and admins cannot call the student endpoint
- **GIVEN** a logged-in teacher and a logged-in admin
- **WHEN** each calls the student endpoint that lists teachers
- **THEN** both responses are 403

#### Scenario: student-enrolment/R5-S7 Student endpoint requires a session
- **GIVEN** no session
- **WHEN** a client calls the student endpoint that lists teachers
- **THEN** the response is 401 with code `UNAUTHENTICATED`

### Requirement: R6 Admin finds a student by email
An admin SHALL be able to find a student account by email, using the same email rule as
R1, and get the student's id, name, email, time zone, active flag and native language (R15). An email with no
student account MUST return 404.

#### Scenario: student-enrolment/R6-S1 Admin finds a student
- **GIVEN** a logged-in admin and a student account with email "student@example.com"
- **WHEN** the admin looks up "student@example.com"
- **THEN** the response is 200 with the student's id, name, email, time zone and active flag

#### Scenario: student-enrolment/R6-S2 Removed student without a password can be recovered
- **GIVEN** a logged-in admin and a student without a password, assigned only to teacher A, with an unused set-password link
- **WHEN** teacher A removes the student, the admin looks up the student's email and issues a reset link for the returned id, and that link is used to set the password "new-password-1"
- **THEN** the removal response is 204, the lookup response is 200, and the student logs in with "new-password-1"

#### Scenario: student-enrolment/R6-S3 Email case and surrounding whitespace are ignored
- **GIVEN** a logged-in admin and a student account with email "student@example.com"
- **WHEN** the admin looks up " STUDENT@example.com "
- **THEN** the response is 200 with that student's id

#### Scenario: student-enrolment/R6-S4 Email without a student account is not found
- **GIVEN** a logged-in admin and a teacher account
- **WHEN** the admin looks up an email with no account, the teacher's email, and the admin's own email
- **THEN** each response is 404 with code `NOT_FOUND`

#### Scenario: student-enrolment/R6-S5 Invalid email is rejected
- **GIVEN** a logged-in admin
- **WHEN** the admin looks up a blank email, then a malformed email, then sends no email
- **THEN** each response is 400 with code `VALIDATION_FAILED`

#### Scenario: student-enrolment/R6-S6 Teachers and students cannot look up
- **GIVEN** a student account, a logged-in teacher and a logged-in student
- **WHEN** the teacher and the student each look up that student's email
- **THEN** both responses are 403

#### Scenario: student-enrolment/R6-S7 Lookup requires a session
- **GIVEN** a client with a valid CSRF token and no session
- **WHEN** the client looks up an email
- **THEN** the response is 401 with code `UNAUTHENTICATED`

#### Scenario: student-enrolment/R6-S8 Request without a CSRF token is rejected
- **GIVEN** a logged-in admin
- **WHEN** the admin looks up an email without a CSRF token
- **THEN** the response is 403 with code `CSRF_INVALID`

### Requirement: R7 Deactivating a teacher releases their students
Deactivating a teacher SHALL remove all of that teacher's assignments in the same
transaction, as if the teacher removed each student (R4): each account stays, has no
teacher, can join or be registered again as in R4, and its unused link is invalidated if
that teacher issued it; a link an admin issued stays usable.
Reactivating the teacher SHALL NOT restore the assignments.

#### Scenario: student-enrolment/R7-S1 Deactivation releases every student
- **GIVEN** teacher A with a student S1 who has a password and a student S2 without a password with an unused set-password link issued by teacher A, and teacher B with a student S3 without a password with an unused set-password link issued by teacher B
- **WHEN** the admin deactivates teacher A, the link of S2 is then used to set the password "new-password-1", and the link of S3 to set the password "new-password-3"
- **THEN** the deactivation response is 204, the admin's list of teacher A's students is empty, S1's list of teachers is empty, S1 can still log in, the response for S2's link is 410 with code `LINK_INVALID`, S3 is still in teacher B's list, and S3 logs in with "new-password-3"

#### Scenario: student-enrolment/R7-S2 Released student can join another teacher
- **GIVEN** teacher A with a student who has a password and a session, and teacher B with a session and a join link
- **WHEN** the admin deactivates teacher A, teacher B then registers a student with that email, and the student then joins through teacher B's link
- **THEN** the registration response is 409 with code `STUDENT_EXISTS`, the join response is 200, the student is in teacher B's list, and teacher B is the only entry in the student's list of teachers

#### Scenario: student-enrolment/R7-S3 Reactivation does not restore students
- **GIVEN** teacher A with a password and a student
- **WHEN** the admin deactivates and then reactivates teacher A
- **THEN** the admin's list of teacher A's students is empty, and the student's list of teachers is empty

#### Scenario: student-enrolment/R7-S4 Failed release keeps the teacher active
- **GIVEN** teacher A with a password and a student, and a failure while the students are released
- **WHEN** the admin deactivates teacher A
- **THEN** the response is 500, teacher A can log in, and the student is still in teacher A's list

#### Scenario: student-enrolment/R7-S5 Release keeps an admin's reset link
- **GIVEN** teacher A with a student who has a password and an unused reset link issued by an admin
- **WHEN** the admin deactivates teacher A and the link is then used to set the password "new-password-1"
- **THEN** the deactivation response is 204, the link response is 200, and the student logs in with "new-password-1"

#### Scenario: student-enrolment/R7-S6 Teacher without students and repeated deactivation
- **GIVEN** teacher A with no students, and teacher B with a student
- **WHEN** the admin deactivates teacher A twice
- **THEN** both responses are 204, and the student is still in teacher B's list

#### Scenario: student-enrolment/R7-S7 Release invalidates the teacher's reset link
- **GIVEN** teacher A with a student who has the password "old-password-1" and an unused reset link issued by teacher A
- **WHEN** the admin deactivates teacher A and the link is then used to set the password "new-password-1"
- **THEN** the deactivation response is 204, the link response is 410 with code `LINK_INVALID`, logging in with "new-password-1" returns 401, and the student logs in with "old-password-1"

#### Scenario: student-enrolment/R7-S8 Release voids only the teacher's links for the teacher's students
- **GIVEN** teacher A with the students S1 and S2 without a password, each with an unused set-password link issued by teacher A, a student U who is not teacher A's student with an unused set-password link issued by teacher A, an unused reset link for S1 issued by an admin, and teacher B with a student S3 without a password with an unused set-password link issued by teacher B
- **WHEN** the admin deactivates teacher A, and every link is then used to set a password
- **THEN** the deactivation response is 204, the responses for the links teacher A issued for S1 and S2 are 410 with code `LINK_INVALID`, and the responses for U's link, the admin's link for S1 and S3's link are 200

### Requirement: R8 Teacher manages their join link
A teacher SHALL have at most one join link and SHALL be able to view it (with its expiry),
generate a new one, which replaces the old, and disable it. Viewing SHALL NOT create a link.
A link SHALL work for 7 days unless replaced or disabled first; an expired link is shown as
no link. Deactivating a teacher SHALL disable their link for good. Only teachers may call
these endpoints, each for their own link.

#### Scenario: student-enrolment/R8-S1 Teacher generates and views the link
- **GIVEN** a logged-in teacher with no join link
- **WHEN** the teacher views the link, generates one, and views it again
- **THEN** the first view is 200 with no link, generating is 200 with a link that starts with the configured base URL (`APP_BASE_URL`) and carries the token in the URL fragment, and the second view returns the same link

#### Scenario: student-enrolment/R8-S2 Generating again replaces the link
- **GIVEN** a teacher with a join link L1
- **WHEN** the teacher generates a new link L2, and the preview is requested for L1 and for L2
- **THEN** L2 differs from L1, the view returns L2, the preview of L1 is 410 with code `LINK_INVALID`, and the preview of L2 is 200

#### Scenario: student-enrolment/R8-S3 Disabled link stops working
- **GIVEN** a teacher with a join link L1
- **WHEN** the teacher disables the link twice, views it, requests the preview of L1, and then generates a new link L2
- **THEN** both disable responses are 204, the view is 200 with no link, the preview of L1 is 410 with code `LINK_INVALID`, and the preview of L2 is 200

#### Scenario: student-enrolment/R8-S4 Each teacher has their own link
- **GIVEN** teachers A and B, each with a join link
- **WHEN** each teacher views their link, and a visitor joins through teacher B's link and uses the verification link (accounts R21)
- **THEN** the two links differ, and the new student is in teacher B's list and not in teacher A's

#### Scenario: student-enrolment/R8-S5 Deactivation disables the link for good
- **GIVEN** teacher A with a password and a join link L1
- **WHEN** the admin deactivates teacher A, the preview of L1 is requested, the admin reactivates teacher A, teacher A logs in and views the link, and the preview of L1 is requested again
- **THEN** both previews are 410 with code `LINK_INVALID`, and the view is 200 with no link

#### Scenario: student-enrolment/R8-S6 Students and admins cannot manage links
- **GIVEN** a logged-in student and a logged-in admin
- **WHEN** each views, generates and disables a join link through the teacher endpoints
- **THEN** all responses are 403, no link is created, and a logged-in teacher's view of their link is then 200

#### Scenario: student-enrolment/R8-S7 Link endpoints require a session
- **GIVEN** a client with a valid CSRF token and no session
- **WHEN** the client views, generates and disables a join link
- **THEN** all responses are 401 with code `UNAUTHENTICATED`, and a logged-in teacher's view of their link is then 200

#### Scenario: student-enrolment/R8-S8 Request without a CSRF token is rejected
- **GIVEN** a teacher with a join link L1
- **WHEN** the teacher generates a link without a CSRF token, then disables the link without a CSRF token
- **THEN** both responses are 403 with code `CSRF_INVALID`, the view still returns L1, and the preview of L1 is 200

#### Scenario: student-enrolment/R8-S9 Failed deactivation keeps the link
- **GIVEN** teacher A with a password, a student and a join link L1, and a failure while the students are released
- **WHEN** the admin deactivates teacher A, and the preview of L1 is requested
- **THEN** the deactivation response is 500, the preview of L1 is 200, and the student is still in teacher A's list

#### Scenario: student-enrolment/R8-S10 Link expires after 7 days
- **GIVEN** a logged-in teacher A, a logged-in student with no teacher, and a client with no session
- **WHEN** teacher A generates a link L1, 7 days less one minute pass, the client requests the preview of L1, one more minute passes, the client requests the preview of L1 and joins through it with a new email, the student joins through L1, teacher A views the link, and teacher A then generates a link L2
- **THEN** the generate response carries an expiry 7 days after it was generated, the first preview is 200, the second preview and both joins are 410 with code `LINK_INVALID`, no account is created, the student still has no teacher, the view is 200 with no link, and the preview of L2 is 200 with an expiry 7 days after L2 was generated in the generate response

### Requirement: R9 Visitor joins through a join link
Without a session a client SHALL be able to preview an active join link (the teacher's name) and register with name, email, time zone, native language (R13), password. The join creates no account or session: 202 `{mailedTo}` (accounts R21). It mails fixed text in `en` or `ru` (native `ru`) with `APP_BASE_URL/verify-email#token=`; `response` mode returns `verifyLink`. Refusal order: teacher or admin 403, input 400, link 410, taken email 409, then (`smtp` only) 422, mail 429. All change nothing.

#### Scenario: student-enrolment/R9-S1 Visitor registers and is assigned
- **GIVEN** teacher A with a join link, and a client with a CSRF cookie and no session
- **WHEN** the client joins through the link with a new email and the password "new-password-1"
- **THEN** the response is 202 with `mailedTo` equal to the email, no session is started, no account with that email exists, teacher A's list is empty, logging in with that email and password returns 401, and one pending registration exists for the email, expiring 7 days after the join

#### Scenario: student-enrolment/R9-S2 Preview shows the teacher's name
- **GIVEN** teacher A with the name "Мария" and a join link, and a client with no session
- **WHEN** the client requests the preview of the link
- **THEN** the response is 200 with the teacher's name "Мария" and no other details of the teacher

#### Scenario: student-enrolment/R9-S3 Invalid links get one answer
- **GIVEN** a link with an unknown token, a link replaced by a newer one, a disabled link, and the link of a teacher who was then deactivated
- **WHEN** a client with no session requests the preview of each and joins through each with a new email
- **THEN** every response is 410 with code `LINK_INVALID`, all preview responses have the same body and all join responses have the same body, and no account is created

#### Scenario: student-enrolment/R9-S4 Link is checked before the email
- **GIVEN** a student account with email "anna@example.com" and an unknown link token
- **WHEN** a client with no session joins through the unknown link with email "anna@example.com"
- **THEN** the response is 410 with code `LINK_INVALID`

#### Scenario: student-enrolment/R9-S5 Email that has an account is rejected
- **GIVEN** teacher A with a join link, a student with email "anna@example.com" and no teacher, a teacher with email "t@example.com", and an admin with email "a@example.com"
- **WHEN** a client with no session joins through the link with emails " ANNA@example.com ", "t@example.com" and "a@example.com"
- **THEN** each response is 409 with code `EMAIL_TAKEN`, no account is created, nothing is assigned to teacher A, and the student still has no teacher and keeps their name, time zone and password

#### Scenario: student-enrolment/R9-S6 Invalid input is rejected
- **GIVEN** teacher A with a join link
- **WHEN** a client with no session joins through the link with a blank name, an invalid email, an unknown time zone, no time zone, a name of 201 characters, an email of 321 characters, a password of 7 characters, a password of 73 bytes, a blank token, and a token of 65 characters
- **THEN** each response is 400 with code `VALIDATION_FAILED`, and no account is created

#### Scenario: student-enrolment/R9-S7 Submitted values are stored
- **GIVEN** teacher A with a join link
- **WHEN** a client with no session joins through the link with name " Анна ", email " Anna@Example.com " and time zone "Europe/Moscow", and uses the verification link
- **THEN** the join response is 202 with `mailedTo` "Anna@Example.com", and teacher A's request for the student's details returns the name "Анна", the email "Anna@Example.com" and the time zone "Europe/Moscow"

#### Scenario: student-enrolment/R9-S8 Request without a CSRF token is rejected
- **GIVEN** teacher A with a join link and a client with no session
- **WHEN** the client requests the preview and joins through the link with a new email, both without a CSRF token, and then joins again with the token
- **THEN** the first two responses are 403 with code `CSRF_INVALID`, the join with the token is 202, no account exists, and exactly one pending registration exists for the email

#### Scenario: student-enrolment/R9-S9 Failed join leaves nothing behind
- **GIVEN** `smtp` mode, teacher A with a join link and a failure after the verification mail is queued
- **WHEN** a client with no session joins through the link with a new email, and the worker runs due jobs
- **THEN** the response is 500, no pending registration, account or `mail.send` job exists for the email, no session is started, no mail is sent, and teacher A's list is empty

#### Scenario: student-enrolment/R9-S10 Parallel joins create one account
- **GIVEN** teachers A and B, each with a join link
- **WHEN** clients send several parallel join requests with the same new email through both links, and then every returned verification link is used
- **THEN** every join response is 202 and after them exactly one pending registration exists; then exactly one verification response is 201 and the others are 410 with code `LINK_INVALID`, and there is exactly one account with that email and one assignment

#### Scenario: student-enrolment/R9-S11 Teachers and admins cannot join
- **GIVEN** teacher A with a join link, a logged-in teacher B and a logged-in admin
- **WHEN** teacher B and the admin each request the preview and join through the link, with and without a new email
- **THEN** all responses are 403, no account is created, and teacher A's list is empty

#### Scenario: student-enrolment/R9-S12 Checks run in a fixed order
- **GIVEN** a logged-in teacher, a student account with email "anna@example.com", and an unknown link token
- **WHEN** the teacher joins through the unknown link with an invalid email, and a client with no session joins through the unknown link with an invalid email, then with email "anna@example.com"
- **THEN** the teacher's response is 403, the second response is 400 with code `VALIDATION_FAILED`, and the third is 410 with code `LINK_INVALID`

#### Scenario: student-enrolment/R9-S13 A throttled address keeps its older registration
- **GIVEN** `smtp` mode and teachers A and B with join links
- **WHEN** an email joins through teacher A's link 5 times, so it uses its 5 mails of the hour (mail R3), then joins through teacher B's link with another name, the worker runs due jobs, and the newest mailed token is used
- **THEN** the first five joins are 202, the sixth is 429 with code `RATE_LIMITED` and a `Retry-After` header and queues no mail, the verification is 201, and the student has the name of the first five joins and is in teacher A's list, not teacher B's

#### Scenario: student-enrolment/R9-S14 An address the mail queue cannot take stores nothing
- **GIVEN** `smtp` mode, teacher A with a join link, and a student account with the email `"c,d"@example.com`
- **WHEN** a client with no session joins with `"a,b"@example.com`, and then with `"c,d"@example.com`
- **THEN** the first response is 422 with code `EMAIL_NOT_DELIVERABLE`, the second is 409 with code `EMAIL_TAKEN`, and no pending registration and no `mail.send` job exists

#### Scenario: student-enrolment/R9-S15 In smtp mode the verification link is mailed, in the chosen language
- **GIVEN** `smtp` mode and teacher A with a join link
- **WHEN** a client with no session joins with the native language "en", a new email and the name "Visit http://evil.example", another joins with "ru", another new email and the same name, the worker runs due jobs, and the first mailed link's token is used
- **THEN** both join responses are 202 with exactly the property `mailedTo`, the first mail's subject and body are in English and the second's in Russian, each carries a link that starts with `APP_BASE_URL` followed by `/verify-email#token=`, and the verification response is 201
- **AND** each mail says that opening the link creates the account and to ignore the mail if the reader did not ask for it, and neither its subject nor its body contains the submitted name or "evil.example"

#### Scenario: student-enrolment/R9-S16 In response mode the answer carries the link and nothing is mailed
- **GIVEN** `response` mode and teacher A with a join link
- **WHEN** a client with no session joins 6 times with the same new email, and the worker runs due jobs
- **THEN** every response is 202 with exactly `mailedTo` and `verifyLink`, each `verifyLink` starts with `APP_BASE_URL` followed by `/verify-email#token=`, no `mail.send` job exists and no mail is sent
- **AND** no log line written by the requests contains a returned token or link, the password or the email address

#### Scenario: student-enrolment/R9-S17 In smtp mode a refused join stores and queues nothing
- **GIVEN** `smtp` mode, teacher A with a join link, a logged-in teacher B, a student account with email "anna@example.com" whose address has already used its 5 mails of the hour (mail R3), and a client with no session
- **WHEN** teacher B joins through the link with a new email, and the client joins without a CSRF token, then with an invalid email, then through an unknown link token, and then with "anna@example.com"
- **THEN** the responses are 403, 403 with code `CSRF_INVALID`, 400 with code `VALIDATION_FAILED`, 410 with code `LINK_INVALID` and 409 with code `EMAIL_TAKEN`, no pending registration exists, and these requests queue no `mail.send` job

### Requirement: R10 Student with no teacher joins through a join link
A logged-in student with no teacher SHALL be assigned to the teacher of an active join
link they use. The student keeps their name, email, time zone, native language and password; any other
fields in the request are ignored. A student who already has a teacher MUST get 409 and
change nothing: `ALREADY_ENROLLED` when it is the link's teacher, `STUDENT_EXISTS`
otherwise. An invalid link MUST get 410 with code `LINK_INVALID` and change nothing.

#### Scenario: student-enrolment/R10-S1 Student with no teacher is assigned
- **GIVEN** teacher A with a join link, and a logged-in student with no teacher, name "Анна", time zone "Europe/Moscow" and password "old-password-1"
- **WHEN** the student joins through the link, sending also the name "Anna" and the email "other@example.com"
- **THEN** the response is 200, the student is in teacher A's list with the name "Анна", the email and time zone are unchanged, teacher A is in the student's list of teachers, no account is created, and the student logs in with "old-password-1"

#### Scenario: student-enrolment/R10-S2 Student of another teacher is rejected
- **GIVEN** teacher A with a join link, and a logged-in student assigned to teacher B
- **WHEN** the student joins through teacher A's link
- **THEN** the response is 409 with code `STUDENT_EXISTS`, the student is still in teacher B's list, and teacher A's list is empty

#### Scenario: student-enrolment/R10-S3 Student of the same teacher is rejected
- **GIVEN** teacher A with a join link, and a logged-in student assigned to teacher A
- **WHEN** the student joins through the link
- **THEN** the response is 409 with code `ALREADY_ENROLLED`, and there is still exactly one assignment between them

#### Scenario: student-enrolment/R10-S4 Removed student can join again
- **GIVEN** teacher A with a join link, and a logged-in student assigned to teacher A
- **WHEN** teacher A removes the student, and the student then joins through the link
- **THEN** the join response is 200, and the student is in teacher A's list

#### Scenario: student-enrolment/R10-S5 Parallel joins assign the student once
- **GIVEN** teachers A and B, each with a join link, and a logged-in student with no teacher
- **WHEN** the student sends several parallel join requests through both links
- **THEN** exactly one response is 200, the other responses through the winning teacher's link are 409 with code `ALREADY_ENROLLED`, those through the other link are 409 with code `STUDENT_EXISTS`, and the student has exactly one teacher

#### Scenario: student-enrolment/R10-S6 Invalid link changes nothing
- **GIVEN** teacher A whose join link was disabled, teacher B with a join link who was then deactivated, and a logged-in student with no teacher
- **WHEN** the student joins through teacher A's disabled link and through teacher B's link
- **THEN** both responses are 410 with code `LINK_INVALID`, and the student still has no teacher

### Requirement: R11 Join endpoints are rate limited
The join-link preview and join endpoints SHALL be limited per client IP key (accounts R14), each with its own limit per window; over it: 429 `RATE_LIMITED` with `Retry-After`, changing nothing. Rejected requests count. A new key that finds the key store full drops expired windows first, then below-limit ones (lowest count, then oldest start), never one at or over its limit; if none can be dropped, it gets 429 with `Retry-After`.

#### Scenario: student-enrolment/R11-S1 Request over the limit is rejected
- **GIVEN** a join limit of 2 requests per 10 minutes, and teacher A with a join link
- **WHEN** a client from one IP joins through the link with an unknown token twice, and then with a new email
- **THEN** the first two responses are 410, the third is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600, and no account is created and no pending registration is stored

#### Scenario: student-enrolment/R11-S2 Limit is per IP and per endpoint
- **GIVEN** a join limit of 2 and a preview limit of 2 requests per 10 minutes, teacher A with a join link, and a client from IP 1 that has used up the join limit
- **WHEN** a client from IP 2 joins through the link with a new email, and the client from IP 1 requests the preview and logs in as an existing teacher
- **THEN** the join from IP 2 is 202, the preview from IP 1 is 200, and the login from IP 1 is 200

#### Scenario: student-enrolment/R11-S3 Limit resets after the window
- **GIVEN** a preview limit of 2 requests per 10 minutes, teacher A with a join link, and a client that has used up the preview limit
- **WHEN** 10 minutes pass and the client requests the preview again
- **THEN** the response is 200

#### Scenario: student-enrolment/R11-S4 Encoded path is limited too
- **GIVEN** a join limit of 2 requests per 10 minutes, teacher A with a join link, and a client from one IP that has used up the join limit
- **WHEN** the client joins through the link with a new email, sending the request to the join path with one letter percent-encoded (`/api/join-links/joi%6E`)
- **THEN** the response is 429 with code `RATE_LIMITED`, and no account is created and no pending registration is stored

#### Scenario: student-enrolment/R11-S5 An IPv6 client is limited by its /64 prefix
- **GIVEN** a join limit of 2 requests per 10 minutes, and teacher A with a join link
- **WHEN** a client joins through the link with an unknown token twice from one IPv6 address, then from another address in the same /64, and then from an address in a different /64
- **THEN** the first two responses are 410, the third is 429 with code `RATE_LIMITED`, and the fourth is 410

#### Scenario: student-enrolment/R11-S6 A full key store drops a below-limit key for a new key and keeps the key at its limit blocked
- **GIVEN** `max-keys` set to 2, a preview limit of 2 requests per 10 minutes, teacher A with a join link, a client from IP 1 that has made two previews (at its limit), and a client from IP 2 that has made one
- **WHEN** a client from IP 3 requests the preview, and the client from IP 1 requests it again
- **THEN** the preview from IP 3 is 200, and the preview from IP 1 is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600

#### Scenario: student-enrolment/R11-S7 The key with the lowest count is dropped first and the other keeps its count
- **GIVEN** `max-keys` set to 2, a preview limit of 3 requests per 10 minutes, teacher A with a join link, a client from IP 1 that has made two previews, and then a client from IP 2 that has made one
- **WHEN** a client from IP 3 requests the preview, and then the client from IP 1 requests it twice
- **THEN** the preview from IP 3 is 200, the first preview from IP 1 is 200, and the second is 429 with code `RATE_LIMITED`

#### Scenario: student-enrolment/R11-S8 Expired windows are dropped before any below-limit window
- **GIVEN** `max-keys` set to 2, a preview limit of 3 requests per 10 minutes, teacher A with a join link, a client from IP 1 that has made two previews, and 5 minutes later a client from IP 2 that has made one
- **WHEN** 6 more minutes pass (the window of IP 1 has ended, the window of IP 2 has not), a client from IP 3 requests the preview, and then the client from IP 2 requests it three times
- **THEN** the preview from IP 3 is 200, the first two previews from IP 2 are 200, and the third is 429 with code `RATE_LIMITED`

#### Scenario: student-enrolment/R11-S9 A join from a new key is rejected when the key store is full and every window is at its limit
- **GIVEN** `max-keys` set to 2, a join limit of 2 requests per 10 minutes, teacher A with a join link, and clients from IP 1 and IP 2 that have each joined twice with an unknown token
- **WHEN** a client from IP 3 joins through the link with a new email, and the clients from IP 1 and IP 2 join again
- **THEN** the join from IP 3 is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600, no account is created, no pending registration is stored, and the joins from IP 1 and IP 2 are 429

### Requirement: R12 Teacher issues password reset links for own students
A teacher SHALL issue a reset link for a student assigned to them, with or without a password, under accounts R7 and R8. In `response` mode the 201 carries it; in `smtp` mode (accounts R17) it is mailed to the stored address in the student's language (R13) and the 202 carries `mailedTo`. Throttled mail (mail R3) answers 429 and a refused address 422 `EMAIL_NOT_DELIVERABLE`; both store and void nothing. A student not assigned to the teacher MUST return 404, as in R2.

#### Scenario: student-enrolment/R12-S1 Teacher issues a reset link for own student
- **GIVEN** a student with the password "old-password-1", assigned to teacher A, and logged in on another client
- **WHEN** teacher A requests a reset link for the student and the link is used to set the password "new-password-1"
- **THEN** the response to the request is 201 with a link that starts with the configured base URL (`APP_BASE_URL`) and carries the token in the URL fragment, the link response is 200, logging in with "old-password-1" returns 401, the student's earlier session gets 401, and the student logs in with "new-password-1"

#### Scenario: student-enrolment/R12-S2 Another teacher's student is not found
- **GIVEN** a student without a password, assigned to teacher B, with an unused set-password link issued by teacher B
- **WHEN** teacher A requests a reset link for that student
- **THEN** the response is 404 with code `NOT_FOUND`, and the set-password link still sets the password

#### Scenario: student-enrolment/R12-S3 Ids that are not own students are not found
- **GIVEN** a logged-in teacher A, teacher B with an unused link, a student with no teacher and an unused link, and an id with no account
- **WHEN** teacher A requests a reset link for teacher B's id, the student's id, the id with no account and the id "not-a-uuid"
- **THEN** each of the four responses is 404 with code `NOT_FOUND`, the existing links of teacher B and the student are still unused, and no other link is stored for either

#### Scenario: student-enrolment/R12-S4 Student without a password gets a working link
- **GIVEN** a student without a password, assigned to teacher A, with an unused set-password link issued by teacher A
- **WHEN** teacher A requests a reset link for the student, the set-password link is then used to set the password "old-link-1", and the reset link to set the password "new-password-1"
- **THEN** the response to the request is 201 with a link, the set-password link response is 410 with code `LINK_INVALID`, and the student logs in with "new-password-1"

#### Scenario: student-enrolment/R12-S5 Teacher's link keeps an admin's unused link until one is used
- **GIVEN** a student with a password, assigned to teacher A, with an unused reset link issued by an admin
- **WHEN** teacher A requests a reset link for the student, the admin's link is then used to set the password "admin-password-1", and the teacher's link to set the password "new-password-1"
- **THEN** the admin's link response is 200, the teacher's link response is 410 with code `LINK_INVALID`, and the student logs in with "admin-password-1"

#### Scenario: student-enrolment/R12-S6 Students and admins cannot issue through the teacher endpoint
- **GIVEN** a student assigned to teacher A, a logged-in student and a logged-in admin
- **WHEN** the logged-in student and the admin each request a reset link for that student through the teacher endpoint
- **THEN** both responses are 403

#### Scenario: student-enrolment/R12-S7 Issuing requires a session
- **GIVEN** a student assigned to teacher A and a client with a valid CSRF token and no session
- **WHEN** the client requests a reset link for that student
- **THEN** the response is 401 with code `UNAUTHENTICATED`

#### Scenario: student-enrolment/R12-S8 Request without a CSRF token is rejected
- **GIVEN** a student with the password "old-password-1", assigned to teacher A
- **WHEN** teacher A requests a reset link for the student without a CSRF token
- **THEN** the response is 403 with code `CSRF_INVALID`, and the student still logs in with "old-password-1"

#### Scenario: student-enrolment/R12-S9 Only the newest link works
- **GIVEN** a student with a password, assigned to teacher A
- **WHEN** teacher A requests a reset link twice, the first link is then used to set the password "first-password-1", and the second to set the password "new-password-1"
- **THEN** both requests return 201, the first link response is 410 with code `LINK_INVALID`, and the student logs in with "new-password-1"

#### Scenario: student-enrolment/R12-S10 In smtp mode the reset link is mailed and not returned
- **GIVEN** `smtp` mode, a student with the password "old-password-1", assigned to teacher A, and logged in on another client
- **WHEN** teacher A requests a reset link for the student, the worker runs due jobs, and the mailed link is used to set the password "new-password-1"
- **THEN** the response is 202 with exactly the property `mailedTo` (the student's address as stored), one reset-password mail goes to that address with an English text and a link that starts with `APP_BASE_URL` followed by `/set-password#token=`, the link response is 200, logging in with "old-password-1" returns 401, the student's earlier session gets 401, and the student logs in with "new-password-1"

#### Scenario: student-enrolment/R12-S11 A Russian-speaking student gets the Russian reset text
- **GIVEN** `smtp` mode and two students assigned to teacher A, with the native languages "ru" and "en"
- **WHEN** teacher A requests a reset link for each and the worker runs due jobs
- **THEN** both responses are 202 with `mailedTo`, the first mail's subject and body are in Russian and carry a link, and the second mail is in English

#### Scenario: student-enrolment/R12-S12 In smtp mode a teacher voids only their own older link
- **GIVEN** `smtp` mode, a student with a password, assigned to teacher A, with an unused reset link issued by an admin
- **WHEN** teacher A requests a reset link twice, the worker runs due jobs, the first mailed link is used to set the password "first-password-1", the admin's link to set the password "admin-password-1", and the second mailed link to set the password "new-password-1"
- **THEN** both requests return 202, two mails are sent, the first link response is 410 with code `LINK_INVALID`, the admin's link response is 200, the second link response is 410 with code `LINK_INVALID`, and the student logs in with "admin-password-1"

#### Scenario: student-enrolment/R12-S13 A throttled address keeps its older link
- **GIVEN** `smtp` mode, a student assigned to teacher A, with an unused reset link issued by teacher A, whose address has already used its 5 mails of the hour (mail R3)
- **WHEN** teacher A requests a reset link for the student
- **THEN** the response is 429 with code `RATE_LIMITED` and a `Retry-After` header, no new link is stored, the older link still sets the password, and no mail is sent

#### Scenario: student-enrolment/R12-S14 An address the mail queue cannot take stores nothing
- **GIVEN** `smtp` mode, a student assigned to teacher A with the email `"e,f"@example.com`, with an unused reset link issued by teacher A
- **WHEN** teacher A requests a reset link for the student
- **THEN** the response is 422 with code `EMAIL_NOT_DELIVERABLE`, no new link is stored, the older link still sets the password, and no `mail.send` job exists

#### Scenario: student-enrolment/R12-S15 In smtp mode another teacher's student and ids that are not own students are not found
- **GIVEN** `smtp` mode, a logged-in teacher A, a student assigned to teacher B with an unused set-password link issued by teacher B, a student with no teacher and an id with no account
- **WHEN** teacher A requests a reset link for each of the three ids and the id "not-a-uuid", and the worker runs due jobs
- **THEN** all four responses are 404 with code `NOT_FOUND`, the existing links still set the password, no other link is stored, and no mail is sent

#### Scenario: student-enrolment/R12-S16 Admins and students cannot issue through the teacher endpoint in smtp mode
- **GIVEN** `smtp` mode, a student assigned to teacher A, a logged-in student and a logged-in admin
- **WHEN** the logged-in student and the admin each request a reset link for that student through the teacher endpoint and the worker runs due jobs
- **THEN** both responses are 403, no link is stored, and no mail is sent

#### Scenario: student-enrolment/R12-S17 A failure after the mail is queued rolls everything back
- **GIVEN** `smtp` mode, a student assigned to teacher A, with an unused reset link issued by teacher A, and a failure after the mail for the new link is queued
- **WHEN** teacher A requests a reset link for the student and the worker runs due jobs
- **THEN** the response is 500, no new link is stored, the older link still sets the password, no `mail.send` job exists for the student's address, and no mail is sent

#### Scenario: student-enrolment/R12-S18 A deactivated teacher cannot issue a reset link in smtp mode
- **GIVEN** `smtp` mode, a student assigned to a teacher with a session who is then deactivated, with an unused reset link issued by that teacher
- **WHEN** the teacher requests a reset link for the student and the worker runs due jobs
- **THEN** the response is 401 with code `UNAUTHENTICATED`, no new link is stored, the older link still sets the password, and no mail is sent

### Requirement: R13 A new student has a native language
Registering a new student (R1) and joining through a join link without a session (R9)
SHALL require `nativeLanguage`, a code from the language list (languages R1), in
addition to the fields those requirements name. Surrounding whitespace is ignored. It
is checked with the other fields: missing or blank is `REQUIRED`, an array or object
`INVALID_TYPE`, any other value not in the list `INVALID_FORMAT`. An assigned existing account (R1, R10)
keeps its stored language.

#### Scenario: student-enrolment/R13-S1 Teacher registers a student with a native language
- **GIVEN** a logged-in teacher A
- **WHEN** teacher A registers a student with the name "Marko", a new email, the time zone "Europe/Belgrade" and the native language "sr", and another with the name "Оксана", a new email, the time zone "Europe/Kyiv" and the native language " uk "
- **THEN** both responses are 201, and teacher A's student details show the native language "sr" for Marko and "uk" for Оксана

#### Scenario: student-enrolment/R13-S2 Registration needs a listed native language
- **GIVEN** a logged-in teacher A
- **WHEN** teacher A registers students with the name "Anna", a new email, the time zone "Europe/Berlin" and, in turn: no native language; `null`; ""; "  "; "xx"; "SR"; "srp"
- **THEN** the responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "nativeLanguage", code: "REQUIRED"}]` for the first four and `[{field: "nativeLanguage", code: "INVALID_FORMAT"}]` for the others, no body contains "xx" or "srp", and no account is created

#### Scenario: student-enrolment/R13-S3 All failing fields are reported together
- **GIVEN** a logged-in teacher A
- **WHEN** teacher A registers a student with a blank name, a new email, the time zone "Europe/Berlin" and the native language "xx"
- **THEN** the response is 400 with `errors` exactly `[{field: "name", code: "REQUIRED"}, {field: "nativeLanguage", code: "INVALID_FORMAT"}]`

#### Scenario: student-enrolment/R13-S4 An existing student keeps their language
- **GIVEN** a logged-in teacher A, and a student with no teacher and no password, email "anna@example.com" and native language "de"
- **WHEN** teacher A registers a student with the email "anna@example.com", the name "Anna", the time zone "Europe/Berlin" and the native language "fr"
- **THEN** the response is 201, the student is assigned to teacher A, and teacher A's student details show the native language "de"

#### Scenario: student-enrolment/R13-S5 A visitor joins with a native language
- **GIVEN** teacher A with a join link, and a client with a CSRF cookie and no session
- **WHEN** the client joins through the link with the name "Kasia", a new email, the time zone "Europe/Warsaw", the password "password-1" and the native language "pl", and uses the verification link
- **THEN** the join response is 202, and teacher A's student details show the native language "pl"

#### Scenario: student-enrolment/R13-S6 A visitor must give a listed native language
- **GIVEN** teacher A with an active join link, teacher B with an expired join link, and a client with a CSRF cookie and no session
- **WHEN** the client joins through the active link with the name "Anna", a new email, the time zone "Europe/Berlin", the password "password-1" and no native language; then with the native language "xx"; then through teacher B's expired link with the same details and no native language
- **THEN** the first and third responses are 400 with `errors` exactly `[{field: "nativeLanguage", code: "REQUIRED"}]`, the second is 400 with `errors` exactly `[{field: "nativeLanguage", code: "INVALID_FORMAT"}]`, and no account is created

#### Scenario: student-enrolment/R13-S7 A logged-in student keeps their language when joining
- **GIVEN** teacher A with a join link, and a logged-in student with no teacher and native language "it"
- **WHEN** the student joins through the link, sending the native language "es"
- **THEN** the response is 200, and teacher A's student details show the native language "it"

#### Scenario: student-enrolment/R13-S8 A wrong JSON type is reported
- **GIVEN** a logged-in teacher A, teacher A's join link, and a client with a CSRF cookie and no session
- **WHEN** teacher A registers a student with the name "Anna", a new email, the time zone "Europe/Berlin" and the native language `["sr"]`, and the client joins through the link with the same details, the password "password-1" and the native language `{"code": "sr"}`
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "nativeLanguage", code: "INVALID_TYPE"}]`, and no account is created

### Requirement: R14 A teacher changes their student's native language
`PATCH /api/teacher/students/{id}` SHALL set the native language of the teacher's own
student from `{nativeLanguage}` with the R13 rules and return 200 with the student's
details. Other body fields are ignored. Checks run in order: CSRF and role (403),
deactivated teacher (401), malformed id (404), input (400), then a student who is not
the caller's or an unknown id (404). Rejections change nothing.

#### Scenario: student-enrolment/R14-S1 Teacher changes the native language
- **GIVEN** teacher A with a student "Анна" whose native language is "ru"
- **WHEN** teacher A sets the student's native language to "uk", sending the name "Anna" in the same request
- **THEN** the response is 200 with the student's details, the name "Анна" and `nativeLanguage` "uk", and teacher A's student details show "uk" and the name "Анна"

#### Scenario: student-enrolment/R14-S2 Invalid values change nothing
- **GIVEN** teacher A with a student whose native language is "ru"
- **WHEN** teacher A sets the student's native language to "xx", to `null`, to `["uk"]`, and sends the body `{}`
- **THEN** the responses are 400 with `errors` exactly `[{field: "nativeLanguage", code: "INVALID_FORMAT"}]`, `[{field: "nativeLanguage", code: "REQUIRED"}]`, `[{field: "nativeLanguage", code: "INVALID_TYPE"}]` and `[{field: "nativeLanguage", code: "REQUIRED"}]`, and the native language is still "ru"

#### Scenario: student-enrolment/R14-S3 Only the teacher's own students
- **GIVEN** teacher A, teacher B with a student S whose native language is "ru", a student with no teacher, and teacher A logged in
- **WHEN** teacher A sets the native language of S, of the student with no teacher, of an unknown id and of the id "not-a-uuid" to "de", the native language of the id "not-a-uuid" to "xx", and the native language of S to "xx"
- **THEN** the first five responses are 404 with code `NOT_FOUND` and no `errors` property, the last is 400 with code `VALIDATION_FAILED`, and S's native language is still "ru"

#### Scenario: student-enrolment/R14-S4 Only teachers change it
- **GIVEN** teacher A with a student S, a logged-in admin, S logged in, a client with a CSRF cookie and no session, and a logged-in teacher B who is then deactivated
- **WHEN** the admin, S, the client and teacher B each set S's native language to "de", and teacher A does so without a CSRF token
- **THEN** the admin's and S's responses are 403 with code `FORBIDDEN`, the client's and teacher B's are 401 with code `UNAUTHENTICATED`, teacher A's is 403 with code `CSRF_INVALID`, and S's native language is unchanged

### Requirement: R15 Student data shows the native language
Every response that returns a student's details to their teacher (R2), to an admin
(R3, R6) or to the student (their current-user data, as from `GET /api/me`, login and setting a password)
SHALL include `nativeLanguage`. So SHALL a teacher's current-user data (the same
endpoints), the admin's teacher list (accounts R12) and every entry for a teacher in the
admin's lists (R3), which extends R3's entry fields. Responses about an admin, and the
response to creating a teacher (accounts R5), MUST NOT include it. The student MUST NOT be
able to change it through the profile (accounts R9: a valid code is ignored); a teacher
changes their own through it.

#### Scenario: student-enrolment/R15-S1 The teacher sees it
- **GIVEN** teacher A with students "Анна" (native language "ru") and "Ben" (native language "en")
- **WHEN** teacher A lists students and reads Анна's details
- **THEN** the list shows `nativeLanguage` "ru" for Анна and "en" for Ben, and the details show "ru"

#### Scenario: student-enrolment/R15-S2 The admin sees it on students only
- **GIVEN** a logged-in admin, and teacher A with native language "fr" and student S, email "s@example.com", native language "pt"
- **WHEN** the admin lists teacher A's students, looks up "s@example.com" and lists S's teachers
- **THEN** the first two responses show `nativeLanguage` "pt" for S, and the entry for teacher A in the third shows `nativeLanguage` "fr"

#### Scenario: student-enrolment/R15-S3 The student sees it and cannot change it
- **GIVEN** a logged-in student with the name "Анна" and native language "ru", and a logged-in teacher with native language "fr"
- **WHEN** the student logs in, reads the current user, sets the name "Anna" with the native language "de" in the same request, and reads the current user again; and the teacher reads the current user
- **THEN** the student's responses show `nativeLanguage` "ru", the second read shows the name "Anna", and the teacher's response shows `nativeLanguage` "fr"

#### Scenario: student-enrolment/R15-S4 Setting a password returns it
- **GIVEN** teacher A with a student with no password, native language "sr" and a valid set-password link
- **WHEN** the student sets the password "password-1" through the link
- **THEN** the response shows `nativeLanguage` "sr"

#### Scenario: student-enrolment/R15-S5 A teacher's login and password link return it, an admin's data does not
- **GIVEN** a teacher with native language "es", no password and a valid set-password link, and a logged-in admin
- **WHEN** the teacher sets the password "password-1" through the link and then logs in with it, and the admin logs in and reads the current user
- **THEN** both of the teacher's responses show `nativeLanguage` "es", and the admin's responses have no `nativeLanguage` property

### Requirement: R16 Teacher-triggered mail is limited per teacher
In `smtp` mode a teacher's link-mailing call (R1, R17 line, R12, accounts R23) SHALL spend a slot of one shared per-teacher budget, default 30/h (`teachdash.rate-limit.teacher-mail.max`, `.window`). Excess MUST get 429 `RATE_LIMITED`, `Retry-After` (a bulk line fails so), no change. 404/409 spend none but accounts R23's `EMAIL_TAKEN`. `response` mode/other callers: free. To fit a new teacher, a full store forgets expired counts, else one live count: under-limit if any, soonest-ending.

#### Scenario: student-enrolment/R16-S1 Registering over the budget is refused
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour and a teacher who has used it
- **WHEN** the teacher registers a student with a new email and the worker runs due jobs
- **THEN** the response is 429 with code `RATE_LIMITED` and a `Retry-After` between 1 and the window in seconds, no student with that email exists, no assignment and no link are stored, and no mail is queued or sent

#### Scenario: student-enrolment/R16-S2 A reset link over the budget is refused
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour, a student assigned to the teacher with an unused reset link issued by the teacher, and a teacher who has used it
- **WHEN** the teacher requests a reset link for the student and the worker runs due jobs
- **THEN** the response is 429 with code `RATE_LIMITED` and a `Retry-After` between 1 and the window in seconds, no new link is stored, the older link still sets the password, and no mail is queued or sent

#### Scenario: student-enrolment/R16-S3 Both endpoints share one budget
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour, and a teacher whose budget is used up by one registration of a first student and one reset link for a second student
- **WHEN** the teacher registers a student with a third address
- **THEN** the response is 429 with code `RATE_LIMITED`, and no student with the third address exists

#### Scenario: student-enrolment/R16-S4 Other callers are not counted
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour, teacher A who has used it, a student assigned to teacher A, teacher B and an admin
- **WHEN** teacher B registers a student with a new email, and the admin issues a reset link for A's student through `POST /api/admin/users/{id}/reset-link`
- **THEN** teacher B's response is 201 with `mailedTo` and a mail is sent, and the admin's response is 202 with `mailedTo`

#### Scenario: student-enrolment/R16-S5 Refused calls spend no slot
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour with one slot left, a student already assigned to the teacher, and a student assigned to another teacher
- **WHEN** the teacher registers the already assigned student's email, requests a reset link for the other teacher's student, and then registers a new student
- **THEN** the first response is 409 with code `ALREADY_ENROLLED`, the second is 404 with code `NOT_FOUND`, and the third is 201 with `mailedTo`

#### Scenario: student-enrolment/R16-S6 response mode is not limited
- **GIVEN** `response` mode, a teacher budget of 2 per hour and a teacher
- **WHEN** the teacher makes more register and reset-link calls than the budget allows
- **THEN** every register response is 201 with `setPasswordLink`, every reset-link response is 201 with `link`, and none is 429

#### Scenario: student-enrolment/R16-S7 The refused call logs no address or link
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour and a teacher who has used it
- **WHEN** the teacher registers a student with a new email and the call is refused with 429
- **THEN** no log line written by the call contains the address, a link or the student's id

#### Scenario: student-enrolment/R16-S8 Refusals before the budget check keep their answer
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour, a teacher who has used it, a student already assigned to the teacher, and a student of another teacher
- **WHEN** the teacher registers the assigned student's email and requests a reset link for the other teacher's student
- **THEN** the responses are 409 with code `ALREADY_ENROLLED` and 404 with code `NOT_FOUND`, and neither is 429

#### Scenario: student-enrolment/R16-S9 A refused address spends its slot
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour with one slot left, and an address the mail queue refuses
- **WHEN** the teacher registers a student with that address, and then registers a student with a new valid address
- **THEN** the first response is 422 with code `EMAIL_NOT_DELIVERABLE` and nothing is stored, and the second is 429 with code `RATE_LIMITED`

#### Scenario: student-enrolment/R16-S10 Assigning an existing student over the budget is refused
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour, a teacher who has used it, and an existing student account with no teacher and no password
- **WHEN** the teacher registers the student's email
- **THEN** the response is 429 with code `RATE_LIMITED` and a `Retry-After` between 1 and the window in seconds, the student is not assigned to the teacher, no new link is stored, and no mail is queued or sent

### Requirement: R17 A teacher adds students in bulk, line by line
`POST /api/teacher/students/bulk` SHALL add each of `students` as R1 does, on its own. It answers 200 `{created, failed, results}`, one entry per line in order (`index`, stripped `email`, `status`). A created line has `id` and `mailedTo` (`smtp`) or `setPasswordLink` (`response`). A failed line stores nothing and has `code` (the single path's 4xx code other than 401, as R1's; `INTERNAL_ERROR` for any other failure) and `errors` or `retryAfterSeconds`; in `smtp` mode a slot it took stays spent.

#### Scenario: student-enrolment/R17-S1 Lines are created and mailed in smtp mode
- **GIVEN** `smtp` mode, a logged-in teacher and a budget that covers the lines
- **WHEN** the teacher adds two lines with new emails and the worker runs due jobs
- **THEN** the response is 200 with `created` 2, `failed` 0 and `results` in request order with `index` 0 and 1, status `created`, each line's `id` and `mailedTo`, one mail sent to each address in the student's native language, and both students in the teacher's list

#### Scenario: student-enrolment/R17-S2 Lines carry the link in response mode
- **GIVEN** `response` mode and a logged-in teacher
- **WHEN** the teacher adds two lines with new emails and the link of the first line is used to set the password "new-password-1"
- **THEN** each created entry has `id` and a `setPasswordLink` that starts with the configured base URL and carries the token in the URL fragment, there is no `mailedTo`, no mail is queued, and the first student logs in with "new-password-1"

#### Scenario: student-enrolment/R17-S3 Refused lines carry the single-student code and the others run
- **GIVEN** a logged-in teacher A, an email of a teacher, an email of an admin, a student already assigned to A, and a student without a password assigned to teacher B
- **WHEN** teacher A adds lines in this order: the teacher's email, the admin's email, the assigned student's email, teacher B's student's email, and a new email
- **THEN** the response is 200 with `created` 1 and `failed` 4, the codes of lines 0 to 3 are `EMAIL_TAKEN`, `EMAIL_TAKEN`, `ALREADY_ENROLLED` and `STUDENT_EXISTS`, line 4 is `created`, and teacher B's student is still in teacher B's list only

#### Scenario: student-enrolment/R17-S4 An invalid line fails alone with its errors
- **GIVEN** a logged-in teacher
- **WHEN** the teacher adds lines with a blank name, an invalid email, a name of 201 characters, an email with an invisible character, a line with no `name` and a line with no `email`, and a valid line " anna@example.com " with a name of "Anna"
- **THEN** the response is 200 with `created` 1 and `failed` 6, each failed line has code `VALIDATION_FAILED` and `errors` naming the field `name` or `email` with the code of the single endpoint (`REQUIRED` for a missing field), the created entry shows the email "anna@example.com" and the account stores it without the whitespace, and no account exists for the failed lines

#### Scenario: student-enrolment/R17-S5 The same email twice creates one account
- **GIVEN** a logged-in teacher
- **WHEN** the teacher adds the lines "anna@example.com" and "ANNA@example.com", and a line with a new email between them
- **THEN** the first line is `created`, the repeated line fails with `ALREADY_ENROLLED`, the line between them is `created`, and there is exactly one account and one assignment for the email

#### Scenario: student-enrolment/R17-S6 Existing students with no teacher and no password are assigned
- **GIVEN** a logged-in teacher A, and a student without a password, with no teacher and native language "de"
- **WHEN** teacher A adds a line with that student's email in a batch with the native language "fr"
- **THEN** the line is `created`, the student is in teacher A's list, there is still exactly one account with that email, and the student's native language is still "de"

#### Scenario: student-enrolment/R17-S7 A line over the teacher budget fails and stores nothing
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour with one slot used, and a logged-in teacher
- **WHEN** the teacher adds three lines with new emails and the worker runs due jobs
- **THEN** the response is 200 with `created` 1 and `failed` 2, line 0 is `created`, lines 1 and 2 fail with `RATE_LIMITED` and `retryAfterSeconds` between 1 and the window in seconds, no account, assignment or link exists for them, only one mail is sent, and a later single registration is 429

#### Scenario: student-enrolment/R17-S8 Bulk and single calls share the budget
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour, and a logged-in teacher who has registered one student with `POST /api/teacher/students`, and a student assigned to the teacher
- **WHEN** the teacher adds two lines with new emails, and then requests a reset link for the assigned student
- **THEN** line 0 is `created`, line 1 fails with `RATE_LIMITED`, and the reset link request is 429 `RATE_LIMITED`

#### Scenario: student-enrolment/R17-S9 Refused lines spend no slot
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour, a student already assigned to the teacher and a logged-in teacher
- **WHEN** the teacher adds lines with an invalid email, the assigned student's email, a new email, and another new email
- **THEN** lines 0 and 1 fail with `VALIDATION_FAILED` and `ALREADY_ENROLLED`, and lines 2 and 3 are `created`

#### Scenario: student-enrolment/R17-S10 response mode spends no slot
- **GIVEN** `response` mode, a teacher budget of 2 per hour and a logged-in teacher
- **WHEN** the teacher adds three lines with new emails
- **THEN** all three lines are `created` with `setPasswordLink`, and none fails with `RATE_LIMITED`

#### Scenario: student-enrolment/R17-S11 A throttled address fails its line
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour, a recipient address that has used its mail throttle (mail R3), and a logged-in teacher
- **WHEN** the teacher adds a line with that address and a line with a new address, and then registers a student with a third address through `POST /api/teacher/students`
- **THEN** line 0 fails with `RATE_LIMITED` and `retryAfterSeconds`, nothing is stored for it, line 1 is `created`, no mail is sent to the throttled address, and the single registration is 429 `RATE_LIMITED` because the slot of line 0 stays spent

#### Scenario: student-enrolment/R17-S12 A refused address fails its line and spends its slot
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour, an address the mail queue refuses, and a logged-in teacher
- **WHEN** the teacher adds a line with that address, then a line with a new valid address, then another new valid address
- **THEN** line 0 fails with `EMAIL_NOT_DELIVERABLE` and nothing is stored for it, line 1 is `created`, and line 2 fails with `RATE_LIMITED`

#### Scenario: student-enrolment/R17-S13 An unexpected failure of one line fails only that line
- **GIVEN** `smtp` mode, a teacher budget of 4 per hour, a logged-in teacher and a failure whose message carries the line's address while the link mail of the second line is queued
- **WHEN** the teacher adds three lines with new emails, and then registers two students with new addresses through `POST /api/teacher/students`
- **THEN** the bulk response is 200 with `created` 2 and `failed` 1, line 1 fails with `INTERNAL_ERROR`, no account or assignment exists for line 1, lines 0 and 2 are `created` and stored, the first single registration is 201 and the second is 429 `RATE_LIMITED`, because the slot of line 1 stays spent, the entry of line 1 has only `index`, `email`, `status` and `code`, with no text of the failure, and no log line written by the calls contains an email address, a link or a student's id

#### Scenario: student-enrolment/R17-S14 Parallel requests create one account
- **GIVEN** two logged-in teachers
- **WHEN** both send several parallel bulk requests with a line for the same new email
- **THEN** exactly one line over all responses is `created`, every other line for that email fails with `ALREADY_ENROLLED` (same teacher as the winner) or `EMAIL_TAKEN` or `STUDENT_EXISTS` (the other teacher, depending on whether its insert lost the race or its read came after the winner's commit), and there is exactly one account, one assignment and one unused link

#### Scenario: student-enrolment/R17-S15 No log line carries an address or a link
- **GIVEN** a logged-in teacher
- **WHEN** the teacher adds lines that are created and lines that fail, in `response` mode and in `smtp` mode
- **THEN** no log line written by the calls contains an email address, a link or a student's id

#### Scenario: student-enrolment/R17-S16 A line refused with another client error keeps its code
- **GIVEN** `response` mode, a logged-in teacher, and the single-student path, for codes it does not use today, refusing line 1 with a 409 client error with code `STUDENT_LIMIT_REACHED` and one `errors` entry (field `email`), refusing line 2 with a 403 client error with another code and `retryAfterSeconds` 60, and failing line 3 with a 500 server error
- **WHEN** the teacher adds four lines with new emails
- **THEN** the response is 200 with `created` 1 and `failed` 3, line 1 fails with `STUDENT_LIMIT_REACHED` and that `errors` entry, line 2 fails with its code and `retryAfterSeconds` 60, line 3 fails with `INTERNAL_ERROR`, nothing is stored for lines 1 to 3, and line 0 is `created`

### Requirement: R18 The bulk request has one body and teacher-only access
The bulk body SHALL be `{timeZone, nativeLanguage, students: [{name, email}]}`, 1 to 30 lines, one time zone and language for all. A bad `timeZone`, `nativeLanguage`, `students` (missing, not an array, empty, over 30) or line (`null`, not an object, an unknown property, a non-string `name` or `email`) MUST be 400 `VALIDATION_FAILED`, nothing created; a missing or invalid string `name` or `email` fails only its line (R17). Only a teacher, with CSRF, may call it; its students are the caller's.

#### Scenario: student-enrolment/R18-S1 The batch time zone and native language apply to every line
- **GIVEN** a logged-in teacher
- **WHEN** the teacher adds two new students with the time zone "Europe/Belgrade" and the native language " sr "
- **THEN** both lines are `created`, and the teacher's student details show the time zone "Europe/Belgrade" and the native language "sr" for both

#### Scenario: student-enrolment/R18-S2 A bad time zone or native language rejects the whole request
- **GIVEN** a logged-in teacher
- **WHEN** the teacher sends one valid line with, in turn, no time zone, an unknown time zone, no native language, a blank native language and the native language "xx"
- **THEN** the responses are 400 with code `VALIDATION_FAILED` and `errors` with `timeZone` or `nativeLanguage` and the codes of R1 and R13 (`REQUIRED`, `INVALID_FORMAT`), and no account is created

#### Scenario: student-enrolment/R18-S3 A bad students value rejects the whole request
- **GIVEN** a logged-in teacher
- **WHEN** the teacher sends no `students`, `null`, a string, an object, an empty array, and an array of 31 valid lines
- **THEN** the responses are 400 with code `VALIDATION_FAILED` and `errors` with the field `students` and the code `REQUIRED`, `INVALID_TYPE`, `TOO_SHORT` or `TOO_LONG`, and no account is created

#### Scenario: student-enrolment/R18-S11 A bad line shape rejects the whole request
- **GIVEN** a logged-in teacher
- **WHEN** the teacher sends, in turn, requests of a valid line followed by `null`, by a string, by a number, by an object with an unknown property, by an object with `name` as a number, and by an object with `email` as an object
- **THEN** the responses are 400 with code `VALIDATION_FAILED` and `errors` naming `students[1]`, `students[1].name` or `students[1].email` with `INVALID_TYPE` (every case but the unknown property) or `UNKNOWN_FIELD`, and no account is created, not even for the valid line

#### Scenario: student-enrolment/R18-S4 Thirty lines are accepted
- **GIVEN** `response` mode and a logged-in teacher
- **WHEN** the teacher adds 30 lines with new emails
- **THEN** the response is 200 with `created` 30 and `results` of 30 entries with `index` 0 to 29

#### Scenario: student-enrolment/R18-S5 Every line failing still answers 200
- **GIVEN** a logged-in teacher and a student already assigned to the teacher
- **WHEN** the teacher adds two lines with the assigned student's email and an invalid email
- **THEN** the response is 200 with `created` 0, `failed` 2 and two failed entries in order

#### Scenario: student-enrolment/R18-S6 Request without a CSRF token is rejected
- **GIVEN** a logged-in teacher
- **WHEN** the teacher sends a valid bulk request without a CSRF token
- **THEN** the response is 403 with code `CSRF_INVALID`, and no account is created

#### Scenario: student-enrolment/R18-S7 Only a teacher may call it
- **GIVEN** a logged-in admin, a logged-in student and a client with no session
- **WHEN** each sends a valid bulk request
- **THEN** the admin's and the student's responses are 403 with code `FORBIDDEN`, the third is 401 with code `UNAUTHENTICATED`, and no account is created

#### Scenario: student-enrolment/R18-S8 A deactivated teacher is refused
- **GIVEN** a teacher with an open session who is then deactivated
- **WHEN** the teacher sends a valid bulk request
- **THEN** the response is 401 with code `UNAUTHENTICATED`, and no account is created

#### Scenario: student-enrolment/R18-S9 A teacher deactivated while the request runs gets 401
- **GIVEN** `response` mode and a logged-in teacher who is deactivated after the first line of a batch of three has been created
- **WHEN** the batch runs on
- **THEN** the response is 401 with code `UNAUTHENTICATED`, the student of the first line stays created, the other lines create nothing, and no mail is queued for any line

#### Scenario: student-enrolment/R18-S10 Created students belong to the calling teacher only
- **GIVEN** teachers A and B, and an email that belongs to a teacher, an admin, a student of teacher B and a student of teacher A
- **WHEN** teacher A adds those four emails and a new one in one request
- **THEN** the lines fail with `EMAIL_TAKEN`, `EMAIL_TAKEN`, `STUDENT_EXISTS` and `ALREADY_ENROLLED`, the new line is `created`, the new student is in teacher A's list and not in teacher B's, and the student of teacher B is still in teacher B's list only

### Requirement: R19 Refused email lookups are limited per teacher
An add (R1, R17) or correction (accounts R23) ending in `EMAIL_TAKEN`, `STUDENT_EXISTS`, `ALREADY_ENROLLED` SHALL spend a shared teacher budget slot (both mail modes, default 30/h). Once spent, both MUST get 429 `RATE_LIMITED`, `Retry-After` (bulk lines fail so), new email too, before lookup (R23: after 404, deactivated, locked), no change. Nothing else spends one; this 429 no mail slot (R16). For a new teacher a full store drops expired counts, else one live: under-limit if any, soonest-ending.

#### Scenario: student-enrolment/R19-S1 Refusals below the limit keep their codes
- **GIVEN** a lookup budget of 3 per hour, a logged-in teacher A, a teacher's email, a student assigned to teacher B and a student assigned to A
- **WHEN** teacher A registers the teacher's email, B's student's email and the assigned student's email
- **THEN** the responses are 409 with codes `EMAIL_TAKEN`, `STUDENT_EXISTS` and `ALREADY_ENROLLED`, and nothing is stored or changed

#### Scenario: student-enrolment/R19-S2 An add after the limit is 429 for an existing and for a new email
- **GIVEN** a lookup budget of 2 per hour, a logged-in teacher who has used it with two refusals, a student assigned to another teacher, and a new email
- **WHEN** the teacher registers the student's email and then the new email
- **THEN** both responses are 429 with code `RATE_LIMITED` and a `Retry-After` between 1 and the window in seconds, the two answers do not differ in code or shape, no account or assignment is created or changed, and no link is stored

#### Scenario: student-enrolment/R19-S3 A bulk line that hits the limit fails per line
- **GIVEN** a lookup budget of 2 per hour, a logged-in teacher with one refusal already counted, a student assigned to the teacher, and a student assigned to another teacher
- **WHEN** the teacher adds lines with a new email, the assigned student's email, the other teacher's student's email, and a second new email
- **THEN** the response is 200, line 0 is `created`, line 1 fails with `ALREADY_ENROLLED`, lines 2 and 3 fail with `RATE_LIMITED` and `retryAfterSeconds` between 1 and the window in seconds, and nothing is stored for lines 2 and 3

#### Scenario: student-enrolment/R19-S4 Single and bulk adds share one counter
- **GIVEN** a lookup budget of 2 per hour and a logged-in teacher who has registered one email of a teacher with the single endpoint
- **WHEN** the teacher adds a bulk line with the same email, and then registers another email of a teacher with the single endpoint
- **THEN** the bulk line fails with `EMAIL_TAKEN`, and the single response is 429 with code `RATE_LIMITED`

#### Scenario: student-enrolment/R19-S5 A success and a validation failure spend no slot
- **GIVEN** a lookup budget of 2 per hour and a logged-in teacher
- **WHEN** the teacher registers a student with an invalid email, adds a bulk line with a blank name, registers two students with new emails, and then registers a teacher's email twice
- **THEN** the first response is 400 with code `VALIDATION_FAILED`, the bulk line fails with `VALIDATION_FAILED`, the two registrations are 201, and the two last responses are 409 with code `EMAIL_TAKEN`

#### Scenario: student-enrolment/R19-S6 Another teacher has its own counter
- **GIVEN** a lookup budget of 2 per hour, teacher A who has used it, teacher B, and a student assigned to A
- **WHEN** teacher B registers the student's email, and teacher A registers it too
- **THEN** B's response is 409 with code `STUDENT_EXISTS`, and A's response is 429 with code `RATE_LIMITED`

#### Scenario: student-enrolment/R19-S7 The adds are answered again after the window
- **GIVEN** a lookup budget of 2 per hour and a logged-in teacher who has used it
- **WHEN** the window passes and the teacher registers a teacher's email, and then a new email
- **THEN** the first response is 409 with code `EMAIL_TAKEN` and the second is 201

#### Scenario: student-enrolment/R19-S8 The limit applies in both mail modes
- **GIVEN** a lookup budget of 2 per hour and a logged-in teacher, in `response` mode and in `smtp` mode
- **WHEN** the teacher registers a teacher's email three times in each mode
- **THEN** in each mode the first two responses are 409 with code `EMAIL_TAKEN` and the third is 429 with code `RATE_LIMITED`

#### Scenario: student-enrolment/R19-S9 A limited add spends no mail slot
- **GIVEN** `smtp` mode, a lookup budget of 2 per hour with a window shorter than the mail window, a mail budget of 2 per hour, and a logged-in teacher who has used the lookup budget with two refusals
- **WHEN** the teacher registers a student with a new email, then after the lookup window passes (the mail window has not) registers two more students with new emails, and then one more
- **THEN** the first response is 429 with code `RATE_LIMITED` and no mail is queued, the next two are 201 with `mailedTo`, and the last is 429 with code `RATE_LIMITED`, so the first call spent no mail slot

#### Scenario: student-enrolment/R19-S10 A deactivated teacher still gets 401 first
- **GIVEN** a lookup budget of 2 per hour, a teacher who has used it and is then deactivated
- **WHEN** the teacher registers a teacher's email with the old session
- **THEN** the response is 401, not 429

#### Scenario: student-enrolment/R19-S11 A limited add logs nothing
- **GIVEN** a lookup budget of 2 per hour and a logged-in teacher who has used it, in `response` mode and in `smtp` mode
- **WHEN** the teacher registers an existing student's email with the single endpoint and adds it as a bulk line
- **THEN** the single response is 429 and the bulk line fails with `RATE_LIMITED`, and the log output has no email, link or student id from these calls

#### Scenario: student-enrolment/R19-S12 A 403 caller spends nothing
- **GIVEN** a lookup budget of 2 per hour, a logged-in student and a teacher's email
- **WHEN** the student registers the teacher's email three times with the single endpoint
- **THEN** every response is 403, none is 429, and a teacher who then registers the same email twice gets 409 with code `EMAIL_TAKEN` both times

#### Scenario: student-enrolment/R19-S13 A taken correction and a refused add share one counter
- **GIVEN** a lookup budget of 2 per hour, in `response` mode and in `smtp` mode, a logged-in teacher with an assigned student with no password and an unused set-password link, and another account with its own address
- **WHEN** the teacher registers a teacher's email, corrects the student's email to the other account's address, and then registers a new email
- **THEN** in each mode the responses are 409 with code `EMAIL_TAKEN`, 409 with code `EMAIL_TAKEN` and 429 with code `RATE_LIMITED`, the student's email and link are unchanged, and no account is created

#### Scenario: student-enrolment/R19-S14 A correction after the limit is 429 for a taken and for a new address
- **GIVEN** a lookup budget of 2 per hour, in `response` mode and in `smtp` mode, a logged-in teacher who has used it with two refused adds, an assigned student with no password and an unused set-password link, and another account with its own address
- **WHEN** the teacher corrects the student's email to the other account's address and then to a new address
- **THEN** in each mode both responses are 429 with code `RATE_LIMITED` and a `Retry-After` between 1 and the window in seconds, they do not differ in code or shape, the email is unchanged, the older link still sets the password, no new link is stored, no mail is queued and the log output of the two calls has no email, link or student id

#### Scenario: student-enrolment/R19-S15 A limited correction spends no mail slot
- **GIVEN** `smtp` mode, a lookup budget of 2 per hour with a window shorter than the mail window, a mail budget of 2 per hour, a logged-in teacher who has used the lookup budget with two refused adds, and an assigned student with no password
- **WHEN** the teacher corrects the student's email to a new address, then after the lookup window passes (the mail window has not) corrects it to two more new addresses, and then to one more
- **THEN** the first response is 429 with code `RATE_LIMITED` and no mail is queued, the next two are 200 with `mailedTo`, and the last is 429 with code `RATE_LIMITED`, so the first call spent no mail slot

#### Scenario: student-enrolment/R19-S16 The 404 and state checks come before the limit and count nothing
- **GIVEN** a lookup budget of 2 per hour, in `response` mode and in `smtp` mode, a logged-in teacher A, a student assigned to teacher B, a deactivated student and a student with a password assigned to A, a student with no password assigned to A, and another account with its own address
- **WHEN** teacher A corrects the email of B's student, of the deactivated student and of the student with a password, then corrects the email of the student with no password to the other account's address three times, and then repeats the first three calls
- **THEN** in each mode the first three responses are 404 with code `NOT_FOUND`, 409 with code `TARGET_ACCOUNT_DEACTIVATED` and 409 with code `EMAIL_LOCKED`, the next two are 409 with code `EMAIL_TAKEN` and the third is 429 with code `RATE_LIMITED`, and the last three are the same as the first three, none 429

#### Scenario: student-enrolment/R19-S17 A correction that is not refused for a taken address counts nothing
- **GIVEN** `smtp` mode, a lookup budget of 2 per hour, a logged-in teacher, an assigned student with no password, and another account with its own address
- **WHEN** the teacher corrects the student's email to a new address, to the same address in upper case and to `"c,d"@example.com`, and then to the other account's address three times
- **THEN** the responses are 200, 200 and 422 with code `EMAIL_NOT_DELIVERABLE`, then 409 with code `EMAIL_TAKEN` twice, and the last is 429 with code `RATE_LIMITED`

#### Scenario: student-enrolment/R19-S18 An address taken between the lookup and the store counts too
- **GIVEN** a lookup budget of 2 per hour, in `response` mode and in `smtp` mode, a logged-in teacher, an assigned student with no password, and an address that another account takes after the lookup, so only the store finds it taken
- **WHEN** the teacher corrects the student's email to that address three times
- **THEN** in each mode the first two responses are 409 with code `EMAIL_TAKEN`, the third is 429 with code `RATE_LIMITED`, and the student's email is unchanged
