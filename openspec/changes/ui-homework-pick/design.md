# Design

## Context

`LessonView` (`pages/LessonPage.tsx`) is keyed by course and lesson, holds the selected item as `?item`, and guards unsaved work with `leaveItem`/`ask`. Item rows are `ui/ItemRows.tsx`. The homework endpoints of the `homework` capability exist; the client has none for them. `AssignStudentDialog` has the dialog phases this change needs.

## Goals / Non-Goals

**Goals:** pick items on the lesson page and add them to one student's homework, with every refusal explained.

**Non-Goals:** see "Out of scope" in the proposal.

## Decisions

The product decisions are D1-D23 in the proposal. The build follows them:

1. Select mode and the ticked ids are state of `LessonView`. Its key by course and lesson drops them on a lesson change or on leaving the page (D2). "Select" is in the head actions after "Preview" (D1); it goes through `leaveItem`, then the address loses `?item` by replacing the entry. A `?item` that appears while the mode is on (Back or Forward) ends the mode (D22).
2. The count and the ids sent are derived from the ticked ids and the loaded items, walked in part order and position, so an item that left the list leaves the selection (D8) and the order is the outline's (D11).
3. `ItemRows` gets the select mode: a `label` row with `ChoiceInput` (extended with `disabled`) in place of the row button. Display-only is `group === 'material'` of the catalogue row of the type (D5); a type with no row is selectable.
4. The typed dialog values are held by the page while the mode is on, not by the dialog (D13).
5. `api/homework.ts`: list, create, add item. `POST` sends null for a blank `title`, `instruction` or `dueDate` (the backend answers 400 `REQUIRED` to a blank string).
6. The `PUT` loop is sequential and checks before each request that the page is still mounted (D15). `Dialog busy` blocks Escape and close only, so leaving by browser Back is covered by that check.
7. The refused item of a `POST` is read from `errors[0].field` (`itemIds[i]`) and named by its row name "{type}, {text}". A `POST` failure with no `status` re-reads the list (D17).
8. A homework date in an option is formatted as `CoursePage` formats dates (`dateStyle: 'long'`, the UI language, the browser zone); no due date is shown.
9. The date field is `type="date"` with `max="9999-12-31"`; `validity.badInput` and a value longer than 10 characters give `homeworkDialog.badDate`.

No new dependency. No Flyway migration. `.agents/design/design-code.md` edits (A1), exactly:

- Components/Badge: delete the sentence `"Students send it" (homework part, `send`) is a neutral badge in the part heading.`
- The part head description: `..., muted) and, for a homework part, the "Students send it" badge; "Delete" ...` becomes `..., muted); "Delete" ...`.
- `the homework panel follows #56.` becomes `the homework pages follow #422-#424 and #491-#496.`
- `- The homework concept and due dates: #56, #135.` becomes `- The homework concept and due dates: #422-#424, #491-#496.`

## Risks / Trade-offs

- **Existing requirements and tests change** (D1, D20): the head order gains "Select". The tests to change are listed below; they gain "Select" and lose nothing.
- The head row may wrap to two lines with three buttons on a narrow screen or outline column, above all in Russian at 360 px (not measured). The row keeps one line's height while loading (`BuilderHeader` `reserveActions`), so on a phone the content may move down when the buttons come; `web-content-structure` R20-S14 and `web-content-items` R21-S2 claim no movement at 80rem, where the row is expected to fit.
- A lost `POST` answer can leave a homework the teacher cannot see until #492; the message of D17 and the list are the mitigation.
- After #941 merges, `ITEM_TEACHER_ONLY` shows as the "cannot be added (code)" line until milestone 08 (accepted by the issue).
- `design-code.md` will not describe select mode (A1), although `index.md` "Precedence" asks a behaviour change to update the design file.

### Existing tests that change

A planned change of existing tests that weakens nothing: each keeps every assertion and gains "Select". Paths are under `frontend/`; lines are those at the start of the change.

