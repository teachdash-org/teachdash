# Design

## Context

- `ui/PartOutline` `PartHead` renders "Delete" and "Rename, Up, Down" only when `revealed`, so revealing them moves every row below. `ui/useRevealedParts` compensates the window scroll for that, and holds one head during a press on its own buttons only.
- `ui/LessonTree` centres the lesson link in a `--row-action-size` box with no `padding-block`, puts the count line outside the link, and gives the current lesson's block no padding.

## Goals / Non-Goals

Goals: nothing in the outline moves on selection or focus; a pointer press is never lost; an even lesson tree with one row for name and count.

Non-goals: Select mode (D6), the layout below 64rem, the reveal rule's sources (except D8), item rows, the student lesson pane, new tokens, dependencies or copy, edits under `.agents/design/` (D11). No Flyway migration, no backend change, no new dependency, no log or metric.

## Decisions

### 1. Hidden action lines keep their space (D1, D5, D6)

- `PartHead` renders `deleteAction` and `actions` whenever it is given them. `revealed={false}` puts `aria-hidden="true"` on both lines, and `PartOutline.module.css` hides them with `.delete[aria-hidden='true'], .actions[aria-hidden='true'] { visibility: hidden }`. `visibility: hidden` keeps the height, also of a wrapped line, and takes the buttons out of the tab order, the accessibility tree and pointer presses. A press on the hidden place lands on the list.
- In Select mode the page passes neither `deleteAction` nor `actions`, so no line and no space exist (web-homework R1-S2).
- Below 64rem `isRevealed` returns true, as today.
- **A hidden button now exists.** `partButtons` in `LessonPage` holds hidden buttons too, and `.focus()` on one does nothing. Every path that focuses a part button (the dialog close, the return after "Up" or "Down") targets the part of the last action, whose head is shown; the implementer keeps it so and the R11 and R12 tests check it.

### 2. One press state (D2, D7, D8)

"The pointer is down in the parts list" replaces the `press` source. A ref holds it (focus events read it synchronously), and state holds the parts shown when it began, so `isRevealed(id)` is "shown now or held".

