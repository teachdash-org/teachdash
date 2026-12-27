# Tasks

Backend only. Scenario IDs below are short for `answers/R30-S<n>`; see design.md. Test files are new, under `backend/src/test/java/com/teachdash/answers/api/`.

## 1. Failing tests

- [ ] 1.1 Stub only, marked `STUB`: `AnswerCheckController` with `POST /api/teacher/courses/{courseId}/lessons/{lessonId}/items/{itemId}/check` returning 501. Verify: the backend compiles; the stub is listed in `.agents/reports/preview-check/stubs.md`.
- [ ] 1.2 `AnswerCheckTest`: R30-S1, S2, S3, S5, S6, S10, S11 and S15, one test per scenario; S1 asserts that the `Cache-Control` header is exactly `no-store`; setup creates data directly or through existing endpoints. Verify: each fails at its THEN step.
- [ ] 1.3 `AnswerCheckSameAsSubmitTest`: R30-S4 and S17, the comparison of the check with a first submit and the R9 entry for every automatically checked type, and for all-right answers and a partly placed sort; all items and answers of the scenarios. Verify: each fails at its THEN step.
- [ ] 1.4 `AnswerCheckRefusalTest`: R30-S7, S8, S9, S12, S13, S14 and S16. Verify: each fails at its THEN step (the scenarios with refusals of the security filter fail on their allowed request).

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP.

## 3. The check (backend)

- [ ] 3.1 `AnswerCheckRepository`, `AnswerCheckService`, `dto/AnswerCheckResponse` and the controller in place of the stub, as design.md "Decisions", with no change to an existing production file. Verify: R30-S1 to R30-S17 pass, each proven able to fail, and `git diff origin/main -- backend/src/main` lists new files only.
- [ ] 3.2 Slice review.

## 4. Verification

- [ ] 4.1 `scripts/full-build` is green, once, before the first code gate request, with the scenario coverage check. No frontend test and no e2e run of its own. Verify: its output.

## Workflow follow-up

- Code review gate; the "Decisions to check" block with D1, D2, D3 and D5.
- Archive the change in the same PR (sync `answers`).
- Mark the PR ready for the final code owner review.
