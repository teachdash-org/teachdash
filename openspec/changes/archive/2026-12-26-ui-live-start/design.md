# Design

## Context

See proposal.md. Paths are relative to `frontend/src/`.

- `api/liveSessions.ts` has `getLiveSession` and `endLiveSession` only. The `LiveSession` shape also fits the answers of start and current.
- `api/lessonAccess.ts` already has `listLessonStudents` (`{id, name, open}` in name order) and `openLesson`.
- `LessonPage` is keyed by `courseId/lessonId`. Its head row (`pageReady`) is repeated unseen by `UnseenActions`; `showGone` gives the not-found state; `leaveItem` asks "Discard changes?" only with unsaved changes, and "Discard" only runs the proceed it was given.
- `useSubmit` skips only the error handling after unmount; code inside its request still runs.
- `pages/usePolling.ts` reads every 3 s, first after 3 s, never two at once, not while hidden, at once on return; no focus check. Users: `ImportsPage`, `ImportPage`.
- Backend (checked in code): a start answers 404 (course, lesson or any unassigned student), then 409 `LIVE_SESSION_ACTIVE` (no id), then 409 `LESSON_NOT_OPEN` (no list); at most 30 students; `current` answers 200 or 204.

## Goals / Non-Goals

**Goals:** start a live lesson from the lesson page, and lead back to a running one.

**Non-Goals:** see proposal "Out of scope". No Flyway migration, no new dependency, no new or changed token, radius, shadow or icon. Same origin only (constitution §10). The frontend logs nothing, so no student name reaches a log; the backend checks access (constitution §3, §5, §8).

## Decisions

### Components

| Piece | What it does |
|---|---|
| `api/liveSessions.ts` | `startLiveSession(courseId, lessonId, studentIds): Promise<LiveSession>` (POST) and `getCurrentLiveSession(signal?): Promise<LiveSession \| null>` (204 is null, with no `.json()`). Both use the shape check of `getLiveSession`, so a body of another shape throws. |
| `pages/StartLiveDialog.tsx` | `{courseId, lessonId, courseHref, opener, fallbackFocus, onCancel, onGone}`. The list load (newest load wins, as `AllStudentsDialog`), the ticks, opening access, the start and its errors. It navigates to `/teacher/live/<id>` itself, only while still mounted. In `pages/` because it calls the API and sets no class. |
| `ui/StudentPickList` | `{label, students: {id, name, open, checked, disabled}[], busy, openingId?, hint?, error?, onToggle(id, checked), onOpen(id, button), checkboxRef(id, element)}`. A fieldset with a legend, the hint, a `ul` of at most 30dvh that scrolls, the error under it. A row: `Choice`, for a closed student `StatusBadge` and a secondary `Button`; the checkbox is described by the badge. `busy` (a start is pending) disables everything; `openingId` makes that button busy and disables the other row buttons only. Rows are keyed by student id. The name wraps anywhere (`Choice` alone does not). |
| `ui/LiveSessionBanner` | `{children?: string, link?: {to, label}, ref?: Ref<HTMLDivElement>}` (the ref is on its outer element). It only shows: a `StatusMessage tone="neutral"` that is always rendered, with the text and a `TextLink`, in the page gutters and the content's width, with a margin only when filled. |
| `pages/usePolling.ts` | A third argument `{intervalMs = 3000, now = false}`. With `now` it reads at mount when the tab is visible and on the window's `focus`. The `running` guard already stops focus and visibility doubling. The defaults change nothing for the two users. |
| `pages/CoursesPage.tsx` | Holds the current session and calls the poll hook after the list load's effect (P17), with `intervalMs: 15000, now: true`. Its `read` has its own `AbortController` with a 10 s timer and a mounted check; it catches every failure and keeps what is shown (the client has already handled a 401 or 403). Before a 204 clears the session it checks whether focus is inside the banner, and then focuses `main h1`, as the list's retry does. `LiveSessionBanner` stands between `PageHeader` and `PageContent`. |
| `pages/LessonPage.tsx` | The head button last in the row and in `UnseenActions`; a `startingLive` state that joins `closeDialogs` and `anyDialog`; `onGone` is `showGone`; `fallbackFocus` is the `h1`. |

### The head button and unsaved work

