## MODIFIED Requirements

### Requirement: R15 Failed logins are limited per email and IP
`POST /api/auth/login` SHALL count failed logins per pair of normalised email and IP key (R14), and per email from any IP (defaults: 10 and 100 per 15 minutes). At a limit a login MUST get 429 `RATE_LIMITED` with `Retry-After` (the IP limit's, else the longer), with no password check or count. Only `INVALID_CREDENTIALS` counts, not IP-limit, CSRF or validation rejections; success resets both. Each full store admits a new key, dropping expired counts, else the soonest-ending, under-limit first.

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

### Requirement: R31 Password change is rate limited
`POST /api/me/password` SHALL limit per user failed current-password checks and per client IP key (R14) all attempts (defaults: 10/15 min, 30/10 min). Over a limit a try MUST get 429 `RATE_LIMITED`, whole-second `Retry-After`, before any password check, no change. The IP limit precedes CSRF, auth, validation. For a user only 400 `WRONG_PASSWORD` counts; success resets, others free the slot. A full user store takes a new user, dropping expired counts, else the soonest-ending, under-limit first.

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
