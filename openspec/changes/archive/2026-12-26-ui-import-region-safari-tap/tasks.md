# Tasks

Frontend-only: no backend, no "Failing tests" section and no tests gate (`openspec/workflow.md`).

## 1. Frontend: a tap is left to the browser

- [x] 1.1 Add Vitest cases to `frontend/src/ui/RegionSelect.test.tsx`, titles starting `[web-import/R4-S9]`, for `touch`, `pen` and `mouse`: the return value of `fireEvent.pointerDown`, and the event sequence for two points: `pointerDown`, `pointerUp`, `mouseDown`, `mouseUp`, `click` for `touch` and `pen`; `pointerDown`, `pointerUp`, `click` for `mouse` (a canceled `pointerdown` suppresses the compatibility mouse events). Leave the existing tests and helpers unchanged. Verify with `scripts/frontend-files test`, and prove each case able to fail with its named break, then restore:

  | Case | Expect | Break that fails it |
  |---|---|---|
  | `touch`, `pen`: `pointerDown` | returns `true` (not canceled) | the old code (shown failing before 1.2) |
  | `mouse`: `pointerDown` | returns `false` (canceled) | drop the `preventDefault` for the mouse |
  | `touch`, `pen`: sequence at two points | the changes are exactly `[null, region]`, with one corner mark after the first point | also set the corner on `mousedown` |
  | `mouse`: sequence at two points | the same | also set the corner in `onPointerUp` when the press did not move |
  | each type: after the sequence | focus is on the surface | drop the `focus()` call |

- [x] 1.2 In `onPointerDown` of `frontend/src/ui/RegionSelect.tsx` call `preventDefault()` only when `event.pointerType === 'mouse'`, with a short comment on why (a canceled tap sends no `click` in some WebKit). Verify: the 1.1 cases and the rest of the file pass, and `scripts/frontend-files check` and `format` pass on both files.

## 2. Verification

- [x] 2.1 Run `scripts/full-build` once, in the background, before the code gate request. Verify: it is green, the scenario coverage check included. Result on 637617a8b: the scenario coverage check and every other group passed; Vitest had 1 failure of 8350, `items/voice-recording/Review.test.tsx` R3-S2, outside this change, green when run alone and recorded on #1144. The build was not run again; `ci-ok` on the head is the proof.

## Workflow follow-up

- [x] Code review gate.
- [x] Archive in the same PR.
- [ ] Mark the PR ready for the final code owner review: `scripts/flow/pr-ready` runs right after the push of the commit that holds this line, so it stays open here.
- No e2e run task: the e2e proof is the next `main` run.
