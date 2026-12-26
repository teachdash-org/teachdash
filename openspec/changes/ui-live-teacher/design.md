# Design

## Context

See proposal.md. Paths are relative to `frontend/src/`.

- `useLiveStream` (`api/useLiveStream.ts`) owns the stream: retries, the session read after the browser gives up, `lost` after 8 s, keep-alive. It returns `status` and `announcement` and renders nothing. Its "Rules for the pages" (archived design of `ui-live-stream-client`) apply.
- The hook tells no cause for `ended`, calls the `ended` handler only for the server's event, and a null url resets it to `connecting`.
- `GET /api/teacher/live-sessions/{id}` answers 200 `{id, courseId, lessonId, startedAt, endedAt, participants: [{studentId, name}]}` (names in order), also after the end; 404 for an unknown, foreign or deleted one. It carries no lesson title. `POST .../end` answers 204, also when already ended, and 404.
- The first `state` carries `presence.participants: [{studentId, connected}]` with no names; `presence-changed` comes on changes only.
- The preview's render of a lesson is a local function of `LessonPreviewPage`; its loader is `useLessonPreview(courseId, lessonId)`.

## Goals / Non-Goals

**Goals:** a teacher page with one stream and one live region that #506 and #507 extend with props and handlers.

**Non-Goals:** see proposal "Out of scope". No Flyway migration, no new dependency, no new or changed token. Same origin only (constitution §10). The frontend logs nothing, and names are not written to logs; the backend checks access to the session (constitution §3, §5, §8).

## Decisions

### Components

| Piece | What it does |
|---|---|
| `pages/LiveTeacherPage.tsx` | Route page, keyed by `sessionId`. Session read and its states, the stream, marks, the end dialog, focus. One `HomeworkLayout` tree for every state. |
| `ui/LiveParticipants.tsx` | The panel: a `<section tabIndex={0}>` named by its `h2` (`courseStudents.title`), with one row per participant and its badge, or the empty text. Every row keeps the size of the widest badge ("Not connected") as a hidden, textless box under the mark, so no row changes its height when a mark arrives or changes. It is the element that scrolls in the side panel, so the arrow keys scroll it. Beside the text (main width from 59rem) it reaches the window's edges, so there its focus ring is inset, as `TranslatePanel.module.css` does for a panel at the window's edge: `.panel:focus-visible { outline-offset: calc(-1 * var(--border-width-strong)); }` inside `@container main (min-width: 59rem)` in its CSS module. Under the text it keeps the usual ring, which stays off the names. |
| `ui/LiveHead.tsx` | The head of the page under the `h1`, as `HomeworkHead` is for the homework page: the notices, the "Started" and "Connected" lines (gap `--space-adjacent`), the End button `--space-block` below them, and `--space-section` under all of it, so the button never touches the local-only line. A banner has `--space-block` under it; an empty status region takes no space. Existing tokens only. Rendered in every state. While running and before the first `state`, the "Connected" line's height is kept by an empty box hidden from screen readers. The lines use tabular figures. |
| `pages/LessonParts.tsx` | `renderPart` moved out of the preview: `{parts, lang, headingRef, onRetryPart}`. Each part keeps its loading, failed and empty text; hidden items are filtered here. In `pages/` because it sets no class (pages set none). |
| `api/liveSessions.ts` | Only what this PR uses: `getLiveSession(id, signal?)` with a shape check, and `endLiveSession(id)` (204, no `.json()`). |
| `pages/useLessonPreview.ts` | Accepts a null course id and then loads nothing, so the page can call it before and without a session. |
| `ui/StateList.tsx` | An opt-out of its own bounded scroll box and tab stop, used only by `LiveParticipants`; `AllStudentsDialog` is unchanged. Rows of such a list end flush with their dividers and have no `content-visibility`, whose paint containment lets a row paint over the holder's inset focus ring. |
| `pages/CloseAllLessonsDialog.tsx` | `ConfirmCloseDialog` passes an optional `fallbackFocus` to `Dialog`. |
| `App.tsx` | Static `<Route path="/teacher/live/:sessionId">` inside `AppFrame`, `RequireRole role="TEACHER"`. |

### State

