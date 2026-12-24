# Design

## Context

See proposal.md. Today every confirmation builds its body from `Text` (muted) inside `ui/Dialog`, puts its danger `StatusMessage` above `DialogActions`, and no dialog sets `aria-describedby`. The native `<dialog>` is centred by the browser and is itself the scroll container, so a new banner moves the buttons down by about half its height. `DataTable.module.css` fills a hovered row with `--color-surface-sunken`, the same token as the quiet button's hover.

No Flyway migration, no new dependency, no API change.

## Goals / Non-Goals

**Goals:** a new confirmation gets the description, the colour and the position by passing `body`, and the error place by passing `error`; no layout code in JS.

**Non-Goals:** form dialogs; a `ConfirmDialog` that owns the buttons; `IconButton` hover in a row (no row uses one).

## Decisions

### 1. The `Dialog` API (D1)

- `body?: string | string[]`: rendered first in the content, one `<Text tone="body">` per paragraph, inside a plain `div` with a `useId` id. Passing it also sets the `confirmation` class on the `<dialog>`.
- `describeBody?: boolean`, default true: the `<dialog>` has `aria-describedby={bodyId}` when `body` is passed and `describeBody` is true, otherwise no attribute.
- `error?: string`: after `children`, so after `DialogActions`: a wrapper `div` (class `error`, holds the ref) with `<StatusMessage tone="danger">`, mounted only while there is text, so `role="alert"` announces as today (D8).

Form dialogs pass none of the three and render as today.

| Caller | `body` | `describeBody` | `error` |
|---|---|---|---|
| `ui/RestartDialog.tsx` (item, lesson) | `text.body` translated | default | `message` |
| `pages/UnassignStudentDialog.tsx` | body | default | `error` |
| `pages/RemoveStudentDialog.tsx` | body | default | `error` |
| `pages/JoinLinkPanel.tsx` (turn off) | body | default | `dialogError` |
| `pages/AdminTeachersPage.tsx` (deactivate) | body | default | none (closes, list alert) |
| `items/rowList/RemoveRowDialog.tsx` | `body` | default | none |
| `pages/ItemDialogs.tsx` `DiscardChangesDialog` | body | default | none |
| `pages/ItemDialogs.tsx` item delete | `[position line, body]`, in this order | `false` | `error` |
| `pages/LessonDialogs.tsx` `DeleteDialog` | body | its own new prop, default `false` | `error` |

`DeleteDialog` serves lesson, part and course delete. Only `DeleteCourseDialog` passes `describeBody` (D6), so lesson and part delete (`PartDialogs.tsx`) stay undescribed (owner 1). `DeleteImpactLine` stays a child, after the body and outside the described element.

