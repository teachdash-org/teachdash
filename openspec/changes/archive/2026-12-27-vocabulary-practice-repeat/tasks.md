# Tasks

Backend only. Read design.md first. Tests are in `backend/src/test/java/com/teachdash/vocabulary/api/PracticeRepeatTest.java`, one per scenario, helpers in `vocabulary/support/PracticeApiTest.java`.

## 1. Failing tests

- [x] 1.1 Add `V57__vocabulary_practice_results.sql` (design.md "Migrations"; check the number against `origin/main` and the open PRs). No stub is needed. Verify: `PracticeRepeatTest` starts with the migration applied (the existing practice tests run in 3.1).
- [x] 1.2 Write one test each for vocabulary/R14-S1 to S13. S11 and S12 hold the entry row with `answers/support/HeldRace.behind` (`select id from vocabulary_entries where id = ? for update`) and assert that both requests were queued. S10 and S13 read the kept results directly. The keys of S10 are fixed, and neither their order nor its reverse is the order in which they are sent. Verify: all 13 compile and each fails at its THEN step.

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP (approved by the main agent on the engineer's delegation)

## 3. Count a marked answer once (backend)

- [x] 3.1 `PracticeAnswerRequest.requestId`, the controller, `VocabularyPracticeService.answer` and `VocabularyPracticeRepository` as design.md "Decisions". Verify: `PracticeRepeatTest`, `PracticeAnswerTest`, `PracticeBatchTest` and `PracticeListStateTest` pass.
- [x] 3.2 Prove the tests can fail: apply one break per class, one at a time, see the named test fail for the right reason, restore, and report each break with its failure. Verify: the report lists all of them.
  - Order: the lookup before the entry lock (S11); the lookup after the CHOOSE check (S7); the entry lock (`for update`) removed (S11 only, the second call ends in a 500; S12 stays green); the CHOOSE check removed (S7).
  - Ownership: the lookup before the owner check (S9).
  - Repeat not counted: a found key still updates the state (S1, S2); the repeat answered with the current streak and learned (S2).
  - Kept result: a wrong answer not kept (S1); a refused reuse overwrites the kept fingerprint or result (S3).
  - Reused key: no fingerprint comparison (S3); the mode left out of the fingerprint (S3); the normalised or trimmed answer in it (S3); the hash taken over ASCII in place of UTF-8 bytes (S3).
  - New answer: the key looked up without the entry (S4); a null key treated as one shared key (S4).
  - Format: the `@Pattern` removed or loosened to what `UUID.fromString` takes (S5); in all groups at once `{1,n}`, `{n,}` or any letter as a digit, and every hyphen optional (S5); lower-case hex only (S1).
  - Rejected call: the key kept before the CHOOSE check and not rolled back on the 409 (S6).
  - Retention: no pruning, pruning across all entries, 9 or 11 kept in place of 10, the newest chosen by `request_id` in place of `seq`, and the inner `entry_id` of the pruning removed, so that keys of other entries push an entry's out (S10).
  - Lifetime: the kept `expected` replaced by the entry's current one (S8).
  - Privacy: the raw answer stored as the fingerprint (S13); the answer logged in the service (S13); the `toString` override of the kept result removed (S13).
  - S12: the second of two keyed calls answered with the first one's result (lookup by entry only).
- [x] 3.3 Run `scripts/check-scenario-coverage.sh`. Verify: no scenario of this change is missing.

## Workflow follow-up

- File the one follow-up issue of proposal.md (milestone 06).
- Code review gate.
- Archive the change in the same PR; update the Purpose of `vocabulary` only if its scope grew.
- Mark the PR ready for the final code owner review.