- The page holds the session read (`loading`, `failed`, `notFound`, data) and `endedByPage`, set by an `endedAt` in a read and by an own end. `ended = endedByPage || status === 'ended'`. A status of `ended` is latched into the flag, so a later null url cannot flip the page back.
- The stream url is `teacher/live-sessions/<id>/events` only while the session is read and `endedByPage` is false, else null; `sessionUrl` is `teacher/live-sessions/<id>`.
- The lesson is read only for a session that was active on load. Its ids stay set after the end, so the title stays known. An ended session on load reads no lesson and the heading is "Live lesson".
- Marks are `Map<studentId, boolean>` or null (no `state` yet). A `state` replaces the map; `presence-changed` updates only an id that is in it. The list shown is the session's participants, limited to the ids of the map once there is one. So a participant missing from a later `state` leaves the list and returns with a later one.
- A `state` whose `sessionId` differs from the read one: no marks are applied and the session is read again. Its answer is handled as the first read's (404: not found; `endedAt`: ended); any other failure changes nothing on screen.
- No `onRestored` work: the new `state` is the re-read (S3).

### Ending

- The dialog is rendered only while open and the session is running, so an end from elsewhere (or a second read answered 404) removes it. After an end, a late answer of its request changes nothing. After a second read's 404 it would still add the ended notice and move focus to the `h1`: accepted, because the backend always sends the session of the url, so there is no such second read.
- `onConfirm` sends the `POST`; 204 and `ApiError` 404 set `endedByPage`; anything else rejects, which is the dialog's error banner.
- Focus: a layout effect on the change to `ended`. After an own end, or when the focused element was removed (focus is then on `<body>`), it focuses the `h1`; else it does nothing. The dialog gets the `h1` as `fallbackFocus`.
- A session retry that answers 404 (or with `endedAt`) removes "Try again": focus goes to the `h1`, unless the person moved it. The same for a second read (foreign `sessionId`) that answers 404 and removes the focused element.

### Regions

- One `StatusMessage tone="neutral"` in the head, after the `h1`, rendered in every state at the same place in the tree: it holds `live.ended` when ended, else `announcement` while `status === 'lost'`, else nothing.
- One `LiveStatus` beside it: `announcement`, or `''` while lost or ended. So each text stands in one region (hook page rule, O4).
- Errors (session read, not found) are `role="alert"` through `ErrorWithRetry` and `StatusMessage tone="danger"`. Items keep their own regions, which speak only after the teacher's own presses.

### Alternatives rejected

- `GET .../presence` on load and restore: a second source that can overwrite a newer event (S2).
- Participants above the lesson: 30 students push the lesson far down on a phone.
- `LessonParts` with the slots of #506 and #507 now: untested props that guess their shape (constitution §7).
- `TranslateProvider` on this page: it sends selected text to the backend and is not asked for.
- A separate component tree for loading, running and ended: the `h1` would be remounted, losing the frame's focus on navigation.

## How #505, #506, #507 extend this

- #505 (student live page, own route): reuses `api/liveSessions.ts` (adds the student reads), the `live.*` strings section and the hook's page rules. Nothing in the teacher page changes.
- #506 (answers): adds an `answer-saved` handler to the page's one `useLiveStream` call, an optional `itemExtra(item, part)` to `LessonParts` for the counters, and an optional detail line and button per row of `LiveParticipants`. Its announcements need their own decision on the region.
- #507 (follow): adds optional `partExtra(part)` and `current` to `LessonParts`, reads `partId` and `itemId` from `state` and adds a `state-changed` handler.

## Risks / Trade-offs

- [A participant removed or closed out during the session stays in the list, maybe marked connected] -> known limit (S4): no event comes; the next `state` (reconnect, return to the tab after 60 s, reload) removes the row.
- [A sixth stream of one user answers 429] -> it shows as a lost connection; retries go on and the page recovers when another tab closes.
- [A dead connection (NAT or proxy drop) raises no error] -> as in the archived design of `ui-live-stream-client` "Known limit": old marks until a return to the tab or `online`.
- [The lesson content and title are read once] -> an edit made during the session shows after a reload.
- [Until PR 2 the page is reachable by url only] -> accepted (S1).

## Migration Plan

Frontend only; deploy and roll back with the image. No data change.

## PR 2 (`ui-live-start`)

Not built here. #504 stays open until it is merged; the main agent reopens the issue after PR 1's merge.

Scope: the lesson page button, the start dialog (R1) and the `/teacher` banner (R15), with `startLiveSession` and the current-session read. Decided already (S17): a start answered 404 re-reads the list, and is not found only if that answers 404 too; at most 30 students ticked; a "Closed" badge; the running session is reached from the lesson page by the 409 message; the banner is its own requirement R15. The e2e start through the API becomes the button (S16).

