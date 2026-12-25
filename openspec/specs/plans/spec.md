# plans Specification

## Purpose
The catalogue of tiers a teacher can be on, with the limits of each, and each teacher's plan: which tier, until when, and how much of it is used, today's LLM tokens included. The tier decides a teacher's daily LLM token limit and library media quota. Kept in the database; the admin reads the catalogue and sets and reads any teacher's plan, a teacher reads the catalogue and the own plan.

## Requirements

### Requirement: R1 The platform stores the tiers and keeps them valid
The database SHALL hold three tiers: `free` (rank 1, default, 5 students, 1073741824 media bytes, 200000 daily LLM tokens), `standard` (rank 2, 30, 5368709120, 500000) and `pro` (rank 3, 200, 21474836480, 2000000). It MUST refuse a change that leaves a repeated code or rank, a rank or limit not above 0, a missing code, rank, limit or default flag, or a default flag that is not true exactly for rank 1.

#### Scenario: plans/R1-S1 The free tier keeps today's limits
- **GIVEN** the three seeded tiers
- **WHEN** the stored `free` tier is read
- **THEN** its media quota is 1073741824 bytes and its daily LLM tokens 200000

#### Scenario: plans/R1-S2 A tier that breaks the default rule is refused
- **GIVEN** the three seeded tiers
- **WHEN** a fourth tier with an unused rank is inserted marked default, or `standard` is updated to default, or `free` is updated to not default, or `free` is updated to a missing default flag
- **THEN** the database refuses each one, for the rule it breaks

#### Scenario: plans/R1-S3 A repeated or missing code or rank and a rank not above 0 are refused
- **GIVEN** the three seeded tiers
- **WHEN** a tier is added with the rank of `standard`, or with the code `free`, or with rank 0, or with rank -1, or without a rank, or without a code, everything else in it valid
- **THEN** the database refuses each one, for the rule it breaks

#### Scenario: plans/R1-S4 A limit that is not positive or is missing is refused
- **GIVEN** the three seeded tiers
- **WHEN** a fourth tier is added with one of its three limits 0, -1 or missing, for each limit in turn, the rest valid
- **THEN** the database refuses each one, for the rule it breaks
- **AND** a fourth tier with all three limits 1 is accepted

### Requirement: R2 The admin and teachers read the tier catalogue
`GET /api/plans` SHALL answer an admin or a teacher with 200 and every tier ordered by rank ascending, each exactly `{code, rank, isDefault, maxStudents, mediaQuotaBytes, llmDailyTokens}` with JSON numbers, not to be stored by caches. A student MUST get 403 `FORBIDDEN` and a request without a session 401 `UNAUTHENTICATED`. The catalogue MUST NOT be changeable over HTTP.

#### Scenario: plans/R2-S1 An admin reads the three tiers in rank order
- **GIVEN** an admin, and the `free` row is the one written last
- **WHEN** the admin calls `GET /api/plans`
- **THEN** the answer is 200 with a `Cache-Control` that contains `no-store` and exactly this body, so exactly one tier is the default and it is first
  `[{"code":"free","rank":1,"isDefault":true,"maxStudents":5,"mediaQuotaBytes":1073741824,"llmDailyTokens":200000},{"code":"standard","rank":2,"isDefault":false,"maxStudents":30,"mediaQuotaBytes":5368709120,"llmDailyTokens":500000},{"code":"pro","rank":3,"isDefault":false,"maxStudents":200,"mediaQuotaBytes":21474836480,"llmDailyTokens":2000000}]`

#### Scenario: plans/R2-S2 A teacher reads the same catalogue
- **GIVEN** a teacher
- **WHEN** the teacher calls `GET /api/plans`
- **THEN** the answer is 200 with the same body as in R2-S1

#### Scenario: plans/R2-S3 A student and a client without a session read nothing
- **GIVEN** a student and a client with no session
- **WHEN** the student calls `GET /api/plans`, `HEAD /api/plans` and `GET /api/plans/free`, and the other client calls `GET /api/plans`
- **THEN** the student's answers are 403, with code `FORBIDDEN` where the answer has a body
- **AND** the client without a session gets 401 `UNAUTHENTICATED`
- **AND** no body names a tier

