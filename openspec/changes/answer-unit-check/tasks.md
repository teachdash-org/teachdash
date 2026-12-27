# Tasks

Read design.md first. A slice runs only the tests it wrote or changed. Every new or changed backend test is proven able to fail: break the covered code, see it fail for the right reason, restore, name the break in the report; a test that already passes in pass 1 is proven so in pass 2. No test only proves that the migration ran. `#1295` (hidden parts) is merged: keep its conditions in the queries this change edits.

A changed test keeps its assertions except where a decision (E, D, O in proposal.md) changes the expected value; where only the set-up breaks (the same item answered again), restart the item or remove the row between the submits.

## 1. Failing tests

- [x] 1.1 Migration `V58__answer_unit_attempts.sql` (design.md "Storage"; compiling stubs marked `STUB` not needed: the tests go through the API and SQL); tests answers/R31-S1 to S12. Changed with them: answers/R4 and R5 first-answer scenarios in `GapFillNormalisationTest` (its `submitAll` helper removes the row between submits, D5/E4), `GapFillLocaleConfigTest`, `GapFillShippedConfigTest` and `GapFillCheckTest.oneWrongGap...` where they answer one item twice; R4-S2 and R4-S9 (O4; R4-S9 keeps the results of main, each submit a first answer, C2); `GapFillPunctuationTest` (item-gap-fill/R3-S3 to S7, each submit a first answer: set-up only, no assertion changes). Verify: they compile; the new and changed expectations fail, the set-up-only changes still pass
- [x] 1.2 Submit and merge: answers/R31-S13 to S23 (S18 also the accepted answer of the used-up pair, O10), S36 (C2), S41 (O11), R32-S4; changed item scenarios in `DropdownAnswerTest` (R3-S2, S4), `TrueFalseAnswerTest` (R3-S2, S4), `TestItemAnswerTest` (R4-S2, S3, S4, S6; D1, O4), `MatchingAnswerTest` (R3-S2, S3; E4). Verify: as 1.1
- [x] 1.3 Remaining item scenarios: `WordBoxAnswerTest` (R3-S2, S3, S5), `LabelPicturesAnswerTest` (R4-S2, S3, S5, S8), `NumericAnswerTest` (R3-S2, S4, S5, S8), `ReorderAnswerTest` (R4-S2), `SortAnswerTest` (R3-S3, S4; O4, stored order of marks) (E4, O4, O6). Verify: as 1.1
- [x] 1.4 Old rows and redo: answers/R31-S24 to S30 (S28 with open wrong units; S30 both lists of marks), S35, S37 to S40 (C1, C2), S42, R32-S2; the rows are written by the test without `unit_attempts`. Changed: R19-S7, R24-S4 (D9, O5), R24-S5 (D5), R20-S2 in `AnswerRevealTest`, R21-S3 in `AnswerPreviousReviewApiTest` (D9). Verify: as 1.1
- [x] 1.5 Attempts, repeats and races: answers/R31-S31 to S34 with `support.HeldLock` and `support.Parallel` (the lock, order and clock each names); changed `AnswerAttemptsTest` (R19-S1 to S6, S8, S12, S13, S14, in the class that holds each; E1, E2, O3), `AnswerAttemptsRaceTest` (R19-S9, S10, the gap's count in S10's stored rows), `AnswerRestartLimitRaceTest` (R23-S7) and `AnswerRepeatRaceTest` (R24-S10), whose rows written by `used` get the gap's count in `unit_attempts`, `AnswerAttemptsLiveTest` (R19-S2; O3; R20-S1), `AnswerRepeatTest` (R24-S1 to S3, S8, S9, S13; E4, D6; R24-S2 with the gap's count), `StudentHomeworkSendRaceApiTest` (homework/R5-S5: the stored answer of "One" is a value the gap does not accept, ["cow"], with the result `wrong`, so its submit is still applied; ["cat"] marked `wrong` would count as right, C1; set-up only, E4). Verify: as 1.1
- [x] 1.6 Reads and counts: answers/R32-S1 and S3; changed response property sets (R2-S1, R8-S1, R8-S5, R9-S1, homework/R7-S1) in `SubmitAnswerTest`, the helpers of `answers/support`, `UncheckedTestAnswerTest`, the homework read tests; the five submit properties (O6) in item-test/R5-S6 (`UncheckedTestAnswerTest`), item-free-text/R3-S1 (`FreeTextAnswerTest`), item-photo-answer/R2-S1 (`PhotoAnswerTest`), item-voice-recording/R2-S1 (`VoiceRecordingAnswerTest`), each with `complete` true and `units` null, and in item-dropdown, item-gap-fill-word-box, item-matching, item-numeric, item-sort, item-true-false R3-S1 and item-label-pictures, item-reorder, item-test R4-S1 (their `<Type>AnswerTest`), where a check that the submit body holds no accepted text skips `units[].acceptedAnswers` (for sort `units[].key` too: the key of a sort unit is the word); R1-S2, R1-S8, R2-S8, R2-S16, R8-S7 (E4, O4), homework/R7-S8 in `HomeworkReviewReadApiTest`, `StudentAnswersTest`, live-lesson/R5-S8. Verify: as 1.1

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend

