# Tasks

## 1. Frontend: Enter on a closed select

- [x] 1.1 Add the `keypress` handler and its comment to the `<select>` of `ui/Select.tsx` (design.md). Test in `ui/Select.test.tsx`, a select inside a form: `keyDown` of Enter is not prevented, `keyPress` of Enter (`charCode: 13`) is prevented, `keyPress` of another key is not; and a select with no form around it: `keyPress` of Enter is prevented there too (D8). Verified by: both cases pass, and fail with the handler removed (the break and the failure are in the report).
- [x] 1.2 Test in `items/labelPictures/AnswerPage.test.tsx`, titled with `[web-item-label-pictures/R5-S10]`. Verified by: it passes, and fails with the handler of `ui/Select` removed (the break and the failure are in the report).
- [x] 1.3 Remove the `onKeyPress` handler and its comment from `ui/ItemSettingsForm.tsx`. Verified by: the existing `[web-content-items/R29-S3]` test in `LessonPageSettings.test.tsx` passes unchanged.
- [x] 1.4 Search `frontend/e2e` and `frontend/src` for older tests and texts that expect a submit or an opened list from Enter on a `ui/Select`. No existing test changes; the two stale e2e comments stay unless their lines are touched anyway (D12). Verified by: the result of the search is in the report.
- [x] 1.5 Run `scripts/frontend-files check` and `scripts/frontend-files format` on the changed files. Verified by: both are clean.

## 2. Gate preparation

- [x] 2.1 Record in the PR the final screenshot set: "no screenshots: no markup, CSS, copy or token change". Verified by: the line is in the PR.
- [x] 2.2 Run `scripts/full-build`, with the scenario coverage check, before the code gate request. Result on a8930c9a3: not green. Backend, checks, scenario coverage and bridge ok; one Vitest test failed, "A blank name and a missing language are shown together" in `ProfilePage.test.tsx`, which this change does not edit. That file alone passed (67 tests) and `ci-ok` was green on the same commit. No fix and no second local build (D15, decided by the main agent on the engineer's delegation, engineer must look).

## Workflow follow-up

- Code review gate.
- Archive in the same PR (sync the `web-item-label-pictures` spec).
- Mark the PR ready for the final code owner review.
