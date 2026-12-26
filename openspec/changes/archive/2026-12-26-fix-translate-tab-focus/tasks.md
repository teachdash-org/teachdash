# Tasks

Frontend-only: no backend, no "Failing tests" section and no tests gate (`openspec/workflow.md`).

## 1. Frontend: Tab reaches "Translate"

- [x] 1.1 Add Vitest cases to `frontend/src/ui/TranslateProvider.test.tsx`, titles starting `[web-translate/R4-S3]` or `[web-translate/R4-S12]`, rendered in `<main tabIndex={-1}>` with a link before and an input after the item, using `fireEvent.keyDown` on `document.activeElement` (it returns `false` when prevented). Verify with `scripts/frontend-files test`, and prove each case able to fail with its named break, then restore:

  | Case | Expect | Break that fails it |
  |---|---|---|
  | S3: focus on `main`; also on `body` | prevented, button focused with `preventScroll` and `focusVisible` | remove the branch |
  | S3: drag in a test option's label, focus on `main` | same; the button follows the label | remove the branch |
  | S3: `altKey` | prevented, focused | add `!event.altKey` |
  | S12: `shiftKey`, `ctrlKey`, `metaKey`, focus on `main` | not prevented, focus unchanged | drop that modifier test |
  | S12: focus on the link, the input, the option's radio | not prevented, focus unchanged | drop the `contains` test |
  | S12: `button.focus` spied to do nothing, focus on `main` | not prevented | call `preventDefault` always |
  | S12: panel open, focus on `main` | not prevented, focus unchanged | drop the `panel.current` test |
  | S12: `onKeyDown` of `main` prevented the event, focus on `main` | button not focused | drop the `defaultPrevented` test |
  | S12: no selection; after Escape; focus on `main` | not prevented, no error | drop the guard on capture and button (it throws) |
  | S3: focus on a table's scroll region inside the mark that holds the words, a link after it | prevented, button focused | test `contains(capture.mark)` |
  | S3: focus on a link that contains the words | prevented, button focused | test `contains(capture.mark)` |
  | S12: focus on a link inside the mark without the words | not prevented, focus unchanged | drop the `contains` test |
  | S12: the marked element removed, focus on `main` | not prevented, focus unchanged | drop `mark.isConnected` |

- [x] 1.2 Add the Tab branch to `onKeyDown` in `frontend/src/ui/useTranslateSelection.ts` as in design.md, leaving Escape as it is. Verify: the 1.1 cases and the rest of the file pass, and `scripts/frontend-files check` and `format` pass on both files.
- [x] 1.3 In `frontend/e2e/itemWordBoxAnswer.spec.ts` (`textLayout`, #1164) read the child nodes of `:scope > span:not([class])`, keeping the text-node filter; in `frontend/e2e/itemGapFill.spec.ts` use `el.nextSibling!.firstChild!`. Remove or weaken no assertion; do not change `frontend/e2e/translate.spec.ts`. Verify: read both changed specs once more (they wait for the state they read, no macOS font or focus dependence, all 3 projects) and `scripts/frontend-files check` passes on them.

## 2. Verification

- [x] 2.1 Run `scripts/full-build` once, in the background, before the code gate request. Verify: it is green, the scenario coverage check included.

## Workflow follow-up

- Code review gate.
- Archive in the same PR.
- Mark the PR ready for the final code owner review; close #1164 by hand after the merge.
- No e2e run task: the e2e proof is the next `main` run.

- CI of the archived head: the push and `pr-ready` started two runs within a second and GitHub cancelled the newer one, so `gate-check archived` would read the cancelled one (#1168). This note starts one new run.
