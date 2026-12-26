# accounts Specification

## Purpose

Lets admins, teachers and students have accounts with one role each, sign in with
email and password, and manage passwords through single-use links sent by hand. A teacher also has a
native language.

## Requirements

### Requirement: R1 First admin from environment
On startup, if no admin account exists and `ADMIN_EMAIL`, `ADMIN_PASSWORD` and
`ADMIN_NAME` are set, the system SHALL create an active admin account with these
values. If an admin already exists, the system MUST NOT create or change any account.
If no admin exists and a variable breaks the rules the API applies to the same field,
startup MUST fail with a message naming the variable, without its value. Values are taken
literally, with no placeholder or expression handling. A blank value counts as invalid,
not as missing.

#### Scenario: accounts/R1-S1 First start creates the admin
- **GIVEN** an empty database and the admin variables are set
- **WHEN** the application starts
- **THEN** an admin account with that email exists and can log in with that password

#### Scenario: accounts/R1-S2 Existing admin is not changed
- **GIVEN** an admin account exists with the email from `ADMIN_EMAIL` and password "old-password"
- **WHEN** the application starts with `ADMIN_PASSWORD` set to a different value
- **THEN** no new account is created, the admin account is unchanged (email, name, password hash, role, active), and the admin still logs in with "old-password"

#### Scenario: accounts/R1-S3 Admin with another email blocks bootstrap
- **GIVEN** an admin account exists with an email different from `ADMIN_EMAIL`
- **WHEN** the application starts
- **THEN** no account is created and no account with the `ADMIN_EMAIL` email exists

#### Scenario: accounts/R1-S4 Invalid admin variables stop startup
- **GIVEN** no admin account exists and `ADMIN_PASSWORD` is "abc"
- **WHEN** the application starts
- **THEN** startup fails with a message naming `ADMIN_PASSWORD` and not containing "abc", and no account is created

#### Scenario: accounts/R1-S5 An email the API would reject stops startup
- **GIVEN** no admin account exists and `ADMIN_EMAIL` is "a,b@x"
- **WHEN** the application starts
- **THEN** startup fails with a message naming `ADMIN_EMAIL`, and no account is created

#### Scenario: accounts/R1-S6 Admin variables are taken literally
- **GIVEN** no admin account exists and `ADMIN_PASSWORD` is "#{1+1}${x}aaaaaaa"
- **WHEN** the application starts
- **THEN** the admin account exists and logs in with exactly that password

#### Scenario: accounts/R1-S7 A blank admin password stops startup
- **GIVEN** no admin account exists and `ADMIN_PASSWORD` is eight spaces
- **WHEN** the application starts
- **THEN** startup fails with a message naming `ADMIN_PASSWORD`, and no account is created

#### Scenario: accounts/R1-S8 An invalid variable stops startup even if another is missing
- **GIVEN** no admin account exists, `ADMIN_EMAIL` is "a,b@x" and `ADMIN_NAME` is not set
- **WHEN** the application starts
- **THEN** startup fails with a message naming `ADMIN_EMAIL`, and no account is created

### Requirement: R2 Login with email and password
The system SHALL sign in an active account with a matching email and password and
start a session. Email matching MUST be case-insensitive. A failed login MUST return
401 with code `INVALID_CREDENTIALS`, whether the email has no account, the password is
wrong, or the account has no password, and whether or not the account is active. The only
exception is a deactivated account given its correct password, which gets
`ACCOUNT_DEACTIVATED`. A login rejected by the login rate limits gets 429 `RATE_LIMITED` instead (R14, R15).
A password over 72 bytes is a wrong password, however it is encoded. A JSON string field containing a NUL character
MUST be rejected with 400 `VALIDATION_FAILED` on every endpoint.

#### Scenario: accounts/R2-S1 Valid credentials start a session
- **GIVEN** an active teacher account
- **WHEN** the teacher logs in with the correct email and password
- **THEN** the response is 200 and the current-user endpoint returns the teacher's id, name, email, role and time zone

#### Scenario: accounts/R2-S2 Wrong password is rejected
- **GIVEN** an active teacher account
- **WHEN** someone logs in with the teacher's email and a wrong password
- **THEN** the response is 401 with code `INVALID_CREDENTIALS` and no session is started

#### Scenario: accounts/R2-S3 Unknown email is reported
- **WHEN** someone logs in with an email that has no account
- **THEN** the response is 401 with code `INVALID_CREDENTIALS`

#### Scenario: accounts/R2-S4 Email is case-insensitive
- **GIVEN** an account with email "anna@example.com"
- **WHEN** the user logs in with "Anna@Example.COM" and the correct password
- **THEN** the response is 200

#### Scenario: accounts/R2-S5 Deactivated account cannot log in
- **GIVEN** a deactivated teacher account
- **WHEN** the teacher logs in with the correct email and password
- **THEN** the response is 401 with code `ACCOUNT_DEACTIVATED`

#### Scenario: accounts/R2-S6 NUL character in input is rejected
- **WHEN** someone logs in with an email containing a NUL character
- **THEN** the response is 400 with code `VALIDATION_FAILED`

#### Scenario: accounts/R2-S7 Deactivated account with no password
- **GIVEN** a deactivated teacher who never set a password
- **WHEN** someone logs in with the teacher's email and any password
- **THEN** the response is 401 with code `INVALID_CREDENTIALS`

#### Scenario: accounts/R2-S8 An over-long password is a wrong password
- **GIVEN** an active teacher
- **WHEN** someone logs in with the teacher's email and a password of 73 ASCII characters
- **THEN** the response is 401 with code `INVALID_CREDENTIALS`

#### Scenario: accounts/R2-S9 Active account with no password
- **GIVEN** an active teacher who has not set a password
- **WHEN** someone logs in with the teacher's email and any password
- **THEN** the response is 401 with code `INVALID_CREDENTIALS`

#### Scenario: accounts/R2-S10 Deactivated account with a wrong password
- **GIVEN** a deactivated teacher account with a password
- **WHEN** someone logs in with the teacher's email and a wrong password
- **THEN** the response is 401 with code `INVALID_CREDENTIALS`

### Requirement: R3 Logout
The system SHALL end the current session on logout. Logout without a session gets 401.

#### Scenario: accounts/R3-S1 Logout ends the session
- **GIVEN** a logged-in student
- **WHEN** the student logs out
- **THEN** the current-user endpoint returns 401 for that session

#### Scenario: accounts/R3-S2 Logout without a session is rejected
- **WHEN** a client with a valid CSRF token and no session logs out
- **THEN** the response is 401 with code `UNAUTHENTICATED`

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

### Requirement: R5 Admin creates teacher accounts
An admin SHALL create a teacher account with name, email, time zone and a required native language from the language list (languages R1), checked together with the other fields (R5-S4 to R5-S6; a JSON type error stops at the first field). The account has no password yet. In `response` mode (R17) the response SHALL contain a single-use set-password link and no language; in `smtp` mode the link is mailed (R16). Emails MUST be unique across all accounts, case-insensitive.

#### Scenario: accounts/R5-S1 Admin creates a teacher
- **GIVEN** a logged-in admin
- **WHEN** the admin creates a teacher with a new email and the native language " pl ", and then lists teachers
- **THEN** the response is 201 with the teacher's id and a set-password link that starts with the configured base URL (`APP_BASE_URL`) and carries the token in the URL fragment, and has no `nativeLanguage` property, the teacher's list item has `nativeLanguage` "pl", and a login before the password is set gets 401 with code `INVALID_CREDENTIALS`

#### Scenario: accounts/R5-S2 Duplicate email is rejected
- **GIVEN** an account with email "anna@example.com"
- **WHEN** the admin creates a teacher with email "ANNA@example.com"
- **THEN** the response is 409 and no account is created

#### Scenario: accounts/R5-S3 Link from teacher creation sets the password
- **GIVEN** a logged-in admin
- **WHEN** the admin creates a teacher and the returned set-password link is used to set the password "new-password-1"
- **THEN** the creation returns 201, setting the password returns 200, and the teacher logs in with "new-password-1"

#### Scenario: accounts/R5-S4 Creation needs a listed native language
- **GIVEN** a logged-in admin
- **WHEN** the admin creates teachers with the name "Anna", a new email, the time zone "Europe/Berlin" and, in turn: no native language; `null`; ""; "  "; "xx"; "SR"; "srp"
- **THEN** the responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "nativeLanguage", code: "REQUIRED"}]` for the first four and `[{field: "nativeLanguage", code: "INVALID_FORMAT"}]` for the others, no body contains "xx" or "srp", and no account is created

#### Scenario: accounts/R5-S5 All failing fields are reported together
- **GIVEN** a logged-in admin
- **WHEN** the admin creates a teacher with a blank name, a new email, the time zone "Europe/Berlin" and the native language "xx"
- **THEN** the response is 400 with `errors` exactly `[{field: "name", code: "REQUIRED"}, {field: "nativeLanguage", code: "INVALID_FORMAT"}]`

#### Scenario: accounts/R5-S6 A wrong JSON type is reported
- **GIVEN** a logged-in admin
- **WHEN** the admin creates teachers with the name "Anna", a new email, the time zone "Europe/Berlin" and, in turn, the native language `["sr"]`, `{"code": "sr"}`, `5` and `true`
- **THEN** all four responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "nativeLanguage", code: "INVALID_TYPE"}]`, and no account is created

### Requirement: R6 Admin deactivates and reactivates teachers
An admin SHALL be able to deactivate and reactivate a teacher account. Deactivation
MUST end the teacher's sessions: every request re-checks that the account is active.
Deactivation also releases the teacher's students (student-enrolment R7).
The teacher list SHALL show whether each teacher is active. An id that is not a teacher
MUST get 404 and change nothing. Reactivating a teacher with no password SHALL issue a
new set-password link: returned in `response` mode (R17), else mailed (R16).

#### Scenario: accounts/R6-S1 Deactivation ends sessions and blocks login
- **GIVEN** a logged-in teacher
- **WHEN** the admin deactivates the teacher
- **THEN** the teacher's existing session gets 401 and a new login gets 401 with code `ACCOUNT_DEACTIVATED`

#### Scenario: accounts/R6-S2 Reactivated teacher can log in
- **GIVEN** a deactivated teacher
- **WHEN** the admin reactivates the teacher
- **THEN** the teacher can log in with their password

#### Scenario: accounts/R6-S3 Only teachers can be deactivated
- **GIVEN** a logged-in admin and a student account
- **WHEN** the admin tries to deactivate their own account and the student's account
- **THEN** both responses are 404, both accounts stay active, and the admin's session still works

#### Scenario: accounts/R6-S4 Every request re-checks that the account is active
- **GIVEN** a logged-in teacher whose session still exists
- **WHEN** the account becomes inactive in the database without the session being touched
- **THEN** the teacher's next request gets 401

#### Scenario: accounts/R6-S5 Teacher list shows who is active
- **GIVEN** a logged-in admin, an active teacher and a deactivated teacher
- **WHEN** the admin lists teachers
- **THEN** each list item has an `active` field with the right value

#### Scenario: accounts/R6-S6 Reactivation does not revive an old session
- **GIVEN** a logged-in teacher
- **WHEN** the admin deactivates and then reactivates the teacher
- **THEN** the teacher's old session gets 401 and a new login returns 200

#### Scenario: accounts/R6-S7 Reactivating a teacher with no password returns a new link
- **GIVEN** a logged-in admin and a deactivated teacher who never set a password
- **WHEN** the admin reactivates the teacher, and the returned link is used to set a password
- **THEN** reactivation returns 200 with a set-password link that starts with the configured base URL, and the link sets the password

#### Scenario: accounts/R6-S8 Reactivating an active teacher keeps their link
- **GIVEN** a logged-in admin and an active teacher with an unused set-password link
- **WHEN** the admin reactivates the teacher
- **THEN** the response is 204 and the existing link still sets the password

### Requirement: R7 Single-use password links
A set-password or reset link SHALL let its holder set a new password once. It MUST be rejected after use, after 7 days, after a newer link for the account from an admin or the same issuer, and after the issuing teacher removes the student (student-enrolment R4). Other links of different issuers stay usable until one is used, which voids the others. A successful use SHALL start a session. A link for a deactivated account MUST be rejected with 401 `ACCOUNT_DEACTIVATED` and change nothing.

#### Scenario: accounts/R7-S1 Valid link sets the password
- **GIVEN** an unused set-password link issued 1 day ago
- **WHEN** its holder sets the password "new-password-1"
- **THEN** the response is 200, a session is started, and the account logs in with "new-password-1"

#### Scenario: accounts/R7-S2 Used link is rejected
- **GIVEN** a set-password link that was already used
- **WHEN** someone uses it again
- **THEN** the response is 410 and the password does not change

#### Scenario: accounts/R7-S3 Expired link is rejected
- **GIVEN** an unused link issued 8 days ago for an account with a password
- **WHEN** someone uses it to set a new password
- **THEN** the response is 410 and the old password still works

#### Scenario: accounts/R7-S4 Newer link replaces older one
- **GIVEN** two links issued for the same account by the same issuer, one after the other
- **WHEN** someone uses the older link
- **THEN** the response is 410 and the newer link still works

#### Scenario: accounts/R7-S5 Short password is rejected and link stays valid
- **GIVEN** an unused link
- **WHEN** its holder sets a 7-character password
- **THEN** the response is 400 and the link can still be used with a valid password

#### Scenario: accounts/R7-S6 Link for a deactivated account is rejected
- **GIVEN** an admin created a teacher and got a set-password link
- **WHEN** the admin deactivates the teacher and the link is then used to set a password
- **THEN** the response is 401 with code `ACCOUNT_DEACTIVATED`, the teacher still has no password, and no session is started

#### Scenario: accounts/R7-S7 Links from different issuers work until one is used
- **GIVEN** a student with a password, assigned to teacher A, with an unused reset link issued by an admin and a newer unused reset link issued by teacher A
- **WHEN** the teacher's link is used with a 7-character password, the admin's link is then used to set the password "admin-password-1", and the teacher's link to set the password "teacher-password-1"
- **THEN** the first response is 400, the admin's link response is 200, the teacher's link response is 410 with code `LINK_INVALID`, and the student logs in with "admin-password-1"

#### Scenario: accounts/R7-S8 A link is rejected after its issuer removes the student
- **GIVEN** a student without a password, assigned to teacher A, with an unused set-password link issued by teacher A
- **WHEN** teacher A removes the student and the link is then used to set the password "new-password-1"
- **THEN** the link response is 410 with code `LINK_INVALID`, the student has no password, and no session is started

