# Design

## Context

Frontend only. `homework` R9 gives the count: `GET /api/teacher/homework/waiting` returns `{total, students: [{studentId, count, courses: [{courseId, courseTitle, count}]}]}` with zero groups left out. `StudentsPage` loads its list in `load()`, guarded by `loadSeq` and `mounted`. The homework page is `web-homework` R4.

## Goals / Non-Goals

Goals: the counts on the Students page (proposal). Non-goals: the proposal's "Out of scope".

## Decisions

1. **API function** `getWaitingHomework` in `api/homework.ts`, a strict reader. It rejects: a body that is not an object (`null`, a list and a primitive included); `total`, a student `count` or a course `count` that is not a non-negative integer; `students` or `courses` not a list; a student or course that is not an object; `studentId` or `courseId` without a usable id (`toId`); `courseTitle` not a string. Sums are not compared. Entries with count 0 are dropped after the check; a student with a count above 0 and no course left is kept. 401 and 403 are `apiRequest`'s.
2. **Request and state** in `StudentsPage`. `load()` starts the count request beside the list request and does not await one for the other. It has its own sequence number; only the newest answer is used and none after unmount. A success replaces the counts and clears the failure; a failure sets the failure only, so the last counts stay and a retry clears nothing first. No focus or visibility listener.
3. **Removal**: `onRemoved` (also the already-gone case) drops the student's entry and subtracts its `count` from `total` before the reload.
4. **What is shown**: markers only with a shown list. The header total and the failure line only over a shown, non-empty list: the total when above 0, the line when the failure is set and no counts have ever loaded.
5. **Marker** `ui/HomeworkWaiting`: given the student's name, id, `count`, courses and the signed-in user id. No course gives no marker. Exactly one course gives one link holding the icon and "Homework waiting: {count of the student}"; otherwise the text line and one link per course. The number is formatted with `Intl.NumberFormat(i18n.resolvedLanguage)` and passed as `number`, never `count`.
6. **Link**: `/teacher/courses/{courseId}/students/{studentId}/homework` (ids encoded), `state={{ studentName, userId }}`, as `StudentLessonsPage` builds it.
7. **Visible course label**: the component joins the server's course title and the formatted number as "{title}: {number}", with no i18n key. The text is the same in `en` and `ru`, and a ru value without a Cyrillic letter fails the approved copy test `web-client` R15-S5. The accessible names are i18n keys.
8. **`PageHeader`** gets one optional prop, `summary?: ReactNode` (null while there is nothing to show), placed after the count. When the prop is passed, the action takes its own line below 64rem (`flex-basis: 100%`), so the summary's arrival moves nothing. Pages that do not pass it are unchanged.
9. **`TextLink`** gets `ariaLabel`. No existing caller changes.
10. **Failure line**: `Text` (`live`) in `PageContent` above the table. It is not rendered before a failure; at the first one it is mounted empty (if the list has not loaded, when the line becomes due) and its text is set in a later render; it then stays, empty when no line is due (Clarifications 15). No `ui/Text` change is expected.
11. **Tests**: Vitest in a new `StudentsHomework.test.tsx` (and `api/homework` tests) for R17-S2 to S4, S6 to S15 and R18-S1. Playwright in a new `e2e/studentsHomework.spec.ts` for R17-S1 (real stack: `seedStudent`, the teacher's homework `POST` with `itemIds`, the student's `send`, as `studentLesson.spec.ts`), R17-S5 and R18-S2 to S5 (real teacher, the list and count mocked).

No new dependency. No Flyway migration.

## Existing tests that change

Both approved (constitution §2). Each gets one mock route answering `{"total": 0, "students": []}`; no assertion is added, removed or changed. A fresh `reviewer` checks this test diff.

- `frontend/src/frame.test.tsx`, `[web-client/R36-S3]`: route `teacher/homework/waiting`.
- `frontend/src/pages/StudentsPage.test.tsx`, `[web-teacher-students/R1-S9]`: the key `GET teacher/homework/waiting`, answered before the session is ended.
- The helper `backend()` of `StudentsPage.test.tsx` and of `StudentsJoinLink.test.tsx`: a default answer for the same key, used when the test gives no route (Clarifications 16).

## Risks / Trade-offs

- A row grows after the list is shown and can move under the pointer; "Remove" confirms in a dialog, so nothing is lost.
- The counts can be stale after a change in another tab, until the next load; the homework page shows the truth.
- A student who joined between the two requests makes `total` exceed the rows until the next load.
- Some screen readers may still not announce a status region that mounted shortly before its text; the live check looks.
- Course titles carry no `lang` (the endpoint sends none), as in the Courses table.
- A student with 20 courses has a tall row: all links are shown.

## UI design

### Screens touched

`/teacher/students` only: the header and the table rows.

### Layout (desktop and 360 px)

