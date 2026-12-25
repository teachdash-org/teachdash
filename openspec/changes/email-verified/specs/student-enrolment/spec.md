# Spec Delta

## MODIFIED Requirements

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