#### Scenario: plans/R2-S4 The catalogue cannot be changed over HTTP
- **GIVEN** an admin, a teacher and a student, each sending a valid CSRF header
- **WHEN** each of them calls `POST`, `PUT`, `PATCH` and `DELETE` on `/api/plans` and on `/api/plans/free`
- **THEN** the admin and the teacher get 405 `METHOD_NOT_ALLOWED` on `/api/plans` and 404 `NOT_FOUND` on `/api/plans/free`
- **AND** the student gets 403 `FORBIDDEN` on both paths
- **AND** the stored tiers are unchanged

### Requirement: R3 The admin sets and reads a teacher's plan
An admin SHALL set, with `PUT /api/admin/teachers/{id}/plan` `{planCode, validUntil}`, and read, with `GET` on the same path, the plan of any teacher, active or not. `validUntil` is a `YYYY-MM-DD` date or nothing. Checks go: malformed id (404), body (400), not a teacher (404). A refused request MUST change nothing; no other role may call these paths. The store MUST keep at most one plan per teacher, naming an existing tier.

#### Scenario: plans/R3-S1 The admin sets a plan with a date and reads it back
- **GIVEN** an admin, a teacher with 2 students, one library file of 1000 bytes and 120 LLM tokens recorded today, and another teacher with one student, a 30-byte file and 45 tokens today
- **WHEN** the admin sends `{"planCode":"standard","validUntil":"2030-01-31"}` for the teacher and then reads the teacher's plan
- **THEN** both answers are 200 with a `Cache-Control` that contains `no-store` and exactly this body
  `{"plan":{"code":"standard","maxStudents":30,"mediaQuotaBytes":5368709120,"llmDailyTokens":500000},"validUntil":"2030-01-31","usage":{"students":2,"mediaBytes":1000,"llmTokensToday":120}}`

#### Scenario: plans/R3-S2 A new PUT replaces the whole plan
- **GIVEN** a teacher on `pro` with `validUntil` `2030-01-31`
- **WHEN** the admin sends, one after another and each at a later time, `{"planCode":"free","validUntil":null}`, `{"planCode":"standard","validUntil":"2031-05-01"}` and `{"planCode":"standard","note":1}`
- **THEN** each answer is 200 and shows the code just sent, with `validUntil` null, `"2031-05-01"` and null in that order
- **AND** a read after the last one shows `standard` with `validUntil` null, and one plan is stored for the teacher
- **AND** each `PUT` moves the stored plan's time of change to the time it was made

#### Scenario: plans/R3-S3 The bounds of the date and past dates are accepted
- **GIVEN** a teacher
- **WHEN** the admin sets `pro` with `validUntil` `0001-01-01`, `9999-12-31`, `2020-06-15` and `2028-02-29` in turn, reading the plan after each
- **THEN** every `PUT` and `GET` answers 200 with `validUntil` equal to the string sent

