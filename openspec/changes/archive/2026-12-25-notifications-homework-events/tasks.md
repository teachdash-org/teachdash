# Tasks

## 1. Failing tests

One test per scenario with `@DisplayName("[<ID>] ...")`, in `com.teachdash.notifications`. No stubs and no migration are needed: the tests name the types as strings. Data is created directly or through existing endpoints. In pass 1 no earlier notification exists and the send does not wait for the teacher's row, so a test never asserts either in its setup: a GIVEN notification (`R4-S2`, `R5-S5`, `R5-S7`) and the seen wait (`R4-S6`) are recorded and asserted in the THEN step.

- [x] 1.1 Write `notifications/R1-S10` and `R1-S11` (in the producer test or a new class); verify both pass at once
- [x] 1.2 Prove them by mutation, each applied alone and then reverted: no `add` in `LessonAccessService.open` -> both red; the result of the access insert ignored -> both red
- [x] 1.3 Write `notifications/R4-S1`..`R4-S6` in a new test class; verify each fails at its THEN
- [x] 1.4 Write `notifications/R5-S1`..`R5-S7` in a new test class; verify each fails at its THEN
- [x] 1.5 Write `notifications/R5-S8`..`R5-S11` (refusals, rollback, parallel and waiting calls); verify each fails at its THEN (`R5-S8` and `R5-S11` on their control create: their refusals already hold)
- [x] 1.6 Verify `scripts/check-scenario-coverage.sh` passes and `spotlessCheck` is clean; write `.agents/reports/notifications-homework-events/stubs.md` (no stubs, no migration, how each test fails, the mutations of 1.2) for the PR description

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Production code (backend)

- [x] 3.1 The six types; `ANSWER_CHECKED` and `ANSWER_COMMENTED` in the verdict and comment services with the stored value returned by the locking lookup (design D4); verify `R5-S3`..`R5-S6`
- [x] 3.2 `HOMEWORK_ASSIGNED`, `HOMEWORK_RETURNED` and `HOMEWORK_COMPLETED` in `HomeworkService` (design D2, D5); verify `R5-S1`, `R5-S2`, `R5-S7`..`R5-S11`
- [x] 3.3 The send: the teacher's lock first, then `HOMEWORK_SENT` (design D3); verify `R4-S1`..`R4-S6`
- [x] 3.4 Run the full backend suite, `spotlessCheck` and `scripts/check-scenario-coverage.sh`; all pass with no existing test changed
- [x] 3.5 Mutation checks, each applied alone, the named test turns red, then reverted:
  - no teacher lock in the send -> `R4-S6`
  - no teacher lock in `lockWrite`, in the create or in `lockAndFind` -> `R5-S11` (all three in pass 1; with the finished code `lockWrite` re-run)
  - the stored verdict or comment read before the locks -> `R5-S10`
  - no comparison with the stored verdict or comment -> `R5-S3`, `R5-S4`
  - a null `title` or `dueDate` key left out -> `R5-S1`
  - (an `add` placed before a 409 check is no mutation: the rollback hides it)

## 4. Before the code gate

- [x] 4.1 `git fetch`, check the open PRs and that `R4` and `R5` of `notifications` are still free; do not merge `main` unless files conflict
- [x] 4.2 Put the "LOOK" rows of the proposal (2, 3 and 4) into the PR block "Decisions to check"; verify in the PR description

## Workflow follow-up

- Code review gate.
- Archive in the same PR: the Purpose of `notifications` still fits; extend it with the homework and answer events.
- Mark the PR ready for the final code owner review.