```
desktop                                              360 px
+------+-----------------------------------------+   +---------------------------+
| rail | Students 3  o Homework waiting: 5       |   | Students      (title bar) |
|      |                    [Join link] [Add]    |   | 3  o Homework waiting: 5  |
|      | (count failure line)                    |   | [Join link] [Add student] |
|      | Name        Language  Zone   Actions    |   | Anna Smith        Russian |
|      | Anna Smith  Russian   ...    Reset Rem. |   | a@x.test           zone   |
|      |  a@x.test                               |   | o Homework waiting: 2     |
|      |  o Homework waiting: 2                  |   | Reset link  Remove        |
|      | Boris       ...                         |   |---------------------------|
|      |  b@x.test                               |   | Boris            ...      |
|      |  o Homework waiting: 3                  |   | o Homework waiting: 3     |
|      |    English B1: 2                        |   |   English B1: 2           |
|      |    Speaking club: 1                     |   |   Speaking club: 1        |
+------+-----------------------------------------+   +---------------------------+
o = clock icon
```

### States per screen

- List loading, or first list load error: as today; no total, marker or count line.
- List shown, counts pending: the page as today.
- Counts loaded: markers on students with a count; total in the header when above 0 and the list is not empty; nothing at 0.
- Counts failed with none loaded: the muted line above a non-empty table; no alert, no button.
- Counts failed after a good load: the last counts, no line.
- Empty list: unchanged, no total and no count line, whatever `total` says.
- Disabled and success: none of their own.

### Copy (i18n keys and text)

| Key | en | ru |
|---|---|---|
| `students.waiting.label` | Homework waiting: {{number}} | Задания на проверке: {{number}} |
| `students.waiting.labelFor` | Homework waiting: {{number}}, {{name}} | Задания на проверке: {{number}}, {{name}} |
| `students.waiting.courseFor` | {{course}}: {{number}}, homework waiting, {{name}} | {{course}}: {{number}}, задания на проверке, {{name}} |
| `students.waiting.loadFailed` | The homework counts could not be loaded. | Не удалось загрузить число заданий на проверке. |

The visible course label "{title}: {number}" has no key (decision 7).

### a11y (focus order, keyboard, aria-*)

- Order in a row: the count links in the backend's order, then "Password reset link", "Remove", then the link box. The lead line and the header total are not stops.
- Links are native `<a>`, named by `aria-label` that starts with the visible text: "Homework waiting: 2, Anna Smith", "English B1: 2, homework waiting, Anna Smith".
- The clock icons are `aria-hidden`. Focus is the global ring.
- Stacked links are `--space-adjacent` apart, so the 24px target floor is met by spacing (WCAG 2.5.8).
- The failure line is put into a polite status region that is already mounted. The arrival of counts moves no focus and is not announced.

### Components and tokens

Reused: `PageHeader`, `PageContent`, `TextLink`, `Text` (`live`), `DataTable` and `DataTableRow` (`detail`, no table change), `ClockIcon`. Changed, additive: `TextLink` (`ariaLabel`), `PageHeader` (`summary`). New: `ui/HomeworkWaiting.tsx` with its CSS module. Tokens: existing only (`--space-adjacent`, `--space-inline`, `--icon-size-small`, `--text-base`, `--color-text`, `--color-text-muted`, `--color-accent`); new tokens: none.

### Visual plan

#### Students list, counts shown, desktop (64rem and wider)
- Hierarchy: h1 and "Add student" (only primary) first; then student names (600); then the waiting link (accent); email, language, zone and actions stay muted/quiet.
- Header: h1, muted count, muted `[clock small] Homework waiting: n` (tabular figures), "Join link" + "Add student" at the right. One row at 1280.
- Row, name cell: name; email (muted); then, `--space-adjacent` below, the marker. One course: link `[clock] Homework waiting: 2`. Several: body-colour line `[clock] Homework waiting: 3` with a muted clock, then stacked links `English B1: 2`, `--space-adjacent` apart, starting at the text edge after the icon.
- Tokens: `--text-base`, `--color-accent` (TextLink), `--color-text`, `--color-text-muted`, `--space-adjacent`, `--icon-size-small`. New: none.
- Density: nothing for a student with 0. Columns unchanged; long titles wrap inside the name column (`overflow-wrap: anywhere`), no truncation, all courses shown. Icon aligned to the first line.

#### Same, narrow (below 64rem, down to 360/320)
- Marker stays in the name cell under the email (half-width column); wraps onto more lines; language and zone stay top right; actions stay on the full line below.
- Header: h1 in the title bar; line 1 count + total (wraps if needed); line 2 the buttons, on their own line by a `PageHeader` option (`flex-basis: 100%` on the action), so nothing moves when the total arrives.

#### Counts pending / list loading / list error
- Pending: the page as today. List loading or list error: no total, no marker, no count error.

#### Count failure
- One muted `--text-base` line in `PageContent` above the table, in a polite status region mounted empty at the first failure, its text set after; only while the table list is shown and no counts have loaded. No icon, no alert, no button.

