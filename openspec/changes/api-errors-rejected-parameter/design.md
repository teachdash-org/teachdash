# Design

## Context

See proposal.md, Clarifications 3: the exception is thrown while the `@RequestBody` argument is resolved (`RequestResponseBodyMethodProcessor`, then the form fields are read with `getParameterMap`), inside the DispatcherServlet, so `@ControllerAdvice` sees it. Today only the catch-all handler matches and logs the exception, whose message quotes the decoded name. #448 added `handleRefusedParameters` for `InvalidParameterException` (WARN, no name).

## Goals / Non-Goals

**Goals:** 400 `MALFORMED_REQUEST` with no `errors` and a log line without the name or value, on every endpoint that reads the form fields.

**Non-Goals:** changing what the firewall refuses; rejections thrown in the filter chain before the DispatcherServlet (they never reach the advice and stay as they are).

## Decisions

1. One `@ExceptionHandler(RequestRejectedException.class)` in `ApiExceptionHandler`, next to `handleRefusedParameters`, returning `problem(BAD_REQUEST, "MALFORMED_REQUEST")` and logging a fixed WARN text with no exception and no argument. Reason: the message of the exception quotes the sent name, as that of `InvalidParameterException` does, so it must not be logged. Alternative: a firewall bean that tolerates the name, rejected (it weakens the security chain).
2. Tests in `ApiErrorsTest` (a real server): a raw form `POST` with `LogCapture`, once on login with an XSRF token and no session (R5-S1, with `X=1` as the 415 control) and once as a logged-in admin on `POST /api/admin/teachers` (R5-S2), reading the log for the sent name and value; the same R5-S2 test also sends the form body as a teacher, as an admin without the XSRF header and with no session, as controls for the access order (403 `FORBIDDEN`, 403 `CSRF_INVALID`, 401 `UNAUTHENTICATED`), so it is red in pass 1 at the 400 step. The URL matchers in `SecurityConfig` answer these before argument resolution; there is no `@PreAuthorize`.

## Risks / Trade-offs

- [The handler is global: it also changes the answer for endpoints without a JSON body that read form parameters (`@RequestParam`, `@ModelAttribute`), and the 400 comes during argument resolution, before any ownership or existence check, as for `VALIDATION_FAILED`; it reveals nothing about another teacher's record] -> accepted; R5 says "on every endpoint that reads the form fields".
- [The log promise holds at the default log level: at DEBUG, `DispatcherServlet` logs "Resolved [...]" with the exception text, which quotes the name; `LogCapture` hears the active level only] -> accepted, no DEBUG is set for `org.springframework.web` in the application properties.

- [Another `RequestRejectedException` thrown inside a handler method also becomes 400] -> acceptable: it is a refused client request, and nothing but the firewall throws it today.
- [The `api-errors` requirement numbers have a gap (R4) until #997 merges] -> accepted, see Clarifications 4.
