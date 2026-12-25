# Spec Delta

## MODIFIED Requirements

### Requirement: R5 Daily token limits per user and for all users stop a call before the provider
A teacher (limit: `plans` R10) or student (configured) at or over their UTC day's tokens SHALL get 429 `LLM_LIMIT_REACHED`, `Retry-After` in seconds, rounded up, to UTC midnight; the admin has no user limit. Then all users' sum at or over the global cap gives 503 `LLM_BUDGET_EXHAUSTED`. These and R4's caller checks precede `LLM_UNAVAILABLE`. A refused call reaches no provider and writes nothing. A configured 0 refuses its calls; negative stops the start. `active` is the caller's check.

#### Scenario: llm/R5-S1 A user at or over the limit gets 429 with the seconds to midnight
- **GIVEN** teachers A and B on `free`, A with 150000 input and 50000 output tokens today and B with 200001, and the clock at `2030-03-15T10:00:00Z`
- **WHEN** A and B call the metered client, and A calls again at `2030-03-15T10:00:00.500Z` and at `2030-03-15T23:59:59.500Z`
- **THEN** each call throws 429 `LLM_LIMIT_REACHED` with `Retry-After` 50400, 50400, 50400 and 1, the provider got no request and no row is added

#### Scenario: llm/R5-S2 A call started below the limit may end above it
- **GIVEN** teacher A on `free` with 199999 tokens today, and a provider answering with 500 and 100 tokens
- **WHEN** A calls, a second call of A starts while the first still runs, and A calls a third time after both
- **THEN** the first two return their answers and write their rows, A's sum is 201199, and the third throws 429 `LLM_LIMIT_REACHED`

#### Scenario: llm/R5-S3 The limit follows the role and counts only the caller's rows
- **GIVEN** the student limit 100000, teacher A on `free` and student S with 100000 tokens today each, and teacher B on `pro` with 200000
- **WHEN** A and S call the metered client
- **THEN** S gets 429 `LLM_LIMIT_REACHED` and A's call reaches the provider, B's rows not counting for A

#### Scenario: llm/R5-S4 The global cap gives 503 without Retry-After
- **GIVEN** the global cap 10000000, and teacher A with no rows while other users' rows today sum to 9999999, then to 10000000
- **WHEN** A calls the metered client in each state
- **THEN** the first call reaches the provider; in the second state the call throws 503 `LLM_BUDGET_EXHAUSTED` with no `Retry-After`, without a provider request or a new row

#### Scenario: llm/R5-S5 The admin has no user limit but counts for and obeys the global cap
- **GIVEN** the default limits, an admin with 5000000 tokens today and a teacher on `free`
- **WHEN** the admin calls; then, with the admin's rows raised to 10000000, the admin and a teacher with no rows call
- **THEN** the first call reaches the provider and writes a row for the admin, and both later calls throw 503 `LLM_BUDGET_EXHAUSTED`

#### Scenario: llm/R5-S6 The user limit is answered before the global cap and before an unconfigured provider
- **GIVEN** teacher A on `free` with 200000 tokens today, the user limit, and, one case each, the global cap also reached, and a provider that is not configured
- **WHEN** A calls the metered client in each case
- **THEN** both calls throw 429 `LLM_LIMIT_REACHED`, not `LLM_BUDGET_EXHAUSTED` or `LLM_UNAVAILABLE`

#### Scenario: llm/R5-S7 The UTC day resets both limits and a row belongs to the day it was recorded
- **GIVEN** teachers A, B and C on `free`: A with 200000 tokens recorded at `2030-03-15T23:59:00Z`, other users' rows on that day that fill the global cap, B with no rows, and C with one row of 200000 tokens created at exactly `2030-03-16T00:00:00.000Z`
- **WHEN** A, B and C call at `2030-03-15T23:59:59Z` and again at `2030-03-16T00:00:00Z`; B then makes a call that starts at `2030-03-16T23:59:59Z` and is answered with 200000 tokens at `2030-03-17T00:00:01Z`, and calls once more
- **THEN** on the 15th A gets 429 and B and C get 503; on the 16th the calls of A and B reach the provider and C gets 429; the long call's row has `created_at` `2030-03-17T00:00:01Z`, and B's last call gets 429 because that row counts for the 17th