Alternatives rejected: a bare `describedBy` id (each caller makes the id, colours its text and reorders its JSX, and it is easy to forget); a new `ConfirmDialog` owning the buttons (removes more duplication, a larger refactor than #869 asks).

### 2. Text colour (owner 2, D5)

`Text` gets `tone?: 'body'`, a class with `color: var(--color-text)`. `Dialog` uses it for the body and `DeleteImpactLine` for the count line, so the existing `line.className === body.className` assertions stay true. The `Text` default stays muted everywhere else. Rejected: `strong` (also sets weight 600); a descendant rule in `Dialog.module.css` (would reach form hints).

### 3. Anchored top (owner 4, D2)

```css
.confirmation {
  margin-block: var(--login-top-offset) auto;
  max-height: calc(100% - var(--login-top-offset) - var(--space-group));
}

@media (max-height: 30rem) {
  .confirmation {
    margin-block-start: var(--space-group);
    max-height: calc(100% - 2 * var(--space-group));
  }
}

.error {
  margin-block-start: var(--space-block);
}
```

The `.confirmation` rules come after `.dialog`, which has the same specificity; the inline `auto` margins stay, so the dialog stays centred horizontally. `max-height` keeps the box inside the window and the dialog scrolls inside itself. All confirmations are anchored, with or without a request error. Rejected: pinning at the centred place from JS after `showModal()` (no visible change while closed, but layout code, a resize handler and a computed `max-height`); `--space-section` as the offset (looks stuck to the top).

### 4. Error in view in a short window (D4)

In `Dialog`:

```ts
useEffect(() => {
  if (error) errorRef.current?.scrollIntoView?.({ block: 'nearest' })
}, [error])
```

`?.()` because jsdom has no `scrollIntoView`. The order with the caller's refocus differs, and both end with the alert in view:

- Callers with `useRefocusAfterError`: `useSubmit` sets the error and `submitting: false` in one batch, and a child's effects run before its parent's, so the scroll runs first and the refocus second. After the scroll the buttons are still visible, so `focus()` does not scroll the alert away.
- Turn off join link: `JoinLinkPanel` focuses in a `useLayoutEffect`, which runs before the `useEffect` of `Dialog`, so the focus runs first and the scroll after it. The scroll is last, so the alert is in view whatever `focus()` scrolled.

R50-S6 asserts the alert after focus is back. `useRefocusAfterError` does not change. A retry clears the error at once and the dialog shrinks from the bottom; where it was scrolled, the scroll position clamps and the buttons move back, which D4 allows.

### 5. Hover in a data row (owner 3, D7)

`DataTableRow` puts `data-hover-row` on its data `tr` only, not on the follow row. In `Button.module.css`, inside the existing `@media (hover: hover)` block, after the secondary and quiet hover rule:

```css
:where([data-hover-row]) .quiet:hover:not(:disabled):not([aria-disabled='true']) {
  background: var(--color-surface);
}
```

`:where` adds no specificity: the rule beats the generic quiet hover by source order, and the later `.quiet:active` rule, of equal specificity, still wins, so pressed stays `--color-neutral-background` with no `!important`. Without `:where` the hover rule would beat the pressed fill. `ButtonLink` quiet shares the class. `dangerText`, `muted`, focus without hover, disabled and `aria-disabled` are unchanged.

The follow row has no hover fill, so a rule on a bare `tr` would make a quiet control there white on white. Rejected: a custom property on the row (custom properties are defined only in `tokens.css`, and no token is added); a rule in `DataTable.module.css` on `button` (hits other variants and crosses modules); a `Button` prop (every row caller must remember it).

### 6. `design-code.md` edits

PR #984 edits other regions of this file (its hunks start at lines 275, 319, 340, 385, 394); the Dialog paragraph (314) and the hunk at 319 are close but separate.

1. Layout token table, `--login-top-offset`, Use cell: add "and a confirmation dialog's top". Value and name unchanged.
2. States, Hover: after "Secondary, quiet and row-action controls take the `--color-surface-sunken` fill (...)." add "In a hovered data table row, which is itself sunken, a quiet control's hover fill is `--color-surface`; the pressed fill stays `--color-neutral-background`."
3. Button roles, "Admin row actions": replace "hover on `--color-surface-sunken` (the one hover step in States)" with "hover on `--color-surface` (they sit in a hovered row, see States)". "Deactivate" keeps the danger fill.
4. Components, Dialog: append "A confirmation's body text is `--color-text` and is the dialog's description (`aria-describedby`), except the lesson, part and item delete dialogs, whose count line is a live region. A confirmation's top is anchored at `--login-top-offset` (`--space-group` where the window is shorter than 30rem), so it does not move when the content grows. Its request error is a banner under the footer buttons, `--space-block` below them, scrolled into view when the dialog scrolls; no space is reserved. Form dialogs stay centred, their errors above the footer."
5. Components, Data table, "Wide": after "hover `--color-surface-sunken`" add "(a quiet control in the row: see States)".

### 7. After the merge of #999

`pages/CloseAllLessonsDialog.tsx` (PR #999) renders a `Text` body, then the alert, then `DialogActions`. Whichever PR merges second passes `body={t('lessonAccess.closeAll.body')}` and `error={error}` to `Dialog` and drops that `Text` and `StatusMessage`. Its specs do not change. Without it nothing fails: the dialog stays muted, undescribed and centred (D9).

## Tests

- `frontend/src/confirmationDialogs.test.tsx` (Vitest): R50-S1, R50-S4.
- `frontend/e2e/confirmationDialogs.spec.ts` (Playwright, stubbed requests): R50-S2, S3, S5, S6.
- `frontend/e2e/dataTable.spec.ts`: R38-S7.
- Existing tests changed (cbb9c3b9f), because their scenarios now put the alert after the footer buttons (proposal D10): the order assertions of `pages/CoursePage.test.tsx`, `pages/PartDialogs.test.tsx` and `pages/ItemDialogs.test.tsx` (web-content-structure R14-S2) and of `pages/StudentLessonPage.test.tsx` (web-student-content R9-S4). The full Playwright run found one more: the alert gap assertion of `e2e/studentLesson.spec.ts` (web-student-content R9-S6), whose words do not change. None dropped or loosened. The R8-S5 test asserts no order and does not change.
- Existing tests expected to stay green: the `line.className` assertions of `CoursePage.test.tsx`, `PartDialogs.test.tsx`, `ItemDialogs.test.tsx`; their "no `aria-describedby`" assertions; `e2e/deleteDialogs.spec.ts` (the element before the buttons is still the count line); `styles/cssRules.test.ts` R27-S5 and S7 (the new rule is inside the hover block and uses no `:has`).

## Risks / Trade-offs

- [#999 merges unadapted] -> design decision 7 and "Decisions to check"; nothing fails by itself.
- [A later `tr` hover rule without the data-row marker makes follow-row buttons invisible on white] -> the marker is the only selector the button rule uses.
- [On a phone in landscape the error is below the fold] -> decision 4.
- [Form dialogs keep the button jump] -> follow-up issue #1004 (D3).
- [Geometry was measured by the researcher on a static Chromium page for two dialogs, the short-window rule not at all] -> R50-S3, S5 and S6 run on all 3 projects.

## UI design

### Screens touched

No new screen. Every confirmation dialog of the table in decision 1: the course page and lesson page (lesson, part, item delete, discard changes, remove entry, column, question, statement or picture, unassign), Courses (course delete), Students (remove, join link off), `/admin` (deactivate), the student lesson page (start again). Data tables with quiet row buttons: `/admin`, Courses, Students.

### Layout (desktop and 360 px)

Width unchanged. A confirmation's top is at `--login-top-offset`, `--space-group` where the window is under 30rem high. The footer is unchanged; at 360 the same rule holds and the buttons are stacked, safe first. The error banner is full width, `--space-block` below the buttons. The data table's layout does not change.

### States per screen

- Empty: none; dialogs and rows as today.
- Loading: the count line "Counting students…" in `--color-text`, reserved height as today.
- Disabled / request running: unchanged (buttons disabled, busy label, width kept).
- Error: title, body, (count), buttons, then the danger banner; the dialog grows downward only.
- Success: unchanged (the dialog closes).

### Copy (i18n keys and text)

No new or changed key.

### A11y (focus order, keyboard, aria-*)

- `aria-describedby` on confirmations as in decision 1; the accessible name stays the title.
- First focus on the safe button, focus after a failure and Escape unchanged.
- The error keeps `role="alert"`. It follows the buttons in DOM, visual and reading order; it has nothing focusable, so the Tab order does not change.

### Components and tokens (reused or new)

Reused: `Dialog`, `Text` (new `tone`), `StatusMessage`, `DataTable`, `Button`; `--color-text`, `--color-surface`, `--color-surface-sunken`, `--color-neutral-background`, `--login-top-offset`, `--space-group`, `--space-block`. New tokens: none.

### Visual plan per screen and state

**Confirmation dialog, closed (all kinds)**
- Hierarchy: title; body (now `--color-text`, same level as the text it warns with); buttons, danger the only danger colour.
- Layout: width unchanged; top at `--login-top-offset`, `--space-group` under 30rem height; footer unchanged. 360: same rule, buttons stacked, safe first.
- Tokens: `--color-text`, `--login-top-offset`, `--space-group`. New: none. Density unchanged.

**Confirmation dialog, loading count (lesson, part, item, course)**
- Count line "Counting students…" in `--color-text`, same paragraph look as the body; reserved height as today.

**Confirmation dialog, request running**
- Unchanged: buttons disabled, busy label, width kept.

**Confirmation dialog, failed request**
- Order: title, body, (count), buttons, then the danger banner `--space-block` below them, full width; the dialog grows downward only.
- Buttons do not move. Scrolling dialog (short window): the banner is scrolled into view.
- Retry: banner goes, dialog shrinks from the bottom.

**Data table row hovered (teachers, courses, students; 64rem and wider with a mouse)**
- Row `--color-surface-sunken` (unchanged); hovered quiet button `--color-surface`; pressed `--color-neutral-background`; Deactivate keeps `--color-danger-background`; muted words change text colour only.
- 360 and touch: no hover look.

**Form dialogs**: unchanged.

### Live-check items

- `/teacher/courses/{id}` (teacher, ru), 360x640: unassign with a failing request: buttons stay, banner visible, no horizontal scroll. Phone width is not shot.
- `/teacher/courses/{id}` (teacher, en), 640x360 (phone landscape) and 200% zoom: failed lesson delete, banner scrolled into view, buttons reachable. Short window, not in the shot list.
- `/teacher` (teacher, en), 1280x800, the browser's accessibility tree: the course delete dialog's name is its title and its description is the body paragraph only, without the count line; the lesson delete dialog has its title as name and no description. Not visible in a shot.
- `/admin` (admin, ru), 1280x800: hover a row, then "Ссылка для сброса пароля" and "Деактивировать". Other locale.
- `/student/courses/.../lessons/...` (student, en), 360: "Start the lesson again" dialog position and body colour. Another role's screen.
- `/teacher/students` (teacher, en), a touch device or emulation: tap a row action, no retained fill.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- "Native `<dialog>`: width `min(var(--dialog-width), 100% - 2 * var(--space-group))` ... foot: buttons right-aligned, `--space-button-gap` apart, stacked in a column when narrow. The safe choice comes first ... First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields. Padding is `--space-block`." `design-code.md#Components/Dialog`
- "A delete dialog keeps the count line's height in every state, so its buttons never move." `design-code.md#Components/Dialog`
- "Danger: `--color-danger-action` fill and on-accent text, only for the destructive confirmation inside a dialog." `design-code.md#Buttons, icons and tooltips/Button roles`
- "Hover: one step. ... Secondary, quiet and row-action controls take the `--color-surface-sunken` fill ... Hover is applied only under `@media (hover: hover)`, so a tap on a touch screen leaves no sticky hover." `design-code.md#States` (changed by decision 3)
- "Active: one more step (`--color-accent-active`, `--color-neutral-background`), with no layout shift." `design-code.md#States`
- "Loading (a request in flight): the button is disabled ... and its width does not change" `design-code.md#States`
- "A list of unknown height reserves no space: the content grows downward. Space is reserved for what has a known height" `design-code.md#States`
- "A form-level error is a banner." `design-code.md#States`
- "A block with the tone's fill and text, padding `--space-group`, `--radius`, icon at `--icon-size` ... Error banners are `role=\"alert\"`" `design-code.md#Components/Banner`
- "`--color-text` | text" and "`--color-text-muted` | secondary text, type icons, hints" `design-code.md#Tokens/Colour`
- "`--color-text` and `--color-text-muted` both pass 4.5:1 on surface ... (16.4, 7.0 ...)" `design-code.md#Colour`
- "`--login-top-offset` | `12vh` | login form top, fixed per window" `design-code.md#Tokens/Layout`
- "`--color-surface` rows, hover `--color-surface-sunken`" `design-code.md#Components/Data table`
- "The position helper in `src/ui` sets tooltip, menu and picker geometry from code with `style.setProperty`." `design-code.md#Departures from the project rules`
- "A dialog that closes returns focus to the element that opened it" `design-code.md#Accessibility`
- "CSS has no raw colours and no raw px or rem lengths ... custom properties are defined only in `tokens.css`" `project-rules.md#Base rules`
- "C3 Tokens only. Reuse an existing token first" `project-rules.md#Resolved conflicts`
- "C7 Native elements first (`<button>`, ..., `<dialog>`)." `project-rules.md#Resolved conflicts`
- "Destructive actions need a confirmation in a native `<dialog>`" `checklist.md#Rules`
- "`overscroll-behavior: contain` in modals/drawers/sheets" `checklist.md#Rules` (not set on `Dialog` today; existing, outside this change)
- "Error messages say what happened and how to fix it" `checklist.md#Rules`
- "Do empty, loading and error states keep the layout steady, with no jumps?" `visual-criteria.md#6. Density`
- "the error shown next to its source, with focus as web-client R14-S12 and R17-S3 say (C12)" `critique-rubric.md#Nielsen's 10 heuristics`
- "Keyboard, touch and assistive-technology order agree with the visual order." `visual-layout.md#Verify`
- "Interactive states increase contrast: hover/active/focus more prominent than rest" `checklist.md#Rules`

### Shot list

Desktop, 1280x800.

1. Full: lesson delete dialog with count 3 on the course page (teacher): new position and body colour. Before (full): the same, the position changes.
2. Full: unassign dialog after a failed request: banner under the buttons.
3. Full: Courses list with a row hovered and "Rename" hovered.
4. Crop: that row and button, before and after.
5. Crop: `/admin` row with a quiet action hovered (the admin table is the other row shape).
6. Crop: a delete dialog while the count loads, "Counting students…" in the new colour.
7. Crop: the item delete dialog, whose two body paragraphs (position line, warning) are both in the normal colour.
