# Tasks

## 1. Failing tests

One test per new scenario; update existing tests only as design D8 says. Preconditions (limit, counter) are set directly in the database, not through stubbed endpoints (constitution §2), so each test fails at its THEN.

- [ ] 1.1 Add `V49__item_attempts.sql` (design D1), `STUB` handlers (501) for `PUT` and `DELETE .../attempts`, and test helpers that set a limit and a counter; verify the test sources compile
- [ ] 1.2 Items: `items/R12-S1`..`R12-S8`; add `maxAttempts` to the sets for `items/R1-S1`, `R3-S1`, `R4-S1`, `R6-S1`, `R8-S1`, `R10-S1`, `R13-S1` and the admin content test
- [ ] 1.3 Lesson, preview, copies: `student-content/R3-S9`, `content-copy/R1-S9`, `content-sharing/R7-S12`; add `maxAttempts` to the student sets (`student-content/R3-S1`, the share preview expectation, `item-wordlist/R2-S1`, `item-audio/R1-S8`, `item-image/R1-S8`, `item-label-pictures/R1-S10`)
- [ ] 1.4 Answers: `answers/R19-S1`..`R19-S14`, `R20-S1`..`R20-S4`; add `attempts` and `maxAttempts` to the entry sets (`answers/R8-S1`, `R9-S1`, `homework/R7-S1`)
- [ ] 1.5 Homework: `homework/R4-S8`; change the tests of `homework/R4-S2` and `R4-S3` as their scenarios say
- [ ] 1.6 Constraint tests with no scenario id: `items.max_attempts` refuses 0 and 11 and accepts null, 1 and 10; `answers.attempts` refuses 0 and defaults to 1
- [ ] 1.7 Run the new tests and `scripts/check-scenario-coverage.sh`; record that each fails at its THEN (list any that already pass, and why), and write `.agents/reports/item-attempts/stubs.md`

## 2. Engineer approves tests in the PR

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP (under the run's delegation: the main agent)

## 3. Item side (backend)

- [ ] 3.1 `maxAttempts` in the item record, teacher response and column lists, `copyForLesson` included (design D2); verified by the `items` R1, R3, R4, R6, R8, R10, R13 scenarios of 1.2, `content-copy/R1-S9`, `content-sharing/R7-S12`
- [ ] 3.2 Replace the stubs with the request record, the setter and its log line (design D2); verified by `items/R12-S1`..`R12-S8`
- [ ] 3.3 Lesson read, share preview and homework item (design D5); verified by the scenarios of 1.3 and `homework/R4-S2`, `R4-S3`

## 4. Answers side (backend)

- [ ] 4.1 Counter, redo read and refusal in the upsert (design D3); verified by `answers/R19-S1`..`R19-S14`
- [ ] 4.2 Reveal and the entry properties (design D4); verified by `answers/R20-S1`..`R20-S4`, `answers/R8-S1`, `R9-S1`, `homework/R4-S8`, `R7-S1`
- [ ] 4.3 Mutation checks, each alone, must fail the named test at its THEN, then reverted and never committed; record command and failure
  - the upsert condition replaced by a read before the upsert: `answers/R19-S9`, `R19-S11`
  - the setter without `lockItem`: `answers/R19-S10`
  - `return` without the assignment `FOR UPDATE`: `answers/R19-S12`
  - the active-teacher lock of the setter replaced by a plain read: `items/R12-S7`
  - no redo exemption: `answers/R19-S7`
  - `marks` not hidden: `answers/R20-S1`
  - the reveal ignores `correct` (hidden whenever `attempts` < limit): `answers/R20-S2`
  - `copyForLesson` without `max_attempts`: `content-copy/R1-S9`

## 5. Verification

- [ ] 5.1 `git fetch`; check that `V49` is newer than every migration on `origin/main` (`scripts/check-migration-order.sh`), else renumber; run the full backend suite, `spotlessCheck` and `scripts/check-scenario-coverage.sh`; all pass

## Workflow follow-up

- [ ] Code review gate, archive in the same PR, mark the PR ready for the final code owner review