| Test | File:line | Change |
|---|---|---|
| web-content-items/R21-S1 | `src/pages/LessonPage.test.tsx:5685-5688` | the head row's children gain `'Select'` after `'Preview'` |
| web-content-items/R21-S2 | `src/pages/LessonPage.test.tsx:5769` | `'RenamePreview'` becomes `'RenamePreviewSelect'` |
| web-content-items/R21-S3 | `src/pages/LessonPage.test.tsx:5795-5796` | "Select" stands next after "Preview", the first skip link next after "Select" |
| web-content-items/R21-S3 | `e2e/lessonPreview.spec.ts:623-634` | a "Select" stop between "Preview" and the skip link, forward and with Shift+Tab |
| web-content-items/R21-S10 | `e2e/lessonPreview.spec.ts:731-800` | «Выбрать» / "Select" is also shown, unclipped and overlapping nothing |
| web-content-items/R14-S1 | `e2e/items.spec.ts:8256-8260` | one more Tab, with "Select" focused, after "Preview" |
| web-content-items/R14-S2 | `e2e/items.spec.ts:8299-8301` | one more Tab before the first link |
| web-content-items/R14-S6 | `e2e/items.spec.ts:8495` | the walk from "Rename" takes 14 steps, not 13, so it still reaches "Add part" |
| web-content-items/R14-S7 | `e2e/items.spec.ts:8584-8585`, `8613-8614` | one more Tab before the first link, twice |
| web-content-items/R14-S9 | `e2e/itemDraft.spec.ts:213-217` | one more Tab, with "Select" focused, after "Preview" |
| web-content-structure/R9-S15 | `e2e/partsPhone.spec.ts:173` | `ru.homeworkSelect.start` after the "Preview" name |
| web-content-structure/R20-S24 | `e2e/lessonMarks.spec.ts:1576`, `1589`, `1628` | `'Select'` after `'Preview: Greetings'` in the three orders |

The list comes from a search of `frontend/src` and `frontend/e2e`; the full run is the check.

## UI design

### Screens touched

The teacher's lesson page `/teacher/courses/:courseId/lessons/:lessonId` (normal and select mode) and a new "Add to homework" dialog on it.

### Layout (desktop and 360 px)

```
desktop, select mode                          360 px, select mode
+--------+----------------------+---------+   +-------------------------+
| tree   | Greetings            | (empty  |   | < title bar             |
|        | Vocabulary 3 items   |  editor |   | Vocabulary 3 items      |
|        | [x] icon Type  text  |  text)  |   | [x] icon Type  text     |
|        | [ ] icon Type  text  |         |   | [ ] icon Type  text     |
|        |     Cannot be added… |         |   |     Cannot be added…    |
|        |----------------------|         |   |-------------------------|
|        | Selected: 1          |         |   | Selected: 1             |
|        | [Add to homework]    |         |   | [Add to homework]       |
|        | [Cancel selection]   |         |   | [Cancel selection]      |
+--------+----------------------+---------+   | tab bar                 |
                                              +-------------------------+
```

The bar's buttons stand in one row where they fit. Normal mode is unchanged but for "Select" in the head row: "Rename", "Preview", "Select".

### States per screen

Lesson page:

- Normal: "Select" after "Preview" in the head row once ready; none while loading, on load failure, not found or in the phone editor view.
- Select, ready: checkbox rows, bar. Ticked rows filled.
- Disabled row: material types, with the reason.
- Loading or failed part: its existing state; no checkboxes until loaded.
- Nothing selectable: neutral message in the bar.
- None or more than 50 ticked: danger message in the bar above the buttons; it goes when the count changes.
- Success: success message in the outline's existing status place.

Dialog:

- Students loading ("Loading…" in the field's kept space), none (text and "Go to the course"), failed (alert with "Try again" in the primary's place).
- Homework list loading (muted "Loading…" under the select, "New homework" usable), failed (alert with "Try again").
- Form: "New homework" with three fields, an existing one with none; the body scrolls.
- Field errors: student required, bad date, server 400.
- Submitting: primary busy "Adding…", width kept; fields, "Cancel" and close disabled.
- Refusal or partial: danger message above the footer, first line what failed (600), then the reason, then the link for a closed lesson; partial adds "Already added:" and a plain list.

### Copy (i18n keys and text)

`en` / `ru`, formal «вы», neutral (D19).

