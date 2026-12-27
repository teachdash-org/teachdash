# Design

## Context

See proposal.md - Why. `LP/` below is `frontend/src/items/labelPictures/`. The backend contract is `openspec/specs/item-label-pictures/spec.md` (R1, R2, R4-R6).

- The editor's rows know only `mediaId`, `label` and `alt` (`fieldsFrom`, `emit` in `LP/Editor.tsx`), and `jsonEqual(fieldsFrom(payload), fieldsFrom(emit(form)))` decides whether the rows are re-derived.
- The client check (`LP/messages.ts`) holds one `seen` set for all labels in every mode; its `PATH` expression knows no `caption` or `otherAnswers`.
- `project` returns `url` and `alt` per picture; every place that shows the item renders the one `LabelPicturesView`; the lesson page and the teacher's results render the one `AnswerResult`.
- The API clients pass the payload raw, the draft compares the whole raw payload, and the stored answer holds texts only, so none of them changes.

## Goals / Non-Goals

**Goals:** keep `caption` and `otherAnswers` on every edit; show the caption and the accepted answers; no new token, dependency or shared control.

**Non-Goals:** see proposal.md "Out of scope". No Flyway migration, no new dependency.

## Decisions

The D numbers are those of the proposal's Clarifications.

- **Row order: Label, further answers, Caption, Alt text, upload (D1).** The answers belong to the label. Rejected: Label, Alt, Caption (least movement); Label, Caption, Alt.
- **Caption control: `TextArea rows={2}`, content `lang`, no `maxLength` (D2).** As the image editor's caption and alt; the server reports `TOO_LONG`. Rejected: `autoGrow`; `TextInput`, which would lose stored line breaks.
- **Caption copy (D3).** The Russian "Label" is already «Подпись», so «Подпись (необязательно)» cannot be reused. Rejected: «Пояснение (необязательно)». The hint says that students see it; there is no warning about a caption that gives the answer away (accepted by the backend).
- **Only "Add accepted answer" until the first entry; counter from the first entry (D4).** Up to 12 pictures, progressive disclosure. Rejected: one empty input always; a disclosure. It departs from "Extra labels", whose counter always shows.
- **Names (D5).** Field "Other accepted answer n"; the Add button's `aria-label` starts with its visible text and ends with the picture number; a remove button is "Remove answer: <text or field name>, picture n". The row is already a group "Picture n".
- **Mode switch (D6).** As the extra labels: the answers stay in row state, `emit` omits them outside `type`, a warning before, a note with a polite status after, restored on switching back, dropped by "Discard changes" and "Load saved version". A kept answer is left out of the check snapshot outside `type`. Rejected: a confirmation dialog; disabling `pick` and `drag`.
- **Both kinds of kept text (D23).** Each kind follows its own rule: its warning shows while its rows stand on the screen, its note while its texts are kept hidden by the present mode. So in `type` the warning is the answers' and the note the extra labels', in `pick` and `drag` the other way round; a warning and a note can stand together. `LP/Editor.tsx` today has one `warned` flag, one `cleared` string and one `LiveStatus`, all about extra labels: the warning text and the `cleared` string are now chosen by the mode, and one warning paragraph (the group's description), one note paragraph and one `LiveStatus` still serve, so each switch announces only the note that appears with it (`pick` to `drag` changes no string and announces nothing). A Save sends only the texts of the present mode; "Saved" is read when that payload equals the stored one, kept texts aside (R8-S18).
- **Payload.** Caption and answers are sent as typed, line breaks kept; a blank caption and an empty list are omitted. A blank answer entry is not omitted: the client check refuses it in `type`.
- **Client check.** In `type` the repeat check is per picture (label, then its answers, exact match; a text over 100 is not compared); across pictures repeats are allowed. In `pick` and `drag` one set for all labels and extra labels, as today. Lengths and the count of 4 are not checked by the client (Add is disabled at 4). The further answers of a picture in `Snapshot` are an optional field, so the hand-built snapshot of the R2-S8 test stays as it is.
- **Server errors.** `PATH` learns `pictures[i].caption` and `pictures[i].otherAnswers` (`[j]`). An entry or caption error stands at its control. A list-level error stands under that picture's Add row; it marks no control, so the pane shows the banner too (D9). In `pick` and `drag` no answers control exists, so only the banner shows. Rejected: a marked group without a banner.
- **Group hint in `type` (D7):** "Add 2 to 12 pictures."; `pick` and `drag` keep theirs.
- **Remove dialog (D8, D20):** a second body key for a row with a non-blank caption or at least one non-blank further answer, the answers kept hidden in `pick` and `drag` included (they are lost with the row); blank fields do not count. The title and buttons stay. Rejected: the same body for all, silent about the new texts; a changed body for all.
- **Caption in the view (D10, D11).** `<figure>` holding the frame and a `<figcaption>` only when a caption exists, muted `--text-base`, `white-space: pre-wrap`, `overflow-wrap: anywhere`, content `lang`, `PlainText`. The input, select and drop button get `aria-describedby` to it, after their error if they have one (`TextInput`, `Select` take `describedBy`). The line break is proven in the DOM text (R8-S13) and as lines in the browser (R9-S3, D26). Rejected: `pre-line`; collapsed white space; figure only, which Tab users would miss. The caption is not in the drag button's name and not part of the view's state key, so editing it keeps the texts tried in the preview.
- **No "Translate" on the caption (D12).** The result list keeps today's rule: translatable for `pick` and `drag` (one label), not for `type`.
- **Right answer list (D13).** `listOf` moves from `items/gapFill/entry.tsx` to `items/resultUnits.ts` and fills `result.rightAnswer`'s `{{answer}}`: content language, else the UI language; label first, then stored order. The joined list is one string shown through `PlainText`. Rejected: "Right answer: ran" plus a second line "Also accepted: …", which would avoid MODIFIED R7 but differs from gap fill.
- **No caption in result rows (D14);** the thumbnail and "Picture n" identify the row.
- **Stored `otherAnswers: []` (D15):** as `extraLabels: []` today: opens "Saved", omitted on a Save after any edit; an edit and revert reads "Unsaved changes". Rejected: a `normalisePayload`.
- **Two columns (D16):** controls under captions of different length are not aligned. Rejected: subgrid.
- **One list component.** The "Extra labels" list (inputs, compact close `IconButton`, quiet "Add", counter, focus targets) is extracted into one component in `LP/`, used by the extra labels and by the further answers; the answers hide their counter when empty. It is not shared across item types.

## Files

- `LP/project.ts` (caption in the projection and content type), `LP/View.tsx`, `LP/View.module.css`.
- `LP/Editor.tsx`, `LP/Editor.module.css`, the extracted list component, `LP/messages.ts`, `LP/limits.ts` (300 and 4).
- `LP/AnswerResult.tsx`, `items/resultUnits.ts`, `items/gapFill/entry.tsx`.
- `frontend/src/i18n/en.json`, `ru.json`; `frontend/e2e/itemLabelPictures.spec.ts`, `itemLabelPicturesAnswer.spec.ts`.

## Tests

New Vitest tests go to new files, not into `LP/Editor.test.tsx`.

| File | Scenarios |
|---|---|
| `LP/Caption.test.tsx` (new) | view and projection: R8-S13, R8-S14, R8-S15 |
| `LP/CaptionEditor.test.tsx` (new) | R8-S1, R8-S2, R8-S3, R8-S11, R8-S12, R9-S1 |
| `LP/OtherAnswers.test.tsx` (new) | R8-S4 to R8-S10, R8-S18 |
| `LP/AcceptedAnswers.test.tsx` (new) | R8-S16 |
| `frontend/e2e/itemLabelPictures.spec.ts` | R9-S2, R9-S4 |
| `frontend/e2e/itemLabelPicturesAnswer.spec.ts` | R8-S17, R9-S3 |

Modified scenarios: R1-S2 is proven by the existing test in `LP/Editor.test.tsx`, whose hint assertion changes (D18) and which gains assertions for "Add accepted answer" and "Caption (optional)": their place in the row and the content `lang` of the caption (D25; never fewer assertions); R3-S1 by the existing `LP/project.test.ts` test together with R8-S15; the bodies of R2 and R7 by R8-S5 to R8-S7 and R8-S16.

R8-S7: the stored item holds `extraLabels: []` (D27). Without it the payload back in "type" equals the stored one, the footer reads "Saved" and "Save" is disabled, so the third press could not send. The empty list is not sent again (as in D15), so the item stays unsaved.

## Risks / Trade-offs

- [A new field added to `emit` but not to `fieldsFrom`] the resync sees a difference on every render and loops or resets rows -> both read and write the same fields, and `fieldsFrom` drops the answers outside `type`, as it does the extra labels; R8-S2 and R8-S9 prove it.
- [Answers kept hidden in `pick` or `drag`] a blank one would block Save unseen -> left out of the check snapshot (R8-S9).
- [A CRLF caption from an API client] becomes LF once the teacher edits it in the textarea (browser behaviour, inferred); an unedited one is sent as stored.
- [`aria-describedby` merged with an error] the error stays first (R8-S13).
- [Two-column view] captions of different length put the two controls of a row at different heights (D16), as error messages do today.

## UI design

### Screens touched

- Teacher lesson page, the Picture labels editor and its "How students see it".
- Lesson preview, student lesson, homework and live pages (the same View).
- The result rows on the student pages and the teacher's results.

### Layout (desktop and 360 px)

The editor row keeps its shape: the fields column beside the thumbnail from 24rem, under it below. The view keeps one column below 28rem, else two. At 360 px everything stacks and wraps; no horizontal scroll.

### States per screen

| Screen | Empty | Error | Loading | Disabled | Success |
|---|---|---|---|---|---|
| Editor row, `type` | button "Add accepted answer" only, empty caption | danger border and message under the input or textarea; list message under the Add row | as today (upload) | Add disabled at 4 | counter "n of 4" from the first entry |
| Editor row, `pick`/`drag` | empty caption | caption error | as today | as today | no answers control |
| View | no caption: as today | failed frame: caption stays | frame loading: caption stays | caption unchanged, full opacity | caption under the picture |
| Result row | - | - | - | - | wrong row lists all answers |

### Copy (keys under `items.labelPictures`; en / ru)

A `␣` is a no-break space (U+00A0).

| Key | en | ru |
|---|---|---|
| `caption` | "Caption (optional)" | «Текст под картинкой (необязательно)» |
| `captionHint` | "Students see it under the picture." | «Ученики видят его под картинкой.» |
| `hintType` | "Add 2 to 12 pictures." | «Добавьте от 2 до 12␣картинок.» |
| `answers.item` | "Other accepted answer {{number}}" | «Другой допустимый ответ {{number}}» |
| `answers.add` | "Add accepted answer" | «Добавить допустимый ответ» |
| `answers.addFor` | "Add accepted answer: picture {{number}}" | «Добавить допустимый ответ: картинка {{number}}» |
| `answers.counter` | "Other accepted answers: {{count}} of {{max}}" | «Другие допустимые ответы: {{count}} из␣{{max}}» |
| `answers.remove` | "Remove answer" | «Удалить ответ» |
| `answers.removeContext` | "{{answer}}, picture {{number}}" | «{{answer}}, картинка {{number}}» |
| `answers.willRemove` | "Other accepted answers exist only in typing mode: the other modes remove them." | «Другие допустимые ответы есть только в␣режиме ввода: в␣остальных режимах они удаляются.» |
| `answers.cleared` | "Other accepted answers were removed: only typing mode has them. Switch back to restore them." | «Другие допустимые ответы убраны: они есть только в␣режиме ввода. Вернитесь к␣нему, чтобы восстановить их.» |
| `removeDialog.bodyTexts` | "Picture {{number}} and all its texts are removed from the editor. The item changes when you save." | «Картинка {{number}} и␣все её тексты удаляются из редактора. Задание изменится, когда вы сохраните.» |
| `errors.caption.TOO_LONG` | "The caption is longer than {{max}} characters. Shorten it." | «Текст под картинкой длиннее {{max}}␣символов. Сократите его.» |
| `errors.answer.REQUIRED` | "Enter the answer or remove it." | «Введите ответ или удалите строку.» |
| `errors.answer.TOO_LONG` | "The answer is longer than {{max}} characters. Shorten it." | «Ответ длиннее {{max}}␣символов. Сократите его.» |
| `errors.answer.INVALID_FORMAT` | "This answer repeats the label or an earlier answer." | «Такой ответ уже есть: он совпадает с␣подписью или ответом выше.» |
| `errors.answers.tooMany` | "Use at most {{max}} other accepted answers." | «Других допустимых ответов может быть не больше␣{{max}}.» |

### a11y (focus order, keyboard, aria-*)

- Tab order follows the DOM: Up, Down, Remove picture, Label, answers (input, remove)*, Add answer, Caption, Alt, upload. All native, no key handlers.
- Add focuses the new input; Remove the input that took its place, else the one before, else that picture's Add button; never `<body>`.
- The Add and Remove buttons carry the picture number in `aria-label`; the mode group is described by the warning; the note is announced by a polite status.
- With both kinds of kept text (D23) a warning and a note stand together: the group is described by the one warning, and the status reads only the note that appears with the switch.
- A captioned control is described by its caption (`figure`/`figcaption` plus `aria-describedby`), the error first.

### Components and tokens

Reused: `TextArea`, `TextInput`, `IconButton` (compact, close), quiet `Button` (plus), `FieldErrors`, `ResultRows`, `PlainText`. New: the list component extracted inside `LP/`. No new token.

### Visual plan

Tokens: no new token.

- **Editor, picture row, `type`** (primary: Label; secondary: answers, caption; tertiary: hints, counter, alt, upload)
  - `.fields` column, gap `--space-group`, beside the thumbnail from 24rem, under it below: Label; answer rows (`ol`, gap `--space-group`); Add row; Caption textarea; Alt text (unchanged); upload area unchanged below the pair.
  - Answer row: input flex 1, remove button beside it at `--space-button-gap`, offset below the label as `.extraRemove`. Add row: quiet "Add accepted answer" + muted `--text-small` counter, wrapping, `--space-inline`/`--space-group`; not shifted (as the extra-label add row).
  - 0 entries: button only. 1-3: rows, button, counter. 4: button disabled. Errors: danger border and message under the input or textarea; list message under the Add row.
- **Editor, `pick`/`drag` row:** Label, Caption, Alt; no answers control.
- **Editor, mode group:** warning line (muted `--text-small`, group described by it) under the mode hint while `type` has any answer row; after switching to pick/drag the info-icon note plus polite status, same classes as the extra-label note; the warning of one kind and the note of the other can stand together, warning first (D23). Rows hint: `type` "Add 2 to 12 pictures."
- **Remove dialog:** same layout; second body text when the row has a non-blank caption or answer (D20).
- **View, type and pick:** cell = figure (frame, caption; gap `--space-adjacent`), then the control; gap figure to control `--space-inline`. Without a caption the DOM and spacing are unchanged. Caption: muted `--color-text-muted`, `--text-base`, `--line-height`, `pre-wrap`, `overflow-wrap: anywhere`. Primary: picture; then control; caption quiet.
- **View, drag:** same figure and caption, the drop button under it at `--space-inline`; bank and "Start again" unchanged.
- **View, states:** loading/failed frame unchanged, caption stays; marked or disabled control: caption unchanged, full opacity; no captions: as today.
- **Result, wrong row:** the muted right-answer line lists all answers ("a, b, or c"), wraps under the same x; correct rows unchanged; teacher results identical.
- **Phone 360:** one column, everything stacked and wrapping; no horizontal scroll.

### Live-check items

All on a teacher and a student of one course; `en` and `ru`.

- `/teacher/courses/:courseId/lessons/:lessonId?item=…`, teacher, 360 px and 320 px, `ru`: row with 4 answers of 100 letters (one unbroken), 300-character caption with line breaks, errors shown. Not a shot: phone width.
- Same route, teacher, `en`, keyboard only: Add, type, Remove, focus targets, Tab order, switch mode and back with arrow keys. Not a shot: behaviour.
- Same route, 1600 px and wider (editor two columns): preview beside the form with long captions. Not a shot: outside 1280x800.
- `/student/courses/:courseId/lessons/:lessonId`, student, 360 px, `ru`: 12 pictures with long captions in type, pick, drag; marks and result rows. Not a shot: phone width.
- Same route, student, screen reader (VoiceOver): the caption is read with the input, select and drag button. Not a shot: audio.
- `/student/homework/:homeworkId`, student, `en`: caption and result list. Not a shot: same component as the lesson page.
- `/teacher/live/:sessionId` and `/student/live`: captions shown; teacher rows list the answers. Not a shot: same components.
- `/teacher/courses/:courseId/lessons/:lessonId/preview`, teacher: captions shown. Not a shot: same component as the lesson page.

### Shot list

Desktop 1280x800, `en`, one capture method.

1. Full: teacher editor, `type` item, row 1 with caption and two answers, row 2 with none.
2. Full: student lesson, `type` item with captions after a wrong answer (caption, inputs, result rows with the list).
3. Full: student lesson, `drag` item with captions, one label placed.
4. Two crops: editor row errors (blank answer and repeated answer; caption too long). They never stand together: the client check stops the send before the server can refuse the caption.
5. Crop: editor row with 4 answers, Add disabled.
6. Crop: mode group with the warning (`type`).
7. Crop: the cleared note after switching to `pick`, with a row without the answers control.
8. Crop: remove dialog with the second body text.
9. Crop: pick view cell with a multi-line caption.
10. Crop: teacher results row with the answer list (shows the second caller of the rows).
11. Crop: student view cells without captions.
12. Crop: marked input ("Check" with its label empty) that keeps its caption.
13. Crop: mode group in `pick` with the extra-labels warning and the answers note together.
14. Crop: pick editor row with an empty caption.
15. Crop: "Extra labels" group in `pick` with one label.
16. Crop: pick editor row with a caption error.

Before (crops only, from `main`): editor picture row; student view cell; wrong result row.

No shot: type-mode draft hint (Editor test R1-S2); `ru` and 360 px (e2e and live check); loading/failed frame (unchanged, R3-S6); disabled controls while busy (unchanged, R5-S7); the list-level "too many answers" error under the Add row (cannot be reached locally: the client sends at most 4; R8-S10 with a mocked answer).

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart." (design-code.md#Components/Fields)
- "Input, textarea and select: height `--control-height` (textarea: padding `--space-inline` and `--space-group`, vertical resize)" (design-code.md#Components/Fields)
- "Optional fields get "(optional)" in the label" (design-code.md#Components/Fields)
- "An input row (input + button) uses `--space-button-gap`." (design-code.md#Components/Fields)
- "Buttons never touch fields, cards or each other (`--space-button-gap` between buttons; `--space-adjacent` inside a word-button group)." (design-code.md#Space and shape)
- "`--space-adjacent` inside a thing, `--space-inline` between siblings on a line, `--space-group` inside a group" (design-code.md#Space and shape)
- "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute" (design-code.md#Space and shape)
- "Error: an input gets a `--border-width-strong` `--color-danger-text` border … an alert icon at `--icon-size-small` and the message below it in danger text at `--text-small`; `aria-invalid="true"` and `aria-describedby`. A form-level error is a banner." (design-code.md#States)
- "`:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used." (design-code.md#States)
- "Create and page-level quiet actions are icon + word in text colour, including repeated "Add item" … and "Add option". Their icon is `plus`." (design-code.md#Buttons, icons and tooltips/Button roles)
- "Icon-only buttons only for repeated row actions (Remove option ×) and universal symbols" (design-code.md#Buttons, icons and tooltips/Button roles)
- "The `aria-label` is the tooltip's i18n text plus the object … the visible text is the start of the accessible name (WCAG 2.5.3). No `title` attribute." (design-code.md#Buttons, icons and tooltips/Tooltips and icon-only buttons)
- "Answer options: a three-column grid (… the text input, a Remove icon button ×) … then a quiet "Add option" button (icon + word)." (design-code.md#Components/Builder)
- "A confirmation's body text is `--color-text` and is the dialog's description" (design-code.md#Components/Dialog)
- "a caption in muted `--text-base`" (design-code.md#Components/Lesson and homework (student))
- "Never below `--text-small`. … student content is never small." (design-code.md#Type)
- "Student reading text (lesson, homework, builder preview): `--text-reading` with `--line-height-reading`." (design-code.md#Type)
- "At 360 every page fits without horizontal scroll" (design-code.md#Layout and screens)
- "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping … not by truncating." (design-code.md#Layout and screens)
- "Content blocks in a lesson carry the course's `lang`; the UI carries the UI language" (design-code.md#Accessibility)
- "Target size: controls are `--control-height`; row icon buttons are `2rem` with a mouse" (design-code.md#Accessibility)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`" (design-code.md#Accessibility)
- "UI copy is neutral, sentence case, second person, no apologies" (design-code.md#Copy and languages)
- "«» quotes; `…` for the ellipsis …; In Russian copy a one-letter word is followed by a non-breaking space (U+00A0)." (design-code.md#Copy and languages)
- "Buttons never touch fields, cards or each other. … Controls go exactly where the spec says." (project-rules.md#Base rules)
- "Tokens only. Reuse an existing token first" (project-rules.md#Resolved conflicts, C3)
- "Native elements first … Never add key handlers to a `<button>`" (project-rules.md#Resolved conflicts, C7)
- "Is space inside a group smaller than space between groups, so grouping is visible?" (visual-criteria.md#2. Spacing scale)
- "Does the screen show only what the task needs, with nothing that could be removed?" (visual-criteria.md#6. Density)
- "**Progressive disclosure:** is complexity revealed only when the user needs it?" (critique-rubric.md#Checklist)
- "A complex image gets a longer description through `aria-describedby` or a `<figcaption>`." (accessibility.md#Text alternatives (1.1))
- "Text containers handle long content: … `overflow-wrap: anywhere`" (checklist.md#Content Handling)
- "Say what went wrong and how to fix it (C10)." (frontend-design-copy.md#Writing in the interface)
