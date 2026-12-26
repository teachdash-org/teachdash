# Proposal

## Clarifications

All decided by the main agent on the engineer's delegation (issue #1117).

1. Option A of the research: the adopted state remembers the id it was adopted from, and `update()` applies the change to it. The typed change is applied, never dropped.
2. The second window (a saved item, between the 200 of its Save and the render) is the same defect in the same function and is fixed here too: a stored draft whose base version is newer than the listed item wins.
3. Spec: `web-content-items/R16-S14` and `R8-S40` are added to the existing R16 and R8 (MODIFIED copies the whole requirement from main; no existing scenario changes its text or number). 0 ADDED requirements.
4. No pixel changes: "UI design: none", "no screenshots: no pixel changes", no visual-reviewer.
5. Vitest proves it (cases T1 to T6 of the research, each made to fail). No e2e spec changes. Added after the critique, decided by the main agent's orchestrator in the unattended run: a hook test T7 for the `rebase` window and two page tests, for R16-S14 and R8-S40.
6. The late callback of an earlier draft with the id `new` (research, "Risks") stays outside; named in "Decisions to check", no issue. Correction after the critique (main agent's orchestrator, unattended run): at hook level this change widens it. A `new` setter of an earlier draft, called after a later draft was adopted, now writes into the adopted item while it stays selected (before, it changed nothing). No path from the page reaches this.
7. After the code review (finding F2, main agent's orchestrator, unattended run): the wording of R8-S40 is corrected. The item has no title, so the head reads "Theory" and only the row shows "Hello!". The behaviour does not change; R8-S6 on main has the same loose wording and stays as it is.

## Research

One agreed angle (frontend, the item draft hook). Conclusion: the cause in #1117 is true, a setter made before the first Save's `adopt` rendered resolves against the synthetic item `new` and replaces the adopted draft. The same function has a second window after a saved item's 200. About 10 lines in the hook fix both; no pixel changes. The order of events comes from reading the code, not from a run.

## Why

A teacher who goes on typing right as a Save answers can lose everything typed since "Save", with no message, although `web-content-items/R16-S12` says the text is kept. After a saved item's Save the same moment can put old values back into the form and give a false conflict at the next Save.

## What Changes

- A change typed between the answer of a Save and the screen update is applied to the newer draft, after the first Save (201) and after a later Save (200).
- The same version rule also covers a change typed after a 409 rebased the draft and before the list renders.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-items`: R8 gets the scenario R8-S40, R16 gets R16-S14. No requirement text or existing scenario changes.

## Out of scope

- A very late callback of a replaced `new` draft writing into a later, adopted one: possible at hook level only, not from the page (decision 6).
- The attempts and hint settings and the import region draft: the research found no such defect there.
- E2E specs: a browser test cannot hit the window reliably.

## Impact

`frontend/src/pages/useItemDraft.ts`, its test and `frontend/src/pages/LessonPage.test.tsx` (two tests). No API, backend, dependency, migration, copy or style change.
