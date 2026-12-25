# Spec Delta

## ADDED Requirements

### Requirement: R20 An account records when its email address was proven
`users.email_verified_at` SHALL hold when the account's address was proven. The migration that adds it SHALL set it to `created_at` for every existing account. It SHALL be set for the first admin (R1) and for an account made by email verification (R21). Every successful set-password or reset link use (R7) SHALL set it when empty and keep an earlier value. Correcting the address (R22, R23) SHALL clear it.

#### Scenario: accounts/R20-S1 The migration marks every existing account
- **GIVEN** a database at the schema before this change, with an admin, a teacher, a student with a password, a student without a password and a deactivated account, each with its own `created_at`
- **WHEN** the newer migrations are applied
- **THEN** the `email_verified_at` of each account, read from the database, equals its `created_at`

#### Scenario: accounts/R20-S2 The first admin is marked
- **GIVEN** an empty database and the admin variables are set
- **WHEN** the application starts
- **THEN** the admin account's `email_verified_at` is set

#### Scenario: accounts/R20-S3 A set-password or reset link use marks an unmarked account
- **GIVEN** a student registered by a teacher, with a set-password link, and a second account with a password, an empty `email_verified_at` and a reset link
- **WHEN** both links are used to set a password
- **THEN** the student's `email_verified_at` is empty before the use and set after it, the second account's is set, and both responses are 200

#### Scenario: accounts/R20-S4 A later link use keeps the first time
- **GIVEN** an account whose `email_verified_at` is an earlier time, with a reset link
- **WHEN** the link is used to set a new password
- **THEN** the response is 200 and `email_verified_at` is still the earlier time

#### Scenario: accounts/R20-S5 Correcting an address clears the mark
- **GIVEN** a teacher and a student assigned to another teacher, both without a password and with `email_verified_at` set
- **WHEN** an admin corrects the teacher's email (R22) and the student's teacher corrects the student's email (R23), and then each new set-password link is used
- **THEN** after each correction that account's `email_verified_at` is empty, and after its link is used it is set again

### Requirement: R21 A join-link registration is pending until the mailed link is used
A visitor's join SHALL store a pending registration (token and password hashed), one per email ignoring case, newest wins, 7 days. Public `POST /api/email-verifications` `{token}` SHALL create the student under the stored teacher, delete the row, sign in and answer 201 `{id, teacherName}`. Dead token or inactive teacher: 410 `LINK_INVALID`, checked first; taken email: 409 `EMAIL_TAKEN`; both keep rows. Verification is limited per IP (default 30 per 10 minutes). Expired rows are purged daily.

