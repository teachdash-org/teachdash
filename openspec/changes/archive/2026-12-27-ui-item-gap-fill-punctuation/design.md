# Design

## Context

See proposal.md "Why". `items/gapFill/Editor.tsx` holds the markup text itself and emits `{segments}` only, on each change and never on mount; it re-derives the text when the payload's segments no longer match what the text parses to. `useItemDraft` compares whole payloads with `jsonEqual`, which compares key sets, so a property with the value `undefined` differs from a missing one. The backend (`item-gap-fill` R3) takes a payload-level optional boolean `ignorePunctuation`: `false` is stored and listed, `null` and absent give no property. The same `Editor` serves the lesson page and the import region draft, and both send the payload whole.

## Goals / Non-Goals

**Goals:** set the flag in the gap-fill editor, never lose or rewrite it on a text edit, and keep a toggle reversible to "Saved".

**Non-Goals:** no change of `useItemDraft`, `jsonEqual`, the registry, `EditorPane`, the `View` or `project`; see proposal.md "Out of scope".

## Decisions

### The value rule (D6)

`GapFillPayload` gains `ignorePunctuation?: boolean | null`. The box is `checked` when `payload.ignorePunctuation === true`.

- A text edit emits the parsed segments and the property exactly as the payload has it: no key when it has none, else `null`, `false` or `true`.
- A toggle emits the payload's own segments (not a new parse of the text), so stored edge spaces stay (R9-S9) and the typed text is not rewritten (D13; R30 states it as an exception to R9).
- A tick emits `true`. An untick emits the last value other than `true` that the editor saw (`null` or `false`), and omits the key when it saw none (never `ignorePunctuation: undefined`).

A `null` payload (corrupt data; the backend validates writes) opens as an empty, unticked editor, as the other editors do, and an edit or a toggle there emits an object with a `segments` array.

The last non-true form is kept in a ref: its start value comes from the mount payload, the existing effect that records `latest` updates it when the payload's value is not `true`, and only the checkbox's `onChange` reads it. A ref is not read during render, as the lint rules of the repo require.

Why: every one of the four stored forms (absent, `null`, `false`, `true`) round-trips through a text edit, a toggle there and back returns to "Saved" (payloads are compared, R9-S5), and the rule is local to one file.

Rejected:

- **B, the audio pattern** (emit only `true`): the simplest, but a stored `false` never returns to "Saved".
- **C, a `normalisePayload` in the registry entry** that maps `false` and `null` to absent: no gap, but the hook exists only in the open PR #1302, and it changes what an unedited Save sends.

### Reset

No code of its own: "Discard changes" and "Load saved version" remount the editor, another item and another draft have another form key, and `checked` is read from the payload.

### Errors (D11)

A 400 at `payload.ignorePunctuation` cannot come from the UI. If it comes, the existing code gives the footer banner and marks nothing (`messages.ts` skips a path outside `payload.segments`): no new message.

## Files

- `frontend/src/items/gapFill/Editor.tsx`: the payload type, the value rule, the checkbox after the `TextArea`.
- `frontend/src/items/gapFill/Editor.module.css` (new): the wrapper of checkbox and hint.
- `frontend/src/i18n/en.json` and `ru.json`: two keys in the gap-fill block that holds `items.gapFill.label`.

No Flyway migration, no new dependency.

## Tests

| File | Scenarios |
|---|---|
| `items/gapFill/Editor.test.tsx` | R30-S1, S2, S4, S5, S6, S7, S10, S11, S12; R31-S1; a further run of R9-S9 for a `null` payload (D15) |
| `items/gapFill/View.test.tsx` | R30-S9; R11-S5 (the existing test gains `'checkbox'` after `'text'`, D9) |
| `pages/ImportRegionDraft.test.tsx` | R30-S8 |
| `frontend/e2e/itemGapFill.spec.ts` | R30-S3; R31-S2, S3, S4 |

A component test reads the Russian text with plain spaces: the Vitest plugin `plainRussianSpaces` replaces U+00A0 after a one-letter word. The raw `ru.json` is checked for U+00A0 by the existing `i18n/copyRules.test.ts` (web-client R15).

## Risks / Trade-offs