### Requirement: R8 Admin issues password reset links
An admin SHALL be able to issue a reset link for any active account except their own. A deactivated account MUST get 409 `TARGET_ACCOUNT_DEACTIVATED`, the admin's own 409 `OWN_ACCOUNT`, an unknown id 404 `NOT_FOUND`; none stores or voids a link. A new link SHALL void every older unused link of the account (R7). The link is returned in `response` mode (R17), else mailed (R16). A reset MUST end the old password and other sessions; a session of an older session version MUST NOT work.

#### Scenario: accounts/R8-S1 Admin issues a reset link
- **GIVEN** a logged-in admin and a teacher account
- **WHEN** the admin requests a reset link for the teacher
- **THEN** the response is 201 with a link that starts with the configured base URL (`APP_BASE_URL`) and carries the token in the URL fragment

#### Scenario: accounts/R8-S2 Reset replaces the old password and ends sessions
- **GIVEN** a logged-in student and a reset link issued for them
- **WHEN** the link is used to set a new password
- **THEN** the old password gets 401 on login, the student's earlier session gets 401, and the session started by the link stays valid

#### Scenario: accounts/R8-S3 A session from an older session version is rejected
- **GIVEN** a logged-in teacher whose session still exists
- **WHEN** the account's session version is raised in the database without the session being touched
- **THEN** the teacher's next request gets 401

