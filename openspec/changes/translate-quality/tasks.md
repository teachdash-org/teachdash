# Tasks

## 1. Failing tests

- [ ] 1.1 `TranslationApiTest.expectedKey` hashes the prompt version `2` as its first field; add the old five-field key for R2-S10 (proof: R2-S6 and llm/R7-S4 fail at their THEN step)
- [ ] 1.2 Tests for translation/R2-S10, R2-S11 (system and user text held literally, design.md), R2-S12 and R2-S13 (proof: each fails at its THEN step)
- [ ] 1.3 `LlmCheckTest`: the five cases of design.md with their accepted answers, a comparison that keeps letter case for two of them, default translation model `sonnet`; existing accepted answers and marks unchanged (proof: it compiles and `test` does not run it)

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend

- [ ] 3.1 Prompt version in `TranslationCacheKey` with its comment (proof: R2-S5, S6, S10 and llm/R7-S4 green)
- [ ] 3.2 System and user text of design.md, and the block tag removal, in `TranslationService`; no renames or refactoring (proof: R2-S1, S2, S11, S12, S13 green and the other translation tests still green)
- [ ] 3.3 `docs/deployment.md`, "Local stack with Claude": `LLM_MODEL_TRANSLATION=sonnet` (proof: the diff)
- [ ] 3.4 Run `./gradlew llmCheck` once (by the main agent on a `RUN`), after 3.1-3.3 (proof: `build/llm-check/table.txt`)

## 4. Results of the check

- [ ] 4.1 `LlmCheckTest`: remove the marks of #1174 only from cases with 3 of 3; add an accepted answer only when it is really right, "en-ru idiom" and "ru-en skating" included, each named with its reason in the PR; no second run (proof: the diff against the table)
- [ ] 4.2 Engineer approves these test changes in the PR. HARD STOP
- [ ] 4.3 PR "Proofs": the table as it came out, the before table of PR #1274 named as `haiku` and this one as `sonnet`, the marks removed and left, the additions (proof: the block)
- [ ] 4.4 `scripts/full-build` green, the scenario coverage check included (proof: exit code 0)

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
