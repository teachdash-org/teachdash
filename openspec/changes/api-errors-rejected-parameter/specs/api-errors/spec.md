## ADDED Requirements

### Requirement: R5 A refused form field name is a malformed request
On every endpoint with a JSON body, a form body (`application/x-www-form-urlencoded`) with a field name the security firewall refuses, such as one holding a control character, SHALL return 400 with code `MALFORMED_REQUEST` and no `errors`, and MUST change nothing. No log line SHALL hold the sent name or value. What the firewall refuses does not change. A caller without access still gets 401 or 403 first.

#### Scenario: api-errors/R5-S1 A refused field name on a public endpoint
- **GIVEN** a client with a CSRF cookie and no session
- **WHEN** the client logs in with a form body whose field name holds a NUL character (`X%00=1`), and once more with the field name `secret%00` and the value "value-marker", and once with the ordinary form body `X=1`
- **THEN** the first two responses are 400 with code `MALFORMED_REQUEST` and no `errors` property, no session is started and no log line holds "secret" or "value-marker"; the third is 415, as before

#### Scenario: api-errors/R5-S2 A refused field name on a logged-in endpoint
- **GIVEN** a logged-in admin
- **WHEN** the admin creates a teacher with a form body whose field name holds a NUL character (`secret%00=value-marker`)
- **THEN** the response is 400 with code `MALFORMED_REQUEST` and no `errors` property, no account is created, and no log line holds "secret" or "value-marker"
