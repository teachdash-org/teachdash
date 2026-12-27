# Design code

The chosen visual direction for the teachdash web client (issue #171, part 2), and the order in which it reaches the code. It ranks above `project-rules.md` (`index.md`, C0): where the two differ, this file wins, and "Departures from the project rules" names each difference. The mockup it was chosen from is not part of the repository and nothing here depends on it; every value and rule is written out here. Where the mockup did something that no one has decided as a rule, the text says "in the chosen mockup: ...; decided in <issue>", and a builder or component issue decides it.

Contents: Direction; Tokens; Colour; Type; Space and shape; States; Buttons, icons and tooltips; Components; Layout and screens; Copy and languages; Accessibility; Departures from the project rules; Deferred; Redesign plan.

## Direction

Base "r3": the layout of variant "Mulberry" with the colours of variant "Ink". A calm working tool, not a playful one (product brief): petrol ink on cool paper, a rail on the left, compact controls, flat surfaces with thin dividers.

- One accent, petrol `#155770`, used rarely, for actions and place, never for status: primary buttons, links, the focus ring, the current-place and selected bars. Everything else is text colour, muted text and neutral fills. Item type icons are muted.
- "Current place" = in the rail, the current page is a white tab plus a 3px accent bar; in the tree, the current lesson is a white tab only and the current part is the 3px accent bar over the guide line only; in the "More" menu, the current page's link has the 3px accent bar at its start edge. "Selected" (an item row in the builder) = `accent-subtle` fill plus the same 3px bar. The 3px bar is reserved for these two meanings and is never used as decoration.
- Dark mode is out of scope.
- Status is never colour alone: success, neutral and danger always carry an icon and a word.
- No dead space (see Layout): data tables and the builder reach the edge of the main area, the editor takes the remaining width, a text page has a text column and a side panel. The one exception is the white space around lesson text at 1920: it stays.

## Tokens

All values live in `frontend/src/styles/tokens.css` and are the only place custom properties are defined (project rules, base rules). Names are roles, not values.

### Colour

| Token | Value | Role |
|---|---|---|
| `--color-background` | `#f3f8fa` | page; builder outline pane |
| `--color-surface` | `#ffffff` | rows, inputs, editor pane, dialog, reading area |
| `--color-surface-sunken` | `#e9f0f4` | hover fill, read-only boxes, preview box, table row hover |
| `--color-rail` | `#e1eaef` | rail, phone title bar and tab bar, lesson tree pane, login band |
| `--color-tabbar-pressed` | `#c5d7e0` | pressed phone tab bar item |
| `--color-text` | `#152127` | text; tooltip fill |
| `--color-text-muted` | `#4b5c65` | secondary text, type icons, hints |
| `--color-accent` | `#155770` | primary button, links, focus ring, bars |
| `--color-accent-hover` | `#04465d` | primary hover |
| `--color-accent-active` | `#00394d` | primary pressed |
| `--color-on-accent` | `#ffffff` | text on accent and on danger-action |
| `--color-accent-subtle` | `#d9ebf4` | selected row |
| `--color-control-border` | `#6b808b` | edges a person operates: inputs, selects, secondary buttons, menu and picker edges (at least 3:1) |
| `--color-divider` | `#d3dce1` | dividers between rows, panes and bars; the edge of builder item rows; the progress track. An edge a person must find to operate uses `--color-control-border` |
| `--color-tree-guide` | `#9db0ba` | the nesting line under a lesson's parts |
| `--color-focus-ring` | `var(--color-accent)` | focus outline |
| `--color-neutral-background` / `-text` | `#e3e9ec` / `#283840` | neutral badge and banner; pressed quiet button |
| `--color-success-background` / `-text` | `#dcf1e3` / `#135a31` | success |
| `--color-danger-background` / `-text` | `#fbe4e1` / `#981d15` | danger badge, banner, error text and error border |
| `--color-danger-action` / `-hover` | `#a8261b` / `#8c1c13` | danger button fill |
| `--color-backdrop` | `rgb(21 33 39 / 50%)` | dialog backdrop |

### Type

| Token | Value | Use |
|---|---|---|
| `--font-body` | `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` | all text (project rules C4) |
| `--font-code` | `ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace` | inline code and code blocks in lesson content only; system fonts, nothing loaded |
| `--text-small` | `0.8125rem` | the smallest size, never undercut: metadata, hints, table headers, badges, rail labels, item type names |
| `--text-base` | `1rem` | default |
| `--text-reading` | `1.0625rem` | student lesson and homework text, the builder preview |
| `--text-large` | `1.25rem` | dialog title and section heading, course name, item editor title, lesson text headings, phone title bar, question numbers |
| `--text-title` | `1.5rem` | page title |
| `--text-code` | `0.9em` | inline code and code blocks: 0.9 of the text around them (a code block's own `code` inherits it, so it is not applied twice) |
| `--weight-regular` / `--weight-strong` | `400` / `600` | the only two weights |
| `--line-height` | `1.45` | default |
| `--line-height-small` | `1.4` | with `--text-small` |
| `--line-height-tight` | `1.2` | titles, buttons, rail labels |
| `--line-height-large` | `1.3` | with `--text-large` |
| `--line-height-reading` | `1.6` | reading text |

### Space (named by role)

| Token | Value | Use |
|---|---|---|
| `--space-adjacent` | `0.25rem` | parts of one thing: label and field, buttons in a row group |
| `--space-inline` | `0.5rem` | siblings on one line: words, chips, a control and its note |
| `--space-group` | `0.75rem` | inside a group: row padding, narrow page gutter |
| `--space-block` | `1.25rem` | between blocks of a group: fields, pane padding |
| `--space-section` | `2rem` | between sections |
| `--space-page` | `2rem` | page gutter on desktop (narrow: `--space-block` vertical by `--space-group` horizontal, see Layout) |
| `--space-button-gap` | `0.75rem` | between buttons side by side |

### Shape and motion

| Token | Value | Use |
|---|---|---|
| `--radius` | `0.25rem` | the one radius |
| `--border-width` / `--border-width-strong` | `1px` / `2px` | edges; focus ring and error border |
| `--selection-bar-width` | `3px` | current place and selected thing only |
| `--focus-offset` | `2px` | focus ring offset |
| `--opacity-disabled` | `0.6` | disabled controls |
| `--shadow-overlay` | `0 6px 20px rgb(21 33 39 / 20%)` | overlays only: dialog, tooltip, menu, picker |
| `--duration-fast` | `120ms` | colour, background and opacity transitions |
| `--tooltip-delay` | `400ms` | hover delay before a tooltip shows |

### Controls and icons

| Token | Value | Use |
|---|---|---|
| `--control-height` | `2.75rem`; `2.5rem` where `@media (pointer: fine)` | buttons, inputs, selects, menu items |
| `--row-action-size` | `var(--control-height)`; `2rem` where `pointer: fine` | row icon buttons, tree chevrons, tree part rows |
| `--icon-size` | `1.25rem` | icons |
| `--icon-size-small` | `1rem` | icons inside badges, tree chevrons, field errors |
| `--icon-size-rail` | `1.5rem` | rail icons |
| `--button-icon-inset` | `0.1875rem` | the empty margin inside an icon box; subtracted from the start padding of an icon-led button |
| `--icon-size-placeholder` | `3rem` | image placeholder |

### Layout

| Token | Value | Use |
|---|---|---|
| `--rail-width` | `5rem` | desktop rail |
| `--rail-item-height` | `4.5rem` | rail item |
| `--tree-width` | `14rem` | lesson tree pane (fixed) |
| `--outline-width` | `24rem` | builder outline pane |
| `--content-width` | `40rem` | forms and text pages |
| `--reading-width` | `40rem` | lesson and homework text column |
| `--list-width` | `72rem` | admin list rows and page header |
| `--home-width` | `44rem` | student home list and header |
| `--form-width` | `22rem` | login and set-password form |
| `--search-width` | `22rem` | search field width |
| `--dialog-width` | `28rem` | dialog |
| `--picker-width` | `20rem` | item type picker |
| `--menu-width` | `15rem` | profile and "More" menus |
| `--tooltip-max-width` | `16rem` | tooltip |
| `--lang-select-width` | `10.5rem` | language select (with its icon) |
| `--answer-width` | `10ch` | inline answer input |
| `--hint-width` | `56ch` | the longest line of the hint above an item editor's rows, at most 80 characters in English and Russian; `ch` is of the hint's own `--text-small` |
| `--thumbnail-width` | `10rem` | picture thumbnail in the builder editor |
| `--type-label-width` | `3rem`; `5.5rem` under `:root:lang(ru)` | the short item type name column (longest name per language) |
| `--topbar-height` | `3.5rem` | phone title bar, login band |
| `--tabbar-height` | `4rem` | minimum phone tab bar height before the bottom safe-area inset |
| `--tabbar-occupied-height` | `calc(var(--tabbar-height) + env(safe-area-inset-bottom))` | minimum fallback for phone scroll clearance until the actual bar height is measured |
| `--action-bar-height` | `calc(var(--control-height) + 2 * var(--space-group))` | sticky action bar |
| `--side-panel-min` / `--side-panel-max` | `15rem` / `24rem` | lesson and homework side panel |
| `--side-panel-now` | `clamp(var(--side-panel-min), calc(100cqi - var(--reading-width) - 2 * var(--space-page)), var(--side-panel-max))` | panel width inside the main container |
| `--list-gutter` | `max(var(--space-page), calc(100cqi - var(--space-page) - var(--list-width)))` | right gutter of a full-width list row |
| `--editor-column-min` | `24rem` | the mockup's editor two-column layout (decided in the builder issues #116-#118) |
| `--progress-height` | `0.375rem` | lesson step bar |
| `--tree-indent` | `calc(var(--space-adjacent) + var(--row-action-size) / 2)` | the guide line sits under the centre of a lesson's chevron |
| `--login-top-offset` | `12vh` | login form top, fixed per window (the mockup's value). From 40rem it is measured from the band's bottom edge; below 40rem the form starts `--space-section` below the band (#205); and a confirmation dialog's top |
| `--name-min-width` | `8rem` | admin name on phones |
| `--underline-offset` | `0.15em` | link underline |
| `--size-visually-hidden` | `1px` | visually hidden text |

Media and container conditions are not tokens (the lint skips `@media` and `@container` conditions, because `var()` does not work in them): wide is `@media (min-width: 64rem)`, narrow is `@media (max-width: 63.999rem)`; compact sizes use `@media (pointer: fine)` (the touch size is the default); the tree is a drawer between `64rem` and `79.999rem` (below `64rem` there is no drawer: the back button leads to the course screen; see Builder).

The other conditions in the chosen mockup: `@media (prefers-reduced-motion: reduce)` (transitions), `@media (max-width: 63.999rem) and (pointer: coarse)` (the sticky editor's scroll padding), which is not carried into this design code: the rule on sticky and fixed bars in Accessibility replaces it at every width and pointer type; and `@container main (max-width: 56rem)`, which is in the mockup only: it is unreachable on the admin pages at `64rem` and wider (they have no lesson tree, so the main container is always at least `59rem` wide there) and is not carried into this design code, because English admin actions never wrap on wide.

Two containers:

- `container: main / inline-size` on the app main area (the page area right of the rail; the lesson tree is not part of it); the app frame issue (plan step 5a, #201) sets it. Its queries: `@container main (min-width: 59rem)` for the side panel (text column plus the page gutters plus `--side-panel-min`) and `@container main (max-width: 72rem)` for Russian admin actions and, while the Students table shows an invited row, for its actions line in English (in Russian that line applies at every wide width). Tokens that use `cqi` for it: `--side-panel-now` and `--list-gutter`.
- `container: editor / inline-size` on the builder editor. Its query in the mockup: `@container editor (min-width: 50rem)` (two `--editor-column-min` plus `--space-section`) for the two-column layout with the sticky preview. `--editor-column-min` is used only in that condition's arithmetic and in the column tracks.

A custom property whose value uses `cqi` is not resolved where it is defined (in `tokens.css`, at `:root`): it is substituted and resolved at the point of use, against the nearest container of the element that reads it. `cqi` measures the nearest ancestor that is a size container, whatever its name. So `--list-gutter` and `--side-panel-now` must not be read inside `editor` or any other nested container, and the `main` element must not read them itself.

### Rename map from today's tokens

Done across all `src/ui` CSS in one PR with before and after screenshots; no alias period (the lint would break mid-way otherwise). When a step's `design.md` asks for a before set, the frontend-implementer takes it from `main` before the first slice, by the same method as the after set, desktop only, as few shots as needed, into `frontend/screenshots/<change-name>/before/` (an exception in its role, `.agents/roles/frontend-implementer.md`). Map each use by its role, not by its value: some names keep their name and change meaning.

- `--color-border` splits: `--color-control-border` for fields, selects, secondary buttons, the password toggle, the issued-link input, menu and picker edges; `--color-divider` for rows, panes, bars and card edges. This folds #168.
- `--color-action-success-*` are removed, and with them the Button `success` variant (green): "Add teacher" and "Create teacher" become the accent primary. The tokens issue (plan step 2) makes this change, because the rename is done in one PR with no aliases.
- A danger button's fill moves from `--color-danger-text` to `--color-danger-action` (and `-hover`).
- `--space-1..4` (0.5, 1, 1.5, 2.5rem) are replaced by the role names above; `--space-button-gap` stays at `0.75rem`.
- Type: map each use by its role.
  - The page title (`Title.module.css`, the h1) takes the new `--text-title` (1.5rem) at every width; it used the old `--text-large` below `40rem` and the old `--text-title` (2rem) from `40rem`, and the width step is dropped. Today this is the only use of the old `--text-title`; the 2rem size has no counterpart.
  - The dialog title (`Dialog.module.css`, `.title`) and the section heading (`Section.module.css`, `.heading`) are h2 and used the old `--text-large` (1.5rem): they keep the name `--text-large`, whose value is now 1.25rem.
  - `--text-small`, `--text-reading`, the two weights and `--line-height-*` are new. The raw `font-weight: 600` in `Field`, `StatusBadge`, `Button`, `AppHeader` and `IssuedLink` becomes `--weight-strong`.
- `--radius` goes from `0.5rem` to `0.25rem`; `--shadow-card` is replaced by `--shadow-overlay`, used on overlays only; `--line-height` goes from 1.5 to 1.45 and `--line-height-tight` from 1.25 to 1.2.
- `--control-height` keeps its name; it is 2.5rem with a mouse. `--arrow-width` is removed, so the tokens issue (plan step 2) also reworks the select chevron in `Field.module.css` (it uses `--arrow-width` for its padding, width and height): the chevron becomes an inline icon at `--icon-size` (see Fields; #86). The rest of the buttons and fields is plan step 3a.
- New: the accent, rail, tree-guide, focus, tooltip, icon and the page, gutter and layout tokens above. A token is still added only when no existing one fits (project rules C3).

## Colour

- Page text on surfaces, `--color-text` and `--color-text-muted` both pass 4.5:1 on surface, background, sunken, rail and accent-subtle (16.4, 7.0; 15.3, 6.5; 14.3, 6.0; 13.5, 5.7; 13.4, 5.7).
- `--color-accent` on surface is 8.0:1 and on the rail 6.6:1: it is safe as link text and as a focus ring (3:1) on every neutral and tinted fill (6.5:1 or more).
- `--color-control-border` is 4.1:1 on surface, 3.9 on background, 3.6 on sunken, 3.4 on the rail: a control edge meets 3:1 wherever it sits. `--color-divider` is below 3:1: it marks dividers between rows, panes and bars, the builder item rows (found by their fill and text, not by their edge) and the progress track; fields, selects, buttons, menu and picker edges use the control border. `--color-tree-guide` sits between them (2.25:1 on surface).
- Pairs, all at least 4.5:1: on-accent on accent 8.0 (hover 10.3, active 12.4); on-accent on danger-action 7.1 (hover 9.2); neutral text on neutral background 9.9; success text on success background 7.0; danger text on danger background 6.9; surface on text (tooltip) 16.4.
- The accent is for actions and place, never for status. Success is green and danger is red, because right and wrong are a domain convention; neutral is the blue-grey. There is no second chromatic role: the focus ring is the accent.

## Type

- Page title: `--text-title`, weight 600, `--line-height-tight`. A page with a count puts it beside the title in muted text (`Teachers 42 teachers`).
- `--text-large` 600: dialog titles and section headings (h2), the course name in the tree, the item editor title, headings inside lesson text, the phone title bar, question numbers.
- Body and field text: `--text-base`. Student reading text (lesson, homework, builder preview): `--text-reading` with `--line-height-reading`.
- Never below `--text-small`. It is the size for hints, table headers, badges, rail labels, item type names, metadata and tooltips; student content is never small.
- Labels are 600 at base size. Headings use `text-wrap: balance`, paragraphs `text-wrap: pretty`. Numbers in columns and counters use `font-variant-numeric: tabular-nums`.
- Hierarchy comes from size, weight and colour, never a second typeface (project rules C4, C23). The one exception is code in lesson content (inline code and code blocks): `--font-code` at `--text-code`, system monospace fonts only. Sentence case, no all-caps (C1, C2).

## Space and shape

- One radius, one border width, one focus ring. A box is a surface fill plus a divider; a card is not wrapped around everything. Rows in a data table have no outer box (see Layout).
- Space by role: `--space-adjacent` inside a thing, `--space-inline` between siblings on a line, `--space-group` inside a group and as the narrow page gutter, `--space-block` between blocks and as pane padding, `--space-section` between sections; `--space-page` is the desktop page gutter. Parents lay children out with `gap`; components do not carry outer margins.
- Shadow only on overlays: dialog, tooltip, menu, picker. Not on cards, banners, the header or rows. The inline picker on phones is not an overlay and has no shadow.
- Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute (the focus-keeping pending retry in States is the one exception).
- Transitions: background-color, border-color, color and opacity only, `--duration-fast`. Reduced motion keeps state changes visible as an instant change (project rules C6).
- Buttons never touch fields, cards or each other (`--space-button-gap` between buttons; `--space-adjacent` inside a word-button group). Native parts such as the select arrow are inset like text, by `--space-group`.

## States

The same grammar for every component.

- Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used. Where a row meets a pane edge the outline is inset so it is not clipped: rail and tab bar items by `calc(-1 * var(--border-width-strong) - var(--focus-offset))`; the current item shows the outline around its icon instead, at no offset, and its own outline is transparent (forced-colors mode draws it), so the ring meets neither the marker nor the label; menu items, tree lesson names, tree parts and picker items by `calc(-1 * var(--border-width-strong))` (-2px), with the current menu item's ring inset past its bar by a further `--selection-bar-width` and `--focus-offset`.
- Hover: one step. Primary goes to `-hover`. Secondary, quiet and row-action controls take the `--color-surface-sunken` fill (links and text controls on a tinted pane too). In a hovered data table row, which is itself sunken, a quiet control's hover fill is `--color-surface`; the pressed fill stays `--color-neutral-background`. Input borders go to `--color-text-muted`. Hover is applied only under `@media (hover: hover)`, so a tap on a touch screen leaves no sticky hover.
- Active: one more step (`--color-accent-active`, `--color-neutral-background`), with no layout shift. The phone tab bar uses `--color-tabbar-pressed` for a visible press on the tinted pane, keeping the current marker visible.
- Disabled: see Space and shape. One exception, the focus-keeping pending retry ("Try again" while its retry runs): `aria-disabled="true"` and no native `disabled`, so focus stays on it; its label and edge are dimmed with `--opacity-disabled` (not the element, so the focus ring keeps 3:1), `cursor: not-allowed`, no hover or press fill, presses ignored, no `aria-busy`.
- Loading (a request in flight): the button is disabled, its label becomes the progressive form ("Saving…", "Sending…", "Signing in…"), `aria-busy="true"`, and its width does not change, because the width of the longer label is reserved while idle, so the layout does not jump. Page loading is the text "Loading…" in the page body, with no spinner or skeleton until lists are real. A list of unknown height reserves no space: the content grows downward. Space is reserved for what has a known height (a page header's action and count, a dialog's field, a delete dialog's count line).
- Error: an input gets a `--border-width-strong` `--color-danger-text` border (padding reduced by one border width so the text does not move), an alert icon at `--icon-size-small` and the message below it in danger text at `--text-small`; `aria-invalid="true"` and `aria-describedby`. A form-level error is a banner.
- Empty: text that says what is missing and, where there is one, a `src/ui/` action; no image assets (project rules C14).
- Selected / current: `aria-current` (`page` in the rail and the "More" menu, `true` for a part or item) plus the look in Direction.

## Buttons, icons and tooltips

### Button roles

- Primary: accent fill, on-accent text; one primary per group. Secondary: surface fill, control border. Quiet: transparent, text colour, hover fill. Danger: `--color-danger-action` fill and on-accent text, only for the destructive confirmation inside a dialog. Danger text: `--color-danger-text`, only for admin account actions such as Deactivate.
- Height `--control-height`, padding `0 var(--space-group)`, weight 600, `--space-inline` between icon and word (`--space-adjacent` and `--space-inline` padding for a compact one). A full-width variant exists for phones.
- Create and page-level quiet actions are icon + word in text colour, including repeated "Add item", "Add lesson", "Add part" and "Add option". Their icon is `plus`.
- Edit actions on part and item heads (Rename, Up, Down, Delete) are words only, in muted text colour (hover: text colour). Move actions are words ("Up", "Down") at every width, 360 included.
- The quiet button groups under a heading or list on the lesson page, and "Assign student" on the course page, are shifted so that the label or the icon's glyph is on the content edge from `64rem` and nearer it below: by `--space-group` plus `--border-width` from `64rem`, by `--space-inline` below, in the lesson tree so that the icon centre is on the centre line of the lesson chevrons (half `--row-action-size` minus `--space-group`, half `--icon-size` and `--border-width`, plus `--button-icon-inset`); a departure from "components do not carry outer margins".
- Icon-only buttons only for repeated row actions (Remove option ×) and universal symbols (close, chevrons, back, pager, play, pause, menu). Form buttons, primary buttons, dialog footer buttons, rail items, status badges and "Send to Anna" keep their text.
- Admin row actions are icon + word at every width, in `--text-small`, icon muted, hover on `--color-surface` (they sit in a hovered row, see States), pressed on `--color-neutral-background`, "Deactivate" in danger text with a danger-background hover. On wide screens of the admin pages (no lesson tree) the main container is always at least `59rem`, so English actions sit beside the name and never wrap there; in Russian, when the main container is `72rem` or less, the actions take their own line under the name, still icon + word. On narrow screens they always sit under the name. In the Students table, while any shown row is invited (the student has not set a password), the actions of every row take that line from `64rem`: in Russian at every wide width, in English when the main container is `72rem` or less. The width is fixed per language, no measuring script.
- Danger and Delete: danger (red) text is only for admin account actions such as Deactivate; the builder's Delete is a muted, non-red word button. Both always open a confirmation dialog (#116-#118 ship a plain confirmation dialog for Delete; #137 adds the affected-student count; #121), and the danger button appears only for the destructive confirmation inside that dialog. A delete that acts at once is never muted.
- The exceptions to the icon rule for primary, form or dialog buttons are a create action's `plus` and the shared `close` icon on the dialog header's Close button. Do not append arrows to button text. "Add teacher" (accent primary, a create action) keeps its plus. "Create teacher" (the dialog's submit) has no icon.

### Icons

One set of inline SVG components in `src/ui/` (project rules C16; `PlusIcon` is the model). viewBox `0 0 20 20`, `fill="none"`, `stroke="currentColor"`, `stroke-width="1.75"`, round caps and joins, size `--icon-size` (`--icon-size-small` inside badges, `--icon-size-rail` in the rail). Decorative icons carry `aria-hidden="true"` and `focusable="false"`. Path data, as `d` strings unless noted:

| Icon | Geometry |
|---|---|
| plus | `M10 4v12M4 10h12` |
| close | `M5 5l10 10M15 5L5 15` |
| chev-down / chev-right / chev-left | `M5 8l5 5 5-5` / `M8 5l5 5-5 5` / `M12 5l-5 5 5 5` |
| arrow-up / arrow-down | `M10 16V4M5 9l5-5 5 5` / `M10 4v12M5 11l5 5 5-5` |
| trash | `M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10M9 9v4.5M11 9v4.5` |
| pencil | `M4 16l1-4 8-8 3 3-8 8zM11 6l3 3` |
| search | circle cx 9 cy 9 r 5.5 + `M13 13l4 4` |
| link | `M8.5 11.5l3-3M9 6.5l1.5-1.5a3 3 0 0 1 4.2 4.2l-1.5 1.5M11 13.5l-1.5 1.5a3 3 0 0 1-4.2-4.2l1.5-1.5` |
| user-off | circle cx 9 cy 7 r 3 + `M3.5 16c.6-2.8 2.8-4.5 5.5-4.5M13 13l4 4M17 13l-4 4` |
| user-check | circle cx 9 cy 7 r 3 + `M3.5 16c.6-2.8 2.8-4.5 5.5-4.5M12.5 15l2 2 3.5-4` |
| ban | circle cx 10 cy 10 r 7 + `M5 15L15 5` |
| home | `M3.5 9.5L10 4l6.5 5.5V16h-4.5v-4h-4v4H3.5z` |
| book | `M10 6v10M10 6C8.5 4.8 6.5 4.5 4 4.5v10c2.5 0 4.5.3 6 1.5 1.5-1.2 3.5-1.5 6-1.5v-10c-2.5 0-4.5.3-6 1.5z` |
| people | circle cx 7.5 cy 7 r 2.5 + `M3 15.5c.4-2.3 2.2-3.8 4.5-3.8s4.1 1.5 4.5 3.8` + circle cx 13.5 cy 7.5 r 2 + `M13.5 11.7c1.8 0 3.2 1.2 3.5 3.3` |
| profile | circle cx 10 cy 10 r 7 + circle cx 10 cy 8.5 r 2.5 + `M5.5 15.2c.9-1.6 2.6-2.6 4.5-2.6s3.6 1 4.5 2.6` |
| log-out | `M8 4H5v12h3M12 6.5l3.5 3.5-3.5 3.5M15.5 10H8` |
| globe | circle cx 10 cy 10 r 7 + `M3 10h14M10 3c2 2 2.8 4.4 2.8 7s-.8 5-2.8 7c-2-2-2.8-4.4-2.8-7S8 5 10 3z` |
| menu | `M3.5 6h13M3.5 10h13M3.5 14h13` |
| sidebar | rect x 3.5 y 4 w 13 h 12 rx 1.5 + `M8 4v12` |
| t-theory | `M5 3.5h7l3 3v10H5zM12 3.5v3h3M7.5 10h5M7.5 13h5` |
| t-image | rect x 3.5 y 4.5 w 13 h 11 rx 1.5 + circle cx 7.5 cy 8.5 r 1.25 + `M4 14l4-4 3 3 2-2 3.5 3.5` |
| t-pick | rect x 3.5 y 6 w 13 h 8 rx 1.5 + `M11 9.25l1.5 1.5 1.5-1.5M6 10h3` |
| t-type (a text cursor, not a pencil) | `M10 5v10M7 3.5c1.6 0 3 .6 3 1.5 0-.9 1.4-1.5 3-1.5M7 16.5c1.6 0 3-.6 3-1.5 0 .9 1.4 1.5 3 1.5` |
| t-audio | `M4 8h2.5L10 5v10l-3.5-3H4zM13 7.5c.8.7 1.2 1.6 1.2 2.5s-.4 1.8-1.2 2.5M15 5.5c1.3 1.2 2 2.8 2 4.5s-.7 3.3-2 4.5` |
| t-video | rect x 3 y 5 w 14 h 10 rx 2 + `M8.75 7.75v4.5l3.75-2.25z` |
| t-link | `M8.5 4.5h-3A1.5 1.5 0 0 0 4 6v8.5A1.5 1.5 0 0 0 5.5 16H14a1.5 1.5 0 0 0 1.5-1.5v-3M12 4h4v4M16 4l-6 6` |
| t-embed | `M7.5 6.5L4 10l3.5 3.5M12.5 6.5L16 10l-3.5 3.5M11 5l-2 10` |
| t-word-box | `M3.5 5.5h4M12.5 5.5h4M9 7.25h2M3.5 10.5v5.5h13v-5.5M6.5 13.5h2.5M11 13.5h2.5` |
| t-test | rect x 3.5 y 4 w 4.5 h 4.5 rx 1 + `M10.5 6.25h6M3.5 13.5l2 2 3-4M10.5 13.75h6` |
| t-true-false | `M3.5 6.5l2 2 3.5-4M11.5 6.5h5M4 12l4 4M8 12l-4 4M11.5 14h5` |
| t-numeric | `M8 3.5l-1 13M13.5 3.5l-1 13M4 7.5h12M3.5 12.5h12` |
| t-free-text | rect x 3.5 y 3.5 w 13 h 13 rx 1.5 + `M6.5 7.5h7M6.5 10.5h7M6.5 13.5h3.5` |
| t-matching | `M3.5 6h4l5 8h4M3.5 14h4l5-8h4` |
| t-reorder | `M5 4v12M2.5 6.5L5 4l2.5 2.5M2.5 13.5L5 16l2.5-2.5M10.5 5h6M10.5 10h4.5M10.5 15h3` |
| t-sort | rect x 3.5 y 3.5 w 5.5 h 13 rx 1 + rect x 11 y 3.5 w 5.5 h 13 rx 1 + `M3.5 7.5h5.5M11 7.5h5.5` |
| t-label-pictures | rect x 3 y 4 w 6 h 6 rx 1 + rect x 11 y 4 w 6 h 6 rx 1 + `M3.5 13.5h5M11.5 13.5h5` |
| t-voice-recording | rect x 7.5 y 3 w 5 h 9 rx 2.5 + `M5 9.5a5 5 0 0 0 10 0M10 14.5V17` |
| t-photo-answer | rect x 3 y 6 w 14 h 9.5 rx 1.5 + circle cx 10 cy 10.75 r 2.5 + `M7.5 6l1-2h3l1 2` |
| play (filled: `fill="currentColor"`, `stroke="none"`) | `M7 5v10l8-5z` |
| pause | `M7 5v10M13 5v10` |
| more (filled) | three circles cy 10 r 1.4 at cx 5, 10, 15 |
| check | `M4.5 10.5l3.5 3.5 7.5-8` |
| right | circle cx 10 cy 10 r 7 + `M7 10.2l2 2 4-4.4` |
| wrong | circle cx 10 cy 10 r 7 + `M7.5 7.5l5 5M12.5 7.5l-5 5` |
| clock | circle cx 10 cy 10 r 7 + `M10 6v4l2.5 2` |
| lock | rect x 5 y 9 w 10 h 7.5 rx 1.5 + `M7 9V7a3 3 0 0 1 6 0v2` |
| todo | circle cx 10 cy 10 r 7 with `stroke-dasharray="2.5 2.5"` |
| send | `M3.5 10L16.5 4l-4 12.5-2.5-5.5zM10 11l6.5-7` |
| eye | `M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z` + circle cx 10 cy 10 r 2.25 |
| info | circle cx 10 cy 10 r 7 + `M10 9v4.5M10 6.5v.01` |
| alert | `M10 3.5l7 12.5H3zM10 8.5v3.5M10 14v.01` |

Meanings are fixed: `t-*` are item types; `right`, `wrong`, `clock` are answer results; `todo`, `send`, `right` are homework status, and `todo` is also the student's "Homework" link; `lock` is a closed lesson; `user-off`, `user-check`, `link` are admin row actions, and `link` is also the teacher's "Join link" button on `/teacher/students`; `eye` is "Preview as student"; `sidebar` is "Show lessons" (and "Hide" where it exists); `chev-left` is the back button (and, with `chev-right`, the pager's Previous and Next page); `profile` is the profile menu; `check` marks the chosen language, a saved state and "just added". Never emoji (C16).

### Tooltips and icon-only buttons

- An icon-only button is a native `<button>` with `aria-label`. The `aria-label` is the tooltip's i18n text plus the object, built from the same key ("Remove option: <the option's text>"); the tooltip shows the key text alone ("Remove option"), so the visible text is the start of the accessible name (WCAG 2.5.3). No `title` attribute.
- The tooltip is an `aria-hidden` sibling of the trigger, whose name is already in `aria-label`. It appears after 400 ms of hover (`--tooltip-delay`) or immediately on `:focus-visible`. Leaving before the delay cancels the pending tooltip. It stays visible while the trigger has keyboard-visible focus or the pointer is on the trigger or tooltip. Keep a pointer path between them (WCAG 1.4.13).
- Escape hides a visible tooltip without moving focus. It stays hidden while the pointer is stationary or the trigger retains keyboard focus. Leaving and returning with the same input method lets it appear again. A disabled trigger keeps its tooltip hidden.
- Centre the tooltip above the trigger and shift it sideways as needed to leave a `0.5rem` viewport inset. If it cannot fit above, try below if the row beneath the trigger stays clear, then try either side. Keep the trigger, its focus ring and the row beneath it clear. Recheck placement on scroll and resize. Hide the tooltip if no safe position fits or the trigger is no longer visible.
- Position (tooltip, menu and picker): a small helper in `src/ui` sets the overlay geometry from code with `style.setProperty` (see Departures).
- Look: `--color-text` fill, `--color-surface` text, `--text-small`, `--line-height-small`, padding `--space-adjacent` by `--space-inline`, `--radius`, `--shadow-overlay`, `max-width: var(--tooltip-max-width)`, no arrow.
- Hide the tooltip at every width when the primary input reports `(hover: none)`, including touch devices at `64rem` or wider. The `aria-label` still applies and a tap activates the button directly. At 360 px, use an icon-only button only for close, chevrons, back, pager (the list pager's Previous and Next are chevron icon buttons with a tooltip and an `aria-label` of "Previous page" and "Next page"; at the ends they are `disabled` with no tooltip), play, pause, menu and "Remove option ×" when the option's text sits next to it. Other buttons show their label.
- A rail item with a visible word has no tooltip. The tooltip is hidden while the trigger's menu is open.

## Components

### Fields

- A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart.
- Input, textarea and select: height `--control-height` (textarea: padding `--space-inline` and `--space-group`, vertical resize), padding `0 var(--space-group)`, `--border-width` `--color-control-border`, `--radius`, surface fill, text colour; placeholder muted.
- Select: native `<select>` with `appearance: none` and an inset chevron icon (`--icon-size`, muted, `--space-group` from the right, `padding-right` for it) so the arrow sits as far in as the text (#86). A select that leads with an icon (language) has the icon on the left; there the arrow's gap from the right border equals the icon's gap from the left border (both `--space-group`), which redefines the gap of `web-client` R13 for it (plan step 3a). An inline select inside a question uses `--text-reading`.
- A text input with a search icon pads its text past the icon. The search field (`SearchField`) is a labelled `type="search"` input (`maxLength` 200, `autocomplete="off"`) in a `<form role="search">`, with the `search` icon inset like the language select's (icon at `--border-width` plus `--space-group` from the left, text starting `--space-group` + `--icon-size` + `--space-inline`), the icon `aria-hidden`. It is `min(100%, var(--search-width))` wide. Enter submits without a reload; typing is debounced and keeps focus in the field. Escape is the browser's. The password toggle is the word "Show"/"Hide" and keeps one width in both states and both languages: it is as wide as the longer word (the shared `Button` option that reserves the width of the widest label), so the input does not move when it is pressed.
- Optional fields get "(optional)" in the label (#165, its own change): the exceptions are marked, not the required fields.
- An input row (input + button) uses `--space-button-gap`.

### Badge

Icon (`--icon-size-small`) + word, `--text-small`, weight 600, padding `--space-adjacent` by `--space-inline`, `--radius`, no wrapping. Tones: neutral, success, danger (the pairs in Colour). Teacher status: Active (success, `right`), Waiting for password (neutral, `clock`), Deactivated (neutral, `ban`).

In the admin teacher table below `64rem`, long badge labels wrap between words as needed inside the badge. Keep the full text and the decorative icon beside the first line.

### Banner

A block with the tone's fill and text, padding `--space-group`, `--radius`, icon at `--icon-size` and text side by side, no shadow. Error banners are `role="alert"`; success and neutral banners are `role="status"`. The icon is aligned to the first text line. A banner fills its column or container, also when it has a retry; the retry button sits below it at its own width.

### Dialog

Native `<dialog>`: width `min(var(--dialog-width), 100% - 2 * var(--space-group))`, no border, `--radius`, surface fill, `--shadow-overlay`, backdrop `--color-backdrop`. Head: the title (h2) and a close icon button pulled `--space-inline` into the right padding; body; foot: buttons right-aligned, `--space-button-gap` apart, stacked in a column when narrow. The safe choice comes first ("Keep active", then "Deactivate" with the danger fill). First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields. Padding is `--space-block`. A dialog whose body is one loaded field keeps its height between loading, ready and load error: its body keeps the height of the field or of a two-line banner, whichever is taller, and a load error's "Try again" takes the primary's place in the foot. A delete dialog keeps the count line's height in every state, so its buttons never move. A confirmation's body text is `--color-text` and is the dialog's description (`aria-describedby`), except the lesson, part and item delete dialogs, whose count line is a live region. A confirmation's top is anchored at `--login-top-offset` (`--space-group` where the window is shorter than 30rem), so it does not move when the content grows. Its request error is a banner under the footer buttons, `--space-block` below them, scrolled into view when the dialog scrolls; no space is reserved. Form dialogs stay centred, their errors above the footer.

### Menu

A popover (the profile and "More" menus): `--menu-width`, padding `--space-adjacent`, `--border-width` `--color-control-border`, `--radius`, surface fill, `--shadow-overlay`. Items are `--control-height` high, icon + word. The sunken fill is on keyboard focus (`:focus-visible`) and on hover (only where the primary input hovers), one item filled at a time: while the pointer rests on another enabled item, the focused item keeps its ring and loses its fill. A menu starts with a non-clickable head (the signed-in person's name in 600 and the role in muted `--text-small`; the "More" menu has a title and no role line); the menu's `aria-labelledby` points at that head. Then come the items, separated by dividers: Profile, the language choice, and Log out last. Opening the menu focuses the first actionable item (not the head); Arrow keys, Home and End move; Tab closes the menu and moves focus on as usual; Escape closes it and returns focus to the trigger; an outside click closes it and leaves focus where the click put it; for a chosen item, focus follows the Accessibility focus rule. The language choice is a group with a visible label (a muted `--text-small` line, not `aria-hidden`, naming the group through `aria-labelledby`) and two `menuitemradio` items, each name in its own `lang`, with `aria-checked`, a `check` icon and weight 600 on the chosen one and an empty icon-width slot on the other so the names align. Enter and Space both choose, close the menu and return focus to the trigger (a departure from the APG's optional "Space keeps the menu open"); decided in the app frame issue (#201, plan step 5a). A native select inside the menu is not used (an invalid child of `role=menu`, an arrow-key clash). A menu link item (Profile) is a real `<a href>`: a plain click navigates client-side, Cmd, Ctrl and middle click pass through to the browser. A link item for the current page (in "More") has `aria-current="page"`, a `--selection-bar-width` accent bar on its start edge, weight 600 and an accent icon.

### Rail and phone tab bar

- Wide: a sticky full-height rail, `--rail-width`, `--color-rail`, a divider on its right. The wordmark ("teachdash", `--text-small` 600, centred, `translate="no"`) sits at the top; items are `--rail-item-height` high, the icon (`--icon-size-rail`, muted) above a `--text-small` label, centred, hyphens auto and `overflow-wrap: break-word` as the fallback for long Russian words. Hover: sunken fill. Current: white surface, 3px accent bar on the left, weight 600, accent icon (`aria-current="page"`). A role's item is current on its own routes only, each item with its own match, so at most one role item is current: Courses on `/teacher` exactly and on `/teacher/courses/*`, Students on `/teacher/students` and below; the student's Home item on `/student` and `/student/courses/*`, Homework on `/student/homework` and below, and Teachers on `/student/teachers`.
- Narrow: the rail becomes a fixed bottom tab bar of 2 to 4 columns, never more than 4 (a `data-columns` count set by `Rail.tsx`, 3 for the teacher, 4 for the student and 2 for the admin, no raw width). When the role's links plus Profile would make more than 4, the bar shows the first two links, "More" (the `more` icon and its word, no chevron), then Profile, and the other links are in the "More" menu, which opens above the tab bar, aligning its right edge to the "More" button within the viewport inset (with it open, "More" has the sunken "menu open" fill, and a current "More" keeps its bar), whose head is a title without a role line and whose current link has the start-edge bar, weight 600 and the accent icon. The items share the width equally, with a minimum `--tabbar-height` plus any browser-exposed bottom safe-area inset. It has a divider and the current marker on its top edge. The signed-in navigation follows the page content in keyboard order and has no wordmark. A title bar (`--color-rail`, at least `--topbar-height`, a divider below; it scrolls with the page and is not sticky or fixed, because it wraps and grows) shows the page title (`--text-large` 600, wrapping onto as many lines as it needs, never an ellipsis; the bar grows, at least `--topbar-height`), a small muted parent line above it when there is one, and a back icon button when the page has a parent.
- The rail ships in plan step 5a with one item per role plus the Profile menu; the other tabs arrive with their features. Admin: Teachers (opens `/admin`) and Profile. Teacher: Courses (`book` icon, `rail.courses`, opens `/teacher`, added by #115), Students (`people` icon, `rail.students`, opens `/teacher/students`, added by #35) and Profile; the Profile page's Back label for the teacher names Courses. Student: Home (`home` icon, `rail.home`, opens `/student`), Homework (`todo` icon, `rail.homework`, opens `/student/homework`, added by #494), Teachers (`people` icon, `rail.teachers`, opens `/student/teachers`, added by #36) and Profile. Students (teacher) is added by #35 and is now there; Home (student) is done (#134) and replaced the cabinet item. The student cabinet title (`cabinet.student`, as `CabinetPage` shows today) is the page heading (h1) of the student cabinet page, not a rail item; `cabinet.teacher` is gone, and the teacher page's h1 is the Courses title (`rail.courses`). `/admin` has one h1, "Teachers" with the count beside it on desktop and the count and primary action below the title bar on phones, and "Admin cabinet" (`cabinet.admin`) is no longer shown there (plan step 6a); desktop has no top bar. At every width the signed-in language choice is in the Profile menu.
- Profile is a menu button (`aria-haspopup="menu"`, `aria-expanded`, `aria-controls`) at every width, with a visible word. A small muted `chev-right` (`--icon-size-small`, `aria-hidden`) sits right of the `profile` icon in the icon row, the word centred under the icon (#201). On the rail it sits directly under the rail item, not pinned to the bottom; on `/profile` it has the current look (white surface, 3px accent bar, weight 600, accent icon) and `aria-current="page"`, and with the menu open the bar stays and the background is the sunken "menu open" fill. The menu opens to the right of the rail item on wide screens. On narrow screens it opens above the tab bar, aligning its right edge to the Profile button within the viewport inset. On a short screen it stays above the bar and scrolls internally when needed. Log out is in the Profile menu at every width.

### Page header

A flex row: the title and the count (muted) on the left, the page action on the right, `--space-block` below. The action is the accent primary ("Add teacher"), and quiet buttons may sit beside it in a `ButtonRow` (the teacher's "Join link" and "Add several" before "Add student"). Below `64rem` the action sits under the title bar next to the count and wraps under it when long. From `64rem`, a count and action that do not fit beside the title move together to the line below it; the action is not narrowed. The header is capped to the same width as its list. A page whose count or action arrives after loading keeps its line below `64rem`, so its arrival moves nothing.

### Data table

- Semantics: the table always carries explicit ARIA roles, because its component always changes the display of table elements (grid and subgrid on wide screens, block on phones) and Safari then stops exposing it as a table: `role="table"` on the table, `role="rowgroup"` on `thead` and `tbody`, `role="row"` on each `tr`, `role="columnheader"` on header cells, `role="cell"` on data cells. Header cells stay `th` with `scope="col"`. Columns: name with the email under it, status badge, time zone, row actions. A second shape serves the Students table: name with the email under it, native language, time zone, row actions, no status column. A third shape serves the Courses table: Title (a link to the course screen, accent text with `--underline-offset`), Language (the target-language line under it) and row actions. A fourth shape serves the admin's teacher page (the teacher's students): name with the email under it, native language, time zone, no status badge, no fit or actions column; spare width is shared 2 : 1 : 1 and the row ends at its last secondary column, so the Russian actions line below does not apply to it. A fifth shape serves the course screen's lesson list: Title (a `TextLink` to the lesson page, a muted position number in a fixed slot before the title, tabular figures, the title wrapping under the title and not under the number) and Actions (four muted word buttons: Rename, Up, Down, Delete; Up is disabled on the first row and Down on the last), and, in the Students section, the assigned students: Name (with a muted date line under it) and Actions (the one muted word button Unassign); the position slot is optional, as the students rows have no position number. In Russian the row buttons (four on the lesson list, Unassign on the students rows) sit under the title or the name when the main container is 72rem or less (at 64rem and wider). The names of the course page's assigned students are in regular weight, as the lesson titles are. In the Students table, while any shown row is invited (the student has not set a password), the row actions sit under the name from `64rem`: in Russian at every wide width, in English when the main container is `72rem` or less; with no invited row the table is as described above.
- Wide: one grid whose first and last tracks are the gutters, so a row's divider and hover fill run to the edge of the main area while the content stops at `--list-width`; no outer box, a divider above and below the table and between rows, `--color-surface` rows, hover `--color-surface-sunken` (a quiet control in the row: see States). Spare width is shared name 2 : status 1 : time zone 1 (Courses: title 2 : language 1). Header cells are `--text-small`, muted, 600. The left edge lines up with the page header.
- Issued link and "Just added": the issued-link box sits in its own row directly after the person's row (a teacher on `/admin`, a student on `/teacher/students`), one cell spanning all columns (`grid-column: 2 / -2` on wide, inside both gutters; a block on narrow), with the row and cell roles; its content is aligned with the name column and there is no divider between the person's row and its link row. The note under the link in the box is the owner's: the one-time note of the password links is role-neutral and ends with "your session" (ru «ваш сеанс»), because the same box serves both pages, and it stays on the password-link row. The teacher's join-link panel uses the same box as an inline panel under the page header, not as a row of the table, with its own label and expiry note, no Close button and its own actions after Copy. Its states with no link in it (loading, load error, no link) use `Panel` in `src/ui`: the same box (a `<section>`, surface fill, `--color-divider` edge, `--radius`, `--space-group` padding, at most `--content-width`); its optional `reserve` text keeps the height of the state that follows (a hidden copy of that text plus the room of a button below it), so nothing under the panel jumps. "Just added" is a neutral badge with the `check` icon and the words "Just added", on the name line after the name (it wraps under the name when narrow), on each pinned row at the top (one after a single add; on `/teacher/students` a bulk add pins every added student, in paste order).
- Narrow: the header row is visually hidden with the visually hidden technique (never `display: none`, see Semantics), so its cells stay in the accessibility tree; each row is a block with the name and status (Students and the teacher page's students: the native language) on the first line, the email and the time zone on the second (one layout below `64rem`, the time zone on the email line at every narrow width), the actions below (Courses: the title, the language with its target line, then the actions, each on its own line; lesson list: the number and the title, then the four buttons on their own line, on two lines in Russian when needed; course students rows: the name, the date line, then Unassign on its own line); dividers between rows, the table edge to edge.
- The narrow admin teacher table uses equal bounded columns, so every status starts in the same place. Its badges may wrap within their tracks (see Badge).
- Long lists: rows render in full at every width, an exception to `checklist.md` (lists above 50 items). `content-visibility: auto` breaks the columns from `64rem` (rows are subgrids of the table), and below it a scroll to the end stops short in WebKit, because rows get their real height only when near. A list that gets too long is paged.
- Search and paging ship on the admin teacher list and the teacher Students page (`SearchField`, `Pager`, `LiveStatus` and the `Toolbar` row in `src/ui`). A toolbar row sits between the page header and the table, on the header's gutters (`--space-page`, `--list-gutter` from `64rem`, `--space-group` below): a flex row, `justify-content: space-between`, `align-items: end`, with the search field (label above it) on the left and the top pager on the right; `--space-block` above and below it and the table. A second pager sits below the table, right-aligned. The pager is a `<nav>` named "Pages": a quiet icon-only Previous chevron, muted "Page n of m" (`tabular-nums`, numbers through `Intl.NumberFormat`) and a Next chevron; the ends are native `disabled`. With one page (or a search with few results) the pagers are not rendered and reserve no space. While a new view loads the old rows stay and the list area has `aria-busy="true"` (no spinner, no dimming). A search with no match shows muted wrapping text and a secondary "Clear search" button below it, with no table and no pager. A visually hidden always-rendered `role="status"` region (`LiveStatus`) announces the result after a search or page response. On phones the toolbar stacks full width (label, field, then the pager row with Previous at the start, the text centred and Next at the end).

### Short link list

For short lists (student home, the student's homework list): inset on wide screens, rows on the page background, capped to `--home-width` plus one `--space-group` each side so the text lines up with the headings; dividers and hover as wide as the content; rows have `--radius`. On phones it is a full-width band with dividers. Row: icon slot, name, state on the right (muted, `--text-base`). A course link has its name in accent and weight 600; a lesson row is a plain non-link row in regular weight (the open row is not a link until #135); a closed lesson has a `lock` icon, muted text and "Closed". The homework row has no icon slot: title (`--weight-strong`, `--color-text`), course and due line stacked at the left, `StatusBadge` at the right, top aligned; it is a plain non-link row until #495.

### Tree (lesson tree)

Built with the first builder issue (#116/#117). Rail-coloured pane, `--tree-width`, padding `--space-group`. Top: a "Course" label (muted, `--text-small`) above the course name (`--text-large` 600); at `80rem` and wider a "Hide" button (icon `sidebar` + word) on its own line above the name. Then a nested list:

- Lesson row: a chevron button (`aria-expanded`, `aria-controls`, `--icon-size-small`, turns 90 degrees when open) and the lesson name, a link that opens the lesson's first part; a muted state or count on its own line under the name. The current lesson is an expanded white tab (surface fill, `--radius`), its name 600.
- Parts: a list indented by `--tree-indent` with a `--border-width` guide line in `--color-tree-guide` on its left; part names start where the lesson name starts; part rows are `--row-action-size` high, muted `--text-small`, hover on the sunken fill and text colour. The current part is text colour, 600, with a 3px accent bar over the guide line (`aria-current`). Below the lessons: a quiet "Add lesson" button (icon + word).
- Closed lessons (student view) are muted with a `lock` icon.

### Builder

Three panes from `64rem`: tree (`--tree-width`) | outline (`--outline-width`, `--color-background`) | editor (the rest, surface, a divider on its left edge). The tree pane and the editor pane are sticky, as high as the viewport, and scroll their own content; the outline is in flow and scrolls with the document. This departs from "each scrolling alone" (a stop-list decision of #118): a scrolling outline pane would need a new scroll container and would break the `scroll-padding` that clears the phone tab bar.

- At `80rem` and wider the tree sits in place. "Hide" (icon `sidebar` + word, only at this width) collapses it in place and a "Show lessons" button replaces it; the same button opens it again.
- Between `64rem` and `79.999rem` the lesson tree is a modal drawer opened by a "Show lessons" button (icon `sidebar` + word), and the course appears as a small muted line above the lesson title. There is no "Hide" at this width. The drawer is a native `<dialog>` opened with `showModal()`, with the backdrop `--color-backdrop` and the rest of the page inert; it has its own close icon button (`close`, "×" at the top of the drawer, a universal symbol). "Show lessons" is under the backdrop while the drawer is open, so it never toggles it.
- The course screen (`/teacher/courses/:id`) is the lesson list with the Students section below it (an `h2` "Students", the quiet "Assign student" button under it, the assigned students as a table; Unassign opens a confirmation dialog with "Keep student" first and the danger "Unassign student" second): the `h1` is the course title (the Courses link's title until the course loads, else "Course") with the accent primary "Add lesson" (shown once the list has loaded); below `64rem` the title bar has the back button and the parent line "Courses". Each row's lesson title is a `TextLink` to the lesson page (`/teacher/courses/:id/lessons/:lessonId`) and comes first in the row's tab order; each row has Rename, Up, Down and Delete as muted words; Delete opens a confirmation dialog with "Keep lesson" first and the danger "Delete lesson" second. After a move or a delete focus goes to a named button, never `<body>` (Up or Down follows the moved row; a delete or a gone lesson moves focus to the next row's Rename, else the previous one's, else "Add lesson").
- Below `64rem` there is no drawer. The builder is two views, the outline and the editor, and to change lesson the back button in the title bar leads to a course screen with the lesson list. Focus: a tap on an item row (outline to editor) focuses the editor's item title (heading, `tabindex="-1"`); the back button of the editor (editor to outline) focuses the item row that was open; the back button of the outline (to the course screen, where it disappears) focuses the current lesson in the course screen's lesson list.
- Focus: opening the drawer focuses the current lesson or part in the tree. The drawer closes on Escape, on a tap or click on the backdrop outside it, on its close icon button and on picking a part; focus then returns to "Show lessons", the button that opened it. Collapsing the tree with "Hide" at `80rem` and wider moves focus to the "Show lessons" button that replaces it; at `80rem` and wider "Show lessons" (shown after "Hide") expands the tree in place and disappears, and focus goes to the current lesson or part in the tree, as when the drawer opens.

- Outline head: the lesson title (`--text-title`, the page title of the builder; on phones it is in the title bar) and "Rename" and "Preview" quiet buttons (icon + word). Parts are `--space-section` apart. A part head: the part name (600) with its item count (`--text-small`, muted); "Delete" (muted word) on the name line at the right; "Rename", "Up", "Down" (muted words) on a second line. On desktop several parts can show their actions at once (up to three): the part holding the selected item, the part with keyboard focus and the part of the last action; an empty part always shows its actions, so they are reachable without a pointer trigger. As built (#118), `useRevealedParts` keeps three sources: S, the part of the selected item (64rem and wider only); F, the part holding keyboard focus (a `focusin` that matches `:focus-visible`, so a mouse down never counts); A, the part of the last action (an item added, moved or deleted, a part renamed or moved, also when a part's "Rename" or "Delete" dialog opens or its "Up" or "Down" is pressed, so the head is still there when the dialog returns focus). A head shows its action lines when its part is in a source, or its items are none, loading or failed, or the width is below 64rem; otherwise the buttons are not rendered (not `opacity`), so they leave the tab order and the accessibility tree. When a click on a row, or a keyboard focus change, adds or removes action lines above a row, the window scroll is adjusted in a layout effect so the row stays within 1 CSS px of where it was (the outline scrolls with the document, so this is the window scroll, not a pane's); it holds only while the document has room above and below the row. Reveal is instant, no animation.
- Item row: a `button` row (no buttons inside): surface fill, divider edge, `--radius`; the type column is the type icon (`--icon-size`, muted) and the short type name (`--text-small`, muted, width `--type-label-width`, so the text of all rows lines up), then the item text (the first line, a gap shown as `___`, the answer options in bold), then metadata on the right (an audio length). Hover: sunken fill. Selected: `--color-accent-subtle` fill and a 3px accent bar over the left edge (in the chosen mockup the type icon also turned accent on the selected row; decided in the builder issues #116-#118). The text wraps and is never clamped. Phones have no selected row. After the rows: a quiet "Add item" button (icon + word) and, after the last part, "Add part".
- Item type picker: `--picker-width` wide, edge `--color-control-border`, `--shadow-overlay` when it floats; each entry is the type icon, the full name (600) and a muted `--text-small` line. "Add item" has `aria-expanded`. It is a popover to the right of "Add item", top aligned with it and flipped up when there is no room, on desktop, and an inline panel under the button without a shadow on phones. Roles and keyboard, decided in #118: a disclosure. "Add item" has `aria-expanded` and `aria-controls`; the panel is a `<ul>` named "Item type" of `li > button` (no menu or listbox role, no `aria-haspopup`), the same markup in both placements. Opening focuses the first entry (the APG disclosure moves no focus; this follows "Escape returns focus to its opener"); Escape closes it and focuses "Add item"; Tab or Shift+Tab out of the panel, an outside press and a second press of "Add item" close it; the anchor scrolling out of view closes it, and while the anchor is in view the panel follows it; crossing `64rem` closes it when idle. While a create runs the panel is locked (the pressed entry reads "Adding…", every entry disabled, none of those closes it). A failure leaves it open with a `role="alert"` banner at its bottom and focus on the pressed entry. Its focus ring is inset (`calc(-1 * var(--border-width-strong))`). The popover's position is `placePicker` in `src/ui/pickerPlacement.ts`.
- Editor: head: the type icon (muted), the item title (`--text-large`), "Item n of N in Part" (muted `--text-small`) and the word buttons "Up", "Down", "Delete" (muted); the whole line drops under the title when it does not fit (the title block keeps at least `calc(var(--reading-width) / 2)`, from `64rem` only). On phones "Delete" is on the title line at the right and "Up"/"Down" on the line below (the tab order follows: Up, Down, Delete from `64rem`; Delete, Up, Down below it). As built in #118 the phone editor view shows the title bar, whose back button "Back: <lesson>" leads to the outline (one history entry back when the page pushed the entry, else it replaces the entry with the outline address), then the head and the text box; "Up" and "Down" are disabled at the first and last item. Until #119 the body is the text read-only in a sunken `Content` box, in one column at most `--reading-width` wide, start-aligned. Closed lists of #118, one scenario and one shot each: item row IR1 to IR8, picker PK1 to PK9, part head PH1 to PH5, editor pane EP1 to EP6, editor head EH1 to EH6 and EV1, EV2, messages M1 to M6. Below: the form fields. The student preview is "How students see it", a `--color-surface-sunken` box in `--text-reading`. In the chosen mockup it sat below the fields, and beside them with the preview sticky when the editor was `50rem` or wider (an `@container editor` condition on `--editor-column-min`); decided in #119, the first item editor, which builds the editor footer and the "How students see it" preview. A phone shows the item type's name on a small muted line above the preview, in every language.
- Answer options: a three-column grid (the radio for the right answer, the text input, a Remove icon button ×), a column heading row, then a quiet "Add option" button (icon + word). A test item with no right answers has a two-column grid (the text input and Remove) and no column heading row.
- Decided and built in builder issue #116/#117 (the lesson page, #387): the tree states the mockup did not show. Per lesson the tree is collapsed or expanded, and an expanded lesson shows one of: loading (a muted "Loading…" row at the fixed tree width, `aria-busy="true"`, no skeleton), failed (a compact message with "Try again", in the tree's width), empty (one muted row "No parts yet.") or its part rows; another lesson's parts are requested when its chevron opens. The tree is never disabled as a whole and nothing in it is greyed out while a request runs. A course with no lessons has no lesson page, so the tree has no empty-course state and no "Add lesson". Open, decided in #118: autosave, including its failure state (the mockup showed only "Saved" and "Unsaved changes").
- Builder decisions of #387, updated by #118: from `64rem` the builder has three panes and the outline has the fixed width `--outline-width` (the token returns with the editor pane; below `64rem` the outline fills the width with `--space-group` gutters and a `--space-block` gap under the title bar; from `64rem` without an editor pane, as in the not-found state, it keeps the flexible column capped at `--content-width`). The limit of three action lines, the keyboard-focus trigger and the scroll compensation are built (see the part head above). The part name is a level-2 heading with `tabindex="-1"` (a focus target, not a tab stop) and the tab order follows the visual order: Delete, Rename, Up, Down. Delete moves focus to the next part's head (its name heading), else the previous part's head, else "Add part"; cancel and Escape return to that part's "Delete". A part row in the tree of the current lesson scrolls the outline to that part's head and focuses it; a part row of another lesson opens that lesson and does the same once its parts have loaded; in the drawer a pick closes it and focus returns to "Show lessons".
- Editor footer: "Save" (primary), "Discard" (secondary) and a status note ("Saved" with `check`, or "Unsaved changes", `--text-small`, muted). In the chosen mockup it was sticky at the bottom with a divider on top only while pinned over the form; on phones it sat above the tab bar, the buttons shared the width and the status note took its own line above them; decided in #119.

### Lesson and homework (student)

- The lesson pane (the same tree, with the student's current lesson open and closed lessons locked) is a sticky rail-coloured pane beside the text on wide screens; on phones an "In this lesson" disclosure above the text replaces it. #135 uses the tree from #116/#117 and covers only the lesson panel; the homework pages follow #422-#424 and #491-#496.
- The text column is `--reading-width`, centred in a white reading area, `--text-reading` on `--line-height-reading`; headings `--text-large`; an image keeps its own aspect ratio up to the text column width and is never upscaled, with the 4:3 frame (a muted placeholder with a `--icon-size-placeholder` icon) only until it has loaded; a caption in muted `--text-base`; audio is a native `<audio controls>` with a "Show transcript" `<details>`.
- Side panel: lesson: progress (a step bar, `--progress-height`, current step in accent, the rest `--color-divider`) and what is next; homework: the question list ("Your answers": number, state, link to the question) and "When you send". It sits beside the text from a main width of `59rem` (text column plus the page gutters plus `--side-panel-min`), at `--side-panel-now` wide (between `--side-panel-min` and `--side-panel-max`), with a left divider and the page background; it is sticky and scrolls inside. Below `59rem` it moves below the text; on a homework page "Your answers" then folds behind a disclosure button, and beside the text it is always open. White space around the text at 1920 stays.
- Homework: questions in a grid `--space-section` apart: a number column of `--control-height` (`--space-block` on phones) with the number in `--text-large` 600, a muted `--text-base` instruction, then the question text; inline answers are an inline select or a short input (`--answer-width`), and the full-sentence answer a textarea. Result lines are icon + word: right (success), not quite (danger), waiting for the teacher (neutral). A listening block is indented with the text and opened by a divider; it never uses the bar.
- Action bar: sticky at the bottom of the text area (above the tab bar on phones), a divider on top, progress and the saved note on the left, "Send to Anna" (primary, text only) on the right.

### Login and set-password

A band at the top (`--color-rail`, `--topbar-height`, divider below): the wordmark in `--text-large` 600 on the left and the language select on the right. The form is centred, `--form-width` wide, with its top at `--login-top-offset` (in the chosen mockup `12vh`, fixed per window, so an error banner grows the form downward only; decided in the login issue, plan step 7); labelled fields, one primary button, the help line muted. On phones the tagline is hidden and the form starts `--space-section` below the band. The band is a banner landmark above `<main>` (a `PublicFrame`, no heading), and the public language select lives in it, outside `<main>` and the form, as the first tab stop; set-password, the join page (`/join`), the email confirmation page (`/verify-email`) and the forgot-password page (`/forgot-password`) use the same band and form layout. Not found follows the frame: signed in it is the framed page (rail, or title bar and tab bar on phones), signed out the bare text page without a band. On signed-in pages the interface language choice is in the Profile menu, except on `/join` and `/verify-email`, which have no Profile menu and keep the band select.

## Layout and screens

- Wide is `64rem` and up (rail); narrow is below (tab bar, title bar). The page gutter is `--space-page` wide; narrow, the page padding is `--space-block` vertical by `--space-group` horizontal.
- No dead space: a data table's rows reach the edge of the main area and their content is capped at `--list-width`; the builder panes fill the window; the editor takes what is left; a text page is a text column plus a side panel. A page whose content is narrow by nature (login, the short student list) is centred or left-aligned and capped on purpose.
- Two list types: the data table (admin teachers; capped at `--list-width`; left-aligned beside the rail at 1920) and the short link list (student home and the student's homework list; `--home-width`).
- Forms and text pages (profile, not found) use `--content-width`; set-password uses `--form-width`, like login.
- At 360 every page fits without horizontal scroll (`specs/web-client` R7). The builder follows the same layout on phones: tree hidden, outline and editor as separate views, item reorder and delete inside the item view.
- Russian runs 20 to 40 percent longer: layouts absorb it with wrapping and fixed per-language widths (`--type-label-width`, the Russian admin actions' `72rem` container condition; the Students table with an invited row puts its actions under the name in Russian at every wide width and in English when the main container is `72rem` or less), not by truncating.

## Copy and languages

- UI copy is neutral, sentence case, second person, no apologies (project rules C1, C10).
- Item type names are nouns, from the catalogue of #545 (builder rows use the short name, the editor and picker the full one). English, full / short: Theory; Image; Audio; Video; Link; Embed; Gap fill / Gaps; List choice / List; Gap fill with a word box / Words; Multiple choice / Test; True or false / T / F; Number answer / Value; Written answer / Text; Matching / Match; Ordering / Order; Sorting into columns / Sort; Picture labels / Labels; Voice recording / Voice; Photo answer / Photo. Russian: Теория; Изображение / Картинка; Аудио; Видео; Ссылка; Вставка; Пропуски; Выбор из списка / Выбор; Пропуски со списком слов / Слова; Тест с вариантами / Тест; Верно или неверно / Верно?; Числовой ответ / Число; Письменный ответ / Текст; Соответствие / Пары; Расстановка по порядку / Порядок; Сортировка по столбцам / Группы; Подписи к картинкам / Подписи; Запись голоса / Голос; Ответ фотографией / Фото.
- Russian rail labels are short words chosen for the rail: Курсы, Ученики, Главная, Задания, Учителя, Ещё, Профиль; `hyphens: auto` is only the fallback. Russian uses "Учителя" everywhere (rail, page title, headings). The profile menu role is lowercase ("учитель").
- Quotes follow each language (ru «»); a language switch item shows its own language name in its own `lang`.
- In Russian copy a one-letter word is followed by a non-breaking space (U+00A0).
- Russian copy (#103, #102), one rule each:
  - Register: formal «вы» in lower case, neutral tone, sentence case; «Учителя» / «учитель», never «преподаватель»; «» quotes; `…` for the ellipsis («Загрузка…»); a non-breaking space (U+00A0) between a number and its unit («8 символов», «72 байт», «7 дней»); text wraps and is never truncated (see Layout and screens).
  - Verb forms: action buttons are verbs in the infinitive («Сохранить», «Войти»); messages are in the imperative («Обновите список»). The exception: «Отмена», «Новое приглашение» and «Ссылка для сброса пароля» are named by a noun.
  A busy label on a button is a noun too («Вход…», «Сохранение…», «Создание…», «Смена пароля…», «Деактивация…»): it names the process, and the ellipsis is the single «…».
  - No «пожалуйста», even where the English copy keeps "Please".
  - Glossary: учитель, ученик, администратор, учётная запись, деактивировать, ссылка для сброса пароля, часовой пояс, родной язык, кабинет, профиль; Вход (page title) / Войти (button) / Выйти; email = «Электронная почта»; session = «сеанс»; Reactivate = «Активировать снова».
  - The admin row buttons are «Новое приглашение» (active teacher without a password) and «Ссылка для сброса пароля» (teacher with a password).
  - Status badges agree with «учётная запись» (feminine): «Активна», «Ожидает пароля», «Деактивирована», «Только что добавлена» (students use the masculine «Только что добавлен»).
  - A name stays in the base case through a colon form: «Деактивировать: {{name}}?», «Ссылка для входа: {{name}}». Avoid demonstratives and possessives next to a name: «ученики будут откреплены от учителя», «На других устройствах сеансы завершены».
  - The password toggle's accessible name is «Показать: {{label}}» / «Скрыть: {{label}}», with the label in its visible case («Показать: Новый пароль»); it starts with the visible word (WCAG 2.5.3).
  - A role shown inside a name phrase is lower case: «Анна (учитель)».
  - Always write ё («учётная», «ещё», «введённые»).
  - Labels are not shortened to fit: a long Russian label wraps (a button pair may sit on two lines at 360 px). Admin row action labels stay at most 24 characters; a bundle test checks `adminTeachers.actions.*`.

## Accessibility

- `aria-current="page"` on the current rail item ("More" too when the page is one of its links) and on the current link in the "More" menu; `aria-current="true"` on the current part and the selected item; `aria-expanded` and `aria-controls` on every disclosure (tree chevron, "Show lessons" (the drawer button), "Add item", "Your answers", the profile menu button, "More").
- Error banners `role="alert"`, success and neutral `role="status"` (component rule of the banners issue). Icons that carry no information are `aria-hidden`.
- Use native keyboard behavior first (project rules C7). The profile menu follows the Menu rules above. The picker's roles and keyboard are decided in #118 (see "Item type picker"). Inside a dialog, Escape first hides a visible tooltip and leaves focus where it is, including when another control has focus. With the tooltip hidden, Escape closes an idle dialog and returns focus to its opener. A pending request keeps the dialog open. Escape also closes a menu, drawer or picker and returns focus to its opener.
- Target size: controls are `--control-height`; row icon buttons are `2rem` with a mouse, above the 24px floor (WCAG 2.5.8).
- Contrast: every text and control pair in Colour meets WCAG 2.2 AA; focus ring 3:1 on every fill it meets.
- Focus after actions. An item delete moves focus to the next item row in the same part, else the previous item row, else that part's "Add item"; a part delete moves focus to the next part's head (its name heading, `tabindex="-1"`), else the previous part's head, else "Add part". Picking an item type moves focus to the new item's first field (built by #119; until then, #118 moves it to the editor's item heading, the `h2` with `tabindex="-1"`, and on phones to the heading of the editor view). Closing the picker with Escape returns focus to its opener. After a Profile menu item: only an item that keeps the person on the page (the language switch) closes the menu and returns focus to the menu button. Profile opens the Profile page and focus goes to that page's heading (h1, `tabindex="-1"`). Log out opens the login page and focus goes to the login page's heading (h1, `tabindex="-1"`); when Log out is chosen, focus moves to the Profile trigger at once, and on failure the danger banner shows inside `<main>` under the h1 while focus stays on the trigger. A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element; then the delete rule applies. After a form request ends, in every form, focus returns to the control that had it when the request started (the field that submitted by Enter, or the submit button), else to the submit button, because Safari, Firefox on macOS and touch do not focus a clicked button; after a password change succeeds it goes to the submit button; a field error keeps the focus on that field (web-client R17), and where a spec names another target for a failure, that target wins (the Name field in "Add student", the email field on a taken email at join, "Assign" in "Assign student"); nothing is restored to a control that has left the page, and nothing is restored when the person moved focus to another control during the request. When the pressed control disappears, focus moves to a named target, never to `<body>`; a view change focuses the new view's heading unless a rule names another target (picking a part in the drawer returns focus to "Show lessons"). An in-app arrival at `/login` (a link, Back or Forward) focuses its heading; a redirect or a session end moves no focus, apart from a successful startup retry (web-auth R2-S7) and the Log out focus above (web-auth R17). A query-only change made by a page's own controls (a search commit, a pager press) is not a view change: the app frame does not move focus to the heading, and the page keeps focus where it was (typing keeps it in the search field; a pager press keeps it on that button, or moves it to the other chevron of the same pager when the pressed one became disabled; "Clear search" moves it to the field; when the pager the focus was in is gone, it goes to "Try again" or the field, never `<body>`). Back and Forward within the same path follow the same rule. A link to the same path with another query is still a view change and focuses the heading.
- Every sticky or fixed bottom bar (phone tab bar, homework action bar, builder editor footer) reserves its height on the scrolling container with `scroll-padding-bottom`, at every width and pointer type (WCAG 2.4.11). On signed-in phone pages the app uses the measured tab bar height, including any bottom safe-area inset, for document scroll padding and end-of-content clearance. The phone title bar scrolls with the page, so it needs no scroll padding.
- Content blocks in a lesson carry the course's `lang`; the UI carries the UI language (#102 carries #172's acceptance: the page `lang` is the UI language, with tests).

## Departures from the project rules

These follow from the engineer's decisions; this file ranks above `project-rules.md` (C0). The stale lines in `project-rules.md`, the product brief and `visual-criteria.md` are brought in line in the same PR as this file.

- C5 and C21 (the one `--radius` and `--shadow-card`): the radius is the new `0.25rem`; `--shadow-card` is replaced by `--shadow-overlay` (overlays only); the renames in the rename map are decided. A frontend-implementer may rename as that map says without stopping.
- C9 and C18 (a control is not smaller than `--control-height`): `--control-height` is `2.5rem` with a mouse and `2.75rem` on touch; row icon buttons are `2rem` with a mouse. The 24px floor is still met.
- Base rules ("a font is exactly one `var(...)`", "custom properties only in `tokens.css`") are unchanged.
- Shadow: the vendored sources `refactoring-ui.md` and `refactoring-ui-patterns.md` advise a `--shadow-card` card; this file wins: shadow only on overlays.
- Inline style: project rules forbid it. The exceptions cover runtime geometry for overlays and phone tab bar clearance. The position helper in `src/ui` sets tooltip, menu and picker geometry from code with `style.setProperty`. The signed-in frame uses the measured phone tab bar height for scroll padding and content clearance.
- The product brief's Devices line said teacher editors are designed for desktop; the builder here follows the same layout on phones, and the line is corrected.

## Deferred

- Item type names, including the "verbs" objection to Pick and Type ("Answer" would clash with students' answers): #118, #120.
- The right answer after a wrong pick, blank answers on send, the transcript: #126, #135.
- The homework concept and due dates: #422-#424, #491-#496.
- The roles and reading-list workflow: open, needs the code owner.
- The "(optional)" marker: its own change (#165).
- Dark mode.
- The mockup-only behaviours listed above and the open builder items: decided in the issues named where each appears.

## Redesign plan

Order of the issues to file after this change. The builder, student home, lesson and homework are not built (#115-#120, #134-#136, #56, #126): they get the rules above, not redesign issues, and the first screen of each follows this file when its feature issue builds it. The feature issues #115-#120, #132, #133, #138, #134 and #135 depend on #196, #197, #199 and #201 (steps 2, 3a, 4a and 5a); the builder issues #115-#120 also depend on #202 (step 5b). The real app today is login, set-password, admin teachers, profile, not found and the cabinet stubs.

0. #102 (locale switch), then #103 (Russian), land first; #102 carries #172's acceptance (the page `lang` is the UI language, with tests); the content language goes with #114.
1. The shared icon set in `src/ui` (only `PlusIcon` exists today), first, because the steps after it use icons. It also adds the new role-named tokens `--icon-size`, `--icon-size-small` and `--icon-size-rail` (project rules C3) to `tokens.css`, and moves `PlusIcon` (sized `1em` in `PlusIcon.module.css` today) to the 20-unit, 1.75-stroke geometry, with before and after screenshots; its `design.md` asks for a before set (see the rename map). The steps after it use icons: the select chevron (step 2), badge and banner with icon + word (3b) and the Dialog close button (3b).
2. Tokens: `frontend/src/styles/tokens.css` and `base.css` to the values above, including the page, gutter and layout tokens (the icon size tokens are already added by step 1); the rename map across `src/ui` CSS in the same PR with before and after screenshots (its `design.md` asks for a before set, see the rename map); folds #168. Because the rename has no aliases, this step also removes the Button `success` variant (green becomes the accent primary), reworks the select chevron (`Field.module.css` uses `--arrow-width`; it becomes an inline icon from step 1; #86) and removes the shadows: dropping `--shadow-card` touches `List`, `StatusMessage`, `AppHeader` and `IssuedLink`, so their shadows go in this step.
3. Primitives:
   - 3a (#197): the rest of buttons (role classes, muted Delete; no green Button variant) and fields. It owns the button Loading state (the busy-label rule: the button reads "Saving…", "Sending…" or "Signing in…" while a request is in flight) and the field error (`aria-invalid`, icon), and it builds the icon-led language select, which redefines `web-client` R13's gap. Specs and tests affected: `web-auth` R1-S4 (`App.test.tsx`, it reads the submit button by its idle name while a login is in flight); `web-profile` R2-S8 and R3-S9 (`ProfilePage.test.tsx`, the same for "Save" and "Change password"); `web-admin-teachers` R2-S5 (`AdminTeachersPage.test.tsx`, `submitButton()` reads the dialog's submit by its idle name); `web-client` R13 and its scenarios R13-S1 to R13-S4 (`selectArrow.spec.ts`). #165 is separate.
   - 3b (#198): badge, banner (icon + text; it owns `role="alert"` on error banners), empty state, "Loading…", Dialog (its close button is built here as a plain button with the icon and `aria-label`; `IconButton` in 4a adopts it later), IssuedLink. Specs and tests affected by `role="alert"`: `web-client` R12 (the login page's "backend cannot be reached" warning is a danger banner; `pages.test.tsx` finds it by role `status`: R12-S2, R12-S4 and the other tests that look for the warning); `web-client` R17 (the "no form message" guards look for `role="status"` and would stay green with an error banner on screen, so each must also check `role="alert"`: R17-S1 in `AdminTeachersPage.test.tsx`; R17-S2 in `App.test.tsx` (two), `SetPasswordPage.test.tsx` and `ProfilePage.test.tsx` (three); R17-S5 to R17-S7 in `fieldErrors.spec.ts`); `web-profile` R2-S6 and R3-S8 (`ProfilePage.test.tsx` finds the error by role `status`).
4. New components:
   - 4a (#199, depends on 3a #197 and 3b #198) adds Tooltip, IconButton and Menu. Dialog Close adopts IconButton, and a browser fixture exercises Menu before Profile integrates it in 5a.
   - 4b (#200, depends on 5a #201): page header and data table components, after 5a (which sets `container: main`) and before 6a.
   The lesson tree comes with #116/#117.
5. App frame:
   - 5a (#201): the desktop rail and the Profile menu (name and role from `/api/me`, no backend change; on desktop Log out and the language select move into the menu and there is no top bar; below `64rem` the current header stays, with its Log out and language select, until 5b). It also builds the rail wordmark (plain text, not a link) and the inset focus ring for rail items, and it owns the decision on the language choice in the Menu (a labelled group of two `menuitemradio` items; new keys `uiLanguage.menuLabel`, `rail.label` and `rail.teachers`; the Profile trigger sits directly under the rail item) and `container: main`; 4b (#200) and 6a (#203) depend on it. Specs and tests affected, which 5a breaks at `64rem` and wider: `web-auth` R3 (the header shows the name, a "Profile" button and a "Log out" button; R3-S1, R3-S2), R4 (R4-S1 to R4-S3, the "Log out" button) and R5-S10 (the teacher's name in the header); `web-profile` R1 (the cabinet header and "Back to cabinet"; R1-S1, and R1-S4 which presses "Back to cabinet") and R2 (its header clauses; R2-S2, R2-S6); `web-client` R17-S6 and R17-S7 (`fieldErrors.spec.ts` presses the header's "Profile"); the e2e `auth.spec.ts`, `profile.spec.ts`, `fieldErrors.spec.ts` and `selectArrow.spec.ts` (they click the header's "Profile" or "Log out"), and the unit tests `App.test.tsx` and `ProfilePage.test.tsx` (header buttons, `headerHas`, R1-S4). On desktop "Back to cabinet" is replaced by the rail's first item (Teachers for admin, Courses for teacher, Home for student), so 5a removes "Back to cabinet" at `64rem` and wider; below `64rem` it stays until 5b;
   - 5b (#202): the phone tab bar and the title bar with the back button; it removes the old header, so Log out and the language select reach phones through the Profile menu, and the title bar's back button replaces "Back to cabinet". Specs and tests affected, which 5b breaks below `64rem`: `web-auth` R3 (the header shows the name, a "Profile" button and a "Log out" button; R3-S1, R3-S2), R4 (R4-S1 to R4-S3, the "Log out" button) and R5-S10 (the teacher's name in the header); `web-profile` R1 (the cabinet header and "Back to cabinet"; R1-S1, and R1-S4 which presses "Back to cabinet") and R2 (its header clauses; R2-S2, R2-S6); `web-client` R17-S6 and R17-S7 (`fieldErrors.spec.ts` presses the header's "Profile"); the e2e `auth.spec.ts`, `profile.spec.ts`, `fieldErrors.spec.ts` and `selectArrow.spec.ts` (they click the header's "Profile" or "Log out"), and the unit tests `App.test.tsx` and `ProfilePage.test.tsx` (header buttons, `headerHas`, R1-S4). Partly #57.
6. Admin teachers (`AdminTeachersPage.tsx`):
   - 6a (#203, depends on 5a #201): restyle with the current data. `/admin` has one h1, "Teachers" with the count beside it; "Admin cabinet" is no longer shown, so `auth.spec.ts:112-114` (R5-S10 looks for the admin cabinet heading) and `App.test.tsx:74` (R2-S2 looks for the admin cabinet title) change; no spec scenario names that heading. The issued-link row and the "Just added" badge change `web-admin-teachers` R2-S1 and R3 ("inside that row"), R2-S8 (the "just added" label) and R3-S6, with `AdminTeachersPage.test.tsx` and `adminTeachers.spec.ts` (R2-S1). The dialog buttons "Keep active" and "Deactivate" change `web-admin-teachers` R4-S2 and R4-S3, which say "Confirm" and "Cancel" (the tests read the buttons by i18n key, so they follow the translation file; the scenarios change);
   - 6b: search and paging, a new issue with the backend change;
   - optional folds: #73, #157.
7. Login, set-password, not found; #87 and #89 only when they touch the same lines. Done (#205).
8. Profile page.

Small review items go to the issue that touches the code:

- 4a: the space before a full stop after a control and the 2rem row focus ring meeting the border (moved from 3a); a tooltip's text always matches its trigger's current label; a tooltip never covers the row below its trigger's row.
- 5a: the Russian Profile-menu role lowercase.
- 7: the login subtitle width and break (done, #205).
- Builder, #116-#118: the "Item n of N" position, the part actions; the tree's part names wrap within the fixed `14rem` tree width without overlapping the next row; "Hide" sits on its own line above the course name; type labels fit the longest name in each language.
- #134 and #135: the To-do icon size and alignment, the 13px student text, the lesson and homework page title inconsistency, the checked result shown three times, the Russian 360 admin status badge position (the last one in 6a).
- #119 (builds the preview): the phone type name above the preview.
