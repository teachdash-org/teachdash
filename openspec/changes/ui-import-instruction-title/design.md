# Design

## Context

`toDraft` (`frontend/src/api/imports.ts`) drops the `title` of the extract answer, and `open` (`frontend/src/pages/useRegionDraft.ts`), the only place that makes a draft, sets `title: ''`. The rest already works with a filled title: saving (an empty field sends no `title` key), the discard question (`unsaved` is fixed for a draft, nothing compares with an empty title), a failed save, server errors at the Title field. No type editor reads the title. See proposal.md for decisions D1-D9.

## Goals / Non-Goals

**Goals:** carry the answer's `title` into the draft.

**Non-Goals:** any change of editors, components, strings, tokens or the backend; any change of the field's `lang`.

## Decisions

- `ExtractedDraft` gets `title: string | null`. `toDraft` sets it to `typeof body.title === 'string' ? body.title : null`, outside the condition that throws (D1).
- `open` uses `extracted.title ?? ''`. No trimming or cutting on the client, and no `maxLength` on the field (D2).

No new dependency. No Flyway migration.

## Risks / Trade-offs

- A test with only a string title would miss a `toDraft` that throws on another type → R14-S2 loops over the wrong types.
- A title with a line break, which the contract excludes, would be shown without it by the native input while the state keeps it → accepted; tests use values the contract allows.
- A task line printed in the instruction language of a course with a target language gets the target `lang` → as typed titles today; outside this change.

## UI design

### Screens touched

`/teacher/imports/{importId}`: the draft of a region.

### Layout (desktop and 360 px)

Unchanged; beside the page from 64rem, below it narrower. A long value is clipped at the field's edge and scrolls inside; the label and the field's width do not change.

### States per screen

- Success, title returned: the Title field holds it.
- Title null, cleared or refused: as today (empty field; error at the field, `aria-invalid`, focus on it).
- Empty, loading, disabled: unchanged, no new state.

### Copy

No new string: the label is `items.editor.titleLabel`.

### A11y

Focus stays on the editor's heading, and "The draft is ready." is unchanged. Tab order is unchanged (lesson, part, checkbox, Title, type editor, Save, Discard). The field's `lang` is the content language of the course. No new `aria-*`.

### Components and tokens

Existing `TextInput` and `Field.module.css`, reused. No new component or token.

### Visual plan

**Region draft, title returned (desktop and 360)**
- Hierarchy unchanged: heading (type name) first, "Save" the one primary; Title is the first field of the form, now with a value; lesson/part and notices above it as today.
- Tokens, components: existing `TextInput` and `Field.module.css`; nothing new.
- Layout, density: unchanged; beside the page from 64rem, below it narrower. A long value is clipped at the field's edge and scrolls inside; the label and field width do not change.
- A11y: tab order unchanged (lesson, part, checkbox, Title, type editor, Save, Discard); `lang` = content language; no new `aria-*`.

**Title null, cleared, refused:** as today (empty field; error at the field, `aria-invalid`, focus on it). No new loading, empty or success state.

### Live-check items

- `/teacher/imports/{importId}`, teacher, UI `ru`, 360 px: an open draft with a 200-unit value pasted into the Title field (same layout as a returned one), once with spaces and once one long word, then the field left; no sideways page scroll, the start of the title visible, the caret reaches its end. Not a shot: phone width.
- Same route, teacher, UI `en`, 360 px, course with target `ru`: a gap-fill draft of an invented page with a printed task line; the field holds it; "Save" creates the item with that title. Not a shot: needs the real model and phone width.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart." (`design-code.md#Components/Fields`)
- "Input, textarea and select: height `--control-height` ..., padding `0 var(--space-group)`, `--border-width` `--color-control-border`, `--radius`, surface fill, text colour" (`design-code.md#Components/Fields`)
- "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`" (`design-code.md#States`)
- "Error: an input gets a `--border-width-strong` `--color-danger-text` border ..., an alert icon ... and the message below it ...; `aria-invalid=\"true\"` and `aria-describedby`." (`design-code.md#States`)
- "At 360 every page fits without horizontal scroll (`specs/web-client` R7)." (`design-code.md#Layout and screens`)
- "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping and fixed per-language widths ..., not by truncating." (`design-code.md#Layout and screens`) A typed value in a one-line input is not a truncated label.
- "Content blocks in a lesson carry the course's `lang`; the UI carries the UI language" (`design-code.md#Accessibility`)
- "User-generated content: anticipate short, average, and very long inputs"; "Flex children need `min-width: 0`" (`checklist.md#Content Handling`)
- "work kept when something fails (no wiped form)." (`critique-rubric.md#5. Error prevention`)
- "Don't force users to re-enter information they already provided ... Auto-populate from earlier steps" (`accessibility.md#Redundant entry (3.3.7), new in 2.2`)

### Shot list

The extract answer is mocked with `page.route`, as `e2e/importRegion.spec.ts` does: the test stack has no real answer. No "before": the look does not change.

- Full 1280x800, UI `en`: gap-fill draft of an English course with a returned title ("Complete the sentences about the bakery."): the change's main screen.
- Crop 1280, UI `en`, course with content language `ru`: the Title field with a 200-unit Russian title (E5: start visible, field not widened).
- Empty field (title null): no shot: Vitest R14 and R6-S1.
- Cleared or refused title: no shot: looks as today (Vitest R14-S3 and R6-S6).
- 200-unit title at 360: no shot: live-check item 1 (R6-S11 covers no side scroll for a long title).
