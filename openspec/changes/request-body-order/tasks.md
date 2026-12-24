## 1. Failing tests

No stubs and no migrations. Paths are under `backend/src/test/java/com/teachdash/`.

- [ ] 1.1 `homework/api/HomeworkOverLimitApiTest` (new, extends `HomeworkReviewApiTest`): `api-errors/R4-S1`. Red now: the unknown, foreign and unassigned targets answer 413 instead of 404.
- [ ] 1.2 Same class: `api-errors/R4-S2`. Red now: an unknown or another student's homework and an item not in the homework answer 413 instead of 404.
- [ ] 1.3 `vocabulary/api/WordlistAddOverLimitTest` (new, extends `WordlistAddApiTest`): `api-errors/R4-S3`. Red now: the hidden items answer 413 instead of 404.
- [ ] 1.4 `homework/api/OverLimitSlowBodyApiTest` (new) and a new helper `support/HeldBodyRequest` (raw socket as in `media/support/RawUpload`: method, path, session and CSRF cookies, declared length 65537, a first part, later the rest, response read with a timeout): `api-errors/R4-S4`. After the first part, poll with a deadline until a thread stack holds `readNBytes` and a `com.teachdash.` frame; run the delete and the unassign with a bounded wait; close the socket in `finally`. Red now: the held requests answer 413 instead of 404.
- [ ] 1.5 `answers/api/AnswerVerdictApiTest`: change `answers/R10-S16` only as its scenario says (the unknown item with 65537 bytes is 404; the title and `@DisplayName` stay). Red now: it is 413.
- [ ] 1.6 `answers/api/AnswerCommentApiTest`: the same for `answers/R12-S13`. Red now: it is 413.
- [ ] 1.7 `homework/api/HomeworkCreateApiTest`: `homework/R1-S6`. Green now (D10). Prove it by removing the early `return` after `TOO_LONG` in `HomeworkService.parseItemIds` temporarily, seeing the test red, and restoring the code; record the proof in the PR.
- [ ] 1.8 Run these classes and `scripts/check-scenario-coverage.sh`; every test except R1-S6 fails at its THEN step.

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Implementation (backend, one slice)

- [ ] 3.1 Add `common/RequestBodyText`; delete `answers/api/AnswerRequestBody`.
- [ ] 3.2 Pass `RequestBodyText` from the verdict, comment, homework and wordlist controllers to their services and call `text()` at the parse, as the table of `design.md` says.
- [ ] 3.3 `AnswerController` drops its private `readBody` and calls `RequestBodyText.read(request).text()`; `StudentLiveDraftController` calls `.text()` at once.
- [ ] 3.4 Mutation proof for R4-S4: make `text()` do the read (after the locks), see R4-S4 red, restore; record it in the PR.

## 4. Final checks

- [ ] 4.1 Full backend suite green, including `answers/R2-S13` and the live draft tests unchanged.
- [ ] 4.2 `spotlessCheck` green.
- [ ] 4.3 `scripts/check-scenario-coverage.sh` green.
- [ ] 4.4 The only existing tests changed are those of `answers/R10-S16` and `answers/R12-S13`.

## 5. Workflow follow-up

- [ ] 5.1 Code review gate.
- [ ] 5.2 Archive the change in the same PR.
- [ ] 5.3 Mark the PR ready for the final code owner review.
