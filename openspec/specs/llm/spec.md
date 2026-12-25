# llm Specification

## Purpose
One backend interface for calls to a language model: a request with text and images goes to the configured provider
adapter, the answer and token counts come back, timeouts, provider failures and rejected answers map to fixed error codes,
an unconfigured client answers LLM_UNAVAILABLE at once, and nothing sensitive reaches logs or metrics. A fake client serves tests.
Features call the model through a metered client that records the tokens of every provider answer for 90 days and enforces
daily token limits per user and for all users, a teacher's limit coming from the teacher's tier, and a signed-in user can
read their own usage for today.

## Requirements

### Requirement: R1 A request with text and images reaches the provider and the answer and token counts come back
`LlmClient.complete` SHALL `POST` to `LLM_BASE_URL` (trailing `/` removed) plus `/chat/completions` with `model`, the token limit under the configured field, a system message and a user message of a text part and one `image_url` data-URI part per image. The key SHALL travel only as `Authorization: Bearer`. The answer is `choices[0].message.content`, the counts are `usage` `prompt_tokens` and `completion_tokens`. Calls count in `llm.calls` and `llm.tokens`.

#### Scenario: llm/R1-S1 Text and two images arrive in the chat completions body
- **GIVEN** a stub HTTP server answering a valid completion, the adapter configured with its URL (with a `/v1` path), model `test-model` and key `test-key`, and a request with system text, user text, two images (bytes and media types `image/png`, `image/jpeg`) and 300 maximum output tokens
- **WHEN** `complete` is called
- **THEN** the stub got one `POST /v1/chat/completions` whose JSON has `model` `test-model`, `max_tokens` 300, a `system` message with the system text, and a `user` message whose content is a `text` part with the user text followed by two `image_url` parts whose URLs are `data:image/png;base64,...` and `data:image/jpeg;base64,...` holding the exact bytes

#### Scenario: llm/R1-S2 A request without images has only the text part
- **GIVEN** the stub and the adapter, and a request with no images
- **WHEN** `complete` is called
- **THEN** the user message content holds exactly one `text` part and no `image_url` part

#### Scenario: llm/R1-S3 The token limit goes under the configured field name
- **GIVEN** the stub, and the adapter once with the default field name and once with `LLM_MAX_TOKENS_FIELD` `max_completion_tokens`, and a request with 300 maximum output tokens
- **WHEN** `complete` is called on each
- **THEN** the first body has `max_tokens` 300 and no `max_completion_tokens`; the second has `max_completion_tokens` 300 and no `max_tokens`

#### Scenario: llm/R1-S4 A field name other than the two supported ones stops start-up
- **GIVEN** an application context runner with `LLM_MAX_TOKENS_FIELD` set to `max_tokens`, to `max_completion_tokens` and to `limit`
- **WHEN** each context is started
- **THEN** the first two start and the third fails at binding

#### Scenario: llm/R1-S5 The key is sent only as a Bearer header
- **GIVEN** the stub recording headers, URL and body, and the adapter with key `secret-key-123`
- **WHEN** `complete` is called
- **THEN** the request has `Authorization: Bearer secret-key-123`, and the key appears nowhere else in the request line, other headers or body

#### Scenario: llm/R1-S6 The answer and the reported token counts are returned
- **GIVEN** the stub answering `choices[0].message.content` `Hello` with `usage` `prompt_tokens` 120 and `completion_tokens` 7
- **WHEN** `complete` is called with no validator
- **THEN** the response has the answer `Hello`, 120 input tokens and 7 output tokens

#### Scenario: llm/R1-S7 A validator that accepts ends the call after one request
- **GIVEN** the stub answering `Hello` with 120 and 7 tokens and a validator that accepts every answer
- **WHEN** `complete` is called
- **THEN** the validator got `Hello`, the stub saw one request, and the response holds `Hello` with 120 and 7 tokens

#### Scenario: llm/R1-S8 A successful call is counted by feature and token kind
- **GIVEN** a `SimpleMeterRegistry`, the stub answering with 120 and 7 tokens, and a request with feature `import`
- **WHEN** `complete` is called
- **THEN** `llm.calls` with tags `feature=import`, `outcome=ok` is 1, and `llm.tokens` is 120 with `kind=input` and 7 with `kind=output`, both with `feature=import`

