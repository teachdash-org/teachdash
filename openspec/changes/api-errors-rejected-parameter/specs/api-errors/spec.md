## ADDED Requirements

### Requirement: R5 A refused form field name is a malformed request
On every endpoint, a form body (`application/x-www-form-urlencoded`) with a field name the security firewall refuses, such as one holding a control character, SHALL return 400 with code `MALFORMED_REQUEST` and no `errors`, and MUST change nothing, before any ownership or existence check, as for `VALIDATION_FAILED`. At the default log level no log line SHALL hold the sent name or value. What the firewall refuses does not change. A caller without access still gets 401 or 403 first.

#### Scenario: api-errors/R5-S1 A refused field name on a public endpoint
- **GIVEN** a client with a CSRF cookie and no session
- **WHEN** the client logs in with a form body whose field name holds a NUL character (`X%00=1`), and once more with the field name `secret%00` and the value "value-marker", and once with the ordinary form body `X=1`
- **THEN** the first two responses are 400 with code `MALFORMED_REQUEST` and no `errors` property, no log line holds "secret" or "value-marker"; the third is 415, as before

#### Scenario: api-errors/R5-S2 A refused field name on a logged-in endpoint, and the access checks first
- **GIVEN** a logged-in admin, a logged-in teacher, and a client with a CSRF cookie and no session
- **WHEN** each sends the form body `secret%00=value-marker` to create a teacher (`POST /api/admin/teachers`): the admin once with and once without the XSRF header, the teacher and the client with it
- **THEN** the admin's request with the header is 400 with code `MALFORMED_REQUEST` and no `errors` property, and no log line at the default log level holds "secret" or "value-marker"; the admin's request without the header is 403 `CSRF_INVALID`, the teacher's is 403 `FORBIDDEN`, the client's without a session is 401 `UNAUTHENTICATED`, as before
