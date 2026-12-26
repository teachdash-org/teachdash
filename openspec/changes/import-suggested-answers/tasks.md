# Tasks

One PR, one code slice. Every new or changed test is proven able to fail (constitution section 2): the red run
of pass 1, and for a test that is green in pass 1 the break named here, made in pass 2 and restored.

## 1. Failing tests

- [x] 1.1 Add `V56__item_answers_suggested.sql` (number compared with origin/main) and a `STUB` 501 mapping of
  `DELETE .../items/{itemId}/answers-suggested`; list both in `.agents/reports/import-suggested-answers/stubs.md`.
  Verify: `compileJava` and `compileTestJava` pass.
- [x] 1.2 `support/ApiTest`: `itemSnapshot()` selects `answers_suggested`; add helpers that set and read the
  flag by SQL. Verify: compiles.
- [x] 1.3 New `imports/api/ImportSuggestedAnswersTest` (extends `ImportDraftSaveTestBase`; no base file and no
  `ImportDraftSaveTest` edit, no `new PageAnalysis.Block(`). Verify: each fails at its THEN.
  - `aPageDraftSetsTheFlagForEachBlock` [items/R15-S1] (break: `PageSaver` passes false; then true for every
    block). Check that the gap fill without a gap ends as an image, and put it last in the layout.
  - `aRussianPageKeepsTheSourcesApart` [items/R15-S2] (break: passes `answerSource != null`)
  - `joinedAndCutAnswersKeepTheFlag` [items/R15-S3] (break: passes false)
  - `anItemAddedByHandOrFromARegionDraftIsFalse` [items/R15-S4] (break: `create` inserts true)