#### Scenario: llm/R1-S9 A trailing slash on the base URL does not double the slash
- **GIVEN** the stub and the adapter once with the URL `http://host:port/v1` and once with `http://host:port/v1/`
- **WHEN** `complete` is called on each
- **THEN** the stub got `POST /v1/chat/completions` both times

### Requirement: R2 Timeout, provider failure and rejected answer map to fixed codes; a rejection is retried once
A connect or read timeout SHALL throw 504 `LLM_TIMEOUT`; the read timeout covers the whole call. A 4xx or 5xx (even with a slow body), a connection failed or broken before the limit, another client failure and a 200 not JSON or without content or `usage` SHALL throw 502 `LLM_PROVIDER_ERROR`, no provider text. A rejected answer SHALL be retried once; a second throws 502 `LLM_BAD_ANSWER`. Tokens of all attempts are summed. A timeout or provider error is not retried and replaces a rejection.

#### Scenario: llm/R2-S1 A read timeout is 504 LLM_TIMEOUT
- **GIVEN** a stub that delays its answer past the adapter's read timeout (set to 200 ms)
- **WHEN** `complete` is called
- **THEN** it throws an `ApiException` with status 504 and code `LLM_TIMEOUT`

#### Scenario: llm/R2-S2 A 4xx, 429 or 5xx answer is 502 LLM_PROVIDER_ERROR without provider text
- **GIVEN** the stub answering once each 400, 401, 429 and 503 with a body `provider says: secret detail`
- **WHEN** `complete` is called for each
- **THEN** each throws an `ApiException` with status 502 and code `LLM_PROVIDER_ERROR`, and neither its message nor the error body the API handler renders from it contains `secret detail`

#### Scenario: llm/R2-S3 A refused connection is 502 LLM_PROVIDER_ERROR
- **GIVEN** the adapter pointed at a port where nothing listens
- **WHEN** `complete` is called
- **THEN** it throws an `ApiException` with status 502 and code `LLM_PROVIDER_ERROR`

#### Scenario: llm/R2-S4 A 200 answer without usable content is 502 and its usage is still counted
- **GIVEN** a `SimpleMeterRegistry` and the stub answering 200 with `usage` 50 and 40 tokens and content missing, `null`, empty and blank, one answer each
- **WHEN** `complete` is called for each
- **THEN** each throws an `ApiException` with status 502 and code `LLM_PROVIDER_ERROR`, and `llm.tokens` has grown by 50 input and 40 output for each

#### Scenario: llm/R2-S5 A 200 answer without usage is 502 LLM_PROVIDER_ERROR
- **GIVEN** the stub answering 200 with content `Hello` and no `usage`, and another answer with `usage` lacking `completion_tokens`
- **WHEN** `complete` is called for each
- **THEN** each throws an `ApiException` with status 502 and code `LLM_PROVIDER_ERROR`

#### Scenario: llm/R2-S6 A rejected answer is retried once and an accepted retry returns summed tokens
- **GIVEN** the stub answering `bad` with 100 and 10 tokens, then `good` with 110 and 12 tokens, and a validator that accepts only `good`
- **WHEN** `complete` is called
- **THEN** the stub saw two requests with identical bodies, and the response holds `good` with 210 input and 22 output tokens

#### Scenario: llm/R2-S7 Two rejections throw LlmBadAnswerException with the summed tokens
- **GIVEN** the stub answering `bad` with 100 and 10 tokens twice, and a validator that rejects every answer
- **WHEN** `complete` is called
- **THEN** it throws `LlmBadAnswerException` with status 502 and code `LLM_BAD_ANSWER` carrying 200 input and 20 output tokens, the stub saw two requests, and the exception message holds neither answer

#### Scenario: llm/R2-S8 A timeout or a provider error is not retried
- **GIVEN** the stub counting requests, answering once with a delay past the read timeout, once with 503, and a validator that accepts
- **WHEN** `complete` is called for each
- **THEN** each throws its code (`LLM_TIMEOUT`, `LLM_PROVIDER_ERROR`) and the stub saw exactly one request for each call

