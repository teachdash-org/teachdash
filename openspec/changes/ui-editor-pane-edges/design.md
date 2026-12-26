# Design

## Context

See the proposal. Frontend only: no API, no Flyway migration, no new dependency. Constitution §3, §5, §8, §9 and §10 are not affected (no request, log, query, string or external address changes).

## Goals / Non-Goals

**Goals:** the head buttons, the dividers and a focused field keep the form column's edges.

**Non-Goals:** see "Out of scope" in the proposal.

## Decisions

1. **Head, from 64rem.** In a `min-width: 64rem` query `.head` gets `margin-inline-start: calc(-1 * (var(--space-group) + var(--border-width)))` and `.identity` the same value positive. The wrapped group then starts 13 px before the column, so its label is on the edge; on one line the identity block, the right edge and the wrap threshold do not change. CSS cannot tell whether the group wrapped, so `buttonStyles.startEdge` on `.actions` is rejected: on one line it would pull the identity block under the buttons. Measuring the wrap in JS is more code for no gain.
2. **Head, phones.** `.moves` gets `buttonStyles.startEdge` (`--space-inline` below 64rem).
3. **Dividers, from 64rem only.** The footer gets `border-block-start: 0`, `padding-block-start: calc(var(--space-group) + var(--border-width))` (same height) and a `::before` with `position: absolute`, `inset-block-start: 0`, `inset-inline: calc(var(--border-width-strong) + var(--focus-offset))` and the divider as its `border-block-start`. The 64rem block of `ItemSettingsForm.module.css` (negative margin and padding) is deleted with its comment. A transparent border kept on the footer is rejected: forced-colours mode draws it.
4. **Focused field.** `useKeepFieldClear(sectionRef, RELEASE_EVENTS)` is enabled at every width. Its three handlers go on the `section` on phones, as today, and on the `.formColumn` div from 64rem. Handlers on the section at all widths are rejected: the sticky preview would get a second scroll beside `revealInPreview`. CSS `scroll-margin` does not help a textarea (comment above `.pane`; that comment is updated). Two cases are excluded: a pointer press on the field itself, and a field that gets focus back with the window or tab. Script focus after a button press (Add or Remove of a row) and a click on a field's label scroll too, as on phones today. The pane's reserve stays as on `main`: one footer row, no banner. The fields of the form column get the phone view's 4 px `scroll-margin-block` from 64rem, so that the script scroll does not cut the focus ring at the pane's top edge.

## Risks / Trade-offs

- Point 4 was reproduced in the app before any code (1280x800, `en`): the empty second "Words, one per line" of a Sorting draft stayed 65 px under the footer after Tab, a 19-row theory text 40 px. The default 12-row theory text and "Hint for students" never get under the footer at this size, so they prove nothing: the checks use the Sorting draft or a taller text.
- From 64rem a Playwright `fill()` or `focus()` now scrolls the pane, so a desktop spec that measures positions right after it can shift, and e2e runs only on `main`. The desktop editor specs are read for this.
- A field resized taller than the pane aligns its top on keyboard focus, which can move a toolbar button out of view. Phones already do this; `R8-S41` covers fields that fit in the area.
- With a banner in the footer (failed Save, 409) or a note that wraps to a second row, the footer is taller than the reserve and can cover the lower part of a focused field. Not changed here.
- The focus ring of "Up" reaches 4 px outside its shifted box: room is 7 px on desktop and 4 px on phones (computed, not seen). A live-check item.

## Proposed text for the owner (`design-code.md`)

For "Decisions to check", word for word. This change does not edit `.agents/design/`.

- Append to the bullet "The quiet button groups under a heading or list ..." in Buttons: "The editor head's word buttons follow the same rule where they wrap under the title: from `64rem` the head is shifted and the identity block shifted back, so a group on the title's line does not move; on phones the "Up", "Down", "Move" line is shifted."
- Append to the "Editor footer" bullet: "From `64rem` its divider is as wide as the form column; only the surface band reaches past it by the focus ring."

## UI design

### Screens touched

The item editor of the lesson page: the pane from 64rem and the phone editor view.

### Layout (desktop and 360 px)

No structural change. Desktop: the wrapped button group and both dividers move to the column's edges. 360 px: the "Up", "Down", "Move" line starts 8 px before the column (label 5 px from the edge); "Delete", the badge line, the footer and its divider are unchanged.

### States per screen

Loading, error, empty, disabled and success: unchanged.

### Copy

None: no i18n key is added or changed.

### A11y