Existing tests at risk, from reading the code (the research report is not in git). `~` is an approximate line; paths are under `frontend/`.

(a) The button in the lesson page head (`LessonPage.tsx` ~3704-3787: Rename, Preview, Select, Import).

- Certain: `src/pages/LessonPage.test.tsx` ~5839 R21-S1 (exact head children), ~5873 R21-S2 (~5939 `textContent`).
- Certain: `e2e/lessonMarks.spec.ts` ~1560-1640 tab walk (3 widths), ~1686 R20-S25 (exactly 2 buttons in the head row); `e2e/partsPhone.spec.ts` ~165-187 (exact Russian tab list); `e2e/lessonPreview.spec.ts` ~603 R21-S3 (tab order to the skip link).
- By position: `LessonPage.test.tsx` ~5945 R21-S3 (skip link = Import + 1); `e2e/items.spec.ts` ~8985 and `e2e/itemDraft.spec.ts` ~210 (Tab from Rename); `src/pages/LessonPageImport.test.tsx` ~128-150 (only between Select and Import).
- May: `UnseenActions` (~3779) needs the button too, or the head height jumps (`e2e/homeworkSelect.spec.ts` ~160-240 R1-S13 and its `labels` list, `e2e/lessonPreview.spec.ts` ~878 R21-S2); wrap at 360 px and in `ru` (`lessonPreview.spec.ts` ~537-549, ~776, ~825 R21-S10, `lessonMarks` R20-S25, `e2e/russianFit.spec.ts` ~455-850, ~1350-1380).
- Select mode must hide the button (`web-homework` R1). Its requests start when the dialog opens, never on a poll or on the lesson page's load.

(b) The poll on `/teacher`: stubs need `teacher/live-sessions/current` answering 204.

- `src/frame.test.tsx` ~82, `src/moreMenu.test.tsx` ~130 (R47-S4 ~338), `src/languageSwitch.test.tsx` ~88 (~117, ~157), `src/auth/sessionEnded.test.tsx` ~64 (R6-S1..S4 ~106-160; ~177-560 not checked), `src/pages/PracticePage.test.tsx` ~94 (~133), `src/App.test.tsx` ~540 (401 fallback).
- Certain: `src/App.test.tsx` ~239-257 R31-S4 (`toHaveBeenCalledTimes(3)`); ~317 answers `{items:[],total:0}`, so the client must check the shape.
- Safe if the banner renders nothing on 204 and on errors: `CoursesPage.test.tsx` ~94, `CoursePage.test.tsx` ~100, `ruPages.test.tsx` ~163, `TeacherHomeworkReviewPage.test.tsx` ~181, `ForgotPasswordPage.test.tsx` ~70.
- May: `CopyLesson.test.tsx` ~1005-1034 (counts calls), `e2e/statusRegions.spec.ts` ~7-37, ~81 (the empty wrapper takes no space), `e2e/errorBanner.spec.ts` ~113, `e2e/courses.spec.ts` ~301.
- The client must not call `.json()` on 204.

Specs that need MODIFIED deltas then: the head (`web-content-items` R21, `web-homework` R1, `web-import` R1-S1, `web-content-structure` R20, R9-S15 and ~1485-1487) and `/teacher` (`web-content-structure` R1).

## UI design

### Screens touched

- New: the teacher's live page, `/teacher/live/:sessionId`.
- The lesson preview page: its render moves to `LessonParts`; no visible change.

### Layout (desktop and 360 px)

```
1280                                                   360
| rail | Back: <lesson>                |          |    | < <course>            |
|      | <Lesson title>      (h1)      | Students |    |   <Lesson title>      |
|      | Started: ...                  | name  [v]|    | Started: ...          |
|      | Connected: 1 of 2             | name  [o]|    | Connected: 1 of 2     |
|      | [End live lesson]             |          |    | [End live lesson]     |
|      | Students do not see ...       |          |    | Students do not ...   |
|      | <part heading>                |          |    | <parts>               |
|      | <items>                       |          |    | ---------------       |
|      |                               |          |    | Students              |
|      |                               |          |    | name              [v] |
```

`HomeworkLayout`: the panel (24rem at 1280) sits beside the text from a main width of 59rem and moves below it under 59rem. Head order, at every width: back link (under 64rem the title bar with a back button, the course as parent line), `h1`, then `LiveHead`: `FrameBanner` and the status regions, the muted lines, the secondary button at its own width. Then, in the text column, the local-only line and the parts. No notice stands above the `h1` or the title bar. While the lesson title is unknown, the back link and the back button's target read `parts.pageTitleFallback`, as in the preview.

