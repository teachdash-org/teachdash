# Tasks: plan-limit-llm

Test paths are under `backend/src/test/java/com/teachdash/`.

## 1. Failing tests

- [x] 1.1 `STUB`: `LlmLimits` takes `PlanService` in its constructor and does not use it yet; `llm/support/LlmUsageTestBase` passes it and builds its limits without naming the teacher value (`serviceWithLimits(student, global)` binds `LlmLimitProperties` with a `Binder`, never its record constructor, so it compiles before and after `DailyTokens` loses `teacher`); verify with `compileTestJava`
- [x] 1.2 `llm/LlmLimitTest`: llm/R5-S1 to S3 and S5 to S8 with teachers set by `testPlans()` to the tiers the scenarios name; S8 with the student and global limits, the teacher now reaching the provider in the first setting; S10 with a student at the 5000000000 boundary, a teacher on `pro` with 4294967296 tokens, and the global cap 10000000000. S4 keeps its assertions
- [x] 1.3 `llm/domain/LlmLimitPropertiesTest` (llm/R5-S9): two variables, and `LLM_DAILY_TOKENS_TEACHER=-1` starts; `llm/api/LlmUsageEndpointTest` (llm/R6-S1 with B on `standard`, S3 and S4 on `free`)
- [x] 1.4 New limit tests: plans/R10-S1 to S5 and S7 through the metered client, with the admin's `PUT` over HTTP where the scenario sets a tier (R10-S4 holds the call at the provider); plans/R10-S6 over HTTP beside the `imports/api/` extraction tests
- [x] 1.5 `imports/api/ImportExtractCapTest` (content-import/R8-S4) and `ImportExtractLimitTest` (content-import/R8-S5): their teacher at the limit is set to `free` with 200000 tokens (the filler of R8-S5 uses the same number); assertions unchanged
- [x] 1.6 `plans/persistence/PlanTableTest` (plans/R1-S1): the media comparison stays, the tokens are compared with 200000, `LlmLimitProperties.dailyTokens().teacher()` is no longer read
- [x] 1.7 Plan view tests: the expected view in `teacherplans/support/TeacherPlanApiTestBase` gets `llmTokensToday` (0 unless a test says otherwise) and the bystander gets tokens, so every exact body in `teacherplans/api/` follows (`AdminTeacherPlanTest`, `OwnTeacherPlanTest`, `TeacherPlanInitialTierTest`, `TeacherPlanLimitsTest`); plans/R3-S1 and S9 and R5-S2 and S3 record the tokens their scenarios name
- [x] 1.8 New view tests: plans/R11-S1 to S5 (sign in after moving the clock; the R11-S4 teacher's time zone is `Pacific/Kiritimati`)
- [x] 1.9 Run the changed and new tests and `scripts/check-scenario-coverage.sh`; each fails at its THEN step, except those green already because the configured teacher limit equals `free` and the tier is stored or unchanged: llm/R5-S1 to S8 and S10, R6-S3 and S4, plans/R1-S1, plans/R10-S7 (students' and admin's limits do not change) and content-import/R8-S4 and S5. Write the stub to `.agents/reports/plan-limit-llm/stubs.md`

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP (approved by the main agent on the engineer's delegation)

## 3. Backend: limit and view

- [x] 3.1 `LlmLimits` returns the tier's `llmDailyTokens` for a teacher; remove `teacher` from `LlmLimitProperties` and the property from `application.properties`; the `llm` and `plans/R10` tests pass
- [x] 3.2 `LlmUsageService` method for a user's tokens of today, used by `today()` and `TeacherPlanOverviewService`; `llmTokensToday` last in `TeacherPlanOverview` and `TeacherPlanView.Usage`; the plan view tests pass

## 4. Config and docs

- [x] 4.1 Remove `LLM_DAILY_TOKENS_TEACHER` from `.env.example` (comment included) and `infra/docker-compose.yml`, and in `docs/deployment.md` replace its row with the text of design.md "Configuration and docs" (tier values, `pro` for all teachers, the `PUT` that changes a tier, no tier blocks, the variable does nothing); verify that a search for the name finds only the docs sentence and the R5-S9 test

## 5. Final checks

- [x] 5.1 Full backend suite (`spotlessCheck test`), `scripts/check-scenario-coverage.sh` and `openspec validate plan-limit-llm --strict` pass

## Workflow follow-up

- Code review gate
- Archive in the same PR
- At archive, check the Purpose of `openspec/specs/plans/spec.md` (the limits now include today's LLM use in the view) and of `openspec/specs/llm/spec.md` (the teacher's limit comes from the tier)
- Mark the PR ready for the final code owner review