Focus order, names and `aria-*` are unchanged. From 64rem a focused field of the form column is scrolled wholly clear of a one-row footer with no banner (beyond the WCAG 2.4.11 minimum). A pointer press on the field itself and a field that gets focus back with the window or tab scroll nothing; script focus after a button press and a click on a label scroll, as on phones today. No animation.

### Components and tokens

Reused: `Button` with its `startEdge` class, `EditorFooter`, `useKeepFieldClear`. Tokens: `--space-group`, `--space-inline`, `--border-width`, `--color-divider`, `--border-width-strong`, `--focus-offset`. New tokens: none. New components: none.

### Visual plan

- **Editor pane, saved item, from 64rem, head wrapped** (`en` at 1280 with the tree; `ru`): hierarchy unchanged: title first; position line, then the muted word buttons last. The "Up" label, type icon, fields, footer buttons and both dividers share the column's left edge; the dividers also share its right edge. The checkbox's label box is on that edge too, its visible box 6 px inside it for the hit target, as on `main`. Density unchanged.
- **Head on one line** (1440, or 1280 with the tree hidden in `en`): pixel-identical to today.
- **Footer and settings form, from 64rem:** the surface band is still 4 px wider on each side (it hides the focus ring of a passing field); the 1px line is column wide, sticking or in place. Banner and buttons do not move.
- **Focused field, from 64rem, keyboard:** with a one-row footer and no banner, a field that fits is wholly visible, not covered by the footer, scrolled to the nearest edge.
- **Phone:** as in "Layout".

### Live-check items

All on `/teacher/courses/:id/lessons/:id?item=:id` as a teacher:

- `ru`, 360: the head "Вверх/Вниз/Переместить" starts near the field edge, the focus ring of «Вверх» is not clipped (the phone is not shot).
- `ru`, 1024 and 1280: the wrapped head label is on the edge (other locale and width).
- `en`, 1920, tree hidden (two columns): the footer and settings dividers equal the form column (other width).
- `en`, 1280, Safari and Firefox: in a new Sorting item with a second column, scroll until its empty "Words, one per line" is partly under the footer, then Tab into it; with no banner the whole field is visible, not covered by the footer (no Firefox project; desktop specs are Chromium only).
- `en`, 360: the footer divider is still full width (phone).

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `design-code.md#Buttons, icons and tooltips`: "The quiet button groups under a heading or list on the lesson page [...] are shifted so that the label or the icon's glyph is on the content edge from `64rem` and nearer it below: by `--space-group` plus `--border-width` from `64rem`, by `--space-inline` below [...]; a departure from "components do not carry outer margins"."
- `design-code.md#Buttons, icons and tooltips`: "Edit actions on part and item heads (Rename, Up, Down, Delete) are words only, in muted text colour".
- `design-code.md#Components/Builder`: "the whole line drops under the title when it does not fit (the title block keeps at least `calc(var(--reading-width) / 2)`, from `64rem` only). On phones "Delete" is on the title line at the right".
- `design-code.md#Accessibility`: "Every sticky or fixed bottom bar (phone tab bar, homework action bar, builder editor footer) reserves its height on the scrolling container with `scroll-padding-bottom`, at every width and pointer type (WCAG 2.4.11)."
- `design-code.md#States`: "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`".
- `design-code.md#Space and shape`: "Parents lay children out with `gap`; components do not carry outer margins." (the shift above is the listed departure)
- `design-code.md#Tokens/Colour`: `--color-divider` "dividers between rows, panes and bars".
- `visual-criteria.md#5. Alignment`: "Do elements share clear left edges and a consistent column or grid?" "Is any element off by a few pixels [...]?"
- `checklist.md#Focus States`: "Sticky headers/footers/overlays must not cover the focused element".
- `accessibility.md#Focus not obscured (2.4.11), new in 2.2`: a focused element "must not be entirely hidden" (the whole-field goal of #1040 goes beyond this AA minimum).
- `project-rules.md`: tokens only (C3), no new or changed token; native behaviour first (C7).

### Shot list

Light only, 1280x800, `en`, a teacher, the route of "Live-check items", a theory item saved with text, then the text cleared and not saved. Shots 1, 2 and 5 are full screens.

1. Full screen, tree shown (wrapped head, footer, settings form): the main change. Before and after.
2. Full screen, tree hidden (head on one line): proves nothing moved. After only.
3. Crop, head wrapped: before and after.
4. Crop, footer plus settings divider: before and after.
5. Full screen, a Sorting draft instead of the theory item, its empty second "Words, one per line" focused by Tab while partly under the footer: before (the #1040 reproduction) and after.
6. Crop, footer with the banner of a failed Save: the text is not empty, the shot script aborts the save request (`page.route`), then presses "Save". After only.