#### Scenario: llm/R2-S9 Each outcome is counted under its own tag
- **GIVEN** a `SimpleMeterRegistry`, the stub, and feature `import`
- **WHEN** `complete` is called five times: once answering ok with no validator, once with a first answer rejected and a second accepted, once timing out, once failing with 503, and once rejected twice
- **THEN** `llm.calls` with `feature=import` is 2 for `outcome=ok` (the first and second calls), 1 for `timeout` (the third), 1 for `provider_error` (the fourth) and 1 for `bad_answer` (the fifth); after the fifth call `llm.tokens` has grown by the summed counts of both its attempts

#### Scenario: llm/R2-S10 A 200 answer that is not JSON, or a malformed base URL, is 502 LLM_PROVIDER_ERROR
- **GIVEN** log output captured, the stub answering 200 with `text/html` body `<html>secret page</html>` and another 200 with body `{"choices": [` , and the adapter pointed at the base URL `not a url`
- **WHEN** `complete` is called for each
- **THEN** each throws an `ApiException` with status 502 and code `LLM_PROVIDER_ERROR`, no error message or log line contains `secret page`, and the stub saw one request for each answer

#### Scenario: llm/R2-S11 A timeout on the retry wins over the earlier rejection
- **GIVEN** a `SimpleMeterRegistry`, the stub answering `bad` with 100 and 10 tokens and then delaying past the read timeout, and a validator that rejects `bad`
- **WHEN** `complete` is called
- **THEN** it throws an `ApiException` with status 504 and code `LLM_TIMEOUT`, the stub saw two requests, `llm.calls` has `outcome=timeout` 1, and `llm.tokens` has grown by 100 input and 10 output

#### Scenario: llm/R2-S12 A body that is too slow is a timeout, a broken one a provider error
- **GIVEN** a `SimpleMeterRegistry`, a stub that sends 200, the headers and part of the body at once and then holds the rest past the adapter's read timeout, a second stub that sends 200, the headers and part of the body and then breaks the connection at once, and a third stub that sends 503 and only the headers and then holds the body past the read timeout
- **WHEN** `complete` is called on each
- **THEN** the first throws an `ApiException` with status 504 and code `LLM_TIMEOUT`, its stub saw one request and `llm.calls` with `outcome=timeout` is 1; the second and the third each throw an `ApiException` with status 502 and code `LLM_PROVIDER_ERROR`

### Requirement: R3 A client that is not configured answers LLM_UNAVAILABLE at once, and nothing sensitive reaches logs or metrics
A call whose `LLM_BASE_URL`, `LLM_API_KEY` or resolved model (R7) is blank SHALL throw 503 `LLM_UNAVAILABLE` at once and send no request; other features keep working, and the application and `GET /actuator/health` SHALL be unchanged. One start-up WARN SHALL name the features (`translation`, `import`) that are not configured, none when both are. Logs and metric tags SHALL carry no prompt, image, answer, key or provider body; an error line names only outcome, HTTP status and exception class.

#### Scenario: llm/R3-S1 A blank base URL, model or key answers LLM_UNAVAILABLE without a request
- **GIVEN** the stub and the adapter configured three times, each with one of base URL, model and key blank and the others set, and a `SimpleMeterRegistry`
- **WHEN** `complete` is called on each
- **THEN** each throws an `ApiException` with status 503 and code `LLM_UNAVAILABLE`, the stub saw no request, and `llm.calls` with `outcome=unavailable` is 1 for each

#### Scenario: llm/R3-S2 Start-up logs one WARN when not configured and none when configured
- **GIVEN** log output captured and the LLM configuration built three times: with base URL, `LLM_MODEL`, key and both per-feature models blank; with base URL `https://llm.example.com/v1`, key `key-secret-3`, `LLM_MODEL` blank and only `LLM_MODEL_IMPORT` `vision-model`; and with that URL and key and `LLM_MODEL` `test-model`
- **WHEN** its start-up check runs for each
- **THEN** the first logged exactly one WARN naming `translation` and `import`, the second exactly one WARN naming `translation` and not `import`, and the third none; no WARN holds the URL or the key

