# Keep the focus when an answer removes the focused row of the dictionary

## Why

On the dictionary, when an answer removes the row that holds the focus, the focus falls to `<body>`, against `web-vocabulary` R3 and R5 ("Focus SHALL never fall to the body"). The focus hand-over to a new "Try again" also has no test (#1081).

## Clarifications

Unattended run. The sources are `.agents/reports/ui-vocabulary-list-focus/clarify.md` (D1 to D16) and `frontend-researcher-1.md`. Every item below is decided by the main agent on the engineer's delegation.

- **D1** When an answer removes the row that holds the focus, the focus goes to the search field, on the student and the teacher page, whatever made the row go (dialog, pending read, Back or Forward, re-read after a write). The change is the condition in `holdRowFocus` of `useVocabularyList.ts`.
- **D2** A failed view change: the search field too, as the issue names it.
- **D3** Plain `focus()`, so that the focused field is in view.
- **D4** A focus the user moved elsewhere meanwhile is never taken away; this has a test.
- **D5** Spec home: a new `web-vocabulary/R3-S18` and one AND line on R1-S18 for the retry. Compare the free number with main at the start.
- **D6** `UI design: none`: nothing visible changes, no shots.
- **D7** Live-check item: on a phone the search field may open the keyboard after "Cancel".
- **D8** The overlap with the open draft PR #1324 in `holdRowFocus` and its resolution are written into `design.md`; this change stays the minimal edit. PR block "Decisions to check", Routine.
- **D9** Spec deltas: `web-vocabulary` MODIFIED R1 (one AND line in R1-S18) and MODIFIED R3 (new R3-S18). No ADDED requirement, no R5 scenario: R5 says "as in R3". R3-S18 covers the issue's steps, a run with no dialog (Back or Forward), a failed view change, and a focus the student moved elsewhere.
- **D10** Tests: Vitest in `VocabularyPage.test.tsx` for each run of R3-S18 and for the AND line of R1-S18; one test tagged R3-S18 in `TeacherVocabularyPage.test.tsx`; one e2e in `frontend/e2e/vocabulary.spec.ts` for the issue's steps, written and not run, for all 3 projects. Each new or changed Vitest test is proven able to fail.
- **D11** Frontend-only change: no tests gate; the gates are spec, code, archived.
- **D12** The break that proves the moved-focus run is: call `holdRowFocus()` when `load` sends the request, before the `await`, and not at the answer. So that it fails, the test has the focus on a row control when the request is sent, moves the focus after that, and then releases an answer without that row.
- **D13** `design.md` says both cases of the overlap with #1324: a git conflict when #1324 merges after this edit, and #1324 already on the base when task 1.3 is written. In both the condition is the resolved form of D8, so that the Students page keeps its own rule.
- **D14** The rule also covers "Clear search": an answer to Back or Forward that replaces the no-match text while "Clear search" has the focus moves it to the search field. R3-S18, "What Changes" and task 1.1 have it, with its own Vitest run, proven able to fail.
- **D15** In R3-S18 the moved-focus run follows the Back run and not the issue's steps: only there a row control has the focus when the request is sent, so the break of D12 can fail. R3-S18 has a fifth run (the re-read after a delete), the new line of R1-S18 says "unless the student moved it meanwhile", and D3 is in `design.md` only.
- **D16** A failed re-read of the same view, which takes "Clear search" away, moves the focus to the search field: `loadError` joins the dependencies of the held-row effect. R3-S18 names the case; one Vitest run, red before the fix.

## Research

One angle, run by the main agent (unattended run). `frontend-researcher-1`: the hook already rescues a held row for the import list only; dropping that restriction fixes both dictionary pages with no visible change. Not run in a browser: the bug is confirmed by reading the code.

## What Changes

- On the student's and the teacher's dictionary, an answer that removes the focused row moves the focus to the search field.
- So does an answer to Back or Forward that replaces the no-match text while "Clear search" has the focus.
- So does a failed re-read of the same view that takes "Clear search" away.
- A focus the user moved elsewhere stays.
- The existing hand-over to a new "Try again" is stated in R1-S18 and gets a test.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-vocabulary`: R3 gets the scenario R3-S18; R1-S18 gets one AND line. No requirement text changes.

## Impact

Frontend only: `frontend/src/pages/useVocabularyList.ts`, the tests of the two vocabulary pages and `frontend/e2e/vocabulary.spec.ts`. No backend, API, migration, string or dependency change.

## Out of scope

- The import list and other lists (students page, admin lists).
- "Try again" as the target after a failed view change.
- The focus rules of a delete, a closed dialog and the pager.
- The new look of the dictionary (#1286).
