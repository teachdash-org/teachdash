# Design

## Context

See proposal.md for the motivation. `StudentsPage.tsx` keeps one "Just added" id (`pinnedId`)
and its single-add handler `onAdded` replaces the link box, closes the dialog and reloads.
`AddStudentDialog.tsx` is the pattern for the form; `VocabularyImportDialog.tsx` is the closest
model for a paste with per-line failures. The endpoint is `student-enrolment` R17-R19: 200
`{created, failed, results}` with one entry per line in order, 1 to 30 lines.

## Goals / Non-Goals

**Goals:** the dialog, its parser and result, built from existing parts, with no new token and no
new dependency.

**Non-Goals:** CSV reading, repeating the backend's name and email rules, any backend change or
Flyway migration.

## Decisions

- **Parser as a pure module** (`frontend/src/bulkStudents.ts`, next to `userRules.ts`), so every
  separator form is a unit test. Split the text on `/\r?\n/`. A line is blank when it is
  whitespace only; line numbers are the raw lines, blank ones counted. Tokens are split by
  `[\s,;<>]+` (`\s` includes tab and U+00A0); the email is the one token with `@`. The name is the
  line without that token, trimmed of whitespace and `, ; < >` at both ends, with every run of
  whitespace collapsed to one space; then one surrounding pair of ASCII double quotes is
  removed (M24). It returns the students (line number, original line, name,
  email) or the problems.
- **One problem per line**, in this order: more than one `@` token or none, then no name, then a
  duplicate (emails compared lower-cased, only among lines with exactly one `@` token; it names the
  first of them). The over-30 problem is a separate first message and is not among the 10 line
  messages; "More lines to fix" counts the lines not shown. All lines are checked, also those
  after line 30.
- **API reader** in `api/teacherStudents.ts` (`addStudentsBulk`). The 200 is accepted only when
  `results` is an array with exactly one entry per sent line, each with an `index` in range (each
  once), a `status` of `created` or `failed`, and a usable `id` when created; anything else
  throws, which shows the generic error. Each created entry is reduced to `id` and a mode:
  `response` for a usable `setPasswordLink` (the string is dropped here, M19), else `mail` for a
  usable `mailedTo`, else none. A failed entry keeps `code` and the named fields. Counts, names,
  emails and line numbers of the result come from the sent lines, by `index`. Alternative:
  require a link or `mailedTo` per line; rejected, it would turn a successful batch into an
  error.
- **Result heading is the dialog title (M8).** `Dialog` gets an optional `titleRef` (the `h2`
  gets `tabIndex={-1}`) and a way to give the heading an `aria-describedby`; focus moves to it
  when the result replaces the form. No other dialog changes. Alternative: a second heading in
  the body (it restates the title).
- **Result table in `src/ui`** with its own CSS (pages import no CSS). `DataTable` has only page
  shapes and page gutters, and the dialog is at most `--dialog-width` wide (M4).
- **More than one pinned row.** `pinnedId` becomes an ordered list of ids. The shown list is the
  pinned students in that order (those the list holds), then the rest in the backend's order. A
  single add sets one id; a bulk answer with `created >= 1` sets the created ids in paste order;
  a removal filters out only the removed id.
- **Own bulk handler on the page.** It does not reuse `onAdded`: it keeps the dialog open, never
  calls `place(undefined)` (a one-time link would be lost, M7), and, for `created >= 1`, sets the
  pins and clears the removal and action messages. Every 200, and every network, 5xx or
  malformed answer (M16), calls `load()`; 400, 401 and 403 do not. An answer with 0 created
  changes nothing else on the page.
- **Request errors** follow `AddStudentDialog`: `useSubmit` for one request at a time and the
  banner; `useFieldErrors` places `timeZone`, `nativeLanguage` and `students` (`TOO_LONG` shows
  the over-30 text); an unplaced field gives the banner. `useRefocusAfterError` returns focus to
  the submit button. A 401 takes the existing session-ended path of the API client.

### Files and existing tests to edit

- New: `bulkStudents.ts` and `bulkStudents.test.ts`, `pages/AddStudentsDialog.tsx`,
  `pages/AddStudentsResult.tsx`, `pages/StudentZoneLanguageFields.tsx` (the time zone and native
  language fields, taken out of the single add), `pages/StudentsBulk.test.tsx`, the result table
  in `ui/`, `e2e/studentsBulk.spec.ts`.
- Edited: `pages/StudentsPage.tsx`, `pages/AddStudentDialog.tsx` (uses the shared fields, no
  change of behaviour), `api/teacherStudents.ts`, `ui/Dialog.tsx`, `ui/Dialog.module.css`,
  `i18n/en.json`, `i18n/ru.json`, `.agents/design/design-code.md` (only the sentences this change makes false:
  "Page header", one quiet button beside the primary; "Data table", one pinned "Just added" row).
