# Tasks

Scenario IDs below are `item-test/R5-S<n>`. Test paths are under `backend/src/test/java/com/teachdash/`. Write tests, then prove each can fail (the red run is the proof in pass 1).

## 1. Failing tests

- [ ] 1.1 Declare the stub: add the component `Boolean unchecked` to `TestPayload` with a `STUB` comment (nothing reads it) and make the compile-only edits in `items/domain/choice/ChoiceItemTypeTest` and `items/domain/ChoiceCorruptGuardTest`. Verify: `compileTestJava` passes and both classes are green.
- [ ] 1.2 `items/api/UncheckedTestItemTest`: R5-S1, R5-S2, R5-S3 (raw JSON bodies), R5-S4, and R5-S7's payload limits with the submits. Verify: each fails at its THEN.
- [ ] 1.3 `items/domain/choice/UncheckedTestViewTest`: R5-S5, payloads read from JSON with the application's mapper. Verify: fails at its THEN.
- [ ] 1.4 `answers/api/UncheckedTestAnswerTest`: R5-S6, R5-S8, R5-S9, R5-S10; items made directly in the database. Verify: each fails at its THEN.
- [ ] 1.5 `items/api/UncheckedTestLimitTest`: R5-S11. `items/api/UncheckedTestRaceTest`: R5-S12, R5-S13 with `HeldLock`, no sleep. Verify: each fails at its THEN, not in the lock setup.
- [ ] 1.6 `sharelinks/api/UncheckedTestCopyTest`: R5-S14. `answers/api/UncheckedTestHomeworkTest`: R5-S15. `live/api/UncheckedTestLiveTest`: R5-S16. `items/api/UncheckedTestAccessTest`: R5-S17. Verify: each fails at a THEN that needs the new behaviour (in R5-S17 the owner's own calls).

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. The test type (backend)

- [ ] 3.1 Add `ItemType.autoChecked(P payload)` defaulting to `autoChecked()`; override it in `TestItemType`; remove the `STUB` comment. Verify: compiles, `AcceptedAnswersHookTest` green.
- [ ] 3.2 `TestItemType`: `extraChecks` for marked options, `check`, `marks`, `acceptedAnswers` and the student view. Verify: R5-S1 to R5-S7 and R5-S14 to R5-S16 green.

## 4. Verdict and attempt limit (backend)

- [ ] 4.1 Verdict by the answer's snapshot (`AnswerVerdictRepository`, `AnswerVerdictService`). Verify: R5-S8, R5-S9, R5-S10 and `AnswerVerdictApiTest` green.
- [ ] 4.2 Limit `PUT`/`DELETE` by the locked item's payload (`ItemRepository.Locked`, `ItemService.setMaxAttempts`). Verify: `ItemAttemptsTest` green.
- [ ] 4.3 Clear the limit inside `updatePayload`'s statement (`ItemPayloadValidator.Validated`, `ItemService.edit`). Verify: R5-S11, R5-S12, R5-S13, R5-S17 and `EditItemTest` green.

## 5. Checks

- [ ] 5.1 Run `scripts/full-build` in the background. Verify: green, scenario coverage included.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR; also update the item-test Purpose ("each option marked correct or not") to say that an item may be unchecked, with no option marked.
- Mark the PR ready for the final code owner review.
