# An even lesson tree, and a part head that does not push the items down

## Why

In the lesson builder, selecting an item or moving focus into a part shows the part's actions above the rows and pushes them away from under the pointer, and a press can lose its click. The lesson tree beside it is uneven: the count line stands at different distances from the name, the chevron misses the first line of a wrapped name, the current lesson's block has no padding and hover covers the name only. Issue #1049 (it holds #946 and #947 and their comments).

## Clarifications

Unattended run (orchestrator mode).

### Decided by the main agent on the engineer's delegation

- **D1** Part head: "Rename, Up, Down" and "Delete" keep their space reserved while hidden, so revealing them moves no row (a way the issue names; option B of the research). The reveal rule of #118 stays. Not "always shown" (option A, the researcher's recommendation): it reverses a written decision in `design-code.md`. A goes to "Decisions to check" as the alternative the engineer may choose.
- **D2** All four points of the #947 comment are solved by one state, "the pointer is down in the parts list", held until the click; non-primary buttons ignored; release on `pointerup` with no click; `window` listeners removed on unmount; the R9-S40 unit test releases the press; a test for the `pointercancel` release. Hidden actions stay out of the tab order and the accessibility tree. Actions stay reachable by keyboard, on touch and in Russian at 360 px. If reserved space makes the scroll compensation redundant, check first the draft discarded from an earlier part, which moves the chosen row.
- **D3** Tree: part (1) of the research: computed `padding-block` on the lesson link (also closes the comment on #946: on main only `.partLink` has padding), chevron centred on the first line, `--space-adjacent` inside the current lesson's block, guide line ending with the last part, one hover, focus and press row for name and count, one link with the same accessible name. Checked in `en` and `ru`, pane and drawer.
- **D4** One PR, no new token, no new dependency; a taken requirement number means the next free one, logged.

### Decided by the orchestrator on the engineer's delegation

- **D5** Hidden lines are rendered with `visibility: hidden` (not `opacity`, not absent): this keeps their height, also when the line wraps, and takes the buttons out of the tab order, the accessibility tree and pointer presses. Below 64rem nothing changes (always shown).
- **D6** Select mode is unchanged: web-homework R1 says the actions "are not rendered" there, so no line and no reserved space. Entering or leaving Select mode may move rows; it is not selection or focus.
- **D7** The press state. A primary press anywhere in the parts list freezes the reveal: a head shown at the press stays shown and no head is added by the press itself; focus events during the press do not change source F. The press ends at the click (after its handlers), at `pointercancel`, at `contextmenu` (Ctrl+click on macOS, touch long press) or, when `pointerup` brings no click, a short wait after it (500 ms, the hook's existing limit: on touch the browser may send the click well after `pointerup`, so a zero wait would hide the button before its click). At the end F is worked out again from the focused element.
- **D8** After a press the page ignores: a head whose own button holds focus stays shown (F is that part while focus is on one of its action buttons, with or without a ring), so focus does not fall to `<body>`. Where a click gives a button no focus (Safari) the browser itself drops the focus; the head then hides and no row moves.
- **D9** Scroll compensation: removed for reveal and focus changes (nothing changes height any more), kept for choosing a row, because choosing a row in the same commit removes the draft row of an earlier part. A scenario pins this.
- **D10** Delta shape: MODIFIED `web-content-structure` R9 (reveal scenarios, ids kept; new ids from R9-S45); one ADDED requirement for the tree's spacing and rows (R27 is free on main, 31a7b67d0). R11, R19 and R21 are changed only if a sentence there becomes false. No delta to `web-content-items` (open PR #1047 changes it).
- **D11** `.agents/design/` is not edited in this run (it asks for permission). The new text for `design-code.md` goes to the PR block "Decisions to check".

- **D12** Scroll compensation also stays for a press on a head button ("Rename", "Delete", "Up", "Down") that changes the part of the last action, because the status banner above the list may go in the same commit: today's behaviour, the smallest change. Only the measurement on a focus change goes (a phone picker closing on Tab-out is not held by it today, so it goes at every width: D15).
- **D13** The tree's name-and-count row is done in CSS alone: the lesson `li` is a grid, `.row` is `display: contents`, the link spans the name and count rows by `subgrid`, and the count lies over it with `pointer-events: none`. The `div.lesson` wrapper of design.md decision 5 broke 19 unit tests (R9-S8, R17, R21) that the spec keeps unchanged; look and behaviour are the same, `LessonTree.tsx` is unchanged, and it is the easiest to undo. It needs `subgrid` (Chrome 117, Safari 16, Firefox 71) and `:has` (Chrome 105, Safari 15.4, Firefox 121).
- **D14** The clause of R27-S4 "while the parts are loading" has no test: the current lesson's parts are never shown as loading, because the lessons and the parts arrive together. The loading note is the same element and CSS as the "no parts" note, which is tested. The spec text stays (approved). The loading crop of shot 10 is unreachable.
- **D15** Task 1.2 result: in phone Chromium and WebKit the focus measurement did not hold the next control when the picker closes on Tab-out, so it is removed at every width.
- **D16** An existing test helper outside the names in tasks.md changed: `headButton` in `PartDialogs.test.tsx` returns null for a button of a hidden head, because hidden buttons now exist. The R9-S34 to S36 assertions check the same as before.

## Research

One angle: the UI of the lesson tree and the part head (`frontend-researcher`). Conclusion: one change and one PR; the tree needs a constant computed padding and a row-wide hover, ring and press target; the lesson link's `padding-block` is not on main. For the part head it recommended showing the actions always (option A); D1 took the reserved hidden line (option B) instead. No existing token is missing; no change to `web-content-items`. No other angle.

## What Changes

- Part heads keep the space of their hidden action lines, from 64rem. Selecting an item or moving focus moves nothing in the outline.
- A primary press in the parts list holds the shown heads until its click, cancel, context menu or release; a head whose own button has focus stays shown.
- The scroll compensation stays only for choosing a row that removes an earlier part's untouched draft, and for a head button press that may remove the status banner; the measurement on a focus change goes.
- Lesson tree: even name-to-count distance, chevron on the first line, padding inside the current lesson's block, one row for name and count for hover, focus and press.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-structure`: MODIFIED R9 (all 44 scenarios restated; S17, S21, S27, S28, S30, S31, S32, S37, S38, S40, S41 changed; S45 to S50 new); ADDED R27 "The lesson tree's spacing and rows".

R11, R19 and R21 were checked and stay true. `web-content-items` and `web-homework` were checked: nothing there becomes false (the R9 scenarios they cite keep their meaning; select mode still renders no part action).

## Impact

- `frontend/src/ui/useRevealedParts.ts`, `PartOutline.tsx` and `.module.css`, `LessonTree.module.css` (`LessonTree.tsx` is unchanged, D13), `pages/LessonPage.tsx`, and their tests (also the `headButton` helper of `PartDialogs.test.tsx`, D16). No backend, API, migration, dependency, token or copy change.

## Out of Scope

- Always-shown actions or a menu (design.md "Rejected options").
- Select mode, the layout below 64rem, item rows, the student lesson pane.
- Rows moving when a banner appears above the list after an action, or, in Safari, when a mouse press on a head button removes it: not selection or focus, as today.
- Edits under `.agents/design/` (D11).
