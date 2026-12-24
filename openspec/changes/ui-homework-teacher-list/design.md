# Design

## Context

Frontend only. The `homework` spec R1-R3 gives the API: the list entry is `{id, title, dueDate, status, itemCount, createdAt}`; `GET` one adds `instruction` and `items` (`{itemId, lessonId, lessonTitle, type, title, state}`); `PATCH` needs all three fields; the item `DELETE` answers 200, or 204 when it removed the last item (the homework is deleted); the homework `DELETE` answers 204; every write is 409 `HOMEWORK_LOCKED` unless the status is `new`.

## Goals / Non-Goals

Goals: the teacher's list, edit and delete (proposal). Non-goals: the proposal's "Out of scope".

## Decisions

1. **API functions** in `api/homework.ts`: a strict list reader (a new function; `listHomework`, its shape and its tests stay, D11), a strict read of one homework (also reading the `PATCH` 200 and the item `DELETE` 200), `PATCH`, item `DELETE` (a 200 gives the homework read from it; a 204 stays told apart) and homework `DELETE`. Blank fields are sent as null with the existing `orNull`. The read of one homework rejects (a load error): a body that is not an object, no usable id, a `title` or `instruction` neither a string nor null, a `dueDate` neither a real `YYYY-MM-DD` date nor null, an unknown `status`, `items` not a list, and an item that is null, has no usable `itemId`, has a `lessonTitle` or `type` that is not a string or a `title` neither a string nor null. Null fields and an unknown item type are legal.
2. **Status map**: `STATUS` of `StudentHomeworkPage` moves to a shared module used by both pages, with no behaviour change. Dates: `formatCalendarDate`, `isBeforeToday`.
3. **Labels**: `homeworkLabels(list, language, '', untitled)` (R4-S6), for the rows, the button names and the delete title.
4. **Name and language**: `ownLinkState` (it already drops `studentName` of another user), else `listCourseStudents`, loaded together with the list. The course is read once with `getCourse`; `lang` is `targetLanguage ?? instructionLanguage`, and none when that read fails.
5. **Save**: the date check comes first, before the "nothing changed" comparison (a half-typed date reads blank). The baseline is the homework as read; "changed" compares the values to be sent (after `orNull`) with it. After the `PATCH` answers 200 the baseline takes the sent values, so a retry after an answered failure sends no second `PATCH`; a removed item leaves the dialog after its answer. Nothing more is sent once the dialog is gone.
   - **Every 200** (D30): the homework in each `PATCH` 200 and item `DELETE` 200 is checked. If an item that is not marked is missing from it, the save stops (D23): no further `DELETE` is sent, and the dialog stays open showing the items as read, none marked, with the `itemGone` alert and focus on "Save". Otherwise the marked items missing from it count as removed and leave the dialog, and the rest of the marked are deleted one by one. A `DELETE` 204 keeps its own outcome (the homework is deleted).
   - **Unknown outcome** (D15): after a `PATCH` or item `DELETE` with no answer, a 5xx or a 200 whose body cannot be read (D30), the no-answer text is shown and nothing counts as unchanged until a `PATCH` answers 200: "Save" sends the `PATCH` with the shown values even if they equal the baseline. The homework in that 200 is the new baseline, and is checked as every 200.
