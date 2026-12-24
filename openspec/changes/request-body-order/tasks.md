## 1. Failing tests

No stubs and no migrations. Paths are under `backend/src/test/java/com/teachdash/`. The base classes are `homework/support/HomeworkReviewApiTest`, `homework/support/HomeworkApiTest`, `vocabulary/support/WordlistAddApiTest` and `answers/support/AnswersApiTest` (`submitRaw`).

- [x] 1.1 `homework/api/HomeworkOverLimitApiTest` (new, extends `HomeworkReviewApiTest`): `api-errors/R4-S1`. Red now: the unknown, foreign and unassigned targets answer 413 instead of 404.
- [x] 1.2 Same class: `api-errors/R4-S2` (the student's submit goes to an item of an open lesson that is locked by her `on review` homework) and `api-errors/R4-S5` (the student's submits to the two courses included). Red now: an unknown or another student's homework, an item not in the homework, teacher B's targets and the unassigned course answer 413 instead of 404.
- [x] 1.3 `vocabulary/api/WordlistAddOverLimitTest` (new, extends `WordlistAddApiTest`): `api-errors/R4-S3`. Red now: the closed-lesson, teacher-only, unknown and theory items and the items of teacher B's course and of the unassigned course answer 413 instead of 404.
- [x] 1.4 `homework/api/OverLimitSlowBodyApiTest` (new, extends `HomeworkReviewApiTest`) and a new helper `support/HeldBodyRequest` (raw socket as in `media/support/RawUpload`: method, path, session and CSRF cookies, declared length 65537, a first part, later the rest, response read with a timeout): `api-errors/R4-S4`, all four cases; the deactivation case uses a teacher that no other case uses. After the first part, poll with a deadline until a thread stack holds `readNBytes` and a `com.teachdash.` frame; run the delete, the unassign, the lesson close and the admin's deactivation with a bounded wait; close the socket in `finally`. Red now: the held requests answer 413 instead of 404 or 401. In pass 2 the last assertion of the deactivation case changes from "equal to the row before" to "no row" (D19).
- [x] 1.5 `answers/api/SubmitAnswerTest`: change `answers/R2-S13` as its scenario says: the 65537 bytes to the theory item, the unknown id and the item of "Shut" are 404 with equal bodies. The requests to the item of "Open" stay 413 with equal bodies: the plain one, the form-urlencoded one and the multipart one the test also sends. The title and `@DisplayName` stay until 5.2. Red now: the three missing targets answer 413.
- [x] 1.6 `answers/api/AnswerVerdictApiTest`: change `answers/R10-S16` only as its scenario says (the unknown item with 65537 bytes is 404; the title and `@DisplayName` stay). Red now: it is 413.
- [x] 1.7 `answers/api/AnswerCommentApiTest`: the same for `answers/R12-S13`. Red now: it is 413.
- [x] 1.8 `homework/api/HomeworkCreateApiTest`: `homework/R1-S6`. Green now (D10). Prove it by removing the early `return` after `TOO_LONG` in `HomeworkService.parseItemIds` temporarily, seeing the test red, and restoring the code; record the proof in the PR.
- [x] 1.9 Run these classes and `scripts/check-scenario-coverage.sh`; every test except R1-S6 fails at its THEN step.

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Implementation (backend, one slice)

- [x] 3.1 Add `common/RequestBodyText`; delete `answers/api/AnswerRequestBody`.
- [x] 3.2 Pass `RequestBodyText` from the submit, verdict, comment, homework and wordlist controllers to their services and call `text()` at the parse, as the table of `design.md` says; `AnswerController` drops its private `readBody`.
- [x] 3.3 `StudentLiveDraftController` calls `.text()` at once.
- [ ] 3.4 In `live/api/LiveEventAnswerApiTest` and `live/api/LiveAnswerUpdatedApiTest` change only the body argument of the direct service call to a `RequestBodyText` read from a `MockHttpServletRequest` (D15), in a commit of its own that touches only test files. In a further test-only commit, change the last assertion of the deactivation case in `homework/api/OverLimitSlowBodyApiTest` from "equal to the row before" to "no row", with the same number of assertions (D19). Engineer approves these test changes in the PR. HARD STOP
- [x] 3.5 `grep -rnE "import com\.teachdash\.answers\.api\.[A-Z]" backend/src/main/java/com/teachdash --exclude-dir=answers` prints nothing (no other feature imports a class of `answers.api` itself; `answers.api.dto` imports stay).
- [x] 3.6 Mutation checks: apply each one alone, run the named tests, see them red, restore; record the results in the PR.
  - M1, for each of the nine writes on its own: call `text()` before the lookup (413 before the 404). Red: create `api-errors/R4-S1`; PATCH, item state, return and complete `R4-S2` and `R4-S5`; verdict `R4-S5` and `answers/R10-S16`; comment `R4-S5` and `answers/R12-S13`; submit `R4-S5` and `answers/R2-S13`; wordlist add `R4-S3`. For the item state also: `text()` after `lockWrite` but before `hasItem`, red in `R4-S2`.
  - M2, 413 after the 409s: call `text()` after the check of `HOMEWORK_LOCKED` (submit, PATCH), `HOMEWORK_NOT_ON_REVIEW` (item state, return, complete) and `ANSWER_AUTO_CHECKED` (verdict): red in `R4-S2`; after `TRANSLATION_NOT_APPLICABLE` (wordlist add): red in `R4-S3`. `NO_ATTEMPTS_LEFT` (checked after the upsert), `ANSWER_CHANGED`, `VOCABULARY_LIMIT_REACHED` and the homework limit need the parsed body, so they cannot come first.
  - M3, move the read into `text()`, so it happens under the locks: all four cases of `R4-S4` are red.
  - M4, the limit off by one: 65535 accepted at most, red in the exact 65536 requests; 65537 accepted, red in the 65537 requests (`R4-S1`, `answers/R2-S13`, `R10-S16`, `R12-S13`).
  - M5, remove the early `return` after `TOO_LONG` in `HomeworkService.parseItemIds`: `homework/R1-S6` is red.
  - M6, the body text in a log, each on its own: log the text in `RequestBodyText.read` before an over-limit body is dropped (red through the 65537-byte requests of `R4-S3`); log the text in `text()`; let `toString()` return the text and log the object in `WordlistAddService.add` (the last two red through the small body with the word in the test of `R4-S3`, D18).

## 4. Final checks

- [x] 4.1 Full backend suite green, including `answers/R2-S15`, `answers/R19-S4` and the live draft tests unchanged.
- [x] 4.2 `spotlessCheck` green.
- [x] 4.3 `scripts/check-scenario-coverage.sh` green.
- [x] 4.4 The only existing tests changed are those of `answers/R2-S13`, `answers/R10-S16` and `answers/R12-S13`, and the two call arguments of 3.4; of the new tests, the last assertion of the deactivation case also changes in pass 2 (3.4, D19).

## 5. Workflow follow-up

- [ ] 5.1 Code review gate.
- [ ] 5.2 Archive the change in the same PR. Rename `answers/R2-S13` to "A body over 64 KiB is refused after the lookup" in `openspec/specs/answers/spec.md` and in the `@DisplayName` of its test in `SubmitAnswerTest`, and run `scripts/check-scenario-coverage.sh`.
- [ ] 5.3 Mark the PR ready for the final code owner review; its description says that it closes #655 and #996.
