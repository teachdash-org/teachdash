# Tasks

## 1. Failing tests

One test per new scenario; update existing tests only as design D8 says. Real types for answerable items. No test that only proves the migration ran. Where a hidden item is a precondition, test setup sets the flag directly in the database, not through the stubbed endpoints (constitution §2).

- [x] 1.1 Add `V44__item_teacher_only.sql` (design D1) and `STUB` handlers (501) for `PUT` and `DELETE .../teacher-only`; verify the backend test sources compile
- [x] 1.2 Items: `items/R8-S1`..`R8-S14`, `items/R9-S1`, `R9-S2`; add `teacherOnly` to the property sets for `items/R1-S1`, `R3-S1`, `R4-S1`, `R6-S1`, `R10-S1` and the admin content test
- [x] 1.3 Lesson, translation, copy: `student-content/R3-S6`, `R3-S7`, `translation/R1-S13`, `content-copy/R1-S7`, `content-sharing/R7-S10`
- [x] 1.4 Answers: `answers/R2-S17`, `R2-S18`, `R8-S17`, `R9-S11`, `R14-S7`, `R15-S13`, `R15-S14`, `R17-S11`, `R18-S9`; update the teacher entry property sets (design D8)
- [x] 1.5 Homework and errors: `homework/R3-S10`, `R4-S6`, `R7-S10`, `api-errors/R2-S8`
- [x] 1.6 Live: `live-lesson/R7-S14`..`R7-S16`, `R12-S10`, `R13-S9`, `R14-S12`
- [x] 1.7 Media and vocabulary: `media-files/R3-S29`..`R3-S31`, `vocabulary/R1-S13`, `R2-S9`, `item-wordlist/R3-S14`
- [x] 1.8 Run the new tests and `scripts/check-scenario-coverage.sh`; record that each fails at its THEN (list any that already pass, such as `media-files/R3-S31`, and why), and write `.agents/reports/item-teacher-only/stubs.md`

## 2. Engineer approves tests in the PR

- [x] 2.1 Engineer approves tests in the PR. HARD STOP (under the run's delegation: the main agent)

## 3. Flag, setter and responses (backend)

- [x] 3.1 Add the column to the item record, responses and column lists, `copyForLesson` included (design D1); verified by `items/R1-S1`, `R3-S1`, `R4-S1`, `R6-S1`, `R10-S1`, `content-sharing/R7-S10`
- [x] 3.2 Replace the stubs with the setter, locks, homework check, focus clear and event (design D2, D4); verified by `items/R8-S1`..`R8-S10`, `R8-S12`..`R8-S14`, `content-copy/R1-S7`
- [x] 3.3 Homework refusal and student homework reads (design D3); verified by `items/R8-S11`, `homework/R3-S10`, `R4-S6`, `api-errors/R2-S8` (the follow part is green after 5.1)

## 4. Student reads and writes (backend)

- [x] 4.1 Lesson read, share preview and translate filters; verified by `student-content/R3-S6`, `R3-S7`, `translation/R1-S13`
- [x] 4.2 Submit (the pre-check stays unfiltered) and restarts (the lesson reset stays unfiltered, design D3); verified by `answers/R2-S17`, `R2-S18`, `R15-S13`, `R15-S14` and the deletions of `live-lesson/R12-S10` (its events are green after 5.1)
- [x] 4.3 Answer reads, progress and `teacherOnly` on the teacher entry; verified by `answers/R8-S17`, `R9-S11`, `R14-S7`, `R17-S11`, `R18-S9`, `homework/R7-S10`
- [x] 4.4 Media and vocabulary filters; verified by `media-files/R3-S29`..`R3-S31`, `vocabulary/R1-S13`, `R2-S9`, `item-wordlist/R3-S14`

## 5. Live (backend)

- [x] 5.1 Follow refusal, drafts (their own filtered query; adjust the `LiveDraftServiceRaceTest` mocks), draft drop and `answer-updated` filter; verified by `live-lesson/R7-S14`..`R7-S16`, `R12-S10`, `R13-S9`, `R14-S12`, `api-errors/R2-S8`
- [x] 5.2 Cross-cutting check; verified by `items/R9-S1`, `R9-S2`
- [x] 5.3 Mutation checks: each mutation below is made alone in the working tree, the named test is run and must fail at its THEN, then the mutation is reverted and never committed. The report gives the command, the failing assertion and a green run after the revert. A mutation that stays green means the test is fixed (a new tests gate request), not the check dropped
  - setter without its teacher and course locks: `items/R8-S11` (both orders)
  - setter without `lockItem`: `answers/R2-S18`
  - submit's flag test moved out of the locking select: `answers/R2-S18`
  - setter without its teacher lock: `answers/R15-S14`
  - setter without its teacher and item locks: `vocabulary/R1-S13`, `item-wordlist/R3-S14`
  - setter without its lesson and item locks: `live-lesson/R7-S16` (both orders)
  - draft re-check without the filter: `live-lesson/R13-S9`; `findItemIdsOfLesson` without the filter: `live-lesson/R14-S12`
  - setter without the active-teacher lock: `items/R8-S12`

## 6. Full suite and archive

- [x] 6.1 `git fetch`; check that `V44` is newer than every migration on `origin/main` (`scripts/check-migration-order.sh`), else renumber; run the full backend suite, `spotlessCheck` and `scripts/check-scenario-coverage.sh`; all pass
- [x] 6.2 Workflow follow-up: code review gate, archive in the same PR, mark the PR ready for the final code owner review
