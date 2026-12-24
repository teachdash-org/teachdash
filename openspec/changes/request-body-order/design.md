## Context

Ten endpoints read the body raw. They read at most limit+1 bytes in the controller and throw 413 there, so the size is judged before the service has checked the target. The services of nine of them already take their locks, answer 404 and only then parse the `String`; the tenth, the live draft, keeps its order (D3b).

## Goals / Non-Goals

**Goals:** 403, 401, 404, 413, 400, 409 on the nine writes; no lock, transaction or database connection held while a body arrives.

**Non-Goals:** the live draft order, `@RequestBody` endpoints, uploads, the Caddy limit.

## Order today and after

"403/401" is CSRF, session and role in the filter chain. "Malformed id" is a path id that is not a UUID: a `UUID` path variable fails before the controller method, so the body is not read.

| Endpoint | Today | After |
|---|---|---|
| Answer submit (`PUT /api/student/.../items/{itemId}/answer`) | 403/401, malformed id 404, 413, 404, 400, 409 (`HOMEWORK_LOCKED`, `NO_ATTEMPTS_LEFT`) | 403/401, malformed id 404, 404, 413, 400, 409 |
| Verdict PUT | 403/401, malformed id 404, 413, 404, 400, 409 (`ANSWER_AUTO_CHECKED`, `ANSWER_CHANGED`) | 403/401, malformed id 404, 404, 413, 400, 409 |
| Comment PUT | 403/401, malformed id 404, 413, 404, 400, 409 (`ANSWER_CHANGED`) | 403/401, malformed id 404, 404, 413, 400, 409 |
| Homework create | 403/401, malformed id 404, 413, 404 (course, student), 400, then the body's items (404, 409) and the homework limit 409 | 403/401, malformed id 404, 404, 413, 400, items, limit |
| Homework PATCH | 403/401, malformed id 404, 413, 404, 400, 409 (`HOMEWORK_LOCKED`) | 403/401, malformed id 404, 404, 413, 400, 409 |
| Item state PUT | 403/401, malformed id 404, 413, 404 (homework, item), 400, 409 (`HOMEWORK_NOT_ON_REVIEW`) | 403/401, malformed id 404, 404, 413, 400, 409 |
| Return | 403/401, malformed id 404, 413, 404, 400, 409 (`HOMEWORK_NOT_ON_REVIEW`, `HOMEWORK_ITEMS_ALL_DONE`) | 403/401, malformed id 404, 404, 413, 400, 409 |
| Complete | 403/401, malformed id 404, 413, 404, 400, 409 (`HOMEWORK_NOT_ON_REVIEW`, `HOMEWORK_ITEMS_OPEN`) | 403/401, malformed id 404, 404, 413, 400, 409 |
| Wordlist add | 403/401, malformed id 404, 413, 404, 400, 409 (`TRANSLATION_NOT_APPLICABLE`, `VOCABULARY_LIMIT_REACHED`) | 403/401, malformed id 404, 404, 413, 400, 409 |
| Live draft (`PUT /api/student/live-session/drafts/{itemId}`) | 403/401, 413, malformed id or session or item 404, 429, 400 | unchanged (`itemId` is read as a `String`, so a malformed one comes after the size) |

The 404 of an item id inside a homework create body comes from the item rules, after the parse; an over-limit body is never parsed, so it is 413. "404" in the order means the ids of the path.

## Decisions

### Read in the controller, refuse in the service (D5, D8)

`com.teachdash.common.RequestBodyText`:

- a `final class`, not a record, with no `toString()` override, so printing it gives the class name and hash, never the body;
- `static read(HttpServletRequest)` (64 KiB) and `static read(HttpServletRequest, int maxBytes)`: read `maxBytes + 1` bytes at most from the input stream, whatever the content type; an `IOException` becomes `UncheckedIOException`, as today;
- `String text()`: the UTF-8 text, or throws `ApiException.fileTooLarge(limit)`.

**Memory:** while reading, at most limit+1 bytes are buffered. Over the limit, the object keeps only that fact and the limit; the bytes are dropped. Within the limit it keeps the body, as today.

The read stays outside the transaction; only the throw moves into `text()`, called where the service parses, inside the existing transaction. A thrown `ApiException` rolls it back and nothing was written yet.

### Where `text()` is called

The `String body` parameter becomes `RequestBodyText body` in the nine writes:

| Method | `text()` is called | Comes after | Comes before |
|---|---|---|---|
| `AnswerService.submit` | `parse(body.text())`, as an argument of the private `submit` | the assignment, open lesson, visible item and answerable type checks | answer validation, `HOMEWORK_LOCKED`, `NO_ATTEMPTS_LEFT` |
| `AnswerVerdictService.set` | `answerService.parse(body.text())` | `lockAndFind` | `ANSWER_AUTO_CHECKED`, `ANSWER_CHANGED` |
| `AnswerCommentService.set` | `answerService.parse(body.text())` | `lockAndFind` | `ANSWER_CHANGED` |
| `HomeworkService.create` | `parseCreate(body.text())` | teacher, course, assignment | item rules and the homework limit |
| `HomeworkService.patch` | `parsePatch(body.text())` | `lockWrite` | `HOMEWORK_LOCKED` |
| `HomeworkService.setItemState` | `parseState(body.text())` | `lockWrite`, `hasItem` | `HOMEWORK_NOT_ON_REVIEW` |
| `HomeworkService.returnHomework`, `completeHomework` | `parseComment(body.text())` | `lockWrite` | `HOMEWORK_NOT_ON_REVIEW` and the item-state 409s |
| `WordlistAddService.add` | `parse(body.text())` | access, lesson, item and type | `TRANSLATION_NOT_APPLICABLE`, `VOCABULARY_LIMIT_REACHED` |

`AnswerController` passes `RequestBodyText.read(request)` to the service and loses its private `readBody`. `StudentLiveDraftController` calls `read(request, maxDraftBytes).text()` at once, so it keeps 413 first. `AnswerRequestBody` is deleted. After the move no other feature imports a class of the package `com.teachdash.answers.api` itself; the existing imports of `com.teachdash.answers.api.dto` in `homework` are response types and stay.

### Two tests that call the services directly (D15)

`live/api/LiveEventAnswerApiTest` (`live-lesson` R5-S7) calls `AnswerService.submit` and `live/api/LiveAnswerUpdatedApiTest` calls `AnswerCommentService.set` with a `String`, inside a transaction that is rolled back. With the new signatures they do not compile, so pass 2 changes the body argument of these two calls to a `RequestBodyText` read from a `MockHttpServletRequest`. Nothing else in these two tests changes. Pass 1 cannot do it: it may add only 501 stubs and migrations. A `String` overload of the two methods was rejected: production code that only tests use, with no size check.

### No lock while the body arrives

The controllers call `read` as an argument of the service call, so it completes before the transactional proxy is entered. There is no transaction on any controller. `api-errors` R4-S4 holds this with four held requests (homework PATCH against a delete, comment PUT against an unassign, submit against a lesson close, homework PATCH against the deactivation of its teacher, which answers 204 while the body is unsent and leaves the held request 401): each starts a request, waits until a server thread is inside `readNBytes` called from `com.teachdash`, and then runs a write that needs the same rows. `Expect: 100-continue` is not used as the signal: Tomcat answers it before the servlet reads. Mutation proof: move the read into `text()`, so it happens after the locks; the delete, the unassign, the close and the deactivation then block and R4-S4 is red.

All nine writes take the already-read `RequestBodyText` as a parameter, so the four held cases stand for all of them. A database connection held without a lock while the body arrives is excluded too: no transaction exists before the service call.

### "Read" in `item-wordlist` R3 means parsed

Main `item-wordlist` R3 says "400 body (read after it)" and R3-S13 "The body is read after the access checks". There "read" means parsed: the bytes are taken before the access checks, on `main` too (`WordlistAddController`), and the observable order is the one the spec states. No delta (D16).

### Races (D9)

The 404 and 401 are decided by the existing locked lookups after the body has arrived:

- teacher writes: the teacher row `FOR UPDATE` (active only, else 401), the course lock, the assignment row, then the homework or answer row. Unassign, student removal, homework delete and teacher deactivation take the teacher row first, so each either finishes before the lookup (404 or 401) or waits for the write;
- answer submit: the assignment row, then the open-lesson access row `FOR SHARE` (and first the teacher and student rows for an item type that links files). A close, unassign, removal or deactivation either finishes before the lookup (404) or waits for the submit;
- wordlist add: teacher row `FOR SHARE`, student row `FOR UPDATE` (active only, else 401), the assignment and the open lesson rows.

No lock is added, removed or reordered.