| Key | en | ru |
|---|---|---|
| `homeworkSelect.start` | Select | Выбрать |
| `homeworkSelect.cancel` | Cancel selection | Отменить выбор |
| `homeworkSelect.add` | Add to homework | Добавить в домашнее задание |
| `homeworkSelect.count` | Selected: {{count, number}} | Выбрано: {{count, number}} |
| `homeworkSelect.none` | Choose at least one item. | Выберите хотя бы один элемент. |
| `homeworkSelect.tooMany` | Choose no more than 50 items. | Выберите не более 50 элементов. |
| `homeworkSelect.notAnswerable` | Cannot be added: there is nothing to answer. | Нельзя добавить: здесь не нужно отвечать. |
| `homeworkSelect.nothing` | Nothing here can be added to homework. | Здесь нечего добавить в домашнее задание. |
| `homeworkDialog.title`, `.submit` | Add to homework | Добавить в домашнее задание |
| `homeworkDialog.submitting` | Adding… | Добавление… |
| `homeworkDialog.cancel` | Cancel | Отмена |
| `homeworkDialog.student` | Student | Ученик |
| `homeworkDialog.studentPlaceholder` | Choose a student… | Выберите ученика… |
| `homeworkDialog.studentRequired` | Choose a student. | Выберите ученика. |
| `homeworkDialog.homework` | Homework | Домашнее задание |
| `homeworkDialog.new` | New homework | Новое задание |
| `homeworkDialog.untitled` | Homework of {{date}} | Задание от {{date}} |
| `homeworkDialog.titleLabel` | Title (optional) | Название (необязательно) |
| `homeworkDialog.instructionLabel` | Instruction (optional) | Инструкция (необязательно) |
| `homeworkDialog.dueLabel` | Due date (optional) | Срок сдачи (необязательно) |
| `homeworkDialog.badDate` | Enter the full date or clear the field. | Введите дату полностью или очистите поле. |
| `homeworkDialog.noStudents` | No students are assigned to this course yet. | К этому курсу пока не прикреплён ни один ученик. |
| `homeworkDialog.toCourse` | Go to the course | К курсу |
| `homeworkDialog.studentsFailed` | The students could not be loaded. | Не удалось загрузить учеников. |
| `homeworkDialog.homeworkFailed` | The homework list could not be loaded. | Не удалось загрузить список заданий. |
| `homeworkDialog.success` | Added to homework. Student: {{name}}. Items: {{count, number}}. | Добавлено в домашнее задание. Ученик: {{name}}. Элементов: {{count, number}}. |
| `homeworkDialog.error.lessonNotOpen` | The lesson is not open for this student. | Урок не открыт этому ученику. |
| `homeworkDialog.lessonsLink` | Go to {{name}}'s lessons | Уроки ученика: {{name}} |
| `homeworkDialog.error.notAnswerable` | There is nothing to answer in this item. | В этом элементе не на что отвечать. |
| `homeworkDialog.error.inHomework` | The item is already in another homework of this student that is not completed. | Элемент уже есть в другом незавершённом задании этого ученика. |
| `homeworkDialog.error.homeworkLimit` | This student already has 100 homework assignments that are not completed. | У этого ученика уже 100 незавершённых заданий. |
| `homeworkDialog.error.itemLimit` | A homework can hold no more than 50 items. | В задании может быть не больше 50 элементов. |
| `homeworkDialog.error.locked` | This homework can no longer be changed. Choose another one. | Это задание уже нельзя изменить. Выберите другое. |
| `homeworkDialog.error.other` | This item cannot be added ({{code}}). | Этот элемент нельзя добавить ({{code}}). |
| `homeworkDialog.error.gone` | The student, the homework or an item is no longer available. Check your choice. | Ученик, задание или элемент больше недоступны. Проверьте выбор. |
| `homeworkDialog.notCreated` | “{{item}}” cannot be added, so no homework was created. | Элемент «{{item}}» нельзя добавить, поэтому задание не создано. |
| `homeworkDialog.partial` | Added {{added}} of {{total}}. “{{item}}” was not added. | Добавлено: {{added}} из {{total}}. Элемент «{{item}}» не добавлен. |
| `homeworkDialog.added` | Already added: | Уже добавлены: |
| `homeworkDialog.maybeCreated` | The homework may have been created. Check the list above. | Возможно, задание уже создано. Проверьте список выше. |

Network, CSRF and other failures use the existing `errors.*`; field errors the existing `fieldErrors.*`; loading and retry the existing `ui.*`.

### A11y

- Tab order, normal mode: tree, "Rename", "Preview", "Select", then the outline as today (the first skip link, the parts, "Add part"), then the editor pane.
- Tab order in the mode: tree, enabled checkboxes in outline order, then the bar ("Add to homework", "Cancel selection"; the message is not a tab stop).
- Focus: entering goes to the first enabled checkbox (none: "Cancel selection"); "Keep editing", leaving and success go to "Select"; the dialog starts on "Student"; refusals stay on the submit button; field errors go to the first such field. Never `<body>`.
- A live region announces the count on entering and on each change. The disabled reason is linked by `aria-describedby`; disabled boxes are out of the tab order and the reason is read in browse mode.
- Native checkbox, select, date input and `dialog`. The document reserves the bar's height (`scroll-padding-bottom`), with the tab bar below 64rem.

### Components and tokens

- Reused: `Dialog`, `DialogActions`, `Select`, `TextInput`, `TextArea` (4 rows), `Button`, `StatusMessage`, `LiveStatus`, `TextLink`, `FieldSpace`, `Form`.
- Extended: `ChoiceInput` with `disabled`; `TextInput` with `type="date"` and `max` (or a small `DateInput` on `Field.module.css`); `ItemRows` with select mode.
- New: the dialog component and the select bar. No new or changed token, radius or shadow (A3).

### Visual plan

Lesson page, normal (desktop and 360): unchanged, plus quiet "Select" after "Preview" in the head row. Primary stays the editor's "Save"; "Select" is tertiary, as its neighbours. `--space-button-gap`, `--control-height`; the row wraps at 360.

Lesson page, select mode (desktop, 64rem and wider):

