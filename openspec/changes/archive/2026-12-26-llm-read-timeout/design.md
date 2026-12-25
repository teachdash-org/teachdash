# Design

## Context

`HttpLlmClient.send` maps a timeout to 504 only for `ResourceAccessException`, by the cause type. Test clients use a 200 ms read timeout (`LlmTestData.READ_TIMEOUT`). See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:** a read timeout is 504 wherever in the call it fires; llm tests that expect an answer do not depend on the speed of the JVM.

**Non-Goals:** retrying, other property values, a different mapping of error statuses.

## Decisions

### How the read timer works, and why elapsed time

Checked in the sources of Spring 7.0.10 and the JDK:

- `JdkClientHttpRequest.TimeoutHandler` starts one timer right after `sendAsync` and cancels it only when the body stream is closed. The read timeout thus covers the whole call (connecting, sending, waiting for the headers, reading the body to its end); it is not a time between two bytes. The timer is a scheduled `completeOnTimeout(timeout.toMillis())` and does not fire early.
- Fired before the headers: `HttpTimeoutException`, wrapped in `ResourceAccessException`.
- Fired after them: it only closes the body stream; the blocked or next read throws `IOException("closed")`, which `DefaultRestClient` wraps in a plain `RestClientException`. The handler's flag is private. There is no timeout type and no public sign, and a broken connection gives the same exception classes.

So `send` takes `System.nanoTime()` right before the call, and in the `RestClientException` branch the failure is a timeout when the elapsed time is at least `readTimeout.toMillis()` milliseconds. The timer starts after our clock, so a fired timer is always seen as a timeout.

Alternatives: matching the message "closed" depends on private texts; the JDK's `HttpRequest.timeout` did not cover the body (JDK-8208693), which is why Spring has its handler; an own timer around the call duplicates Spring's.

### Mapping

| Case | Exception in `send` | Result | Clock used |
|---|---|---|---|
| Limit reached before the headers | `ResourceAccessException` with a timeout cause | 504 | no (by type) |
| Limit reached after the headers, 200 | `RestClientException` | 504 (today 502) | yes |
| Connection broken during the body, before the limit | `RestClientException` | 502 | yes |
| Connection broken during the body, at or after the limit | `RestClientException` | 504 | yes |
| 4xx, 429, 5xx with a slow body | `RestClientResponseException` (`RestClientUtils.getBody` swallows the `IOException`) | 502 | no |
| Malformed URL | `IllegalArgumentException` | 502 | no |

The log line is unchanged: outcome, status `-` and the exception class. No Flyway migration and no new dependency.

### Test timeouts

| Value | Where | Reason |
|---|---|---|
| 10 s read, the default of `LlmTestData` | every client that expects no timeout | far above the longest cold first call seen (about 700 ms) |
| 2 s read | the timed-out request must first reach the stub: the test counts requests, plays a script, or an earlier attempt in the same call must succeed | 40 of 40 cold first calls succeeded at 2 s |
| 200 ms read | nothing depends on the request reaching the stub | a timeout on either path is the expected result |
| 30 s held delay (`LONGER_THAN_READ_TIMEOUT`) | the reply that must time out | clearly longer than every test timeout; the stub's close interrupts it, so it costs no time |

| Test | Read timeout | Note |
|---|---|---|
| `llm/R2-S1` `HttpLlmClientErrorTest` | 200 ms | |
| `llm/R2-S8` `HttpLlmClientErrorTest` | 2 s | counts requests |
| `llm/R2-S9` `HttpLlmClientErrorTest` | 2 s | script; earlier calls must succeed |
| `llm/R2-S11` `HttpLlmClientErrorTest` | 2 s | the first attempt must be answered |
| `llm/R2-S12` `HttpLlmClientErrorTest` | 2 s | for the two clients whose stub holds the body (200 and 503); the client of the broken connection keeps the default, so a stall cannot turn its 502 into 504 |
| `llm/R3-S4` `HttpLlmClientNotConfiguredTest` | 2 s | script |
| `llm/R4-S4` `LlmUsageRecordTest.aFailedRetryRecordsTheAnsweredTokens` | 2 s for the `slow` stub's client only | the first attempt must be answered |
| `llm/R4-S6` `LlmUsageRecordTest` | 200 ms for the `slow` stub's client only | the other clients expect other results and keep the default |

The connect timeout of the tests stays 2 s.

### Stub

`StubLlmServer.Reply` gets two options. Both call `sendResponseHeaders(status, length)` with the body's content length, write the asked first part of the body (less than all of it; none for the 503 of `llm/R2-S12`) and flush the response stream (without the flush the JDK server does not send the headers early). The two existing uses of the 4-argument `Reply` constructor keep compiling. Then:

- hold the rest of the body: wait for the given delay, which the stub's close interrupts;
- break: close the exchange at once without writing the rest, so the client sees the connection end short of the content length.

### Cost and proof

Five waits of 2 s instead of 0.2 s and two new ones: about 13 s more over three test classes. Proof runs, before and after the change, recorded in the PR block "Proofs":

- only the three `HttpLlmClient*Test` classes (no database);
- a Linux JDK 25 container with the CI JVM flags `-XX:TieredStopAtLevel=1 -XX:+UseSerialGC`, on 2 CPUs;
- a fresh JVM for each repetition (the cause is the cold first call), several side by side, at least 20 JVMs per run, about a minute or a little more;
- the run before must show at least one failure with an unexpected 504 or 502, otherwise the load is raised until it does; the run after, with the same load, must show none.

## Risks / Trade-offs

- [A stall longer than 2 s in a 2 s test fails it] → about 3 times the longest stall seen (about 700 ms, cause not explained). It is a margin, not a guarantee.
- [A connection broken at or after the limit is reported as a timeout] → accepted: the caller has waited the whole read timeout.
- [A later Spring release changes the exception after the headers] → `llm/R2-S12` fails.
