# Wait for the item editor in the start-live dialog tests

## Clarifications

Unattended run. Decisions 1, 2, 4 and 5 are "decided by the main agent on the engineer's delegation", decision 3 is decided by the orchestrator in the unattended run; the engineer was not asked.

1. A test gap, not a product bug. `openItem()` waits for the editor region and the "Start live lesson" button, which are both there while the items are still loading; the test then reads a field of a pane that shows "Loading…".
2. `openItem()` gets one more wait, for the title field: `await waitFor(() => expect(titleField()).toBeTruthy())`.
3. The same wait goes into the phone run of web-live-lesson R1-S1 ("There is no button in select mode, on not-found or in the phone editor view"), after its `findByRole('region', ...)`. It opens the page with `openPage('?item=i1')`. It does not fail, but its `findByRole('region', ...)` guarantees neither a loaded head nor a loaded item (a probe saw "Loading…" in the pane), so when the page loads slowly the missing button proves nothing. The other helpers have no gap: every other `openPage()` caller waits for `rowsShown()`, i.e. for a loaded item row, or tests loading, failure or not-found itself; `openDialog`, `ready`, `openRu` and `readyWithHistory` go through `rowsShown()`.
4. No assertion is changed, removed or weakened and no test title changes. A change to existing tests is a run decision and goes to the PR block "Decisions to check".
5. Out of scope: the same class in `LessonPage.test.tsx` (web-content-structure R9-S17, R9-S22; web-content-items R15-S6; web-homework R1-S9, S10, S12): a comment on #1144 with the way to reproduce it is posted.

## Research

No research beyond the diagnosis `.agents/reports/red-main-1193/researcher-1.md`.

## Why

`main` is red (#1193): a test of `frontend/src/pages/StartLiveDialog.test.tsx` reads the item editor before the items have loaded. Seen in `main` run 51899931445, CI runs 51919003082 (PR #1188) and 51914068774 (PR #1195), and a local full build.

## What changes

- One wait for the title field in `openItem()` and one in the phone run of web-live-lesson R1-S1.

## Out of scope

The `LessonPage.test.tsx` tests of Clarifications 5.

## Impact

One Vitest file (`skip_specs: true`). No product code, capability, API, migration or dependency change.
