# Tasks

Frontend-only change: no "Failing tests" section and no test review task. No e2e spec changes and no e2e run.

## 1. Keep the typed change (one slice, `frontend-implementer`; design.md "Decisions")

- [x] 1.1 `frontend/src/pages/useItemDraft.test.tsx`: add the tests T1 to T7 below. Each takes the setter from `result.current` before `adopt`, `saved` or `rebase`, and in one `act` makes that call, then the setter, then (for `adopt`) `rerender` to the created id and item: without the new id in the same `act` the render drops the adopted draft. If the nested `rerender` flushes too early, use a harness that holds the id in `useState`. For `saved` and `rebase` the listed item is still the old one when the setter runs. After the `act`, rerender to the answered item and check title, payload, `base.version` and `unsaved`. Verify that each of T1 to T7 fails before 1.2.
  - T1 `[web-content-items/R16-S14]` `adopt` + `setPayload`: the typed payload on the created id, version 1, unsaved. Break: remove the `adoptedFrom` line from `adopt`.
  - T2 `[web-content-items/R16-S14]` payload typed before the Save and changed after it, `adopt` + `setTitle`: both kept. Break: as T1.
  - T3 `[web-content-items/R16-S14]` nothing typed before the Save (nothing stored), `adopt` + setter. Break: as T1.
  - T4 `[web-content-items/R16-S14]` `adopt` + two setters (title, then payload): both kept. Break: `setTitle` builds its state without `adoptedFrom` (no spread of `state`).
  - T5 `[web-content-items/R8-S40]` nothing typed since the Save (an unsaved draft survives today), `saved` + `setPayload`: base version 4, title as answered. Break: remove the version condition from `update()`.
  - T6 `[web-content-items/R8-S40]` the same start, `saved` + `setTitle`: the answered payload is kept. Break: as T5.
  - T7, no scenario ID, "a change typed after a conflict rebase keeps the rebased version": type a change, `rebase` to a listed item with version 4 equal to the typed draft, then a setter while the old item is still listed: `base.version` stays 4. Break: as T5.
  - Page test `[web-content-items/R16-S14]` in `frontend/src/pages/LessonPage.test.tsx`, beside the R16-S12 test: release the held `POST` and fire the input change in the same `act`; check the note, the row and the head, and the body of the next `PATCH`. Verify that it fails before 1.2. Break: as T1. If it cannot be built so that it fails on today's code, report what was tried and leave it out: no vacuous test.
  - Page test `[web-content-items/R8-S40]` in the same file: release the held `PATCH` and fire the input change in the same `act`; check the fields, the note, the head and the row, and the body of the next `PATCH`. Break: as T5.
- [x] 1.2 `frontend/src/pages/useItemDraft.ts`: `adoptedFrom` and the two conditions of design.md. Update the hook's comment (`useItemDraft.ts:13-14`, "a late call made for another item changes nothing"): a `new` setter also writes into the item adopted from `new`. Verify with `scripts/frontend-files` (check, format, test) on the two files and `LessonPage.test.tsx`; the existing test "a setter made for another item changes nothing" stays green.
- [x] 1.3 Apply each break of 1.1, see the named tests fail for that reason, restore the code; the report names each break and failure.

## Workflow follow-up

- Run `scripts/full-build` once, with the scenario coverage check.
- Put in the PR block "Decisions to check": the second window fixed here (decision 2) and the late callback left outside (decision 6: at hook level a `new` setter of an earlier draft now writes into a later adopted item while it stays selected; no path from the page reaches this).
- Run the code review gate (`code-gate-reviewer`; no visual-reviewer: no pixel changes).
- Archive the change in the same PR (MODIFIED web-content-items R8 and R16) and verify that R8-S40 and R16-S14 have tests.
- Mark the PR ready for the final code owner review.