- The press is ignored under the same conditions as "Select" (a move lock, a busy item other than a save).
- It goes through `leaveItem`. The proceed opens the dialog, and first drops unsaved work as `openPickerDiscarding` does: a new item's draft by removing `?item`, a saved item's typed values by `dropDraft` and its typed exercise settings by `dropSettings()` (web-content-items R33). With nothing unsaved it drops nothing.
- The press stays allowed while the item's "Save" runs. Dropping the draft then counts that save as left: a 200 updates the row and the editor follows it, a failure shows nothing. While the typed exercise settings are being saved the press is ignored (a busy item other than a save).

### State and races of the dialog

- The list is `loading`, `failed` or `ready`. Only the newest load writes; unmount makes every load stale.
- Ticks are a set of ids. First load: all open students when at most 30 are open, else none. Every later read: the ticked ids that are still listed and open. After an opening that succeeded, the opened id is added when it is listed and open and fewer than 30 are ticked. A retry after a failed re-read is a later read.
- A re-read sets no `loading`: rows stay mounted, so focus and scroll stay. It has its own `AbortController` with a 10 s timer (`listLessonStudents` takes a `signal`); an abort is a failure.
- A retry after a failed re-read shows `live.start.changed` again when that re-read followed a failed start, and no banner when it followed an opening. A re-read, or its retry, that answers an empty list shows the no-students state and no banner.
- One request at a time: a start and an opening exclude each other. The opening is pending until its re-read has answered, so the checkbox is enabled when focus goes to it. A start is pending until its failure is dealt with, the re-read or the `current` read included.
- `Dialog busy` is true for both, which stops Escape and the close button.
- Start: 201 navigates if mounted. 404 and 409 `LESSON_NOT_OPEN` re-read, then show `live.start.changed`; a 404 of the re-read calls `onGone`; another failure of it, the 10 s abort included, is `failed`. 409 `LIVE_SESSION_ACTIVE` reads `current` once, aborted after 10 s: a session gives the banner with the link, null or a failure gives the banner alone. Anything else: `errorMessage`. The codes are branched on `ApiError.code`; no `errors.*` text is added.
- Opening: 204 re-reads; 404 re-reads and shows `live.start.changed`, or `onGone` when the re-read is 404; anything else is the banner.
- The banner above the foot is cleared at each submit and each opening press.
- The field error is cleared as soon as a student is ticked, by hand or by an opening, and at each submit.
- The start `POST` and the access `PUT` have no time limit.

### Focus

| Moment | Focus |
|---|---|
| Open | "Cancel" |
| The list arrives | stays |
| A retry of the list succeeds | "Cancel" |
| "Open the lesson" answers 204 | that row's checkbox, unless the person moved to another control |
| The same, the checkbox then disabled or absent | "Cancel", unless the person moved |
| "Open the lesson" answers 404 and the re-read 200 | the pressed button when the student is still listed as closed, else "Cancel", unless the person moved |
| "Open the lesson" fails | that button |
| A failed start (404, 409, other) with the submit still there | the submit, unless the person moved |
| A re-read fails | "Try again" |
| A re-read answers an empty list | "Cancel" |
| Nothing ticked | the first enabled checkbox, else the first "Open the lesson" |
| Close | the head button, else the `h1` |
| Not found from the dialog | the `h1` |
| Success | the live page's `h1` |
| `/teacher`: the banner goes while its link has focus | the `h1` |

`useRefocusAfterError` takes the dialog's own banner text too, not only the error of `useSubmit`.

### Polling

- One read at a time; the next timer starts when a read settles (answer, failure or abort).
- 200 sets the session, 204 clears it. A 401 or 403 is handled as on any request (`api/client.ts`: login page, role check); every other failure changes nothing.
- An unchanged session renders the same DOM, so the status region does not announce it again.

### Design code, "Outline head"

The first sentence of the "Outline head" line in `.agents/design/design-code.md` ("Builder") lists only "Rename" and "Preview". This change does not edit that file; the PR block "Decisions to check" proposes this exact replacement of that sentence:

> Outline head: the lesson title (`--text-title`, the page title of the builder; on phones it is in the title bar) and the quiet buttons "Rename" and "Preview" (icon + word), "Select" (word only), "Import from a file" and "Start live lesson" (icon + word), which wrap to more lines when they do not fit.

### Alternatives rejected

- A separate `useCurrentLiveSession` with its own timer: a second copy of the visibility logic.
- Navigating after a 201 although the page was left: it moves a person who has left and skips the leave guard.
- A banner inside `PageContent`: a second empty status region there adds a 20 px gap.
- Space reserved for the banner: it is usually absent.
- Allowing 31 ticks and refusing at submit: an error where a constraint does.

## Tests

