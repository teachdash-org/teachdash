# Tasks

## 1. Failing tests

Backend scenarios only, one test per scenario, the scenario ID in the title. Constitution §2 "Red (pass 1)"; every new or changed test is proven able to fail.

- [x] 1.1 Stubs, as in design.md "Old callers keep compiling": `ItemExtractor.asksInstruction()`, the `title` component (null) of `ExtractionAnswer`, `PageAnalysis.Block` and `ExtractResponse` with the shorter constructors. Verify: `./gradlew compileTestJava` passes
- [x] 1.2 Tests of content-import/R23-S1 to S7 (new `ImportExtractTitleTest`; S4 in `ImportExtractTitleNotAskedTest` with `TestPlainNoteExtractorConfig`), the test support with `instruction`. Verify: each fails at its THEN step, or is a guard that passes on the stubbed code (S3, S4, S7) and fails on its break of design.md "Guards on the stubbed code"
- [x] 1.3 Tests of content-import/R23-S8 and S9 (logs and string forms). Verify: each fails at its THEN step, or is named as a guard
- [x] 1.4 Tests of content-import/R11-S12 and R15-S19. Verify: each fails at its THEN step
- [x] 1.5 Change the existing tests of R6-S1, R11-S1 and R15-S1 as in design.md "Existing tests that change". Verify: R15-S1 fails on the title; R6-S1 (a guard, proven by its break of design.md "Guards on the stubbed code") and R11-S1 pass on the stubbed code

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Title of a region draft (backend)

- [x] 3.1 The title rule and `ExtractionAnswerParser` (with `OptionalTitle`, `LlmCheckPages` updated), the envelope and instruction rule of `RegionExtractor`, the response of `ImportExtractionController`. Verify: R23-S1 to S8, R6-S1 and the tests of R7, R9 and R10 pass; R23-S4 fails when `asksInstruction()` answers true for every type but `theory`

## 4. Title of a drafted page and the layout prompt (backend)

- [x] 4.1 `PageAnalyser` carries the title into the block, `PageSaver` passes it to `ItemService.create`. Verify: R23-S9, R11-S1, R15-S1, R15-S19 and `PageSaverTest` pass
- [x] 4.2 The layout prompt: task line and passage. Verify: R11-S12, R11-S2 and R21-S11 pass

## 5. `llmCheck` cases (backend)

- [x] 5.1 The pages and rules of design.md "llmCheck" in `LlmCheckImages` and `LlmCheckTest`, the accepted texts written before a model answer is seen. Verify: `./gradlew compileTestJava spotlessCheck` passes

## 6. Checks

- [x] 6.1 Run `cd backend && ./gradlew llmCheck` once, after the last slice; put `backend/build/llm-check/table.txt` in the PR block "Proofs", name a case that got worse and say whether the passage was lost. Result on dab843404: 34 cases, all 3/3; the passage was kept
- [x] 6.2 Run `scripts/full-build` once, before the first code gate request. Result on dab843404: green. After the merge of `main` (c86c54c89, conflict in `PageSaver`): the tests of `com.teachdash.imports` and `*AnswersSuggested*` with `spotlessCheck`, 421 tests, green; no second full build

## Workflow follow-up

- Look for an open PR that modifies a `content-import` requirement before each gate.
- Code review gate.
- Archive in the same PR; add to the Purpose of `content-import`: "A drafted exercise keeps the task line printed with it as the item's title, and a reading passage printed with the task is asked for as a theory block of its own."
- Mark the PR ready for the final code owner review.