### States per screen

| State | Head | Text column | Panel |
|---|---|---|---|
| Loading | `h1` "Live lesson" | "Loading…" | none |
| Session read failed | `h1` "Live lesson" | `ErrorWithRetry` (secondary) | none |
| Not found | `h1` "Live lesson" | danger banner, "Go to courses" | none |
| Running, no `state` yet | title, started, an empty line kept for the count, button | local-only line (with parts only), parts | names, no marks, the marks' room kept |
| Running | plus "Connected: n of m" | same | names with badges |
| No participants | "Connected: 0 of 0" | same | `live.noStudents` |
| Lesson loading / failed / not found / no parts | `h1` "Live lesson" until the title is known | "Loading…" / the preview's error with retry / `parts.lessonNotFound` / `studentLesson.empty`; no local-only line in any of the four | as above |
| Part loading / failed | unchanged | the part's own text, as in the preview | unchanged |
| Lost | neutral banner under the `h1` | unchanged, nothing disabled | last marks |
| Restored | banner gone, hidden announcement | unchanged | the new `state`'s |
| Ending (dialog) | unchanged | unchanged | unchanged; dialog controls disabled, "Ending…" |
| End failed | unchanged | unchanged | unchanged; error banner in the dialog |
| Ended | `h1`, neutral notice, started | "Go to the lesson" | none |

Ended and not found have no back link or back button: their own link is the way out.

### Copy (i18n keys and text)

New section `live`, appended at the end of `en.json` and `ru.json`; no key is moved.

| Key | en | ru |
|---|---|---|
| `live.title` | Live lesson | Онлайн-урок |
| `live.started` | Started: {{time}} | Начало: {{time}} |
| `live.connectedCount` | Connected: {{connected}} of {{count}} | В сети: {{connected}} из {{count}} |
| `live.connected` | Connected | В сети |
| `live.notConnected` | Not connected | Не в сети |
| `live.noStudents` | No students in this live lesson. | В этом онлайн-уроке нет учеников. |
| `live.localOnly` | Students do not see what you enter here. | Ученики не видят то, что вы вводите здесь. |
| `live.loadFailed` | The live lesson could not be loaded. | Не удалось загрузить онлайн-урок. |
| `live.notFound` | This live lesson could not be found. | Онлайн-урок не найден. |
| `live.ended` | The live lesson has ended. | Онлайн-урок завершён. |
| `live.toLesson` | Go to the lesson | Перейти к уроку |
| `live.end.action` | End live lesson | Завершить онлайн-урок |
| `live.end.title` | End the live lesson? | Завершить онлайн-урок? |
| `live.end.body` | Students will be disconnected. An ended live lesson cannot be resumed. | Ученики будут отключены. Завершённый онлайн-урок нельзя продолжить. |
| `live.end.keep` | Keep it running | Не завершать |
| `live.end.confirm` | End live lesson | Завершить онлайн-урок |
| `live.end.confirming` | Ending… | Завершение… |

In `ru` a one-letter word is followed by U+00A0 («в сети»). Reused: `ui.loading`, `ui.tryAgain`, `ui.closeDialog`, `liveStream.lost`, `liveStream.restored`, `lessonPreview.back`, `parts.pageTitleFallback`, `studentLesson.empty`, `studentLesson.partEmpty`, `items.loadFailed`, `parts.loadFailed`, `parts.lessonNotFound`, `lessons.toCourses`, `courseStudents.title`, `tree.course`. The time is `Intl.DateTimeFormat(language, {dateStyle: 'long', timeStyle: 'short'})` in the browser's zone.

### A11y (focus order, keyboard, aria)

- Order: back link, "End live lesson", lesson controls, the participants panel (one tab stop, named "Students", also when it is under the lesson; from 59rem the arrow keys scroll it). No new shortcut; every action is a native button or link.
- Focus: to the `h1` after an own end, and when an end removes the focused element; else not moved. After a session retry that ends in the running, ended or not-found state, or a successful lesson retry, to the `h1`, after a part retry to its heading, unless the person moved focus. Dialog: first focus "Keep it running", return to the opener. Lost and restored move no focus.
- Regions: see "Regions". Presence changes are not announced.
- A mark is an icon and a word, never colour alone. Lesson content carries the course's `lang`.

### Components and tokens

