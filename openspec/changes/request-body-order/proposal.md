## Why

Issue #655: the writes that read the body themselves refuse a body over 64 KiB with 413 before they check that the target exists and is the caller's, so a foreign or unknown target answers 413 instead of the uniform 404.

## Clarifications

All questions were answered by the main agent; nothing was asked of the engineer. Each line below is "decided by the main agent on the engineer's delegation". D3, D3b, D7b, D7c, D13, D14 and D15, and the extensions of D5 and D11, are from the second pass (main c9649321), which wins over the first.

- **D1** Where the behaviour is specified: ADDED `api-errors` R4 (the only ADDED requirement); MODIFIED `answers` R2, R10 and R12 and `homework` R1. `homework` R3 and `item-wordlist` R3 stay unmodified: they are silent on 413 and already say 404 before the body. *(decided by the main agent on the engineer's delegation)*
- **D2** In scope: verdict PUT, comment PUT, homework create, PATCH, item state, return, complete and wordlist add (the last is not named by the issue: same helper, same defect, and its spec already says the body is read after access). *(decided by the main agent on the engineer's delegation)*
- **D3** (replaces the first D3) The answer submit is in scope (`answers` R2 MODIFIED, scenario R2-S13): the issue names "the answers controllers", and the only reason to leave it out was the open PR #941, now merged. This PR also completes #996. *(decided by the main agent on the engineer's delegation)*
- **D3b** The live draft (`live-lesson` R13) keeps 413 first. Its spec says so; the size is judged alike for every id, so the caller learns nothing; it is a frequent in-memory write and the check spares the lookups. `live-lesson` is not modified. This answers the open question of #996. *(decided by the main agent on the engineer's delegation)*
- **D4** Out of scope: `@RequestBody` endpoints. They have no 413; their 400-before-404 order is another question with its own specs. *(decided by the main agent on the engineer's delegation)*
- **D5** (confirmed) Deviation from the issue's wording "read the body after the scoping checks and locks": reading under the locks would let a slow client hold the teacher, course and assignment rows and a database connection while its body arrives. The body is read first, outside any lock and transaction, at most limit+1 bytes; "over the limit" is remembered and the refusal comes after the 404 checks, where the service parses the body. An unlocked scoping check, then the body, then a locked re-check gives the same responses for one more query set per write, so it was not taken. *(decided by the main agent on the engineer's delegation)*
- **D6** 413 takes the place of the 400 in the order: after 403, 401 and every 404, before every 409 (`HOMEWORK_LOCKED`, `HOMEWORK_NOT_ON_REVIEW`, `ANSWER_AUTO_CHECKED`, `ANSWER_CHANGED`, `TRANSLATION_NOT_APPLICABLE`, `VOCABULARY_LIMIT_REACHED`). *(decided by the main agent on the engineer's delegation)*
- **D7** Unchanged: 413 `FILE_TOO_LARGE` with `limitBytes` 65536 and no `errors` on an own target, exactly 65536 bytes accepted, malformed JSON 400, and CSRF, session and role first (the filter chain, before the controller). *(decided by the main agent on the engineer's delegation)*
- **D7b** Cut-off and broken bodies stay as they are: the container answers 400 for any target alike, before the lookup; `read` throws `UncheckedIOException` as today. No scenario (it would test Tomcat); recorded in `design.md`. *(decided by the main agent on the engineer's delegation)*
- **D7c** No early refusal on `Content-Length`: at most 65537 bytes are read, as today; it would be a second rule for the same status. *(decided by the main agent on the engineer's delegation)*
- **D8** Helper: `com.teachdash.common.RequestBodyText`, a final class, not a record, with `read(request)`, `read(request, maxBytes)` and `text()`; `toString()` never holds the body text. `AnswerRequestBody` is deleted. The submit controller drops its private copy and uses the helper. The live draft controller calls `.text()` at once, so it keeps 413 first. *(decided by the main agent on the engineer's delegation; the submit's part as changed by D3)*
- **D9** Races: the 404 is decided by the existing locked lookup after the body arrived, so an ending (unassign, lesson close, homework delete, teacher deactivation) during the body's arrival gives 404 or 401 and stores nothing. *(decided by the main agent on the engineer's delegation)*
- **D10** `itemIds` with more than 50 entries, some bad: new scenario `homework` R1-S6. The code already does this, so the test is green in pass 1; it is proven by removing the early return temporarily and seeing it red. *(decided by the main agent on the engineer's delegation)*
- **D11** (extended) The tests of `answers` R2-S13, R10-S16 and R12-S13 change with their scenarios: 413 becomes 404 for the missing targets (R2-S13: the theory item, the unknown id and the item of the closed lesson). The issue asks for it; the old order was a run decision (answers-check D11, "Undo: move the size check after the lookup"). The R2-S13 title "is refused before the lookup" becomes false; `openspec validate --strict` forbids a new title in a MODIFIED delta, so the title is renamed in the main spec and in the test's `@DisplayName` in the archive task, to "A body over 64 KiB is refused after the lookup" (precedent: ui-item-free-text-answer D11, #535). *(decided by the main agent on the engineer's delegation)*
- **D12** No migration, no frontend change. *(decided by the main agent on the engineer's delegation)*
- **D13** The 413 of an own item comes before `HOMEWORK_LOCKED` and `NO_ATTEMPTS_LEFT` (`answers` R19-S4 already holds the second and does not change). *(decided by the main agent on the engineer's delegation)*
- **D14** `api-errors` R4 names nine writes and the one exception. It is not a rule for every endpoint: `@RequestBody` endpoints have no limit; media and import uploads have their own order. *(decided by the main agent on the engineer's delegation)*
- **D15** Two approved tests, in `LiveEventAnswerApiTest` and `LiveAnswerUpdatedApiTest`, call `AnswerService.submit` and `AnswerCommentService.set` directly with a `String`. In pass 2 only the body argument of these two calls changes, to a `RequestBodyText`; no assertion changes. A fresh `reviewer` checks the test diff and the tests gate is requested again. A `String` overload kept only for tests was rejected. *(decided by the main agent on the engineer's delegation)*
- **D16** No `item-wordlist` delta: "read" in main `item-wordlist` R3 ("400 body (read after it)") and R3-S13 means parsed. The bytes are taken before the access checks, on main too, and the observable order is the one the spec states. *(decided by the main agent on the engineer's delegation)*
- **D17** Pass 1 changes these existing test files, and no assertion is weakened: `answers/api/SubmitAnswerTest` (R2-S13), `answers/api/AnswerVerdictApiTest` (R10-S16) and `answers/api/AnswerCommentApiTest` (R12-S13), each only 413 to 404 for the missing targets (D11); `homework/api/HomeworkCreateApiTest` gets the new test of R1-S6. Pass 1 needs no stub, so the two calls of D15 change in pass 2. *(decided by the main agent on the engineer's delegation)*
- **D18** The test of `api-errors` R4-S3 also posts a small body with the word "секретноеслово" to the open Russian wordlist (400, `INVALID_FORMAT` at `words[0]`) before it checks the log: the text of an over-limit body is dropped, so the log check would prove little without it. It is one step more than the scenario; the approved scenario text and its THEN stay (reviewer round 1, F1). *(decided by the main agent on the engineer's delegation)*
- **D19** The approved `api-errors` R4-S4 ended "and the homework of teacher B is unchanged", which cannot hold: deactivating a teacher deletes the assignments and the homework goes with them (`homework` R2-S10, the cascade in V29). Pass 1 hid it, because the 401 assertion failed first. The clause is now "and the homework of teacher B is gone with the assignment (`homework/R2-S10`)". In pass 2 the last assertion of the deactivation case in `homework/api/OverLimitSlowBodyApiTest` changes from "equal to the row before" to "no row", with the same number of assertions; the checks of the 204 before the rest of the body and of the 401 stay. The spec and tests gates are requested again. *(decided by the main agent on the engineer's delegation)*

## Research angles

No separate research angle, decided by the main agent on the engineer's delegation (small backend change); the orchestrator traced the code on main c9649321 and probed the running app:

- The raw body readers are the answer submit (a private copy), verdict PUT, comment PUT, homework create, PATCH, item state, return and complete, wordlist add and the live draft. No other controller reads the stream.
- The nine writes of the new order read in the controller and throw 413 there; their services lock first, then answer 404, and only then parse the string. `LiveDraftService.send` is not transactional.
- The other JSON writes bind `@RequestBody` and have no size limit; media and import uploads have their own order (`media-files` R4, `content-import` R1).
- #941 and #430 are merged; no open PR touches the backend or the `answers`, `homework` or `api-errors` specs. #928 (open, no PR) will also add to `api-errors` and takes the number after R4.
- The probe results on cut-off, chunked and oversize bodies and the frontend finding are in `design.md`.

## What Changes

- The nine writes (D2 and the answer submit) answer 404 for a missing or foreign target even when the body is over 64 KiB; on an own target they still answer 413, before the body is parsed and before any 409.
- The body helper moves to `com.teachdash.common.RequestBodyText`; the live draft uses it and behaves as before.
- A scenario pins the existing single `TOO_LONG` error for more than 50 `itemIds`.

## Out of scope

- The order of the live draft, which keeps 413 first (D3b).
- `@RequestBody` endpoints, media and import uploads.
- The 1 MB limit of Caddy on `/api/*`.
- Frontend and database changes.

## Engineer must look

- Approved tests change their expectation: `answers` R2-S13 (65537 bytes to the theory item, the unknown id and the item of the closed lesson were 413 and are 404), R10-S16 and R12-S13 (65537 bytes to an unknown item were 413 and are 404) (D11). The R10-S16 and R12-S13 titles still say "the codes and the order of the submit"; the R2-S13 title is renamed at archive.
- Deviation from the issue: the body is read before the scoping checks and locks, only the refusal moved (D5).
- The answer submit is taken in, so this PR also completes #996 (D3).
- Two further approved tests change one call argument each, in pass 2, with no change of an assertion (D15).
- The approved R4-S4 now says the homework of the deactivated teacher is gone, not unchanged, and one assertion of its test changes with it in pass 2; spec and tests gates again (D19).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `api-errors`: ADDED R4, the order of the over-limit refusal.
- `answers`: MODIFIED R2, R10 and R12, the refusal order of the submit, the verdict and the comment.
- `homework`: MODIFIED R1, one added scenario.

## Impact

- Backend: the `answers`, `homework`, `vocabulary` and `live` controllers, five services and `common`. No API shape, migration or dependency change. Only the status of an over-limit request to a missing or foreign target changes.
