## MODIFIED Requirements

### Requirement: R16 Teacher-triggered mail is limited per teacher
In `smtp` mode a teacher's link-mailing call (R1, R17 line, R12, accounts R23) SHALL spend a slot of one per-teacher budget (not per student/address), default 30/hour (`teachdash.rate-limit.teacher-mail.*`). Over it a call MUST get 429 `RATE_LIMITED` (bulk lines too) with `Retry-After`, no change. 404/409 spend none, save accounts R23's 409 `EMAIL_TAKEN`. `response` mode, other callers: free. A full store admits a new teacher, dropping expired counts, else the soonest-ending, under-limit first.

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

### Requirement: R19 Refused email lookups are limited per teacher
A student add (R1, R17 bulk line) ending in `EMAIL_TAKEN`, `STUDENT_EXISTS` or `ALREADY_ENROLLED` SHALL spend a slot of a per-teacher budget (both endpoints and mail modes, default 30/hour). Once used up, any add (new email too) MUST get 429 `RATE_LIMITED` with `Retry-After` (a bulk line fails so) before email lookup, no change. Nothing else spends one; limited adds spend no mail slot (R16). A full store admits a new teacher, dropping expired counts, else the soonest-ending, under-limit first.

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