- [x] 3.1 `ItemType`: `Unit`, `units`, `merge`, the default methods and the types that override them; matching "used once" moved out of `validateAnswer` (design.md "ItemType"). Verify: the per-type tests that need no storage pass
- [x] 3.2 Storage and submit: `AnswerRepository` (conflict lock, select, update, the upsert of items not checked automatically) and `AnswerService` as in design.md "Submit". Verify: the tests of 1.1 to 1.5 pass except for reads added in 3.3
- [x] 3.3 Reads: `units` and `complete` on the submit response and the entries, the redo set query, hiding per unit (design.md "Reads"). Verify: the read tests of 1.4 and 1.6 pass
- [x] 3.4 Counts: `complete` in `countByLesson`, both `GroupResultsRepository` queries and `findStudentList`. Verify: answers/R32-S1, S2 pass
- [x] 3.5 Prove the tests and the branches that already passed in pass 1; name each break in the report. Every line below is proven by a real break, not by reasoning. Verify: the report lists each
  - Races: R31-S31 fails in both runs when the row is read before the wait instead of under the lock; S32 without the increment of a unit's count (its row `attempts` too); S34 when the new update keeps `comment_text`, and its comment sent second leaves no current comment; the guard for two submits of a matching item, one of them with a value sent twice, fails when the read of the row loses its `for update` (the only lock of a submit that inserts nothing)
  - Finished unit skipped ("state.ok, or used up"): R19-S4, S5 (first and third submit), S6 (fifth), S8, S13, R19-S10 (putBefore row); stored values of R31-S1 (second), S3, S4, S5, S7 (two columns); R31-S14, S16, S18 (fourth submit), S22, S25 (0 attempts); item-label-pictures/R4-S8 (the stored row, from which its entries are read); R19-S2; R24-S2 (its other value)
  - Equal to stored skipped: R24-S1, S11, R31-S13 (the open gap). The repeat of R24-S2 and the correct row of R24-S5 are held by the finished rule too: they fail only when both skips are dropped. R24-S5, first and second row: the upgrade dropped
  - Empty sent unit keeps the stored value: R31-S1 (third), S2, S6 (its finished pair is sent empty; a new value for a finished pair is S18, fourth submit); S19 (no count for a unit not sent); the sort guard (a placed word that the submit leaves out dropped by `merge`)
  - Limit n-1 (break: `attemptsMax` = `maxAttempts`): R20-S2, R31-S2, S3, S5, S6, S7, S9, S10, S16 (4, and the current limit at the read); the guards for label pictures `drag` (no n), a word box with a repeated word (repeats counted) and with one distinct word (`attemptsMax` 0); the sort guard line 493 (`accepted` taken from the column the word stands in)
  - Payload compared, not the version: R24-S3 after the title save; R31-S21 (state read though the payload differs), S41 (old value kept; `unanswered`: `complete` dropped from the progress count); guard "item edited since"
  - Nothing to check writes nothing and sends no event: R19-S2, R31-S13, S23 (snapshot not updated, `itemChanged` true), R32-S4 (no row), item-reorder/R4-S2 third read, item-sort/R3-S3 empty reads
  - `redo` write when nothing is checked: R21-S3, R24-S4, R31-S26 (comment, both times, `unit_attempts`, two events), S35 (snapshot and version unchanged); S27 (a `redo` unit not finished at the limit)
  - Units per type: R31-S11 (null, and `[]` where an option is right), S12 (raw JSON compared; the move counted), S36 (every blank treated as empty)
  - R31-S15: counts 1 to 3, accepted answers without a limit; the guards "unchecked test made checked" and "item edited since" (accepted answers of an open unit hidden without a limit)
  - Matching: R31-S17 (no check against right pairs), S20 (lock check after the used-once rule, or gone)
  - Old rows: a read writes nothing (R31-S24, S38); teacher lists and `itemChanged` (S24); entry `attempts` = highest count and `complete` true (S25); S37, S40 and guard "no longer accepted" (lowered or rewritten); S38 (upgrade counted); S39 (`unit_attempts` unchanged); R32-S2 (`complete` computed without `row.complete`)
  - R31-S28 (accepted answers for every unit; entry lists when any unit is finished); S29 (`previous` overwritten by a write without a review); S30 (entry marks from `type.marks`; equal value counted)
  - Shapes: `assertCompleteAndUnits` for an item not checked automatically (units given, `complete` false: free text, photo, voice, unchecked test) and for a checked one (a unit property dropped, `complete` false on a full answer); an accepted text outside `units[].acceptedAnswers` in the seven type tests R3-S1 and R4-S1; unit values in R2-S1, R8-S1, R9-S1; units left out of homework/R4-S2, homework/R7-S1 and one read of R32-S3
  - R32-S1: `complete` dropped from `countByLesson`, each `GroupResultsRepository` query and `findStudentList`, one at a time

