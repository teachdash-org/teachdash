# Tasks

Read design.md first. A slice runs only the tests it wrote or changed. Every new or changed backend test is proven able to fail: break the covered code, see it fail for the right reason, restore, name the break in the report; a test that already passes in pass 1 is proven so in pass 2. No scenario and no test proves only that the migration ran. No e2e run.

## 1. Failing tests

- [x] 1.1 Items: tests for items/R14-S1 to S6 (S3 next to the import draft save tests; S5 includes the two moves of the item with no limit) and the changed items/R12-S6 (`ItemAttemptsTest.otherWritesKeepTheLimitAndAnAddNeverSetsOne`: add with `maxAttempts` 7, expect 3). Verify: they compile and fail at THEN where the behaviour is missing
- [x] 1.2 Restart: tests for answers/R23-S1 to S9 (S2 with the second student's stored answer), with held locks and `support.Parallel` for S7 to S9. Verify: as 1.1
- [x] 1.3 Repeat, events and races: tests for answers/R24-S1 to S13, live-lesson/R5-S8 and R14-S13. Verify: as 1.1
- [x] 1.4 Changed scenarios in `AnswerAttemptsTest`: `everyStoredSubmitIsCounted`, `withALimitACorrectAnswerTakesNoFurtherSubmit`, `theOtherRefusalsComeBeforeTheAttemptLimit`, `theCurrentLimitCounts`, `deletingTheAnswerResetsTheCount`, `anItemToRedoTakesSubmitsUntilTheHomeworkIsSent`, `onlyARedoItemOfAReturnedCurrentHomeworkIsExempt`, `aVerdictAndACommentDoNotTouchTheCount`, `theCountStopsAtTheLargestInteger`; `AnswerAttemptsRaceTest.twoSubmitsAtOnceCannotBothTakeTheLastAttempt`, `aLimitChangeAndASubmitAreOrdered`, `aSubmitAndARestartAtOnceAreOrdered`; `AnswerAttemptsLiveTest.aSubmitAfterTheLastAttemptIsRefused`; `AnswerRevealTest.aCorrectAnswerOrTheLastAttemptShowsThem` (answers/R20-S2); `LiveEventAnswerApiTest.onlyAParticipantOfAnActiveSessionOnThatLessonIsAnnounced` and `LiveEventExpiredSessionApiTest.aSessionPastTheMaximumDurationIsNotAnnounced` (live-lesson/R5-S4: a different answer); `LiveStudentOwnTabsExpiredApiTest.aStudentWithNoActiveSessionOnTheLessonGetsNothing` (live-lesson/R15-S5). Also the restart tests of answers/R15 and live-lesson/R15 where the setup gives the item a limit. Every assertion stays, except where the delta changes a THEN (R19-S7); change only answers or limits in setup. Also search by reading `backend/src/test` for an equal resubmit, a student restart or an expected null limit on an automatically checked item created through the API, and fix each found in setup in this pass. Verify: each passes or fails only for the missing behaviour. No edit needed (setup already sends a new answer or has no limit): `theOtherRefusalsComeBeforeTheAttemptLimit`, `onlyARedoItemOfAReturnedCurrentHomeworkIsExempt`, `aVerdictAndACommentDoNotTouchTheCount`, `twoSubmitsAtOnceCannotBothTakeTheLastAttempt`, `aLimitChangeAndASubmitAreOrdered`, both live-lesson/R5-S4 tests (one submit of Anna in each), the live-lesson/R15-S5 test (the restart between the two submits removes the row) and the R15 restart tests (no item in them has a limit)

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend

- [ ] 3.1 Default limit in `ItemService.create` and `ItemRepository.insertAtEnd` (insert and returned item) and the migration `V53__default_item_attempts.sql` as in design.md, the number compared with origin/main. Verify: the tests of 1.1 pass
- [ ] 3.2 Restart refusal in `AnswerRestartService` (no delete and no link change for a limited item) and the lesson restart's id query in `AnswerRepository`. Verify: the tests of 1.2 and the changed restart tests pass
- [ ] 3.3 Repeat in `AnswerRepository.upsert` and `AnswerService` (the `where` condition, `redo` read for every automatically checked item, the read after 0 rows, no event and no links on a repeat). Verify: the tests of 1.3 and 1.4 pass
- [ ] 3.4 Run only the tests this change wrote or changed; the other packages run in `scripts/full-build` (5.1). A failure there from an equal resubmit, a restart or the default is fixed in setup only, in a new test-change group with its own approval when it touches an approved test. Verify: the written and changed tests are green; in 5.1 `item-voice-recording/R2-S2`, `item-photo-answer/R2-S3`, `notifications/R5-S5`, `answers/R4-S20` pass unchanged
- [ ] 3.5 Prove the tests, and the branches inside red tests, that already passed in pass 1: break the line, see the THEN fail, restore, name each in the report. Repeat condition: without the item version (R24-S3, S13 edit first), without "not `redo`" (R24-S4), as if always checked automatically (R24-S6), without each of the two result comparisons (R24-S5), without the answer equality (R24-S10). A repeat answered before the homework lock check (R24-S7, R24-S11 send first). Restart: the lesson restart deletes for every item (R23-S7, lesson `DELETE` with no stored answer) or ignores the homework lock (R23-S5); the limit refusal before the homework lock check (R23-S4); a refusal whatever the limit is (R23-S9, limit `DELETE` first and restart first on the unlimited item). Default: the limit set for every type (items/R14-S2). Verify: `git diff` shows no break left

## 4. E2E specs and seeds (frontend/)

- [ ] 4.1 Remove the limit in the setup of the specs that rely on none, with no check weaker: `DELETE .../attempts` after each add in `frontend/e2e/studentSetup.ts` `seedStudent` and in `openItem` of `itemAttempts.spec.ts` when no limit is wanted; check `item*Answer.spec.ts`, `studentLesson.spec.ts` (web-student-content/R9-S3), `studentResults`, `studentHomeworkDo`, `answerButton`, `answerResultLayout` and `items.spec.ts`. Search `frontend/e2e` and `frontend/src` for other tests and texts that rely on a null limit, a restart of a checked item or an equal resubmit, and update the tests. Verify: `scripts/frontend-files check` and `format` on the changed files, and each changed spec read once more (waits for the state it reads, no macOS font or focus dependency, all 3 projects). Not run

## 5. Integration

- [ ] 5.1 `scripts/full-build` is green; `scripts/check-scenario-coverage.sh` passes; the five data checks of design.md are read again against the code

## Workflow follow-up

- Code review gate.
- Archive in the same PR; update the Purpose of each capability whose scope grew (`items`: the default limit; `answers`: attempts, restart and repeats).
- Before the merge compare the migration number with origin/main again.
- Mark the PR ready for the final code owner review.
