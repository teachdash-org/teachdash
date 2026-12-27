# Design

## Context

`ui/Button` draws one `button`; a `rowAction` with a `busyLabel` holds the shown label and, hidden, the busy label in one grid cell that starts at the icon's side, so the kept width is inside the button, after the label. The global `:focus-visible` rule (`styles/base.css`) and the quiet hover and pressed fills paint the whole button. See proposal.md for the problem. Only `/admin` ("New invite link" / "Password reset link", "Reactivate") and `/teacher/students` ("Password reset link" / "Send invite again") pass both `rowAction` and `busyLabel`; all of them are `variant="quiet"`.

## Goals / Non-Goals

**Goals:** an even focus ring, hover fill and pressed fill around the shown icon and label; the same box, hit area and content position idle, focused and busy.

**Non-Goals:** other buttons, a ring while busy, any change of the width kept for the busy label, of copy or of the pages.

## Decisions

### D1 An inner face carries the ring and the fills (B2)

Only for a quiet row button (`variant="quiet"` and `rowAction`) with a `busyLabel`, the `button` is the invisible hit area with today's size and an inner `span.face` around the icon and the shown label carries the ring and the fills; the hidden reserve shares the grid cell.

Rejected:

- A1, centre the label: it detaches the icon (the icon-label gap grows from 8 to 27 px, en invite) and is still lopsided.
- A2, centre icon and label: the icons indent by half the spare width, unevenly per row, and the content jumps when a request starts.
- B1, the kept width outside the button: the button grows while busy, against R29, R29-S2 and `design-code.md#States` "Loading".
- A CSS-only face (`display: contents` and an absolute pseudo-element): it mis-centres the label by 7.5 px where the hidden label has more lines, which fails R29-S8.
- C, shorter busy copy: fragile, even only while every busy label is shorter than its idle one.

### D2 The hover and pressed fills move with the ring

A fill on the whole button would have the same lopsided blank and disagree with the ring. The hit area stays the whole button (proposal D7), so a pointer in the kept width lights the face.

### D3 Forced colours show two rings

The button keeps the global outline with a transparent colour, never `outline: none` or `outline: 0`. In forced-colours mode the system paints transparent outlines, so the button's ring shows around the face's ring. Accepted (proposal D3), as for the current rail item. At rest the border that the system paints there is the face's, so it hugs the icon and label too (proposal D13). The R29 sentence excepts forced colours (proposal D10), and R29-S10 is stated with them off.

### D4 Scope inside the shared `Button`

The face applies only to a `variant="quiet"` `rowAction` button with a `busyLabel`, the one variant used that way today (proposal D4 as narrowed by D11, constitution §7); no page is edited. A row action of another variant with a `busyLabel` keeps today's markup and look, so an on-accent or danger label is never left on an unfilled face. Form submits, the password toggle, other `reserveLabel` buttons, row actions without a busy label and `ButtonLink` keep today's markup and CSS.

### D5 Implementation constraint (from the research; not spec text)

**B2 shape that keeps the tests (implementation constraint, not spec text):**
- `button.rowAction[data-faced]` (an attribute, not a class: proposal D12; padding 0, no border, transparent, one grid cell) > `span.face` [svg, `span.labels` > `span.label`] + `span.ghost` [the other label: `span.busyReserve[data-label]` idle, `span.inactive` busy].
- This keeps `:scope > span > span` = shown + hidden, and `svg + span > span` = the shown label with the class names of `ButtonLink`'s label, which web-teacher-students/R7-S1 compares (proposal D14). Without an icon the face and the ghost keep no room for one (proposal D15). In the busy state put `aria-hidden` on the ghost wrapper: `Button.test.tsx:120-123` takes the first span whose text is the idle label.
- `.face`: the button's padding (with the icon-led start inset `calc(var(--space-group) - var(--button-icon-inset))`, which the faced button no longer applies), the `--space-inline` gap, border width and radius, the `.button` `transition` with `transition: none` under `prefers-reduced-motion: reduce` (neither is inherited), `justify-self: start`, stretched height, `align-items` and `align-content: center`; `.labels` keeps `align-self: baseline`. Measured: width, height, icon, label and row baseline identical.
- Tokens: `--space-group`, `--button-icon-inset`, `--icon-size`, `--space-inline`, `--border-width`, `--radius`, the three focus tokens and the existing fill colours. None added or changed.

Also:

- The rules that reach the icon and the label through the button (`.rowAction:not(.danger) > svg` for the muted icon, `.quiet[aria-disabled='true'] > svg` for the dimmed icon, `.rowAction > .labels` and `.withIcon.rowAction > .labels` for the baseline) must still apply inside the face.
- **Specificity.** `.quiet:hover…`, `:where([data-hover-row]) .quiet:hover…` and `.quiet:active…` paint the button itself (the same kind of rule exists for `.dangerText`). Their faced-button override must win over them, so that the faced button paints no fill in any state; the face takes the quiet fills, with the `[data-hover-row]` surface fill on hover and the pressed fill winning over it. The existing selectors stay as they are.
- `styles/cssRules.test.ts` (R27-S7) allows `:hover` only inside the one `@media (hover: hover)` block of `Button.module.css`, so the face's hover rules go there.
- Fills follow the button's state (`button:hover`, `button:active`, not the face's own), so the whole hit area lights the face; a disabled button gets no fill.

