# Tasks

## 1. Failing tests

Backend scenarios only, one test per scenario, the scenario ID at the start of the title. Constitution §2 "Red (pass 1)": no stub and no migration is needed (design.md "Tests"). Invented pages and texts only.

- [x] 1.1 Tests of content-import/R34-S1 to S5, S8 and S11 (what is a picture block, place, repeats, pictures only, the limit of the part, the log). Verify: each fails at its THEN step
- [x] 1.2 Tests of content-import/R34-S6 and S7, R35-S1, S2 and S4 to S7 (drafted pages) and R35-S3 (`PageSaverTest`). Verify: each fails at its THEN step
- [x] 1.3 Tests of content-import/R34-S9 and S10 (prompts, extractor list) with the sentences of design.md "The layout texts, whole" and "The picture variant", and the changed sentence of R26-S7. Verify: each fails at its THEN step; `cd backend && ./gradlew spotlessCheck` passes

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Layout answer and analysis (backend)

- [x] 3.1 Picture entries in `LayoutParser` (design.md "Geometry, in order"), `PageAnalysis.Status.PICTURE`, the analyser (no call, no callback, page block on overflow, log line). Verify: R34-S1 to S5 and S8 pass, and the tests of R11, R12, R20 and R21 still pass

## 4. Saving (backend)

- [x] 4.1 `PageSaver` (design.md "Saving"). Verify: R34-S6 and S7 and R35-S1 to S6 pass, and the R15 and R16 tests still pass. Prove by a break each assertion the red run did not reach

## 5. Prompts and the guard (backend)

- [x] 5.1 The layout texts, the variant of the two open prompts and the picture places given to the block request. Verify: R34-S9 to S11, R35-S7, R26-S5 to S8, R11-S2, R11-S12 and R21-S11 pass; a break of the guard (the sentence given without a picture) fails R34-S10

## 6. `llmCheck` cases (backend)

- [x] 6.1 Pages 21 to 26, the changed rules of pages 13 and 20, the `picture` name and the accepted `LAYOUT_INVALID` of design.md "`llmCheck`", expected words written before a model answer is seen. Verify: `cd backend && ./gradlew compileTestJava spotlessCheck` passes

## 7. Checks

- [x] 7.1 Run `cd backend && ./gradlew llmCheck` once, after the last slice; put `backend/build/llm-check/table.txt` in the PR block "Proofs" and name a case that got worse or passed only by a safe fallback. Verify: the table is in the PR
- [x] 7.2 Run `scripts/full-build` once, before the first code gate request. Verify: it is green

## Workflow follow-up

- Look for an open PR that modifies a `content-import` requirement before each gate.
- Code review gate.
- Archive in the same PR and update the Purpose of `content-import`: replace "An open task that needs a picture or a recording stays an image." by "An open task that needs a recording stays an image, and so does one whose picture is not kept on it as a picture of its own." and add, after the sentence on the analysis, "A picture the layout lists is saved by a page draft as an image item in its place, and a writing or speaking task on whose rectangle it lies is drafted behind it."
- Mark the PR ready for the final code owner review.
