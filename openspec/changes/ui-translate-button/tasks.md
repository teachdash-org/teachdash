# Tasks

Frontend only: no "Failing tests" section and no test review (D30). Each group lands its own tests, with "[<scenario ID>]" at the start of the test title (IDs below are `web-translate/` unless named). Read design.md before the first group. A slice runs only its own Vitest files and `scripts/frontend-files <check|format|test|late> <file>...`; every new or changed Vitest test is proven able to fail, with the break and the failure in the report. No e2e run.

## 1. "Before" shots

- [x] 1.1 Before any production-code change, take the "before" shots of design "Shot list" (S1, S2, S3, S6, S8, S9) by `.agents/zshots.md` (D11); proven by the files existing locally and listed in the report.

## 2. Placement of the button

- [x] 2.1 `ui/translatePlacement.ts`: the button's own placement (above, below, inside the window from 64rem; docked and above the words below it; counting bars), the popover's rule unchanged (design decisions 1 to 3); `ui/TranslateButton.module.css` for the docked box. Vitest in `ui/translatePlacement.test.ts`, changing the older cases of design decision 10: R1-S22, R1-S28, R4-S2 (bars below 64rem, a bar that does not fit above does not count).
- [x] 2.2 `ui/translateAnchor.ts` (`ui/TranslateButton.tsx` not needed: the button calls the watcher as before): the fields of a line in the bounds of button and popover, and the `MutationObserver` on the root's `style` (design decisions 4 and 5). Vitest in `ui/TranslatePanel.test.tsx` or beside the anchor: R1-S28 (words out of the window, docked box of a real control), R1-S29 (the button, and the open popover at 1280), R1-S30 (input, select, gap button; our own button not counted), R4-S1 (popover below the words with the button above them).
- [x] 2.3 The homework-bar flip test of R1-S22 and the test of `web-live-lesson/R4-S21` move their words so that they fail when the bar is taken away (design decision 9); proven by running each with the bar removed and naming the failure in the report (D24).

## 3. Escape, close and Tab

- [x] 3.1 `ui/TranslateControl.tsx`, `ui/TranslatePanel.tsx`, `ui/useTranslateSelection.ts`: Escape and close remove panel and button, set `dismissed` only for a selection that still reads as the capture, focus the item; Tab out keeps its own path (design decisions 6 and 7). Vitest: R4-S4 (three runs; the test sets the same range again within the settle delay, settles, and sees no button: it fails with no `dismissed`), R4-S5 (with the collapsed-selection run and Tab out with the button gone), R4-S13 (the word is selected again within the settle delay; break to name: `dismissed` set unconditionally, the test must fail), R4-S8 (with the case of the button gone); R4-S7 still passes.
- [x] 3.2 Check that the tests of R2-S10 and R3-S7 do not reuse the button on the same words after close, and fix them if they do; proven by the two tests passing and the finding named in the report (D30).
- [x] 3.3 `onTab` also proceeds from a `tabindex="-1"` element of the marked text (design decision 8). Vitest: R4-S3 (formula), R4-S12 (a focused `tabindex="-1"` element outside the marked text keeps Tab native: it fails when `onTab` proceeds from any `tabindex="-1"`; a link and a field stay native).

## 4. E2E specs, shots and report

- [x] 4.1 Search `frontend/e2e` and `frontend/src` for older tests and texts of the old place and focus (grep `selectionTranslate`), and update `frontend/e2e/translate.spec.ts` for all 3 projects: R1-S22, R1-S28 (the phone half of the old R1-S22, with a wrapped-hint case at 320 CSS px that first asserts the wrap, then that the box and the button end at the inline end), R4-S2 (the word at a line start), R4-S4 (the same range set again, then no button after the settle delay), and R4-S1 and R4-S3 where their assertions no longer hold; no assertion that the popover is always below the words (R4-S1). Proven by `scripts/frontend-files check` and `format`, and by reading each test once more: it waits for the state it reads and depends on no font or macOS focus. Not run.
- [x] 4.2 Compare the scenarios with what was built; every spec correction goes in one commit before the code review. No correction needed: the scenarios match what is built.
- [ ] 4.3 `scripts/full-build` once before the code gate request (with `scripts/check-scenario-coverage.sh`), by the main agent.
- [ ] 4.4 The "after" shots of design "Shot list" by `.agents/zshots.md`, after the stack build succeeded.
- [ ] 4.5 The "Live check" block from design "Live-check items" (L1-L10); the "Decisions to check" block with the changed older tests (design decision 10), the points of D22, D27 and D29, what a screen reader says under "Not checked", and any `design-code.md` text as a proposal (D10).

## Workflow follow-up

- Reviews: the slice reviews, the whole-PR review (`code-gate-reviewer`) and the visual review of the shots; code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