### Other requirements

- **web-client/R27-S8** is reworded (proposal D9): in a faced button the icon is first in the face. Its existing tests render no faced button and stay as they are.
- **web-client/R30-S1 stays true:** `base.css` keeps its one `:focus-visible` rule, no CSS file gets `outline: none` or `outline: 0`, and the elements it tabs through (login and not-found pages) are not faced buttons. A faced button still computes a 2px solid outline at 2px offset; its colour is transparent and the face draws the visible ring with the same tokens (R29-S10), as the current rail item does.
- **web-client/R38-S7 stays true:** its "Rename" has no busy label, so it is not faced and takes the surface and neutral fills itself. For a faced quiet button in a hovered row, the R38 rule "takes the surface fill on its own hover" holds on its face.
- **web-client/R29-S2 and R29-S8 stay true:** the button's size and the two labels in one grid cell are unchanged; the centring is kept (measured in the research prototype; at one forced width, 160 px, the height differs, 48.8 against 51 px).
- **web-client/R45-S4 stays true:** the `rowAction` branch still wins over `reserveLabel`.

### Overlap with #1324

Draft #1324 changes `StudentsPage.tsx`, its test and `web-teacher-students` R1, R3, R7 and R11. This change edits no file and no requirement of those.

## Risks / Trade-offs

- [On `/admin` a pointer up to about 51 px right of "New invite link" lights the face and activates the button] → the same target as today; only the highlight is narrower (proposal D7).
- [A later or missed rule paints the faced button, so a hovered row shows the wide box and the face] → the override above, checked by the unit CSS test and the Playwright test.
- [Two rings in forced colours] → accepted (D3).
- [e2e runs on `main` only; a DOM that breaks the sweep selectors of `busyButton.spec.ts` turns `main` red] → the D5 shape keeps `:scope > span > span`.
- [The visible gap to "Deactivate" on focus or hover is wider where the spare width is] → nothing is drawn at rest.
- [Real Safari, Firefox and Windows forced colours were not checked] → live-check items for Safari and for forced colours.

## Migration Plan

None: frontend only, no Flyway migration, no new dependency. Undo by reverting the `Button.tsx` branch and the CSS.

## UI design

### Screens touched

`/admin` (admin) and `/teacher/students` (teacher), quiet row actions with a busy label, through the shared `Button`.

### Layout (desktop and 360 px)

No layout change at 1280 or 360: button widths, heights, icon and label positions and the `ButtonRow` gap stay. Actions sit beside the name on wide screens and under it below 64rem, as today. The widest affected button is 256.8 px of 336 px available at 360, so no affected label wraps in today's app.

### States per screen

- Empty, load error, loading of the page, success: unchanged.
- Idle: as today.
- Focus: ring around the face. Hover and pressed: fill on the face.
- Disabled and busy: `--opacity-disabled`, busy label in the face, no ring, no fill, no movement. After the request the page puts focus back on the row's button as today.

### Copy (i18n keys and text)

None: no key and no text changes.

### A11y

Focus order, keyboard handling, accessible names and `aria-*` are unchanged; the hidden label stays `aria-hidden`. The visible ring is on the face; the target stays the whole button at `--control-height`. Forced colours show two rings (D3).

### Components and tokens

Reused: `ui/Button`, `--space-group`, `--button-icon-inset`, `--icon-size`, `--space-inline`, `--border-width`, `--radius`, `--border-width-strong`, `--color-focus-ring`, `--focus-offset`, `--color-surface`, `--color-surface-sunken`, `--color-neutral-background`. New or changed component or token: none. Nothing under `.agents/design/` changes; `design-code.md#States` does not name this inner ring, and the rule is recorded in web-client R29 (proposal D6).

### Visual plan

**Screen `/admin` (admin), row actions**
- Hierarchy: unchanged. Teacher name primary; status and time zone secondary; quiet `--text-small` row actions tertiary, "Deactivate" in danger text.
- Idle: identical to today (icon at the start of the reserved width).
- Keyboard focus: `--border-width-strong` `--color-focus-ring` ring at `--focus-offset`, `--radius`, around the face (same padding both sides, full button height).
- Hover: face fill `--color-surface` in a hovered row, `--color-surface-sunken` otherwise. Pressed: `--color-neutral-background` on the face.
- Busy: `--opacity-disabled`, busy label in the face, no ring, no fill, no movement.
- Layout and density: unchanged at 1280 and 360; `ButtonRow` gap unchanged; no new tokens.

**Screen `/teacher/students` (teacher), "Password reset link" / "Send invite again"**
- Same rules. Idle, focus and hover look as today (the idle label fills the width).
- Busy: as today; "Creating link…" starts where the idle label started.
- "Dictionary", "Change email", "Remove": untouched.