- [x] 3.6 After the code gate review: payloads compared in content (T7, answers/R31-S43, one case per optional field, with and without unit state), a stored row that cannot be read is a 500 with ids only (T8, a guard in `AnswersLogTest`), items/R15-S13 with five properties in `ItemAnswersSuggestedTest` (T6). Verify: the tests are red without the change, each case of S43 with the raw comparison

- [x] 3.7 After the merge of #1320: the options of a matching pair count the extra rights (T9, answers/R31-S44), `extraRights` in answers/R31-S43, item-matching/R4-S9 in its new order (T10), the test of answers/R31-S6 renamed after its scenario ("the number of rights gives the limit"). Verify: R31-S44 is red while only the pairs are counted; the new case of S43 is red with the raw comparison; the matching tests of #1320 pass

## 4. E2E specs (frontend/)

- [x] 4.1 Adapt, with no check weaker and no e2e run, each read once more: `studentLesson.spec.ts` (R4-S4 all-empty send), `answerButton.spec.ts` (R4-S25), `itemMatchingAnswer.spec.ts` (R6-S3), `itemLabelPicturesAnswer.spec.ts` (R5-S2, its "type" item edit included, R5-S7, R6-S7; web-item-label-pictures R5-S2 and R6-S7 changed, O8); in `itemMatchingAnswer.spec.ts` R6-S3 the steps after the scenario's end resend a changed right answer and must not expect "Not correct"; re-read `studentHomeworkDo.spec.ts` for "Answered" and the send dialog after a part-filled send (C3); check that `itemTestAnswer.spec.ts` (R5-S3, R5-S10) still holds. Found in the search and adapted too: `studentLesson.spec.ts` (web-student-content/R5-S2) and `itemSortAnswer.spec.ts` (web-item-sort/R5-S3). Verify: `scripts/frontend-files check` on the changed files

## 5. Integration

- [x] 5.1 `scripts/full-build` is green; `scripts/check-scenario-coverage.sh` passes; the five data checks of design.md are read again against the code

## Workflow follow-up

- Code review gate.
- Archive in the same PR; update the Purpose of each capability whose scope grew (`answers`: checks and attempts per unit, completeness).
- Before the merge compare the migration number with origin/main again.
- Mark the PR ready for the final code owner review.
