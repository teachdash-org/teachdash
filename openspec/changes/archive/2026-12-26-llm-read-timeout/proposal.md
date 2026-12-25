# Proposal

## Why

Tests with `StubLlmServer` fail now and then and make the CI of PRs red (#1089). The cause is a 200 ms read timeout in every test client, and behind it a production bug: when the headers arrive in time and the body does not, `HttpLlmClient` answers 502 `LLM_PROVIDER_ERROR` instead of 504 `LLM_TIMEOUT`.

## Clarifications

All decided by the main agent on the engineer's delegation (unattended run).

1. One change holds the production fix and the test timeouts. No assertion gets weaker.
2. Spec: llm R2 is MODIFIED, no requirement is added, one new scenario `llm/R2-S12`. `llm/R2-S1` keeps "set to 200 ms".
3. The production fix goes by elapsed time on a monotonic clock, unless Spring has a cleaner sign. Usage counting, no retry of a timeout and no provider text stay.
4. A test that is not about the timeout gets a generous timeout. A test about it gets its own short one, with a delay clearly longer and room for a cold first call in mixed tests.
5. The stub can send and flush the headers and then hold the body until the test ends.
6. Proof in the PR block "Proofs": a probe of the three `HttpLlmClient*Test` classes only, before and after, in a Linux JDK 25 container with the CI JVM flags, a fresh JVM per repetition, several side by side on 2 CPUs, at least 20 JVMs per run, about a minute or a little more. The run before must show at least one failure with an unexpected 504 or 502 (the load is raised until it does), the run after with the same load none.
7. The PR has `Closes #1089`.
8. R2 is shortened to stay under the 500-character limit; the exception type (`LlmBadAnswerException`) stays in `llm/R2-S7` and the malformed-URL example in `llm/R2-S10`. No behaviour change.
9. Existing tests change only their timeouts and delays, no assertion. A run decision (unattended), checked by a fresh `reviewer` on the test diff.

Details:

- A. Elapsed time is accepted, as Spring has no cleaner sign: `System.nanoTime()` right before the call; for the other `RestClientException`, elapsed >= read timeout (in the milliseconds Spring uses) means timeout. The timer starts after our clock, so a fired timer is always seen as a timeout.
- B. A connection that breaks while the body is read, at or after the limit, is also 504: the caller has waited the whole read timeout, and both are failures without a retry. A break before the limit stays 502.
- C. A 4xx, 429 or 5xx status stays 502 also when its body comes too slowly: the provider has already answered with a failure.
- D. An `IllegalArgumentException` (malformed URL) stays 502 with no clock; `ResourceAccessException` keeps the check by type.
- E. `llm/R2-S12` has three parts: headers, part of the body and then a held rest is 504, counted as `timeout`, not retried; headers, part of the body and then a broken connection is 502; a 503 with only the headers and a held body is 502 (C). The last two parts pass today and stop the fix from calling every body failure a timeout.
- F. Test timeouts: default 10 s; 2 s for a test where the timed-out request must first reach the stub; 200 ms only where nothing depends on that (`llm/R2-S1`, `llm/R4-S6`). The held delay is 30 s and ends when the stub closes.
- G. No new dependency, no property and no default changes (60 s read, 5 s connect). `docs/deployment.md` says what the 60 s cover.
- H. PR #1147 (`local-llm-bridge`) does not change `HttpLlmClient`, `LlmProperties` or llm R2. Its bridge answers within 55 s, below the 60 s.

## Research

- Why the tests fail (CI artifacts and reproduction with the real client and stub): confirmed, the 200 ms read timeout on a cold or loaded JVM. With the timer firing before the headers the result is 504; after them it is 502. At 2 s, 40 of 40 cold first calls succeeded; at 200 ms, 15 of 40. Keep-alive reuse, port reuse and shared state are refuted or not supported.
- Whether Spring 7.0.10 or the JDK gives a cleaner sign of a timeout after the headers: no (see design.md).

## What Changes

- `HttpLlmClient`: a read timeout that fires after the headers is 504 `LLM_TIMEOUT`.
- Tests: generous default timeouts, short ones only where a timeout is tested; the stub can hold or break a body; new test for `llm/R2-S12`.
- `docs/deployment.md`: the 60 s read timeout covers the whole call.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `llm`: R2 says what the read timeout covers; new scenario `llm/R2-S12`.

## Impact

Backend only: `com.teachdash.llm.HttpLlmClient`, llm test code, `docs/deployment.md`. No API, database, dependency or configuration change.

## Out of scope

Retrying, the property defaults, translating a slow error body, PR #1147.