- Vitest: `pages/StartLiveDialog.test.tsx` through `App` on the lesson page (R1-S1 to S29, S32, S33; fake timers for the 10 s aborts), `pages/CoursesPageLive.test.tsx` with fake timers and a stubbed `document.hidden` (R15), cases added to the existing `pages/usePolling.test.tsx` (the options and the unchanged defaults; its tests stay unchanged), `api/liveSessions.test.ts` (the two functions).
- E2e, in `e2e/liveLesson.spec.ts`, first run on `main`: R1-S30 (360 px) and R1-S31 (start by keyboard on the real stack, then the banner on `/teacher`; focus moved with `.focus()`, not Tab). A fixture reads `current` after the test and ends the session, also after a failure. Both run on all 3 projects.
- "The empty region takes no space" (R15-S3) is checked in a real layout by the existing `e2e/statusRegions.spec.ts` (`web-client` R31-S9); Vitest checks that the region has no content.
- Existing tests to change: tasks.md, each entry by file and test.

## Risks / Trade-offs

- [The banner arrives after the first paint and pushes the table down, so a press can land on another row] -> the read at mount keeps the window short; "Delete" still asks.
- [The banner is up to 15 s stale] -> focus and a return to the tab read at once; the live page reads its own session.
- [The dialog does not follow changes made elsewhere while open] -> a start then answers 404 or 409 and the list is re-read.
- [The start `POST` and the access `PUT` have no timeout] -> as every form dialog: a request that never answers keeps the dialog pending until the page is left. The reads of a pending dialog are aborted after 10 s.
- [A visible `/teacher` tab keeps the login session alive] -> P15, the issue orders the poll.
- [Elsewhere than `/teacher` a teacher is not told of a session started after the page was left] -> the 409 message on the next start links to it.

## Open Questions

None.

## Migration Plan

Frontend only; deploy and roll back with the image. No data change.

## UI design

### Screens touched

- The teacher's lesson page: one more head button.
- New: the start dialog.
- `/teacher`: the banner of a running live lesson.

### Layout (desktop and 360 px)

```
dialog, 1280                               360
+ Start live lesson              [x] +     + Start live lesson      [x] +
| Students                           |     | Students                   |
| [v] Анна Петрова                   |     | [v] Анна Петрова           |
| [ ] Борис Ёлкин   (lock) Closed    |     | [ ] Борис Ёлкин            |
|                   [Open the lesson]|     |     (lock) Closed          |
| [v] Вера Щукина                    |     |     [Open the lesson]      |
|              [Cancel] [Start live] |     | (foot stacked)             |
+------------------------------------+     +----------------------------+

/teacher
| Courses                                            [Add course] |
| (i) A live lesson has been running since ... Go to the live lesson |
| table                                                           |
```

The dialog is `--dialog-width`, a centred form dialog; at 360 it is `100% - 2 * --space-group` wide and the foot is stacked. The head row of the lesson page wraps to one more line (estimated 2 rows become 3, at 360 px and in the outline column).

### States per screen

| State | Lesson head / dialog / `/teacher` |
|---|---|
| Head, page loading or load failed | the button unseen, keeping its place |
| Head, select mode, not-found, phone editor view | no button |
| Dialog loading | "Loading…" (muted), "Cancel", a disabled primary |
| Load failed | danger banner; "Try again" in the primary's place |
| No students | muted text and "Go to the course"; "Cancel" only |
| All closed | the list; the primary enabled |
| Over 30 | muted `--text-small` hint under the legend; at 30 ticked the unticked boxes dimmed |
| Nothing ticked | field error under the list, gone at the next tick |
| Opening | that button "Opening…"; the other row buttons, "Cancel", close and the primary disabled |
| Starting | all disabled, the primary "Starting…" at the same width |
| List changed, request error | danger banner above the foot |
| Already running | the same banner, its link on its own line under it |
| Success | the dialog is gone with the page: the live page |
| `/teacher`, no session or first read pending | nothing visible, no space |
| `/teacher`, session running | neutral banner |
| `/teacher`, failed read | what was shown before (401 and 403: as on any request) |

### Copy (i18n keys and text)

Missing keys only, added inside the `live` section; no key is moved.

