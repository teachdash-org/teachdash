# Tasks

A frontend change: no "Failing tests" section and no test review task. Every test title starts with `[<scenario ID>]`. No assertion of an existing test is dropped or weakened.

## 1. Frontend: the 404 rule and the dropped course read

- [ ] 1.1 `goneCourse` in `pages/useMoveTarget.ts` treats the current course as the gone page (design decision 1); extend the R17-S19 test in `pages/MoveItem.test.tsx` with runs 7 and 8, and verify they fail without the change and pass with it
- [ ] 1.2 `reload(dropped?)` in `pages/useMatchingCourses.ts` in the order of design decision 2, `classify` passing its `stale`; extend the held-retry R17-S20 test with the late failed course read (both choices), the late list without the chosen course and the late list without the current course; verify the failed-read and missing-chosen-course runs fail without the change, all pass with it, and the lesson copy dialog's tests pass unchanged
- [ ] 1.3 Add the run of a new part chosen while the retry's parts read is held (R17-S20; the lesson needs two candidate parts in the list shown before the move); verify it passes and fails with `drop()` removed from `choosePart`
- [ ] 1.4 Cover runs 9 to 11 of R17-S19: the existing late 200 of a move inside the lesson, plus a late 200 of a move to another lesson from the confirm step and a late 404; verify they pass

## 2. Frontend: the flaky move tests (#969)

- [ ] 2.1 Read the comments on #969 and find why R17-S11, S13 and S23 fail with `expected '?item=i1' to be ''` (the file also alone and repeatedly); record the cause and the evidence in the PR. Then exactly one of: (a) a test that does not wait: fix it here without losing an assertion, and verify the file passes in 10 runs in a row; (b) a small product bug inside the move dialog: return a question with the options to the main agent, no fix yet; (c) any other product bug: an issue or a comment on one. If the cause is not found, record what was tried on #969

## 3. Frontend: checks

- [ ] 3.1 Run `e2e/moveItem.spec.ts` on all 3 projects, unchanged; verify it passes (the full suite is the main agent's)
- [ ] 3.2 Do the live-check items of `design.md`; verify they are recorded in the PR
- [ ] 3.3 Run `scripts/check-scenario-coverage.sh`, `openspec validate ui-move-dialog-followups --strict` and the frontend tests, lint and build; verify all pass

## Workflow follow-up

- Code review gate, with the full 3-project run on GitHub Actions.
- Archive in the same PR.
- Mark the PR ready for the final code owner review.
