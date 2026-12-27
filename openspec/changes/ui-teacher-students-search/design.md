# Design

## Context

`StudentsPage.tsx` loads all students with `listStudents` and assumes the full list: pinned ids
only reorder it, the count is its length, a removal picks a neighbour in it. The admin teachers
page has the search and pager rules inline; `pages/useVocabularyList.ts` is a hook with the same
rules (used by the vocabulary screens and the import list).

## Goals / Non-Goals

**Goals:** R11 and the modified R1, R3, R7 with the existing components, hook and URL state.

**Non-Goals:** see "Out of scope" in proposal.md.

## Decisions

- **API.** Add `listStudentsPage({page, size, q, signal})` in `api/teacherStudents.ts`, like
  `listTeachersPage`: it keeps `toStudent` and throws on a body that is not `{items, total}`.
  `listStudents` stays for the two dialogs. `getStudent(id)` serves the lookups.
- **Scoping (constitution section 8).** Only teacher-scoped endpoints are called; the backend
  filters `items` and `total` by teacher and answers 404 for another teacher's student
  (`list-paging` R1 and the enrolment tests on `main`; no backend change).
- **Hook (O2).** Reuse `useVocabularyList`; the admin page is not touched. It needs, as small
  options that leave its present users unchanged: the announcement texts; the target of the
  focus after a successful "Try again" (h1, D4), while a pager that is gone still hands focus to
  the search field; a way for `drop` to lower `total`, only when the row is in `items` and never
  below 0 (K6). The held focus of the list area (`web-vocabulary` R3) stays on for every user but
  one with `retryTarget`, that is this page, whose own rules (R3-S14, R3-S20) it would fight; the
  page itself hands a focused "Clear search" or "Try again" that leaves to the search field, with
  one ref callback that also fills and clears the hook's `retryButton`. A rename is not needed.
  Alternatives:
  a new hook extracted from the admin page (about 450 lines moved, risk for its R6 and R2) or a
  copy inside `StudentsPage.tsx` (a third copy of the rules).
- **Pin (D3, K2-K5, K8).** The shown list is the pinned students in the order added, then the
  page's other rows. For pinned ids absent from the response the page calls `getStudent` and keeps
  the answer beside the page; the list never waits. A pinned row that the response lists is kept
  beside the page too, so that it stays while a later lookup of it runs. No lookup is sent for an
  answer the list will not show (no rows past page 1, or none of a `total` above 0). A looked-up row stays while its repeated lookup
  runs (focus may be on it) and goes when that lookup fails. An answer for an earlier view is
  ignored, and only the newest lookup of a still-pinned id counts: a removal unpins the id, and a
  corrected address, a newer reload or a newer add makes the lookups sent before it outdated.
  `onViewChange` of the hook ends the pin and calls the existing `clearMessages` (D6, K4):
  it runs on a change of `q` or `page` and not on the past-the-end replace.
- **Late row answers (F3, K10).** `onViewChange` also clears `refocusId`. `onLink` notes the view
  it was pressed in; an answer that arrives after a change sets no row or page message
  (`rowMessages`), no `refocusId` and no `failedRow`. A focused control keeps focus; focus on
  `<body>` goes to the search field (held-row focus stays off).
  The page also does this on every view change, with or without a late answer, when the new view's
  rows remove a focused row control, "Change email" included (browser Back). When the page's own
  past-the-end replace takes a focused row control away, focus goes to "Add student" (R11-S26),
  and so it does when a plain re-read drops the row that held the focus; a control that leaves
  while its row stays keeps its own rule (R3-S14). It still places its link box or
  notice on success, still reloads the list where it does today, and a 401 ends the session. "Send
  again" and dialog failures stay in their notice or dialog.
- **Count and empty states.** The count is `total`. With a load error there is no "Loading…" and no
  empty text, only the alert with "Try again" (as `VocabularyScreen.tsx` checks `loadError`).
  Otherwise no rows on a page with `total` above 0 reads as loading; "No students yet" needs
  `total` 0 and no search; "Nothing found." needs a search and no shown row. The homework header
  total and failure line follow the shown rows (D7).
- **Homework counts.** Requested with each list request, as today (`web-homework` R17).
- **Back from a dictionary (D5).** Unchanged bare `/teacher/students` (`web-vocabulary` R4).
- No new dependency. No Flyway migration.

## Risks / Trade-offs

- Up to 30 lookups after a bulk add and again on every reload while the pin lasts (D3).
- A removed pinned student who is not in `items` leaves the local count unchanged until the
  reload answers, also where `total` counted them, and it stays so if the reload fails (K6).
- A link request that fails after a search or page change is silent (F3).
- A page can hold more than 20 rows while a bulk add is pinned.
- A `q` with a NUL from a hand-edited URL is 400 and shows the load error, as on the admin page.
- The hook also serves the vocabulary screens and the import list: their tests must stay green.

## Migration Plan