- **Start:** `pointerdown` on the list with `isPrimary` and `button === 0`. It records every part whose head is shown: each `[data-part-id]` in the list whose action lines carry no `aria-hidden`. This takes in a head shown only because its part is empty, loading or failed, so items that answer between the press and the release do not hide the pressed head (R9-S40). A second finger (`isPrimary` false) and the right and middle buttons start nothing. A later primary press ends a stale one first: one press at a time.
- **While down:** `onFocus` and `onBlur` leave F alone, so the press adds no head (R9-S28) and removes none. A and S may still change.
- **End,** by `window` listeners, matched by `pointerId` for pointer events:
  - `click` (bubble phase, so the page's handlers have run);
  - `pointercancel`;
  - `contextmenu` (Ctrl+click on macOS, touch long press);
  - `pointerup` with no `click` within 500 ms (the hook's existing limit).
- **At the end** the held set is cleared and F is worked out again from `document.activeElement`: its part when it matches `:focus-visible` or sits inside `[data-head-actions]` (D8), else none. `onFocus` uses the same test outside a press.
- **Unmount:** the effect cleanup removes the listeners and clears the timer.

Event order the rule has to survive:

| Case | Order | Effect |
| --- | --- | --- |
| Mouse | `pointerdown`, `mousedown`, focus/blur, `pointerup`, `click` | focus changes are ignored until the click |
| Touch | `pointerdown`, `pointerup`, then `mousedown`, focus, `click` | a zero wait after `pointerup` would hide the button before its click, hence 500 ms |
| Safari | the clicked button takes no focus; the focused element is blurred | the head stays for the press; at the end F is none, so a focus-only head is hidden and nothing moves |
| Disabled button ("Up", "Down") | `pointerdown`, `pointerup`, no `click` | ends by the 500 ms wait |
| Ctrl+click on macOS | `pointerdown`, `contextmenu`, no `click` | ends at `contextmenu` |
| Press the page ignores | as a mouse press; the handler returns early | D8: focus stays on the pressed button, so its head stays |

### 3. Scroll compensation (D9, D12)

- **Goes:** the measurement on a focus change (`onFocus` and `onBlur` holding a position through `change`, and `change`'s `held` argument), and focus and width in the effect's key. No action line changes height, so a reveal has nothing to compensate.
- **Stays, for a head button (D12):** `markAction` still measures the focused element. "Rename", "Delete", "Up" and "Down" also clear the status banner above the list in the same commit, so the pressed button is held in place, as today. The effect is keyed on the selected item id (a new parameter of the hook) and on the action part A, so it runs when A changes; a press on the part that is already A is not held, as today. Where a mouse press gives the button no focus (Safari), no element in the parts is focused and nothing is held, as today.
- **The phone picker.** Below 64rem the picker panel is inline, so closing it on Tab-out moves what follows up. The focus measurement did not hold it (D15): task 1.2 checked the code before this change in phone Chromium and WebKit, Tab from the last picker entry to the next part's "Delete", with `window.scrollBy` real and stubbed; it was never called and the positions were the same. By the code, the picker closes in its blur handler and React commits that update before the focus event of the next control, so the measurement already saw the new position. The measurement is removed at every width and F is not in the effect's key.
- **Stays, for choosing a row:** `holdPosition(row)`, called by `selectItem`. Choosing a row removes an untouched draft of an earlier part in the same commit, which would move the chosen row up by one row (R9-S49). The effect runs once for that change, keeps the 500 ms staleness check, scrolls by the measured shift and drops the anchor.
- Replacing a draft through the picker was not compensated (its entry leaves the page in the same commit) and stays as it is.

### 4. How unit tests see "hidden"

`vite.config.ts` sets no `test.css`, so Vitest does not apply CSS-module styles in jsdom: `visibility: hidden` from a class is invisible to a unit test. The `aria-hidden` attribute of decision 1 closes this:

- Testing Library's role queries leave out `aria-hidden` subtrees, so the existing "no button" assertions keep their meaning.
- A unit test also asserts that the hidden buttons exist (`queryByRole(..., { hidden: true })`) and that the same attribute, which the stylesheet keys on, is set.
- A query with `hidden: true` now finds them: the `headButton` helper of `PartDialogs.test.tsx` returns null for a button of a hidden head, so R9-S34 to S36 check the same as before (D16).
- Tab order, pressability, kept height and position need real CSS and are asserted in Playwright. A jsdom Tab walk (`userEvent.tab`, `querySelectorAll('button')`) does not see hidden-ness and must not be used to assert it.

Rejected: `test.css.include` for the module (a config change whose jsdom effect is unproven); asserting a class name (proves no behaviour); `inert` (ignored by jsdom queries).

### 5. The tree's DOM and CSS (D3, D13)

The markup is unchanged (`LessonTree.tsx` is not edited); `LessonTree.module.css` lays it out:

```
li.item              grid: var(--row-action-size) minmax(0, 1fr)
  div.row            display: contents
    button.chevron   column 1, rows 1-2, at the start
    a.lessonLink     column 2, grid-template-rows: subgrid; rows 1-2 with a count, else row 1
  p.counts           column 2, row 2, over the link; only with both counts
  div.parts          all columns, row 3
```

- The link spans the name's and the count's rows (`.row:has(+ .counts) > .lessonLink`). `.counts` lies over it with `pointer-events: none`, so a press on name or count follows the link, and hover, focus and press take one box. The chevron and the part links are outside that box.
- `.lessonLink` gets `padding-block: max(var(--space-adjacent), calc((var(--row-action-size) - var(--text-base) * var(--line-height)) / 2))` and keeps its minimum height. A one-line link without a count stays `--row-action-size` high, and the name's first line is centred on the chevron.
- `.counts` takes the same value as its `padding-block-start`, so the gap from name to count is the same for any number of lines. Its `padding-inline` is `--space-adjacent` on both sides and it keeps its bottom padding.
- `.current` gets `padding-block: var(--space-adjacent)`. The guide line is the border of `.parts`, so it ends with the last part, above that padding.
- `.counts + .parts` keeps matching and keeps its `margin-block-start: var(--space-inline)`.
- Hover: `.lessonLink:hover` stays in the shared rule (`--color-surface-sunken`, under `@media (hover: hover)`); the link is the whole box.
- Focus: the link's own `:focus-visible` outline, inset by `calc(-1 * var(--border-width-strong))`, goes round name and count. No `outline: none`.
- Browser needs: `subgrid` (Chrome 117, Safari 16, Firefox 71) and `:has` (Chrome 105, Safari 15.4, Firefox 121).

Rejected: a `div.lesson` wrapper around link and count, with the link's `::after` covering both, a class on `.parts` in place of `.counts + .parts` and the ring drawn on `::after`. It changes the lesson's markup and broke 19 unit tests (R9-S8, R17, R21) that stay unchanged; look and behaviour are the same, and the CSS-only layout is easier to undo.

## Rejected options for the part head

- **A, always shown** (the researcher's recommendation): no reveal rule and no hook, the smallest code. Rejected by D1: it reverses the written reveal rule of `design-code.md`. To switch later: always pass `revealed`, delete the hook's sources and press state (compensation for R9-S49 and for head button presses, D12, stays), drop R9-S17 to S29 and S47 and S48 or rewrite them, and change the Builder paragraph. The layout is already the same, so nothing moves on the switch.
- **C, actions on the name line:** four Russian words are about 380px (estimate) against 336px at 360 CSS px; icons would break "words only".
- **D, a menu:** needs a disabled menu item, a "below" placement and a trigger design, breaks "words only", adds a press per move and rewrites the focus scenarios of R9 and R11. Hardest to undo.

## Risks / Trade-offs

- A mouse user sees a blank gap under each unrevealed part name: accepted with D1.
- Safari drops focus to the page on an ignored press (D8). This is the browser's click behaviour and is unchanged by this change; R9-S47 records it.
- A press whose `pointerup` never reaches the window stays held until the next primary press.
- The tree row needs `subgrid` and `:has` (decision 5, D13); a browser below those versions lays the row out wrongly. Playwright runs the tree in Chromium only, so Safari and Firefox are a live check.
- A long MODIFIED R9 can lose a scenario at archive: all 44 ids are restated and six are new.
- With a mouse in Safari, a press on a head button that removes the status banner moves the rows up by the banner's height: nothing is focused, so nothing is held (D12), as today.
- The titles of R9-S30, S31 and S38 still speak of lines that go or appear and of a clamped compensation, while their Then clauses say nothing moves. OpenSpec refuses a new title inside MODIFIED: `validate --strict` and `archive` fail with `MODIFIED "R9 The lesson page and the lesson tree" omits scenario(s) the current spec still has`, and `archive` with `current spec contains scenario(s) not present in the modified block`. An earlier change (`2026-12-23-ui-item-free-text-answer`) retitled scenarios in `openspec/specs/` after the sync; that is not part of this change.

## Open Questions

None. The `design-code.md` text below waits for the engineer (D11).

## UI design

### Screens touched

The teacher's lesson page (`/teacher/courses/:id/lessons/:lessonId`): the builder outline's part heads, and the lesson tree in place and in the drawer.

### Layout (desktop and 360 px)

- Part head, every width: name line with "Delete" at the right on the baseline; second line "Rename", "Up", "Down", `--space-adjacent` apart. From 64rem both lines keep their space when hidden. At 360 px nothing changes: always shown.
- Tree (64rem and wider only): row = chevron and a column of name and count. No tree at 360 px.

```
Dialogues  2 items                        [      ]   <- hidden "Delete", space kept
                                                     <- hidden "Rename Up Down"
| Theory  Hello ...                              |
```

### States per screen

- Part head: revealed (both lines visible); not revealed (name and count, two blank places); "Up" disabled on the first part, "Down" on the last; empty, loading and failed parts always revealed; Select mode: no lines.
- Tree row: default, hover, keyboard focus, current; with or without a count line. Loading, error and empty parts as today.
- No new error, success or busy state.

### Copy

No new or changed string. Existing keys: `parts.delete.action`, `parts.rename.action`, `parts.move.up`, `parts.move.down`, `tree.partCount`, `items.count`.

### A11y

- Tab order of a revealed head: Delete, Rename, Up, Down, rows, "Add item". Hidden buttons are skipped and are not in the accessibility tree. Accessible names are unchanged.
- Tree: one link per lesson row, named by the lesson title; the count stays plain text after it; `aria-current` and `aria-expanded` unchanged.

### Components and tokens

Reused: `ui/PartOutline`, `ui/LessonTree`, `ui/useRevealedParts`, `Button` muted. Tokens: `--space-adjacent`, `--space-inline`, `--row-action-size`, `--radius`, `--color-surface-sunken`, `--color-focus-ring`, `--border-width-strong`. No new token, component or icon.

### Visual plan

Lesson page, lesson tree (pane from 80rem, drawer 64-80rem; absent below)

- Hierarchy: current lesson (white tab, 600) first; lesson names; counts and parts muted `--text-small`.
- Layout: row = chevron (`--row-action-size`) + column {link, count}; count starts where the name starts.
- Link padding-block `max(var(--space-adjacent), calc((var(--row-action-size) - var(--text-base) * var(--line-height)) / 2))`, the same above the count; count keeps `padding-block-end: var(--space-adjacent)`; current block `padding-block: var(--space-adjacent)`.
- Guide line ends at the last part; the block's padding sits below it. Gap `--space-inline` between count and part list stays.
- States: hover `--color-surface-sunken` over name and count (hover devices only), radius `--radius`; focus ring inset over the same box; chevron keeps its own hover and ring. No count: the row is the name alone. Loading, error, empty unchanged.
- Tokens: none new. Density: rows unchanged for one line; wrapped names gain about 9px (mouse).

Lesson page, part head (builder outline)

- Hierarchy: part name (600) and count; actions muted words, tertiary.
- Layout: name line with "Delete" at the right on the baseline; second line "Rename, Up, Down", `--space-adjacent` apart; `.startEdge` unchanged. Same space at every width and in every reveal state; Russian wraps if needed.
- States: revealed: both lines visible, "Up" disabled on the first part, "Down" on the last. Not revealed (from 64rem): the same space, nothing visible. Select mode: no lines. Empty, loading, failed: revealed, as today.
- A11y: tab order Delete, Rename, Up, Down, rows, "Add item" when revealed; hidden buttons are skipped; accessible names unchanged.
- Tokens and components: existing `Button` muted; none new. Density: every non-empty, unrevealed head is taller by the two lines' height than today.
- Reveal and hide are instant, with no animation.

### Live-check items

- `/teacher/courses/:id/lessons/:lessonId`, teacher, `ru`, 1024px, drawer open, wrapped Cyrillic lesson and part names: drawer is not in the 1280 shots.
- Same route, teacher, `ru`, 1280px: tree with long names, count wraps under the name; other locale, not shot.
- Same route, teacher, `ru` and `en`, 360px: part head actions wrap without horizontal scroll; phone width, not shot (unchanged behaviour).
- Same route, 1280px with a touch pointer or emulation: 44px chevron against the first line, name-to-count gap; not the shot pointer.
- Same route, forced colours, focus on a lesson row: ring visible around name and count.
- Same route, teacher, `en`, 1280px, macOS Safari and Firefox, a lesson row with a count: hover fills name and count as one box, the keyboard focus ring goes round both, and a click on the count opens the lesson; Playwright runs the tree in Chromium only.
- Same route, teacher, `en`, 1280px, macOS Safari and Firefox, a part head shown only by keyboard focus (Tab into its first row; Safari needs Option+Tab unless Tab highlights every item): press "Rename" (the dialog opens, the head stays while the button is down), then from the same state press a row below (it is selected and nothing moves): Playwright runs neither desktop browser.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- design-code.md#Components/Tree (lesson tree): "Lesson row: a chevron button ... and the lesson name ...; a muted state or count on its own line under the name. The current lesson is an expanded white tab (surface fill, `--radius`), its name 600."
- same: "Parts: a list indented by `--tree-indent` with a `--border-width` guide line in `--color-tree-guide` on its left; part names start where the lesson name starts; part rows are `--row-action-size` high".
- design-code.md#States: "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset` ... `outline: none` is never used." Tree lesson names are inset "by `calc(-1 * var(--border-width-strong))`".
- same: "the current item shows the outline around its icon instead ... and its own outline is transparent (forced-colors mode draws it)".
- same: "Hover: one step. ... Secondary, quiet and row-action controls take the `--color-surface-sunken` fill (links and text controls on a tinted pane too). ... Hover is applied only under `@media (hover: hover)`".
- design-code.md#Space and shape: "Parents lay children out with `gap`; components do not carry outer margins."
- design-code.md#Tokens/Controls and icons: "`--row-action-size` | `var(--control-height)`; `2rem` where `pointer: fine` | row icon buttons, tree chevrons, tree part rows".
- design-code.md#Tokens/Space (named by role): "`--space-adjacent` `0.25rem` parts of one thing"; "`--space-inline` `0.5rem` siblings on one line".
- design-code.md#Buttons, icons and tooltips/Button roles: "Edit actions on part and item heads (Rename, Up, Down, Delete) are words only, in muted text colour (hover: text colour). Move actions are words (\"Up\", \"Down\") at every width, 360 included."
- design-code.md#Components/Builder: "A part head: the part name (600) with its item count (`--text-small`, muted); \"Delete\" (muted word) on the name line at the right; \"Rename\", \"Up\", \"Down\" (muted words) on a second line." The reveal rule that follows stays (D1); some of its sentences change, see "Text for design-code.md".
- design-code.md#Accessibility: "`aria-expanded` and `aria-controls` on every disclosure (tree chevron, ...)"; "When the pressed control disappears, focus moves to a named target, never to `<body>`".
- design-code.md#Layout and screens: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating."
- project-rules.md#Base rules: "CSS has no raw colours and no raw px or rem lengths"; C3 "Reuse an existing token first".
- accessibility.md#Target size (2.5.8), new in 2.2: "Interactive targets must be at least 24 × 24 CSS pixels".
- visual-criteria.md#6. Density: "Do empty, loading and error states keep the layout steady, with no jumps?"
- index.md#Precedence: "A change which alters a behaviour stated in a `.agents/design/` file updates that file in the same PR."

### Shot list (1280x800, desktop, `en`)

1. Full: lesson page, item selected, several non-empty parts, long wrapped and one-line lesson names: main screen.
2. Full: same page, scrolled to the last part and "Add part", nothing selected: heads and tree block end.
7. Full: a course with many lessons, the current lesson last in the tree with a wrapped name, the tree scrolled so that the end of its block and "Add lesson" show, an item of its first part selected: the block's end, guide line and padding in the whole page.
3. Crop before and after: tree with the current lesson expanded (spacing, chevron, block end).
4. Crop before and after: a non-selected part head with its items (the reserved gap).
5. Crop: a non-current lesson row hovered; crop: the same row keyboard-focused (new states).
6. Crop pair: the same part head and rows before and after one of its rows is selected (the rows keep their place).
8. Crop before and after: a tree row without a count line, with a wrapped name (R27-S6).
9. Crop before and after: the current lesson collapsed (R27-S5).
10. Crops: inside the current lesson's block, the failed alert and the empty note (R27-S4). The loading crop is unreachable: the current lesson's parts are never shown as loading (D14).
11. Crops: the current lesson's row, with a wrapped name, hovered; and keyboard-focused (R27-S1, S2, S8). The tree had no such box before (the link alone), so there is no "before" crop.
12. Crop: a part head and rows in Select mode: no action line and no space for one (D6).
13. Crop: an empty part, its head revealed with nothing selected or focused (R9-S18).
14. Crop: the last part's head revealed, "Down" disabled. No "before" crops for 12 to 14: they would need the old build.

## Text for design-code.md

Waiting for the engineer (D11); not edited in this change.

Components/Builder, the part head paragraph:

1. After "(a `focusin` that matches `:focus-visible`, so a mouse down never counts)" replace the parenthesis with: "(a `focusin` that matches `:focus-visible`, so a mouse down on a row never counts, or focus on one of the head's own buttons, with or without a ring)".
2. Replace "otherwise the buttons are not rendered (not `opacity`), so they leave the tab order and the accessibility tree." with: "otherwise both action lines keep their space and are hidden with `visibility: hidden` (not `opacity`, not removed), so their buttons leave the tab order, the accessibility tree and pointer presses, and showing or hiding them moves nothing. In select mode there is no line and no space."
3. Replace "When a click on a row, or a keyboard focus change, adds or removes action lines above a row, the window scroll is adjusted in a layout effect so the row stays within 1 CSS px of where it was (the outline scrolls with the document, so this is the window scroll, not a pane's); it holds only while the document has room above and below the row." with: "While the primary pointer button is down in the parts list the heads shown stay shown and no head is added; the press ends at its click, a cancel, a context menu, or 500 ms after a release with no click. Choosing a row can remove the untouched draft row of an earlier part, and "Rename", "Delete", "Up" and "Down" can remove the status banner above the list; the window scroll is then adjusted in a layout effect so the chosen row or the focused button stays within 1 CSS px of where it was (the outline scrolls with the document, so this is the window scroll, not a pane's); it holds only while the document has room above and below the row."

Components/Tree, after the "Lesson row" bullet's first sentence:

4. Add: "The lesson name and its count are one row for hover, focus and press, with one link named by the lesson title; the first line of the name is centred on the chevron, the distance from the name to the count is the same for one line and several, and the current lesson's tab has `--space-adjacent` above its name and below its last part, where the guide line ends."
