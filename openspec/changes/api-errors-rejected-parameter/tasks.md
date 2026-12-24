# Tasks

## 1. Failing tests

- [ ] 1.1 Add one test per scenario of `api-errors` R5 (R5-S1, R5-S2) to `ApiErrorsTest`, `@DisplayName` starting with the scenario ID, `// given`, `// when`, `// then`; raw form `POST` with `LogCapture`; new methods only, existing tests unchanged. Done when the tests compile and, run against the current code, each R5 scenario's test fails at its THEN step before the fix, not in setup (R5-S2 with 500 `INTERNAL_ERROR`, which proves the logged-in reproduction; its access parts are controls like the `X=1` 415 part of R5-S1).

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP: no production code before approval

## 3. Backend

- [ ] 3.1 Add the `RequestRejectedException` handler to `ApiExceptionHandler` (design decision 1). Done when R5-S1 and R5-S2 pass, the full backend suite and `scripts/check-scenario-coverage.sh` are green, and no log call holds the exception or the sent text.

## 4. Review

- [ ] 4.1 Slice review and whole-PR review as `openspec/workflow.md` says; fix findings; final run of the full suite

## Workflow follow-up

- Code review gate.
- Archive in the same PR (R5 is added to `openspec/specs/api-errors/spec.md`).
- Mark the PR ready for the final code owner review.