- [Known gap, accepted (D6): a stored `false` (only an API write makes one), ticked and unsaved, then the editor remounts when the window crosses 64rem, then unticked: the key is omitted and the note stays "Unsaved changes"] → Save or Discard ends it.
- [The preview looks the same after a toggle, so the teacher may read it as "does nothing"] → the hint says what the flag does.
- [PR #1302 also edits `en.json` and `ru.json`] → a textual merge at most.

## UI design

### Screens touched

The gap-fill editor: the lesson page editor (saved item and new draft, from 64rem pane and the phone editor view) and the import region draft. No change of the preview or the student view.

### Layout (desktop and 360 px)

The same at both widths: head, Title, "Text with gaps" with its hint and error list, the checkbox with its hint, the footer, attempts and hint, the preview. A wrapper in `gapFill/Editor.module.css`, a flex column with `align-items: flex-start`, so the hit and hover area is as wide as the words. Text wraps; no horizontal scroll.

### States per screen

- Empty: a new draft, unticked, "Not saved yet"; same for the import region draft.
- Error: the markup error list stays directly under the text area's hint, the checkbox below the list. A 400 at the flag: the footer banner only.
- Loading: no state of its own.
- Disabled: none of its own; it stays enabled while Save runs and for a gone item, as the fields do. The import editor is `inert` while saving, as its other fields.
- Success: the footer note "Saved".

### Copy

| Key | en | ru |
|---|---|---|
| `items.gapFill.ignorePunctuation` | Ignore punctuation | Не учитывать знаки препинания |
| `items.gapFill.ignorePunctuationHint` | Commas, quotes, dashes and other punctuation marks in answers do not count. Hyphens and apostrophes inside a word, and signs and separators in numbers such as -5 or 0.5, still count. | Запятые, кавычки, тире и\u00a0другие знаки препинания в\u00a0ответах не учитываются. Дефис и\u00a0апостроф внутри слова и\u00a0знаки в\u00a0числах, например -5 или 0,5, учитываются. |

`\u00a0` is a non-breaking space in the bundle.

### A11y

Name "Ignore punctuation" / «Не учитывать знаки препинания»; `aria-describedby` to the hint; no `lang` (UI text); Tab: Title, text area, checkbox, Save, Discard (when enabled), attempts, hint, "Save hint and attempts", Gap 1, Gap 2; Space toggles; no key handler.

### Components and tokens

`Choice` (`type="checkbox"`) and `ChoiceHint`, both reused unchanged. Tokens: `--space-block`, `--space-inline`. No new token, radius or shadow.

### Visual plan

Screen: lesson page editor, saved gap-fill item (from 64rem pane, and phone editor view)

- Order: head, Title, "Text with gaps" with hint and error list, **checkbox with hint**, footer, attempts and hint, preview.
- Hierarchy: primary the text area; secondary the checkbox label (regular weight, `--text-base`, not a 600 field label); tertiary its hint (`--text-small`, muted). "Save" stays the only primary button.
- Components: `Choice` (checkbox) and `ChoiceHint`, both reused. Tokens: `--space-block`, `--space-inline`; no new token.
- Spacing: the field's own `--space-block` above; the block ends `--space-block` above the footer (ChoiceHint already has `--space-inline` below, so the wrapper adds the rest, as `EditorFooter.module.css` does with `calc`).
- Layout: a wrapper in a new `gapFill/Editor.module.css`, flex column, `align-items: flex-start` (the hit and hover area is as wide as the words, as the true-false setting). Desktop and 360 px the same; text wraps, no horizontal scroll.
- Density: one row and two or three muted lines (more at 360 px in Russian); no box, divider or heading.

States

- Unticked (stored absent, `null`, `false`) and ticked (`true`): native box in `--color-accent`; footer "Saved".
- Changed: footer "Unsaved changes", "Discard" enabled; toggling back returns to "Saved".
- Focus: global ring on the box, inside the label. Hover: `--color-surface-sunken` on the label.
- Markup error: the message list stays directly under the text area's hint, the checkbox below the list.
- While saving: stays enabled. Gone item: stays editable like the fields. No empty, loading or error state of its own.

Screen: gap-fill draft (new item) and import region draft

- Same block, unticked at the start; footer "Not saved yet". The import editor is `inert` while saving, as its other fields.

Preview: no change; typed gap answers stay when the checkbox is toggled.

A11y: name "Ignore punctuation" / «Не учитывать знаки препинания»; `aria-describedby` to the hint; Tab: Title, text area, checkbox, Save, Discard (when enabled), attempts, hint, "Save hint and attempts", Gap 1, Gap 2; Space toggles.

### Live-check items

"Editor route" below is `/teacher/courses/<course>/lessons/<lesson>?item=<gap-fill item>`, opened by the teacher who owns the course.

- Editor route, saved unticked item, 360 px, `en` and `ru` (UI language in the Profile menu): the label stands beside the box and wraps only if it must, the hint wraps, nothing is under the footer or tab bar, no side scroll. Not a shot: phone and locales are not shot.
- Editor route, saved unticked item, 1280 px, `ru`: label and hint text. Not a shot: locale.
- Editor route, saved unticked item, 1280 and 360 px: the Tab order above, Space toggles, focus visible and clear of the sticky footer. Not a shot: interaction.
- Editor route, saved unticked item: tick, "Save", reload; then edit the text and "Save": the box stays ticked. Untick and tick: "Saved". Not a shot: real backend behaviour.
- Editor route, saved item, a wide window with the pane at 50rem or more (two columns): the block stays in the form column. Not a shot: other width.
- `/teacher/imports/<importId>`, the teacher who owns the import, a region drafted as gap fill: the checkbox is there and the created item keeps it. Not a shot: needs an import job.
- `/student/courses/<course>/lessons/<lesson>`, a student assigned to the course with the lesson opened for them, the item saved ticked: nothing new to see; where the accepted answer has punctuation, e.g. the gap `[well, yes]`, the answer "well yes" is correct. Not a shot: no UI change.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

Control and components

- "Native elements first (`<button>`, `<a>`, `<input>`, `<select>`, `<dialog>`)." (project-rules.md#Resolved conflicts, C7)
- "Reuse an existing token first; add a new token only when none fits" (project-rules.md#Resolved conflicts, C3)
- "A new control is not made smaller than `--control-height` (2.5rem `pointer: fine`, 2.75rem touch; row icon buttons `--row-action-size`, 2rem with a mouse)" (project-rules.md#Resolved conflicts, C18). The shared `Choice` label is `--row-action-size`; reuse it unchanged.
- "Editor footer: \"Save\" (primary), \"Discard\" (secondary) and a status note" (design-code.md#Components/Builder)

Space and type

- "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart." (design-code.md#Components/Fields)
- "Parents lay children out with `gap`; components do not carry outer margins." (design-code.md#Space and shape)
- "Buttons never touch fields, cards or each other" (design-code.md#Space and shape)
- "Never below `--text-small`. It is the size for hints" (design-code.md#Type)
- "Sentence case, no all-caps" (design-code.md#Type)

States

- "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`" (design-code.md#States)
- "Hover is applied only under `@media (hover: hover)`" (design-code.md#States)
- "Status is never colour alone" (design-code.md#Direction)

Copy

- "UI copy is neutral, sentence case, second person, no apologies" (design-code.md#Copy and languages)
- "In Russian copy a one-letter word is followed by a non-breaking space (U+00A0)." (design-code.md#Copy and languages)
- "Always write ё" and "Labels are not shortened to fit: a long Russian label wraps" (design-code.md#Copy and languages)
- "Let each piece of text do exactly one job." (frontend-design-copy.md#Writing in the interface)

Layout and accessibility

- "At 360 every page fits without horizontal scroll" (design-code.md#Layout and screens)
- "Every sticky or fixed bottom bar (... builder editor footer) reserves its height on the scrolling container with `scroll-padding-bottom`" (design-code.md#Accessibility)
- "Checkboxes/radios: label + control share single hit target (no dead zones)" (checklist.md#Forms)
- "Interactive targets must be at least **24 × 24 CSS pixels**" (accessibility.md#Operable)
- "Does DOM and focus order still agree with the visual order?" (visual-layout.md#Layout assessment)
- "Are secondary and tertiary elements quieter through size, weight or colour" (visual-criteria.md#1. Hierarchy)

### Shot list

All 1280x800, `en`, teacher, the form column scrolled so the checkbox is in view.

1. Full: saved gap-fill item, unticked, "Saved" (the one screen that changes). With a "before" shot of the same state (the look changes).
2. Crop: ticked, "Unsaved changes", footer included, keyboard focus on the checkbox (checked look, focus ring, spacing to the footer).
3. Crop: a markup error list under the text area with the checkbox below it (spacing between error and control).
4. Crop: a new draft, unticked, "Not saved yet".

- Ticked and "Saved": no shot: same look as shot 2 apart from the note (Vitest of R30).
- While saving: no shot: the checkbox has no look of its own, it stays enabled (R30-S2).
- Gone item: no shot: the checkbox has no look of its own, it stays editable like the fields (R30-S2).
- Hover: no shot: shared `Choice` style, unchanged.
- Import region draft: no shot: same component; live-check item.
- Preview after toggling: no shot: nothing changes; Vitest of R30.
- 360 px and `ru`: no shot: live-check items and the phone Playwright assertions (R31).

Only one full screen, fewer than the usual 3-5: the change adds one control to one editor.
