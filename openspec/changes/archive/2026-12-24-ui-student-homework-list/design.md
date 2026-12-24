# Design: the student's homework list

## Context

The backend already serves the list (`homework` R4). The change is frontend only. Flyway migrations: none. New dependencies: none.

## Goals / Non-Goals

Goals: the list page of `web-homework` R11 and R12 and the student's third rail link. Non-goals: opening a homework (#495), the created date (#983), paging.

## Decisions

- Route `/student/homework` in `src/App.tsx`, inside `AppFrame`, under `RequireRole` `STUDENT`. The frontend only hides UI; the backend 401 and 403 stay the guard (constitution §3).
- API: a function beside `api/studentTeachers.ts` for `GET /api/student/homework` through `apiRequest` (CSRF and 401 flow). It validates as the other student lists do: a non-array, a malformed entry or an unknown status throws, so a partial list is never shown (R11-S13). `itemCount` and `answeredCount` are not used (D8) and are not validated. A non-null `dueDate` must be a real calendar date (R11-S13), checked without a dependency: it matches `^\d{4}-\d{2}-\d{2}$`, `new Date(value + 'T00:00:00Z')` has a time that is not `NaN`, and its `toISOString().slice(0, 10)` equals the value (this refuses "2026-13-01" and "2026-02-30", which some engines roll over).
- The order is the backend's; the page does not sort (R11-S1).
- Dates: `dueDate` is a date, not an instant. It is formatted with `Intl.DateTimeFormat`, `dateStyle: 'long'`, `timeZone: 'UTC'` (D5). `ui/formatLongDate.ts` formats in the browser's zone and must not be used on it as is: in America/New_York it prints the day before. Overdue compares the `YYYY-MM-DD` string with the browser's local date as `YYYY-MM-DD` (D6), not with `toISOString()`, which gives the UTC day.
- Rail: one `roleItems.STUDENT` entry between Home and Teachers in `ui/Rail.tsx`: `{to: '/student/homework', icon: 'todo', label: 'rail.homework', current: [{path: '/student/homework', end: false}]}`. `data-columns` becomes 4 through the existing rule; no CSS change there and no "More" (web-client R47). `/student/homework/<id>` has no route until #495, so it shows the signed-in not-found page with "Homework" current.
- Load, retry and focus as `StudentTeachersPage` and `web-student-content` R1: `ErrorWithRetry` with the secondary "Try again", `aria-disabled` while pending, `focusUnmoved` before focus moves to the h1 or back to the button; only the newest load changes state. No `LiveStatus`, as on the student's course list. `FrameBanner` under the h1.
- A new non-link row variant in `ui/ShortLinkList` (title, course, due line, badge at the end); `StatusBadge` as it is. Pages import no CSS.
- `.agents/design/design-code.md` (D10): in "Rail and phone tab bar", the column counts (3 for the teacher, 4 for the student, 2 for the admin), the student's items and their current routes (Home, Homework with `todo` and `rail.homework`, Teachers); in "Icons", `todo` is also the "Homework" link; in "Copy and languages", the Russian rail labels add «Задания»; in "Short link list", the homework row variant (no icon slot; title in `--weight-strong` and `--color-text`, course and due line stacked at the left, `StatusBadge` at the right, top aligned; a plain non-link row until #495); in the "Two list types" line, the short link list also serves the student's homework list.

## Risks / Trade-offs

- The title of web-client R36-S29 still says "two role links" while its steps name three: `openspec validate --strict` refuses a MODIFIED requirement whose scenario title changes (it reads it as a dropped scenario), so the title stays, as the stale title of R36-S2 did.
- Rows are not links until #495 (D1), so the page only informs; #495 turns the row into a link and modifies R11.
- Two untitled homework of one course with no due date look the same (D4) until #983.
- The API does not page and completed homework accumulates; every row is rendered, as `design-code.md` "Data table" accepts. A list that gets too long is paged by a backend change.

## Migration Plan

None: no data or API change. Rollback is a revert of the PR.

## UI design

### Screens touched

- New: `/student/homework`.
- Changed: the student's rail and phone tab bar (every signed-in student page).
- Docs: `.agents/design/design-code.md`.

### Layout (desktop and 360 px)

