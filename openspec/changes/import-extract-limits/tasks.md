# Tasks

## 1. Failing tests

One slice, all under `backend/src/test`. Every new or changed test is proven able to fail; the report names the break and the failure (`content-import` R7, R9, R10, R22 of the spec delta).

- [ ] 1.1 Add one backend test for each of `content-import/R22-S1` to `R22-S8`; verify each fails at its THEN step
- [ ] 1.2 Add the test of `content-import/R7-S12` (`ImportExtractAnswerTest` or `ImportExtractGapTypesTest`); verify it fails on the missing sentence
- [ ] 1.3 `ImportExtractGapTypesTest`: R9-S4 gets the new prompt parts; in R9-S6 "6 answers", "answers a, a", "11 extra words" and "extra word equal to an answer" expect 200; verify both fail
- [ ] 1.4 `ImportExtractListTypesTest`: R10-S4 gets the new prompt parts; verify it fails
- [ ] 1.5 `LlmCheckTest` and `LlmCheckImages`: remove the mark "import over the limits" (1228); add the cases "import listening" and "import too many gaps" with invented pages (design.md, "llmCheck"); verify the sources compile and the default test run still skips `llmCheck`

## 2. Engineer approves tests

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend

One slice.

- [ ] 3.1 Add the shared recording and no-shortening sentences and the limits of each type to the six prompts (not `theory`); verify R7-S12, R9-S4 and R10-S4 pass
- [ ] 3.2 Join and cut in `GapFillExtractor` and `WordBoxExtractor`; verify R22-S1 to S7 and R9-S6 pass
- [ ] 3.3 Count the values cut and log one line in `RegionExtractor.ask` after the item validator; verify R22-S8 and R8-S7 pass
- [ ] 3.4 Run the changed and new tests of this change together; verify they pass

## 4. Checks

- [ ] 4.1 Run `cd backend && ./gradlew llmCheck` once and put its table in the PR block "Proofs"; name in the PR any case that got worse
- [ ] 4.2 Run `scripts/full-build` once; verify it passes

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR; extend the Purpose of `content-import` with one clause if its scope grew (the cut of accepted answers and extra words).
- Mark the PR ready for the final code owner review.
