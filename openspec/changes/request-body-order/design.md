## Context

`AnswerRequestBody.read` reads at most limit+1 bytes in the controller and throws 413 there, so the size is judged before the service has checked the target. The services already take their locks, answer 404 and only then parse the `String`.

## Goals / Non-Goals

**Goals:** 403, 401, 404, 413, 400, 409 on the eight writes; no lock, transaction or database connection while a body arrives.

**Non-Goals:** the answer submit and the live draft order (#996), `@RequestBody` endpoints, uploads, the Caddy limit.

## Decisions

### Read in the controller, refuse in the service (D5, D8)

`com.teachdash.common.RequestBodyText`:

- a `final class`, not a record, with no `toString()` override, so printing it gives the class name and hash, never the body;
- `static read(HttpServletRequest)` (64 KiB) and `static read(HttpServletRequest, int maxBytes)`: read `maxBytes + 1` bytes at most from the input stream, whatever the content type; an `IOException` becomes `UncheckedIOException`, as today. Over the limit it keeps only that fact and the limit, not the bytes;
- `String text()`: the UTF-8 text, or throws `ApiException.fileTooLarge(limit)`.

The read stays outside the transaction; only the throw moves into `text()`, called where the service parses, inside the existing transaction. A thrown `ApiException` rolls it back and nothing was written yet.

### Service signatures

The `String body` parameter becomes `RequestBodyText body` in the eight writes, and `text()` is called at the parse:

| Method | `text()` is called | Comes after | Comes before |
|---|---|---|---|
| `AnswerVerdictService.set` | `answerService.parse(body.text())` | `lockAndFind` | `ANSWER_AUTO_CHECKED`, `ANSWER_CHANGED` |
| `AnswerCommentService.set` | `answerService.parse(body.text())` | `lockAndFind` | `ANSWER_CHANGED` |
| `HomeworkService.create` | `parseCreate(body.text())` | teacher, course, assignment | item rules and the homework limit |
| `HomeworkService.patch` | `parsePatch(body.text())` | `lockWrite` | `HOMEWORK_LOCKED` |
| `HomeworkService.setItemState` | `parseState(body.text())` | `lockWrite`, `hasItem` | `HOMEWORK_NOT_ON_REVIEW` |
| `HomeworkService.returnHomework`, `completeHomework` | `parseComment(body.text())` | `lockWrite` | `HOMEWORK_NOT_ON_REVIEW` and the item-state 409s |
| `WordlistAddService.add` | `parse(body.text())` | access, lesson, item and type | `TRANSLATION_NOT_APPLICABLE`, `VOCABULARY_LIMIT_REACHED` |

The 404 of an item id inside a homework create body comes from the item rules, after the parse; an over-limit body is never parsed, so it is 413. "404" in the order means the ids of the path.

`StudentLiveDraftController` (`read(request, maxDraftBytes).text()`) and `AnswerController` (`read(request).text()`, its private `readBody` removed) call `text()` at once, so both keep 413 first. `AnswerRequestBody` is deleted.

### No lock while the body arrives

The controllers call `read` as an argument of the service call, so it completes before the transactional proxy is entered. There is no transaction on any controller. `api-errors` R4-S4 holds this: it starts a request, waits until a server thread is inside `readNBytes` called from `com.teachdash`, and then runs a write that needs the same rows. `Expect: 100-continue` is not used as the signal: Tomcat answers it before the servlet reads. Mutation proof: make `text()` do the read, so it happens after the locks; the delete and the unassign then block and R4-S4 is red.

### Races (D9)

The 404 and 401 are decided by the existing locked lookups after the body has arrived:

- teacher writes: the teacher row `FOR UPDATE` (active only, else 401), the course lock, the assignment row, then the homework or answer row. Unassign, student removal, homework delete and teacher deactivation take the teacher row first, so each either finishes before the lookup (404 or 401) or waits for the write;
- wordlist add: teacher row `FOR SHARE`, student row `FOR UPDATE` (active only, else 401), the assignment and the open lesson rows.

No lock is added, removed or reordered.

### Rejected alternatives

- Read the body under the locks (the issue's wording): a slow client would hold rows and a database connection.
- Unlocked scoping check, then the body, then the locked re-check: the same responses for one more query set per write, and the same scoping rules written twice.
- A servlet filter or `@ControllerAdvice` size check: it runs before the lookup, which is the defect.
- Catch the 413 in the controller and rethrow after a separate lookup: two transactions and duplicated scoping.

## Spec checklist

- **Hanging external call:** none is made. A hanging client holds a request thread and its socket, as today (the container's read timeout ends a silent one; a trickling one can last longer); it holds no database connection and no lock.
- **Malformed or repeated query:** not applicable, no query parameter is read.
- **Wrong body:** an own target answers 413 for any 65537 bytes, else 400 as before; a missing target answers 404 for any body.
- **Control characters and surrogates:** unchanged; the existing parsers check them after `text()`, and an over-limit body is never parsed.
- **Races with removing a student and deactivating a teacher:** above (D9), with the lock that covers each.
- **Limits of numbers and dates:** 65536 bytes accepted and 65537 refused; more than 50 `itemIds` is one error (R1-S6); date limits unchanged.
- **Logs:** no new log line; `RequestBodyText` prints no body; the 413 carries only the limit (R4-S3 checks the log).
- **One test per lock that turns red without it:** not applicable to new locks, none is added; the existing race tests cover the existing ones. The new rule "no lock during the read" has R4-S4.

## Limits

64 KiB (65536 bytes) for the eight writes and the submit, the configured draft limit (8 KiB) for the live draft, both unchanged. Caddy's 1 MB limit on `/api/*` is unchanged.

## Flyway migrations

None. No new dependency.

## Files touched

Main, under `backend/src/main/java/com/teachdash/`: `common/RequestBodyText.java` (new), `answers/api/AnswerRequestBody.java` (deleted), `answers/api/{AnswerController,AnswerVerdictController,AnswerCommentController}.java`, `answers/domain/{AnswerVerdictService,AnswerCommentService}.java`, `homework/api/HomeworkController.java`, `homework/domain/HomeworkService.java`, `vocabulary/api/WordlistAddController.java`, `vocabulary/domain/WordlistAddService.java`, `live/api/StudentLiveDraftController.java`.

Tests: see `tasks.md`.

PR #941 touches none of these main classes. Do not edit files it touches (`git diff --stat origin/main...origin/item-teacher-only`), among them `AnswerService`, `HomeworkRules`, `ApiTest`, `TestClient` and `AnswersReadApiTest`.

## Risks / Trade-offs

- [A client relies on 413 for a foreign target] The frontend only writes to targets it has read; no frontend change.
- [The body of a request that will be 404 is still read] At most limit+1 bytes, as today.
- [R4-S4 reads thread stacks] It is test-only and waits with a deadline, so a change of the helper's read call fails the test instead of passing it.