#### Scenario: llm/R3-S3 The application starts and health is unchanged when not configured
- **GIVEN** the test profile with no `LLM_*` values, and the same with all three set to a stub URL, key and model
- **WHEN** the application starts and `GET /actuator/health` is called in each
- **THEN** both contexts start, both health answers have the same status and the same components, and none is named `llm`

#### Scenario: llm/R3-S4 No log line or metric tag carries the prompt, images, answer, key or provider body
- **GIVEN** log output captured, a `SimpleMeterRegistry`, a request with system text `sys-secret-1`, user text `user-secret-2`, an image of recognisable bytes, key `key-secret-3`, and stub answers `answer-secret-4`, a 503 with body `body-secret-5`, a timeout, a non-JSON 200 body, and a validator rejecting twice
- **WHEN** `complete` is called for each, and once not configured
- **THEN** no log line contains `sys-secret-1`, `user-secret-2`, the image bytes or their base64, `key-secret-3`, `answer-secret-4` or `body-secret-5`; no meter tag value contains them; an error line names only the outcome, the HTTP status and the exception class

#### Scenario: llm/R3-S5 With LLM_MODEL blank and one feature model set, only that feature works
- **GIVEN** the stub, base URL and key set, `LLM_MODEL` blank, and the adapter once with only `LLM_MODEL_IMPORT` `vision-model` and once with only `LLM_MODEL_TRANSLATION` `fast-model`
- **WHEN** each adapter is called with the feature `translation`, the feature `import` and no feature
- **THEN** the first sends only the `import` call, with model `vision-model`, and the second only the `translation` call, with model `fast-model`; every other call throws 503 `LLM_UNAVAILABLE` without a request

#### Scenario: llm/R3-S6 With LLM_MODEL blank and both feature models set, both features work without a WARN
- **GIVEN** log output captured, the stub, base URL and key set, `LLM_MODEL` blank, `LLM_MODEL_TRANSLATION` `fast-model` and `LLM_MODEL_IMPORT` `vision-model`
- **WHEN** the start-up check runs and the adapter is called with the features `translation` and `import`
- **THEN** both calls return the stub's answer, the requests carry `fast-model` and `vision-model`, and no WARN about configuration is logged

#### Scenario: llm/R3-S7 A blank base URL or key leaves no feature configured, even with both feature models set
- **GIVEN** log output captured, the stub, `LLM_MODEL` blank, `LLM_MODEL_TRANSLATION` `fast-model`, `LLM_MODEL_IMPORT` `vision-model`, and the configuration built once with a blank key and once with a blank base URL, the other one set
- **WHEN** for each, the start-up check runs and the adapter is called with the features `translation` and `import`
- **THEN** each logs exactly one WARN naming `translation` and `import`, every call throws 503 `LLM_UNAVAILABLE`, and the stub saw no request

### Requirement: R4 Every provider answer is recorded and the record is kept 90 days
Features SHALL call the model only through the metered client. A call with at least one provider answer (a 200 with valid token counts) SHALL write one `llm_usage` row (user, feature, model, summed tokens, time), whatever its outcome; other calls write none. The answer or error reaches the caller unchanged, also when the write fails. A call without a known user or inside a transaction is refused before the provider. Rows older than 90 days are deleted nightly; a user's rows go with the user.

#### Scenario: llm/R4-S1 An answered call writes one row and returns the answer
- **GIVEN** teacher A, the model `test-model`, the clock at `2030-03-15T10:00:00Z`, and a provider answering `Hello` with 120 input and 7 output tokens
- **WHEN** the metered client is called for A with feature `import`, then with no feature, then with a feature of 300 characters
- **THEN** each call returns `Hello` with 120 and 7 tokens and writes exactly one row with A, the model `test-model`, 120 input, 7 output, `created_at` `2030-03-15T10:00:00Z` and the feature `import`, `unknown` and the 300 characters

#### Scenario: llm/R4-S2 Two attempts give one row with the summed tokens
- **GIVEN** teacher A, a validator that accepts only `good`, and a provider answering `bad` with 100 and 10 tokens then `good` with 110 and 12, and for a second call `bad` then `good` each with 2147483647 input and 1 output tokens
- **WHEN** the metered client is called twice for A
- **THEN** the first call returns `good` and writes one row with 210 input and 22 output tokens, and the second returns 2147483647 input tokens (the sum is capped, not overflowed) and writes one row with 2147483647 input and 2 output