```
Desktop 1280
+-----------+---------------------------------------------+
| teachdash | Homework                                    |
|  Home     |                                             |
| [Homework]| Week 1                            (o) New   |
|  Teachers | Basic English                               |
|  Profile  | Overdue: was due March 20, 2026             |
|           |---------------------------------------------|
|           | Untitled homework            (v) Completed  |
|           | Basic English                               |
+-----------+---------------------------------------------+

360 px
+---------------------------------------+
| Homework                              |
|---------------------------------------|
| A long title that wraps in    (o) New |
| its own column                        |
| Basic English                         |
| Due March 20, 2026                    |
|---------------------------------------|
|  Home | Homework | Teachers | Profile |
+---------------------------------------+
```

### States per screen

- Loading: the h1 and `Loading…` in the body; no skeleton or reserved space.
- Empty: the h1 and one `Text` line; no action, no image.
- Error: the h1, a danger banner with `role="alert"`, a secondary "Try again" below it; pending: `aria-disabled`, label kept, focus kept.
- Disabled: none. Success: the list.

### Copy

| Key | en | ru |
|---|---|---|
| `rail.homework` (also the h1) | Homework | Задания |
| `studentHomework.listLabel` | Your homework | Ваши задания |
| `studentHomework.empty` | You have no homework yet. Your teacher gives it. | Заданий пока нет. Их даёт учитель. |
| `studentHomework.loadFailed` | Your homework could not be loaded. | Не удалось загрузить задания. |
| `studentHomework.untitled` | Untitled homework | Задание без названия |
| `studentHomework.due` | Due {{date}} | Срок: {{date}} |
| `studentHomework.overdue` | Overdue: was due {{date}} | Просрочено. Срок: {{date}} |
| `homework.status.new` | New | Новое |
| `homework.status.onReview` | On review | На проверке |
| `homework.status.returned` | Returned | Возвращено |
| `homework.status.completed` | Completed | Выполнено |
| `ui.loading`, `ui.tryAgain` (existing) | Loading…, Try again | Загрузка…, Повторить попытку |

`{{date}}` in `ru` reads «20 марта 2026 г.», with the space `Intl` gives. The four `homework.status.*` keys are shared with #492 and #495: if they are already on `main`, reuse them and add no duplicate. No `lang` on titles: the API gives no course language.

### A11y (focus order, keyboard, aria-*)

- A view change focuses the h1 (web-client R36); after a retry the h1 on success, the button on failure.
- The list is a `<ul>` with `aria-label`; badge icons are `aria-hidden`; rows are not tab stops while they are not links.
- The only new control on the page is "Try again". Tab order below 64rem: page content, then Home, Homework, Teachers, Profile.
- State is never colour alone: each badge has an icon and a word, overdue is said in words.

### Components and tokens

Reused: `Page layout="home"`, `TitleBar reading`, `FrameBanner`, `Text`, `ErrorWithRetry`, `StatusBadge`, the `todo`, `send`, `right` icons. New: a row variant in `ui/ShortLinkList`. New tokens: none. Radius, shadow, dependencies: unchanged.

### Visual plan

`/student/homework`, list
- Hierarchy: primary h1 then row titles; secondary status badge and an overdue line; tertiary course and due date (muted).
- Layout: `Page layout="home"`; `ShortLinkList` capped at `--home-width`. Row: left block (title; course; due line) with `gap: var(--space-adjacent)`, badge at the right, top aligned, `--space-inline` between.
- Tokens: `--color-text` title in `--weight-strong`, no accent (not a link); `--color-text-muted` course and due; `--weight-strong` overdue in `--color-text`; `--space-group` row padding; `--color-divider` rules. No new token, radius, shadow or dependency.
- Density: three short lines, rows at least `--control-height`; no hover or focus state while non-link.
- Desktop: inset list beside the rail. 360 px: full-width band, same row order, title and course wrap, badge stays at the right.
- Component: new row variant in `ui/ShortLinkList`; `StatusBadge` as is.

Loading
- h1 and `Loading…` in the body; no skeleton or reserved space.

Empty
- h1 and one `Text` line; no action, no image.

Load error
- h1, danger banner with `role="alert"`, secondary 'Try again' below it (`ErrorWithRetry`); pending: `aria-disabled`, label kept, focus kept.

Rail and tab bar
- New item `todo` + 'Homework' between Home and Teachers; current look unchanged (white tab, 3px accent bar, accent icon, weight 600). Four equal columns on phones.

### Live-check items