### Cut-off, chunked and oversize bodies (D7b, D7c)

Probed on the running app (temporary test, deleted), submit endpoint:

- a body cut off by the client (`Content-Length` or chunked) and a broken chunk header: Tomcat itself commits a 400 with its own JSON body, for any target alike, before the lookup. There is no ERROR line, at most one WARN "Exception after the response was committed: UncheckedIOException", and none of the sent text is logged. It stays as it is; no scenario, since it would test Tomcat;
- a chunked body and a declared body over the limit are refused as soon as 65537 bytes have arrived, without waiting for the rest;
- `Content-Length: 70000` with 10 bytes sent: the server waits for the bytes. There is no early refusal on the header.

### Frontend

No frontend change. `AnswerFrame` shows a banner for 413 and re-reads the lesson on 404; no other caller reacts to the 413 of these endpoints. An accepted answer can come close to 64 KiB (`item-reorder` R2-S15); on an own item the 413 is unchanged.

### Rejected alternatives

- Read the body under the locks (the issue's wording): a slow client would hold rows and a database connection.
- Unlocked scoping check, then the body, then the locked re-check: the same responses for one more query set per write, and the same scoping rules written twice.
- A servlet filter or `@ControllerAdvice` size check: it runs before the lookup, which is the defect.
- Catch the 413 in the controller and rethrow after a separate lookup: two transactions and duplicated scoping.
- An early refusal on `Content-Length`: a second rule for the same status (D7c).

## Spec checklist

- **Hanging external call:** none is made. A hanging client holds a request thread and its socket, as today (the container's read timeout ends a silent one; a trickling one can last longer); it holds no database connection and no lock.
- **Malformed or repeated query:** not applicable, no query parameter is read.
- **Wrong body:** an own target answers 413 for any 65537 bytes, else 400 as before; a missing target answers 404 for any complete body; a cut-off or broken one is the container's 400 (D7b).
- **Control characters and surrogates:** unchanged; the existing parsers check them after `text()`, and an over-limit body is never parsed.
- **Races with removing a student and deactivating a teacher:** above (D9), with the lock that covers each.
- **Limits of numbers and dates:** 65536 bytes accepted and 65537 refused; more than 50 `itemIds` is one error (R1-S6); date limits unchanged.
- **Logs:** no new log line; `RequestBodyText` prints no body; the 413 carries only the limit (R4-S3 checks the log).
- **One test per lock that turns red without it:** not applicable to new locks, none is added; the existing race tests cover the existing ones. The new rule "no lock during the read" has R4-S4.

## Limits

64 KiB (65536 bytes) for the nine writes and the configured draft limit (8 KiB) for the live draft, both unchanged. Caddy's 1 MB limit on `/api/*` is unchanged.

## Flyway migrations

None. No new dependency.

## Files touched

Main, under `backend/src/main/java/com/teachdash/`: `common/RequestBodyText.java` (new), `answers/api/AnswerRequestBody.java` (deleted), `answers/api/{AnswerController,AnswerVerdictController,AnswerCommentController}.java`, `answers/domain/{AnswerService,AnswerVerdictService,AnswerCommentService}.java`, `homework/api/HomeworkController.java`, `homework/domain/HomeworkService.java`, `vocabulary/api/WordlistAddController.java`, `vocabulary/domain/WordlistAddService.java`, `live/api/StudentLiveDraftController.java`.

Tests, under `backend/src/test/java/com/teachdash/`: new `homework/api/HomeworkOverLimitApiTest`, `homework/api/OverLimitSlowBodyApiTest`, `vocabulary/api/WordlistAddOverLimitTest`, `support/HeldBodyRequest`; changed `answers/api/{SubmitAnswerTest,AnswerVerdictApiTest,AnswerCommentApiTest}`, `homework/api/HomeworkCreateApiTest`; `live/api/{LiveEventAnswerApiTest,LiveAnswerUpdatedApiTest}` (D15, pass 2). In pass 2 the last assertion of the deactivation case in `homework/api/OverLimitSlowBodyApiTest` also changes, from "equal to the row before" to "no row" (D19).

## Risks / Trade-offs

- [A client relies on 413 for a foreign target] The frontend only writes to targets it has read; no frontend change.
- [The body of a request that will be 404 is still read] At most limit+1 bytes, as today.
- [R4-S4 reads thread stacks] It is test-only and waits with a deadline, so a change of the helper's read call fails the test instead of passing it.