- `pages/timeZoneField.test.tsx` (web-client R2-S6, R2-S12): add the "Add several students"
  dialog to its `FORMS`.
- `e2e/timeZone.spec.ts` (web-client R2-S11): add a case for the "Add several students" dialog
  (written, linted and type-checked in the code phase, not run).
- `pages/StudentsJoinLink.test.tsx` (R4-S1): still passes; extend it for the order of the three
  buttons and "Add several" being quiet.
- `e2e/studentsJoinLink.spec.ts`: the Tab order "Join link" then "Add student" (in the R4-S8
  test) gets "Add several" between them; the R4-S12 overlap check covers three buttons.
- `e2e/studentsHomework.spec.ts`: the header Tab stops after the `h1` (the `stops` list) get
  "Add several" between "Join link" and "Add student".
- Playwright names match by substring: the submit "Add students" contains "Add student". New e2e
  steps use `exact: true` or a dialog scope.

## Risks / Trade-offs

- [A lost answer after some lines were added; a resubmit gets `ALREADY_ENROLLED` and spends
  refused-lookup slots, `student-enrolment` R19] -> the list is reloaded behind the dialog (M16).
- [`RATE_LIMITED` also comes from the refused-lookup limit, so the mail text can be wrong] ->
  accepted (M3).
- [Extra columns end up in the name] -> accepted, out of scope (M15); the teacher sees the names
  in the list.
- [Escape or browser Back drops a pasted list] -> same as other dialogs; not changed.
- [A soft-wrapped long line looks like two] -> the message quotes the line (M5).

## Migration Plan

Frontend only; no data migration. Rollback is a revert.

## UI design

### Screens touched

`/teacher/students`: the page header, a new dialog (form and result) and the list after an add.

### Layout (desktop and 360 px)

Header: a `ButtonRow flush` of three that wraps, never full width; at 1280 one row, at 360 about
two rows in `en` and three in `ru` (estimate). Dialog: `--dialog-width` on wide screens,
`fullScreenNarrow` below `64rem`; actions right-aligned, stacked in a column when narrow. Between
fields `--space-block`, between buttons `--space-button-gap`. The result table has one narrow
layout at every width. The dialog scrolls when the window is short.

Result at 360:

    2 added, 1 not added                [x]
    A link is on its way to each address
    that was added.
    Not added
    Line  Student
    3     Boris Ivanov
          boris@example.com
          An account with this email already exists.
    [            Close            ]
    [ Add the failed lines again  ]

### States per screen

| State | Form | Result |
|---|---|---|
| empty | empty field, browser zone, no language | n/a |
| error | check messages under the field; field error under a select; banner above the actions | failed rows in the table |
| loading | language list loads inside `LanguageSelect`, with "Try again" | n/a |
| disabled | while busy: field, selects, search, Cancel, close | none |
| busy | submit "Adding…", `aria-busy`, same width, no spinner | n/a |
| success | replaced by the result | all added, partial, all failed |

### Visual plan

- **Page header (all states).** Primary "Add student"; "Join link" and "Add several" quiet, icon
  plus words (`link`, `plus`). Density unchanged.
- **Form, empty.** Title "Add several students" and close. Order: textarea (the primary element:
  largest, focused, 8 rows, `spellCheck={false}`), hint (`--text-small`, muted); time zone group;
  native language and hint; "Cancel" (secondary), "Add students" (primary).
- **Form, check errors.** Textarea `invalid` (`--border-width-strong`, `--color-danger-text`);
  `FieldErrors` under the hint: alert icon and message, `--space-adjacent` apart, wrapping
  anywhere. No banner.
- **Form, field error (400).** Message under the time zone or language select, existing field
  error look; `TOO_LONG` on `students` under the textarea.
- **Form, request failed.** `StatusMessage tone="danger"` above the actions.
- **Form, busy.** Disabled controls at `--opacity-disabled`.
- **Result, partial.** Title "2 added, 1 not added" (focused, `--text-large`). Under it the mode
  sentence (`Text tone="body"`, `--color-text`), then the table: caption "Not added" (weight 600);
  header cells `--text-small` muted; "Line" narrow, `tabular-nums`; "Student": name 600, email
  muted, reason body text, `overflow-wrap: anywhere`; `--color-divider` between rows; no card, no
  shadow, no danger fill. Actions "Close", "Add the failed lines again".
- **Result, all added.** Title "3 added, 0 not added", mode sentence, "Close" (primary). No
  table, no icon banner.
- **Result, all failed.** Title "0 added, 3 not added", no mode sentence, table, both buttons.
- **Result, response mode.** As above with the sentence that names "Send invite again". No link,
  field or Copy anywhere.
