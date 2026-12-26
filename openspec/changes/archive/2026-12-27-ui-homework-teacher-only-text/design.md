# Design: ui-homework-teacher-only-text

## Context

`refusalReason` (`frontend/src/pages/homeworkRefusal.ts`) looks a 409 code up in `REASONS` and falls back to `homeworkDialog.error.other`. `ITEM_TEACHER_ONLY` has no entry. Its only caller is `HomeworkDialog`, for the `POST` of a new homework and the `PUT` of an existing one; the edit and delete dialogs use `noAnswer` only. The backend sends the code for an item that is hidden itself or is in a hidden part. See proposal.md for the decisions.

No new dependency. No Flyway migration.

## Goals / Non-Goals

**Goals:** the refusal says what happened and how to fix it, and is true for a hidden item and for an item of a hidden part.

**Non-Goals:** marking items of a hidden part in select mode or showing a hidden part (#1230); reading the items again after this 409.

## Decisions

Add `ITEM_TEACHER_ONLY: 'hidden'` to `REASONS` and `homeworkDialog.error.hidden` to `en.json` and `ru.json` (wording under "Copy"). The key pairs with `homeworkSelect.hidden`. The `other` fallback stays. The same reason text follows both leads, so the `PUT` needs no run of its own (D5).

Texts rejected:

- "This item is hidden from students. Show it to students first." / «Этот элемент скрыт от учеников. Сначала откройте его ученикам.»: shortest, but for a hidden part it sends the teacher to a checkbox that is already unchecked.
- "The item or its lesson part is hidden from students. Show it to students first." / «Элемент или часть урока с ним скрыты от учеников. Сначала откройте скрытое ученикам.»: true, but with a wordier subject and weaker Russian.

## Risks / Trade-offs

- [The text names the part, which the web client cannot show before #1230] A true message is better than one naming the wrong fix; #1230 closes the gap (D3, D7).
- [The dialog reads the items again only on a 404] After this 409 the row stays ticked and enabled; hiding done in another tab is undone there or seen after a reload (inferred, not run).

## UI design

### Screens touched

The lesson page, select mode, dialog "Add to homework". Only the reason line of the refusal alert changes.

### Layout (desktop and 360 px)

Unchanged: `Refusal` in the dialog, above the buttons. The reason wraps inside `--dialog-width`, and on 360 px inside the dialog, with no truncation.

### States per screen

- Empty, loading, disabled, success: unchanged.
- Error: a refused `POST` or `PUT` with `ITEM_TEACHER_ONLY` shows the new reason in the existing danger banner; the dialog stays open.

### Copy (i18n keys and text)

Key `homeworkDialog.error.hidden`:

- en: "The item is hidden from students. Show it, or the part it is in, to students first."
- ru: «Элемент скрыт от учеников. Сначала откройте ученикам сам элемент или часть, в которой он находится.» (U+00A0 after «в»)

### A11y

Unchanged: the existing `role="alert"`; focus stays on "Add to homework"; no new control, attribute or tab stop.

### Components and tokens

Reused: `Refusal` and `StatusMessage`; tokens `--color-danger-background`, `--color-danger-text`, `--space-group`, `--space-inline`, `--radius`, `--icon-size`. No new component or token.

### Visual plan

State: refused `POST` (new homework)

- Hierarchy: primary is the lead (bold, "“{type}, {text}” cannot be added, so no homework was created."); secondary is the new reason; tertiary is the form and buttons as today.
- Tokens: existing danger banner (`--color-danger-background`, `--color-danger-text`, `--space-group`, `--space-inline`, `--radius`, `--icon-size`). No new token.
- Layout and density: unchanged `Refusal` in the dialog, above the buttons; the reason wraps inside `--dialog-width`, and on 360 px inside the dialog, with no truncation.
- a11y: existing `role="alert"`; focus stays on "Add to homework"; no new control, attribute or tab stop.

State: refused `PUT` (existing homework)

- Same banner and reason; lead "Added 0 of 2. “{type}, {text}” was not added.", with "Already added:" and the list when some were added. No separate design.

### Live-check items

- `/teacher/courses/{courseId}/lessons/{lessonId}`, teacher, `ru`, 360 px: the dialog alert with a long Russian item name; no horizontal scroll, buttons reachable. Not a shot: phone width and `ru` are not shot.
- Same route, teacher, `en`, existing homework (`PUT`), item hidden in a second tab after ticking: lead plus new reason. Not a shot: same banner; Vitest covers the code mapping.

### Shot list

- Refused `POST`: crop of dialog "Add to homework" with the alert for a hidden item (`en`, 1280x800). Reason: the only visible change. Reach it by hiding the item through the API after ticking, or by routing the `POST` to 409 `ITEM_TEACHER_ONLY` with `errors[0].field` `itemIds[0]`.
- Refused `PUT`: no shot: same component and reason; live-check item 2.
- No before shot (text only).

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `design-code.md#Components/Banner`: "A block with the tone's fill and text, padding `--space-group`, `--radius`, icon at `--icon-size` and text side by side, no shadow. Error banners are `role="alert"`". "The icon is aligned to the first text line. A banner fills its column or container".
- `design-code.md#Components/Dialog`: "width `min(var(--dialog-width), 100% - 2 * var(--space-group))`"; "Form dialogs stay centred, their errors above the footer."
- `design-code.md#States`: "A form-level error is a banner."
- `design-code.md#Colour`: "danger text on danger background 6.9"; "The accent is for actions and place, never for status."
- `design-code.md#Direction`: "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- `design-code.md#Copy and languages`: "UI copy is neutral, sentence case, second person, no apologies"; "In Russian copy a one-letter word is followed by a non-breaking space (U+00A0)."; "Quotes follow each language (ru «»)".
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping and fixed per-language widths [...], not by truncating."
- `project-rules.md#Resolved conflicts` C10: "A message says what happened and how to fix it."
- `project-rules.md#Resolved conflicts` C3: "Tokens only. Reuse an existing token first".
- `project-rules.md#Resolved conflicts` C12: "Focus on error follows the specs".
- `critique-rubric.md#9. Help users recognise, diagnose and recover from errors`: "plain-language messages (no error codes for users)"; "a suggestion for what to do next".
- `critique-rubric.md#4. Consistency and standards`: "the same words for the same things throughout".
- `frontend-design-copy.md#Writing in the interface`: "Say what went wrong and how to fix it (C10). Errors don't apologise and are never vague about what happened."
- `refactoring-ui-patterns.md#Text wrapping and truncation`: "Don't truncate: body text, important information, search results, error messages."
