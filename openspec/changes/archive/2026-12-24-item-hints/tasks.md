# Tasks

## 1. Failing tests

One test per new scenario; update existing tests only as design D6 says. Where a hint is a precondition, test setup sets it directly in the database, not through the stubbed endpoints (constitution §2), so each test fails at its THEN.

- [x] 1.1 Add `V48__item_hint.sql` (design D1), `STUB` handlers (501) for `PUT` and `DELETE .../hint` and the `ApiTest` helper that sets a hint; verify the backend test sources compile
- [x] 1.2 Items: `items/R13-S1`..`R13-S15`; add `hint` to the property sets for `items/R1-S1`, `R3-S1`, `R4-S1`, `R6-S1`, `R8-S1`, `R10-S1` and the admin content test
- [x] 1.3 Lesson, preview, copies: `student-content/R3-S8`, `content-copy/R1-S8`, `content-sharing/R7-S11`; add `hint` to the student sets for `student-content/R3-S1`, the share preview expectation, `item-wordlist/R2-S1`, `item-audio/R1-S8`, `item-image/R1-S8`, `item-label-pictures/R1-S10`
- [x] 1.4 Homework: `homework/R4-S7`; change the tests of `homework/R4-S2` and `R4-S3` as their scenarios say
- [x] 1.5 `ItemHintConstraintTest` (design D6, no scenario id): the database refuses 501 non-space characters and a text of spaces only, and accepts null and 500 characters. It is green from the migration on
- [x] 1.6 Run the new tests and `scripts/check-scenario-coverage.sh`; record that each fails at its THEN (list any that already pass, and why), and write `.agents/reports/item-hints/stubs.md`

## 2. Engineer approves tests in the PR

- [x] 2.1 Engineer approves tests in the PR. HARD STOP (under the run's delegation: the main agent)

## 3. Setter and teacher responses (backend)

- [x] 3.1 Add `hint` to the item record, the teacher response and the column lists (design D1, D3, `copyForLesson` excepted); verified by `items/R1-S1`, `R3-S1`, `R4-S1`, `R6-S1`, `R8-S1`, `R10-S1` and the admin content test
- [x] 3.2 Replace the stubs with the request record, the setter and its log line (design D1, D2, D5); verified by `items/R13-S1`..`R13-S7`, `R13-S9`..`R13-S13`, `R13-S15` (`R13-S8` is green after 3.1 and 3.2)

## 4. Student reads and copies (backend)

- [x] 4.1 Lesson read and share preview (design D3); verified by `student-content/R3-S1`, `R3-S8`, `item-wordlist/R2-S1`, `item-audio/R1-S8`, `item-image/R1-S8`, `item-label-pictures/R1-S10`, `items/R13-S14` and the share preview tests
- [x] 4.2 Student homework read; verified by `homework/R4-S2`, `R4-S3`, `R4-S7`
- [x] 4.3 `copyForLesson`; verified by `content-copy/R1-S8`, `content-sharing/R7-S11`
- [x] 4.4 Mutation checks: each mutation below is made alone in the working tree, the named test is run and must fail at its THEN, then the mutation is reverted and never committed. The report gives the command, the failing assertion and a green run after the revert. A mutation that stays green means the test is fixed (a new tests gate request), not the check dropped
  - the active-teacher lock of the setter replaced by a plain read: `items/R13-S12`
  - `copyForLesson` without `hint`: `content-copy/R1-S8`, `content-sharing/R7-S11`
  - `hint` null in the lesson projection: `student-content/R3-S8`
  - `hint` null in the homework mapping: `homework/R4-S7`
  - the hint sent for an item of a closed lesson: `homework/R4-S3`
  - setter without the lesson lookup of `lockForWrite`: `items/R13-S9` (an own part and item of another own lesson)
  - setter without the part lookup of `lockForWrite`: `items/R13-S9` (an own part and item of another own lesson under this lesson)
  - the lesson lookup without its `course_id` filter (`PartRepository.lockLesson`): `items/R13-S9` (the course level: the own lesson and part of the second own course under the first one)
  - the UPDATE without its item `id` filter: `items/R13-S1` (the part holds two items)
  - the UPDATE without its `part_id` filter: `items/R13-S9` (an own item under a wrong own part)
  - the UPDATE raises `version`: `items/R13-S1`
  - the UPDATE does not set `updated_at`: `items/R13-S1`
  - `V48` without its check (local test database only): `ItemHintConstraintTest`
  - no mutation, as no request can show it: the course lookup of `lockForWrite` (the lesson lookup already asks for that course and the teacher) and the `teacher_id` filter of the UPDATE (`lockForWrite` refuses a foreign course, lesson or part first; the filter is a second safeguard)

## 5. Full suite and archive

- [x] 5.1 `git fetch`; check that `V48` is newer than every migration on `origin/main` (`scripts/check-migration-order.sh`), else renumber; run the full backend suite, `spotlessCheck` and `scripts/check-scenario-coverage.sh`; all pass
- [x] 5.2 Workflow follow-up: code review gate, archive in the same PR, mark the PR ready for the final code owner review
