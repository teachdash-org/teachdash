# Tasks

## 1. Failing tests

No stub and no migration: the endpoints exist, so each test fails at its THEN. Change existing tests only as design D3 says.

- [ ] 1.1 Add `createdAt` to `STUDENT_LIST_KEYS` and `STUDENT_READ_KEYS` in `StudentHomeworkApiTest` (design D3)
- [ ] 1.2 Add the `createdAt` value assertions to the tests of `homework/R4-S1` and `R4-S2` in `StudentHomeworkReadApiTest`
- [ ] 1.3 Add the test of `homework/R4-S9`
- [ ] 1.4 Run the backend tests of design D3 and `scripts/check-scenario-coverage.sh`; record that `R4-S1`, `R4-S2` and `R4-S9` fail at their THEN, and that the other failures (`AnswerAttemptsTest`, `AnswerRevealTest` and the homework tests of design D3) come only from the key sets

## 2. Engineer approves tests in the PR

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP (under the run's delegation: the main agent)

## 3. Student reads (backend)

- [ ] 3.1 Add `createdAt` to the two selects, `StudentHomeworkSummary`, `StudentHomeworkHead`, `StudentHomeworkListEntry`, `StudentHomeworkResponse` and the mappings of `StudentHomeworkController` (design D1); verified by `homework/R4-S1`, `R4-S2`, `R4-S9` and the tests of design D3 green again

## 4. Full suite

- [ ] 4.1 Run the full backend suite, `spotlessCheck` and `scripts/check-scenario-coverage.sh`; all pass

## Workflow follow-up

- [ ] Code review gate
- [ ] Archive the change in the same PR
- [ ] Mark the PR ready for the final code owner review
