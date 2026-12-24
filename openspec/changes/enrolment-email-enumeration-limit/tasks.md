# Tasks

## 1. Failing tests

- [x] 1.1 Not needed: the tests are API tests and compile without a stub `TeacherLookupLimiter` or property defaults,
  so none was added; `.agents/reports/enrolment-email-enumeration-limit/stubs.md` says no stubs and no migration.
- [x] 1.2 Tests for student-enrolment/R19-S1 to R19-S12 as in design.md, with the lookup max overridden to 2 or 3;
  verify that each fails at its THEN step (the add after the limit is not 429) and that the test sources compile.
- [x] 1.3 Verify with `scripts/check-scenario-coverage.sh` that every scenario has a test.

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend

- [x] 3.1 `TeacherLookupLimiter` in `enrolment/domain` and the properties `teachdash.rate-limit.teacher-lookup.max`
  and `.window` (default 30 and `1h`) as in design.md; verify with a unit check of the window start at the first counted refusal and
  `max-keys`, if the tests of pass 1 do not cover them. (Window start is covered by R19-S5/S6 tests; the window start, `max-keys` eviction and reset after expiry are also unit-tested in `TeacherLookupLimiterTest`.)
- [x] 3.2 Check before the lookup and count on one of the three refusals (no give-back) in
  `StudentRegistrationService`, for the single add and each bulk line, under the teacher lock; verify with R19-S1 to R19-S12, the existing R1, R16 and R17 tests without an edit, and
  the full backend test suite. Existing tests are expected to stay green (no test makes 30 refusals by one teacher);
  if one must change, that is a logged run decision.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
