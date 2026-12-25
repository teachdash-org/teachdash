## MODIFIED Requirements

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
