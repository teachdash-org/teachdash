## ADDED Requirements

### Requirement: R18 A forgotten password is reset by a mailed link
`POST /api/password-resets` SHALL need no session (CSRF applies) and answer 202 for every well-formed address. In `smtp` mode an active account gets a mailed reset link (R7) using no mail R3 slot (R19 limits it); others get nothing. In `smtp` mode (R17) the body is empty, sent before the lookup. In `response` mode the body is empty too and, after the R19 limits, the endpoint does no lookup, stores no link and sends nothing, on any `APP_BASE_URL`; it never returns a link or token. Bad input: 400 (R11).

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

#### Scenario: accounts/R18-S19 Response mode on a base URL that is not loopback returns no link
- **GIVEN** `response` mode, `APP_BASE_URL` `http://school.example`, an active teacher with a password, the admin account, a deactivated teacher and an address with no account
- **WHEN** a visitor requests a password reset for each of the four addresses
- **THEN** all four responses are 202 with the same headers (apart from `Date`) and an empty body, no link is stored for any of them, no `mail.send` job exists and no mail is sent

#### Scenario: accounts/R18-S21 A self-service reset mails although the shared mail budget is spent
- **GIVEN** `smtp` mode and an active teacher whose address has used its 5 mails of the hour (mail R3) from admin-issued links
- **WHEN** a visitor requests a password reset for the address and the worker runs due jobs
- **THEN** the response is 202 with an empty body, a new link is stored and one `reset-password` mail is sent

### Requirement: R19 Password reset requests are rate limited
`POST /api/password-resets` SHALL be limited per client IP key (R14), 10 requests per 10 minutes by default, and per normalised address from any IP, 3 per hour by default. Every well-formed request counts for its address, unknown ones too. A request over a limit MUST get 429 `RATE_LIMITED` with `Retry-After` in whole seconds and do no account work. The IP limit runs before CSRF and validation. A full store lets a new IP key through uncounted and evicts below-limit address keys first.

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

#### Scenario: accounts/R19-S10 A request rejected by CSRF or validation does not count for the address
- **GIVEN** a password reset address limit of 2 requests per hour, a high IP limit, and an active teacher
- **WHEN** a client requests a password reset for the teacher's address twice without a CSRF token, then with the malformed email "a@", and then twice with the teacher's address
- **THEN** the responses are 403, 403 and 400, and then 202 and 202

#### Scenario: accounts/R19-S11 A full address store evicts an address below its limit first
- **GIVEN** a password reset address limit of 2 requests per hour, a high IP limit, `teachdash.rate-limit.max-keys` of 2, and an address that has used up the limit
- **WHEN** a client requests a password reset once for a second address, once for a third address, and then again for the first address
- **THEN** the requests for the second and third address are 202 and the last response is 429 with code `RATE_LIMITED`

#### Scenario: accounts/R19-S12 Response mode still counts requests for the address
- **GIVEN** `response` mode, the address limit set to 3 per hour and an active teacher with a password
- **WHEN** a visitor requests a password reset for the teacher's address four times within the hour
- **THEN** the first three are 202 with an empty body, the fourth is 429 with code `RATE_LIMITED` and a `Retry-After` header, and no link is stored and no `mail.send` job exists