- Primary: the bar's "Add to homework". Secondary: rows with checkboxes. Tertiary: count, "Cancel selection", disabled reasons.
- The head keeps only the title; the tree stays; the editor pane shows its existing empty text. Part heads keep name and count.
- Row: checkbox, type icon, type name, text; the same `--control-height`, `--space-group`, divider edge and `--radius` as today. Ticked: `--color-accent-subtle`. No new density.
- Bar: sticky at the bottom of the outline column, `--color-surface`, top `--color-divider` edge, `--action-bar-height`, `--space-group`; count `--text-small` muted.

Lesson page, select mode (360): same rows; type, text and reason stack without side scroll. The bar above the tab bar (`--tabbar-occupied-height`): the count line, then the buttons in one column or two equal columns as they fit.

Disabled row: box at `--opacity-disabled`, `not-allowed`; text normal; reason on its own line, `--text-small`, `--color-text-muted`; no hover fill.

Bar message (none, too many, nothing selectable): danger (neutral for "nothing") `StatusMessage` directly above the buttons, inside the bar.

Dialog: `--dialog-width`; fields `--space-block` apart; footer right-aligned, a column below 64rem, "Cancel" first; primary "Add to homework". States as in "States per screen"; the homework loading line in muted `--text-small`.

Success: success `StatusMessage` in the outline's existing status place.

### Live-check items

- The lesson route, teacher, ru, 360 px: head row wrap, select mode, bar above the tab bar, last row not hidden (phone width is not shot).
- The same route, teacher, en and ru, 1024 px and 200% zoom: the bar in the outline column, long item texts.
- The same route, teacher, real iOS Safari and Android Chrome: date field empty and filled, the picker, dialog scroll with the keyboard open.
- The same route, teacher, keyboard only, VoiceOver: enter the mode, tick, the disabled reason, add, error focus, success.
- The same route, a lesson with 51 or more selectable items: the limit message.
- The same route, two tabs, the student sends the homework meanwhile: the locked refusal.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "one primary per group. Secondary: surface fill, control border. Quiet: transparent" `design-code.md#Buttons, icons and tooltips/Button roles`
- "Buttons never touch fields, cards or each other (`--space-button-gap` between buttons...)" `design-code.md#Space and shape`
- "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute" `design-code.md#Space and shape`
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form ... `aria-busy="true"`, and its width does not change" `design-code.md#States`
- "Error: an input gets a `--border-width-strong` `--color-danger-text` border ... `aria-invalid="true"` and `aria-describedby`. A form-level error is a banner." `design-code.md#States`
- "Empty: text that says what is missing and, where there is one, a `src/ui/` action" `design-code.md#States`
- "A field is a label (600), the control, an optional hint ... and an error" `design-code.md#Components/Fields`
- "Optional fields get "(optional)" in the label" `design-code.md#Components/Fields`
- "The safe choice comes first ... First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields." `design-code.md#Components/Dialog`
- ""Selected" (an item row in the builder) = `accent-subtle` fill plus the same 3px bar. The 3px bar is reserved for these two meanings" `design-code.md#Accessibility`
- "Every sticky or fixed bottom bar ... reserves its height on the scrolling container with `scroll-padding-bottom`, at every width and pointer type (WCAG 2.4.11)." `design-code.md#Accessibility`
- "At 360 every page fits without horizontal scroll" `design-code.md#Layout and screens`
- "Register: formal «вы» in lower case, neutral tone, sentence case" `design-code.md#Copy and languages`
- "action buttons are verbs in the infinitive ...; messages are in the imperative" `design-code.md#Copy and languages`
- "Labels are not shortened to fit: a long Russian label wraps" `design-code.md#Copy and languages`
- "C7 Native elements first (`<button>`, `<a>`, `<input>`, `<select>`, `<dialog>`)." `project-rules.md#Base rules`
- "C9 The touch target floor is 24 CSS px (WCAG 2.5.8, AA)." `project-rules.md#Base rules`
- "C10 Copy is neutral, in the second person, with no apologies. A message says what happened and how to fix it." `project-rules.md#Base rules`
- "C12 Focus on error follows the specs: `openspec/specs/web-client/spec.md` R14 (R14-S12) and R17 (R17-S3)." `project-rules.md#Base rules`
- "An action keeps the same name through the whole flow" `frontend-design-copy.md`

### Shot list

Desktop 1280x800, `en`, teacher:

1. Before: the lesson page with items (the head row changes).
2. The lesson page, normal, with "Select" after "Preview".
3. Select mode: ticked rows, disabled material rows, the bar.
4. The dialog, "New homework" filled, over the page.
5. The dialog, partial failure on an existing homework.

Crops, each a state with its own look: the disabled row with its reason; the bar with the "too many" or "none" message; the dialog with `LESSON_NOT_OPEN` and its link; the dialog with no assigned students; the success line.