**Not affected:** other `rowAction` screens (courses, vocabulary, imports), form submits, the password toggle, other `reserveLabel` buttons.

### Live-check items

- `/admin`, admin, ru, 1280: Tab to «Новое приглашение», «Ссылка для сброса пароля», «Активировать снова»: ring even. Other locale.
- `/admin`, admin, en and ru, 360: same ring; icons stay aligned under the name; no horizontal scroll. Phone width.
- `/admin`, admin, en, 1280: activate by keyboard (Enter); busy label without movement; ring returns on the idle button afterwards. A transition, not a still.
- `/admin`, admin, en, 1280, browser zoom 150 %: press "New invite link": the button and "Deactivate" beside it do not move when the busy label appears. Shots and Playwright emulation do not round borders to device pixels.
- `/teacher/students`, teacher, ru, 1280 and 360: focus and busy unchanged; nothing shifts. Other locale and width.
- `/admin`, Safari (keyboard): no leftover lopsided ring while busy. Browser not covered by shots.
- `/admin`, admin, en, 1280: hold the mouse button down on "New invite link", then move off the button before releasing (no request starts): the pressed fill is on the face only. A held pointer state, no shot.
- `/admin`, admin, en, forced colours (browser emulation, or a Windows contrast theme): Tab to "New invite link": both rings show (the button's and the face's). A system mode not covered by shots.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `design-code.md#States`: "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used."
- `design-code.md#States`: "the current item shows the outline around its icon instead, at no offset, and its own outline is transparent (forced-colors mode draws it)" (rail; the precedent for an inner ring).
- `design-code.md#States`: "Hover: one step. Primary goes to `-hover`. Secondary, quiet and row-action controls take the `--color-surface-sunken` fill [...] In a hovered data table row, which is itself sunken, a quiet control's hover fill is `--color-surface`; the pressed fill stays `--color-neutral-background`. [...] Hover is applied only under `@media (hover: hover)`."
- `design-code.md#States`: "Active: one more step [...], with no layout shift."
- `design-code.md#States`: "Loading (a request in flight): the button is disabled, its label becomes the progressive form [...], `aria-busy=\"true\"`, and its width does not change, because the width of the longer label is reserved while idle, so the layout does not jump."
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Height `--control-height`, padding `0 var(--space-group)`, weight 600, `--space-inline` between icon and word."
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Admin row actions are icon + word at every width, in `--text-small`, icon muted, hover on `--color-surface` [...] English actions sit beside the name and never wrap there; [...] On narrow screens they always sit under the name."
- `design-code.md#Tokens/Controls and icons`: "`--button-icon-inset` | the empty margin inside an icon box; subtracted from the start padding of an icon-led button".
- `design-code.md#Space and shape`: "Buttons never touch fields, cards or each other"; "Transitions: background-color, border-color, color and opacity only, `--duration-fast`."
- `design-code.md#Accessibility`: "Target size: controls are `--control-height`; [...] above the 24px floor (WCAG 2.5.8)." and "focus ring 3:1 on every fill it meets."
- `project-rules.md#Resolved conflicts`: C3 "Tokens only"; C5 no existing token changed; C9 "The touch target floor is 24 CSS px".
- `refactoring-ui-patterns.md#Interaction states`: "Active (pressed): stronger than hover, with no layout shift." and "Loading: [...] keep the layout size".
- `refactoring-ui-patterns.md#Icon usage`: "align the icon centre with the text centre, with a consistent gap (`--space-inline`)".
- `visual-criteria.md#5. Alignment`: "Is any element off by a few pixels, or is text not optically aligned with icons and controls?"
- `visual-criteria.md#6. Density`: "Do empty, loading and error states keep the layout steady, with no jumps?"
- `checklist.md#Focus States`: "Interactive elements need visible focus"; "Use `:focus-visible` over `:focus`".

### Shot list

1. Full: `/admin`, en, keyboard focus on "New invite link" (the issue's case).
2. Full: `/teacher/students`, en, keyboard focus on "Password reset link" (issue asks for a retake; expect no visible change).
3. Crop: same button as 1, "before" from `main` (the look changes).
4. Crop: `/admin` focused "Reactivate" on a deactivated teacher (the #926 path).
5. Crop: `/admin` hovered row, pointer on "New invite link" (hover shot: face fill).
6. Crop: `/admin` busy "Creating invite link…" (nothing moved; no ring).
- Two full shots only, not 3 to 5: the change shows only on the two screens that use this component state, so there is no third screen to shoot.
- `/admin` idle: no shot: unchanged, and visible in the other rows of shot 1.
- `/teacher/students` idle: no shot: unchanged (the idle label fills the kept width), and visible in the other rows of shot 2.
- `/teacher/students` hover and busy: no shot: the same rule as shots 5 and 6 in the same component; the Vitest CSS test covers the fill, the live check the busy state.
- Pressed: no shot: the Vitest CSS test (the fill targets `.face`), the Playwright test of R29-S10 (pressed) and the held-pointer live-check item on `/admin`.
- ru and 360: no shot: the live-check items above and the `main` Playwright geometry test.