#### Scenario: accounts/R8-S4 Reset link for a deactivated account is rejected
- **GIVEN** a logged-in admin and a deactivated teacher with a password and an unused link
- **WHEN** the admin requests a reset link for the teacher
- **THEN** the response is 409 with code `TARGET_ACCOUNT_DEACTIVATED` (the account acted on is deactivated; `ACCOUNT_DEACTIVATED`, R2 and R7, names only the caller's own account), the teacher's existing link is still unused, and no other link is stored for the teacher

#### Scenario: accounts/R8-S5 Reset link for the admin's own account is rejected
- **GIVEN** a logged-in admin with an unused reset link for their own account, and a second admin account
- **WHEN** the admin requests a reset link for their own account and then for the second admin's account
- **THEN** the first response is 409 with code `OWN_ACCOUNT`, the admin's existing link is still unused, and no other link is stored for the admin; the second response is 201 with a link

#### Scenario: accounts/R8-S6 Admin's reset voids a teacher's link
- **GIVEN** a logged-in admin and a student with a password, assigned to teacher A, with an unused reset link issued by teacher A
- **WHEN** the admin requests a reset link for the student, the teacher's link is then used to set the password "teacher-password-1", and the admin's link to set the password "admin-password-1"
- **THEN** the admin's request returns 201, the teacher's link response is 410 with code `LINK_INVALID`, the admin's link response is 200, and the student logs in with "admin-password-1"

#### Scenario: accounts/R8-S7 Reset link for an unknown id is rejected
- **GIVEN** a logged-in admin and an id with no account
- **WHEN** the admin requests a reset link for that id
- **THEN** the response is 404 with code `NOT_FOUND` and no link is stored

#### Scenario: accounts/R8-S8 Reset link for a deactivated teacher with no password is rejected
- **GIVEN** a logged-in admin and a deactivated teacher who never set a password
- **WHEN** the admin requests a reset link for the teacher
- **THEN** the response is 409 with code `TARGET_ACCOUNT_DEACTIVATED` and no link is stored

### Requirement: R9 Profile
A logged-in user SHALL be able to change their name and time zone, and change their
password by giving the current one. The time zone MUST be a valid IANA zone name.
A teacher MAY also change their native language through `PATCH /api/me`. The field is
optional: a request without it, or with JSON `null`, keeps the stored value, for every role.
When present it has the rules of creation (R5), for every role: whitespace around it is
ignored; "" or a blank string is `REQUIRED`, an array, object, number or boolean
`INVALID_TYPE`, a code not in the list `INVALID_FORMAT`; it is checked with name and time zone
and all failing validation fields are reported at once (a JSON type error stops at the first
field, as in api-errors), and a failed request changes nothing. A valid code is saved for a
teacher; for a student or an admin it is ignored: no error, the stored value does not change
(an admin stays without a language). A teacher's change never touches another account's language.
A successful password change MUST end the account's other sessions and invalidate its
unused password links; the session that made the change stays valid under a new session
id, so a copy of the old id stops working. A password change
that races a revocation MUST lose: it changes nothing and the session gets 401.

#### Scenario: accounts/R9-S1 Update name and time zone
- **GIVEN** a logged-in student
- **WHEN** the student sets name "Ivan P." and time zone "Asia/Dubai"
- **THEN** the current-user endpoint returns the new name and time zone

#### Scenario: accounts/R9-S2 Invalid time zone is rejected
- **GIVEN** a logged-in student
- **WHEN** the student sets time zone "Mars/Olympus"
- **THEN** the response is 400 and the time zone does not change

#### Scenario: accounts/R9-S3 Password change needs the current password
- **GIVEN** a logged-in teacher
- **WHEN** the teacher changes the password giving a wrong current password
- **THEN** the response is 400 and the old password still works

#### Scenario: accounts/R9-S4 Password change ends other sessions
- **GIVEN** a teacher logged in on two devices
- **WHEN** the teacher changes the password on the first device, giving the correct current password
- **THEN** the response is 204, the second device's session gets 401, the first device's session still works, and the teacher logs in with the new password

#### Scenario: accounts/R9-S5 Password change invalidates unused links
- **GIVEN** a logged-in teacher with an unused reset link
- **WHEN** the teacher changes the password, and the link is then used
- **THEN** using the link returns 410 and the new password still works

#### Scenario: accounts/R9-S6 Password change from an outdated session changes nothing
- **GIVEN** a teacher whose session version was raised after the session's check, so the change holds an older version
- **WHEN** the password change runs with that older version
- **THEN** it is rejected with 401, the old password still works, and the session version does not change

#### Scenario: accounts/R9-S7 Password change replaces the session id
- **GIVEN** a logged-in teacher and a copy of the same session cookie
- **WHEN** the teacher changes the password
- **THEN** the copy gets 401 and the teacher's client, with the cookie from the response, gets 200

#### Scenario: accounts/R9-S8 An over-long current password counts as wrong
- **GIVEN** a logged-in teacher
- **WHEN** the teacher changes the password giving a current password of 40 Cyrillic characters (80 bytes)
- **THEN** the response is 400 with code `WRONG_PASSWORD` and the old password still works

#### Scenario: accounts/R9-S9 A parallel request cannot undo the session replacement
- **GIVEN** a logged-in teacher and a parallel request that loaded the session before the password change
- **WHEN** the teacher changes the password, and the parallel request then saves its copy of the session
- **THEN** the teacher's client, with the cookie from the response, gets 200 and the old session cookie gets 401

#### Scenario: accounts/R9-S10 An over-long ASCII current password counts as wrong
- **GIVEN** a logged-in teacher
- **WHEN** the teacher changes the password giving a current password of 73 ASCII characters
- **THEN** the response is 400 with code `WRONG_PASSWORD` and the old password still works

#### Scenario: accounts/R9-S11 A name of only Unicode spaces is rejected
- **GIVEN** a logged-in teacher
- **WHEN** the teacher sets the name to a single U+2003 space
- **THEN** the response is 400 and the name does not change

#### Scenario: accounts/R9-S12 A teacher changes their native language
- **GIVEN** a logged-in teacher with native language "en"
- **WHEN** the teacher updates the profile with the name "Anna S.", the time zone "Asia/Dubai" and the native language " ru ", and then reads the current user
- **THEN** the update returns 200 with `nativeLanguage` "ru", and the current user shows "ru", "Anna S." and "Asia/Dubai"

#### Scenario: accounts/R9-S13 Omitting the native language or sending null keeps it
- **GIVEN** a logged-in teacher with native language "pl"
- **WHEN** the teacher updates the profile with a new name and time zone and, in turn, no native language and the native language `null`
- **THEN** both responses are 200 with `nativeLanguage` "pl", and the new name and time zone are saved

#### Scenario: accounts/R9-S14 An invalid language changes nothing
- **GIVEN** a logged-in teacher with the name "Anna" and native language "en", a logged-in student with native language "ru" and a logged-in admin
- **WHEN** each updates the profile with a valid new name and time zone and, in turn, the native language: ""; "  "; "xx"; "SR"; `["sr"]`; `{"code": "sr"}`; `5`; `true`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "nativeLanguage", code: "REQUIRED"}]` for the first two, `INVALID_FORMAT` for "xx" and "SR", and `INVALID_TYPE` for the last four, and the names are unchanged, the teacher's native language is still "en", the student's "ru" and the admin has none

#### Scenario: accounts/R9-S15 All failing fields are reported together
- **GIVEN** a logged-in teacher
- **WHEN** the teacher updates the profile with a blank name, a valid time zone and the native language "xx"
- **THEN** the response is 400 with `errors` exactly `[{field: "name", code: "REQUIRED"}, {field: "nativeLanguage", code: "INVALID_FORMAT"}]`

#### Scenario: accounts/R9-S16 A student's or an admin's valid language is ignored
- **GIVEN** a logged-in student with native language "ru" and a logged-in admin
- **WHEN** each updates the profile with a valid new name and time zone and, in turn, the native language: none; `null`; "de"
- **THEN** all six responses are 200, the student's show `nativeLanguage` "ru", the admin's have no `nativeLanguage` property, and the new names are saved

#### Scenario: accounts/R9-S17 A teacher's change does not touch other accounts
- **GIVEN** a logged-in teacher with native language "en", their student with native language "sr", another teacher with native language "fr" and an admin
- **WHEN** the teacher updates the profile with the native language "de"
- **THEN** the response is 200 with the native language "de", the teacher has "de", and the student, the other teacher and the admin still have "sr", "fr" and no language

### Requirement: R10 Login timing does not reveal accounts
Response time MUST NOT reveal whether an email has an account or whether the account has
a password. Every login request that passes validation SHALL run exactly one password hash
check, at the cost used for new passwords, even when there is no stored hash to check,
except a request rejected by the login rate limits (R14, R15), which runs no hash check.

#### Scenario: accounts/R10-S1 A login with no real hash to check still runs one hash check
- **GIVEN** an active teacher with a password, an active teacher with no password and a deactivated teacher with no password
- **WHEN** someone logs in with an email that has no account, with each no-password teacher's email and any password, and with the first teacher's email and a password of 73 ASCII characters
- **THEN** each login runs exactly one password hash check, at the cost used for new passwords

### Requirement: R11 Account fields have one rule
Name, email, time zone and a teacher's native language SHALL follow the same rules wherever an account is created or
changed. Whitespace around a name or email SHALL be ignored before they are checked and
stored, including invisible characters around a name. The native language has the value rule of R5 in
creation and in the profile (R9); the only difference is that the profile may omit it or send `null`, which keeps the stored value.
A name MUST contain a letter or
digit and MUST NOT contain line breaks, control or text-direction characters.

#### Scenario: accounts/R11-S1 Limits apply to teacher creation
- **GIVEN** a logged-in admin
- **WHEN** the admin creates a teacher with a name of 201 characters, an email of 321 characters, a blank email, a blank time zone, no time zone, and a name of only "\u00A0"
- **THEN** each response is 400 with code `VALIDATION_FAILED`, and no account is created

#### Scenario: accounts/R11-S2 Limits apply to the profile
- **GIVEN** a logged-in teacher
- **WHEN** the teacher updates the profile with a name of 201 characters, a blank time zone, no time zone, and a name of only "\u00A0"
- **THEN** each response is 400 with code `VALIDATION_FAILED`, and the profile is unchanged

#### Scenario: accounts/R11-S3 Whitespace around values is ignored
- **GIVEN** a logged-in admin and a logged-in teacher
- **WHEN** the admin creates a teacher with a 199-character name followed by two spaces and email " anna@example.com ", and the teacher updates the profile with a 199-character name followed by two spaces
- **THEN** both responses are successful, and the stored names and email have no surrounding whitespace

#### Scenario: accounts/R11-S4 Invisible characters around a name are removed
- **GIVEN** a logged-in admin
- **WHEN** the admin creates a teacher with the name "\u00A0Анна\u200B\u202F"
- **THEN** the response is 201 and the stored name is "Анна"

#### Scenario: accounts/R11-S5 Names that only look filled or hide characters are rejected
- **GIVEN** a logged-in admin
- **WHEN** the admin creates a teacher with each of the names "\u3164", "\u2800", "\u034F", "Anna\u202Exyz" and "A\nB"
- **THEN** each response is 400 with code `VALIDATION_FAILED`, and no account is created

#### Scenario: accounts/R11-S6 The native language has one rule in creation and in the profile
- **GIVEN** a logged-in admin and a logged-in teacher with native language "en"
- **WHEN** the admin creates teachers and the teacher updates the profile, each with the native language "xx", then "SR", then "  ", then `["sr"]`, and otherwise valid fields
- **THEN** the creation and the profile responses are 400 with the same `errors` for each value (`INVALID_FORMAT`, `INVALID_FORMAT`, `REQUIRED`, `INVALID_TYPE`), and nothing is created or changed

### Requirement: R12 Teacher list shows whether a password is set
`GET /api/admin/teachers` SHALL return a page `{items, total}` of the teachers (list-paging R1); `q` matches a teacher's name or email. Teachers are ordered by name, ignoring case and following each alphabet, then by `id`. Each item of the list SHALL have the teacher's `nativeLanguage` and a boolean `hasPassword`: `false` until
the teacher sets a password, `true` afterwards. It does not depend on whether the teacher
is active. The list MUST NOT return the password hash.

#### Scenario: accounts/R12-S1 Admin sees no password set
- **GIVEN** a logged-in admin and a teacher the admin created, who has not set a password
- **WHEN** the admin lists teachers
- **THEN** the teacher's list item has `hasPassword` equal to `false`

#### Scenario: accounts/R12-S2 Admin sees a password has been set
- **GIVEN** a logged-in admin and a teacher the admin created, who set a password with the set-password link from the creation
- **WHEN** the admin lists teachers
- **THEN** the teacher's list item has `hasPassword` equal to `true`, and its fields are exactly `id`, `name`, `email`, `role`, `timeZone`, `nativeLanguage`, `active` and `hasPassword`

#### Scenario: accounts/R12-S3 Deactivated teachers keep their password status
- **GIVEN** a logged-in admin, a deactivated teacher with a password and a deactivated teacher who never set one
- **WHEN** the admin lists teachers
- **THEN** `hasPassword` is `true` for the first teacher and `false` for the second

#### Scenario: accounts/R12-S4 Admin searches teachers by name or email
- **GIVEN** a logged-in admin and the teachers "Анна Петрова" (anna@example.com), "Boris Smith" (petrov.b@example.com) and "Clara Jones" (clara@example.com)
- **WHEN** the admin lists teachers with `q` "петр", and then with `q` "PETROV.B@"
- **THEN** the first response is 200 with `items` "Анна Петрова" only and `total` 1, the second is 200 with `items` "Boris Smith" only and `total` 1, and the admin account is in neither

#### Scenario: accounts/R12-S5 Teachers are ordered by name across alphabets
- **GIVEN** a logged-in admin and the teachers "Boris", "anna", "Ёлка", "Анна" and "яна"
- **WHEN** the admin lists teachers
- **THEN** the names in `items` are "anna", "Boris", "Анна", "Ёлка", "яна" in that order, and `total` is 5

### Requirement: R13 A teacher's native language is enforced by the database
The database SHALL enforce who has a native language: none for an admin, one from the
language list (languages R1) for every student and every teacher. The migration SHALL give
existing teachers `en` and leave students' and admins' values as they are.

#### Scenario: accounts/R13-S1 The database enforces who has a language
- **GIVEN** the migrated database
- **WHEN** rows are inserted directly for a teacher with no language, a student with no language, an admin with the language "en", a teacher with the language "xx", and then for a teacher with "en", a student with "en" and an admin with no language
- **THEN** the first four inserts are rejected and the last three succeed

### Requirement: R14 Login is rate limited per client IP
`POST /api/auth/login` SHALL be limited per client IP key, 30 attempts per 10 minutes by default. The key is the IPv4 address (also IPv4-mapped IPv6) or the IPv6 /64 prefix, for every IP limiter; a zone id is dropped, an unparsable one keyed raw. Every attempt counts, rejected ones too. An attempt over the limit MUST get 429 `RATE_LIMITED` with `Retry-After` in whole seconds, before CSRF, validation and any password check, and start no session. A full key store lets a new key through uncounted.

#### Scenario: accounts/R14-S1 Attempt over the limit is rejected
- **GIVEN** a login IP limit of 2 attempts per 10 minutes and an active teacher with a password
- **WHEN** a client from one IP logs in twice with a wrong password, and then with the correct password
- **THEN** the first two responses are 401 with code `INVALID_CREDENTIALS`, the third is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600, and no session is started

#### Scenario: accounts/R14-S2 Successful logins count too
- **GIVEN** a login IP limit of 2 attempts per 10 minutes and an active teacher with a password
- **WHEN** a client from one IP logs in successfully twice and then a third time
- **THEN** the first two responses are 200 and the third is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R14-S3 Limit is per IP and per endpoint
- **GIVEN** a login IP limit of 2 attempts per 10 minutes, an active teacher with a password, and a client from IP 1 that has used up the limit
- **WHEN** a client from IP 2 logs in with the correct password, the client from IP 1 requests the join-link preview, and then the client from IP 1 logs in with the correct password
- **THEN** the login from IP 2 is 200, the preview from IP 1 is not 429, and the login from IP 1 is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R14-S4 Limit resets after the window
- **GIVEN** a login IP limit of 2 attempts per 10 minutes, an active teacher with a password, and a client that has used up the limit
- **WHEN** the client logs in with the correct password before the window ends, then 10 minutes pass and the client logs in with the correct password again
- **THEN** the first response is 429 with code `RATE_LIMITED` and the second is 200

#### Scenario: accounts/R14-S5 A limited attempt runs no password check
- **GIVEN** a login IP limit of 2 attempts per 10 minutes, an active teacher with a password, and a client that has used up the limit
- **WHEN** the client logs in with the teacher's email and the correct password
- **THEN** the response is 429 with code `RATE_LIMITED` and no password hash check runs

#### Scenario: accounts/R14-S6 A limited attempt without a CSRF token still gets 429
- **GIVEN** a login IP limit of 2 attempts per 10 minutes and a client that has used up the limit
- **WHEN** the client sends a login request without a CSRF token
- **THEN** the response is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600

#### Scenario: accounts/R14-S7 An IPv6 client is limited by its /64 prefix
- **GIVEN** a login IP limit of 2 attempts per 10 minutes and an active teacher with a password
- **WHEN** a client logs in twice from one IPv6 address, then from another address in the same /64, and then from an address in a different /64, all with the correct password
- **THEN** the first two responses are 200, the third is 429 with code `RATE_LIMITED`, and the fourth is 200

#### Scenario: accounts/R14-S8 A full IP store lets a new IP through
- **GIVEN** a login IP limit of 2 attempts per 10 minutes, `teachdash.rate-limit.max-keys` of 1, an active teacher with a password, and a client from IP 1 that has used up the limit and filled the store
- **WHEN** a client from IP 2 logs in with the correct password, and then the client from IP 1 logs in with the correct password
- **THEN** the login from IP 2 is 200, not 429, and the login from IP 1 is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R14-S9 A limited login with an invalid body still gets 429
- **GIVEN** a login IP limit of 2 attempts per 10 minutes and a client that has used up the limit
- **WHEN** the client sends a login request with an invalid body
- **THEN** the response is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600

### Requirement: R15 Failed logins are limited per email and IP
`POST /api/auth/login` SHALL count failed logins per pair of normalised email and IP key (R14) and per email from any IP (defaults: 10 and 100 per 15 minutes). A login at either limit MUST get 429 `RATE_LIMITED` with `Retry-After` (the IP limit's, else the longer), with no password check or count. A request rejected by the IP limit, CSRF or validation counts nothing. Only `INVALID_CREDENTIALS` counts; success resets both. A full store evicts the soonest-ending entry, one below its limit first.

#### Scenario: accounts/R15-S1 Failures lock the pair, not other IPs
- **GIVEN** a login pair limit of 2 failures per 15 minutes, a high email limit and IP limit, and two active teachers with passwords
- **WHEN** a client from IP 1 logs in twice with the first teacher's email and a wrong password, and then with that email and the correct password, and then a client from IP 2 logs in with that email and the correct password, and with the second teacher's email and the correct password from IP 1
- **THEN** the first two responses are 401 with code `INVALID_CREDENTIALS`, the third is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 900, and the fourth and fifth are 200

#### Scenario: accounts/R15-S2 An unregistered email gets the same 429
- **GIVEN** a login email limit of 2 failures per 15 minutes, a high pair limit and IP limit, and an active teacher with a password
- **WHEN** a client logs in three times with the teacher's email and a wrong password, and three times with an email that has no account
- **THEN** the third response for each email is 429 with code `RATE_LIMITED`, with the same status, code and a `Retry-After` header between 1 and 900

#### Scenario: accounts/R15-S3 A successful login resets the email counter
- **GIVEN** a login email limit of 3 failures per 15 minutes, a high pair limit and IP limit, and an active teacher with a password
- **WHEN** someone logs in twice with a wrong password, then with the correct password, then twice more with a wrong password, and then with the correct password, and then three more times with a wrong password and once with the correct password
- **THEN** the responses are 401, 401, 200, 401, 401 and 200, and then 401, 401, 401 and 429

#### Scenario: accounts/R15-S4 A limited attempt does not extend the lock
- **GIVEN** a login email limit of 2 failures per 15 minutes, a high pair limit and IP limit, an active teacher with a password, and two failed logins at the start of the window
- **WHEN** a login with the correct password is sent after 10 minutes, and another one after 15 minutes
- **THEN** the first is 429 with code `RATE_LIMITED` and a `Retry-After` header between 250 and 300, and the second is 200

#### Scenario: accounts/R15-S5 A limited attempt runs no password check
- **GIVEN** a login email limit of 2 failures per 15 minutes, a high pair limit and IP limit, an active teacher with a password, and two failed logins
- **WHEN** someone logs in with the teacher's email and the correct password
- **THEN** the response is 429 with code `RATE_LIMITED` and no password hash check runs

#### Scenario: accounts/R15-S6 The email key ignores case and surrounding spaces
- **GIVEN** a login email limit of 2 failures per 15 minutes, a high pair limit and IP limit, and an active teacher "anna@example.com" with a password
- **WHEN** someone logs in with a wrong password as "Anna@Example.com", then as " anna@example.com ", and then as "ANNA@example.com" with the correct password
- **THEN** the first two responses are 401 and the third is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R15-S7 A deactivated account's correct password neither counts nor resets
- **GIVEN** a login email limit of 2 failures per 15 minutes, a high pair limit and IP limit, and a deactivated teacher with a password
- **WHEN** someone logs in with a wrong password, then three times with the correct password, then with a wrong password twice more
- **THEN** the responses are 401 `INVALID_CREDENTIALS`, three times 401 `ACCOUNT_DEACTIVATED`, then 401 `INVALID_CREDENTIALS` and 429 `RATE_LIMITED`

#### Scenario: accounts/R15-S8 A locked email gets 429 even for a deactivated account
- **GIVEN** a login email limit of 2 failures per 15 minutes, a high pair limit and IP limit, and a deactivated teacher with a password who has two failed logins
- **WHEN** someone logs in with the teacher's email and the correct password
- **THEN** the response is 429 with code `RATE_LIMITED`, not `ACCOUNT_DEACTIVATED`

#### Scenario: accounts/R15-S9 A full store still records a new email
- **GIVEN** a login email limit of 2 failures per 15 minutes, a high pair limit, `teachdash.rate-limit.max-keys` of 1, a login IP limit of 4 attempts per 10 minutes, an active teacher with a password, and one failed login from the same IP for another email that fills the store
- **WHEN** a client logs in twice with the teacher's email and a wrong password, and then once more
- **THEN** the first two responses are 401 with code `INVALID_CREDENTIALS` and the third is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R15-S10 The email limit blocks every IP
- **GIVEN** a login pair limit of 2 and an email limit of 4 failures per 15 minutes, a high IP limit, and an active teacher with a password
- **WHEN** clients from IP 1 and from IP 2 each log in twice with the teacher's email and a wrong password, and then a client from IP 3 logs in with that email and the correct password
- **THEN** the four failures are 401 with code `INVALID_CREDENTIALS` and the last response is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 900

#### Scenario: accounts/R15-S11 Parallel failures cannot exceed the limit
- **GIVEN** a login email limit of 3 failures per 15 minutes, a high pair limit, a login IP limit of 1000 attempts per 10 minutes, and an active teacher with a password
- **WHEN** 20 logins with the teacher's email and a wrong password are sent in parallel from distinct IPs
- **THEN** exactly 3 responses are 401 with code `INVALID_CREDENTIALS` and exactly 17 are 429 with code `RATE_LIMITED`

#### Scenario: accounts/R15-S12 A successful login resets the pair counter
- **GIVEN** a login pair limit of 2 failures per 15 minutes, a high email limit and IP limit, and an active teacher with a password
- **WHEN** a client from one IP logs in with a wrong password, then with the correct password, then twice with a wrong password, and then with the correct password
- **THEN** the responses are 401, 200, 401, 401 and 429 with code `RATE_LIMITED`

#### Scenario: accounts/R15-S13 The longer Retry-After wins
- **GIVEN** a login pair limit of 2 and an email limit of 3 failures per 15 minutes, a high IP limit, and an active teacher with a password
- **WHEN** a client from IP 2 logs in once with a wrong password, 10 minutes pass, a client from IP 1 logs in twice with a wrong password, and then logs in with the correct password
- **THEN** the last response is 429 with code `RATE_LIMITED` and a `Retry-After` header between 850 and 900

#### Scenario: accounts/R15-S14 A locked email stays locked after the store is flooded
- **GIVEN** a login email limit of 2 failures per 15 minutes, a high pair limit and IP limit, `teachdash.rate-limit.max-keys` of 2, and an active teacher with a password who has two failed logins
- **WHEN** 1 minute passes, a client logs in once with a wrong password for a second email, then once for a third email, and then logs in with the teacher's email and the correct password
- **THEN** the failures for the second and third email are 401 with code `INVALID_CREDENTIALS` and the last response is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R15-S15 A pair rejection does not count for the email
- **GIVEN** a login pair limit of 2 and an email limit of 3 failures per 15 minutes, a high IP limit, and an active teacher with a password
- **WHEN** a client from IP 1 logs in twice with the teacher's email and a wrong password, and then once more with a wrong password, and then a client from IP 2 logs in with that email and a wrong password, and then with the correct password
- **THEN** the responses are 401, 401, 429, 401 and 429, and each 429 has code `RATE_LIMITED`

#### Scenario: accounts/R15-S16 Parallel failures from one IP cannot exceed the pair limit
- **GIVEN** a login pair limit of 3 failures per 15 minutes, a high email limit, a login IP limit of 1000 attempts per 10 minutes, and an active teacher with a password
- **WHEN** 20 logins with the teacher's email and a wrong password are sent in parallel from one IP
- **THEN** exactly 3 responses are 401 with code `INVALID_CREDENTIALS` and exactly 17 are 429 with code `RATE_LIMITED`

#### Scenario: accounts/R15-S17 An email rejection does not count for the pair
- **GIVEN** a login email limit of 2 failures per 5 minutes, a login pair limit of 3 failures per 15 minutes, a high IP limit, and an active teacher with a password
- **WHEN** a client from IP 1 logs in three times with the teacher's email and a wrong password, and after 5 minutes twice more with a wrong password
- **THEN** the responses are 401, 401 and 429 with code `RATE_LIMITED`, then 401 and 429 with code `RATE_LIMITED` (the pair has 3 failures, the rejected attempt not among them)

#### Scenario: accounts/R15-S18 A login rejected by CSRF or validation does not count
- **GIVEN** a login pair limit of 2 and an email limit of 2 failures per 15 minutes, a high IP limit, and an active teacher with a password
- **WHEN** a client logs in with the teacher's email twice without a CSRF token and twice with an invalid body, then with a wrong password, and then with the correct password
- **THEN** the first two responses are 403, the next two are 400, and then 401 with code `INVALID_CREDENTIALS` and 200

#### Scenario: accounts/R15-S19 The IP limit wins when an email limit is hit too
- **GIVEN** a login IP limit of 3 attempts per 10 minutes, a login pair limit and an email limit of 2 failures per 15 minutes, and an active teacher with a password
- **WHEN** a client logs in twice with the teacher's email and a wrong password, and then twice with the correct password
- **THEN** the first two responses are 401 with code `INVALID_CREDENTIALS`, the third is 429 with code `RATE_LIMITED` and a `Retry-After` header between 850 and 900, and the fourth is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600

### Requirement: R16 Admin-issued links are mailed in smtp mode
In `smtp` mode (R17), creating a teacher, reactivating one with no password and an admin's reset link for any account SHALL mail the link to the account's address in `en` or `ru` (mail R3), queued in the transaction of the link. The response SHALL carry `mailedTo` and no link. A throttled mail answers 429 `RATE_LIMITED`, an address mail refuses 422 `EMAIL_NOT_DELIVERABLE` after the older checks; both store nothing. Only an admin may call these. A new reset link recovers a failed mail job.

#### Scenario: accounts/R16-S1 Creating a teacher mails a set-password link and returns no link
- **GIVEN** `smtp` mode, a logged-in admin and a new address "anna.r16s1@example.com"
- **WHEN** the admin creates a teacher with that email and the native language "en", the worker runs due jobs, and the mailed link is used to set the password "new-password-1"
- **THEN** the response is 201 with exactly the properties `id` and `mailedTo` ("anna.r16s1@example.com"), one mail goes to that address with an English text and a link that starts with `APP_BASE_URL` followed by `/set-password#token=`, the password response is 200 and the teacher logs in with "new-password-1"