Reused: `HomeworkLayout`, `BackLink`, `TitleBar`, `FrameBanner`, `StatusMessage`, `LiveStatus`, `ErrorWithRetry`, `TextLink`, `Text`, `Button`, `ConfirmCloseDialog`, `StatusBadge` (connected: success with `right`; not connected: neutral with `clock`), `StateList`, `Section`, `LessonItemView`. New: `pages/LessonParts`, `ui/LiveHead`, `ui/LiveParticipants`. New tokens, radius, shadow, icon: none.

### Visual plan

Side panel at 1280: 24rem (`--side-panel-now`); lesson column `--reading-width`.

- **Running, 1280:** primary is the lesson title (`--text-title` h1) and the lesson; secondary the participants panel (h2 "Students", rows of name and badge); tertiary "Back: <lesson>" and the muted "Started:" and "Connected: n of m" lines.
- **Running, 360:** title bar (back, course as parent line, lesson), the same head stacked, the lesson, then the participants section with a divider. The End button is visible in the head, no menu. Names wrap (`overflow-wrap: anywhere`), the badge does not shrink; where a name and the widest badge do not fit on one line, the badge goes under the name, at the end side. Badges end flush with the row dividers.
- **Steady layout:** before the first `state` the count line and every row already have their height, so nothing moves when it arrives. The local-only line stands only above a lesson with parts.
- **Panel focus:** beside the text, the ring of the focused participants section is inset (`outline-offset: calc(-1 * var(--border-width-strong))`), so no side of it is cut; under the text it is the usual ring, so it does not lie on the names.
- **Loading:** h1 "Live lesson" (or the lesson title once known), "Loading…". The lesson loads on its own with its own "Loading…".
- **Errors:** session read: `ErrorWithRetry`; a part: the preview's own.
- **Lost:** neutral banner under the `h1`; badges keep the last values; nothing disabled. **Restored:** banner gone, hidden announcement only.
- **Ended:** h1, neutral banner, started line, "Go to the lesson" link. One column (`HomeworkLayout` without panel).
- **Not found:** h1 "Live lesson", danger banner, "Go to courses".
- **Empty:** no participants: muted `live.noStudents` in the panel; no parts: `studentLesson.empty`.
- **Dialog:** confirmation, anchored top: title, body in `--color-text`, "Keep it running" (secondary, first focus), "End live lesson" (danger, busy "Ending…"), error banner below.
- **Density:** as the courses page and the student's homework page.

### Live-check items

Teacher account, `/teacher/live/<id>`.

