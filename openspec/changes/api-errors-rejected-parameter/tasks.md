# Tasks

## 1. Failing tests

- [ ] 1.1 Add one test per scenario of `api-errors` R5 (R5-S1, R5-S2, R5-S3) to `ApiErrorsTest`, `@DisplayName` starting with the scenario ID, `// given`, `// when`, `// then`; raw form `POST` with `LogCapture`; new methods only, existing tests unchanged. Done when the tests compile and, run against the current code, R5-S1 and R5-S2 each fail at their THEN step (500 instead of 400), not in setup, and R5-S3 is green already (a guard on the access order); the R5-S2 test must be red with 500 `INTERNAL_ERROR` before the fix, which proves the logged-in reproduction.

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP: no production code before approval

## 3. Backend

- [ ] 3.1 Add the `RequestRejectedException` handler to `ApiExceptionHandler` (design decision 1). Done when R5-S1, R5-S2 and R5-S3 pass, the full backend suite and `scripts/check-scenario-coverage.sh` are green, and no log call holds the exception or the sent text.

## 4. Review

- [ ] 4.1 Slice review and whole-PR review as `openspec/workflow.md` says; fix findings; final run of the full suite

## Workflow follow-up

- Code review gate.
- Archive in the same PR (R5 is added to `openspec/specs/api-errors/spec.md`).
- Mark the PR ready for the final code owner review.
