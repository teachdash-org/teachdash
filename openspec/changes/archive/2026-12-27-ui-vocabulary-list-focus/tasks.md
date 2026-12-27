# Tasks

## 1. Focus after a removed row (frontend)

- [x] 1.1 In `frontend/src/pages/VocabularyPage.test.tsx` add the tests "[web-vocabulary/R3-S18]" for each run of the scenario. The "Clear search" run is its own test. In the moved-focus run the focus is on a row button when the list request is sent (Back), moves to the link after that, and then the answer without that row is released. Verify before 1.3: every run but the moved-focus one, "Clear search" included, fails with the focus on `<body>`; the moved-focus run is proven after 1.3 by breaking the code: call `holdRowFocus()` when `load` sends the request, before the `await`, and not at the answer.
- [x] 1.2 In the same file add a test "[web-vocabulary/R1-S18]" for the new AND line: the first load fails, "Try again" is pressed and held, the view changes, both loads fail, the new "Try again" has focus; a second run with the focus moved meanwhile. The code exists, so verify by breaking it: without the `focusRetry` assignment the first run fails, without the body check in its effect the second fails.
- [x] 1.3 In `frontend/src/pages/useVocabularyList.ts` change `holdRowFocus` and the comments as design.md says. Verify: the tests of 1.1 pass.
- [x] 1.4 In `frontend/src/pages/TeacherVocabularyPage.test.tsx` add one test "[web-vocabulary/R3-S18]" (the issue's steps). Verify by restoring the old condition: it fails.
- [x] 1.5 In `frontend/e2e/vocabulary.spec.ts` add one test "[web-vocabulary/R3-S18]" for the issue's steps, with a held `q=` request: it waits for the request, for the dialog to be hidden and for "Edit" to be focused before it releases the answer, then for the row to be gone and the search field focused. All 3 projects. Written and not run; verify by reading it again and by the type check and lint of `scripts/frontend-files check`.
- [x] 1.6 Search `frontend/e2e` and `frontend/src` for tests and texts that expect the old behaviour (focus on `<body>` or unmoved after a row goes) and update them. Verify: `scripts/frontend-files test`, `check` and `format` on the changed files and the two page test files are green. The report names the break and the failure of each new test.
- [x] 1.7 (D16) Add `loadError` to the dependencies of the held-row layout effect in `useVocabularyList.ts`, with a test "[web-vocabulary/R3-S18]" for a failed re-read of the same view under a no-match text. Verify: the test is red before the fix and with the dependency removed (focus on `<body>`); the two page test files and the import list tests are green.

## Workflow follow-up

- `scripts/full-build` once, then the code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