#### Scenario: accounts/R21-S1 Using the link creates the verified student and signs them in
- **GIVEN** teacher A with a join link, and a client with a CSRF cookie and no session
- **WHEN** the client joins through the link with a new email and the password "new-password-1", sends the token of the returned `verifyLink` to `POST /api/email-verifications`, and then sends a state-changing request with the CSRF token from that response
- **THEN** the verification response is 201 with exactly the properties `id` and `teacherName` (teacher A's name), a session is started for the student, the response sets a new `XSRF-TOKEN` cookie different from the old one, and the next request is not rejected for CSRF
- **AND** the student is in teacher A's list, teacher A is the student's only teacher, the student logs in with "new-password-1" and has the role student, the student has no unused set-password link, and `email_verified_at` is set
- **AND** no pending registration is left for the email

#### Scenario: accounts/R21-S2 Only the stored teacher is assigned, also when another person is signed in
- **GIVEN** a pending registration through teacher A's link, teacher B with a join link and a student of their own, and teacher B logged in
- **WHEN** teacher B's client sends the token of that registration
- **THEN** the response is 201, the client's session is now the new student's, the student is in teacher A's list and not in teacher B's, teacher B's list is unchanged, and teacher A is the student's only teacher

#### Scenario: accounts/R21-S3 Parallel uses of one token create one account
- **GIVEN** a pending registration through teacher A's link
- **WHEN** several clients send its token in parallel
- **THEN** exactly one response is 201, all others are 410 with code `LINK_INVALID`, and there is exactly one account with that email and one assignment

#### Scenario: accounts/R21-S4 Dead links get one answer
- **GIVEN** an unknown token, a used token, a token of a registration made 7 days ago, a token of a registration of a deactivated teacher, a token of a registration of a deactivated teacher whose email has since got an account, and a token of a registration made 7 days less one minute ago
- **WHEN** clients with no session send each token
- **THEN** the first five responses are 410 with code `LINK_INVALID` and the same body, no account is created by them and no session is started, and the last response is 201

#### Scenario: accounts/R21-S5 A changed join link or a reactivated teacher does not end a registration
- **GIVEN** pending registrations of three teachers, where the first teacher then generated a new join link, the second disabled theirs, and the third was deactivated
- **WHEN** clients send the three tokens, and after the third teacher is reactivated the third token is sent again
- **THEN** the first two responses are 201, the third is 410 with code `LINK_INVALID` and then 201, and each student is in the list of the teacher whose link they joined through

#### Scenario: accounts/R21-S6 Invalid requests are rejected and keep the registration
- **GIVEN** a pending registration and its token
- **WHEN** a client sends no token, a blank token and a token of 65 characters, then the real token without a CSRF token, and then the real token with it
- **THEN** the first three responses are 400 with code `VALIDATION_FAILED`, the fourth is 403 with code `CSRF_INVALID`, no account exists after them, and the last is 201

#### Scenario: accounts/R21-S7 A newer registration replaces the older one for the same email
- **GIVEN** teachers A and B, each with a join link, and a client with no session
- **WHEN** the client joins through teacher A's link with the email " Anna@Example.com " and one name and password, then through teacher B's link with "anna@example.com" and another name and password, and then sends the token of the first join, and then the token of the second
- **THEN** both joins are 202, the first verification is 410 with code `LINK_INVALID`, the second verification is 201, the account has the name and password of the second join, it is in teacher B's list only, and teacher A's list is empty

#### Scenario: accounts/R21-S8 An account that appeared meanwhile is not touched
- **GIVEN** a pending registration through teacher A's link, and teacher B who then registered a student with the same email
- **WHEN** the token is sent twice
- **THEN** both responses are 409 with code `EMAIL_TAKEN`, no session is started, that account keeps its name, password and teacher B, and teacher A's list is empty

#### Scenario: accounts/R21-S9 A failed verification leaves nothing behind
- **GIVEN** a pending registration through teacher A's link and a failure while the assignment is stored
- **WHEN** the token is sent, and sent again after the failure is removed
- **THEN** the first response is 500, after it no account exists and no session was started, and the second response is 201

#### Scenario: accounts/R21-S10 Verification is limited per client IP
- **GIVEN** a verification limit of 2 requests per 10 minutes, a pending registration, and a client from IP 1
- **WHEN** the client sends two unknown tokens and then the real one, a client from IP 2 sends an unknown token, and 10 minutes later the client from IP 1 sends the real one
- **THEN** the first two responses are 410, the third is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600 and creates no account, the response to IP 2 is 410, and the last is 201

#### Scenario: accounts/R21-S11 The purge deletes expired registrations only
- **GIVEN** one pending registration made more than 7 days ago and one made 1 day ago
- **WHEN** the purge runs
- **THEN** only the newer one is left in the database, and its token still gets 201

#### Scenario: accounts/R21-S12 No secret is logged or stored as sent
- **GIVEN** `smtp` mode and teacher A with a join link
- **WHEN** a visitor joins, the worker runs due jobs, and the mailed token is used
- **THEN** no log line written by the requests or the mail jobs contains a token, a verification link, a password, a password hash or an email address
- **AND** before the use, no value of the pending registration in the database equals the token or the password

#### Scenario: accounts/R21-S13 The purge is scheduled and enabled by default
- **GIVEN** the application started with no purge properties, then with `teachdash.pending-registration.cleanup.enabled=false`, then with the cron "0 45 5 * * *"
- **WHEN** the registered scheduled tasks are read
- **THEN** with no properties one cron task of the purge is registered with the expression "0 30 3 * * *" in the zone UTC; with `enabled=false` no purge task is registered; with the cron set the task has "0 45 5 * * *"

## MODIFIED Requirements

### Requirement: R4 Role-based access
An endpoint SHALL require a session, except login (R2), set-password-by-link (R7), link check (R29), join preview and join (student-enrolment R9), `/actuator/health` and any endpoint its own requirement makes public.
Admin endpoints SHALL be allowed only for admins; later capabilities do the same for teachers and students.
A POST, PUT, PATCH or DELETE without a valid CSRF token MUST get 403. Login,
set-password-by-link and verification (R21) SHALL replace the CSRF token and return the new
one.

#### Scenario: accounts/R4-S1 No session is rejected
- **WHEN** a request without a session calls the current-user endpoint
- **THEN** the response is 401

#### Scenario: accounts/R4-S2 Teacher cannot call admin endpoints
- **GIVEN** a logged-in teacher
- **WHEN** the teacher calls the admin endpoint that lists teachers
- **THEN** the response is 403

#### Scenario: accounts/R4-S3 Student cannot call admin endpoints
- **GIVEN** a logged-in student
- **WHEN** the student calls the admin endpoint that lists teachers
- **THEN** the response is 403

#### Scenario: accounts/R4-S4 Request without CSRF token is rejected
- **GIVEN** a logged-in teacher
- **WHEN** the teacher changes their profile without sending the CSRF token, and then sends the same request with the token
- **THEN** the first response is 403 and leaves the profile unchanged, and the second response is 200

#### Scenario: accounts/R4-S5 Non-admins cannot call admin endpoints that change data
- **GIVEN** a logged-in teacher, a logged-in student, the admin account and another teacher
- **WHEN** the teacher and the student each call every admin endpoint that changes data: create a teacher, deactivate and reactivate the other teacher, issue a reset link for the admin
- **THEN** every response is 403, no account is created or changed, and no link is issued

#### Scenario: accounts/R4-S6 Anonymous response sets the CSRF cookie
- **WHEN** a client with no cookies calls the current-user endpoint
- **THEN** the response is 401 and sets a non-empty `XSRF-TOKEN` cookie

#### Scenario: accounts/R4-S7 Login response carries a new CSRF token
- **GIVEN** a client with a CSRF cookie and an active account
- **WHEN** the client logs in, and then sends a state-changing request with the token from the login response
- **THEN** the login response sets a new non-empty `XSRF-TOKEN` cookie with `SameSite=Lax`, different from the old one, and the next request is not rejected for CSRF

#### Scenario: accounts/R4-S8 A failure in the session check returns a coded error
- **GIVEN** a request with a session
- **WHEN** the database fails during the session check
- **THEN** the response is 500 with code `INTERNAL_ERROR` and no internal details in the body

#### Scenario: accounts/R4-S9 The coded error survives a failure saving the session
- **GIVEN** a request with a session
- **WHEN** the database fails during the session check, and saving the session then fails too
- **THEN** the response is 500 with code `INTERNAL_ERROR` and no internal details in the body

#### Scenario: accounts/R4-S10 A failure loading the session returns a coded error
- **GIVEN** a request with a session cookie
- **WHEN** the database fails while the session is loaded
- **THEN** the response is 500 with code `INTERNAL_ERROR` and no internal details in the body

#### Scenario: accounts/R4-S11 The coded error replaces a large response
- **GIVEN** a logged-in admin and a teacher list too large for the response buffer
- **WHEN** the admin requests the list and saving the session fails
- **THEN** the response is 500 with code `INTERNAL_ERROR` and no internal details in the body