6. **404 in a save**: read the homework. 404: close, read the list (its 404 is not-assigned). 200 without the item whose `DELETE` answered 404: the item counts as removed, items no longer returned leave the dialog, and the save goes on (D9), unless an unmarked item is not returned: then the save stops as in decision 5, with no further `DELETE` (D25). Any other 200: the client's usual message. The read gets no answer or a 5xx: the no-answer text; another error: the usual message; in both the dialog stays with the typed text and marks, focus on "Save" (D20).
7. **Partial message**: the "Removed N of M items" text is for an answered failure other than 400, 401, 404 and 409 after at least one removal of this save; with none removed the client's usual message is shown. None and 5xx always give the no-answer text, so no outcome is claimed.
8. **After a write**: the list is read again after a successful save or delete, after a 409 or 404, after a homework read by "Edit" with a status other than `new` (the locked outcome of D9, D16), and when either dialog is closed after anything was saved or a `PATCH` or `DELETE` of it got no answer or a 5xx (D19). The rows stay until it answers, only the newest read counts, and a failed read is the page's load error. A deleted row is removed at once. The status line and the locked or gone alert stand in one place above the table (above the load error when the read failed); one replaces the other, and pressing "Edit" or "Delete" clears them (D18).
9. **Focus after a write**: the delete target (next row with buttons, else previous, else `h1`) is chosen from the rows before the deleted one is removed; an item `DELETE` that answers 204 uses it too. A save targets the row's "Edit"; closing after an unknown outcome the row's "Edit" or "Delete". When the list read then fails, answers 404, or returns that row locked or without it, focus goes to the `h1` (D17), but only when it is still on the target row's control or on `<body>`; a teacher who moved it elsewhere keeps it (D26).
10. **Unsaved edits**: `useLeaveGuardRegistration(dirty, (proceed) => proceed())`. Only its `beforeunload` matters: the modal dialog makes the in-app links inert, and browser Back is not intercepted (#666).
11. **Item names** are "{type}, {title}", or the type alone, with the type named from the catalogue as the lesson page names it, an unknown type too.
12. No new dependency, no Flyway migration, no new or changed token, no `.agents/design/` edit (E1-E3).

## Existing tests that change (D13)

None loses an assertion; each gains the link "Homework".

| Test (`file:line`) | Scenario | Change |
|---|---|---|
| `frontend/src/pages/StudentLessonsPage.test.tsx:515-523` | web-course-students/R3-S12 | the main area's link list gains "Homework" first (it has no `aria-label`, so it is matched by its name); the three "Results" names stay |
| `frontend/src/pages/StudentLessonsPage.test.tsx:637-645` | web-course-students/R3-S1 | the same |
| `frontend/e2e/studentLessonsBulk.spec.ts:541-548` | web-course-students/R12-S16 | `slice(-3)` becomes `slice(-4)` with "Homework" between "Close all" and the first row; `at(-4)` (the back button) becomes `at(-5)` |
| `frontend/e2e/studentLessonsFit.spec.ts:529-535` | web-course-students/R4-S3 | `slice(-2)` becomes `slice(-3)` with "Homework" last before the rows |
| `frontend/e2e/studentLessonsFit.spec.ts:169` and `:304` | web-course-students/R4-S1, R4-S2 | new assertions for «Задания» and for the link's own line |

## Risks / Trade-offs

- `PATCH` has no version: two tabs overwrite each other silently (backend behaviour, unchanged here).
- The student sends the homework before "Edit" reads it: the locked outcome, nothing typed. Sent while the dialog is open: the 409 closes it and the typed text is lost; with nothing changed, "Save" just closes and the row stays stale until the next read.
- `PATCH` plus `DELETE`s is not atomic: "Save" can half succeed, and the messages say so or claim nothing.
- `homeworkLabels` stamps real titles too when two repeat: intended.

## UI design

### Screens touched

The teacher's student lessons page (the link); the new page `/teacher/courses/:courseId/students/:studentId/homework`; its edit dialog and delete dialog.

### Layout (desktop and 360 px)

```
desktop                                          360 px
+------+-------------------------------------+   +---------------------------+
| rail | Back: Anna Smith                    |   | < Anna Smith   (title bar)|
|      | Homework for Anna Smith             |   | Homework for Anna Smith   |
|      | (status line)                       |   | Week 1             [New]  |
|      | Homework        Status  Items Actions|  | Due March 20       3 items|
|      | Week 1          [New]   3     Edit  |   | Edit  Delete              |
|      |  Due March 20, 2026         Delete  |   |---------------------------|
|      | Week 0          [Completed] 1       |   | Week 0       [Completed]  |
|      |  Cannot be edited or deleted: ...   |   | Cannot be edited ...      |
+------+-------------------------------------+   | tab bar                   |
                                                 +---------------------------+

edit dialog (both widths; buttons stack at 360, "Cancel" first)
+ Edit homework ------------------------ x +
| Title (optional)       [..............] |
| Instruction (optional) [..............] |
| Due date (optional)    [yyyy-mm-dd]     |
| Items                                   |
| 1. Gap fill, Fill the gaps      Remove  |
|    Greetings                            |
| 2. Voice recording              Undo    |
|    Урок два · Will be removed when ...  |
|                       [Cancel] [Save]   |
+-----------------------------------------+
```

### States per screen

- Lessons page: the link with the table only.
- List: loading (`h1` and "Loading…"), ready, locked rows, empty (text and "Go to the course"), load error (`ErrorWithRetry`), not assigned (alert and course link; back control "Back: Lessons" / "Lessons", no name); status line "Homework saved." / "Homework deleted." or the alert for locked or gone, never both, above the table (above the load error), cleared by "Edit" or "Delete".
- Edit dialog: loading (Save disabled), load error ("Try again" in Save's place), ready, marked item, one item left (disabled "Remove" with the reason), saving (disabled, "Saving…"), field errors, partial, no answer, item gone meanwhile, other error (banner above the footer).
- Delete dialog: idle, deleting (disabled, "Deleting…"), error below the footer.

### Copy (i18n keys and text)

New namespace `teacherHomework`; reused: `homework.status.*`, `studentHomework.due|overdue`, `homeworkDialog.untitled|titleLabel|instructionLabel|dueLabel|badDate`, `lessonAccess.notAssigned|toCourse`, `ui.loading|tryAgain`.

| key | en | ru |
|---|---|---|
| link | Homework | Задания |
| title / titleFallback | Homework for {{name}} / Homework | Задания ученика: {{name}} / Задания |
| back / backFallback | Back: {{name}} / Back: Lessons | Назад: {{name}} / Назад: Уроки |
| tableLabel | Student's homework | Задания ученика |
| columns.title/status/items/actions | Homework / Status / Items / Actions | Задание / Статус / Элементы / Действия |
| itemCount (plural) | {{count}} item / {{count}} items | {{count}} элемент / элемента / элементов / элемента |
| edit / editFor | Edit / Edit: {{title}} | Изменить / Изменить: {{title}} |
| delete / deleteFor | Delete / Delete: {{title}} | Удалить / Удалить: {{title}} |
| locked | Cannot be edited or deleted: only new homework can be changed. | Изменить или удалить можно только новое задание. |
| empty | This student has no homework in this course yet. To give one, open a lesson of the course, press “Select”, tick the items and press “Add to homework”. | У этого ученика пока нет заданий по этому курсу. Чтобы задать, откройте урок курса, нажмите «Выбрать», отметьте элементы и нажмите «Добавить в домашнее задание». |
| loadFailed | The homework list could not be loaded. | Не удалось загрузить список заданий. |
| editDialog.title | Edit homework | Изменить задание |
| editDialog.loadFailed | The homework could not be loaded. | Не удалось загрузить задание. |
| editDialog.items | Items | Элементы |
| editDialog.remove / removeFor | Remove / Remove item {{number}}: {{name}} | Убрать / Убрать элемент {{number}}: {{name}} |
| editDialog.undo / undoFor | Undo / Undo removal of item {{number}}: {{name}} | Вернуть / Вернуть элемент {{number}}: {{name}} |
| editDialog.willRemove | Will be removed when you save. | Будет убран после сохранения. |
| editDialog.lastItem | A homework keeps at least one item. To remove it, delete the homework. | В задании должен остаться хотя бы один элемент. Чтобы убрать его, удалите задание. |
| editDialog.cancel / save / saving | Cancel / Save / Saving… | Отмена / Сохранить / Сохранение… |
| editDialog.partial | Removed {{done}} of {{total}} items. The others are still in the homework. Save again to remove them. | Убрано элементов: {{done}} из {{total}}. Остальные ещё в задании. Сохраните ещё раз, чтобы убрать их. |
| editDialog.noAnswer | No answer came from the server. Your changes may have been saved. Saving again is safe. | Сервер не ответил. Возможно, изменения уже сохранены. Сохранить ещё раз безопасно. |
| editDialog.itemGone | An item is no longer in this homework. The items have been updated. | Одного из элементов больше нет в задании. Элементы обновлены. |
| saved / deleted | Homework saved. / Homework deleted. | Задание сохранено. / Задание удалено. |
| errors.locked | This homework can no longer be changed. | Это задание уже нельзя изменить. |
| errors.gone | This homework no longer exists. | Этого задания больше нет. |
| deleteDialog.title | Delete {{title}}? | Удалить: {{title}}? |
| deleteDialog.body | The student no longer sees this homework. Their answers are kept. | Ученик больше не будет видеть это задание. Его ответы сохранятся. |
| deleteDialog.keep / confirm / confirming | Keep homework / Delete homework / Deleting… | Оставить задание / Удалить задание / Удаление… |

One-letter Russian words take U+00A0 after them (design-code Copy). A visible "Remove"/"Undo" must start its accessible name (design-code Tooltips, WCAG 2.5.3): the keys above do.

### a11y (focus order, keyboard, aria-*)

- 360/320: table's narrow layout (title and status; due line and item count; actions on their own line); title wraps, never truncated; dialog buttons stack, Cancel first. Link is one short line.
- Order, list: rail, back link, rows (Edit, Delete); below 64rem: back button, rows, tab bar. Lessons page: Open all, Close all, Homework, rows.
- Edit dialog: close, Title (first focus once loaded; Cancel while loading), Instruction, Due date, each item's Remove, Cancel, Save. Busy: fields and buttons disabled, Escape ignored (design-code Accessibility).
- Delete dialog: first focus "Keep homework"; title and body labelled and described (web-client R50-S1).
- Items are an `<ol>` (order is real); a marked item is announced by a polite status (WCAG 4.1.3); no colour or strike-through alone. The disabled "Remove" is described by the reason (`aria-describedby`).
- Page messages: "saved"/"deleted" is a status, locked/gone an alert; "Edit" or "Delete" clears the message, so the same text is announced again.
- Focus never stays on a removed control: the `h1` when the list read after a write cannot keep the row, unless the teacher moved focus elsewhere (decision 9).

### Components and tokens

Reused: `Page layout="full"`, `PageHeader`, `BackLink`, `PageContent`, `TextLink`, `Text`, `DataTable` (shape `primary-secondary-secondary-fit`), `StatusBadge`, `ButtonRow`, `Button`, `ErrorWithRetry`, `StatusMessage`, `Dialog`, `DialogActions`, `Form`, `TextInput` (native date), `TextArea`, `useSubmit`, the field-error hook, `useLeaveGuardRegistration`. Changed, additive (D22): `ui/Button` gets the prop `ariaDescribedBy` (sets `aria-describedby`; no caller changes) with a `Button` test. The overdue line is the existing `Text strong` (body colour, weight 600) with the additive prop `noMargin` (D27); no `DataTable` change. New: the page, the two dialogs and a CSS module for the dialog's item list. Tokens: existing only; new tokens: none.

### Visual plan

#### Student lessons page, table shown (changed)
- Hierarchy: h1; then total and table; "Homework" link is tertiary navigation above the total. Header unchanged.
- Tokens: `TextLink` (accent, underline). Layout: first child of `PageContent` after the banner; gap from `.content` (`--space-block`). Loading, error, empty, not-assigned: no link.

#### Homework list, ready
- Hierarchy: h1 primary; titles (`--weight-strong`) secondary; due, count, actions muted. No primary button.
- Layout: wide `BackLink`, `PageHeader` (h1 only, `phoneTitleBar`), status line or locked/gone alert in `PageContent` above the table, `DataTable` `primary-secondary-secondary-fit`; narrow areas primary / end-top / end-bottom / full.
- Row: title (`lang` = course); detail "Due {date}" or "Overdue: was due {date}" (existing `Text strong`); status `StatusBadge`; "{n} items"; `ButtonRow` muted "Edit", "Delete".
- Locked row: detail adds the reason line; actions cell empty.
- Tokens: existing only (`--color-text-muted`, `--weight-strong`, `--space-adjacent`). Density as the lessons table.

#### Homework list, other states
- Loading: h1 + "Loading…". Empty: `Text` + "Go to the course" link. Load error: `ErrorWithRetry` secondary (retry: busy `aria-disabled`, then h1). Not assigned: danger `StatusMessage` + course link, h1 "Homework". Malformed body: load error.

#### Edit dialog
- Hierarchy: title h2; fields; item list; footer "Cancel" (secondary), "Save" (primary). Width `--dialog-width`, centred form dialog, scrolls inside.
- Fields: as `HomeworkDialog` (`TextInput`, `TextArea rows=4`, native date `max="9999-12-31"`), `--space-block` apart; "(optional)" labels reused.
- Items: `<ol>`, divider between rows (`--color-divider`); name "{type full}, {title}" or type; muted `--text-small` lesson title; muted "Remove"/"Undo" (`reserveLabel`) at the row end, wrapping below at 360.
- Marked: muted "Will be removed when you save."; last remaining: disabled Remove, reason under the list.
- Loading: "Loading…" in body, Save disabled. Load error: alert, "Try again" in Save's place. Busy: "Saving…", `aria-busy`. Errors: field errors; banner above footer.

#### Delete dialog
- `Dialog` with `body` and `error` (confirmation form): "Keep homework" (secondary, first focus), "Delete homework" (danger); busy "Deleting…"; error below footer.

### Live-check items

Route L is `/teacher/courses/{c}/students/{s}/homework`; the account is the teacher of the assigned student in each.

- `/teacher/courses/{c}/students/{s}`, teacher, table shown, en and ru, 360 and 320: link line under the header; phone is not shot.
- L, teacher, homework of all statuses with a long title, en and ru, 360 and 320: narrow layout, actions on their own line, badge «На проверке», locked row, last row above the tab bar; phone is not shot.
- L, teacher, same data, ru, 1024: the actions take their own line under the name (only below a window of about 1232px: main at most 72rem plus the 5rem rail); width not shot.
- L, teacher, same data, ru, 1920: column widths; width not shot.
- L, edit dialog on a `new` homework of 10+ items, teacher, en and ru, 360 and 320: scroll to the footer, stacked buttons; phone is not shot.
- L, delete dialog, teacher, en and ru, 360 and 320: stacked buttons, "Keep homework" first; phone is not shot.
- L, edit dialog with an item marked and delete dialog, teacher, en, desktop, keyboard and VoiceOver: removal announcement, focus after delete, the status line announced; not visible in a shot.
- L, edit dialog with a changed title, teacher, en, desktop, reload: browser warning; not capturable.

### Shot list (desktop 1280x800)

1. Before: crop of the lessons page header and first rows (look changes).
2. Full: lessons page with the "Homework" link.
3. Full: list, en, all four statuses, one overdue, one untitled.
4. Full: list, ru (reason for the extra shot: long Russian strings in the badge, locked line and row buttons, which English does not show).
5. Full: edit dialog ready, one item marked for removal.
- Crops of the list: loading; empty; load error; not-assigned; the "saved" status line above the table; "Homework saved." above the load error (D31: the only state with two banners); the locked alert (the gone alert is the same component).
- Crops of the edit dialog: loading; load error; one item (disabled Remove); 10 or more items (D31: the numbers stay inside the fields' edge); field errors; "Saving…"; partial-failure banner; no-answer banner; item-gone banner.
- Crops of the delete dialog: idle; "Deleting…"; error below the footer.

Reasons: 1-2 show the changed look of the lessons page; 3 and 5 the new page and dialog; the crops show each state of the new components that the full shots do not.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins
- "One accent ... used rarely, for actions and place, never for status" and "Status is never colour alone" (`design-code.md#Direction`).
- "`todo`, `send`, `right` are homework status" (`design-code.md#Buttons, icons and tooltips/Icons`).
- "Primary: accent fill...; one primary per group. ... Danger: ... only for the destructive confirmation inside a dialog" (`design-code.md#Buttons, icons and tooltips/Button roles`).
- "Buttons never touch fields, cards or each other" (`design-code.md#Space and shape`).
- "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute" (`design-code.md#Space and shape`).
- "Loading ... the button is disabled, its label becomes the progressive form, `aria-busy="true"`, and its width does not change"; "Page loading is the text 'Loading…'"; "Empty: text that says what is missing and, where there is one, a `src/ui/` action" (`design-code.md#States`).
- "An input gets ... `aria-invalid="true"` and `aria-describedby`. A form-level error is a banner." (`design-code.md#States`).
- "Head: the title (h2) and a close icon button...; foot: buttons right-aligned, ... stacked in a column when narrow. The safe choice comes first... First focus ... goes to the first field, or to the safe choice" (`design-code.md#Components/Dialog`).
- "A confirmation's body text is `--color-text` and is the dialog's description ... Its request error is a banner under the footer buttons ... Form dialogs stay centred, their errors above the footer." (`design-code.md#Components/Dialog`).
- "Semantics: the table always carries explicit ARIA roles"; "Header cells are `--text-small`, muted, 600" (`design-code.md#Components/Data table`).
- "Narrow ... each row is a block with the name and status ... on the first line ..., the actions below" (`design-code.md#Components/Data table`).
- "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating" (`design-code.md#Layout and screens`).
- "UI copy is neutral, sentence case, second person, no apologies"; ru «вы», no «пожалуйста», busy label is a noun, ё, U+00A0 after one-letter words, "A name stays in the base case through a colon form" (`design-code.md#Copy and languages`).
- "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element"; "When the pressed control disappears, focus moves to a named target, never to `<body>`" (`design-code.md#Accessibility`).
- "Inside a dialog ... Escape closes an idle dialog and returns focus to its opener. A pending request keeps the dialog open." (`design-code.md#Accessibility`).
- "Content blocks in a lesson carry the course's `lang`" (`design-code.md#Accessibility`); constitution §9 for Cyrillic content.
- "Destructive actions need a confirmation in a native `<dialog>`"; "Warn before navigation with unsaved changes (`beforeunload` or router guard)"; "Dates/times: use `Intl.DateTimeFormat`" (`checklist.md#Rules`).
- "Error prevention ... work kept when something fails (no wiped form)" (`critique-rubric.md#Nielsen's 10 heuristics`).
- "Is there one clearly primary element per screen"; "Do empty, loading and error states keep the layout steady" (`visual-criteria.md#1. Hierarchy`, `#6. Density`).
- "Name things by what users understand"; "An action keeps the same name through the whole flow" (`frontend-design-copy.md#Writing in the interface`).
