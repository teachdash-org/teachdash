# Tasks

## 1. Failing tests

Backend scenarios only, one test per scenario, the scenario ID in the title. Constitution §2 "Red (pass 1)": no stub and no migration is needed (design.md "Tests"). Invented pages and texts only.

- [x] 1.1 Tests of content-import/R26-S1 to S4 (listing, drafts, wrong shapes and bounds). Verify: each fails at its THEN step
- [x] 1.2 Tests of content-import/R26-S5 to S7 (the three prompts, the sentences of design.md "The exact texts"). Verify: each fails at its THEN step
- [x] 1.3 Test of content-import/R26-S8 (a drafted two-page import). Verify: it fails at its THEN step; `cd backend && ./gradlew spotlessCheck` passes

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Extractors (backend)

- [x] 3.1 The extractors of `free-text` and `voice-recording` with the schema, prompt and hint of design.md. Verify: R26-S1 to S6 and S8 pass, and the existing tests of `com.teachdash.imports` pass. Prove by a break each assertion that the red run did not reach; for the item order of page 2 in R26-S8 the break is `if (n == 2) Collections.reverse(taken);` in `PageSaver.save`, as a rejected speaking answer empties the script before that assertion

## 4. Layout prompt (backend)

- [x] 4.1 The paragraph of design.md "Layout prompt" in `PageAnalyser.userText`. Verify: R26-S7, R11-S2, R11-S12 and R21-S11 pass

## 5. `llmCheck` cases (backend)

- [x] 5.1 Pages 10 to 20 and the rules (a) to (k) of design.md "`llmCheck`" in `LlmCheckImages` and `LlmCheckTest`, with the checks "printed only" and "lies in a block", the expected words written before a model answer is seen. Verify: `./gradlew compileTestJava spotlessCheck` passes

## 6. Checks

- [x] 6.1 Run `cd backend && ./gradlew llmCheck` once, after the last slice; put `backend/build/llm-check/table.txt` in the PR block "Proofs" and name a case that got worse. Verify: the table is in the PR
- [x] 6.2 Run `scripts/full-build` once, before the first code gate request. Verify: it is green

## Workflow follow-up

- Look for an open PR that modifies a `content-import` requirement before each gate.
- Code review gate.
- Archive in the same PR; update the Purpose of `content-import`: free text (a writing task) and voice recording (a speaking task) join the list of types that can be drafted, and add "An open task that needs a picture or a recording stays an image."
- Mark the PR ready for the final code owner review.