#### Scenario: accounts/R16-S2 A Russian-speaking teacher gets the Russian text
- **GIVEN** `smtp` mode and a logged-in admin
- **WHEN** the admin creates a teacher with the native language "ru" and the worker runs due jobs
- **THEN** the mail's subject and body are in Russian and carry a set-password link

#### Scenario: accounts/R16-S3 Reactivating a teacher with no password mails a set-password link
- **GIVEN** `smtp` mode, a logged-in admin and a deactivated teacher who never set a password
- **WHEN** the admin reactivates the teacher, the worker runs due jobs, and the mailed link is used to set a password
- **THEN** the reactivation is 200 with exactly the property `mailedTo` (the teacher's address), one set-password mail is sent to it, and the link sets the password

#### Scenario: accounts/R16-S4 Reactivating a teacher who has a password mails nothing
- **GIVEN** `smtp` mode, a logged-in admin and a deactivated teacher with a password
- **WHEN** the admin reactivates the teacher and the worker runs due jobs
- **THEN** the response is 204 with no body, no mail is sent, and no `mail.send` job exists for the teacher's address

#### Scenario: accounts/R16-S5 A reset link is mailed and not returned
- **GIVEN** `smtp` mode, a logged-in admin and a teacher with a password
- **WHEN** the admin requests a reset link for the teacher, the worker runs due jobs, and the mailed link is used to set the password "reset-password-1"
- **THEN** the response is 202 with exactly the property `mailedTo` (the teacher's address), one reset-password mail is sent to it with a link that starts with `APP_BASE_URL` followed by `/set-password#token=`, and the teacher logs in with "reset-password-1" and not with the old password

#### Scenario: accounts/R16-S6 The reset mail follows the account's language
- **GIVEN** `smtp` mode, a logged-in admin, a student whose native language is "ru", and a second admin account (which has no native language)
- **WHEN** the admin requests a reset link for the student and for the second admin, and the worker runs due jobs
- **THEN** both responses are 202 with `mailedTo`, the student's mail is in Russian and the second admin's mail is in English

#### Scenario: accounts/R16-S7 Resending voids the older link
- **GIVEN** `smtp` mode, a logged-in admin and a teacher with a password
- **WHEN** the admin requests a reset link for the teacher twice and the worker runs due jobs
- **THEN** two mails are sent to the teacher, the link of the first mail gets 410 with code `LINK_INVALID`, and the link of the second mail sets a password

#### Scenario: accounts/R16-S8 A refused reset queues no mail
- **GIVEN** `smtp` mode, a logged-in admin, a deactivated teacher with a password, a second admin account and an id with no account
- **WHEN** the admin requests a reset link for the deactivated teacher, for the admin's own account and for the unknown id, and the worker runs due jobs
- **THEN** the responses are 409 `TARGET_ACCOUNT_DEACTIVATED`, 409 `OWN_ACCOUNT` and 404 `NOT_FOUND`, no mail is sent, and no `mail.send` job exists for these addresses

#### Scenario: accounts/R16-S9 A throttled address cannot get a new teacher
- **GIVEN** `smtp` mode, a logged-in admin and an address that has already used its 5 mails of the hour (mail R3)
- **WHEN** the admin creates a teacher with that email
- **THEN** the response is 429 with code `RATE_LIMITED` and a `Retry-After` header, no account is created, and no mail is sent

#### Scenario: accounts/R16-S10 A throttled address cannot reactivate a teacher
- **GIVEN** `smtp` mode, a logged-in admin and a deactivated teacher who never set a password, whose address has already used its 5 mails of the hour
- **WHEN** the admin reactivates the teacher
- **THEN** the response is 429 with code `RATE_LIMITED`, the teacher is still deactivated, no link is stored, and no mail is sent

#### Scenario: accounts/R16-S11 A throttled address keeps its older link
- **GIVEN** `smtp` mode, a logged-in admin, a teacher with an unused reset link, and the teacher's address has already used its 5 mails of the hour
- **WHEN** the admin requests a reset link for the teacher
- **THEN** the response is 429 with code `RATE_LIMITED`, no new link is stored, the older link still sets the password, and no mail is sent

#### Scenario: accounts/R16-S12 Mail not configured leaves a failed job and no visible link
- **GIVEN** `smtp` mode with `MAIL_HOST` blank (`@TestPropertySource`) and a logged-in admin
- **WHEN** the admin creates a teacher and the worker runs due jobs
- **THEN** the response is 201 with `id` and `mailedTo` and no link, the teacher exists, the job is `failed` with `last_error` `MAIL_NOT_CONFIGURED` and its payload erased, and no mail is sent

#### Scenario: accounts/R16-S15 A new reset link recovers a failed mail
- **GIVEN** `smtp` mode with `MAIL_HOST` blank (`@TestPropertySource`), a logged-in admin and a teacher created by the admin, whose set-password job ended `failed`
- **WHEN** the admin requests a reset link for the teacher and the worker runs due jobs
- **THEN** the response is 202 with `mailedTo` and no link, a second `mail.send` job exists for the teacher's address, and the older set-password link is void

#### Scenario: accounts/R16-S16 An address the mail queue cannot take stores nothing
- **GIVEN** `smtp` mode, a logged-in admin, a create request with the email `"a,b"@example.com`, a deactivated teacher who never set a password with the email `"c,d"@example.com`, and a teacher with a password and an older link with the email `"e,f"@example.com`
- **WHEN** the admin creates a teacher with that email, reactivates the first account and requests a reset link for the second
- **THEN** all three responses are 422 with code `EMAIL_NOT_DELIVERABLE`, no account is created, the first teacher is still deactivated with no link stored, the second keeps its older link and no link is stored, and no `mail.send` job exists

#### Scenario: accounts/R16-S13 Teachers and students cannot call the three endpoints
- **GIVEN** `smtp` mode, a logged-in teacher and a logged-in student
- **WHEN** each calls `POST /api/admin/teachers`, `POST /api/admin/teachers/{id}/reactivate` and `POST /api/admin/users/{id}/reset-link`
- **THEN** all six responses are 403, nothing changes and no mail is sent

#### Scenario: accounts/R16-S14 Without a session the three endpoints answer 401
- **GIVEN** `smtp` mode and no session
- **WHEN** a client calls the three endpoints
- **THEN** all three responses are 401 and no mail is sent

### Requirement: R17 Delivery mode and the start-up guard
`teachdash.mail.delivery` SHALL be `smtp` (the default) or `response`. In `response` mode nothing is mailed and the endpoints that issue a set-password link (R16, R22, R23 and student-enrolment R1 and R12) return it, as does any other that uses the same mode check. The application MUST refuse to start with `response` unless the `APP_BASE_URL` scheme is `http` and its host, parsed as a URI, is `localhost`, `127.0.0.1` or `[::1]` (case-insensitive), and with a blank or unknown mode value. Scenarios of other requirements without a mode run in `response` mode.

#### Scenario: accounts/R17-S1 Response mode returns the links and mails nothing
- **GIVEN** `response` mode, a logged-in admin, and a logged-in teacher A with a student assigned to them
- **WHEN** the admin creates a teacher (`POST /api/admin/teachers`), reactivates a deactivated teacher with no password (`POST /api/admin/teachers/{id}/reactivate`) and requests a reset link (`POST /api/admin/users/{id}/reset-link`), teacher A registers a student with a new email (`POST /api/teacher/students`) and requests a reset link for the assigned student (`POST /api/teacher/students/{id}/reset-link`; student-enrolment R1, R12), and the worker runs due jobs
- **THEN** the admin's responses are 201 with `id` and `setPasswordLink`, 200 with `setPasswordLink` and 201 with `link`, teacher A's responses are 201 with `id` and `setPasswordLink` and 201 with `link`, none has `mailedTo`, and no mail is sent and no `mail.send` job exists

#### Scenario: accounts/R17-S2 The default mode is smtp
- **GIVEN** a configuration with no `teachdash.mail.delivery` value
- **WHEN** the delivery properties are bound
- **THEN** the mode is `smtp`

#### Scenario: accounts/R17-S3 Response mode with an https base URL stops start-up
- **GIVEN** `teachdash.mail.delivery=response`
- **WHEN** the application starts with `APP_BASE_URL` "https://teachdash.example", " HTTPS://teachdash.example", "https://localhost" and "HTTPS://127.0.0.1" in turn
- **THEN** all four starts fail with a message that names `teachdash.mail.delivery` and `APP_BASE_URL`

#### Scenario: accounts/R17-S4 Allowed combinations start
- **GIVEN** no other problem in the configuration
- **WHEN** the application starts with `response` and "http://localhost:5173", and with `smtp` and "https://teachdash.example"
- **THEN** both starts succeed

#### Scenario: accounts/R17-S5 An unknown or blank mode stops start-up
- **GIVEN** `teachdash.mail.delivery` set in turn to "mail" and to a blank value
- **WHEN** the application starts with each
- **THEN** the start fails

#### Scenario: accounts/R17-S6 The teacher's student endpoints mail the links in smtp mode
- **GIVEN** `smtp` mode and a logged-in teacher
- **WHEN** the teacher registers a student with a new email and requests a reset link for that student (student-enrolment R1, R12), and the worker runs due jobs
- **THEN** the responses are 201 with exactly `id` and `mailedTo` and 202 with exactly `mailedTo`, neither has a link, and one set-password mail and one reset-password mail are sent to the student's address

#### Scenario: accounts/R17-S7 Response mode with a host that is not loopback stops start-up
- **GIVEN** `teachdash.mail.delivery=response`
- **WHEN** the application starts with `APP_BASE_URL` "http://school.example" and, in turn, "http://192.168.1.10:8081"
- **THEN** both starts fail with a message that names `teachdash.mail.delivery` and `APP_BASE_URL`

#### Scenario: accounts/R17-S8 A host that only looks like loopback stops start-up
- **GIVEN** `teachdash.mail.delivery=response`
- **WHEN** the application starts with `APP_BASE_URL` "http://localhost.evil.example" and, in turn, "http://localhost@evil.example"
- **THEN** both starts fail with a message that names `teachdash.mail.delivery` and `APP_BASE_URL`

#### Scenario: accounts/R17-S9 Loopback hosts start in response mode
- **GIVEN** `teachdash.mail.delivery=response` and no other problem in the configuration
- **WHEN** the application starts with `APP_BASE_URL` "http://127.0.0.1:5173", "http://[::1]:8081" and "HTTP://LOCALHOST:8081" in turn
- **THEN** all three starts succeed

#### Scenario: accounts/R17-S10 A base URL with no host or that cannot be parsed stops start-up
- **GIVEN** `teachdash.mail.delivery=response`
- **WHEN** the application starts with `APP_BASE_URL` "localhost:8081" (no scheme), a blank value, "http://school example" (cannot be parsed) and "http:///x" (no host) in turn
- **THEN** all four starts fail with a message that names `teachdash.mail.delivery` and `APP_BASE_URL`

#### Scenario: accounts/R17-S12 A scheme other than http stops start-up
- **GIVEN** `teachdash.mail.delivery=response`
- **WHEN** the application starts with `APP_BASE_URL` "ftp://localhost" and, in turn, "//localhost"
- **THEN** both starts fail with a message that names `teachdash.mail.delivery` and `APP_BASE_URL`

#### Scenario: accounts/R17-S11 Smtp mode starts on any base URL
- **GIVEN** `smtp` mode and no other problem in the configuration
- **WHEN** the application starts with `APP_BASE_URL` "http://school.example" and, in turn, "https://teachdash.example"
- **THEN** both starts succeed

### Requirement: R26 A failure Spring wraps or answers itself returns the coded 500
A failure that reaches the servlet filter as a `ServletException`, and a failed write of a
response body before the response is committed, SHALL be answered with status 500, code
`INTERNAL_ERROR` and no `detail` or internal details. Every 500 built by the API exception
handler or `LastResortErrorFilter` carries that code. Error pages answered through `/error` are not covered.

#### Scenario: accounts/R26-S1 A wrapped failure returns the coded error
- **GIVEN** an endpoint whose exception handler fails itself, so the servlet wraps the failure in a `ServletException`
- **WHEN** a client calls the endpoint
- **THEN** the response is 500 with code `INTERNAL_ERROR` and no internal details in the body

#### Scenario: accounts/R26-S2 A failed response write returns the coded error
- **GIVEN** a logged-in admin, a teacher list over 16 KB, and a database that fails the first session save of the request and succeeds on the retry
- **WHEN** the admin requests the list
- **THEN** the response is 500 with code `INTERNAL_ERROR` and no internal details in the body, and no `detail` property

### Requirement: R27 The session check runs after the CSRF check
The session check SHALL run after the CSRF check. Its 500 response MUST carry the
security headers, and a POST, PUT, PATCH or DELETE without a valid CSRF token MUST be
refused with 403 `CSRF_INVALID` before any user lookup.

#### Scenario: accounts/R27-S1 The session check's 500 carries the security headers
- **GIVEN** a GET request with a session
- **WHEN** the user lookup fails during the session check
- **THEN** the response is 500 with code `INTERNAL_ERROR` and carries the security headers (`X-Content-Type-Options` and `X-Frame-Options`)

#### Scenario: accounts/R27-S2 A cross-site POST without a CSRF token costs no user lookup
- **GIVEN** a logged-in teacher
- **WHEN** a POST with the teacher's session cookie and no CSRF token is sent to an endpoint that changes data
- **THEN** the response is 403 with code `CSRF_INVALID` and the user table was not read for it

### Requirement: R28 A new password has at least 8 code points
A new password SHALL have at least 8 Unicode code points and at most 72 UTF-8 bytes. This
applies wherever a user sets a new password: through a link, in the profile, or when
joining through a join link. A shorter password MUST be rejected with 400
`VALIDATION_FAILED` and field code `TOO_SHORT`.

#### Scenario: accounts/R28-S1 Four emoji are too short
- **GIVEN** an unused set-password link
- **WHEN** its holder sets a password of 4 emoji (8 UTF-16 units, 4 code points)
- **THEN** the response is 400 with code `VALIDATION_FAILED` and field code `TOO_SHORT` for the password, and the link can still be used with a valid password

#### Scenario: accounts/R28-S2 Seven code points of multi-byte characters are too short
- **GIVEN** a logged-in teacher with the password "old-password-1"
- **WHEN** the teacher changes the password to 7 emoji (14 UTF-16 units, 7 code points)
- **THEN** the response is 400 with code `VALIDATION_FAILED` and field code `TOO_SHORT`, and the old password still works

#### Scenario: accounts/R28-S4 A short emoji password on a join link is refused
- **GIVEN** a valid student join link
- **WHEN** a visitor joins with a password of 4 emoji (8 UTF-16 units, 4 code points)
- **THEN** the response is 400 with code `VALIDATION_FAILED` and field code `TOO_SHORT` for the password, and no account is created

### Requirement: R29 A set-password link can be checked without using it
`POST /api/password-links/check` with `{token}` (a string of at most 64 characters) SHALL be public (CSRF token required) and answer 204 when the token belongs to a usable set-password or reset link (R7). An unknown, used, replaced, expired or deactivated-account link MUST get 410 `LINK_INVALID` with an identical body; a blank or too long token gets 400 `VALIDATION_FAILED`. The check SHALL NOT use the link, return account data, or put the token in a URL or log; it ignores any session.

#### Scenario: accounts/R29-S1 A usable link gets 204 and stays usable
- **GIVEN** an unused set-password link issued 1 day ago, and a client with a CSRF token and no session
- **WHEN** the client checks the link twice, and its holder then sets the password "new-password-1"
- **THEN** both checks are 204 with an empty body, the use is 200, and the account logs in with "new-password-1"

#### Scenario: accounts/R29-S2 An unknown token gets 410
- **GIVEN** a client with a CSRF token and no session
- **WHEN** the client checks a token that was never issued
- **THEN** the response is 410 with code `LINK_INVALID` and a body without any link or account data

#### Scenario: accounts/R29-S3 Used, replaced and expired links get the same 410
- **GIVEN** a link that was used, an older link replaced by a newer link of the same issuer, and a link issued 8 days ago
- **WHEN** the client checks each of the three, and the newer link of the replaced one
- **THEN** the first three responses are 410 with code `LINK_INVALID` and a body identical to the answer for an unknown token, and the newer link gets 204

#### Scenario: accounts/R29-S4 A link of a deactivated account gets the same 410
- **GIVEN** an admin created a teacher and got a set-password link, and then deactivated the teacher
- **WHEN** the client checks the link, and then uses it to set a password
- **THEN** the check is 410 with code `LINK_INVALID` and a body identical to the answer for an unknown token, and the use is 401 with code `ACCOUNT_DEACTIVATED` (R7)

#### Scenario: accounts/R29-S5 A blank or too long token is rejected
- **GIVEN** a client with a CSRF token
- **WHEN** the client checks an empty token, a blank token and a token of 65 characters
- **THEN** every response is 400 with code `VALIDATION_FAILED`

#### Scenario: accounts/R29-S6 A request without a CSRF token is rejected
- **GIVEN** an unused set-password link
- **WHEN** a client sends the check without the CSRF token, and then with it
- **THEN** the first response is 403 and the second is 204

#### Scenario: accounts/R29-S7 A caller with a session gets the same answer
- **GIVEN** a logged-in teacher, an unused set-password link, and an expired link
- **WHEN** the teacher checks each link
- **THEN** the unused link gets 204 and the expired link gets 410 with code `LINK_INVALID`, the same as for a client without a session

#### Scenario: accounts/R29-S8 The token is not logged
- **GIVEN** an unused set-password link
- **WHEN** a client checks the link and an unknown token
- **THEN** neither the link's token nor the unknown token appears in the application log or in the `toString` of the request

### Requirement: R30 The link check is rate limited per client IP
The link check SHALL be limited per client IP key as in R14, before CSRF and validation, to `teachdash.rate-limit.password-link-check` (default 120 per 10 minutes); over it: 429 `RATE_LIMITED` with `Retry-After`. Rejected requests count. A new key that finds the key store full drops expired windows first, then below-limit ones (lowest count, then oldest start), never one at or over its limit; if none can be dropped, it gets 429 with `Retry-After`.

#### Scenario: accounts/R30-S1 Request over the limit is rejected
- **GIVEN** a link check limit of 2 requests per 10 minutes, and an unused set-password link
- **WHEN** a client from one IP checks an unknown token twice, and then the link
- **THEN** the first two responses are 410, the third is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600, and the link still sets the password

#### Scenario: accounts/R30-S2 Limit is per IP and per endpoint
- **GIVEN** a link check limit of 2 requests per 10 minutes, an unused set-password link, and a client from IP 1 that has used up the limit
- **WHEN** a client from IP 2 checks the link, and the client from IP 1 logs in as an existing teacher
- **THEN** the check from IP 2 is 204, and the login from IP 1 is 200

#### Scenario: accounts/R30-S3 A request from a new key is rejected when the key store is full
- **GIVEN** the shared `teachdash.rate-limit.max-keys` set to 1, a link check limit of 2 requests per 10 minutes, an unused set-password link, and a client from IP 1 that has made two checks
- **WHEN** a client from IP 2 checks the link, and the client from IP 1 checks it again
- **THEN** the check from IP 2 is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600, and the check from IP 1 is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R30-S4 A full key store drops a below-limit key for a new key and keeps the key at its limit blocked
- **GIVEN** `max-keys` set to 2, a link check limit of 2 requests per 10 minutes, an unused set-password link, a client from IP 1 that has made two checks (at its limit), and a client from IP 2 that has made one
- **WHEN** a client from IP 3 checks the link, and the client from IP 1 checks it again
- **THEN** the check from IP 3 is 204, and the check from IP 1 is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600

#### Scenario: accounts/R30-S5 Other keys flooding a full key store do not reset a key at its limit
- **GIVEN** `max-keys` set to 2, a link check limit of 2 requests per 10 minutes, an unused set-password link, and a client from IP 1 that has made two checks and been rejected once, with `Retry-After` A
- **WHEN** clients from 20 other IPs check the link once each, and then the client from IP 1 checks it again
- **THEN** each of the 20 checks is 204, and the check from IP 1 is 429 with code `RATE_LIMITED` and a `Retry-After` header that is at most A

### Requirement: R31 Password change is rate limited
`POST /api/me/password` SHALL be limited per user to failed current-password checks (10 per 15 minutes by default) and per client IP key (R14) to every attempt (30 per 10 minutes by default). An attempt over a limit MUST get 429 `RATE_LIMITED` with `Retry-After` in whole seconds, before any password check, and change nothing. The IP limit runs before CSRF, authentication and validation. Only 400 `WRONG_PASSWORD` counts for the user, success resets it, and other outcomes give the slot back.

#### Scenario: accounts/R31-S1 Failed checks over the user limit are rejected
- **GIVEN** a password change user limit of 2 failed checks per 15 minutes, a high IP limit, and a logged-in teacher
- **WHEN** the teacher changes the password twice with a wrong current password, and then with the correct current password
- **THEN** the first two responses are 400 with code `WRONG_PASSWORD`, the third is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 900, the old password still works, and the session id is unchanged

#### Scenario: accounts/R31-S2 A successful change resets the user counter
- **GIVEN** a password change user limit of 2 failed checks per 15 minutes, a high IP limit, and a logged-in teacher
- **WHEN** the teacher changes the password with a wrong current password, then with the correct current password (204; the password is now the new one and the client keeps the new session cookie), then twice with a wrong current password (the new password is the current one), and then with the new password as the correct current password
- **THEN** the responses are 400, 204, 400 and 400, and then 429 with code `RATE_LIMITED`

#### Scenario: accounts/R31-S3 A rejected request does not count against the user
- **GIVEN** a password change user limit of 2 failed checks per 15 minutes, a high IP limit, and a logged-in teacher
- **WHEN** the teacher sends a change without a CSRF token, then one with a new password that is too short, then one with a wrong current password, and then one with the correct current password
- **THEN** the responses are 403, 400 with a field error for `newPassword`, 400 with code `WRONG_PASSWORD`, and 204

#### Scenario: accounts/R31-S4 A change with an outdated session version gives the slot back
- **GIVEN** a password change user limit of 1 failed check per 15 minutes, a high IP limit, and a teacher whose session version was raised after the session's check (the test calls `AccountService.changePassword` directly, because over HTTP the session filter rejects such a request before the service)
- **WHEN** `changePassword` runs with the correct current password and the older session version, then with a wrong current password and the current version, and then with the correct current password and the current version
- **THEN** the first call fails with 401 and leaves the user counter unchanged, the second fails with 400 `WRONG_PASSWORD` (so the slot of the first was released), and the third fails with 429 `RATE_LIMITED`

#### Scenario: accounts/R31-S5 The user limit does not affect another user
- **GIVEN** a password change user limit of 2 failed checks per 15 minutes, a high IP limit, and two logged-in teachers, the first of whom has used up the limit
- **WHEN** the second teacher changes the password with a wrong current password, and then with the correct one
- **THEN** the responses are 400 with code `WRONG_PASSWORD` and 204

#### Scenario: accounts/R31-S6 A limited change runs no password check
- **GIVEN** a password change user limit of 2 failed checks per 15 minutes, a high IP limit, and a logged-in teacher who has used up the limit
- **WHEN** the teacher changes the password with the correct current password
- **THEN** the response is 429 with code `RATE_LIMITED` and no password hash check runs

#### Scenario: accounts/R31-S7 Every attempt counts for the IP limit
- **GIVEN** a password change IP limit of 3 attempts per 10 minutes, a high user limit, and a logged-in teacher
- **WHEN** the teacher changes the password with the correct current password, then twice with a wrong current password, and then once more
- **THEN** the responses are 204, 400 and 400, and then 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600

#### Scenario: accounts/R31-S8 The IP limit is per IP and per endpoint
- **GIVEN** a password change IP limit of 2 attempts per 10 minutes, a high user limit, a logged-in teacher, and a client from IP 1 that has used up the limit
- **WHEN** the teacher changes the password with a wrong current password from IP 2, and a client from IP 1 logs in with the correct password
- **THEN** the change from IP 2 is 400 with code `WRONG_PASSWORD`, and the login from IP 1 is not 429

#### Scenario: accounts/R31-S9 The IP limit resets after the window
- **GIVEN** a password change IP limit of 2 attempts per 10 minutes, a high user limit, a logged-in teacher, and a client that has used up the limit
- **WHEN** the client changes the password before the window ends, then 10 minutes pass and the client changes it again, both with the correct current password
- **THEN** the first response is 429 with code `RATE_LIMITED` and the second is 204

#### Scenario: accounts/R31-S10 An IPv6 client is limited by its /64 prefix
- **GIVEN** a password change IP limit of 2 attempts per 10 minutes, a high user limit, and a logged-in teacher
- **WHEN** a client changes the password with a wrong current password twice from one IPv6 address, then from another address in the same /64, and then from an address in a different /64
- **THEN** the first two responses are 400, the third is 429 with code `RATE_LIMITED`, and the fourth is 400

#### Scenario: accounts/R31-S11 A limited request still gets 429 without a session, a CSRF token or a valid body
- **GIVEN** a password change IP limit of 2 attempts per 10 minutes, and a client that has used up the limit
- **WHEN** the client sends a change without a session, one without a CSRF token, and one with an empty body
- **THEN** all three responses are 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600

#### Scenario: accounts/R31-S12 A full IP store lets a new IP through
- **GIVEN** a password change IP limit of 2 attempts per 10 minutes, `teachdash.rate-limit.max-keys` of 1, a high user limit, a logged-in teacher, and a client from IP 1 that has used up the limit and filled the store
- **WHEN** a client from IP 2 changes the password with a wrong current password, and then the client from IP 1 does the same
- **THEN** the change from IP 2 is 400 with code `WRONG_PASSWORD`, not 429, and the change from IP 1 is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R31-S13 A change over the IP limit changes nothing
- **GIVEN** a password change IP limit of 2 attempts per 10 minutes, a high user limit, a logged-in teacher with an unused reset link and a second session, and a client that has used up the limit
- **WHEN** the client changes the password with the correct current password
- **THEN** the response is 429 with code `RATE_LIMITED`, the old password still works, both sessions stay valid with the same session ids, and the link is still unused

#### Scenario: accounts/R31-S14 A full user store still records a new user
- **GIVEN** a password change user limit of 2 failed checks per 15 minutes, `teachdash.rate-limit.max-keys` of 1, a high IP limit, a first teacher with one failed check that fills the store, and a second logged-in teacher
- **WHEN** the second teacher changes the password twice with a wrong current password, and then with the correct one
- **THEN** the first two responses are 400 with code `WRONG_PASSWORD` and the third is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R31-S15 A locked user stays locked after the store is flooded
- **GIVEN** a password change user limit of 2 failed checks per 15 minutes, `teachdash.rate-limit.max-keys` of 2, a high IP limit, a first teacher with two failed checks, and two more logged-in teachers
- **WHEN** 1 minute passes, each of the two other teachers changes the password once with a wrong current password, and the first teacher changes it with the correct current password
- **THEN** the failures of the two other teachers are 400 with code `WRONG_PASSWORD` and the last response is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R31-S16 Parallel failures cannot exceed the user limit
- **GIVEN** a password change user limit of 3 failed checks per 15 minutes, a password change IP limit of 1000 attempts per 10 minutes, and a logged-in teacher
- **WHEN** 20 changes with a wrong current password are sent in parallel
- **THEN** exactly 3 responses are 400 with code `WRONG_PASSWORD` and exactly 17 are 429 with code `RATE_LIMITED`

#### Scenario: accounts/R31-S17 The user limit resets after the window
- **GIVEN** a password change user limit of 2 failed checks per 15 minutes, a high IP limit, a logged-in teacher, and two failed checks
- **WHEN** the teacher changes the password with the correct current password before the window ends, then 15 minutes pass and the teacher changes it again with the correct current password
- **THEN** the first response is 429 with code `RATE_LIMITED` and the second is 204

### Requirement: R32 Set-password-by-link is rate limited
`POST /api/password-links` SHALL be limited per client IP key (R14) to a configurable number of attempts per window (default 30 per 10 minutes). Every attempt counts, rejected ones too. An attempt over the limit MUST get 429 `RATE_LIMITED` with `Retry-After` in whole seconds, before CSRF and validation, and change nothing: the link stays unused. A full key store lets a new key through uncounted. Other IP keys and endpoints are unaffected.

#### Scenario: accounts/R32-S1 An attempt over the limit is rejected
- **GIVEN** a set-password-by-link IP limit of 2 attempts per 10 minutes
- **WHEN** a client from one IP uses an unknown link token twice, and then a valid link
- **THEN** the first two responses are 410, and the third is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600

#### Scenario: accounts/R32-S2 A successful use counts too
- **GIVEN** a set-password-by-link IP limit of 2 attempts per 10 minutes and three valid links for three accounts
- **WHEN** a client from one IP uses the first two links, and then the third
- **THEN** the first two responses are 200 and the third is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R32-S3 A limited attempt leaves the link unused
- **GIVEN** a set-password-by-link IP limit of 2 attempts per 10 minutes, a valid link, and a client that has used up the limit
- **WHEN** the client uses the valid link with a valid new password, then 10 minutes pass and the client uses the same link again
- **THEN** the first response is 429 with code `RATE_LIMITED` and the account has no new password and no session, and the second is 200

#### Scenario: accounts/R32-S4 The limit is per IP and per endpoint
- **GIVEN** a set-password-by-link IP limit of 2 attempts per 10 minutes, a valid link, and a client from IP 1 that has used up the limit
- **WHEN** a client from IP 2 uses the valid link, and the client from IP 1 logs in with the correct password of another account
- **THEN** the use from IP 2 is 200, and the login from IP 1 is not 429

#### Scenario: accounts/R32-S5 A limited attempt without a CSRF token or with an invalid body still gets 429
- **GIVEN** a set-password-by-link IP limit of 2 attempts per 10 minutes, and a client that has used up the limit
- **WHEN** the client sends a request without a CSRF token, and then one with an empty body
- **THEN** both responses are 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600

#### Scenario: accounts/R32-S6 A full IP store lets a new IP through
- **GIVEN** a set-password-by-link IP limit of 2 attempts per 10 minutes, `teachdash.rate-limit.max-keys` of 1, a valid link, and a client from IP 1 that has used up the limit and filled the store
- **WHEN** a client from IP 2 uses the valid link, and then the client from IP 1 uses an unknown token
- **THEN** the use from IP 2 is 200, not 429, and the request from IP 1 is 429 with code `RATE_LIMITED`

### Requirement: R18 A forgotten password is reset by a mailed link
`POST /api/password-resets` SHALL need no session (CSRF applies) and answer 202, empty body, for every well-formed address. In `smtp` mode (R17) it answers before the lookup; an active account gets a mailed reset link (R7), using no mail R3 slot, unless R19's full store refuses it; others get nothing. In `response` mode, after the R19 limits, it does no lookup, stores no link and sends nothing on any base URL that mode starts with (R17). It never returns a link or token. Bad input: 400 (R11).

#### Scenario: accounts/R18-S1 Known, unknown and deactivated addresses get the same answer
- **GIVEN** `smtp` mode, an active teacher with a password, a deactivated teacher with a password, and an address with no account
- **WHEN** a visitor with a CSRF token requests a password reset for each of the three addresses
- **THEN** all three responses are 202 with the same headers (apart from `Date`) and an empty body

#### Scenario: accounts/R18-S2 The mail carries an English reset link
- **GIVEN** `smtp` mode and an active teacher "anna.r18s2@example.com" with a password and the native language "en"
- **WHEN** a visitor requests a password reset for that address and the worker runs due jobs
- **THEN** the response is 202 with an empty body, one `reset-password` mail goes to that address with an English text and a link that starts with `APP_BASE_URL` followed by `/set-password#token=`

#### Scenario: accounts/R18-S3 A Russian-speaking account gets the Russian text
- **GIVEN** `smtp` mode and an active student with a password and the native language "ru"
- **WHEN** a visitor requests a password reset for the student's address and the worker runs due jobs
- **THEN** the mail's subject and body are in Russian and carry a set-password link

#### Scenario: accounts/R18-S4 The mailed link sets a new password
- **GIVEN** `smtp` mode and an active teacher with the password "old-password-1"
- **WHEN** a visitor requests a password reset, the worker runs due jobs, and the mailed link is used with `POST /api/password-links` to set the password "reset-password-1"
- **THEN** the use is 200 and the teacher logs in with "reset-password-1" and not with "old-password-1"

#### Scenario: accounts/R18-S5 A repeat request voids the earlier self-requested link only
- **GIVEN** `smtp` mode, an active teacher with a password and an unused link issued by an admin for that teacher
- **WHEN** a visitor requests a password reset twice with the worker running due jobs after each, the admin-issued link is checked with `POST /api/password-links/check`, then the link of the second mail is used and then the link of the first mail
- **THEN** two mails are sent, the check of the admin-issued link says it is valid, the use of the second link sets a password, and the first link gets 410 with code `LINK_INVALID`

#### Scenario: accounts/R18-S6 An account without a password and the admin account get a link
- **GIVEN** `smtp` mode, an active teacher who never set a password, and the admin account
- **WHEN** a visitor requests a password reset for each address and the worker runs due jobs
- **THEN** both responses are 202 with an empty body, one mail goes to each address, the teacher's link sets a password, the admin's mail is in English, and a second request by the admin voids the admin's earlier unused links

#### Scenario: accounts/R18-S7 A student removed by a teacher still gets a link while the account is active
- **GIVEN** `smtp` mode and an active student with a password whose teacher removed them from the teacher's list
- **WHEN** a visitor requests a password reset for the student's address and the worker runs due jobs
- **THEN** the response is 202 and one reset mail goes to the student's address

#### Scenario: accounts/R18-S8 Deactivated and unknown addresses store and mail nothing
- **GIVEN** `smtp` mode, a deactivated teacher with a password and an address with no account
- **WHEN** a visitor requests a password reset for each and the worker runs due jobs
- **THEN** both responses are 202, no link is stored for the teacher, no `mail.send` job exists for either address, and no mail is sent

#### Scenario: accounts/R18-S9 The address is matched in its normalised form
- **GIVEN** `smtp` mode and an active teacher "anna.r18s9@example.com" with a password
- **WHEN** a visitor requests a password reset for " Anna.R18S9@Example.com " and the worker runs due jobs
- **THEN** the response is 202 and one mail goes to "anna.r18s9@example.com"

#### Scenario: accounts/R18-S10 Response mode on a loopback base URL returns no link
- **GIVEN** `response` mode, `APP_BASE_URL` `http://localhost:5173`, an active teacher with a password, the admin account, a deactivated teacher and an address with no account
- **WHEN** a visitor requests a password reset for each of the four addresses
- **THEN** all four responses are 202 with the same headers (apart from `Date`) and an empty body, no link is stored for any of them, no `mail.send` job exists and no mail is sent

#### Scenario: accounts/R18-S11 The answer does not wait for the account work
- **GIVEN** `smtp` mode, an active teacher, an address with no account, and the background executor of the reset work held by the test so its tasks do not run
- **WHEN** a visitor requests a password reset for the teacher and for the unknown address
- **THEN** both responses are 202 with an empty body while no link is stored and no `mail.send` job exists, and after the executor is released the teacher has one new link and one mail job and the unknown address has nothing

#### Scenario: accounts/R18-S12 Public requests do not use the admin's mail slots
- **GIVEN** `smtp` mode and an active teacher with a password, visitors requested password resets for the teacher's address up to the R19 address limit, and the worker ran due jobs
- **WHEN** the admin requests a reset link for the teacher (R16) five times within the hour, then a sixth time
- **THEN** the five requests are 202 with `mailedTo`, each with one mail job, and the sixth is 429 with code `RATE_LIMITED` (the shared limit still holds for admin mail)

#### Scenario: accounts/R18-S13 An undeliverable address is swallowed
- **GIVEN** `smtp` mode and an active teacher with the email `"c,d"@example.com` and an unused link
- **WHEN** a visitor requests a password reset for that address and the worker runs due jobs
- **THEN** the response is 202 with an empty body, no new link is stored, the older link is unchanged, and no `mail.send` job exists

#### Scenario: accounts/R18-S14 A malformed or blank email gets 400 VALIDATION_FAILED
- **GIVEN** a visitor with a CSRF token
- **WHEN** the visitor requests a password reset with the email "not-an-email" and with a blank email
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and an `errors` list naming `email`, nothing is stored and no mail is sent

#### Scenario: accounts/R18-S17 A missing body gets 400 MALFORMED_REQUEST
- **GIVEN** a visitor with a CSRF token
- **WHEN** the visitor requests a password reset with no body
- **THEN** the response is 400 with code `MALFORMED_REQUEST`, nothing is stored and no mail is sent

#### Scenario: accounts/R18-S15 No session is needed but the CSRF token is
- **GIVEN** `smtp` mode, an active teacher with a password and no session
- **WHEN** a client requests a password reset for the teacher without a CSRF token, and then with one
- **THEN** the first response is 403 with code `CSRF_INVALID` and nothing is stored, and the second is 202

#### Scenario: accounts/R18-S16 The address, link and token stay out of the logs
- **GIVEN** `smtp` mode, an active teacher with a password, an address with no account and a malformed address, and the application log captured
- **WHEN** a visitor requests a password reset for the three addresses and the worker runs due jobs
- **THEN** the captured log output holds none of the three addresses, the mailed link or its token

#### Scenario: accounts/R18-S18 A rejected background task is dropped with the same answer
- **GIVEN** `smtp` mode, an active teacher with a password, and the background executor of the reset work replaced by one that rejects every task
- **WHEN** a visitor requests a password reset for the teacher and the worker runs due jobs
- **THEN** the response is 202 with an empty body and the same headers as for an unknown address, no link is stored, and no `mail.send` job exists

#### Scenario: accounts/R18-S19 Response mode on a loopback base URL returns no link
- **GIVEN** `response` mode, `APP_BASE_URL` `http://127.0.0.1:5173`, an active teacher with a password, the admin account, a deactivated teacher and an address with no account
- **WHEN** a visitor requests a password reset for each of the four addresses
- **THEN** all four responses are 202 with the same headers (apart from `Date`) and an empty body, no link is stored for any of them, no `mail.send` job exists and no mail is sent

#### Scenario: accounts/R18-S21 A self-service reset mails although the shared mail budget is spent
- **GIVEN** `smtp` mode and an active teacher whose address has used its 5 mails of the hour (mail R3) from admin-issued links
- **WHEN** a visitor requests a password reset for the address and the worker runs due jobs
- **THEN** the response is 202 with an empty body, a new link is stored and one `reset-password` mail is sent

### Requirement: R19 Password reset requests are rate limited
`POST /api/password-resets` SHALL by default limit 10/10 min per client IP key (R14), 3/hour per normalised address from any IP. Well-formed CSRF-passing requests count per address, unknown too. Over a limit MUST get 429 `RATE_LIMITED`, `Retry-After` in whole seconds, no account work. IP limit precedes CSRF, validation. Full IP store: new key uncounted. Full address store: evict below-limit entry, else 202, no mail, uncounted. New entries: highest evicted count until last evicted window ends.

#### Scenario: accounts/R19-S1 A request over the IP limit is rejected
- **GIVEN** a password reset IP limit of 2 requests per 10 minutes and a high address limit
- **WHEN** a client from one IP requests a password reset three times, for a known, an unknown and a deactivated address
- **THEN** the first two responses are 202 and the third is 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600

#### Scenario: accounts/R19-S2 The IP limit is per IP and per endpoint
- **GIVEN** a password reset IP limit of 2 requests per 10 minutes, a high address limit, and a client from IP 1 that has used up the limit
- **WHEN** a client from IP 2 requests a password reset, and the client from IP 1 logs in with a wrong password and then requests a password reset
- **THEN** the request from IP 2 is 202, the login from IP 1 is not 429, and the reset request from IP 1 is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R19-S3 The IP limit resets after the window
- **GIVEN** a password reset IP limit of 2 requests per 10 minutes, a high address limit, and a client that has used up the limit
- **WHEN** the client requests a password reset before the window ends, then 10 minutes pass and the client requests one again
- **THEN** the first response is 429 with code `RATE_LIMITED` and the second is 202

#### Scenario: accounts/R19-S4 A limited request without a CSRF token or with an invalid body still gets 429
- **GIVEN** a password reset IP limit of 2 requests per 10 minutes and a client that has used up the limit
- **WHEN** the client sends a request without a CSRF token, and then one with an invalid body
- **THEN** both responses are 429 with code `RATE_LIMITED` and a `Retry-After` header between 1 and 600

#### Scenario: accounts/R19-S5 A full IP store lets a new IP through
- **GIVEN** a password reset IP limit of 2 requests per 10 minutes, `teachdash.rate-limit.max-keys` of 1, an active teacher, and a client from IP 1 that has used up the limit and filled the store
- **WHEN** a client from IP 2 requests a password reset, and then the client from IP 1 requests one
- **THEN** the request from IP 2 is 202, not 429, and the request from IP 1 is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R19-S6 The address limit gives known and unknown addresses the same 429
- **GIVEN** `smtp` mode, a password reset address limit of 2 requests per hour, a high IP limit, an active teacher and an address with no account
- **WHEN** a client requests a password reset three times for the teacher's address and three times for the unknown address
- **THEN** the third response for each address is 429 with code `RATE_LIMITED`, with the same status, code and a `Retry-After` header between 1 and 3600

#### Scenario: accounts/R19-S7 The address limit holds from any IP and ignores case and spaces
- **GIVEN** a password reset address limit of 2 requests per hour, a high IP limit and an active teacher "anna.r19s7@example.com"
- **WHEN** clients from IP 1, IP 2 and IP 3 request a password reset for "anna.r19s7@example.com", "Anna.R19S7@Example.com" and " ANNA.R19S7@example.com "
- **THEN** the first two responses are 202 and the third is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R19-S8 The address limit resets after its window
- **GIVEN** a password reset address limit of 2 requests per hour, a high IP limit, and an address that has used up the limit
- **WHEN** the client requests a password reset before the hour ends, then 1 hour passes and the client requests one again
- **THEN** the first response is 429 with code `RATE_LIMITED` and a `Retry-After` header in whole seconds between 1 and 3600, and the second is 202

#### Scenario: accounts/R19-S9 A limited request does no account work
- **GIVEN** `smtp` mode, a password reset address limit of 1 request per hour, a high IP limit, an active teacher with a password, and a first request that already used the limit
- **WHEN** the worker has run due jobs and a visitor requests a password reset for the teacher's address again
- **THEN** the response is 429 with code `RATE_LIMITED`, only one link is stored, and only one mail was sent

#### Scenario: accounts/R19-S10 A request rejected by CSRF does not count for the address
- **GIVEN** a password reset address limit of 2 requests per hour, a high IP limit, and an active teacher
- **WHEN** a client requests a password reset for the teacher's address twice without a CSRF token and then twice with one
- **THEN** the responses are 403 and 403, and then 202 and 202

#### Scenario: accounts/R19-S11 A full address store evicts an address below its limit first
- **GIVEN** a password reset address limit of 2 requests per hour, a high IP limit, `teachdash.rate-limit.max-keys` of 2, and an address that has used up the limit
- **WHEN** a client requests a password reset once for a second address, once for a third address, and then again for the first address
- **THEN** the requests for the second and third address are 202 and the last response is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R19-S12 Response mode still counts requests for the address
- **GIVEN** `response` mode, the address limit set to 3 per hour and an active teacher with a password
- **WHEN** a visitor requests a password reset for the teacher's address four times within the hour
- **THEN** the first three are 202 with an empty body, the fourth is 429 with code `RATE_LIMITED` and a `Retry-After` header, and no link is stored and no `mail.send` job exists

#### Scenario: accounts/R19-S13 An evicted address cannot get more than the limit in its window
- **GIVEN** `smtp` mode, a password reset address limit of 3 requests per hour, a high IP limit, a key store of 2, an active teacher with address A, and requests for A at minute 0, for a second address B at minute 1 and for a third address C at minute 2 (C evicts A)
- **WHEN** a visitor requests a password reset for A three more times from minute 3 on, the worker running due jobs after each
- **THEN** the first two responses are 202 and the third is 429 with code `RATE_LIMITED`, and A has received three reset mails in all

#### Scenario: accounts/R19-S14 A new address under pressure still gets a mail while a slot can be freed
- **GIVEN** `smtp` mode, a password reset address limit of 3 requests per hour, a high IP limit, a key store of 2, active teachers A and C, three requests for A at minute 0 and two for a second address B at minute 1
- **WHEN** a visitor requests a password reset for C twice at minute 2 and then once for A, the worker running due jobs after each
- **THEN** the first request for C is 202 and C receives one reset mail, the second is 429 with code `RATE_LIMITED`, and the request for A is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R19-S15 A fully locked address store sends nothing to a new address
- **GIVEN** `smtp` mode, a password reset address limit of 3 requests per hour, a high IP limit, a key store of 2, active teachers A and C, three requests for A at minute 0 and three for a second address B at minute 1
- **WHEN** a visitor requests a password reset for C four times at minute 2 and then once for A, and the worker runs due jobs
- **THEN** all four responses for C are 202 with an empty body and the same headers (apart from `Date`) as the first 202 for A, no link is stored and no `mail.send` job or mail exists for C, and the request for A is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R19-S16 A fully locked address store answers the same in response mode
- **GIVEN** `response` mode, a password reset address limit of 3 requests per hour, a high IP limit, a key store of 2, three requests for address A and three for address B
- **WHEN** a visitor requests a password reset for a third address C four times, and then once for A
- **THEN** all four responses for C are 202 with an empty body, no link is stored and no `mail.send` job exists, and the request for A is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R19-S17 A slot freed by expiry lets a new address through
- **GIVEN** `smtp` mode, a password reset address limit of 3 requests per hour, a high IP limit, a key store of 2, active teachers B and C, three requests for address A at minute 0, three for B at minute 10, and one for C at minute 20, after which the worker ran due jobs
- **WHEN** at minute 60 a visitor requests a password reset for C four times and then once for B, the worker running due jobs after each
- **THEN** the request of minute 20 was answered 202 and sent C no mail, the first three responses for C at minute 60 are 202 and C receives three reset mails in all, the fourth is 429 with code `RATE_LIMITED`, and the request for B is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R19-S18 A new address starts at the highest evicted count until the last evicted window ends
- **GIVEN** a password reset address limit of 4 requests per hour, a key store of 3, four requests for address X at minute 0, two for A at minute 1, one for B at minute 10, one for C at minute 20 (C evicts A) and one for D at minute 30 (D evicts B)
- **WHEN** at minute 65, when the window of X has ended, address E requests a password reset three times
- **THEN** the first two requests are accepted and the third is rejected with 429 `RATE_LIMITED`

#### Scenario: accounts/R19-S19 An expired entry does not raise the starting count
- **GIVEN** a password reset address limit of 3 requests per hour and a key store of 2, three requests for address A at minute 0, one for B at minute 30 and one for C at minute 40 (C evicts B)
- **WHEN** at minute 61, when the window of A has ended, address D requests a password reset three times
- **THEN** the first two requests are accepted and the third is rejected with 429 `RATE_LIMITED`

#### Scenario: accounts/R19-S20 The starting count ends with the evicted window
- **GIVEN** a password reset address limit of 3 requests per hour and a key store of 2, three requests for address A at minute 0, one for B at minute 10 and one for C at minute 20 (C evicts B)
- **WHEN** at minute 70, the instant the window that B had ends, address D requests a password reset four times
- **THEN** the first three requests are accepted and the fourth is rejected with 429 `RATE_LIMITED`

#### Scenario: accounts/R19-S21 An ended starting count is replaced, not kept
- **GIVEN** a password reset address limit of 3 requests per hour and a key store of 2, two requests for address A at minute 0, one for B at minute 10 and one for C at minute 20 (C evicts A)
- **WHEN** at minute 60, when the window that A had has ended, address D requests a password reset three times (D evicts B)
- **THEN** the first two requests are accepted and the third is rejected with 429 `RATE_LIMITED`

#### Scenario: accounts/R19-S22 An address with an entry keeps its own count
- **GIVEN** a password reset address limit of 3 requests per hour and a key store of 2, two requests for address A at minute 0, one for B at minute 1 and one for C at minute 2 (C evicts A)
- **WHEN** B requests a password reset three more times
- **THEN** the first two requests are accepted and the third is rejected with 429 `RATE_LIMITED`

#### Scenario: accounts/R19-S23 A refused new address is logged at most once per minute, without the address
- **GIVEN** a password reset address limit of 3 requests per hour and a key store of 2, three requests for address A and three for address B, and the application log captured
- **WHEN** address C requests a password reset, address D requests one 59 seconds later, and address E one a further 1 second later
- **THEN** the log holds exactly two warnings with the text "Password reset address store is full, new addresses get no reset mail", one from the request of C and one from the request of E, and neither warning contains the address of C, D or E

#### Scenario: accounts/R19-S24 An address's own expired entry does not raise the starting count
- **GIVEN** a password reset address limit of 3 requests per hour and a key store of 2, three requests for address A at minute 0, one for B at minute 10 and one for C at minute 20 (C evicts B)
- **WHEN** at minute 65, when the window of A has ended and the window that B had has not, address A requests a password reset three times
- **THEN** the first two requests are accepted and the third is rejected with 429 `RATE_LIMITED`

### Requirement: R22 An admin corrects a teacher's email while it has no password
`POST /api/admin/teachers/{id}/email` with `{email}` SHALL change a teacher's email while it has no password, void all its unused links and send a new set-password link to the new address by R16 and R17: 200 `{mailedTo}` (`smtp`) or `{setPasswordLink}` (`response`). The old address gets nothing, pending link mails included. The email follows R11. Errors: 409 `EMAIL_LOCKED`, `TARGET_ACCOUNT_DEACTIVATED`, `EMAIL_TAKEN` (any case); 404 for a non-teacher. Admin only. Rejections change nothing.

#### Scenario: accounts/R22-S1 A corrected address gets a set-password link and the old one nothing
- **GIVEN** `smtp` mode, a logged-in admin, a teacher "old.r22s1@example.com" with the native language "en" and no password, with an unused set-password link issued by the admin
- **WHEN** the admin corrects the email to "new.r22s1@example.com", the worker runs due jobs, the older link is used, and then the new mailed link is used to set the password "new-password-1"
- **THEN** the correction is 200 with exactly the property `mailedTo` ("new.r22s1@example.com"), one set-password mail in English goes to the new address with a link that starts with `APP_BASE_URL` followed by `/set-password#token=`, no mail goes to the old address, the older link gets 410 with code `LINK_INVALID`, the teacher logs in with the new email and "new-password-1" and not with the old email, and no log line written by the call contains either address

#### Scenario: accounts/R22-S2 A Russian-speaking teacher gets the Russian text
- **GIVEN** `smtp` mode, a logged-in admin and a teacher with the native language "ru" and no password
- **WHEN** the admin corrects the email and the worker runs due jobs
- **THEN** the response is 200 with `mailedTo` and the mail's subject and body are in Russian and carry a set-password link

#### Scenario: accounts/R22-S3 Response mode returns the link and mails nothing
- **GIVEN** `response` mode, a logged-in admin and a teacher with no password and an unused set-password link
- **WHEN** the admin corrects the email, the worker runs due jobs, the older link is used, and then the returned link is used to set the password "new-password-1"
- **THEN** the correction is 200 with exactly the property `setPasswordLink` and no `mailedTo`, the older link gets 410 with code `LINK_INVALID`, the teacher logs in with the new email and "new-password-1", and no mail is sent and no `mail.send` job exists

#### Scenario: accounts/R22-S4 A teacher with a password keeps the address
- **GIVEN** `smtp` mode, a logged-in admin and a teacher with a password and an unused reset link
- **WHEN** the admin corrects the email
- **THEN** the response is 409 with code `EMAIL_LOCKED`, the email is unchanged, the older link still sets the password, no new link is stored and no `mail.send` job exists

#### Scenario: accounts/R22-S5 A deactivated teacher keeps the address
- **GIVEN** `smtp` mode, a logged-in admin and a deactivated teacher with no password and an unused set-password link
- **WHEN** the admin corrects the email
- **THEN** the response is 409 with code `TARGET_ACCOUNT_DEACTIVATED`, the email is unchanged, the older link is still unused, no new link is stored and no `mail.send` job exists

#### Scenario: accounts/R22-S6 An address of another account is refused in any case
- **GIVEN** `smtp` mode, a logged-in admin, a teacher with no password and an unused set-password link, and another teacher, a student and the admin with their own addresses
- **WHEN** the admin corrects the email to each of the three addresses, once as stored and once in upper case
- **THEN** all six responses are 409 with exactly the `errors` `[{field: "email", code: "EMAIL_TAKEN"}]`, the email is unchanged, the older link still sets the password, no new link is stored and no `mail.send` job exists

#### Scenario: accounts/R22-S7 Whitespace is trimmed and the same address in another case is accepted
- **GIVEN** `smtp` mode, a logged-in admin and a teacher "anna.r22s7@example.com" with no password
- **WHEN** the admin corrects the email to "  ANNA.R22S7@example.com  " and the worker runs due jobs
- **THEN** the response is 200 with `mailedTo` "ANNA.R22S7@example.com", the stored email is "ANNA.R22S7@example.com" with no surrounding whitespace, and one set-password mail goes to it

#### Scenario: accounts/R22-S8 An email that breaks the rule changes nothing
- **GIVEN** `smtp` mode, a logged-in admin and a teacher with no password and an unused set-password link
- **WHEN** the admin corrects the email to a blank value, to a value of 321 characters and to a value that is not an address, and sends a request with no email
- **THEN** all four responses are 400 with code `VALIDATION_FAILED`, the email is unchanged, the older link still sets the password and no `mail.send` job exists

#### Scenario: accounts/R22-S9 A throttled new address changes nothing
- **GIVEN** `smtp` mode, a logged-in admin, a teacher with no password and an unused set-password link, and a new address that has already used its 5 mails of the hour (mail R3)
- **WHEN** the admin corrects the email to that address
- **THEN** the response is 429 with code `RATE_LIMITED` and a `Retry-After` header, the email is unchanged, the older link still sets the password, no new link is stored and no mail is sent

#### Scenario: accounts/R22-S10 An address the mail queue cannot take changes nothing
- **GIVEN** `smtp` mode, a logged-in admin and a teacher with no password and an unused set-password link
- **WHEN** the admin corrects the email to `"c,d"@example.com`
- **THEN** the response is 422 with code `EMAIL_NOT_DELIVERABLE`, the email is unchanged, the older link still sets the password, no new link is stored and no `mail.send` job exists

#### Scenario: accounts/R22-S11 Ids that are not teachers are not found
- **GIVEN** `smtp` mode, a logged-in admin, a student and a second admin with an unused link each, and an id with no account
- **WHEN** the admin corrects the email of the student, of the second admin, of the unknown id and of the id "not-a-uuid"
- **THEN** all four responses are 404 with code `NOT_FOUND`, the two accounts keep their email and their unused link, and no `mail.send` job exists

#### Scenario: accounts/R22-S12 Only an admin with a session and a CSRF token may correct a teacher's email
- **GIVEN** `smtp` mode, a teacher with no password and an unused set-password link, a logged-in teacher, a logged-in student, an admin with no CSRF token and a client with a CSRF token and no session
- **WHEN** each of them calls `POST /api/admin/teachers/{id}/email` for that teacher
- **THEN** the teacher's and the student's responses are 403, the admin without the token gets 403 with code `CSRF_INVALID`, the client without a session gets 401, the email is unchanged, the older link still sets the password and no mail is sent

#### Scenario: accounts/R22-S13 A deactivated teacher with a password gets the deactivated error, a taken address on a teacher with a password gets the locked error
- **GIVEN** `smtp` mode, a logged-in admin, a deactivated teacher with a password and an unused reset link, and a teacher with a password and an unused reset link, and another account with its own address
- **WHEN** the admin corrects the email of the deactivated teacher to a new address, and of the other teacher to the address of the other account
- **THEN** the first response is 409 with code `TARGET_ACCOUNT_DEACTIVATED` and the second is 409 with code `EMAIL_LOCKED`, both emails are unchanged, both older links are still unused, no new link is stored and no `mail.send` job exists

#### Scenario: accounts/R22-S14 Response mode answers 404 for ids that are not teachers
- **GIVEN** `response` mode, a logged-in admin, a student and a second admin with an unused set-password link each, and an id with no account
- **WHEN** the admin corrects the email of the student, of the second admin and of the unknown id
- **THEN** all three responses are 404 with code `NOT_FOUND`, the two accounts keep their email and their unused link, no new link is stored and no body contains `setPasswordLink`

#### Scenario: accounts/R22-S15 A mail to the old address that waits for a retry is never sent
- **GIVEN** `smtp` mode, a logged-in admin, a teacher created by the admin as "old.r22s15@example.com" (no password) whose set-password mail failed once with a temporary error when the worker ran, so it is queued with a later retry time, a second pending mail queued after that worker run, to the old address in another case ("OLD.R22S15@example.com"), that has not run, and a pending mail to another address
- **WHEN** the admin corrects the email to "new.r22s15@example.com", the clock is moved past the retry delay and the worker runs due jobs
- **THEN** no mail goes to the old address in any case, exactly one set-password mail goes to the new address, the mail to the other address is still sent, and no `mail.send` job for the old address is left

#### Scenario: accounts/R22-S16 A throttled correction keeps the pending mail to the old address
- **GIVEN** `smtp` mode, a logged-in admin, a teacher with no password and a pending set-password mail to its address, and a new address that has already used its 5 mails of the hour (mail R3)
- **WHEN** the admin corrects the email to that address, and then the worker runs due jobs
- **THEN** the response is 429 with code `RATE_LIMITED`, the email is unchanged, and the pending mail to the old address is still queued and is sent to it when the worker runs

### Requirement: R23 A teacher corrects an assigned student's email while it has no password
`POST /api/teacher/students/{id}/email` with `{email}` SHALL do for a student assigned to the caller what R22 does for a teacher, mailing in the student's language (student-enrolment R13). In `smtp` mode it spends one slot of the teacher budget (student-enrolment R16) after the 404, deactivated and locked checks and before the `EMAIL_TAKEN` check; over it: 429 `RATE_LIMITED`, nothing changes. A student not assigned to the caller MUST return 404 (student-enrolment R2). Teacher only.

#### Scenario: accounts/R23-S1 A corrected address gets a set-password link and the old one nothing
- **GIVEN** `smtp` mode, a logged-in teacher A and a student "old.r23s1@example.com" with the native language "en" and no password, assigned to teacher A, with an unused set-password link issued by teacher A and an older unused one issued by an admin
- **WHEN** teacher A corrects the email to "new.r23s1@example.com", the worker runs due jobs, both older links are used, and then the new mailed link is used to set the password "new-password-1"
- **THEN** the correction is 200 with exactly the property `mailedTo` ("new.r23s1@example.com"), one set-password mail in English goes to the new address with a link that starts with `APP_BASE_URL` followed by `/set-password#token=`, no mail goes to the old address, both older links get 410 with code `LINK_INVALID`, the student logs in with the new email and "new-password-1" and not with the old email, and no log line written by the call contains either address

#### Scenario: accounts/R23-S2 A Russian-speaking student gets the Russian text
- **GIVEN** `smtp` mode, a logged-in teacher and an assigned student with the native language "ru" and no password
- **WHEN** the teacher corrects the email and the worker runs due jobs
- **THEN** the response is 200 with `mailedTo` and the mail's subject and body are in Russian and carry a set-password link

#### Scenario: accounts/R23-S3 Response mode returns the link and mails nothing
- **GIVEN** `response` mode, a logged-in teacher and an assigned student with no password and an unused set-password link
- **WHEN** the teacher corrects the email, the worker runs due jobs, the older link is used, and then the returned link is used to set the password "new-password-1"
- **THEN** the correction is 200 with exactly the property `setPasswordLink` and no `mailedTo`, the older link gets 410 with code `LINK_INVALID`, the student logs in with the new email and "new-password-1", and no mail is sent and no `mail.send` job exists

#### Scenario: accounts/R23-S4 A student with a password keeps the address
- **GIVEN** `smtp` mode, a logged-in teacher and an assigned student with a password and an unused reset link
- **WHEN** the teacher corrects the email
- **THEN** the response is 409 with code `EMAIL_LOCKED`, the email is unchanged, the older link still sets the password, no new link is stored and no `mail.send` job exists

#### Scenario: accounts/R23-S5 A deactivated student keeps the address
- **GIVEN** `smtp` mode, a logged-in teacher and an assigned student with no password and an unused set-password link, created by fixture as deactivated
- **WHEN** the teacher corrects the email
- **THEN** the response is 409 with code `TARGET_ACCOUNT_DEACTIVATED`, the email is unchanged, the older link is still unused, no new link is stored and no `mail.send` job exists

#### Scenario: accounts/R23-S6 An address of another account is refused in any case
- **GIVEN** `smtp` mode, a logged-in teacher, an assigned student with no password and an unused set-password link, and another student, a teacher and an admin with their own addresses
- **WHEN** the teacher corrects the email to each of the three addresses, once as stored and once in upper case
- **THEN** all six responses are 409 with exactly the `errors` `[{field: "email", code: "EMAIL_TAKEN"}]`, the email is unchanged, the older link still sets the password, no new link is stored and no `mail.send` job exists

#### Scenario: accounts/R23-S7 Whitespace is trimmed and the same address in another case is accepted
- **GIVEN** `smtp` mode, a logged-in teacher and an assigned student "mia.r23s7@example.com" with no password
- **WHEN** the teacher corrects the email to "  MIA.R23S7@example.com  " and the worker runs due jobs
- **THEN** the response is 200 with `mailedTo` "MIA.R23S7@example.com", the stored email is "MIA.R23S7@example.com" with no surrounding whitespace, and one set-password mail goes to it

#### Scenario: accounts/R23-S8 An email that breaks the rule changes nothing
- **GIVEN** `smtp` mode, a logged-in teacher and an assigned student with no password and an unused set-password link
- **WHEN** the teacher corrects the email to a blank value, to a value of 321 characters and to a value that is not an address, and sends a request with no email
- **THEN** all four responses are 400 with code `VALIDATION_FAILED`, the email is unchanged, the older link still sets the password and no `mail.send` job exists

#### Scenario: accounts/R23-S9 A throttled new address changes nothing
- **GIVEN** `smtp` mode, a logged-in teacher, an assigned student with no password and an unused set-password link, and a new address that has already used its 5 mails of the hour (mail R3)
- **WHEN** the teacher corrects the email to that address
- **THEN** the response is 429 with code `RATE_LIMITED` and a `Retry-After` header, the email is unchanged, the older link still sets the password, no new link is stored and no mail is sent

#### Scenario: accounts/R23-S10 An address the mail queue cannot take changes nothing
- **GIVEN** `smtp` mode, a logged-in teacher and an assigned student with no password and an unused set-password link
- **WHEN** the teacher corrects the email to `"c,d"@example.com`
- **THEN** the response is 422 with code `EMAIL_NOT_DELIVERABLE`, the email is unchanged, the older link still sets the password, no new link is stored and no `mail.send` job exists

#### Scenario: accounts/R23-S11 Students that are not the caller's are not found
- **GIVEN** `smtp` mode, a logged-in teacher A, a student assigned to teacher B and a student with no teacher, each with no password and an unused set-password link, a student assigned to teacher B with a password and an unused reset link, a teacher B account, and an id with no account
- **WHEN** teacher A corrects the email of each of the three students, of teacher B, of the unknown id and of the id "not-a-uuid"
- **THEN** all six responses are 404 with code `NOT_FOUND`, the accounts keep their email and their unused link, and no `mail.send` job exists

#### Scenario: accounts/R23-S12 Only a teacher with a session and a CSRF token may correct a student's email
- **GIVEN** `smtp` mode, a student assigned to teacher A with no password and an unused set-password link, a logged-in admin, a logged-in student, teacher A with no CSRF token and a client with a CSRF token and no session
- **WHEN** each of them calls `POST /api/teacher/students/{id}/email` for that student
- **THEN** the admin's and the student's responses are 403, teacher A without the token gets 403 with code `CSRF_INVALID`, the client without a session gets 401, the email is unchanged, the older link still sets the password and no mail is sent

#### Scenario: accounts/R23-S13 Over the teacher budget nothing changes
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour, a teacher who has used it, and an assigned student with no password and an unused set-password link
- **WHEN** the teacher corrects the email to a new address and the worker runs due jobs
- **THEN** the response is 429 with code `RATE_LIMITED` and a `Retry-After` between 1 and the window in seconds, the email is unchanged, the older link still sets the password, no new link is stored and no mail is queued or sent

#### Scenario: accounts/R23-S14 Refused corrections spend no slot
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour with one slot left, a student assigned to another teacher, an assigned student with a password, and an assigned student with no password
- **WHEN** the teacher corrects the email of the other teacher's student, of the student with a password, and then of the student with no password
- **THEN** the responses are 404 with code `NOT_FOUND`, 409 with code `EMAIL_LOCKED` and 200 with `mailedTo`

#### Scenario: accounts/R23-S15 A deactivated student with a password gets the deactivated error, a taken address on a student with a password gets the locked error
- **GIVEN** `smtp` mode, a logged-in teacher, a deactivated assigned student with a password and an unused reset link, and an assigned student with a password and an unused reset link, and another account with its own address
- **WHEN** the teacher corrects the email of the deactivated assigned student to a new address, and of the other student to the address of the other account
- **THEN** the first response is 409 with code `TARGET_ACCOUNT_DEACTIVATED` and the second is 409 with code `EMAIL_LOCKED`, both emails are unchanged, both older links are still unused, no new link is stored and no `mail.send` job exists

#### Scenario: accounts/R23-S16 Response mode answers 404 for another teacher's student
- **GIVEN** `response` mode, a logged-in teacher A and a student assigned to teacher B with no password and an unused set-password link
- **WHEN** teacher A corrects the email of that student
- **THEN** the response is 404 with code `NOT_FOUND`, the email and the link are unchanged, no new link is stored and the body contains no `setPasswordLink`

#### Scenario: accounts/R23-S17 A taken address spends a slot
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour with one slot left, two assigned students with no password, and another account with its own address
- **WHEN** the teacher corrects the email of the first student to the address of the other account, and then of the second student to a new address
- **THEN** the first response is 409 with code `EMAIL_TAKEN` and the second is 429 with code `RATE_LIMITED`, the first student's email and unused set-password link are unchanged after the 409, the second student's email is unchanged and no mail is queued

#### Scenario: accounts/R23-S18 Over the budget a taken address answers 429
- **GIVEN** `smtp` mode, a teacher budget of 2 per hour, a teacher who has used it, an assigned student with no password and an unused set-password link, and another account with its own address
- **WHEN** the teacher corrects the email of the student to the address of the other account
- **THEN** the response is 429 with code `RATE_LIMITED` and a `Retry-After` between 1 and the window in seconds, not 409, the email and the link are unchanged, no new link is stored and no mail is queued or sent

#### Scenario: accounts/R23-S19 A mail to the old address that waits for a retry is never sent
- **GIVEN** `smtp` mode, a logged-in teacher A, a student registered by teacher A as "old.r23s19@example.com" (no password) whose set-password mail failed once with a temporary error when the worker ran, so it is queued with a later retry time, a second pending mail queued after that worker run, to the old address in another case ("OLD.R23S19@example.com"), that has not run, and a pending mail to another address
- **WHEN** teacher A corrects the email to "new.r23s19@example.com", the clock is moved past the retry delay and the worker runs due jobs
- **THEN** no mail goes to the old address in any case, exactly one set-password mail goes to the new address, the mail to the other address is still sent, and no `mail.send` job for the old address is left

#### Scenario: accounts/R23-S20 A case-only correction sends only the new link
- **GIVEN** `smtp` mode, a logged-in teacher A and an assigned student "case.r23s20@example.com" with no password and a pending set-password mail to that address
- **WHEN** teacher A corrects the email to "Case.R23S20@example.com" and the worker runs due jobs
- **THEN** exactly one mail goes to the address, with the new link, and the older link gets 410 with code `LINK_INVALID`

### Requirement: R24 Session and CSRF cookies are Secure when configured
When `server.servlet.session.cookie.secure` is `true`, the `SESSION` and `XSRF-TOKEN` cookies SHALL carry `Secure` on every response that sets them (including the `XSRF-TOKEN` rotated by login), whatever the scheme of the request and whether it has `X-Forwarded-Proto`. When the property is unset, the flag SHALL follow the request as before (Secure when the request is https, also through `X-Forwarded-Proto: https`). The shipped configuration and `infra/docker-compose.yml` leave it unset.

#### Scenario: accounts/R24-S1 The property true makes both cookies Secure on a plain request
- **GIVEN** `server.servlet.session.cookie.secure` is `true` and a teacher account
- **WHEN** a plain http request without `X-Forwarded-Proto` obtains the `XSRF-TOKEN` cookie and the teacher logs in
- **THEN** every `XSRF-TOKEN` and `SESSION` `Set-Cookie` header of those responses has `Secure`, including the `XSRF-TOKEN` rotated by login

#### Scenario: accounts/R24-S2 With the property unset a plain request gets no Secure flag
- **GIVEN** the property is unset (the default) and a teacher account
- **WHEN** a plain http request without `X-Forwarded-Proto` obtains the `XSRF-TOKEN` cookie and the teacher logs in
- **THEN** neither the `XSRF-TOKEN` nor the `SESSION` `Set-Cookie` header has `Secure`

#### Scenario: accounts/R24-S3 With the property unset a proxied https request keeps Secure
- **GIVEN** the property is unset and a teacher account
- **WHEN** a request with `X-Forwarded-Proto: https` obtains the `XSRF-TOKEN` cookie and the teacher logs in
- **THEN** the `XSRF-TOKEN` and `SESSION` `Set-Cookie` headers both have `Secure`

### Requirement: R25 A failed session insert logs no bound value
When a batch insert of session attributes fails on a database constraint, the application log SHALL NOT contain the Postgres error detail or the statement text with its bound values, and the log SHALL still hold the ERROR event of `LastResortErrorFilter` for the failure. The Postgres server log is out of scope.

#### Scenario: accounts/R25-S1 A failed session attributes batch insert leaves the value out of the log
- **GIVEN** a constraint on `spring_session_attributes` that rejects a row, a session attribute holding the distinctive value "ZXQ-bound-value", and the application log captured
- **WHEN** a request stores that attribute in a new session and the batch insert fails on the constraint
- **THEN** the request ends in an error response, the captured application log holds the ERROR event of `LastResortErrorFilter` for the failure, and its text (message and stack trace) does not contain "ZXQ-bound-value"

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
