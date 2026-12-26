# Tasks

## 1. Failing tests

- [ ] 1.1 `TranslationApiTest.expectedKey` hashes the prompt version `2` as its first field; add the old five-field key for R2-S10 (proof: every test that expects a hit on a seeded key fails at its THEN step: translation/R2-S6 both tests, R3-S5, R3-S6, R3-S9 and llm/R7-S4; the seeded entries of R1-S8 and R1-S9 expect no hit and stay green, as `TranslationCleanupTest` does)
- [ ] 1.2 Tests for translation/R2-S10, R2-S11 (system and user text held literally, design.md), R2-S12 and R2-S13 (proof: each fails at its THEN step)
- [ ] 1.3 `LlmCheckTest`: the five cases of design.md with their accepted answers; a comparison that keeps letter case (`en-ru small letter`, `en-de noun`, `en-ru name` "Маргарет", `ru-en name` "Anna") and keeps quotes and the final full stop (`en-ru whole text`, `en-ru small letter`); default translation model `sonnet`; every wrong answer in full, with its case, in `build/llm-check/wrong-answers.txt`; other accepted answers and all marks unchanged (proof: it compiles and `test` does not run it)

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend

- [ ] 3.1 Prompt version in `TranslationCacheKey` with its comment (proof: R2-S5, S6, S10, R3-S5, S6, S9 and llm/R7-S4 green)
- [ ] 3.2 System and user text of design.md, and the block tag removal, in `TranslationService`; no renames or refactoring (proof: R2-S1, S2, S11, S12, S13 green and the other translation tests still green)
- [ ] 3.3 `docs/deployment.md`, "Local stack with Claude": `LLM_MODEL_TRANSLATION=sonnet` (proof: the diff)
- [ ] 3.4 Run `./gradlew llmCheck` once (by the main agent on a `RUN`), after 3.1-3.3, once per PR; an answer with context, system or bridge text, or that follows an instruction of the text, means the change is not done: return `QUESTION` with the table before any further step (proof: `build/llm-check/table.txt` and `wrong-answers.txt`, read answer by answer)

## 4. Results of the check

- [ ] 4.1 `LlmCheckTest`: add an accepted answer only when it is really right, each named with its reason in the PR; re-judge the table by hand with the additions, no second run; remove the marks of #1174 from cases with 3 of 3 so counted; mark every translation case that still fails, "en-ru idiom" and "ru-en skating" included, with the number of one follow-up issue, filed only if something fails; no mark names #1174 (proof: the diff against the table)
- [ ] 4.2 Engineer approves these test changes in the PR. HARD STOP
- [ ] 4.3 PR "Proofs": the table as it came out, the before table of PR #1274 named as `haiku` and this one as `sonnet`, the marks removed, every case that still fails with the follow-up issue, the additions (proof: the block)
- [ ] 4.4 `scripts/full-build` green, the scenario coverage check included (proof: exit code 0)

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
