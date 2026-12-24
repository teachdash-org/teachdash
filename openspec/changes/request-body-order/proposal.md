## Why

Issue #655: eight write endpoints refuse a body over 64 KiB with 413 before they check that the target exists and is the caller's, so a foreign or unknown target answers 413 instead of the uniform 404.

## Clarifications

All questions were answered by the main agent; nothing was asked of the engineer. Each line below is "decided by the main agent on the engineer's delegation".

- **D1** Where the behaviour is specified: ADDED `api-errors` R4 (the only ADDED requirement); MODIFIED `answers` R10 and R12 and `homework` R1. None of these is modified by PR #941. `homework` R3 and `item-wordlist` R3 stay unmodified: they are silent on 413 and already say 404 before the body. *(decided by the main agent on the engineer's delegation)*
- **D2** In scope: verdict PUT, comment PUT, homework create, PATCH, item state, return, complete and wordlist add (the last is not named by the issue: same helper, same defect, and its spec already says the body is read after access). *(decided by the main agent on the engineer's delegation)*
- **D3** Out of scope: the answer submit (`answers` R2, R2-S13) and the live draft (`live-lesson` R13, 413 first by its spec): PR #941 modifies both requirements. Their behaviour is unchanged. Follow-up issue: #996. *(decided by the main agent on the engineer's delegation)*
- **D4** Out of scope: `@RequestBody` endpoints. They have no 413; their 400-before-404 order is another question with its own specs. *(decided by the main agent on the engineer's delegation)*
- **D5** Deviation from the issue's wording "read the body after the scoping checks and locks": reading under the locks would let a slow client hold the teacher, course and assignment rows and a database connection while its body arrives. The body is still read first, at most limit+1 bytes, with no transaction and no lock open; only the refusal moves to the point where the service parses the body, after the 404 checks. An unlocked scoping check, then the body, then a locked re-check gives the same responses for one more query set per write, so it was not taken. *(decided by the main agent on the engineer's delegation)*
- **D6** 413 takes the place of the 400 in the order: after 403, 401 and every 404, before every 409 (`HOMEWORK_LOCKED`, `HOMEWORK_NOT_ON_REVIEW`, `ANSWER_AUTO_CHECKED`, `ANSWER_CHANGED`, `TRANSLATION_NOT_APPLICABLE`, `VOCABULARY_LIMIT_REACHED`). *(decided by the main agent on the engineer's delegation)*
- **D7** Unchanged: 413 `FILE_TOO_LARGE` with `limitBytes` 65536 and no `errors` on an own target, exactly 65536 bytes accepted, malformed JSON 400, and CSRF, session and role first (the filter chain, before the controller). *(decided by the main agent on the engineer's delegation)*
- **D8** Helper: `com.teachdash.common.RequestBodyText`, a final class, not a record, with `read(request)`, `read(request, maxBytes)` and `text()`; `toString()` never holds the body text. `AnswerRequestBody` is deleted. The live draft controller calls `.text()` at once, and the submit controller drops its private copy and does the same, so both keep 413 first. *(decided by the main agent on the engineer's delegation)*
- **D9** Races: the 404 is decided by the existing locked lookup after the body arrived, so an ending (unassign, homework delete, teacher deactivation) during the body's arrival gives 404 or 401 and stores nothing. *(decided by the main agent on the engineer's delegation)*
- **D10** `itemIds` with more than 50 entries, some bad: new scenario `homework` R1-S6. The code already does this, so the test is green in pass 1; it is proven by removing the early return temporarily and seeing it red. *(decided by the main agent on the engineer's delegation)*
- **D11** The tests of `answers` R10-S16 and R12-S13 change with their scenarios: 413 becomes 404 for the unknown item. The issue asks for it; the old order was a run decision (answers-check D11, "Undo: move the size check after the lookup"). Every other assertion stays. *(decided by the main agent on the engineer's delegation)*
- **D12** No migration, no frontend change. *(decided by the main agent on the engineer's delegation)*

## Research angles

No separate research angle, decided by the main agent on the engineer's delegation (small backend change); the orchestrator traced the code on `origin/main` 7902cc0b:

- `AnswerRequestBody.read` runs in the controller, before the service transaction, and throws 413 itself; the services lock first, then answer 404, and only then parse the string.
- The other JSON writes bind `@RequestBody` and have no size limit; media and import uploads have their own order (`media-files` R4, `content-import` R1).
- PR #941 touches none of the controllers and services this change edits.

## What Changes

- The eight writes of D2 answer 404 for a missing or foreign target even when the body is over 64 KiB; on an own target they still answer 413, before the body is parsed and before any 409.
- The body helper moves to `com.teachdash.common.RequestBodyText`; the submit and the live draft use it and behave as before.
- A scenario pins the existing single `TOO_LONG` error for more than 50 `itemIds`.

## Out of scope

- The order of the answer submit and of the live draft (#996).
- `@RequestBody` endpoints, media and import uploads.
- The 1 MB limit of Caddy on `/api/*`.
- Frontend and database changes.

## Engineer must look

- Approved tests of `answers` R10-S16 and R12-S13 change one expectation: 65537 bytes to an unknown item were 413 and are 404 (D11). Their titles still say "the codes and the order of the submit": `openspec validate --strict` matches a scenario of a MODIFIED requirement by its title, so the order is corrected in the THEN only.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `api-errors`: ADDED R4, the order of the over-limit refusal.
- `answers`: MODIFIED R10 and R12, the refusal order of the verdict and the comment.
- `homework`: MODIFIED R1, one added scenario.

## Impact

- Backend: the `answers`, `homework`, `vocabulary`, `live` controllers, four services and `common`. No API shape, migration or dependency change. Only the status of an over-limit request to a missing or foreign target changes.
