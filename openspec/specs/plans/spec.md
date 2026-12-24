# plans Specification

## Purpose
The catalogue of tiers a teacher can be on, with the limits of each, and each teacher's plan: which tier, until when, and how much of it is used. Kept in the database; the admin reads the catalogue and sets and reads any teacher's plan, a teacher reads the catalogue and the own plan.

## Requirements

### Requirement: R1 The platform stores the tiers and keeps them valid
The database SHALL hold three tiers: `free` (rank 1, default, 5 students, 1073741824 media bytes, 200000 daily LLM tokens), `standard` (rank 2, 30, 5368709120, 500000) and `pro` (rank 3, 200, 21474836480, 2000000). It MUST refuse a change that leaves a repeated code or rank, a rank or limit not above 0, a missing code, rank, limit or default flag, or a default flag that is not true exactly for rank 1.

#### Scenario: plans/R1-S1 The free tier keeps today's limits
- **GIVEN** the application's main configuration without environment variables, not the test profile's
- **WHEN** the stored `free` tier is read
- **THEN** its media quota equals `teachdash.media.quota-bytes` read from that configuration
- **AND** its daily LLM tokens equal the default teacher daily limit read from that configuration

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
- **GIVEN** an admin, a teacher with 2 students and one library file of 1000 bytes, and another teacher with one student and a 30-byte file
- **WHEN** the admin sends `{"planCode":"standard","validUntil":"2030-01-31"}` for the teacher and then reads the teacher's plan
- **THEN** both answers are 200 with a `Cache-Control` that contains `no-store` and exactly this body
  `{"plan":{"code":"standard","maxStudents":30,"mediaQuotaBytes":5368709120,"llmDailyTokens":500000},"validUntil":"2030-01-31","usage":{"students":2,"mediaBytes":1000}}`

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
- **GIVEN** a teacher on `pro` with one student and one library file of 100 bytes, deactivated by the admin
- **WHEN** the admin reads the plan, sets `{"planCode":"standard","validUntil":"2030-01-31"}`, reactivates the teacher and reads the plan again
- **THEN** the first read answers 200 with `pro` and usage `{"students":0,"mediaBytes":100}`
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
- **THEN** the creation answers 201 and the read 200 with `plan.code` `pro`, `validUntil` null and usage `{"students":0,"mediaBytes":0}`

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
`GET /api/teacher/plan` SHALL answer a teacher with 200, not to be stored by caches, and the caller's own `{plan, validUntil, usage: {students, mediaBytes}}`, never another teacher's. `students` counts the teacher's students, and `mediaBytes` sums the sizes of the teacher's library files, answer files excluded. An admin or a student MUST get 403 and a request without a session 401.

#### Scenario: plans/R5-S1 A teacher with nothing yet reads the own plan
- **GIVEN** a teacher on `pro` with no date, no students and no files
- **WHEN** the teacher calls `GET /api/teacher/plan`
- **THEN** the answer is 200 with a `Cache-Control` that contains `no-store` and exactly this body
  `{"plan":{"code":"pro","maxStudents":200,"mediaQuotaBytes":21474836480,"llmDailyTokens":2000000},"validUntil":null,"usage":{"students":0,"mediaBytes":0}}`

#### Scenario: plans/R5-S2 A teacher never reads another teacher's plan
- **GIVEN** teacher A on `standard` with `validUntil` `2030-01-31`, two students and a 700-byte file, and teacher B on `free` with no date, one student and a 30-byte file
- **WHEN** teacher B calls `GET /api/teacher/plan` with the query `?id=<A's id>&teacherId=<A's id>`
- **THEN** the answer is 200 with B's `free` values, `validUntil` null and usage `{"students":1,"mediaBytes":30}`

#### Scenario: plans/R5-S3 Usage counts the students and the library files
- **GIVEN** a teacher with two students who have a password, one student without a password, an active join link, library files of 1000 and 234 bytes that no item uses, and a student's answer file of 500 bytes
- **WHEN** the teacher calls `GET /api/teacher/plan`
- **THEN** `usage` is exactly `{"students":3,"mediaBytes":1234}`

#### Scenario: plans/R5-S4 Only a teacher reads the own plan
- **GIVEN** a teacher, an admin, a student and a client without a session
- **WHEN** each of them calls `GET /api/teacher/plan`
- **THEN** the teacher gets 200
- **AND** the admin and the student get 403 `FORBIDDEN` and the client without a session 401 `UNAUTHENTICATED`, with no plan in the body
