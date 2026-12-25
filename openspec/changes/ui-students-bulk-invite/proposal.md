# Proposal

## Why

A teacher who starts with a group adds students one at a time in "Add student". The backend
already adds up to 30 students in one request (`student-enrolment` R17-R19, #584); the Students
page has no way to use it (issue #585).

## What Changes

- A quiet "Add several" button in the header of `/teacher/students`, between "Join link" and
  "Add student" (the only primary button).
- A dialog "Add several students": one student per line (name and email, also pasted from a
  spreadsheet or a mail client), one time zone and native language for all, at most 30 lines,
  checks before anything is sent.
- The answer of `POST /api/teacher/students/bulk` shown in the same dialog: both counts, the
  lines that were not added with a reason, "Add the failed lines again".
- The added students are first in the list, each badged "Just added".
- `web-teacher-students` R9 and R10 are new; R3 (a bulk add shows no link), R4 (header
  buttons) and `web-client` R2 (a fifth form with a time zone) are modified. The issue reserves
  R8 and R9, but main already has R8, so the numbers are R9 and R10.

## Clarifications

Engineer's decisions of 2026-12-24 (they override the issue):

- **E1** The paste limit is 30 lines, not 50 (`BulkRegisterRequest` and `student-enrolment`
  R18 take at most 30).
- **E2** The `RATE_LIMITED` reason reads "The mail limit is reached. Try again in an hour." /
  «Достигнут лимит писем. Попробуйте через час.»
- **E3** `STUDENT_LIMIT_REACHED` is shown with "Could not be added."
- Standing: neutral copy in `en` and `ru`; buttons never touch; "Add several" sits between
  "Join link" and "Add student" (the only primary); every screen works at 360 CSS px.

Decided by the main agent on the engineer's delegation. `[L]` = the engineer must look,
`[R]` = routine.

- **M1 [L]** The check messages have no `role="alert"`, unlike the issue: the field takes focus
  and reads them through its description; an alert would announce them twice. Undo: add the role.
- **M2 [L]** `EMAIL_NOT_DELIVERABLE` reuses the existing `errors.EMAIL_NOT_DELIVERABLE` text, not
  the issue's generic one, because it says what to fix.
- **M3 [L]** `RATE_LIMITED` keeps the E2 mail text, although the refused-lookup limit
  (`student-enrolment` R19) sends the same code, also in `response` mode, where no mail is meant.
- **M4 [L]** The "Not added" table has two columns, "Line" and "Student" (name, email, reason
  stacked): four columns do not fit 360 px; all four facts stay.
- **M5 [L]** A check message quotes the line's text; at most 10 are shown, then "More lines to
  fix: N."; the over-30 message comes first. Reason: a textarea shows no line numbers.
- **M6 [L]** The latest add (bulk or single) replaces the "Just added" students, as a single add
  does today; an answer with 0 created leaves them. So the badge lasts until a reload or the next
  add.
- **M7 [R]** An earlier link box or notice stays on its row after a bulk add (a link is shown
  once); removal and action messages are cleared.
- **M8 [R]** The result heading is the dialog's title and takes focus (new optional `titleRef`
  on `Dialog`): one heading, one dialog name.
- **M9 [R]** The heading always has both counts, as the issue says; `ru` uses the colon form
  «Добавлено: 3, не добавлено: 1», which needs no plurals.
- **M10 [R]** The submit button is "Add students" / «Добавить учеников», enabled until the
  request; an empty field shows `fieldErrors.REQUIRED` and takes focus, together with a missing
  language.
- **M11 [R]** The dialog fills a narrow window (`fullScreenNarrow`); the field has 8 rows.
- **M12 [R]** The textarea and the selects are disabled while the request runs, besides Cancel,
  Escape and the head close button: the result's line numbers belong to the sent text.
- **M13 [R]** With failures "Close" is secondary and first and "Add the failed lines again" is
  primary; without failures "Close" is the only button, primary.
- **M14 [R]** In the name, tabs, no-break spaces and runs of spaces become one space, and
  `, ; < >` are trimmed at its ends; otherwise two-column names from a spreadsheet all fail.
- **M15 [R]** Extra columns are not checked (out of scope by the issue); their text stays in the
  name.
- **M16 [R]** After a network, 5xx or malformed answer the list is loaded again behind the
  dialog: some students may exist.
- **M17 [R]** "Add several" is never disabled, as "Add student"; quiet, with the `plus` icon.
- **M18 [R]** Line numbers are the raw lines of the field, blank ones counted; blank lines do not
  count towards 30. In the result the number is that of the text sent.
- **M19 [R]** The `setPasswordLink` values of the answer are dropped when it is read: not kept,
  shown or logged.
- **M20 [R]** Mail or response mode is read from the created entries (`mailedTo` or
  `setPasswordLink`); with no created entry there is no mode sentence.
- **M21 [R]** One message per line, checked in the order email count, name, duplicate.
- **M22 [R]** The over-30 message is not counted among the 10.
- **M23 [R]** With 0 created only the list loads again; earlier messages stay.

Added after spec critique round 1 (F1-F10 accepted), decided by the main agent on the engineer's
delegation:

- **M24 [R]** One surrounding pair of double quotes is stripped from the name: a mail client
  writes a name with a comma as `"Smith, Anna"`.
- **M25 [R]** `web-teacher-students` R3 is modified (a bulk add shows no link) and `web-client`
  R2 is modified (R2-S6, R2-S11 and R2-S12 count the new
  dialog).
- **M26 [R]** The sentences of `.agents/design/design-code.md` that this change makes false are
  updated in the code phase.

Added in the code phase, decided by the main agent on the engineer's delegation:

- **M27 [L]** Existing tests changed, only as R4 and `web-client` R2 require and with no assertion
  removed: `StudentsJoinLink.test.tsx` (R4-S1), `timeZoneField.test.tsx` (R2-S6, R2-S12),
  `e2e/studentsJoinLink.spec.ts` (R4-S8, R4-S12), `e2e/studentsHomework.spec.ts` (header Tab stops
  of `web-homework` R18-S3), `e2e/timeZone.spec.ts` (R2-S11); `teacherStudents.test.ts` has
  additions only. A fresh reviewer compared the diff with the scenarios.

## Research

One angle, agreed for a change touching `frontend/`: a `frontend-researcher` on the dialog, the
paste format and the list after it. Conclusion: the dialog is built from existing parts
(`Dialog`, `TextArea`, `FieldErrors`, `TimeZoneSelect`, `LanguageSelect`, `useSubmit`); new are
a line parser, a result view with its own small table, and more than one "Just added" row. R1,
R2, R6 and R8 of `web-teacher-students` stay true, R3 is modified (M25); no new token.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-teacher-students`: R9 and R10 added (the dialog with its checks; the request, the result
  and the list after it); R3 modified (the link of an add is that of "Add student"); R4
  modified (R4-S1 lists the header buttons; the panel-height rule moves from the text to R4-S18,
  with no behaviour change).
- `web-client`: R2 modified (R2-S6, R2-S11 and R2-S12 count five forms with a
  time zone).

## Out of scope

- Reading CSV files, header rows and column mapping.
- Any backend change; the backend stays the authority on names and email addresses.
- An own text for the plan limit of #460.

## Impact

`frontend/src`: `pages/StudentsPage.tsx`, new `pages/AddStudentsDialog.tsx`, a new line parser,
new `pages/StudentZoneLanguageFields.tsx` (the time zone and native language fields, shared with
`pages/AddStudentDialog.tsx`, which is edited to use it), `api/teacherStudents.ts`,
`ui/Dialog.tsx` and its CSS, a new table in `ui/`, `i18n/en.json` and `ru.json`; Vitest files, a
new Playwright spec and three edited ones; `.agents/design/design-code.md` (Page header, Data
table). No backend, database or dependency change. Size: 2 ADDED requirements and 3 MODIFIED.
