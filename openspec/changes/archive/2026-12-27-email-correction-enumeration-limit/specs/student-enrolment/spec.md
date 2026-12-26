# Spec Delta

## MODIFIED Requirements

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