#### Scenario: llm/R4-S3 LLM_BAD_ANSWER writes a row and stays LLM_BAD_ANSWER
- **GIVEN** teacher A, a validator that rejects every answer, and a provider answering `bad` with 100 and 10 tokens twice
- **WHEN** the metered client is called for A
- **THEN** it throws 502 `LLM_BAD_ANSWER` carrying 200 input and 20 output tokens, and one row holds 200 and 20

#### Scenario: llm/R4-S4 A failure on the retry keeps its code and the answered tokens are recorded
- **GIVEN** teacher A, a validator that rejects `bad`, and a provider answering `bad` with 100 and 10 tokens and then, one case each, a delay past the read timeout, a 503, and a 200 with blank content and usage 50 and 40
- **WHEN** the metered client is called for A once per case
- **THEN** the calls throw 504 `LLM_TIMEOUT`, 502 `LLM_PROVIDER_ERROR` and 502 `LLM_PROVIDER_ERROR`, and each writes one row: 100 and 10, 100 and 10, and 150 and 50

#### Scenario: llm/R4-S5 A 200 answer with usage but blank content writes a row
- **GIVEN** teacher A and a provider answering 200 with blank content and usage 50 and 40
- **WHEN** the metered client is called for A
- **THEN** it throws 502 `LLM_PROVIDER_ERROR` and one row holds 50 input and 40 output tokens

#### Scenario: llm/R4-S6 A call without an answer writes nothing
- **GIVEN** teacher A and, one case each, a client that is not configured, a provider delaying past the read timeout, one answering 503, and one answering 200 with content and no usage
- **WHEN** the metered client is called for A once per case
- **THEN** the calls throw `LLM_UNAVAILABLE`, `LLM_TIMEOUT`, `LLM_PROVIDER_ERROR` and `LLM_PROVIDER_ERROR`, and `llm_usage` is empty

#### Scenario: llm/R4-S7 A failed write keeps the answer or the original error
- **GIVEN** log output captured, teachers A and B, the key `key-secret-3`, the prompt `user-secret-2`, and A deleted while the call runs, so the row cannot be written; then B deleted the same way during a call whose answers are all rejected
- **WHEN** the metered client is called for each
- **THEN** A's call returns `answer-secret-4`, B's call throws 502 `LLM_BAD_ANSWER`, no row exists, and each call logged one ERROR line with the user ID, the token counts and the exception class that holds neither `user-secret-2`, `answer-secret-4` nor `key-secret-3`

#### Scenario: llm/R4-S8 No database connection is held during the provider call, and a caller's transaction is refused
- **GIVEN** teacher A, a provider answering `Hello`, and a validator that records the number of active pool connections while the call runs
- **WHEN** the metered client is called for A outside a transaction, then inside an open transaction
- **THEN** the first call saw no connection held and returns the answer; the second throws an `IllegalStateException`, the provider got no second request and there is still one row

#### Scenario: llm/R4-S9 A call without a known user is refused before the provider
- **GIVEN** a provider counting requests, and a client that is not configured
- **WHEN** each client's metered client is called with a null user ID and with an ID that no user has
- **THEN** each call throws an `IllegalArgumentException`, not `LLM_UNAVAILABLE`, the provider got no request and nothing is written

#### Scenario: llm/R4-S10 Rows older than 90 days are deleted and a user's rows go with the user
- **GIVEN** teacher A with rows created exactly 90 days before the clock, 90 days and 1 millisecond before it, and one hour before it, and teacher B with one new row
- **WHEN** the usage cleanup runs, and then B is deleted
- **THEN** after the run only the row older than 90 days is gone, and after the deletion B's row is gone and A's two rows stay

#### Scenario: llm/R4-S11 The cleanup runs at 04:00 UTC and can be disabled
- **GIVEN** the application started with `teachdash.llm.usage-cleanup.enabled=true` and no cron, then with the cron `0 30 5 * * *`, then with `enabled=false`
- **WHEN** its scheduled tasks are read
- **THEN** the first has one usage cleanup task with `0 0 4 * * *` in UTC, the second has `0 30 5 * * *` in UTC, and the third has none

