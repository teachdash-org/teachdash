# Proposal

## Clarifications

Issue #928 (`api-errors-rejected-parameter`), found in the review of #448 (PR #913, finding F5). Backend only; unattended run.

Engineer's decisions (answer of 2026-12-24, "По рекомендациям", to the main agent's batch):

1. Reproduce first, in the full application; if not reproduced, no code change: comment on the issue and park it. [engineer]
2. If reproduced, proceed as the issue says: map `RequestRejectedException` in the shared `ApiExceptionHandler` to 400 `MALFORMED_REQUEST` with no `errors`, as #448 does for a refused query string; the log line holds neither the sent name nor the value; a scenario in `api-errors`, tested on one public and one logged-in endpoint. [engineer]

Decided by the orchestrator in the unattended run:

3. Reproduced in the full application (stack on port 38080) on the public `POST /api/auth/login` with a valid XSRF token, form body `X%00=1`, no query string: 500 `INTERNAL_ERROR` and one ERROR "Unhandled exception" line from the catch-all handler, whose message holds the decoded sent name. The exception comes from `@RequestBody` resolution reading the form through `getParameterMap`, where the default `StrictHttpFirewall` refuses the name. Controls: `X=1` gives 415; `%ZZ=1` and `=1` give 400 `MALFORMED_REQUEST` through the handler #448 added. The logged-in endpoint was not run by hand (the only account is in env files that may not be read); its code path is the same (the CSRF handler is header-only) and the pass-1 test proves it red. So decision 1's condition is met and decision 2 applies. Reason: the engineer's condition for proceeding. [decided by the orchestrator in the unattended run]
4. Place: ADD requirement `R5` to `api-errors`, no MODIFIED delta. Reason: #448 put the refused query string in `schedule` R2-S8 and R3-S6 (class lists only), which does not fit a rule for every endpoint; the open PR #997 (`request-body-order`) ADDS `api-errors` R4, so this is R5; a gap until #997 merges is accepted. Adding only is easiest to undo and overlaps no open PR (checked against #1041, #1039, #1038, #1027, #1019, #997: only #997 touches `api-errors`, by ADDED R4). [decided by the orchestrator in the unattended run]
5. Content: one requirement (below 500 characters), two scenarios: R5-S1 (public `POST /api/auth/login`, with the ordinary form `X=1` staying 415 as a control) and R5-S2 (`POST /api/admin/teachers` with `secret%00=value-marker`: a logged-in admin with the XSRF header gets 400; as controls, an admin without the header gets 403 `CSRF_INVALID`, a teacher 403 `FORBIDDEN`, no session 401 `UNAUTHENTICATED`, as before). What the firewall refuses does not change, only the answer and the log; a caller without access still gets 401 or 403 first, as `api-errors` R3 words it, and the 400 comes before any ownership or existence check, as `VALIDATION_FAILED` does (noted for the engineer as API behaviour). The log promise holds at the default log level. Reason: the issue's scope, the engineer's decision 2, and a test for the access claim so the fix cannot weaken access (spec-critic F1, F2, F3). The access order is merged into R5-S2 as controls, because a scenario green before the fix breaks the constitution's "Red (pass 1)" rule (every scenario's test fails at its THEN step in pass 1); spec-critic round 1 F1, decided by the orchestrator in the unattended run, with this reason. [decided by the orchestrator in the unattended run]
6. Tests: new methods only in the existing `ApiErrorsTest`, using `LogCapture` and a raw request as #448's `ClassListQueryApiTest` does; no existing test changes. Reason: the class already holds the helpers and the shared handler is its subject. [decided by the orchestrator in the unattended run]
7. Code: one `@ExceptionHandler(RequestRejectedException.class)` in `ApiExceptionHandler` next to the refused-parameters handler, logging a fixed WARN text without the exception. A rejection thrown inside the filter chain, before the DispatcherServlet, never reaches `@ControllerAdvice` and stays as it is. Reason: the issue's scope. [decided by the orchestrator in the unattended run]
8. Not taken: no "no session is started" or "no account is created" clause in R5-S1 and R5-S2, which a form body could never fail (F5). The R5-S2 reproduction on the logged-in endpoint is proven by the pass-1 test, red with 500 `INTERNAL_ERROR` before the fix (F6). Reason: spec-critic round 1. [decided by the orchestrator in the unattended run]
9. Narrowed "on every endpoint" to "on every endpoint that reads the form fields" in R5, the design Goals and Risks, and What Changes, after code-gate-reviewer-1 F1: the firewall checks a name only when something reads the parameters (Spring rebuilds a form body from `getParameterMap()` only for a POST with no query string; `spring.mvc.formcontent.filter.enabled=false`; the CSRF handler reads only the header), so an endpoint that does not read the form fields, a form POST with a query string, and PUT or PATCH form bodies answer as before (never 500, never the name in a log). To keep R5 below 500 characters the example "such as one holding a control character" moved out of the sentence (R5-S1 and R5-S2 hold it); no behaviour change. Undo: restore "every endpoint". [decided by the orchestrator in the unattended run]

## Why

A form body with a field name the firewall refuses gives 500 `INTERNAL_ERROR` and an ERROR log line that quotes the sent name, on every endpoint that reads the body. A client error should be a 400, and the log must not hold what the client sent.

## What Changes

- `POST` with `application/x-www-form-urlencoded` and a refused field name answers 400 `MALFORMED_REQUEST` with no `errors` on every endpoint that reads the form fields; one WARN line without the name or value (`api-errors` R5).
- No change to what the firewall refuses, to other errors or to any existing spec.

## Out of scope

Rejections raised inside the filter chain, a changed firewall configuration, query strings (done in #448), any frontend change.

## Capabilities

### New Capabilities

### Modified Capabilities
- `api-errors`: ADDED R5, the answer to a refused form field name.

## Impact

`backend/src/main/java/com/teachdash/common/ApiExceptionHandler.java`; tests in `ApiErrorsTest`. No API shape, migration or dependency change.