| Key | en | ru |
|---|---|---|
| `live.start.action` (button, title, submit) | Start live lesson | Начать онлайн-урок |
| `live.start.starting` | Starting… | Запуск… |
| `live.start.cancel` | Cancel | Отмена |
| `live.start.openLesson` | Open the lesson | Открыть урок |
| `live.start.openLessonFor` | Open the lesson: {{name}} | Открыть урок: {{name}} |
| `live.start.opening` | Opening… | Открытие… |
| `live.start.noStudents` | No students are assigned to this course yet. | На этот курс пока не назначены ученики. |
| `live.start.loadFailed` | The students could not be loaded. | Не удалось загрузить учеников. |
| `live.start.choose` | Choose at least one student. | Выберите хотя бы одного ученика. |
| `live.start.limit` | You can choose up to 30 students. | Можно выбрать не больше 30 учеников. |
| `live.start.changed` | The list of students has changed. Check your choice and start again. | Список учеников изменился. Проверьте выбор и начните снова. |
| `live.start.active` | A live lesson is already running. | Онлайн-урок уже идёт. |
| `live.toCurrent` | Go to the live lesson | Перейти к онлайн-уроку |
| `live.banner` | A live lesson has been running since {{time}}. | Идёт онлайн-урок, начало: {{time}}. |

In `ru`, U+00A0 follows a one-letter word («к онлайн-уроку», «и начните») and joins a number with its unit («30 учеников»). Reused: `courseStudents.title` (the legend), `lessonAccess.state.closed`, `parts.toCourse`, `ui.loading`, `ui.tryAgain`, `ui.closeDialog`; other request errors use `errorMessage`. `{{time}}` is `Intl.DateTimeFormat(language, {dateStyle: 'long', timeStyle: 'short'})` in the browser's zone, as on the live page. `live.start.starting` and `live.start.opening` join `BUSY_KEYS`.

### A11y (focus order, keyboard, aria)

- The head button is the last tab stop of the head row, a native button.
- Dialog order: close, then per row the checkbox and, when closed, "Open the lesson", then "Cancel", then the primary. First focus "Cancel". Focus rules: "Focus" above.
- The list is a fieldset named "Students"; a row's label and checkbox are one hit target; a closed checkbox is described by its badge; the row button is named with the student.
- Errors are alerts; the banner of `/teacher` is a polite status region that is always in the page; it moves no focus, except to the `h1` when its focused link goes, and an unchanged answer changes no text.
- A closed state is an icon and a word, never colour alone.

### Components and tokens

Reused: `Dialog`, `DialogActions`, `useSubmit`, `useRefocusAfterError`, `Button`, `Choice`, `StatusBadge`, `StatusMessage`, `Text`, `TextLink`, `FieldError`. New: `pages/StartLiveDialog`, `ui/StudentPickList`, `ui/LiveSessionBanner` (CSS with existing tokens only). New tokens, radius, shadow, icon: none (`play` exists). `fullWidth` is not used.

### Visual plan

- **Lesson head:** the primary stays the `h1` and the editor; "Start live lesson" is one more quiet button (`play`), last, wrapping; the same label and icon in `UnseenActions`.
- **Dialog, list:** title `--text-large`; legend "Students" (600); rows `Choice` (name) with, when closed, the badge "Closed" and a secondary "Open the lesson" at the row end, wrapping under the name; dividers `--color-divider`; the list at most 30dvh, scrolls, with inner padding that keeps focus rings unclipped; foot "Cancel", primary "Start live lesson".
- **Loading:** "Loading…" (muted), "Cancel" and a disabled primary. **Load failed:** danger banner; "Try again" takes the primary's place.
- **No students:** muted text and the "Go to the course" link; "Cancel" only. **All closed:** the list; the primary enabled.
- **Over 30:** muted `--text-small` limit hint under the legend; at 30 the unticked boxes dimmed.
- **Nothing ticked:** `FieldError` under the list. **Opening:** that button "Opening…", the other row buttons, "Cancel", close and primary disabled.
- **Starting:** all disabled, primary "Starting…" at the same width.
- **Changed, already running, request error:** danger banner above the foot; "already running" has its link under the banner.
- **`/teacher` banner:** neutral banner, info icon, text then `TextLink`, in the content column under the header, above statuses and table; `--space-block` below; nothing rendered visibly on 204.
- **360 px:** dialog `100% - 2 * --space-group`; foot stacked; banner text and link wrap.

### Live-check items

Teacher account; lesson page `/teacher/courses/<c>/lessons/<l>` and `/teacher`.