#### Scenario: llm/R4-S12 The cleanup is skipped while another run holds the lock
- **GIVEN** a row 91 days old and another database session holding the usage cleanup's advisory lock
- **WHEN** the cleanup runs, then the lock is released and it runs again
- **THEN** the first run leaves the row, the second deletes it, and no advisory lock is left

#### Scenario: llm/R4-S13 Only the llm package can reach the unmetered client
- **GIVEN** the backend's production sources and the started application
- **WHEN** the sources outside the `llm` package and the client beans are inspected
- **THEN** no such source names `LlmClient` or `HttpLlmClient`, the metered client is not an `LlmClient`, and the context still has exactly one `LlmClient` bean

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

### Requirement: R7 Each feature uses its resolved model
A feature's resolved model SHALL be its own setting (`LLM_MODEL_TRANSLATION` for `translation`, `LLM_MODEL_IMPORT` for `import`) when not blank (whitespace is blank), else `LLM_MODEL`; a call with another or no feature uses `LLM_MODEL`. The request body, the `llm_usage` row and the translation cache key SHALL hold the resolved model, not trimmed. One `LLM_MAX_TOKENS_FIELD` applies to every model.

#### Scenario: llm/R7-S1 The request body carries the model of the call's feature
- **GIVEN** the stub and the adapter with `LLM_MODEL` `test-model`, `LLM_MODEL_TRANSLATION` `fast-model`, `LLM_MODEL_IMPORT` `vision-model` and `LLM_MAX_TOKENS_FIELD` `max_completion_tokens`
- **WHEN** `complete` is called with the features `translation`, `import`, `grading` and no feature
- **THEN** the four request bodies have `model` `fast-model`, `vision-model`, `test-model` and `test-model`, and each carries the token limit in `max_completion_tokens` and has no `max_tokens`

#### Scenario: llm/R7-S2 The usage row holds the model of the call's feature
- **GIVEN** teacher A, the models `test-model`, `fast-model` for translation and `vision-model` for import, and an answering provider
- **WHEN** the metered client is called for A with the features `translation`, `import` and `grading`
- **THEN** the three `llm_usage` rows hold the models `fast-model`, `vision-model` and `test-model`

#### Scenario: llm/R7-S3 An unset, empty or blank feature model falls back to LLM_MODEL
- **GIVEN** the stub, `LLM_MODEL` `test-model`, and the adapter with `LLM_MODEL_IMPORT` `vision-model` and `LLM_MODEL_TRANSLATION` in turn unset, empty and two spaces; then with `LLM_MODEL_TRANSLATION` `fast-model` and `LLM_MODEL_IMPORT` in turn unset, empty and two spaces; and with `LLM_MODEL_TRANSLATION` `" fast-model "` (a space on each side)
- **WHEN** each adapter is called with the features `translation` and `import`
- **THEN** the feature whose own model is unset, empty or blank sends `test-model`, and the other sends its own model; the last adapter's `translation` request carries `" fast-model "` with both spaces

#### Scenario: llm/R7-S4 Only a change of the resolved translation model misses the translation cache
- **GIVEN** a translation cached while `LLM_MODEL` was `text-model` with no feature model, and a provider answering another translation
- **WHEN** the same request is sent with `LLM_MODEL` `text-model` to the application started with `LLM_MODEL_IMPORT` `vision-model`, then with `LLM_MODEL_TRANSLATION` `text-model`, then with `LLM_MODEL_TRANSLATION` `fast-model`
- **THEN** the first two answer the cached translation without a provider request; the third sends one request with model `fast-model` and answers the new translation, and the old cache row stays unchanged

#### Scenario: llm/R7-S5 The environment variables set the feature models
- **GIVEN** the application's configuration with `LLM_MODEL` `text-model`, once with `LLM_MODEL_TRANSLATION` `fast-model` and `LLM_MODEL_IMPORT` `vision-model` in the environment, and once with both unset
- **WHEN** it is started and the resolved model of each feature is read
- **THEN** the first gives `fast-model` for `translation` and `vision-model` for `import`, and the second `text-model` for both
