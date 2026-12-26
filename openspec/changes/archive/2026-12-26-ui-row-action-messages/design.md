# Design

## Context

See proposal.md. `AdminTeachersPage` holds one `actionError {text, instruction}` rendered above the
toolbar; every row action clears it, a view change, "Try again" and "Close" drop failures.
`StudentsPage` holds one `actionError` above the table, cleared by `clearMessages()` together with
the removal result (row link press, resend, correct, add, bulk add, "Change email", "Remove").
`DataTableRow` already takes `follow` and draws it as a second `tr` when it is truthy.

## Goals / Non-Goals

**Goals:** an error appearing under the pressed row without moving it; the focus targets of D7.

**Non-Goals:** the movements listed in proposal.md "Out of scope"; scrolling to a message (D6); an
overlay, toast or reserved space.

## Decisions

- **Place (D1).** The follow row grows downward, so the pressed row and everything above it stay. A
  reserved slot leaves dead space or is too small at 360; an overlay covers rows and needs dismissal
  rules; compensating the scroll cannot work at scroll 0.
- **State.** Each page keeps failures and instructions per row id (`{text, instruction}`), and one
  message that has no row (`/admin`: create without a link, any 404, the correct-email 404;
  students: a refused 404). A row message renders in its row's `follow` while the row is shown and
  above the list while it is not; the no-row one always above the list. The latest one wins in the
  no-row slot, as today. A row press (link button, Reactivate, confirmed Deactivate, and on
  `/admin` the "Wrong address?" Save) removes that row's message and what is shown above the list
  (D2, D3). A successful create removes every message, as today.
- **Resend (D15).** "Send again" and the notice's "Try again" remove what is shown above the list
  but not their own row's follow-row message (`runRowAction` skips the row removal for `resend`;
  students' `resend` likewise; on students the removal result goes as today). A resend answered
  with a link removes that row's message.
- **Above the list (D20).** At most one row message is shown there, the latest of those whose row
  is hidden. A press that removes it does not let an older hidden one surface: that one is marked to
  show only in its row.
- **What else clears, per page (D18).** `/admin`: a view change, "Try again" and "Close" remove
  every failure, as today. `/teacher/students`: "Close" and the list's "Try again" remove no
  message, as today; "Remove", "Change email", the "Wrong address?" Save, add and bulk add remove
  all rows' messages.
- **`follow`** holds the message first, then the box or notice, in a `ui/Stack`
  (`--space-block`). Pass `undefined` when both are absent: an element with two empty children is
  truthy and would add an empty row.
- **Width.** A small new `src/ui` wrapper caps the message at `--content-width`, the width of the
  link box's `Panel`; pages set no `className`.
- **Focus (D7, D16, D19, D23, D24).** Only when focus is unmoved (`focusUnmoved`). After a failed
  row button, focus returns to it when the request ends; on `/admin` set the restore
  (`failedButton`) for every link failure and for "Reactivate". After a Reactivate answered 204
  whose reload fails, `load()` turns the `'link'` intent into `'reactivate'`, so her "Reactivate"
  takes focus. On `/admin` a 409 deactivated link press sets the `'reactivate'` intent, and that
  effect tests `focusUnmoved` instead of `<body>` alone.
  - Row gone or not in the view, after any failure: focus goes to "Add teacher" / "Add student". At
    the request's end: if the view shown does not hold the row, move it at once. Else restore the
    button and remember the press until a load that is running or that the answer starts has
    landed; if the row left with it, move to "Add ...". With no load running (a 403 does not reload)
    nothing is waited for. A button that is no longer connected is dropped from `failedButton`.
  - `/admin`, row in the view but the pressed button gone (D23): when the reload after a failed or
    unanswered row action has landed, focus was lost and the row now shows another button, focus
    goes to its current link button or "Reactivate". A pending `'reactivate'` intent ends there when
    the row is still active.
  - `/admin`, both the request and a view load fail (D24): a press, then Back, the request fails
    before the new view's list arrives, and that list load fails too: lost focus goes to "Add
    teacher". The focus of a pressed list "Try again" still wins.
  - `/admin` runs several rows at once: the restore slot and the refocus intent belong to the
    latest press (a counter), so an earlier row's failure or success moves no focus (D19).
  - `/admin` restores the pressed button after a failure only if, at the press, focus was on it,
    `<body>` or `<main>` (`tookFocus` in `runRowAction`, D22).
  - A failed held Deactivate after Back and Forward focuses her new "Deactivate" (a `TeacherRow`
    effect branch and a ref), without consuming the row-gone intent.
