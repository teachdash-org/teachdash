# Design

## Context

The `matching` editor reads only `pairs` and emits `{pairs}`, so any pair edit drops stored `extraRights`. `limits.ts` has one limit of 100 for both sides, used by the hint, the messages and the repeat rule. `messages.ts` places only `payload.pairs` paths. `project` in `entry.tsx` ignores extras; the student `View` and its CSS already handle more matches than items. The backend rules are in `item-matching` R4. See proposal.md "Why"; the behaviour is in the spec delta.

No Flyway migration, no new dependency, no new token, no new component.

## Goals / Non-Goals

**Goals:** the extras in the editor, the check, the 400 mapper and `project`; nothing else changes its behaviour.

**Non-Goals:** the `View` markup and `entry.module.css` stay untouched (#1279).

## Decisions

### Changes per file (under `frontend/src/items/matching/`)

- `limits.ts`: `MAX_LEFT_LENGTH` 100, `MAX_RIGHT_LENGTH` 500, `MAX_EXTRA_RIGHTS` 10, in place of the one `MAX_TEXT_LENGTH`.
- `Editor.tsx`: the payload type gains `extraRights?: unknown`; the editor holds the extra rows, each with its own local id, beside the pair rows; a second `fieldset` after the "Pairs" one; its own focus targets for Add and Remove; the hint takes `left` and `right`.
- `Editor.module.css`: the block's styles, copied within this item type (no import across item type folders).
- `messages.ts`: the check and the mapper (below).
- `entry.tsx`: `project` only.
- `../../i18n/en.json`, `ru.json`: the keys of "UI design", "Copy".

The extras stay outside the "Pairs" fieldset: its rows stay with "Add pair", and the `Editor.test.tsx` helpers scoped to that group do not pick up extras. `rowsOf` in `frontend/e2e/itemMatching.spec.ts` reads `ol > li` of the whole pane, so it would: it stays unchanged, and the new Playwright cases scope pair rows to the "Pairs" group and extra rows to the extras' group. Reused as they are: `TextInput`, `Button`, `IconButton`, `FieldErrors`, `isBlank`.

### Payload rule

Every `onChange` sends `pairs` and, when the extra list is not empty, `extraRights`. An empty list is sent as `[]` only if the last payload that the editor did not emit itself had `[]`, else the key is omitted (D13). Reason: the dirty check is `!jsonEqual(draft, base)` and counts keys, so always sending `[]` would leave an undone edit "Unsaved changes" and change the body of R1-S10.

The "loaded `[]`" flag is read at mount and again from each incoming payload that is not the editor's own emission, which it knows by comparing that payload with the last one it emitted; a list reload that only adds or drops an empty list changes no row, so the flag does not wait for a resync. The rows are read at mount and at each resync. The pane remounts the editor on each reset (`key={resets}` in `ui/EditorPane.tsx`). The resync of R1-S9 compares the derived pairs AND extras with the rows and keeps ids by position; without the extras, a changed payload would leave stale extras on screen and the next edit would save them.

A non-array `extraRights` reads as no extras, a non-string element as an empty string, as `pairsFrom` does. It is cleaned on the first edit only.

### Check before Save and the 400 mapper

`matchingErrors(rows, extras = [])`; the default keeps `messages.test.ts` unedited. With fewer than 2 pairs it returns `payload.pairs` only, as the backend does. Otherwise, after the pair loop, the extras are walked with the same seen rights: blank is `REQUIRED` at `payload.extraRights[i]`, over 500 is skipped, a seen text is `INVALID_FORMAT`, else it is added. A right is skipped over 500 and a left over 100. There is no client length or count message (R2).

The mapper also places `payload.extraRights` (under the extras' Add row: `TOO_LONG` has its own text, another code `fieldErrors.<code>`) and `payload.extraRights[i]` (by the extra's row id from the snapshot of the Save press: `REQUIRED`, `TOO_LONG`, `INVALID_FORMAT` own texts, else `fieldErrors.<code>`). The snapshot therefore holds the extra rows too. The pane focuses the first `[aria-invalid="true"]` in document order, so pairs come first; its banner rule needs no change.

### `project` and the rotation

The extras kept are strings, not blank, equal to no kept right and no earlier extra. With no complete pair the result is `{left: [], right: []}` even with extras, else the empty line of R4-S2 is lost, since the `View` shows its lists when either side is non-empty.

`right = shuffledRights(left, [...pairRights, ...extras])`, rotated by one when `right.length > 1` and every pair's right stands at its own left index. Only the first n are compared: comparing whole lists would miss "all pairs in line, extras swapped", which gives the student the answer. Without extras this is today's rule, so R3-S5 holds. Over-500 extras stay in the preview, as over-long pairs do.

### Rejected

- A textarea or growing field for a right: changes R1-S2, R1-S3 and Enter-to-save and lets line breaks in.
- The block inside the "Pairs" group; an extra aligned under the right column with a hidden label.
- Always sending `[]`.
- A client length or count check.
- A student hint such as "not every match is used": no new interaction or copy; the counts show it.
- Extracting a shared list component from the picture labels: the CSS is small and item types do not import across folders.

### Interplay with #1279

#1279 (`ui-matching-aligned`) changes the `View` and modifies R3 (S2, S6); this change modifies R3-S8 only and leaves the `View` and its CSS alone. #1279 has no open PR. Whoever merges later copies R3 again from `main`. #1279 must place the surplus matches below the last row (I4).

## Risks / Trade-offs

- [E2e first runs on `main`: a missed right number in R2-S6 (`'100'` for both sides today) or a missed Tab stop in R3-S8 turns `main` red after the merge] -> the tasks name both lines, and the test diff gets a fresh `reviewer`.
- [A teacher cannot read a long right in the editor without moving the caret] -> accepted (D3); the preview shows it whole.
- [HTML strips line breaks from a one-line input, so an API-sent newline in an extra stays in state until that field is edited] -> as for pair texts today.
- [`ru.json` or `en.json` text conflict with another open change (#1324)] -> resolve at rebase.

## UI design

### Screens touched

The matching item editor, its "How students see it" box, the lesson preview page and the student page. The teacher's results page is unchanged.

### Layout (desktop and 360 px)

```
Pairs
  [left] [right]  Up Down x
  + Add pair    Pairs: 2 of 25
Extra right items (optional)
  hint
  Extra right item 1
  [_______________________] x
  + Add extra item    Extra right items: 1 of 10
  list message
```

Desktop: a sibling `fieldset` after "Pairs", `--space-block` below it, one column, each input the full width with its label above and the compact `close` beside it. 360 px: the same column; the input shrinks, `close` stays beside it, the button and counter wrap, no side scroll. The student view and previews keep their layout: lists stacked under 28rem, side by side above.

### States per screen

| Screen | Empty | Error | Loading | Disabled | Success |
|---|---|---|---|---|---|
| Editor, extras block | hint, "Add extra item", "0 of 10", no list | field error under the input; list message under the Add row | the pane's own, unchanged | "Add extra item" at 10 | the pane's own, unchanged |
| Previews | unchanged (R4-S2) | none | unchanged | none | unused matches idle, no badge |
| Student page | unchanged | unchanged | unchanged | unchanged | unused matches idle, no badge, also after a check |

### Copy (i18n keys and text)

Keys under `items.matching.`. No plural forms ("n of max" and fixed maxima, as `items.matching.counter`). Numbers through `Intl.NumberFormat`. `ru.json` keeps U+00A0 after one-letter words and before units, as its existing strings do.

| Key | en | ru |
|---|---|---|
| `extra.label` | Extra right items (optional) | Лишние правые элементы (необязательно) |
| `extra.hint` | They belong to no left item and are shuffled in with the right items. Up to {{length}} characters each. | Они не относятся ни к одному левому элементу и перемешиваются с правыми. Каждый не длиннее {{length}} символов. |
| `extra.item` | Extra right item {{number}} | Лишний правый элемент {{number}} |
| `extra.add` | Add extra item | Добавить лишний элемент |
| `extra.remove` | Remove extra item | Удалить лишний элемент |
| `extra.counter` | Extra right items: {{count}} of {{max}} | Лишних правых элементов: {{count}} из {{max}} |
| `errors.extra.REQUIRED` | Enter the extra item or remove it. | Введите лишний элемент или удалите строку. |
| `errors.extra.TOO_LONG` | The extra item is longer than {{max}} characters. Shorten it. | Лишний элемент длиннее {{max}} символов. Сократите его. |
| `errors.extra.INVALID_FORMAT` | This extra item repeats a right item or an earlier extra one. Each must differ. | Такой элемент уже есть среди правых или лишних. Они не должны повторяться. |
| `errors.extra.tooMany` | Use at most {{max}} extra items. | Допускается не больше {{max}} лишних элементов. |
| `hint` (changed) | Each row is one pair. Students see the left items in this order and the right items shuffled. Use {{min}} to {{max}} pairs. Left items can have up to {{left}} characters, right items up to {{right}}. | Каждая строка задаёт одну пару. Ученики видят левые элементы в этом порядке, а правые перемешанными. Нужно от {{min}} до {{max}} пар. В левом элементе не больше {{left}} символов, в правом не больше {{right}}. |

`errors.right.TOO_LONG` keeps its text and takes `max` 500.

### A11y (focus order, keyboard, aria-*)

- Order: Title, the pair rows, "Add pair", each extra's input and Remove, "Add extra item", "Save", "Discard", then the preview's items.
- Native `fieldset` and `legend`, the hint through `aria-describedby`, an `ol` of rows. Native elements only, no key handlers; Enter submits.
- Remove: name "Remove extra item: <text>", or "...: Extra right item n" when blank; the tooltip shows the key text alone and is hidden when the primary input cannot hover.
- Inputs carry the content `lang`, no `maxlength`.
- Focus after Add: the new input. After Remove: the input that took its place, else the previous one, else "Add extra item". Never `<body>`; no confirm dialog ("Discard" exists).
- The counter is not a live region. A marked input has `aria-invalid="true"` and `aria-describedby`.

### Components and tokens

Reused: `TextInput` (`flush`), `Button` (quiet, `plus`), `IconButton` (`close`, compact), `FieldErrors`. New component: none. New token: none.

### Visual plan per screen and state

Tokens: no new, changed or deleted token. No new component, no new dependency.

**Editor, extras block (empty / 1-9 / 10 / errors)**
- Hierarchy: primary the pairs (unchanged); secondary the legend "Extra right items (optional)" (`--weight-strong`); tertiary hint and counter (`--text-small`, `--color-text-muted`).
- Layout: sibling `fieldset` after "Pairs", `--space-block` below it; body `flex` column, `--space-group`; rows `ol`, input `flex:1` + compact `close` (`--space-button-gap`), offset below the label as `labelPictures` `.extraRemove`. Add row: quiet "Add extra item" (`plus`) + counter, wraps.
- 360px: same column; input shrinks, `close` stays beside it; button and counter wrap; no side scroll.
- Density: as the pairs rows. CSS copied into matching `Editor.module.css`; the hint also gets `max-inline-size: var(--hint-width)` (D14).
- Empty: hint, Add row "0 of 10". At 10: Add disabled (`--opacity-disabled`). Error: field error look under the input; list message under the Add row. Loading/success: the pane's own, unchanged.

**Editor, pairs block**
- Only the hint text and the right message number change, and the hint gets `max-inline-size: var(--hint-width)` (D14).

**"How students see it" and lesson preview**
- No style change; more matches than items in "Matches", extras unmarked. Stacked under 28rem, side by side above.

**Student view (unanswered, paired, checked)**
- No style change. Unused matches stay idle, no badge; the right list is longer than the left. Long items: whole text, wrapped, badge on the first line, same border/fill states.

### Live-check items

- Editor with 10 extras, one of 500 characters and one 500-letter word, `/teacher/courses/:c/lessons/:l?item=:id`, teacher, en and ru, 360 and 320: width not shot.
- Same editor at 1600 with the tree (narrow two-column form): extras row and counter wrap, and in the "How students see it" box the 500-character match, paired, shows whole and wrapped: other width.
- Student page, `/student/courses/:c/lessons/:l`, student, ru, 360 and 320: unanswered, paired with a 500-character match, checked wrong with a long "Right answer": width and locale not shot.
- Lesson preview page, `/teacher/courses/:c/lessons/:l/preview`, teacher, ru, 360: a 500-character match among the extras, paired, shows stacked: width.
- Teacher results page, `/teacher/courses/:c/students/:s/lessons/:l`, teacher, ru, 360: a checked answer paired with that match, long "Your match" row: not changed look, overflow check.
- Screen reader, en and ru: the long paired item on `/student/courses/:c/lessons/:l` (student), and the extra inputs and Remove names on `/teacher/courses/:c/lessons/:l?item=:id` (teacher, 2 extras): not visible in a shot.
- `/teacher/courses/:c/lessons/:l?item=:id`, teacher, en, a touch phone at 360, 9 extras: no tooltip on the extras' `close`; after "Add extra item" the new input is clear of footer and tab bar: needs a real device.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart." (`design-code.md#Components/Fields`)
- "Optional fields get "(optional)" in the label" (`design-code.md#Components/Fields`)
- "Create and page-level quiet actions are icon + word in text colour, including repeated "Add item", ... Their icon is `plus`." (`design-code.md#Buttons, icons and tooltips/Button roles`)
- "Icon-only buttons only for repeated row actions (Remove option ×) and universal symbols" (same)
- "The `aria-label` is the tooltip's i18n text plus the object, built from the same key ... the tooltip shows the key text alone" (`design-code.md#Buttons, icons and tooltips/Tooltips and icon-only buttons`)
- "Hide the tooltip at every width when the primary input reports `(hover: none)`" (same)
- "Error: an input gets a `--border-width-strong` `--color-danger-text` border ..., an alert icon at `--icon-size-small` and the message below it in danger text at `--text-small`; `aria-invalid="true"` and `aria-describedby`." (`design-code.md#States`)
- "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute" (`design-code.md#Space and shape`)
- "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`" (`design-code.md#States`)
- "Empty: text that says what is missing and, where there is one, a `src/ui/` action; no image assets" (`design-code.md#States`)
- "Space by role: `--space-adjacent` inside a thing, `--space-inline` between siblings on a line, `--space-group` inside a group ..., `--space-block` between blocks" and "Buttons never touch fields, cards or each other" (`design-code.md#Space and shape`)
- "Never below `--text-small`. ... student content is never small." and counters use `tabular-nums` (`design-code.md#Type`)
- "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating." (`design-code.md#Layout and screens`)
- "At 360 every page fits without horizontal scroll" (`design-code.md#Layout and screens`)
- "text wraps and is never truncated"; non-breaking space after a one-letter word and between number and unit; always «ё»; buttons are infinitives, messages imperative, no «пожалуйста» (`design-code.md#Copy and languages`)
- "UI copy is neutral, sentence case, second person, no apologies" (`design-code.md#Copy and languages`)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`" (`design-code.md#Accessibility`)
- "Every sticky or fixed bottom bar ... reserves its height on the scrolling container with `scroll-padding-bottom`" (`design-code.md#Accessibility`)
- "An action keeps the same name through the whole flow" (`frontend-design-copy.md#Writing in the interface`)
- "Don't truncate: body text, important information, search results, error messages." (`refactoring-ui-patterns.md#Text wrapping and truncation`)
- "Text containers handle long content ... `overflow-wrap: anywhere`; flex children need `min-width: 0`" (`checklist.md#Content Handling`)
- "Do DOM and focus order still agree with the visual order?" (`visual-layout.md#Layout assessment`)
- "Is space inside a group smaller than space between groups" (`visual-criteria.md#2. Spacing scale`)
- "Never add key handlers to a `<button>`" and native elements first (`project-rules.md#Resolved conflicts`, C7)

### Shot list (desktop 1280x800)

1. Full, two views (they do not fit one, D15): editor, 3 pairs + 2 extras, en; the same editor scrolled to the box, showing 5 matches. Reason: the block with 1-9 extras, the pairs block and the box with extras.
2. Full: student page, unanswered, 3 items, 5 matches, one of 500 characters. Reason: the unused and long matches as a student meets them.
3. Full: lesson preview page with extras, one pair made. Reason: the other surface fed by `project`.
4. Crop: extras block empty ("0 of 10"); "before" crop of the area under "Add pair" today. Reason: the new empty state.
5. Crop: extras block at 10 (Add disabled). Reason: the disabled state.
6. Two crops (they cannot be marked together, D15): extras errors (blank, repeat); a right over 500 marked. Reason: the field error look in the block and the pairs block.
7. Crop: paired 500-character match with its badge (side by side). Reason: wrapping and the badge's place.
- Editor, pairs block (hint, right message): seen in shots 1 and 6.
- no shot: list message under the Add row - R7-S8.
- no shot: loading and success - the pane's own, unchanged.
- no shot: ru strings - Vitest + live check; 360/320 - Playwright phone assertions + live check; focus moves - Vitest; hover/focus of items - unchanged (R3-S7); checked result with an extra - same look as R6-S2.
- no "before" for student view or preview: the look does not change.
