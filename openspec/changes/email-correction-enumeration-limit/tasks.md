# Tasks

## 1. Failing tests

- [x] 1.1 Tests for student-enrolment/R19-S13 to R19-S18 as in design.md, "How the scenarios are tested", one per
  scenario (R19-S18 in both mail modes, a new teacher per mode); no stub and no migration. Verify that the test sources compile and each test fails at its THEN step (a call
  that should be 429 is not).
- [x] 1.2 Verify with `scripts/check-scenario-coverage.sh` that every scenario has a test.

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP (approved by the main agent on the engineer's delegation)

## 3. Backend

- [x] 3.1 `StudentEmailService` checks and counts with `TeacherLookupLimiter` in the order of design.md, in both
  paths; remove `AccountEmailService.requireCorrectable`; update the limiter's class comment. Verify with R19-S13 to
  R19-S18 and, without an edit, the existing R19, accounts R22 and R23 and R16 tests.
- [x] 3.2 Slice review of the backend slice; fix its findings.
- [ ] 3.3 Run `scripts/full-build` once, green, before the code gate request.

## Workflow follow-up

- Code review gate (code-gate review).
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