#### Scenario: plans/R3-S4 A date in any other form is refused
- **GIVEN** a teacher on `standard` with `validUntil` `2030-01-31`
- **WHEN** the admin sends `planCode` `pro` with `validUntil` each of `""`, `"   "`, `"2026-02-30"`, `"2027-02-29"`, `"0000-01-01"`, `"+10000-01-01"`, `"10000-01-01"`, `"2030-1-31"`, `"31.01.2030"`, `"2030-01-31T00:00:00Z"`, `" 2030-01-31"`, `"2030-01-31 "`, `"٢٠٣٠-٠١-٣١"`, `"2030-01-31\u0000"` and `"\ud800"`
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` exactly `[{"field":"validUntil","code":"INVALID_FORMAT"}]`
- **AND** the stored plan, its time of change included, is unchanged

#### Scenario: plans/R3-S5 A missing or unknown plan code is refused
- **GIVEN** a teacher on `standard` with `validUntil` `2030-01-31`
- **WHEN** the admin sends a body without `planCode`, and with `planCode` `null`, `""` and `"  "`, and with `"gold"`, `"PRO"`, `" pro"`, `"pro\u0000"` and `"\ud800"`
- **THEN** each answer is 400 `VALIDATION_FAILED` with one error on the field `planCode`: `REQUIRED` for the first four and `INVALID_FORMAT` for the other five
- **AND** the stored plan, its time of change included, is unchanged

#### Scenario: plans/R3-S6 Errors of both fields are reported together
- **GIVEN** a teacher on `standard`
- **WHEN** the admin sends `{"planCode":"gold","validUntil":"2026-02-30"}` and `{"validUntil":"tomorrow"}`
- **THEN** both answers are 400 `VALIDATION_FAILED`, with `errors` exactly `[{"field":"planCode","code":"INVALID_FORMAT"},{"field":"validUntil","code":"INVALID_FORMAT"}]` and `[{"field":"planCode","code":"REQUIRED"},{"field":"validUntil","code":"INVALID_FORMAT"}]`
- **AND** the stored plan is unchanged

#### Scenario: plans/R3-S7 A wrong type or a malformed body is refused
- **GIVEN** a teacher on `standard` with `validUntil` `2030-01-31`
- **WHEN** the admin sends `planCode` as `1`, `true`, `["pro"]` and `{}`, then `planCode` `pro` with `validUntil` as `20300131`, `false`, `["2030-01-31"]` and `{}`, then no body, `{"planCode":` and `[]`
- **THEN** the first four answers are 400 `VALIDATION_FAILED` with exactly `planCode` `INVALID_TYPE`, the next four with exactly `validUntil` `INVALID_TYPE`, and the last three are 400 `MALFORMED_REQUEST`
- **AND** the stored plan, its time of change included, is unchanged

#### Scenario: plans/R3-S8 An id that is not a teacher is not found
- **GIVEN** an admin, another admin, a student, an unused UUID and the id `abc`
- **WHEN** the admin calls `GET`, and `PUT` with `{"planCode":"pro"}`, `{"planCode":"gold"}` and `{"planCode":`, on the plan path of each of the four
- **THEN** every `GET` and every valid `PUT` answers 404 `NOT_FOUND`
- **AND** for the two ids of existing users and the unused UUID the `gold` body gets 400 `VALIDATION_FAILED` and the broken body 400 `MALFORMED_REQUEST`, while for `abc` both get 404 `NOT_FOUND`
- **AND** no plan is stored for any of them

#### Scenario: plans/R3-S9 A deactivated teacher's plan is read and set, and kept on reactivation
- **GIVEN** a teacher on `pro` with one student, one library file of 100 bytes and 70 LLM tokens recorded today, deactivated by the admin
- **WHEN** the admin reads the plan, sets `{"planCode":"standard","validUntil":"2030-01-31"}`, reactivates the teacher and reads the plan again
- **THEN** the first read answers 200 with `pro` and usage `{"students":0,"mediaBytes":100,"llmTokensToday":70}`
- **AND** the `PUT` and the last read answer 200 with `standard`, `2030-01-31` and the same usage

#### Scenario: plans/R3-S10 Only an admin with a CSRF token reaches the admin paths
- **GIVEN** a teacher on `standard`, another teacher, a student, a client without a session and an admin
- **WHEN** both teachers, the student and the client without a session call `GET` and `PUT` `{"planCode":"pro"}` on the first teacher's plan path with a valid CSRF header where they can send one, and the admin sends that `PUT` without a CSRF header
- **THEN** the teachers, the own one included, and the student get 403 `FORBIDDEN`, the client without a session gets 401 `UNAUTHENTICATED` and the admin's `PUT` gets 403 `CSRF_INVALID`
- **AND** the admin's read then answers 200 with `standard`

#### Scenario: plans/R3-S11 Parallel first writes all succeed
- **GIVEN** a teacher without a stored plan
- **WHEN** the admin sends four `PUT`s with different pairs of `planCode` and `validUntil` that all reach the store before any of them has written
- **THEN** each answers 200 and shows the pair it sent
- **AND** one plan is stored for the teacher, equal to one of the four pairs

#### Scenario: plans/R3-S12 The store keeps one plan per teacher and only existing tiers
- **GIVEN** a teacher with a stored plan on `pro`
- **WHEN** a second plan is inserted for the teacher, the plan's code is set to missing or to `gold`, the tier `pro` is deleted or renamed, and then the teacher's user row is deleted
- **THEN** the database refuses each change before the last one, for the rule it breaks
- **AND** deleting the user removes the plan

### Requirement: R4 A teacher starts on the initial tier and is never without limits
A created teacher SHALL get, in the same transaction, the tier of `teachdash.plans.initial-plan` (`pro`) with no date; the application MUST NOT start unless that is a tier's code. Teachers existing at rollout get the top tier. An id with no stored plan has the default tier's limits. A changed plan applies to the next call; `validUntil` changes no limit.

#### Scenario: plans/R4-S1 A new teacher is on the top tier
- **GIVEN** an admin, `teachdash.plans.initial-plan` as the main configuration sets it, and link delivery `response`
- **WHEN** the admin creates a teacher with `POST /api/admin/teachers` and reads the teacher's plan
- **THEN** the creation answers 201 and the read 200 with `plan.code` `pro`, `validUntil` null and usage `{"students":0,"mediaBytes":0,"llmTokensToday":0}`

#### Scenario: plans/R4-S2 A new teacher whose link is mailed is on the top tier
- **GIVEN** an admin, the main configuration's `initial-plan`, and link delivery `smtp`
- **WHEN** the admin creates a teacher and reads the teacher's plan
- **THEN** the creation answers 201 and the read 200 with `plan.code` `pro` and `validUntil` null

#### Scenario: plans/R4-S3 No teacher is left when the plan cannot be stored
- **GIVEN** an admin, and a store that refuses every new teacher plan
- **WHEN** the admin creates a teacher with the email `anna@example.com`
- **THEN** the answer is 500 `INTERNAL_ERROR`
- **AND** no user with that email and no set-password link exists

#### Scenario: plans/R4-S4 The application refuses to start with a bad initial tier
- **GIVEN** the three seeded tiers
- **WHEN** the application starts with `teachdash.plans.initial-plan` missing, `""`, `"   "`, `"gold"`, `"PRO"` and `"pro "` in turn
- **THEN** each start fails with the message `teachdash.plans.initial-plan must be the code of a tier in the plans table`

#### Scenario: plans/R4-S5 Without a stored plan the default tier applies
- **GIVEN** a teacher without a stored plan, a student, an admin and an unused UUID
- **WHEN** the limits of each of the four ids are asked for, and the admin reads the teacher's plan
- **THEN** each of the four gets `free` with 5 students, 1073741824 media bytes and 200000 daily LLM tokens
- **AND** the read answers 200 with those `free` values, `validUntil` null

#### Scenario: plans/R4-S6 A changed plan applies to the next call
- **GIVEN** a teacher on `pro` whose limits have just been asked for
- **WHEN** the admin sets the teacher to `standard`
- **THEN** the next call for the teacher's limits gives 30 students, 5368709120 media bytes and 500000 daily LLM tokens
- **AND** the teacher's next `GET /api/teacher/plan` shows `standard`

#### Scenario: plans/R4-S7 A past date changes no limit
- **GIVEN** a teacher
- **WHEN** the admin sets `pro` with `validUntil` `2020-06-15`
- **THEN** the teacher's limits are those of `pro`: 200 students, 21474836480 media bytes and 2000000 daily LLM tokens

#### Scenario: plans/R4-S8 The configured tier is the one a new teacher gets
- **GIVEN** the three seeded tiers and `teachdash.plans.initial-plan` `standard`
- **WHEN** a new teacher is given the initial tier
- **THEN** the plan stored for the teacher is `standard`, with no date

### Requirement: R5 A teacher reads the own plan and usage
`GET /api/teacher/plan` SHALL answer a teacher with 200, not to be stored by caches, and the caller's own `{plan, validUntil, usage: {students, mediaBytes, llmTokensToday}}`, never another teacher's. `students` counts the teacher's students, and `mediaBytes` sums the sizes of the teacher's library files, answer files excluded; `llmTokensToday` is R11's. An admin or a student MUST get 403 and a request without a session 401.

#### Scenario: plans/R5-S1 A teacher with nothing yet reads the own plan
- **GIVEN** a teacher on `pro` with no date, no students and no files
- **WHEN** the teacher calls `GET /api/teacher/plan`
- **THEN** the answer is 200 with a `Cache-Control` that contains `no-store` and exactly this body
  `{"plan":{"code":"pro","maxStudents":200,"mediaQuotaBytes":21474836480,"llmDailyTokens":2000000},"validUntil":null,"usage":{"students":0,"mediaBytes":0,"llmTokensToday":0}}`

#### Scenario: plans/R5-S2 A teacher never reads another teacher's plan
- **GIVEN** teacher A on `standard` with `validUntil` `2030-01-31`, two students, a 700-byte file and 900 LLM tokens today, and teacher B on `free` with no date, one student, a 30-byte file and 41 tokens today
- **WHEN** teacher B calls `GET /api/teacher/plan` with the query `?id=<A's id>&teacherId=<A's id>`
- **THEN** the answer is 200 with B's `free` values, `validUntil` null and usage `{"students":1,"mediaBytes":30,"llmTokensToday":41}`

#### Scenario: plans/R5-S3 Usage counts the students and the library files
- **GIVEN** a teacher with two students who have a password, one student without a password, an active join link, library files of 1000 and 234 bytes that no item uses, a student's answer file of 500 bytes, and LLM usage rows of 100 and 20 and of 30 and 5 tokens today
- **WHEN** the teacher calls `GET /api/teacher/plan`
- **THEN** `usage` is exactly `{"students":3,"mediaBytes":1234,"llmTokensToday":155}`

#### Scenario: plans/R5-S4 Only a teacher reads the own plan
- **GIVEN** a teacher, an admin, a student and a client without a session
- **WHEN** each of them calls `GET /api/teacher/plan`
- **THEN** the teacher gets 200
- **AND** the admin and the student get 403 `FORBIDDEN` and the client without a session 401 `UNAUTHENTICATED`, with no plan in the body

### Requirement: R10 A teacher's LLM limit comes from the tier
A teacher's daily LLM limit at each call SHALL be the `llmDailyTokens` of the teacher's stored tier, else of the default tier. A tier change, up or down, MUST apply from the next call and MUST reset no tokens. A call that has already passed the check SHALL end and be recorded. `validUntil` changes no limit. A student's and the admin's limit come from no tier.

#### Scenario: plans/R10-S1 Each tier has its own limit
- **GIVEN** teacher A on `free` with 199999 LLM tokens today, teacher B on `standard` with 499999, teacher C on `pro` with 1999999, and a provider that answers each call with 1 input and 0 output tokens
- **WHEN** each of the three calls the metered client twice
- **THEN** each first call reaches the provider and writes a row
- **AND** each second call, made at exactly 200000, 500000 and 2000000 tokens, throws 429 `LLM_LIMIT_REACHED`, without a provider request or a new row

#### Scenario: plans/R10-S2 An upgrade applies to the next call
- **GIVEN** teachers A and B on `free` with 200000 tokens today each, both refused with 429 `LLM_LIMIT_REACHED`, and a provider that answers with 10 and 5 tokens
- **WHEN** the admin sets A to `standard`, then A and B call again and A reads `GET /api/llm/usage`
- **THEN** A's call reaches the provider and A's usage shows `usedTokens` 200015 and `limitTokens` 500000
- **AND** B's call still throws 429 `LLM_LIMIT_REACHED` and B's tokens of today are 200000

#### Scenario: plans/R10-S3 A downgrade below the tokens used refuses until midnight
- **GIVEN** the clock at 12:00 UTC of day D, and teachers A and B on `pro` with 600000 tokens today each
- **WHEN** the admin sets A to `standard`, A and B call, A reads `GET /api/llm/usage`, and A calls again at 00:00 UTC of D+1
- **THEN** A's first call throws 429 `LLM_LIMIT_REACHED` with `Retry-After` 43200 and A's usage shows `usedTokens` 600000 and `limitTokens` 500000
- **AND** B's call reaches the provider, and so does A's call on D+1

#### Scenario: plans/R10-S4 A running call ends although the tier is lowered
- **GIVEN** teachers A and B on `pro` with 300000 tokens today each, and a call of A held at the provider
- **WHEN** the admin sets A to `free` while the call is held, the call is then released, and A and B call
- **THEN** the admin gets 200 while the call is still held, and the released call returns its answer and writes its row
- **AND** A's next call throws 429 `LLM_LIMIT_REACHED` and B's call reaches the provider

#### Scenario: plans/R10-S5 No stored plan means the default tier, and a past date changes nothing
- **GIVEN** teacher A without a stored plan and with 200000 tokens today, and teacher B on `pro` with `validUntil` `2020-06-15` and 200000 tokens today
- **WHEN** A and B call, and B calls again with 2000000 tokens today
- **THEN** A's call throws 429 `LLM_LIMIT_REACHED`, B's first call reaches the provider and B's second throws 429 `LLM_LIMIT_REACHED`

#### Scenario: plans/R10-S6 Import extraction spends the teacher's limit
- **GIVEN** teacher A on `free` and teacher B on `standard`, each with an import, a course and 200000 tokens today
- **WHEN** A and B each extract a page over HTTP, the admin then sets A to `standard`, and A extracts again
- **THEN** A's first answer is 429 `LLM_LIMIT_REACHED` with `Retry-After`, with no provider request and no new row
- **AND** B's answer is 200 and writes a row of the feature `import` for B, and A's second answer is 200

#### Scenario: plans/R10-S7 A student's and the admin's limit come from no tier
- **GIVEN** student S1 of teacher A, who is on `pro`, with 100000 tokens today; teacher B on `free` with 200000 and B's student S2 with none; and an admin with 3000000 tokens today
- **WHEN** S1, S2 and the admin call the metered client
- **THEN** S1 gets 429 `LLM_LIMIT_REACHED`, and the calls of S2 and the admin reach the provider

### Requirement: R11 The plan view shows today's LLM use
`usage.llmTokensToday`, in the teacher's `GET` and the admin's `GET` and `PUT` of a plan, SHALL be the input plus output tokens recorded for that teacher on the current UTC day of the application clock, the number `usedTokens` of `GET /api/llm/usage` gives: a JSON integer, 0 without rows, not capped at the limit. It MUST NOT count another user's rows, those of the teacher's students and of the admin included.

#### Scenario: plans/R11-S1 A teacher sees only the own tokens of today
- **GIVEN** teacher A on `standard` with today's rows of 100 and 20 tokens (`translation`) and 30 and 5 (`import`) and a row of the day before at 23:59:59.999, teacher B on `free` with a row of 500 and 500 today, and a student of A with a row of 7 and 3 today
- **WHEN** A reads `GET /api/teacher/plan` and `GET /api/llm/usage`, and B reads `GET /api/teacher/plan?id=<A's id>&teacherId=<A's id>`
- **THEN** A's `usage.llmTokensToday` is 155, equal to A's `usedTokens`, and B's is 1000

#### Scenario: plans/R11-S2 The admin sees each teacher's own tokens
- **GIVEN** teacher A with 155 tokens today, teacher B with 1000, and an admin with 40
- **WHEN** the admin reads the plans of A and of B
- **THEN** `usage.llmTokensToday` is 155 for A and 1000 for B

#### Scenario: plans/R11-S3 The number is whole and not capped at the limit
- **GIVEN** teacher A on `free` with rows today summing to 5000000000 tokens, and teacher B on `pro` with 600000
- **WHEN** A reads the own plan, the admin reads A's plan, and the admin sets B to `free`
- **THEN** both reads of A give `llmTokensToday` 5000000000, written as a JSON integer
- **AND** the `PUT` answers 200 with the `free` limits and B's `llmTokensToday` 600000

#### Scenario: plans/R11-S4 The day is the UTC day
- **GIVEN** a teacher whose time zone is `Pacific/Kiritimati` (UTC+14), with one usage row of 50 tokens created at exactly 00:00:00.000 UTC of day D
- **WHEN** the teacher reads the own plan at 23:59:59 UTC of D-1, at 23:59:59 UTC of D and at 00:00:00 UTC of D+1
- **THEN** `llmTokensToday` is 0, 50 and 0 in that order

#### Scenario: plans/R11-S5 Teachers without a stored plan or deactivated
- **GIVEN** teacher A without a stored plan with 120 tokens today, teacher B deactivated with 70, and teacher C with 45
- **WHEN** the admin reads the plans of A and of B, reactivates B and reads B's plan again
- **THEN** A's read gives the `free` limits, `validUntil` null and `llmTokensToday` 120
- **AND** both reads of B give `llmTokensToday` 70

### Requirement: R8 The library quota comes from the teacher's tier
A teacher's library quota SHALL be the `mediaQuotaBytes` of the teacher's stored tier, else of the default tier, in uploads, stored crops, share copies (the copier's tier) and `GET /api/teacher/media/limits`. A write MUST read it again under the teacher's row lock. A tier change applies from the next request. `validUntil` changes no quota. Answer file quotas come from no tier.

#### Scenario: plans/R8-S1 Each tier has its own boundary
- **GIVEN** teacher A on `free`, teacher B on `standard` and teacher C on `pro`, each library 100 bytes below the tier's quota (1073741824, 5368709120 and 21474836480 bytes)
- **WHEN** each of them uploads a 100-byte PNG twice
- **THEN** each first upload is 201
- **AND** each second is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` of the caller's own tier, with no row and no stored file for it

#### Scenario: plans/R8-S2 The limits endpoint shows only the caller's own tier and usage
- **GIVEN** teacher A on `standard` with 3000 library bytes and teacher B on `free` with 500
- **WHEN** A reads `GET /api/teacher/media/limits`, and B reads it with `?teacherId=<A's id>`
- **THEN** A gets `quotaBytes` 5368709120 and `usedBytes` 3000, and B gets `quotaBytes` 1073741824 and `usedBytes` 500, each `quotaBytes` a JSON integer

#### Scenario: plans/R8-S3 An upgrade applies to the next request
- **GIVEN** teachers A and B on `free`, each library holding exactly 1073741824 bytes, both refused an upload with 409 `MEDIA_QUOTA_EXCEEDED`
- **WHEN** the admin sets A to `standard`, then A reads the limits and A and B each upload a 100-byte PNG
- **THEN** A's limits show `quotaBytes` 5368709120 and A's upload is 201
- **AND** B's upload is still 409 with `limitBytes` 1073741824

#### Scenario: plans/R8-S4 A region crop is checked against the tier
- **GIVEN** teacher A on `free` and teacher B on `standard`, each library holding 1073741824 bytes and each with an own imported page
- **WHEN** each of them saves a region crop of the own page over HTTP
- **THEN** A's answer is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, with no row and no stored file for it
- **AND** B's answer is 201

#### Scenario: plans/R8-S5 A share copy uses the copier's tier, not the owner's
- **GIVEN** an owner on `pro` with a lesson link and a course link to content with one 100-byte image, and copiers A on `free` and B on `standard`, each library holding 1073741824 bytes, and a storage that records the writes of each copy
- **WHEN** A and B each copy the lesson and the course
- **THEN** A's answers are 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, the storage received no write for either of A's copies, and A has no new row
- **AND** B's answers are 201

#### Scenario: plans/R8-S6 A tier lowered while an upload is written refuses it
- **GIVEN** teachers A and B on `standard`, each library holding 2147483648 bytes, and A's 100-byte upload held while its bytes are being written
- **WHEN** the admin sets A to `free` while the write is held, the write is released, and B then uploads the same file
- **THEN** the admin gets 200 while the write is still held
- **AND** A's upload is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, with no row, and its bytes are deleted
- **AND** B's upload is 201

#### Scenario: plans/R8-S7 A tier lowered during a share copy refuses it
- **GIVEN** copiers A and B on `standard`, each library holding 2147483648 bytes, a lesson link and a course link to content with a 100-byte image, and A's copy held while the file is pre-copied
- **WHEN** in a first round, for the lesson, the admin sets A to `free` while the copy is held, the copy is released and B makes the same copy, and a second round does the same for the course, A being on `standard` again before it
- **THEN** A's answers are 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, with no lesson, part, item, course or file row of A created and the pre-copied bytes deleted
- **AND** B's answers are 201

#### Scenario: plans/R8-S8 A tier lowered while a write waits for the teacher's row lock refuses it
- **GIVEN** teachers A and B on `standard`, each library holding 2147483648 bytes, and another database session holding A's user row lock
- **WHEN** A's upload, then in a second round A's lesson copy and in a third A's course copy, waits for that lock, the admin sets A to `free`, and the lock is released, A being on `standard` again before each later round
- **THEN** each of A's answers is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, with no row and no stored bytes kept
- **AND** B's upload, lesson copy and course copy are 201

#### Scenario: plans/R8-S9 No stored plan is the default tier, and a past date changes nothing
- **GIVEN** teacher A without a stored plan, and teacher B on `pro` with `validUntil` `2020-06-15`, each library holding 1073741824 bytes
- **WHEN** each of them reads the limits and uploads a 100-byte PNG
- **THEN** A's `quotaBytes` is 1073741824 and A's upload is 409 with `limitBytes` 1073741824
- **AND** B's `quotaBytes` is 21474836480 and B's upload is 201

#### Scenario: plans/R8-S10 Answer file quotas come from no tier
- **GIVEN** the test limits of `media-files` R4-S12 (student 3000 bytes, teacher answer cap 4000), teacher A on `free` with 1073741824 library bytes and teacher B on `pro` with none, each with a student whose answer files hold 2900 bytes
- **WHEN** each student uploads a 100-byte photo and then another one, and after the admin sets A to `pro` A's student uploads one more
- **THEN** each first photo is 201 and each second is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 3000
- **AND** the upload after the change is 409 with `limitBytes` 3000

### Requirement: R9 A downgrade below the usage keeps every file and refuses new ones
Usage above the teacher's quota, as after a downgrade, SHALL delete no file: reading and attaching work as before, and the limits and plan views show the usage uncapped. A new upload, and a share copy with library files, MUST get 409 `MEDIA_QUOTA_EXCEEDED` until usage plus the new bytes fits. A share copy without library files MUST NOT be refused for the quota. `media-cleanup` deletes nothing for the quota.

#### Scenario: plans/R9-S1 A downgrade keeps every file
- **GIVEN** teachers A and B on `standard`, each library holding 2147483648 bytes; A's holds a file F used by an item, an unused file U younger than the cleanup grace and, in the rest, files that items use, all but U older than the grace
- **WHEN** the admin sets A to `free`, A reads the limits, a cleanup run happens while U is unused, and then A reads F and U and attaches U to a new item
- **THEN** the admin's `PUT` answers 200 with `usage.mediaBytes` 2147483648 and `plan.mediaQuotaBytes` 1073741824, and A's limits show `usedBytes` 2147483648 and `quotaBytes` 1073741824
- **AND** F and U are read with 200, the attach is 201, and every row and stored file of A remains
- **AND** B's `quotaBytes` is 5368709120 and B's rows are unchanged

#### Scenario: plans/R9-S2 An upload is refused until it fits
- **GIVEN** teacher A set from `standard` to `free` with 1073741924 library bytes: a 200-byte file used by one item and the rest used by another item; and teacher B on `standard` with the same usage
- **WHEN** A and B each upload a 100-byte PNG, A deletes the item of the 200-byte file and uploads again, and then, after the grace has passed and a cleanup run happened, A signs in again and uploads
- **THEN** B's upload is 201 and A's first upload is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824
- **AND** the item delete is 204, A's usage is unchanged and A's next upload is still 409
- **AND** after the run A's `usedBytes` is 1073741724 and A's upload is 201

#### Scenario: plans/R9-S3 Above the quota only a share copy with files is refused
- **GIVEN** teacher A set to `free` and teacher B on `standard`, each library holding 1073741924 bytes, and links to a lesson and a course with files and to a lesson and a course without files
- **WHEN** A makes each of the four copies, and B copies the lesson and the course with files
- **THEN** A's two copies with files are 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, with nothing written
- **AND** A's two copies without files are 201 and A's `usedBytes` is unchanged
- **AND** B's copies are 201