| Route, account | State | Why not a shot |
|---|---|---|
| `/student/homework`, student, ru, 360 and 320 px | list with a 200-character title, a long course name, each status, overdue | phone width and locale |
| `/student/homework`, student, en, 360 px | list: badge beside a wrapped title, no horizontal scroll | phone width |
| `/student/homework`, student, ru, desktop | statuses and due lines in Russian | locale |
| `/student/homework`, student, en and ru, 360 px | empty and load error | phone width |
| `/student`, `/student/teachers`, `/profile`, student, ru, 360, 320 and 1024 px | four tabs or rail with «Задания», labels whole | phone width, locale |
| `/student/homework`, student with browser zone America/New_York | due date is the stored day | browser setting |

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "One accent ... used rarely, for actions and place, never for status" and "Status is never colour alone: success, neutral and danger always carry an icon and a word." (`design-code.md#Direction`)
- "Success is green and danger is red ...; neutral is the blue-grey." (`design-code.md#Colour`)
- "Badge: Icon (`--icon-size-small`) + word, `--text-small`, weight 600, padding `--space-adjacent` by `--space-inline`, `--radius`, no wrapping." (`design-code.md#Components/Badge`)
- "`todo`, `send`, `right` are homework status"; "`right`, `wrong`, `clock` are answer results". (`design-code.md#Buttons, icons and tooltips/Icons`)
- "rows on the page background, capped to `--home-width` plus one `--space-group` each side ...; dividers and hover as wide as the content; rows have `--radius`. On phones it is a full-width band with dividers. Row: icon slot, name, state on the right (muted, `--text-base`)." (`design-code.md#Components/Short link list`)
- "Page loading is the text "Loading…" in the page body, with no spinner or skeleton until lists are real." (`design-code.md#States`)
- "Empty: text that says what is missing and, where there is one, a `src/ui/` action; no image assets" (`design-code.md#States`)
- "Error banners are `role="alert"`"; "the retry button sits below it at its own width." (`design-code.md#Components/Banner`)
- "the focus-keeping pending retry ...: `aria-disabled="true"` and no native `disabled`" (`design-code.md#States`)
- "`:focus-visible` shows a `--border-width-strong` outline ... on every interactive element" (`design-code.md#States`)
- "a fixed bottom tab bar of 2 to 4 columns, never more than 4"; "The items share the width equally"; "It has a divider and the current marker on its top edge." (`design-code.md#Components/Rail and phone tab bar`)
- "items are `--rail-item-height` high, the icon (`--icon-size-rail`, muted) above a `--text-small` label, centred, hyphens auto" (`design-code.md#Components/Rail and phone tab bar`)
- "a view change focuses the new view's heading unless a rule names another target"; "When the pressed control disappears, focus moves to a named target, never to `<body>`" (`design-code.md#Accessibility`)
- "Never below `--text-small`. ... student content is never small." and "Labels are 600 at base size. Headings use `text-wrap: balance`" (`design-code.md#Type`). Row text is `--text-base`; only the badge is small.
- "Space by role: `--space-adjacent` inside a thing, `--space-inline` between siblings on a line, `--space-group` inside a group" (`design-code.md#Space and shape`)
- "At 360 every page fits without horizontal scroll"; "layouts absorb it with wrapping ..., not by truncating." (`design-code.md#Layout and screens`)
- "UI copy is neutral, sentence case, second person, no apologies"; "Always write ё"; "Russian rail labels are short words chosen for the rail"; "text wraps and is never truncated". (`design-code.md#Copy and languages`)
- "`…` for the ellipsis («Загрузка…»)" (`design-code.md#Copy and languages`)
- "Dates/times: use `Intl.DateTimeFormat` not hardcoded formats" (`checklist.md#Locale & i18n`)
- "Tokens only. Reuse an existing token first"; pages "import no CSS and set no `className`: they use `src/ui/` components." (`project-rules.md#Resolved conflicts`, `#Base rules`)
- "Is there one clearly primary element per screen, and does it read first?" (`visual-criteria.md#1. Hierarchy`)

### Shot list (desktop 1280x800, en)

1. Full `/student/homework`: rows for all four statuses, one overdue, one without a due date, one untitled, one long title. The page's main state, with Homework current in the rail.
2. Full `/student/homework`, empty. A whole-page state.
3. Full `/student/homework`, load error with "Try again": the h1, banner, button and rail together. A whole-page state.
4. Crop: the student rail on `/student` after, Home current. The new item at rest.
5. "Before" crop of the student rail on `main`. To compare with 4.

Not shot: loading (one existing text line).
