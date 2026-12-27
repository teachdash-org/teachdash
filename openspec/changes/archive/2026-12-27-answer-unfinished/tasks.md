# Tasks

Read design.md first. A slice runs only the tests it wrote or changed, plus the classes its task names. Every new or changed backend test is proven able to fail: break the covered code, see it fail for the right reason, restore, name the break in the report; a test that already passes in pass 1 is proven so in pass 2. No test only proves that the migration ran. Classes and scenarios: design.md "Tests".

## 1. Failing tests

- [x] 1.1 Add `V60__unfinished_answers.sql` (design.md "Storage", `item_payload` nullable) and a test support class in `answers/support` that inserts and reads unfinished rows by SQL; write answers/R25-S1 to S18, S27 and S28. Verify: they compile and each new behaviour fails at its THEN step
- [x] 1.2 Submit and removers: answers/R2-S19 to S31, R15-S15 to S17, R16-S11, R25-S19 to S22, items/R11-S10, S11. Verify: as 1.1
- [x] 1.3 Reads: answers/R26-S1 to S6, homework/R4-S10, R7-S11. Add `unfinished` to the exact key sets (`homework/support/StudentHomeworkApiTest`, `HomeworkApiTest`) for homework/R4-S2, R4-S3 and R7-S1. R26-S3, homework/R4-S10 and R7-S11 each hold another student's row on the same items. Verify: as 1.1
- [x] 1.4 Send: homework/R10-S1 to S11 and S14 to S18. Verify: as 1.1
- [x] 1.5 Races and events: answers/R25-S23 to S26, R16-S12, items/R11-S12, homework/R10-S12, S13, live-lesson/R5-S9 to S14; change `AnswerRestartLimitRaceTest` for answers/R23-S7 (the restart waits; item `DELETE` 409, lesson `DELETE` 204). Verify: as 1.1; no race test passes because a request never waited

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR, the changed R23-S7 included. HARD STOP
- [x] 2.2 Engineer approves the spec and test changes of 6.2 and 6.3 (both gates requested again)

## 3. Backend: store, delete and read

- [x] 3.1 `UnfinishedAnswer` repository and the empty rule; `PUT` and `DELETE` with the order of refusals, the storability walk, "nothing to keep" and `NO_ATTEMPTS_LEFT` (design.md "Save and delete"). Verify: answers/R25-S1 to S18, S27 and S28 pass, but their reads of 3.2
- [x] 3.2 The two lesson reads and `unfinished` in both homework reads (design.md "Reads"). Verify: answers/R26-S1 to S5 (S6: task 4.2), homework/R4-S2, S3, S10, R7-S1, S11 and R25-S18 pass

## 4. Backend: submit and locks

- [x] 4.1 Split `AnswerService.submit` into the boundary and the unannotated core, move the response into a supplier that only `submit` calls, lock the student for every type (design.md "Submit, and its split"). Verify: the existing classes of `answers/api` whose names hold `Race`, `Parallel` or `Lock`, and `StudentHomeworkSendRaceApiTest`, pass, but `VoiceRecordingAnswerLockTest` (its scenario changes: 6.2); answers/R23-S7 passes
- [x] 4.2 `ItemType` emptying (default, gap-fill, sort) and the cut after a submit, the null `item_payload` of a row of other content included. Verify: answers/R2-S19 to S31, R26-S6 and R25-S24 pass

## 5. Backend: removers and events

- [x] 5.1 Restart, reset and move (design.md "Removers"). Verify: answers/R15-S15 to S17, R16-S11, S12, R25-S19 to S23, S25, S26, items/R11-S10 to S12 pass, and the existing restart, reset and move classes
- [x] 5.2 `UnfinishedChanged`, the hub method and the publishers of design.md "Live events". Verify: live-lesson/R5-S9 to S14 pass, and the existing `LiveAnswer*` and `LiveDraftDrop*` classes

## 6. Backend: send of a homework

- [x] 6.1 The send (design.md "Send"): student lock, skips, normalisation, core, cut, caught and uncaught exceptions. Verify: homework/R10-S1 to S18 and the existing `StudentHomeworkSend*` and `StudentHomeworkLog` classes pass
- [x] 6.2 Fix round after the slice reviews. Code: the depth bound of a saved value (C3), one copy of the delete statement (C7), the type lookup of the send inside its catch (C8). Tests: answers/R25-S29, S30, R26-S4, R2-S30, S32, S33, R15-S16, homework/R10-S6, S18, S19, live-lesson/R5-S11, S15, S16, item-voice-recording/R2-S11 (C3 to C9). Verify: the changed classes pass, each new or changed test with a break that was run
- [x] 6.3 Fix round after the code gate review (C12): the sum of the digits of a saved value, one method for the content check of the stored answer. Test: answers/R25-S31. Verify: the new test with a break that was run, and the breaks of R25-S28, R2-S32 and homework/R10-S19 run again on the one method

## 7. Proofs

- [x] 7.1 Name a real break for every test that passed in pass 1 and for these branches: the content check of the send, the finished check before the core, the cut for a row of the wrong shape, the null `item_payload` of a row of other content on a writing submit only, a null payload never equal to a content (in the cut and the send), the test `[]` rule in the save, the cut and the send (a `[]` the core wrote leaves the row, another stays), the content condition of "equals the stored answer", `item_payload` in a student response, the catch of a non-database `RuntimeException`, the uncaught `DataAccessException`, the student lock of the submit, the delete of the unfinished row in each remover. Verify: the report lists each

## Workflow follow-up

- Code review gate.
- Archive in the same PR; update the Purpose of `answers`, `homework`, `items` and `live-lesson`, whose scope grew.
- Compare the migration number V60 with `origin/main` again before the merge.
- Mark the PR ready for the final code owner review.
