# Design

## Context

`StudentsPage.tsx` shows each student with the actions Dictionary, Password reset link and
Remove, and one box (link or mailed-link notice) in a follow row. `CorrectEmailDialog` (#528)
does not know the notice: it takes a current address, an opener, a fallback and a `send`
function. `GET /api/teacher/students` already answers `hasPassword` (#582). See proposal.md.

## Goals / Non-Goals

**Goals:** the badge, the relabelled action and the row's "Change email", with no lost focus.

**Non-Goals:** any backend change, a status column, a change of the dialog, bulk invite (#585),
row action errors in the follow row (#931), D12.

No Flyway migrations. No new dependency. No new token, component or icon; no design token,
radius or shadow is deleted or changed.

## Decisions

- **Data.** `Student.hasPassword?: boolean`; `toStudent` keeps it only when it is a boolean
  (D13). `const invited = student.hasPassword === false`. Only the list carries it, so a
  just-added student gets the badge when the reload lands, a failed reload keeps the last state,
  and the optimistic address update (spread of the old item) keeps `false`.
- **One link button.** The same `<Button>` element and handler switches label and accessible
  name, so focus and the issuer of a box survive a relabel.
- **Dialog target.** `correcting` holds `{key, id, name, email, issuer}` and the opener instead
  of a `PlacedLink`. The notice passes its `mailedTo` and box number; the row passes
  `student.email`, its button as `issuer`, its link button element as `rowLink`, and a key of
  its own per opening. `correct()` already uses only id, name and issuer. Alternative: a second
  dialog instance for rows; rejected as duplication.
- **Fallback focus.** The row passes its link button element with the target, and the dialog's
  `fallbackFocus` returns it while it is `isConnected`, else "Add student". The notice target
  has none, so it keeps "Add student".
- **A removed, focused "Change email" (D5).** A stable (`useCallback`) ref on the button; its
  cleanup, when the button holds focus, sets `pendingFocus` to the row's link button if still
  connected, else "Add student". It runs after the commit, so a whole row that goes is seen as
  disconnected. It acts only when the button holds focus, so it does not override the focus
  target of a removal or a 404, where focus is in the dialog. Alternative: an inline ref
  (its cleanup runs on every render) or an effect per row (misses a removed row); rejected.
- **After success.** No new path: the existing `focusCorrect` and `focusLink` flags (D6).
- **Wide layout of an invited list (D4, D14).** A boolean `DataTable` prop (for example
  `actionsBelow`), set while any shown student is invited. CSS under `@media (min-width: 64rem)`
  for that class repeats the existing Russian rule (drop the `auto` track, actions on row 2):
  for `:root:lang(ru)` with no container query (D4), and for every language under
  `@container main (max-width: 72rem)` (D14). `main` is the container and is the viewport minus
  the 5rem rail, so `en` changes for viewports from 64rem up to 77rem (1232px) and is as today
  at 1280. Tables without the class are unchanged. Alternatives in proposal.md.

## Tests

Vitest covers every `web-teacher-students` scenario except R1-S14 with mocked `hasPassword` values `true`, `false`,
missing and non-boolean. R1-S14 is one Playwright test in `e2e/students.spec.ts` against the
real stack: log in with `createTeacherAndLoginInUi`, one student with a password
(`createStudent`), a check that the actions are beside the name (1280 in `ru`, 1024 in `en`),
then one student without through `post(page, 'teacher/students', …)` of
`e2e/itemSetup.ts` (`createStudent` always sets a password). The compose stack is in response
mode. E2e specs are written and not run by this change; lint and types cover them, and their
first run is on `main` after the merge.

`web-client` R40-S4 is a Playwright test in `e2e/dataTable.spec.ts`, in the "Data table, Russian
actions line" block beside R40-S1 and S2, with its `noClipping` check. The fixture
(`e2e/fixtures/dataTable.tsx`, `mountDataTable.ts`) gets an opt-in Students table with the
actions column and the four actions; its Students table without actions (R38-S5, S6) stays as it
is. R40-S1 to S3 mount tables without the opt-in and are not edited.

Existing test files that will be edited:

- `frontend/src/api/teacherStudents.test.ts`: new `hasPassword` cases.
- `frontend/src/pages/StudentsPage.test.tsx`: new tests; the R3-S1 test gives Anna
  `hasPassword: true` and also asserts that no row has "Change email". No assertion is removed.
- `frontend/e2e/students.spec.ts`: the R1-S14 test is added.
- `frontend/e2e/dataTable.spec.ts`: the R40-S4 test is added.
- `frontend/e2e/fixtures/dataTable.tsx` and `mountDataTable.ts`: the opt-in Students table.

Other tests that name "Password reset link" use mocked lists without `hasPassword`
(`StudentsDictionaryLink.test.tsx`, `StudentsHomework.test.tsx`, `StudentsJoinLink.test.tsx`,
`e2e/errorBanner.spec.ts`, `e2e/studentsHomework.spec.ts`) and stay unchanged.

## UI design

### Screens touched

`/teacher/students` (teacher): the row, and the #528 dialog opened from a row.

### Layout (desktop and 360 px)

- Name line: name, "Just added" (if pinned), "Invite not used", wrapping with `--space-inline`.
- Actions: Dictionary, Send invite again, Change email, Remove, gaps `--space-button-gap`.
- Wide with no invited row shown: as today. With an invited row shown, actions on their own
  line under the name in `ru` at every wide width (D4) and in `en` while the main container is
  72rem or less (D14); language and time zone keep their columns. `en` with a wider main
  container (1280): actions beside the name, one line.
- 360 px: line 1 name and badges with the language beside, line 2 email and time zone, then the
  actions (about 2 lines in `en`, up to 4 in `ru`), each with icon and word, never touching.

```
invited row: wide ru, and wide en with main 72rem or less
| Name [clock Приглашение не использовано] | Язык | Часовой пояс |
| email                                                        |
| Словарь  Отправить приглашение снова  Изменить email  Удалить |
```

### States per screen

- Empty, loading, load error: unchanged. A failed reload keeps the last badges and actions.
- Disabled: while any row request runs, every row button including "Change email" is disabled;
  only the pressed link button reads the busy label, width unchanged.
- Error: as today for the link action; in the dialog, field error or danger banner above the
  buttons (`EMAIL_LOCKED`, deactivated, 429, other). After `EMAIL_LOCKED` the badge and "Change
  email" go and the link action reads "Password reset link".
- Success: the existing notice or link box in the student's follow row; the row shows the new
  address at once.
- `hasPassword` true or missing: today's row.

### Copy (i18n keys and text)

| key | en | ru |
|---|---|---|
| `students.inviteNotUsed` | Invite not used | Приглашение не использовано |
| `students.resendInvite.label` | Send invite again | Отправить приглашение снова |
| `students.resendInvite.aria` | Send invite again: {{name}} | Отправить приглашение снова: {{name}} |
| `students.changeEmail.label` | Change email | Изменить email |
| `students.changeEmail.aria` | Change email: {{name}} | Изменить email: {{name}} |

The busy label (`students.resetLink.busy`) and the dialog strings (`emailCorrect.*`) exist.

### A11y (focus order, keyboard, aria-*)

- Tab order: homework count links, Dictionary, Send invite again, Change email, Remove, then
  the follow box (D2).
- Accessible names include the student's name and start with the visible label (D9).
- The badge is icon and word; the icon is decorative.
- Cancel and Escape return focus to the row's "Change email"; success as R8-S4 / R8-S5; a
  removed opener or focused button leads to the row's link button, else "Add student" (D5).

### Components and tokens

Reused: `StatusBadge` (neutral, `clock`, `wrapLabelOnNarrow`), `Button` (quiet, `rowAction`,
`link` and `pencil`), `ButtonRow`, `CorrectEmailDialog`, `DataTable` (one new boolean prop).
Tokens: `--color-neutral-background`, `--color-neutral-text`, `--color-text`,
`--color-text-muted`, `--space-inline`, `--space-button-gap`. New tokens: none.

### Visual plan

- **Invited row, wide, `en`, main wider than 72rem.** Hierarchy: name (strong), then badges and
  email, then actions (`--text-small`, quiet, muted icons). Density: one row; other rows share
  the wider actions column and keep their three actions.
- **Invited row, wide, `en`, main 72rem or less.** As wide `ru`: actions of every row under the
  name; emails do not break mid-word because of the actions (D14).
- **Invited row, wide, `ru`.** Same hierarchy; actions under the name; the badge stays on one
  line beside or under the name; nothing breaks mid-word.
- **Invited row, 360 px.** Badges wrap inside the name column; actions wrap; `Add student`
  stays the only primary button.
- **Request running.** All row buttons disabled; only the pressed link button is busy.
- **Dialog from a row.** The #528 dialog unchanged: title, current address, one field, Cancel
  then Save, stacked when narrow.
- **Success from a row.** The existing notice or link box in the follow row.

### Live-check items

All on `/teacher/students`, teacher account (a local seeded teacher), with one invited student
(added, link unused), one with a password, long name and email.

| Locale, width | State | Why not a shot |
|---|---|---|
| en and ru, 360 | invited row: badges, four actions wrap, no horizontal scroll, no touching | phone width is not shot |
| ru, 1280 and 1440 | invited row layout (D4) | other locales are covered by one shot only at 1280 |
| ru and en, 1024 | actions of every row under the name, no email broken mid-word, badge wrapping, time zone (D14) | intermediate width |
| en and ru, 360 | dialog from the row, with the `EMAIL_LOCKED` banner | phone width |
| en, 1280, keyboard | Tab order; Cancel/Escape return to "Change email"; focus after `EMAIL_LOCKED` and Cancel | focus behaviour |
| en, 1280 | set the password in a private window, then Save: banner, list reloads, badge gone | needs two sessions |
| en, mail mode if available | "Send invite again" shows the notice; "Wrong address?" and the row's "Change email" open the same dialog | the stack runs in response mode |

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- "Status is never colour alone: success, neutral and danger always carry an icon and a word." (`design-code.md#Direction`)
- Badge: "Icon (`--icon-size-small`) + word, `--text-small`, weight 600 ... `--radius`, no wrapping. Tones: neutral, success, danger" and "Waiting for password (neutral, `clock`)". (`design-code.md#Components/Badge`)
- "'Just added' is a neutral badge with the `check` icon ... on the name line after the name (it wraps under the name when narrow)". (`design-code.md#Components/Data table`)
- "A second shape serves the Students table: name with the email under it, native language, time zone, row actions, no status column." (same)
- Narrow: "each row is a block with the name and status ... on the first line, the email and the time zone on the second ..., the actions below". (same)
- "In Russian the row buttons ... sit under the title or the name when the main container is 72rem or less". (same; see D4, D14)
- "Admin row actions are icon + word at every width, in `--text-small`, icon muted"; "in Russian, when the main container is `72rem` or less, the actions take their own line under the name, still icon + word." (`design-code.md#Buttons, icons and tooltips/Button roles`)
- "Quiet: transparent, text colour, hover fill"; "one primary per group". (same)
- "Meanings are fixed: ... `user-off`, `user-check`, `link` are admin row actions ...". (`design-code.md#Buttons, icons and tooltips/Icons`)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form ..., `aria-busy="true"`, and its width does not change". (`design-code.md#States`)
- "Native `<dialog>`: ... foot: buttons right-aligned, `--space-button-gap` apart, stacked in a column when narrow ... First focus ... goes to the first field". (`design-code.md#Components/Dialog`)
- "A dialog that closes returns focus to the element that opened it"; "When the pressed control disappears, focus moves to a named target, never to `<body>`". (`design-code.md#Accessibility`)
- "Parents lay children out with `gap`"; "Buttons never touch fields, cards or each other". (`design-code.md#Space and shape`)
- "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping and fixed per-language widths ..., not by truncating." (`design-code.md#Layout and screens`)
- "email = «Электронная почта»"; "No «пожалуйста»"; "a long Russian label wraps". (`design-code.md#Copy and languages`)
- "Sentence case, not Title Case"; "Tokens only. Reuse an existing token first"; icons are the one inline SVG set, no new dependency. (`project-rules.md#Resolved conflicts`, C1, C3, C16)
- Target floor 24 CSS px; row buttons use `--control-height`. (`project-rules.md#Resolved conflicts`, C9, C18)
- "Do elements keep clear space ... and never touch?"; "Do buttons, fields and cards keep clear space"; "Does text keep AA contrast in every state". (`visual-criteria.md#2. Spacing scale`, `#4. Colour roles`)
- "An action keeps the same name through the whole flow". (`frontend-design-copy.md#Writing in the interface`)
- "Keyboard, touch and assistive-technology order agree with the visual order." (`visual-layout.md#Verify`)

### Shot list

1280x800, `en` unless said.

1. Before (crop): the row of an invited student today, to show the change.
2. Full: list with an invited student just added (both badges, link box) and a student with a password. Main screen.
3. Full: the dialog opened from the row's "Change email", list behind.
4. Full: after Save from a row (link box in the follow row, new address in the row).
5. Full, `ru`: the same list as shot 2. Reason for leaving "desktop `en` only": the four Russian actions break the current layout at exactly this width.
6. Crop: the name cell and actions of an invited row next to a row with a password, idle.
7. Crop: the invited row while "Send invite again" runs (busy label, all buttons disabled).
8. Crop: the row after `EMAIL_LOCKED` and Cancel (no badge, "Password reset link", visible focus ring on it).

## Risks / Trade-offs

- [The D4 and D14 layout is proven only by Playwright tests that first run on `main`, and the
  widths were measured in a static mock] → shot 5 and the live check (1024 included) before the
  merge.
- [The ref-cleanup focus move is reasoned from React 19 behaviour, not tried] → R3-S14 and
  R8-S21 tests.
- [The page shows a stale badge after a student sets a password] → the next load relabels;
  "Send invite again" uses the same endpoint; `EMAIL_LOCKED` answers the dialog.
- [A deactivated invited student gets both actions; the link request then answers 409] → D12,
  out of scope.