- **Send again (D10):** both `/admin` resends use `focusUnmoved(null) || noticeHost.contains(active)`,
  as `StudentsPage`.
- **Try again (D11):** `ErrorWithRetry` in `MailedLinkNotice` gets
  `disabled={sendDisabled && running !== 'retry'}`.
- **NoticeSlot (D9):** delete the local copy, import `ui/NoticeSlot.tsx`, drop its comment about
  the copy.

No Flyway migration, no new dependency, no new token.

## Risks / Trade-offs

- [Another row's link box closes when this row's link arrives and moves the pressed row] → #1216.
- [A message above the list, or a failed reload banner, still moves rows] → #1216. On both pages
  "Remove", "Change email" and add, and on `/admin` "Close" of a box, also still clear messages as
  today.
- [A reload that drops a row with a message moves it above the list and shifts every row (D20)] →
  #1216.
- [After "Send again" the row's older message stays, though the resend worked] → accepted (D15), so
  the pressed button does not move; the next row press removes it.
- [A repeated press on the last row of a page scrolled to its end: removing that row's old message
  shortens the page and the scroll clamps, so the button moves down by about the old message's
  height (about 60 px measured) and stays there] → accepted (D17); the no-movement scenarios start
  without a message in the pressed row.
- [A message of the last visible row starts below the fold] → D6.
- [`role="alert"` mounted with its text is not always announced; a message moving between row and
  list remounts and may be announced twice] → same mechanism as today; live check.

## Existing tests to change

| Test | Change | Strength |
|---|---|---|
| `AdminTeachersPage.test.tsx`, R4-S10 table (`KINDS`, `staleBackend`), `'another row action'` | add a row-failure kind (500), which every run clears (today's `failure` kind is a 404, above the list); for a row alert the press is on the same row, plus a run where another row's press keeps it; the 404 and no-link alerts stand above the list and keep the other-row press | stronger |
| `AdminStudentLookup.test.tsx`, R9-S13 | the order no longer holds the row alert; assert it is in the follow row after its teacher | stronger |
| `AdminStudentLookup.test.tsx`, R11-S2 `row error` | assert the alert's row | stronger |
| `AdminTeachersPage.test.tsx`, R8-S14 row-pressed invite link | find the alert inside the notice, as the scenario says: another row's alert now stays on the page (added in the code phase) | stronger |
| `StudentsPage.test.tsx`, R3-S7, R6-S23, R6-S24, R6-S22 | assert the place (row, or above the list for 404) | stronger |
| `StudentsPage.test.tsx`, R5-S12 | none: its link alert is a 404 | equal |
| `api/client.test.ts`, R2-S4 and R2-S5 | new `en` literal; add the `ru` literal | equal, stronger |
| `ui/SearchField.test.tsx` | new literal | equal |
| `e2e/errorBanner.spec.ts`, R31-S12 students block | `expectSameColumn` of the first alert and the reload banner would compare the reload banner with itself. Instead find the row alert by its text, assert it is in the table in the row after the student's, the reload banner is outside and above the table, and both have "Try again" rules as before | weaker on width (no longer stacked, by the spec), stronger on place; not trivial |
| `e2e/adminDialogs.spec.ts`, R32-S6 | assert the alert is in the teacher's row | stronger |

Unit helpers `rowOf` take the first `tr`, so a row message is outside `rowOf(name)`.

## UI design

### Screens touched

`/admin` (teacher list) and `/teacher/students`.

### Layout (desktop and 360 px)

The message is a danger banner in the follow row under its person's row, start edge on the name
column, at most `--content-width` wide, above the link box or notice. On narrow screens it follows
the person's block, inside `--space-group` padding, and wraps; no horizontal scroll.

```
| Anna Smith   status     [New link] [Deactivate] |
|   [! message                        ]           |   <- follow row
|   [link box / notice                ]           |
| Bob Brown    status     [New link] [Deactivate] |
```

### States per screen

- `/admin`: loading (the pressed button's busy label; its row's old message goes at the press);
  error in the row; error above the list (no row, 404, no-link); several rows with errors; notice
  with a resend error and a disabled "Try again"; empty and success as today.
- `/teacher/students`: the same without search and pager; removal result and load error stay above
  the table.

### Copy (i18n keys and text)

| Key | en | ru |
|---|---|---|
| `errors.TARGET_ACCOUNT_DEACTIVATED` | This account is deactivated, so a new link cannot be created. | Эта учётная запись деактивирована, поэтому новую ссылку создать нельзя. |
| `adminTeachers.search.label` | Search teachers by name or email | Поиск учителей по имени или электронной почте |

### A11y (focus order, keyboard, aria-*)

The message stays `role="alert"`, mounted with its text. DOM order: row, message, box or notice,
next row; the message has no focusable control, so Tab order is unchanged. Focus targets: D7, D16,
D23, D24 and the scenarios. "Try again" is natively disabled during another request and
`aria-disabled` during its own retry.

### Components and tokens

Reused: `StatusMessage` (danger), `ui/Stack`, `DataTableRow` `follow`, `ui/NoticeSlot`,
`ErrorWithRetry`. New: one small `src/ui` wrapper for the width cap. Tokens: the danger pair,
`--space-block`, `--space-group`, `--radius`, `--content-width`, `--icon-size`. New tokens: none.

### Visual plan

Common: the message is a danger `StatusMessage` in the follow row, start edge on the name column,
`max-inline-size: var(--content-width)` (new small `src/ui` wrapper; pages set no class). Tokens:
existing danger pair, `--space-block`, `--space-group`, `--radius`, `--content-width`, `--icon-size`.
New tokens: none.

1. `/admin`, row error. Primary: the row and its buttons (unchanged). Secondary: the banner under the
   row. Tertiary: the other rows. No divider between row and banner (the follow row carries it).
   Desktop one to two lines; 360 wraps within `--space-group` padding, no horizontal scroll.
2. `/admin`, error with a link box or notice in that row: banner, `--space-block`, box. Both capped
   at the same width with the same left edge. One box, no nested card.
3. `/admin`, several rows with errors: each under its own row; nothing above the list.
4. `/admin`, no row in view / 404 / no-link instruction: unchanged place above the toolbar, content
   width.
5. `/admin`, loading: the pressed button's busy label as now; its row's old banner goes at the press
   (below the button, so it does not move).
6. `/admin`, toolbar: new search label; the field keeps `--search-width`; en one line, ru may wrap.
7. `/teacher/students`, row error: as 1; also with `actionsBelow` rows (the banner follows the
   actions line).
8. `/teacher/students`, removal result and load error: unchanged place above the table.
9. Mailed-link notice (both pages), error with "Try again" while another request runs: button
   natively disabled, dimmed with `--opacity-disabled`; layout unchanged.
10. Density: as the link box rows today; nothing reserved while there is no message.

### Live-check items

- `/admin` (admin, ru) 360: row error for unshowable link and for a deactivated account, alone and
  above a link box. Phone and locale are not shot.
- `/teacher/students` (teacher, ru) 360 and 1280: row error with an invited row (actions under the
  name). Locale.
- `/admin` (admin, en) 1280: press near the bottom edge of the window; the message may be below the
  fold. Behaviour, not a state shot.
- `/admin` (admin, en): error in row 2, then press row 5, at the top of the page and scrolled; the
  pressed button does not move. Needs a browser.
- `/admin` (admin, ru) 1280 and 360: the new search label. Locale and width.
- VoiceOver (Safari) and NVDA: row alert announced once, also after a repeat press and when a row
  leaves the view. Not visual.
- Safari mouse: `/admin` "Send again" answered with a link focuses the field (teacher and found
  student). Focus, not a shot.
- Keyboard pass on both pages for the focus targets of D7 and D16. Not a shot.
- `/admin` (admin, en) 1280: row message above a mailed-link notice; press "Send again" and "Try
  again": neither button moves. Needs a browser.
- `/teacher/students` (teacher, ru) 360 and 1280: row message above a mailed-link notice, with the
  same "Send again" press.
- `/teacher/students` (teacher, ru) 1280: row message above a link box.
- Both pages: page scrolled to its end, a second failing press on the last row; note whether the
  button moves (D17).

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- "Error banners are `role="alert"`; success and neutral banners are `role="status"`." "A banner fills its column or container." "A block with the tone's fill and text, padding `--space-group`, `--radius`, icon at `--icon-size`" (`design-code.md#Components/Banner`)
- "A list of unknown height reserves no space: the content grows downward. Space is reserved for what has a known height" (`design-code.md#States`)
- "Error: ... A form-level error is a banner." (`design-code.md#States`)
- "the focus-keeping pending retry (\"Try again\" while its retry runs): `aria-disabled=\"true\"` and no native `disabled`" (`design-code.md#States`)
- "Parents lay children out with `gap`; components do not carry outer margins." "Shadow only on overlays" (`design-code.md#Space and shape`)
- "Buttons never touch fields, cards or each other" (`design-code.md#Space and shape`)
- "When the pressed control disappears, focus moves to a named target, never to `<body>`" and "nothing is restored when the person moved focus to another control during the request" (`design-code.md#Accessibility`)
- "After a form request ends, in every form, focus returns to the control that had it when the request started ... because Safari, Firefox on macOS and touch do not focus a clicked button" (`design-code.md#Accessibility`)
- "the issued-link box sits in its own row directly after the person's row ... one cell spanning all columns ... its content is aligned with the name column and there is no divider between the person's row and its link row" (`design-code.md#Components/Data table`)
- "A confirmation's ... request error is a banner under the footer buttons" : dialogs are not changed (`design-code.md#Components/Dialog`)
- Search field: "a labelled `type=\"search\"` input ... `min(100%, var(--search-width))` wide" (`design-code.md#Components/Fields`)
- "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating." (`design-code.md#Layout and screens`); "a long Russian label wraps" (`design-code.md#Copy and languages`)
- "At 360 every page fits without horizontal scroll" (`design-code.md#Layout and screens`)
- "Do empty, loading and error states keep the layout steady, with no jumps?" (`visual-criteria.md#6. Density`)
- "the error shown next to its source" (`critique-rubric.md#9. Help users recognise, diagnose and recover from errors`)
- "A message says what happened and how to fix it." neutral, second person, no apologies (`project-rules.md#Resolved conflicts`, C10); sentence case (C1); ru «» quotes (C11)
- Tokens only; pages import no CSS and set no `className` (`project-rules.md#Base rules`)
- "Sticky headers/footers/overlays must not cover the focused element" (`checklist.md#Focus States`)
- "Don't truncate: body text, important information, search results, error messages." (`refactoring-ui-patterns.md#Text wrapping and truncation`)
- "**4.1.3** Status Messages | Status messages announced to screen readers" (`accessibility-wcag22.md#Success criteria by level`)
- "Does DOM and focus order still agree with the visual order?" (`visual-layout.md#Layout assessment`)

### Shot list (desktop 1280x800)

1. Before: `/admin` with the "link could not be shown" banner above the toolbar. The look changes.
2. Full: `/admin` with that banner in the second row's follow row. Main change; also shows the new
   search label.
3. Full: `/teacher/students` with a generic error in one row's follow row. Second page.
4. Crop: `/admin` row with a banner above its link box. Order and spacing.
5. Crop: `/admin` row with the deactivated-account text and "Reactivate". New copy.
6. Crop: mailed-link notice with the error and a disabled "Try again". New state.
7. Crop: `/admin` with two failed rows, one of them with its banner above her mailed-link notice.
   Several errors, and order and spacing above a notice.