Frontend only; a revert restores the full list.

## UI design

### Screens touched

`/teacher/students`, the list area.

### Layout (desktop and 360 px)

    PageHeader: Students 45 ...      [Join link] [Add several] [Add student]
    join panel / link box or notice without a row / page messages
    Search students by name or email
    [ (search) __________ ]                        [<] Page 1 of 3 [>]
    table
                                                   [<] Page 1 of 3 [>]

At 360 px the header buttons wrap as today; then the label, the full-width field, the pager row
(Previous at the start, text centred, Next at the end), the rows as today and the full-width
bottom pager.

### States per screen

| State | Below the toolbar field |
|---|---|
| loading (first) | "Loading…", no count |
| loading (search, page) | old rows with `aria-busy`, no spinner or dimming |
| empty | count 0, `students.empty`, no table |
| no match | count 0, "Nothing found.", "Clear search"; no table, pager or homework total |
| error | alert and "Try again"; the field keeps its text; no "Loading…" or empty text |
| disabled | pager ends `disabled`; row buttons as today |
| success | table, pagers above 20 results, removal message above the toolbar |

### Visual plan

**`/teacher/students`, list (desktop).** Order: PageHeader (unchanged) / PageContent: FrameBanner,
join panel, orphan link box or notice, page messages / Toolbar: SearchField left, top Pager right /
list area (`aria-busy` when stale): error, count-failure line, table / `Toolbar end`: bottom Pager /
LiveStatus (new one after the existing one).
Hierarchy: primary "Add student" and the student names; secondary search field, row actions;
tertiary pager text, emails (muted).
Tokens: existing only (`--search-width`, `--space-block`, `--space-group`, `--space-page`,
`--list-gutter`, `--color-text-muted`). New: none. Density: as the admin list, 20 rows a page.

- **360 px.** Header buttons wrap as today; then label, full-width field, pager row (Previous
  start, text centre, Next end); rows as today; bottom pager full width.
- **One page or fewer.** No pager, no reserved space; field alone in the toolbar.
- **First load.** Field shown, "Loading..." under it, no count.
- **New search or page.** Old rows and count stay, no dimming or spinner.
- **Load error.** Field kept with its text; existing alert "The students could not be loaded." and
  secondary "Try again" under it; a failed view change removes rows and count, a failed refresh
  keeps them.
- **No match.** Count 0; muted wrapping text "Nothing found." (D1), secondary "Clear search" below;
  no table, no pager, no homework total (D7).
- **Empty, no search.** Count 0; field; `students.empty` (D2); no table.
- **Pinned add.** New rows first with "Just added" (then "Invite not used"); link box or notice in
  the follow row; page may hold more than 20.
- **Remove, page emptied.** "Loading..." while `total` > 0, then the last page; success message
  stays above the toolbar.

### Copy (i18n keys and text)

Under `students`; the pager reuses `adminTeachers.pager.*`, which `Pager` uses itself. `ru` keeps
U+00A0 after a one-letter word.

| key | en | ru |
|---|---|---|
| `search.label` | Search students by name or email | Поиск учеников по имени или электронной почте |
| `search.noMatch` | Nothing found. | Ничего не найдено. |
| `search.clear` | Clear search | Сбросить поиск |
| `search.found_one` | {{count, number}} student found | Найден {{count, number}} ученик |
| `search.found_few` | n/a | Найдено {{count, number}} ученика |
| `search.found_many` | n/a | Найдено {{count, number}} учеников |
| `search.found_other` | {{count, number}} students found | Найдено {{count, number}} ученика |
| `search.noMatchStatus` | Nothing found | Ничего не найдено |
| `empty` (changed) | No students yet. Use “Add student” above to add the first one. | Учеников пока нет. Добавьте первого с помощью кнопки «Добавить ученика» выше. |

`students.loadFailed` is unchanged.

### a11y

- Tab: header buttons, join panel, orphan box, search, top pager, rows, bottom pager.
- Field: `role="search"`, visible label, Enter submits, typing keeps focus.
- Pager: `nav` "Pages", icon buttons with tooltip, ends `disabled`, focus to the other chevron,
  never `<body>`.
- Status region announces each search, page, Back once. After "Clear search" focus the field; after
  removing the sole row focus "Add student"; after a successful "Try again" focus the h1 (D4). When a
  re-read or Back removes a focused "Clear search" or "Try again", focus the field.

### Components and tokens

Reused: `SearchField`, `Pager`, `Toolbar`, `LiveStatus`, `ErrorWithRetry`, `DataTable`,
`useVocabularyList`, `listQuery`. New components: none. New tokens: none.

### Live-check items