- **Page after.** New rows first in paste order, each "Just added" (neutral, `check`) then
  "Invite not used" (neutral, `clock`) after the name, wrapping under it. No link rows; an earlier
  box stays on its row. Actions line per `web-client` R40, unchanged.

### Copy (i18n keys)

New keys under `students.bulk`:

| Key | en | ru |
|---|---|---|
| open | Add several | Добавить несколько |
| title | Add several students | Добавление нескольких учеников |
| lines | Students, one per line | Ученики, по одному в\u00a0строке |
| hint | Name and email on each line, for example: Anna Smith, anna@example.com. You can paste from a spreadsheet. | В\u00a0каждой строке имя и\u00a0электронная почта, например: Анна Смирнова, anna@example.com. Можно вставить строки из таблицы. |
| submit | Add students | Добавить учеников |
| check.noEmail | Line {{number}}: no email address. “{{text}}” | Строка {{number}}: нет адреса электронной почты. «{{text}}» |
| check.noName | Line {{number}}: no name. “{{text}}” | Строка {{number}}: нет имени. «{{text}}» |
| check.twoEmails | Line {{number}}: more than one email address. “{{text}}” | Строка {{number}}: больше одного адреса электронной почты. «{{text}}» |
| check.duplicate | Line {{number}}: the same email address as line {{first}}. “{{text}}” | Строка {{number}}: тот же адрес, что и\u00a0в\u00a0строке {{first}}. «{{text}}» |
| check.tooMany | Add up to 30 students at once. | За один раз можно добавить не более 30\u00a0учеников. |
| check.more | More lines to fix: {{count}}. | Ещё строк с\u00a0ошибками: {{count}}. |
| result.title | {{created}} added, {{failed}} not added | Добавлено: {{created}}, не добавлено: {{failed}} |
| result.mailed | A link is on its way to each address that was added. | Ссылка отправляется на каждый добавленный адрес. |
| result.response | Use “Send invite again” on a row to get the link. | Чтобы получить ссылку, нажмите «Отправить приглашение снова» в\u00a0строке ученика. |
| result.table | Not added | Не добавлены |
| result.line | Line | Строка |
| result.student | Student | Ученик |
| result.retry | Add the failed lines again | Добавить недобавленные строки снова |
| result.close | Close | Закрыть |
| reason.name | The name is not valid. | Имя недопустимо. |
| reason.email | The email address is not valid. | Адрес электронной почты недопустим. |
| reason.rateLimited | The mail limit is reached. Try again in an hour. | Достигнут лимит писем. Попробуйте через час. |
| reason.other | Could not be added. | Не удалось добавить. |

`{{text}}` is the line as typed, trimmed at its ends. `VALIDATION_FAILED` with both fields shows
both sentences. Reused: `students.create.timeZone`, `nativeLanguage`, `languageHint`, `cancel`,
`submitting`; `errors.EMAIL_TAKEN`, `ALREADY_ENROLLED`, `STUDENT_EXISTS`,
`EMAIL_NOT_DELIVERABLE`; `fieldErrors.REQUIRED`; `languages.required`.

### a11y

- Opening focuses the textarea, not the close button.
- Tab in the form: close, textarea, zone search, zone select, language, Cancel, Add students.
  Enter in the textarea is a new line.
- A failed check or a 400 focuses the textarea or the topmost invalid select; a banner returns
  focus to the submit button.
- The messages are the textarea's description, with `aria-invalid`; no `role="alert"` (M1).
- The result focuses its title; the mode sentence describes it. Then Tab to close and the buttons.
- Cancel, Close, the close button and Escape return focus to "Add several"; "Add the failed lines
  again" focuses the textarea. Escape is ignored while busy.

### Components and tokens

Reused: `Dialog` (`fullScreenNarrow`), `TextArea`, `FieldErrors`, `TimeZoneSelect`,
`LanguageSelect`, `Button`, `ButtonRow`, `StatusMessage`, `Text`, `useFieldErrors`, `useSubmit`,
`useRefocusAfterError`. New: the dialog, the result table; `Dialog` gains `titleRef`. New tokens:
none.

### Live-check items

Route `/teacher/students`, a teacher account; each in `en` and `ru`.

- Header at 360 and 1024: three buttons wrap, nothing touches, no horizontal scroll; panel open
  and with "Homework waiting" in the header.
- Form empty, check errors (10 or more lines and a 320-character line without spaces), field
  error, busy: at 360 (full screen, scroll reaches the buttons) and 1280.
- Result all added, partial, all failed: at 360 with a 40+ character email and a long name;
  response mode on the local stack; the mail mode sentence with mail on.
- List after at 360, 1024, 1280: two badges per row, actions line, long names (`ru`).
- Keyboard: the whole flow, focus visible on the result title, Escape idle and busy, return to
  "Add several"; VoiceOver reads title and sentence once.
- A real paste from Excel or Google Sheets (tabs, no-break spaces, two name columns) and from a
  mail client (`Name <a@b>`).
