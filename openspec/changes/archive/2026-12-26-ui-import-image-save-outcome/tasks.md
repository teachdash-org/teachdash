# Tasks

One slice for one `frontend-implementer`; all paths are under `frontend/src/pages/`.

## 1. A failed image save is said when the import goes

- [x] 1.1 Add the tests to `ImportRegionImageFailures.test.tsx`, each title starting with its
  scenario ID, without changing existing tests: R13-S11 (create 500, create 404, quota and
  refused `rect` in both orders, both answers in ONE `act` with a `setTimeout(0)` between them to
  fix the order; rows for no answer, unreadable and a long caption; at least one row where the
  import answers `processing`; focus on the page heading asserted with `waitForFocus` in both
  orders), R13-S12 (both notes, both orders), R13-S13, R13-S14 (the row of the issue's comment),
  R13-S15 (also the failures shown at the caption, by the image and by the lists), R13-S16
  (`?n=2`: a failure, at least one with `processing`, a note, the draft's "Item saved.", and
  "Image saved." with "Open the item" in the success row).
  Verify: the file runs, and the new rows that describe the bug fail on the unchanged code.
- [x] 1.2 `useRegionImageForm.ts`, `regionMessages.ts`, `ImportRegionImageForm.tsx`: design
  decisions 1-3. Verify: R13-S11 and R13-S12 pass, and R13-S5, S7, S8 and S10 stay green.
- [x] 1.3 `ImportPage.tsx`: `close({ unavailable })` from the `keepSaved` path, and design
  decision 4. Verify: R13-S16 passes, its success row included.
- [x] 1.4 Prove every new test able to fail: the red run of 1.1 for those that fail on main; for
  those green on main (R13-S13, R13-S14, R13-S15) break the code, see the failure for the right
  reason and restore. For the R13-S15 rows of the caption, image and lists the break records
  only non-quiet alerts in `shown`. Verify: the report names the break and the failure per test.
- [x] 1.5 Search `frontend/e2e` and `frontend/src` for older tests and texts of this behaviour
  and update what the change makes wrong; add no e2e scenario and run no e2e. Verify: the report
  says what was searched and found.
- [x] 1.6 Run the changed test files and `scripts/frontend-files <check|format|test|late>` on the
  changed files. Verify: `format`, `check` and `test` exit 0; `late` passes every new test and
  exits 1 only for the 86 older tests of `ImportRegionImageFailures.test.tsx`, which fail the
  same way on `main`.

## 2. Integration

- [x] 2.1 One `scripts/full-build` (main agent, before the first code gate request), with the
  scenario coverage check. Closed by a run decision (D12), not by a green local build: the one run
  at 011f2144b exited 1 on one test outside this change, `StudentsPage.test.tsx` R8-S4; all else,
  the coverage check included, passed. Verify: a green `ci-ok` on the head at the code gate.

## Workflow follow-up

- Code review gate; no screenshots and no visual-reviewer: only an existing message appears in
  its existing place.
- Check the live-check items of design.md.
- Archive in the same PR, updating the Purpose of `web-import` if its scope grew.
- Mark the PR ready for the final code owner review.