| Route, account | State | Why not a shot |
|---|---|---|
| `/teacher/students`, teacher with more than 40 students, en and ru, 360 px | header buttons, toolbar stack, both pagers, no horizontal scroll | phone width is not shot |
| same, ru, 1280 and 1024 px, one invited row | long label, toolbar alignment with table edges, actions under the name | other locale and width |
| `?q=` 200 characters, no match, en and ru, 360 px | text wraps, "Clear search" reachable | overflow |
| `?page=2`, teacher, 1280 px, keyboard | press Next to the end, Back, Back: focus and announcements | behaviour, not a picture |
| `/teacher/students`: add a student who sorts last, then bulk add 3, teacher, 1280 px | pinned first with badges, link box follows the row | real data beyond the pin shot |
| `/teacher/students?page=2`, teacher with 21 students: remove the only row | "Loading..." then the previous page, focus "Add student" | transient |
| `/teacher/students`, teacher, ru: search a Cyrillic name with ё typed as е | match found | backend behaviour in the real stack |

### Shot list (desktop 1280x800)

- Before, full: today's list (the look changes: a new toolbar row).
- Full 1: page 1 of 3, field and top pager, Previous disabled (main screen).
- Full 2: a search with results and a pinned "Just added" row with its link box (pin in a filtered
  view).
- Full 3: no match with "Clear search".
- Full 4: empty list with the field and the new copy.
- Crop: bottom pager on the last page, Next disabled.
- Crop: load error under the field with typed text.
- Crop: a failed refresh that keeps the rows, from the search field to the first row (with the
  count-failure line when both can be reached).
- Crop: above the toolbar, the link box of a student the search does not list and a removal
  message, down to the search field (spacing to the new toolbar).
- One page, pager hidden: no shot: scenario test (R11-S10) and the empty-state shot.
- First load and new-search `aria-busy`: no shot: no visual difference, scenario tests.
- 360 px: no shot: desktop shots only, live check and R11-S14.
- Pager and "Clear search" hover, focus, tooltip: no shot: shared components, unchanged.
- Page emptied by a removal: no shot: transient, scenario test and live check.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- "A toolbar row sits between the page header and the table, on the header's gutters ... with the search field (label above it) on the left and the top pager on the right; `--space-block` above and below it and the table. A second pager sits below the table, right-aligned." `design-code.md#Components/Data table`
- "The pager is a `<nav>` named "Pages": a quiet icon-only Previous chevron, muted "Page n of m" ... and a Next chevron; the ends are native `disabled`. With one page (or a search with few results) the pagers are not rendered and reserve no space." `design-code.md#Components/Data table`
- "While a new view loads the old rows stay and the list area has `aria-busy="true"` (no spinner, no dimming). A search with no match shows muted wrapping text and a secondary "Clear search" button below it, with no table and no pager. A visually hidden always-rendered `role="status"` region (`LiveStatus`) announces the result after a search or page response. On phones the toolbar stacks full width ..." `design-code.md#Components/Data table`
- "The search field (`SearchField`) is a labelled `type="search"` input (`maxLength` 200, `autocomplete="off"`) in a `<form role="search">` ... It is `min(100%, var(--search-width))` wide. Enter submits without a reload; typing is debounced and keeps focus in the field. Escape is the browser's." `design-code.md#Components/Fields`
- "A query-only change made by a page's own controls (a search commit, a pager press) is not a view change ... (typing keeps it in the search field; a pager press keeps it on that button, or moves it to the other chevron ...; "Clear search" moves it to the field; when the pager the focus was in is gone, it goes to "Try again" or the field, never `<body>`). Back and Forward within the same path follow the same rule." `design-code.md#Accessibility`
- ""Just added" is a neutral badge with the `check` icon ... on each pinned row at the top (one after a single add; on `/teacher/students` a bulk add pins every added student, in paste order)." `design-code.md#Components/Data table`
- "Long lists: rows render in full at every width ... A list that gets too long is paged." `design-code.md#Components/Data table`
- "Empty: text that says what is missing and, where there is one, a `src/ui/` action; no image assets" `design-code.md#States`
- "Disabled: ... One exception, the focus-keeping pending retry ("Try again" while its retry runs): `aria-disabled="true"` and no native `disabled`" `design-code.md#States`
- "At 360 px, use an icon-only button only for close, chevrons, back, pager (the list pager's Previous and Next are chevron icon buttons with a tooltip and an `aria-label` of "Previous page" and "Next page"; at the ends they are `disabled` with no tooltip)" `design-code.md#Buttons, icons and tooltips/Tooltips and icon-only buttons`
- "A page with a count puts it beside the title in muted text" `design-code.md#Type`
- "Buttons never touch fields, cards or each other (`--space-button-gap` between buttons ...)" `design-code.md#Space and shape`
- "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating." `design-code.md#Layout and screens`
- "In Russian copy a one-letter word is followed by a non-breaking space (U+00A0)." `design-code.md#Copy and languages`
- "**C10** Copy is neutral, in the second person, with no apologies. A message says what happened and how to fix it." `project-rules.md#Resolved conflicts`
- "URL reflects state—filters, tabs, pagination ... in query params" `checklist.md#Navigation & State`