- `en`, `ru`, 360 px and 1280: the head wraps to about 3 rows, no jump from loading to ready (phone and locale not shot).
- `ru`, 360 px: the dialog with 30+ long Cyrillic names, closed rows wrap, the list scrolls, the foot is reachable (phone).
- `ru`, 1280: the dialog foot and the banner wrap cleanly (locale).
- Keyboard: Tab through the rows, open a closed lesson, Escape returns to the head button (focus not visible in shots).
- Unsaved item text, start: the discard question; after discard and cancel the text is gone (flow).
- Start, then browser Back before the answer (slow network): no jump (timing).
- A session running in another tab: the 409 link (two tabs).
- `/teacher`: the banner appears within 15 s and at window focus, goes after the end; no requests while hidden (network tab).
- Screen reader: the banner is heard once, not on every poll (assistive technology).

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- `design-code.md#Direction`: "A calm working tool"; accent "used rarely, for actions and place, never for status"; "Status is never colour alone: success, neutral and danger always carry an icon and a word"; "No dead space".
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Primary: accent fill, on-accent text; one primary per group. Secondary: surface fill, control border. Quiet: transparent"; "Create and page-level quiet actions are icon + word in text colour".
- `design-code.md#Buttons, icons and tooltips/Tooltips and icon-only buttons`: at 360 px only close, chevrons, back, pager, play, pause, menu and Remove are icon-only; "Other buttons show their label."
- `design-code.md#Components/Badge`: "Icon (`--icon-size-small`) + word, `--text-small`, weight 600 ... no wrapping."
- `design-code.md#Components/Banner`: "Error banners are `role="alert"`; success and neutral banners are `role="status"`." "A banner fills its column or container".
- `design-code.md#Components/Dialog`: "The safe choice comes first"; "First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields"; "a load error's "Try again" takes the primary's place in the foot"; "Form dialogs stay centred, their errors above the footer."
- `design-code.md#States`: a loading button is disabled with the progressive label, `aria-busy="true"`, "its width does not change"; "Page loading is the text "Loading…""; "A list of unknown height reserves no space"; "Empty: text that says what is missing and, where there is one, a `src/ui/` action"; a field error is an alert icon and a message in danger text at `--text-small`, `aria-describedby`; "A form-level error is a banner"; disabled is `--opacity-disabled` and native `disabled`.
- `design-code.md#Space and shape`: space by role; "Parents lay children out with `gap`"; "Shadow only on overlays"; "Buttons never touch fields, cards or each other".
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; Russian is absorbed "with wrapping ..., not by truncating."
- `design-code.md#Accessibility`: "A pending request keeps the dialog open"; "A dialog that closes returns focus to the element that opened it"; "After a form request ends ... focus returns to the control that had it ..., else to the submit button"; "nothing is restored when the person moved focus to another control"; "When the pressed control disappears, focus moves to a named target, never to `<body>`".
- `design-code.md#Copy and languages`: formal «вы»; "action buttons are verbs in the infinitive"; "A busy label on a button is a noun"; "A name stays in the base case through a colon form"; a non-breaking space after a one-letter word; always ё; no «пожалуйста».
- `project-rules.md#Base rules`: pages "import no CSS and set no `className`: they use `src/ui/` components"; C3 tokens only; C10 neutral, second person, no apologies; C14 "Empty states are text plus a `src/ui/` action"; C16 no new icon set.
- `frontend-design-copy.md#Writing in the interface`: "An action keeps the same name through the whole flow".
- `critique-rubric.md#5. Error prevention`: "constraints that prevent invalid input"; "sensible defaults"; "work kept when something fails".
- `checklist.md#Forms`: "label + control share single hit target"; "Submit button stays enabled until request starts"; "Warn before navigation with unsaved changes". `#Locale & i18n`: dates through `Intl.DateTimeFormat`. `#Content Handling`: "very long inputs".
- `accessibility.md#Live regions`: "announce dynamic content changes without moving focus."
- Code rule, `ui/StatusMessage.tsx`: a neutral message "is announced only if its status region was in the page before it: render the element always".

### Shot list

Desktop 1280x800, `en`. States are forced with stubbed answers.

Full screens:

1. The lesson page with the new head button (the main change).
2. The start dialog: open ticked and closed students, one long Cyrillic name.
3. `/teacher` with the banner above the table.

Before crops (the look changes): B1 the lesson head; B2 the `/teacher` header and table top.

Dialog crops, one per distinct look:

4. Loading.
5. The list load failed, with "Try again".
6. No students, with the course link.
7. All closed.
8. More than 30, 30 ticked: the hint and disabled boxes.
9. Nothing ticked: the field error.
10. One row "Opening…".
11. "Starting…".
12. The list-changed banner.
13. The already-running banner with the link.
14. The request error banner (covers a failed start and a failed opening: the same look).

The banner has one visible look (shot 3); its absent state is today's page. More than the default 3-5 crops: the PR 1 critic flagged missing state crops.
