# Tasks

## 1. Failing tests

Backend scenarios only, one test per scenario, the scenario ID in the title. Constitution §2 "Red (pass 1)"; every new or changed test is proven able to fail.

- [x] 1.1 Stubs: the `continues` component of `PageAnalysis.Block` (null), the two-rectangle overloads of `PageCropper.crop` and `ImportCropService.cut` (not implemented), and the null continuation in `ImportDraftSaveTestBase`. Verify: `./gradlew compileTestJava` passes
- [x] 1.2 Tests of content-import/R20-S1 to S5 (new `PageAnalysisColumnsTest`). Verify: each fails at its THEN step, or is named as a guard that passes today (the orders R20 keeps)
- [x] 1.3 Tests of content-import/R21-S1 to S7, S10 to S13 (new `PageAnalysisContinuedTest`) and R21-S8, S9 (new `ImportCropStackTest`). Verify: each fails at its THEN step, guards named
- [x] 1.4 Tests of content-import/R12-S7 (`PageAnalysisCallBoundTest`) and R15-S16, S17, S18 (`ImportDraftSaveTest`). Verify: each fails at its THEN step
- [x] 1.5 Change the existing tests of R11-S3 and R11-S9 as in design.md "Existing tests that change". Verify: R11-S9 fails on the order; R11-S3 passes before and after, as does the unchanged R11-S4

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Order and overlap (backend)

- [x] 3.1 `LayoutParser`: read `continues`, ignore, substitute and count as in design.md, remove overlaps over the listed rectangles with the bounding crop of a kept continuation, order by R20; `PageAnalyser` carries `continues` into the blocks and adds both counts to its INFO line. Verify: the tests of R20, R21-S4, S12, S13, the order and counts of R21-S6, and R11 pass

## 4. Stacked image (backend)

- [x] 4.1 `PageCropper` and `ImportCropService`: the stacked crop under one permit, capped as in design.md. Verify: R21-S8, S9 and the tests of `ImportCropHelperTest` pass
- [x] 4.2 `PageAnalyser` and `PageSaver`: the stacked image for the block call and for every image item of a continued block. Verify: R21-S1 to S3, S5 to S7, R12-S7, R15-S16 to S18 and `PageSaverTest` pass

## 5. Prompt and `llmCheck` case (backend)

- [x] 5.1 The layout prompt asks for `continues`. Verify: R21-S11, R21-S10 and R11-S2 pass
- [x] 5.2 `LlmCheckTest`: remove the two marks of #1220, give the continued page tall parts and add the case of the Russian page with column bands, two blocks per column in the first band, as in design.md. Verify: `./gradlew compileTestJava spotlessCheck` passes

## 6. Checks

- [x] 6.1 Run `cd backend && ./gradlew llmCheck` once, after the last slice; put `backend/build/llm-check/table.txt` in the PR block "Proofs" and name a case that got worse
- [x] 6.2 Run `scripts/full-build` once, before the first code gate request. Result: not green, one Vitest time limit outside this change failed on a loaded machine ([web-content-items/R5-S32], 102.5 ms against 100 ms), everything else passed; not run again, the proof is a green `ci-ok` on the head

## Workflow follow-up

- Code review gate.
- Archive in the same PR; update the Purpose of `content-import` (reading order by columns, one item for an exercise that goes on in another column, and the image of such a block holds both parts, not only "its rectangle").
- Mark the PR ready for the final code owner review.
