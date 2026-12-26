# Tasks

Scenario IDs below are `item-test/R5-S<n>`. Test paths are under `backend/src/test/java/com/teachdash/`. Write tests, then prove each can fail (the red run is the proof in pass 1).

## 1. Failing tests

No stub and no production code in this pass: the tests use HTTP, direct database rows and JSON only. Without the component the strict mapper answers 400 `UNKNOWN_FIELD` to any `unchecked` key sent, and the application mapper ignores the key in a stored payload, so such an item behaves as checked (no 500 anywhere). Each test fails at a THEN or a when-then step, never in setup: an unchecked item of a GIVEN is inserted into the database, and a setup submit asserts only its status 200.

- [x] 1.1 `items/api/UncheckedTestItemTest`: R5-S1, R5-S2, R5-S3 (raw JSON bodies), R5-S4, and R5-S7's payload limits with the submits. Verify: each fails at its THEN (S1-S4 and the 25-question add get `UNKNOWN_FIELD`).
- [x] 1.2 `items/domain/choice/UncheckedTestViewTest`: R5-S5, payloads read from JSON with the application's mapper inside the WHEN step. Verify: fails at its THEN (the view has no `unchecked`).
- [x] 1.3 `answers/api/UncheckedTestAnswerTest`: R5-S6, R5-S8, R5-S9, R5-S10. Verify: each fails at a THEN or when-then step (S6 the lesson's `content`, S8 the waiting list, S9 the edit's status, S10 the edit's status).
- [x] 1.4 `items/api/UncheckedTestLimitTest`: R5-S11. `items/api/UncheckedTestRaceTest`: R5-S12, R5-S13 with `HeldLock`, no sleep. Verify: S11 fails at the stale save (400, not 409); S12 and S13 fail at the save's status, not in the lock setup (the edit validates after it takes its locks).
- [x] 1.5 `sharelinks/api/UncheckedTestCopyTest`: R5-S14. `answers/api/UncheckedTestHomeworkTest`: R5-S15. `live/api/UncheckedTestLiveTest`: R5-S16. `items/api/UncheckedTestAccessTest`: R5-S17. Verify: each fails at a THEN that needs the new behaviour (S14 the preview, as copies keep the stored JSON already; S15 and S16 the submit's `result`; S17 the foreign and own add and edit).
- [x] 1.6 `answers/api/UncheckedTestCorruptPayloadTest`: the design's guards on stored data, without a scenario ID (proposal, Clarification 19): verdict `PUT`/`DELETE` on an answer whose snapshot has no, a `null` or an unconvertible payload, and limit `PUT`/`DELETE` on an item with an unconvertible payload, the bad data written straight into the database. Verify: each test fails at the 500 (today 409 for the verdicts, 200 for the limit).

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP (approved by the main agent on the engineer's delegation)

## 3. The test type (backend)

- [x] 3.1 Add the component `Boolean unchecked` to `TestPayload` and make the compile-only edits of the existing `ChoiceItemTypeTest` and `ChoiceCorruptGuardTest` (design "Existing tests"). Add `ItemType.autoChecked(P payload)` defaulting to `autoChecked()`; override it in `TestItemType`. Verify: compiles; both classes and `AcceptedAnswersHookTest` green.
- [x] 3.2 `TestItemType`: `extraChecks` for marked options, `check`, `marks`, `acceptedAnswers` and the student view. Verify: R5-S1 to R5-S7 and R5-S14 to R5-S16 green.

## 4. Verdict and attempt limit (backend)

- [x] 4.1 Verdict by the answer's snapshot (`AnswerVerdictRepository`, `AnswerVerdictService`), the conversion wrapped with ids only and a missing payload refused (design). Verify: R5-S8, R5-S9, R5-S10, the verdict test of `UncheckedTestCorruptPayloadTest` and `AnswerVerdictApiTest` green.
- [x] 4.2 Limit `PUT`/`DELETE` by the locked item's payload (`ItemRepository.Locked`, `ItemService.setMaxAttempts`), the conversion wrapped the same way. Verify: the limit test of `UncheckedTestCorruptPayloadTest` and `ItemAttemptsTest` green.
- [x] 4.3 Clear the limit inside `updatePayload`'s statement (`ItemPayloadValidator.Validated`, `ItemService.edit`). Verify: R5-S11, R5-S12, R5-S13, R5-S17 and `EditItemTest` green.

## 5. Checks

- [x] 5.1 Run `scripts/full-build` in the background. Verify: green, scenario coverage included.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR; also update the item-test Purpose ("each option marked correct or not") to say that an item may be unchecked, with no option marked.
- Mark the PR ready for the final code owner review.