#### Empty list / link box / RU 64rem-72rem
- Empty list: unchanged, no error line needed. Link box: unchanged follow row under the (taller) row. RU with main at most 72rem: actions stay in row 2 under name, email and marker.

### Live-check items

| Route, account | State | Why not a shot |
|---|---|---|
| `/teacher/students`, teacher, en and ru, 360 and 320 px | single and multi-course markers, 200-character course title, long name, no horizontal scroll, tab bar clear of last row | phone width |
| same, 360 px, en and ru, throttled | header height and table position before and after counts arrive | motion over time, phone width |
| same, ru, 1280x800 and 1024 px | total and buttons fit; actions under the name, below the marker | other locale and width |
| same, teacher, 200% zoom | wrapping, nothing clipped | zoom |
| same, keyboard, Chromium and Safari (Option+Tab) | order: marker links, "Password reset link", "Remove"; ring on a wrapped link | interaction |
| same, screen reader | link names tell students apart; total read after the count; whether the count failure line is announced | assistive tech |
| `/teacher/students`, teacher, count request blocked, en and ru, 360 and 320 px, and ru 1280x800 | failure line wraps, no horizontal scroll | phone width, other locale |
| homework page from a marker, teacher, then browser Back | `h1` "Homework for <name>"; counts refreshed on return | flow |

### Shot list (desktop 1280x800, en)

1. Full, "before": `/teacher/students` with three students (the look changes).
2. Full, after: the same data with a header total, one single-course row, one two-course row, one row without.
3. Crop: the header (h1, count, total, both buttons).
4. Crop: a multi-course row with a 200-character course title (wrapping).
5. Crop: keyboard focus on a course link (visible ring).
6. Crop: the count failure line above the table.

One screen changes, so there is one full "after" instead of 3-5.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

Departures decided for this change: the count failure is a muted status line, not an alert banner (Clarifications 4); `clock` is used outside its meanings line (E1); below 64rem the buttons take their own line instead of sitting next to the count (Clarifications 3); the arrival of the counts is not announced (Clarifications 6).

- `design-code.md#Direction`: "One accent, petrol, used rarely, for actions and place, never for status"; "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- `design-code.md#Tokens/Space (named by role)`: "`--space-adjacent` ... parts of one thing"; "`--space-inline` ... siblings on one line".
- `design-code.md#Space and shape`: "Parents lay children out with `gap`; components do not carry outer margins."
- `design-code.md#States`: "`:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element"; "A list of unknown height reserves no space: the content grows downward. Space is reserved for what has a known height (a page header's action and count, ...)"; "A form-level error is a banner."
- `design-code.md#Components/Page header`: "A flex row: the title and the count (muted) on the left, the page action on the right"; "Below `64rem` the action sits under the title bar next to the count and wraps under it when long."; "A page whose count or action arrives after loading keeps its line below `64rem`, so its arrival moves nothing."
- `design-code.md#Components/Data table`: "A second shape serves the Students table: name with the email under it, native language, time zone, row actions, no status column."; "Rows with no outer box"; narrow: "each row is a block with the name and status (Students ...: the native language) on the first line, the email and the time zone on the second ..., the actions below".
- `design-code.md#Buttons, icons and tooltips/Icons`: "size `--icon-size` (`--icon-size-small` inside badges...)"; "Decorative icons carry `aria-hidden="true"` and `focusable="false"`"; "`right`, `wrong`, `clock` are answer results" (engineer: `clock` is used here anyway; the line is not edited).
- `design-code.md#Type`: "Never below `--text-small`"; "Numbers in columns and counters use `font-variant-numeric: tabular-nums`."
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating."
- `design-code.md#Copy and languages`: "UI copy is neutral, sentence case, second person, no apologies"; "A name stays in the base case through a colon form"; "a one-letter word is followed by a non-breaking space"; "text wraps and is never truncated".
- `design-code.md#Accessibility`: "Error banners `role="alert"`"; "Icons that carry no information are `aria-hidden`."
- `project-rules.md#Base rules`: "pages in `frontend/src/pages/` import no CSS and set no `className`: they use `src/ui/` components."
- `project-rules.md#Resolved conflicts`: C3 "Reuse an existing token first"; C7 "Native elements first"; C9 "The touch target floor is 24 CSS px".
- `checklist.md#Accessibility`: "`<a>`/`<Link>` for navigation"; "Async updates (toasts, validation) need `aria-live="polite"`"; `#Content Handling`: "User-generated content: anticipate short, average, and very long inputs"; `#Locale & i18n`: "use `Intl.NumberFormat`".
- `accessibility-wcag22.md#Level A (minimum)`: "2.4.4 Link purpose clear from link text or context"; "2.5.3 Accessible name contains visible label text".
- `refactoring-ui.md#1. Visual hierarchy`: "de-emphasising secondary content makes primary content powerful".
- `visual-criteria.md#6. Density`: "Do empty, loading and error states keep the layout steady, with no jumps?"