- A short window (1280x600) and 200% zoom: the dialog scrolls.

### Shot list (desktop 1280x800, `en`)

Full screens:

1. Dialog, form empty: the new dialog.
2. Dialog, check errors with more than 10 failing lines, so "More lines to fix" shows: the
   longest message list and the dialog height.
3. Dialog, partial result (mail mode): the main new view.
4. Page after a bulk add: order, two badges, header with three buttons.

Crops:

5. Header buttons, before and after: the look changes.
6. Whole dialog, busy: the field, the selects and the footer are disabled (M12).
7. Field error under the language select: a 400 keeps the form, a state of its own.
8. Result, all added: no table, one primary "Close".
9. Result, all failed: no mode sentence, table and both buttons.
10. Result, response mode sentence (from the real-stack `response` run): the other sentence.
11. Form, request-failed banner above the actions: the error state with no field to mark.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- `design-code.md#Components/Dialog`: "Head: the title (h2) and a close icon button"; "foot: buttons right-aligned, `--space-button-gap` apart, stacked in a column when narrow. The safe choice comes first"
- same: "First focus skips the head close button and goes to the first field"; "Form dialogs stay centred, their errors above the footer."
- `design-code.md#Components/Fields`: "label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart."
- same: "Input, textarea and select: height `--control-height` (textarea: padding `--space-inline` and `--space-group`, vertical resize)"
- `design-code.md#States`: "the button is disabled, its label becomes the progressive form (...), `aria-busy="true"`, and its width does not change"
- same: "Error: an input gets a `--border-width-strong` `--color-danger-text` border ..., an alert icon at `--icon-size-small` and the message below it in danger text at `--text-small`; `aria-invalid="true"` and `aria-describedby`. A form-level error is a banner."
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Primary: accent fill, on-accent text; one primary per group."; "Create and page-level quiet actions are icon + word in text colour"; "Their icon is `plus`."
- `design-code.md#Components/Page header`: "The action is the accent primary ..., and a quiet button may sit beside it in a `ButtonRow`"; "Below `64rem` the action sits under the title bar next to the count and wraps under it when long."
- `design-code.md#Components/Data table`: "`Just added` is a neutral badge with the `check` icon and the words `Just added`, on the name line after the name (it wraps under the name when narrow), on the pinned row at the top."
- same: "In the Students table, while any shown row is invited ..., the row actions sit under the name from `64rem`: in Russian at every wide width, in English when the main container is `72rem` or less"
- `design-code.md#Accessibility`: "A pending request keeps the dialog open."; "A dialog that closes returns focus to the element that opened it"
- same: "After a form request ends, in every form, focus returns to the control that had it when the request started ..., else to the submit button"; "When the pressed control disappears, focus moves to a named target, never to `<body>`; a view change focuses the new view's heading"
- `design-code.md#Space and shape`: "Shadow only on overlays"; "Parents lay children out with `gap`"; "Buttons never touch fields, cards or each other"
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating."
- `design-code.md#Copy and languages`: "action buttons are verbs in the infinitive"; "A busy label on a button is a noun too"; "«» quotes"; "Always write ё"; "a one-letter word is followed by a non-breaking space"
- same: "A name stays in the base case through a colon form"
- `project-rules.md#Base rules`: "pages in `frontend/src/pages/` import no CSS and set no `className`"; "a font is exactly one `var(...)`"
- `project-rules.md#Resolved conflicts`: C1 sentence case; C3 "Reuse an existing token first"; C7 native elements first; C10 "A message says what happened and how to fix it."; C12 focus on error follows web-client R14/R17.
- `checklist.md#Forms`: "Submit button stays enabled until request starts"; "Errors inline next to fields"; "Disable spellcheck on emails"
- `checklist.md#Content Handling`: "User-generated content: anticipate short, average, and very long inputs"
- `accessibility.md#Live regions (4.1.3)`: "Use live regions to announce dynamic content changes without moving focus."
- `accessibility-wcag22.md#Error states`: "the field reads its description; a `role="alert"` on the message as well would announce it twice."
- `accessibility-patterns.md#Error handling`: "Focus moves once, to that field, which reads its description; no error summary takes the focus after it."
- `refactoring-ui.md#1. Visual hierarchy`: "Labels are secondary: form labels, table headers and metadata support the data"; "one primary action per view"
- `critique-rubric.md#9. Help users recognise, diagnose and recover from errors`: "the error shown next to its source"; "the user's input kept."
- `visual-criteria.md#6. Density`: "Do empty, loading and error states keep the layout steady, with no jumps?"
- `visual-passes.md#Distill`: "One obvious next action"; "say it once."
- `frontend-design-copy.md#Writing in the interface`: "A button says exactly what happens when it is used"; "An action keeps the same name through the whole flow"
