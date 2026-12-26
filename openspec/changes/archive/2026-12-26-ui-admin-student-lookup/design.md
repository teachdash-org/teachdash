# Design

## Context

See proposal.md for the motivation. `AdminTeachersPage` already has what a link needs: one
`shownLink` state with `place()`, `showLink()` and `closeLink()`, a notice portal
(`noticeHost`, `NoticeSlot`), `IssuedLink`, `MailedLinkNotice`, `issueResetLink` (any account id)
and `resendFailure`. `/api/admin/**` is ADMIN only; 401, 403 `FORBIDDEN` and `CSRF_INVALID` go
through the shared client. The lookup answer is
`{id, name, email, timeZone, active, nativeLanguage?}` with no `hasPassword`. There are no
generated API types: answers are checked by hand.

## Goals / Non-Goals

**Goals:** the three requirements on the existing endpoints, reusing the page's one box.

**Non-Goals:** backend, database, token or dependency changes; a move or restyle of the list,
toolbar or row messages (#931); correcting a student's address.

## Decisions

- **A new component** (`pages/StudentLookup.tsx`) holds the form, the result and the teacher
  request. The page keeps the box: a student's `ShownLink` is marked as a student's and is
  rendered inside the section, not in a teacher row or above the list. Ids of teachers and
  students come from one `users` table, so a student's box matches no row. A second box state in
  the section was rejected: it would break "only one link" (R3).
- **A student's notice** gets its own `onSendAgain` and `sendDisabled` and no `actions`, so it has
  no "Wrong address?" (R8-S8 already renders it so). Its errors use the same mapping as a
  teacher's, with the student's 409 copy and the new button's label for an unshowable link.
- **Own requests, not `runRowAction`**: that reloads the list, clears the row-action alert and
  sets refocus state. Student failures stay inside the section.
- **Box removal**: every lookup submit, a blank one included, removes a student's box and leaves a
  teacher's. Unmounting drops it on leaving the page.
- **Stale answers**: a sequence number; a new submit drops the earlier result, teacher answer,
  errors and box at once. "Find" is disabled while a link request of the student runs, so no link
  answer can belong to an earlier result.
- **One student link request at a time**: while the button's request or a resend runs, neither
  starts another, as a row's buttons do (R5).
- **A student's request and a teacher's box**: while either student link request runs, the page
  disables "Wrong address?" (`rowBusy` or the student's request), so no late answer can remove the
  opener of an open dialog (R8-S18). The answer of "Send password link" replaces a teacher's box
  that arrived meanwhile: the newest link wins and is the only valid one for that student; focus
  that was inside the replaced box goes to "Send password link". A late
  answer of the student's "Send again" after its notice is gone is dropped, status included, as
  R8-S9.
- **A 409 deactivated on the button** removes the student's own box or notice (the deactivation
  voided its link); a teacher's box stays.
- **API**: `lookupStudent(email)` and `listStudentTeachers(id)` in `api/adminTeachers.ts`; the
  latter reuses `toTeacherStudent`. The lookup's check also requires a boolean `active`, because
  `toTeacherStudent` reads a missing one as false, which would hide the link button. A new
  `api/adminStudents.ts` was rejected as more code.
- **Privacy**: component state only. A URL parameter would put a student's address into history
  and proxy logs.
- **New UI pieces**: `ui/DetailList` (`dl`/`dt`/`dd`) and a `first` variant of `Section`. A
  one-row `DataTable` has no preset for this and adds a second table; "Label: value" `Text` lines
  have weaker semantics.

No Flyway migration and no new dependency.

## Risks / Trade-offs

- [Green "Active" may read as "can sign in" for a student with no password] → accepted and logged;
  the lookup has no `hasPassword`.
- [A teacher's one-time link is lost when a student's link is sent] → accepted by R3's one box.
- [The result is gone after a visit to the teacher page] → accepted for privacy.
- [A label containing «Электронная почта» would make `e2e/adminTeachers.spec.ts` line 101 match two
  fields] → the label is «Адрес электронной почты ученика».
- [A `type="search"` field or `role="search"` form breaks the list's queries] → `type="email"` in
  a plain form.
- [A status region outside a `<section>` breaks `statusRegion()` in the unit tests] → the lookup's
  region is inside the section.
- [The student's notice is a `section` inside a `section`] → new tests scope to the notice itself.

## Files and existing tests to edit

- `pages/AdminTeachersPage.test.tsx` line 1452: the page-wide textbox count stays 1 and leaves out
  only the field labelled `studentLookup.email`. The THEN is unchanged.
- `i18n/busyLabels.test.ts`: add `studentLookup.searching` and `studentLookup.sending` to
  `BUSY_KEYS`; nothing is removed.
- `e2e/skeleton.spec.ts` line 40 (`expectFitsPhoneScreen`, reached by web-client R7-S1):
  `getByRole('heading')` is strict and idle `/admin` gets a second heading, so it becomes
  `getByRole('heading', { level: 1 })`. Not a weakening: every page there has one h1. No agent runs
  e2e.
- `e2e/adminTeachers.spec.ts`, the tests R6-S16 and R6-S17: the section moves the list down by
  about 137 px, so `window.scrollY` below 200 after a bottom pager press no longer holds. Both
  assert that the list table's top is at the top of the viewport (the THEN of R6-S17), in
  WebKit that it is inside the window (#694); R6-S16 gets a 400 px high window (D18). Not a
  weakening.
- No other existing unit test was found to break, by reading the queries of the files that open
  `/admin` (grep, not a run): the create dialog's "Email" lookups are exact or scoped to the
  dialog.

## UI design

### Screens touched

`/admin` (`AdminTeachersPage`): one new section. No other screen changes.

### Layout (desktop and 360 px)

- The section is first in the page body, after `FrameBanner`, above the teacher box, the
  row-action alert and the toolbar; column `--content-width`; `--space-section` below it. It uses
  a `first` variant of `Section`: no top margin (the header already gives `--space-block`), and a
  `margin-block-end` of `calc(var(--space-section) - var(--space-block))`, which with
  `PageContent`'s `--space-block` gap (or its own bottom margin) makes `--space-section`. The
  toolbar adds no top space. No card around the details.
- Field and "Find" stay one row if they fit, the field shrinks. Details: label above value below
  64rem, two columns from 64rem.
- At 360 px long email, name and zone id wrap; link and notice boxes take the column width; no
  horizontal scroll.

```
Teachers  3                                   [+ Add teacher]

Find a student                                        (h2)
Student's email
[ ivan@example.com                 ] [ Find ]

Ivan Petrov                                           (h3)
Email            ivan@example.com
Status           (v) Active
Time zone        Europe/Moscow
Native language  Russian
Teacher          Anna Smith
[ Send password link ]
[ link box or notice ]

[ teacher search ... ]                      (unchanged list)
```

### States per screen

- **Idle**: heading, labelled field, secondary "Find".
- **Loading**: "Find" busy "Finding…" with reserved width, field read-only; the link button busy
  "Creating password link…"; the Teacher row "Loading…"; no spinner.
- **Empty**: not found is one muted line below the field row; "No teacher" in the Teacher row.
- **Error**: a field error under the field; a danger banner below the field row; a compact error
  with secondary "Try again" in the Teacher row; a danger banner below (or in place of) the link
  button; errors of "Send again" inside the notice.
- **Disabled**: "Find" while a link request runs; a deactivated student has no link button (not a
  disabled one).
- **Success**: the details; the issued-link box or the notice under the button. An absent native
  language has no row.

### Copy (i18n keys and text)

A new top-level block `studentLookup` right after `adminTeachers` in both files; no other key is
moved or reordered. The `ru` `none` text has U+00A0 after «с».

| Key | en | ru |
|---|---|---|
| `title` | Find a student | Найти ученика |
| `email` | Student's email | Адрес электронной почты ученика |
| `submit` | Find | Найти |
| `searching` | Finding… | Поиск… |
| `none` | No student with this email. | Ученика с таким адресом электронной почты нет. |
| `found` (announcement only) | Student found: {{name}} | Найден ученик: {{name}} |
| `status` | Status | Статус |
| `teacher` | Teacher | Учитель |
| `noTeacher` | No teacher | Учителя нет |
| `teacherFailed` | The teacher could not be loaded. | Не удалось загрузить учителя. |
| `send` | Send password link | Отправить ссылку для сброса пароля |
| `sending` | Creating password link… | Создание ссылки для сброса… |
| `deactivated` | This account is deactivated, so a password link cannot be sent. | Эта учётная запись деактивирована, поэтому ссылку отправить нельзя. |

Reused: `adminTeachers.create.email`, `students.columns.timeZone` and
`students.columns.nativeLanguage` (detail labels), `adminTeachers.status.ACTIVE` and
`.DEACTIVATED`, `adminTeachers.linkNotShown`, `languages.<code>` (the code as fallback),
`mailedLink.*`, `issuedLink.*`, `errors.*`, `fieldErrors.*`, `ui.loading`, `ui.tryAgain`.

### A11y (focus order, keyboard, aria)

- Tab order: header, field, "Find", teacher link, "Send password link", the box, then the list's
  search. Enter in the field submits.
- After a lookup or link request focus returns to the control that started it, never `<body>`,
  unless the admin moved it. A "Send again" answered with a link puts it on the link field.
- "Close" of the student's box or notice returns to "Send password link", or to the email field
  when that button is absent or disabled, never to "Add teacher".
- After a successful teacher retry: "Send password link", else (absent or disabled) the email
  field. After a 409 that hides the button: the email field.
- One always-rendered status region inside the section says "Student found: Name" or the not-found
  text, cleared before each request. Errors are `role="alert"`. No focus move to the result.
- Visible label, `type="email"`, spellcheck, autocapitalize and autocorrect off, no autocomplete
  token (another person's address), `noValidate` form, no `maxLength`.
- The details are a `dl`; the student's name is an h3 under the section's h2.

### Components and tokens

- New: `ui/DetailList` (no outer margin); `ui/Stack`, a column with `--space-block` between blocks,
  which spaces it and replaces the unused `ListArea` of `ui/List.tsx` (deleted); a `first` variant
  of `Section` (its bottom margin is in "Layout"); an opt-in compact variant of `ErrorWithRetry`
  (`--space-group` between banner and button), used only in the Teacher row.
- Changed: in the shared `StatusMessage` the text, not the icon, gives the baseline, so the error
  stands on the baseline of the "Teacher" label; no other banner moves.
- Reused: `Section`, `TextInput` (`adornment` for the button), `Button`, `useFieldErrors`,
  `StatusBadge`, `TimeZoneCell`, `Text`, `TextLink`, `ErrorWithRetry` (secondary),
  `StatusMessage`, `LiveStatus`, `IssuedLink`, `MailedLinkNotice`, `NoticeSlot`.
- New tokens: none.

### Visual plan

Idle
- Primary: page title and "Add teacher" (unchanged). Secondary: h2 "Find a student"
  (`--text-large`, `--weight-strong`), labelled field + secondary "Find". Tertiary: none.
- Layout: `--content-width` column, gutters `--space-group` / `--space-page`; `--space-section` to
  the list's toolbar. Phone: under the title bar and count/action line.

Lookup pending / field error / banner / not found
- Pending: busy button, previous result and box removed. Field error: strong danger border +
  message (`TextInput`). Banner: danger, below the row, `--space-block`.
- Not found: one muted `Text` line below the row.

Found
- Primary: student name (h3, `--text-base`, `--weight-strong`). Secondary: detail values
  (`--color-text`). Tertiary: labels (`--color-text-muted`).
- Density: five rows, `--space-adjacent` label to value, `--space-inline` between rows;
  `--space-block` under the field and above the button.
- Teacher row: "Loading…" (muted), link (accent), "No teacher", or compact error + secondary
  "Try again".
- Deactivated: badge neutral `ban`, no button.

Link or notice
- Below the button, `--space-block` gap: existing `IssuedLink` box (Copy primary inside its own
  group, Close secondary) or `MailedLinkNotice` ("Send again", "Close"). No new styling; no
  nesting in another box.
- Link errors: danger banner below the button, same place.
- With a student's box shown, no teacher follow row or box above the list exists (one box).

Tokens: existing only. List, toolbar, row messages: not moved or restyled.

### Live-check items

All on `/admin` as admin; each is not a shot (phone width, other locale or timing).

- 360 px, en and ru: found result with a 200-character email, long name and
  `America/Argentina/ComodRivadavia`; no horizontal scroll, no button touching a field or box.
- 360 px, en and ru: issued-link box and the two-button notice under the result; field error;
  teacher error with "Try again".
- 1280 and 1024 px, ru: the ru button label and labels wrap cleanly; Add teacher and toolbar
  unchanged.
- 1280 px and 360 px: the gap between the section (with and without a link box) and the list's
  search, or the teacher box and alert, is `--space-section`, visibly more than the gaps inside
  the section.
- Keyboard: Tab order header, field, Find, teacher link, Send password link, box, then the list's
  search; Enter submits; focus never on `<body>` after lookup, retry, send, Close.
- Screen reader: found and not-found announced once; a repeated not-found announced again; mailed
  notice announced once.
- Student link then a teacher row's link, and the reverse: one box only.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- "One accent, petrol `#155770`, used rarely, for actions and place, never for status" (`design-code.md#Direction`).
- "Status is never colour alone: success, neutral and danger always carry an icon and a word." (`design-code.md#Direction`)
- "`--text-large` 600: dialog titles and section headings (h2)"; "Never below `--text-small`." (`design-code.md#Type`)
- "Space by role: ... `--space-block` between blocks and as pane padding, `--space-section` between sections"; "Parents lay children out with `gap`; components do not carry outer margins." (`design-code.md#Space and shape`)
- "A box is a surface fill plus a divider; a card is not wrapped around everything." (`design-code.md#Space and shape`)
- "Buttons never touch fields, cards or each other (`--space-button-gap` between buttons...)" (`design-code.md#Space and shape`)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form ..., `aria-busy="true"`, and its width does not change"; page loading is the text "Loading…" (`design-code.md#States`).
- "Error: an input gets a ... `--color-danger-text` border ..., an alert icon ... and the message below it ...; `aria-invalid="true"` and `aria-describedby`. A form-level error is a banner." (`design-code.md#States`)
- "Empty: text that says what is missing and, where there is one, a `src/ui/` action; no image assets." (`design-code.md#States`)
- "Primary: accent fill ...; one primary per group. Secondary: surface fill, control border." (`design-code.md#Buttons, icons and tooltips/Button roles`)
- "A field is a label (600), the control, an optional hint ... and an error"; "An input row (input + button) uses `--space-button-gap`." (`design-code.md#Components/Fields`)
- "Teacher status: Active (success, `right`), Waiting for password (neutral, `clock`), Deactivated (neutral, `ban`)." (`design-code.md#Components/Badge`)
- "Error banners are `role="alert"`, success and neutral banners are `role="status"`." (`design-code.md#Components/Banner`)
- "Wide is `64rem` and up ...; narrow is below"; "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating." (`design-code.md#Layout and screens`)
- "UI copy is neutral, sentence case, second person, no apologies"; ru formal «вы», infinitive button verbs, noun busy labels, «email» = «Электронная почта», write ё (`design-code.md#Copy and languages`).
- "After a form request ends, in every form, focus returns to the control that had it when the request started ...; nothing is restored ... when the person moved focus to another control"; "When the pressed control disappears, focus moves to a named target, never to `<body>`" (`design-code.md#Accessibility`).
- "Form controls need `<label>`"; "Disable spellcheck on emails"; "Async updates ... need `aria-live="polite"`"; "Headings hierarchical" (`checklist.md#Rules`).
- "Don't truncate: body text, important information, search results, error messages." (`refactoring-ui-patterns.md#Text wrapping and truncation`)
- "Spacing between groups must exceed spacing within groups" (`refactoring-ui.md#2. Spacing and sizing`); "Labels are secondary" (`refactoring-ui.md#1. Visual hierarchy`).
- "cards inside cards": never nest (`visual-passes.md#Distill`).
- "Say what went wrong and how to fix it"; "An action keeps the same name through the whole flow" (`frontend-design-copy.md#Writing in the interface`).
- "Pages in `frontend/src/pages/` import no CSS and set no `className`: they use `src/ui/` components." (`project-rules.md#Base rules`)

### Shot list

Desktop 1280x800, `frontend/screenshots/ui-admin-student-lookup/`.

- `before/`: `/admin` with the list (one full shot; the look changes).
- Full 1: idle section above the list; reason: the hierarchy and the gap to the list.
- Full 2: found student with a teacher and the issued-link box (real stack, `response` mode);
  reason: the whole result and the box in their real place.
- Full 3: found student with no teacher and the mailed notice (mocked `mailedTo`); reason: "No
  teacher" and the notice without "Wrong address?".
- Crops, one per state of the changed components, each with its reason:
  - not found: the muted line, which must not read as an error;
  - blank-field error: the field's error look beside the button;
  - "Finding…" busy: reserved width and the read-only field;
  - lookup failure banner: the banner below the field row;
  - Teacher row "Loading…": the pending row inside the details;
  - teacher load error: the compact error with "Try again" inside a row;
  - deactivated result (mocked): the neutral badge and no button;
  - link button busy, with "Find" disabled: both states of one request;
  - link request error (429): the banner below the button;
  - 409 alert (mocked): the banner where the button stood, under "Deactivated";
  - unshowable-link alert (mocked): the longest text below the button;
  - link error with the earlier box kept (R11-S10): the banner and the box together;
  - "Send again" busy, "Send password link" and "Find" disabled (R11-S7): one request, three
    controls;
  - 409 inside the notice (R11-S9): the alert with "Deactivated" and only "Close";
  - teacher retry pending (R10-S4): the pending "Try again" inside the row.
