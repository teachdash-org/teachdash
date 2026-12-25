# Spec Delta

## MODIFIED Requirements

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