- [x] 1.4 New `items/api/ItemAnswersSuggestedTest`. Verify: red at THEN, or green with the break noted.
  - `theTeacherItemResponsesCarryTheFlag` [items/R15-S5] (break: `ItemResponse.from` passes false)
  - `theOtherWritesKeepTheStoredFlag` [items/R15-S6] (green in pass 1; break: clear the flag in `setHint`,
    then in `setPart`)
  - `theFlagBlocksNothing` [items/R15-S13] (green; breaks:
    homework create refuses a flagged item; then the answer submit refuses it)
  - `clearTheFlagOfAnEnglishItem` [items/R16-S1] (break: the clear adds 1 to `version`)
  - `repeatAndAnItemThatNeverHadTheFlag` [items/R16-S2] (break: the clear matches only flagged rows)
  - `aSuccessfulEditClearsTheFlag` [items/R16-S3] (break: `updatePayload` clears only when the payload
    differs)
  - `aRefusedEditKeepsTheFlag` [items/R16-S4] (green; break: remove the version check of `edit`)
  - `foreignUnknownMalformedAndMismatchedIdsAreNotFound` [items/R16-S5] (break: the update drops the
    `part_id` condition)
  - `onlyAnActiveTeacherClearsTheFlag` [items/R16-S6] (break: exempt the path from CSRF)
  - `checksRunInAFixedOrder` [items/R16-S7] (break: an unknown item gives 200 or 500)
  - `anItemOfAnOpenHomeworkIsClearedAndBodyAndQueryAreIgnored` [items/R16-S8] (breaks: add the homework check
    of R8; then the clear deletes the item's answers; then it sets `teacher_only` false)
  - `anEditorOpenedBeforeAClearStillSaves` [items/R16-S14] (break: the clear adds 1 to `version`)
  - `onlyIdsReachTheLog` [items/R16-S15] (break: log the title)
- [x] 1.5 New `items/api/ItemAnswersSuggestedLiveTest`: `clearingSendsNoLiveEvent` [items/R16-S9]: after the
  `DELETE` `assertOnlyKeepalives` on both streams, then the hint and exactly one `content-changed` each
  (break: the clear publishes `LessonContentChanged`).
- [x] 1.6 New `items/api/ItemAnswersSuggestedRaceTest` (pattern of `ItemAttemptsRaceTest` and
  `TeacherOnlyItemRaceTest`): `clearingRacingAnEdit` [items/R16-S10], `twoClearsAtOnce` [items/R16-S11] (break
  for both: the clear without `lockForWrite`), `clearingRacingADelete` [items/R16-S12] (break: `.single()`),
  `aTeacherDeactivatedWhileTheCallWaitsIsRefused` [items/R16-S13] (break: without `lockForWrite`).
- [x] 1.7 New `admincontent/api/AdminAnswersSuggestedReadTest`: `theAdminLessonReadCarriesTheFlag`
  [items/R15-S7] (break: `ItemResponse.from` passes false).
- [x] 1.8 New `studentcontent/api/AnswersSuggestedStudentReadTest`:
  `theStudentLessonAndTheSharePreviewsDoNotCarryTheFlag` [items/R15-S8]; new
  `live/api/AnswersSuggestedStudentLiveTest`: `theStudentHomeworkAndTheLiveStateDoNotCarryTheFlag`
  [items/R15-S9]. Each sets the flag by SQL and asserts that the raw body does not contain `answersSuggested`,
  all bodies under `assertAll`. Green in pass 1; break: add the property to the student item record, then to
  the student homework record.
- [x] 1.9 New `lessons/api/CopyLessonAnswersSuggestedTest`: `aLessonCopyKeepsEachValue` [items/R15-S10]; new
  `sharelinks/api/ShareCopyAnswersSuggestedTest`: `aShareCopyOfALessonKeepsEachValue` [items/R15-S11],
  `aShareCopyOfACourseKeepsEachValue` [items/R15-S12]. Verify: red in pass 1; in pass 2 each also fails with
  the column left out of the copy insert, and S11 (the one with a media remap) with `setPayload`
  clearing the flag.
- [x] 1.10 Changed existing tests, each only gets `answersSuggested` in its exact key set, because R1's item
  response has one more property (the THEN of each modified scenario; R12 see design D3). Verify: each is red.
  - `AddItemTest.addAnEnglishItem` [items/R1-S1], with the value false
  - `ListItemsTest.itemsAreListedByPositionWithTheItemFields` [items/R3-S1], value false
  - `EditItemTest.editAnEnglishItem` [items/R4-S1] (`ITEM_PROPERTIES`), value false
  - `MoveItemTest.moveAnItemDownAndUp` [items/R6-S1], value false
  - `TeacherOnlyItemTest.setTheFlagOnAnEnglishItemAndSetItAgain` [items/R8-S1] (`ITEM_PROPERTIES`), value false
  - `MoveItemToPartTest.moveAnItemToAnotherPartOfTheSameLesson` [items/R10-S1], value false
  - `ItemAttemptsTest.setLowerAndClearTheLimitOfAnEnglishAndARussianItem` [items/R12-S1],
    `.onlyAWholeNumberFromOneToTenIsAccepted` [items/R12-S2],
    `.aTypeThatIsNotCheckedAutomaticallyHasNoLimit` [items/R12-S3] (shared `ITEM_PROPERTIES`; R12 not modified)
  - `ItemHintTest.setTheHintOfAnEnglishItemReplaceItAndSendItAgain` [items/R13-S1] (`ITEM_PROPERTIES`), value
    false
  - `AdminLessonReadTest.theLessonComesWithOrderedPartsAndItems` [admin-content/R3-S1] and
    `.theLessonCarriesNoStudentData` [admin-content/R3-S2] (`AdminContentApiTest.ITEM_FIELDS`)
  - Other methods that use one of these shared sets get no other change.

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend (one slice)

- [x] 3.1 `Item`, `ItemResponse`, every column list of `ItemRepository`, `updatePayload`, `copyForLesson`,
  `insertAtEnd` (design "Writes of an item"). Verify: R15-S5, S7, S10-S12, R16-S3 and task 1.10 are green.
- [x] 3.2 `ItemService.createDrafted` and its use in `PageSaver.save`. Verify: R15-S1 to S4 are green.
- [x] 3.3 Replace the stub with `ItemController` and `ItemService.clearAnswersSuggested`; remove the `STUB`
  comment. Verify: R16-S1 to S15 are green.
- [x] 3.4 Make each break of section 1 that pass 1 could not show, see the failure, restore, and record it in
  the report. Verify: the tests written or changed are green afterwards.

## 4. Verification

- [x] 4.1 `openspec validate import-suggested-answers --strict`; fetch origin/main, compare the last migration,
  `git merge-tree --write-tree HEAD origin/main`, look at #1305 and #1312.
- [ ] 4.2 `scripts/full-build` once, the scenario coverage check included. It ran on 1f7901488 and was red: one
  Vitest timing test of `web-content-items` R5-S32 took 107 ms (limit 100 ms) on the loaded machine; the PR
  changes no frontend file. It is not repeated: this task is done when `ci-ok` is green on the head.

## Workflow follow-up

- Code review gate (slice reviewer, code-gate-reviewer and the full build side by side).
- Archive in the same PR: update the Purpose of `items` (a page draft marks items whose answers the model
  proposed, and the teacher confirms or edits them).
- At the code gate, at the archive and right before the merge: check #1305 (design, D3; the comment on #1289
  with `scripts/flow/issue-comment`) and compare the migration number with origin/main.
- Mark the PR ready for the final code owner review.