#### Scenario: llm/R5-S8 A limit of 0 refuses every call
- **GIVEN** no usage rows, a teacher on `free`, and the student limit 0 with the default global cap, then the default student limit with the global cap 0
- **WHEN** a teacher, a student and an admin call the metered client
- **THEN** in the first setting the student gets 429 and the calls of the teacher and the admin reach the provider; in the second all three get 503 `LLM_BUDGET_EXHAUSTED`

#### Scenario: llm/R5-S9 The limits default, follow the environment and reject negative values
- **GIVEN** the application's configuration with `LLM_DAILY_TOKENS_STUDENT` and `LLM_GLOBAL_DAILY_TOKENS` unset, then each set to an empty string, then 6 and 7, then one at a time -1; and with only `LLM_DAILY_TOKENS_TEACHER`, which is no longer read, set to -1
- **WHEN** it is started
- **THEN** unset and empty give 100000 and 10000000, the set values give 6 and 7, and each -1 of those two stops the start
- **AND** with `LLM_DAILY_TOKENS_TEACHER` -1 the start succeeds with 100000 and 10000000

#### Scenario: llm/R5-S10 Sums above the 32-bit range are compared exactly
- **GIVEN** the student limit 5000000000, the global cap 10000000000, student S with 4294967294 tokens today and teacher T on `pro` with 4294967296
- **WHEN** S calls, calls again after rows bring S's sum to exactly 5000000000, and T calls
- **THEN** S's first call reaches the provider, and S's second call and T's call throw 429 `LLM_LIMIT_REACHED`

### Requirement: R6 A signed-in user reads their own usage for today
`GET /api/llm/usage` SHALL answer any signed-in role with `{day, usedTokens, limitTokens}`: the current UTC day, the caller's own input plus output tokens recorded on it, and their daily limit, `null` for the admin. No other user's rows are counted or returned. The numbers are JSON integers. It answers also when a limit is reached, and without a session it answers 401.

#### Scenario: llm/R6-S1 A teacher and a student see only their own usage of today
- **GIVEN** the clock at 12:00 UTC on day D, teacher A on `free` with rows of 100 and 20 and of 30 and 5 tokens on D and a row on D-1 at 23:59:59.999, teacher B on `standard` with a row of 500 and 500 on D, and student S with a row of 7 and 3 on D
- **WHEN** A, B and S each call `GET /api/llm/usage`
- **THEN** A gets 200 `{"day": "D", "usedTokens": 155, "limitTokens": 200000}`, B `usedTokens` 1000 and `limitTokens` 500000, and S `usedTokens` 10 and `limitTokens` 100000

#### Scenario: llm/R6-S2 The admin sees their own usage and no limit
- **GIVEN** an admin with a row of 30 and 10 tokens today and a teacher with rows today
- **WHEN** the admin calls `GET /api/llm/usage`
- **THEN** the answer is 200 with `usedTokens` 40 and a `limitTokens` field that is `null`

#### Scenario: llm/R6-S3 No usage is 0, and no session is 401
- **GIVEN** a teacher on `free` with no rows and another user with rows today
- **WHEN** `GET /api/llm/usage` is called by that teacher and without a session
- **THEN** the teacher gets 200 with `usedTokens` 0 and `limitTokens` 200000, and the call without a session gets 401

#### Scenario: llm/R6-S4 Usage over the limit is still reported in full
- **GIVEN** teacher A on `free` with rows today summing to 3000000000 input and 2000000000 output tokens, over the user limit and the global cap
- **WHEN** A calls `GET /api/llm/usage`
- **THEN** the answer is 200 with `usedTokens` 5000000000 and `limitTokens` 200000, both written as JSON integers