- `en` and `ru`, 360 px: a running page with 30 long Cyrillic names; no horizontal scroll; End visible; the lost notice under the title bar, not behind it (not shot: phone).
- 1280, 30 students, Safari too: Tab reaches the panel, its focus ring shows, the arrow keys scroll to the last name (needs a keyboard).
- `ru`, 1280: head lines and dialog buttons wrap cleanly (other locale).
- Width 1023/1024 and main 59rem: the panel moves below the text; a notice stays under the title (intermediate width).
- Backend restart, then a short drop: one notice and one restore, then none (needs a live stack).
- Two tabs, end in one: the other shows ended, no error (two tabs).
- Delete the lesson during the session (needs a second tab).
- A screen reader hears lost, restored and ended once each; keyboard through dialog and page.
- iOS Safari app switch: presence re-syncs.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- `design-code.md#Direction`: "A calm working tool"; "One accent ... used rarely, for actions and place, never for status"; "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- `design-code.md#Components/Lesson and homework (student)`: "It sits beside the text from a main width of `59rem` ... at `--side-panel-now` wide ... with a left divider and the page background; it is sticky and scrolls inside. Below `59rem` it moves below the text"; "The text column is `--reading-width`, centred in a white reading area, `--text-reading` on `--line-height-reading`".
- `design-code.md#Components/Banner`: "Error banners are `role="alert"`; success and neutral banners are `role="status"`." "A banner fills its column or container".
- `design-code.md#Components/Badge`: "Icon (`--icon-size-small`) + word, `--text-small`, weight 600 ... no wrapping. Tones: neutral, success, danger".
- `design-code.md#Components/Dialog`: "The safe choice comes first"; "First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields"; "A confirmation's top is anchored ... Its request error is a banner under the footer buttons"; "Form dialogs stay centred, their errors above the footer."
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Primary: accent fill ...; one primary per group"; "Danger: ... only for the destructive confirmation inside a dialog"; "Create and page-level quiet actions are icon + word in text colour". `design-code.md#Buttons, icons and tooltips/Tooltips and icon-only buttons`: at 360 only close, chevrons, back and the like are icon-only; "Other buttons show their label."
- `design-code.md#States`: "Loading (a request in flight): the button is disabled, its label becomes the progressive form ..., `aria-busy="true"`, and its width does not change"; "Page loading is the text "Loading…""; "Empty: text that says what is missing"; "Error: ... A form-level error is a banner."
- `design-code.md#Space and shape`: "Space by role ... Parents lay children out with `gap`"; "Buttons never touch fields, cards or each other"; "Shadow only on overlays".
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating."
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element"; "a view change focuses the new view's heading"; "Content blocks in a lesson carry the course's `lang`".
- `design-code.md#Components/Rail and phone tab bar`: "A role's item is current on its own routes only, each item with its own match, so at most one role item is current".
- `design-code.md#Copy and languages`: "formal «вы» in lower case"; "action buttons are verbs in the infinitive"; "A busy label on a button is a noun"; "A name stays in the base case through a colon form"; "In Russian copy a one-letter word is followed by a non-breaking space"; "No «пожалуйста»"; "Always write ё".
- `project-rules.md#Base rules`: "pages ... import no CSS and set no `className`: they use `src/ui/` components." C3 tokens only; C10 "neutral, in the second person, with no apologies"; C12 focus on error follows web-client R14, R17.
- `frontend-design-copy.md#Writing in the interface`: "An action keeps the same name through the whole flow".
- `checklist.md#Rules/Navigation & State`: "Destructive actions need a confirmation in a native `<dialog>`"; `#Rules/Forms`: "Checkboxes/radios: label + control share single hit target"; `#Rules/Locale & i18n`: "Dates/times: use `Intl.DateTimeFormat`"; `#Rules/Content Handling`: "User-generated content: anticipate short, average, and very long inputs".
- `accessibility.md#Live regions (4.1.3)`: "Use live regions to announce dynamic content changes without moving focus."
- Code rule, `ui/StatusMessage.tsx`: a neutral message "is announced only if its status region was in the page before it: render the element always".
- Code rule (archived `ui-live-stream-client` design, "Rules for the pages"): "`<StatusMessage tone="neutral">{status === 'lost' ? announcement : null}</StatusMessage>` + `<LiveStatus message={status === 'lost' ? '' : announcement} />`; neutral, not `alert`; no focus move."

### Shot list

Desktop 1280x800, `en` unless said. No "before": the page is new. The preview page must look unchanged after the extraction: no shot, existing tests cover it.

A transient state is made by holding or failing its request or by stubbing the stream.

1. Full: the running page, Cyrillic names, mixed presence (main screen).
2. Full: the ended state.
3. Full: the not-found state.
4. Crop: head and panel before the first `state`.
5. Crop: no participants, with a lesson without parts.
6. Crop: the failed session read with "Try again".
7. Crop: the lesson loading.
8. Crop: the lesson load failed, in the lesson area.
9. Crop: the lost notice under the title.
10. Crop: the end confirmation, open.
11. Crop: the confirmation busy ("Ending…").
12. Crop: the confirmation with an error.
13. Crop: the panel with a long Cyrillic name wrapping.
14. Crop: the focused panel with 30 names, scrolled part way.

## Tests

- Vitest: `pages/LiveTeacherPage.test.tsx` through `App` in a `MemoryRouter`, `FakeEventSource` from `test-eventsource.ts`, stubbed `fetch`, fake timers for 8 s and the retry waits. It also asserts that the participants section has `tabindex="0"` and the name "Students" (R2-S16).
- E2e (`e2e/liveLesson.spec.ts`, runs first on `main`): what needs the real stack or a real layout (R2-S16, R2-S17, R3-S14). It seeds with `seedStudent` (the page ends logged in as the student) and logs the teacher in in a second context. The order matters, because the student stream answers 404 with no session and the source then closes for good: first the teacher starts the session with `POST /api/teacher/live-sessions`; then the student page opens an `EventSource` on `/api/student/live-session/events` by `page.evaluate` and waits for its `state`; only then the teacher page is opened and read. One teacher per test, so the one-session limit cannot collide across projects. R2-S16 is two tests: the 360 px one runs on all 3 projects; the 30-student one stubs the session read and the events answer (one `state`) by `page.route`, sets the window to 1280x800, focuses and scrolls the panel by keyboard, and is skipped on the phone projects (`test.skip(isMobile, ...)` with the reason: mobile WebKit emulation moves no focus with Tab, and arrow scrolling there is unproven). R3-S14 moves focus with `.focus()`, not Tab, and runs on all 3 projects.
