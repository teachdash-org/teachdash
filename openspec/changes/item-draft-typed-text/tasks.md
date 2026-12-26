# Tasks

Frontend-only change: no "Failing tests" section and no test review task. No e2e spec changes and no e2e run.

## 1. Keep the typed change (one slice, `frontend-implementer`; design.md "Decisions")

- [ ] 1.1 `frontend/src/pages/useItemDraft.test.tsx`: add the tests T1 to T6 below. Each takes the setter from `result.current` before `adopt` or `saved`, and in one `act` makes that call, then the setter, then (for `adopt`) `rerender` to the created id and item: without the new id in the same `act` the render drops the adopted draft. If the nested `rerender` flushes too early, use a harness that holds the id in `useState`. For `saved` the listed item is still the old one when the setter runs. After the `act`, rerender to the answered item and check title, payload, `base.version` and `unsaved`. Verify that each of T1 to T6 fails before 1.2.
  - T1 `[web-content-items/R16-S14]` `adopt` + `setPayload`: the typed payload on the created id, version 1, unsaved. Break: remove the `adoptedFrom` line from `adopt`.
  - T2 `[web-content-items/R16-S14]` payload typed before the Save and changed after it, `adopt` + `setTitle`: both kept. Break: as T1.
  - T3 `[web-content-items/R16-S14]` nothing typed before the Save (nothing stored), `adopt` + setter. Break: as T1.
  - T4 `[web-content-items/R16-S14]` `adopt` + two setters (title, then payload): both kept. Break: `setTitle` builds its state without `adoptedFrom` (no spread of `state`).
  - T5 `[web-content-items/R8-S40]` nothing typed since the Save (an unsaved draft survives today), `saved` + `setPayload`: base version 4, title as answered. Break: remove the version condition from `update()`.
  - T6 `[web-content-items/R8-S40]` the same start, `saved` + `setTitle`: the answered payload is kept. Break: as T5.
- [ ] 1.2 `frontend/src/pages/useItemDraft.ts`: `adoptedFrom` and the two conditions of design.md. Verify with `scripts/frontend-files` (check, format, test) on the two files; the existing test "a setter made for another item changes nothing" stays green.
- [ ] 1.3 Apply each break of 1.1, see the named tests fail for that reason, restore the code; the report names each break and failure.

## Workflow follow-up

- Run `scripts/full-build` once, with the scenario coverage check.
- Put in the PR block "Decisions to check": the second window fixed here (decision 2) and the late callback left outside (decision 6).
- Run the code review gate (`code-gate-reviewer`; no visual-reviewer: no pixel changes).
- Archive the change in the same PR (MODIFIED web-content-items R8 and R16) and verify that R8-S40 and R16-S14 have tests.
- Mark the PR ready for the final code owner review.
