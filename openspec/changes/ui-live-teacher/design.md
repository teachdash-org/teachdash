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
| `pages/LiveParticipants.tsx` | The panel: `h2` with `courseStudents.title`, one row per participant with its badge, or the empty text. |
| `pages/LessonParts.tsx` | `renderPart` moved out of the preview: `{parts, lang, headingRef, onRetryPart}`. Each part keeps its loading, failed and empty text; hidden items are filtered here. In `pages/` because it sets no class. |
| `api/liveSessions.ts` | Only what this PR uses: `getLiveSession(id, signal?)` with a shape check, and `endLiveSession(id)` (204, no `.json()`). |
| `pages/useLessonPreview.ts` | Accepts a null course id and then loads nothing, so the page can call it before and without a session. |
| `ui/StateList.tsx` | An opt-out of its own bounded scroll box (no max height, no own tab stop), for a panel that already scrolls. |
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

- The dialog is rendered only while open and not `ended`, so an end from elsewhere removes it, and a late answer of its request is dropped by `useSubmit`.
- `onConfirm` sends the `POST`; 204 and `ApiError` 404 set `endedByPage`; anything else rejects, which is the dialog's error banner.
- Focus: a layout effect on the change to `ended`. After an own end, or when the focused element was removed (focus is then on `<body>`), it focuses the `h1`; else it does nothing. The dialog gets the `h1` as `fallbackFocus`.

### Regions

- One `StatusMessage tone="neutral"` in the head, rendered in every state at the same place in the tree: it holds `live.ended` when ended, else `announcement` while `status === 'lost'`, else nothing.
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

`HomeworkLayout`: the panel (24rem at 1280) sits beside the text from a main width of 59rem and moves below it under 59rem. Head order: `FrameBanner`, status regions, back link (title bar with a back button under 64rem, the course as parent line), `h1`, the muted lines, the secondary button at its own width. Then the local-only line, then the parts.

### States per screen

| State | Head | Text column | Panel |
|---|---|---|---|
| Loading | `h1` "Live lesson" | "Loading…" | none |
| Session read failed | `h1` "Live lesson" | `ErrorWithRetry` (secondary) | none |
| Not found | `h1` "Live lesson" | danger banner, "Go to courses" | none |
| Running, no `state` yet | title, started, button | local-only line, parts | names, no marks |
| Running | plus "Connected: n of m" | same | names with badges |
| No participants | "Connected: 0 of 0" | same | `live.noStudents` |
| Lesson loading / failed / not found / no parts | `h1` "Live lesson" until the title is known | "Loading…" / the preview's error with retry / `parts.lessonNotFound` / `studentLesson.empty` | as above |
| Part loading / failed | unchanged | the part's own text, as in the preview | unchanged |
| Lost | neutral banner above the title | unchanged, nothing disabled | last marks |
| Restored | banner gone, hidden announcement | unchanged | the new `state`'s |
| Ending (dialog) | unchanged | unchanged | unchanged; dialog controls disabled, "Ending…" |
| End failed | unchanged | unchanged | unchanged; error banner in the dialog |
| Ended | `h1`, started, neutral notice | "Go to the lesson" | none |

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

In `ru` a one-letter word is followed by U+00A0 («в сети»). Reused: `ui.loading`, `ui.tryAgain`, `ui.closeDialog`, `liveStream.lost`, `liveStream.restored`, `lessonPreview.back`, `studentLesson.empty`, `studentLesson.partEmpty`, `items.loadFailed`, `parts.loadFailed`, `parts.lessonNotFound`, `lessons.toCourses`, `courseStudents.title`, `tree.course`. The time is `Intl.DateTimeFormat(language, {dateStyle: 'long', timeStyle: 'short'})` in the browser's zone.

### A11y (focus order, keyboard, aria)

- Order: back link, "End live lesson", lesson controls, panel. No new shortcut; every action is a native button or link.
- Focus: to the `h1` after an own end, and when an end removes the focused element; else not moved. After a successful session retry or lesson retry to the `h1`, after a part retry to its heading, unless the person moved focus. Dialog: first focus "Keep it running", return to the opener. Lost and restored move no focus.
- Regions: see "Regions". Presence changes are not announced.
- A mark is an icon and a word, never colour alone. Lesson content carries the course's `lang`.

### Components and tokens

Reused: `HomeworkLayout`, `BackLink`, `TitleBar`, `FrameBanner`, `StatusMessage`, `LiveStatus`, `ErrorWithRetry`, `TextLink`, `Text`, `Button`, `ConfirmCloseDialog`, `StatusBadge` (connected: success with `right`; not connected: neutral with `clock`), `StateList`, `Section`, `LessonItemView`. New in `pages/`: `LessonParts`, `LiveParticipants`. New tokens, radius, shadow, icon: none.

### Visual plan

Side panel at 1280: 24rem (`--side-panel-now`); lesson column `--reading-width`.

- **Running, 1280:** primary is the lesson title (`--text-title` h1) and the lesson; secondary the participants panel (h2 "Students", rows of name and badge); tertiary "Back: <lesson>" and the muted "Started:" and "Connected: n of m" lines.
- **Running, 360:** title bar (back, course as parent line, lesson), the same head stacked, the lesson, then the participants section with a divider. The End button is visible in the head, no menu. Names wrap (`overflow-wrap: anywhere`), the badge does not shrink.
- **Loading:** h1 "Live lesson" (or the lesson title once known), "Loading…". The lesson loads on its own with its own "Loading…".
- **Errors:** session read: `ErrorWithRetry`; a part: the preview's own.
- **Lost:** neutral banner above the title; badges keep the last values; nothing disabled. **Restored:** banner gone, hidden announcement only.
- **Ended:** h1, started line, neutral banner, "Go to the lesson" link. One column (`HomeworkLayout` without panel).
- **Not found:** h1 "Live lesson", danger banner, "Go to courses".
- **Empty:** no participants: muted `live.noStudents` in the panel; no parts: `studentLesson.empty`.
- **Dialog:** confirmation, anchored top: title, body in `--color-text`, "Keep it running" (secondary, first focus), "End live lesson" (danger, busy "Ending…"), error banner below.
- **Density:** as the courses page and the student's homework page.

### Live-check items

Teacher account, `/teacher/live/<id>`.

- `en` and `ru`, 360 px: a running page with 30 long Cyrillic names; no horizontal scroll; End visible (not shot: phone).
- `ru`, 1280: head lines and dialog buttons wrap cleanly (other locale).
- Width 1023/1024 and main 59rem: the panel moves below the text (intermediate width).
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
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Primary: accent fill ...; one primary per group"; "Danger: ... only for the destructive confirmation inside a dialog"; "Create and page-level quiet actions are icon + word in text colour". `#.../Tooltips and icon-only buttons`: at 360 only close, chevrons, back and the like are icon-only; "Other buttons show their label."
- `design-code.md#States`: "Loading (a request in flight): the button is disabled, its label becomes the progressive form ..., `aria-busy="true"`, and its width does not change"; "Page loading is the text "Loading…""; "Empty: text that says what is missing"; "Error: ... A form-level error is a banner."
- `design-code.md#Space and shape`: "Space by role ... Parents lay children out with `gap`"; "Buttons never touch fields, cards or each other"; "Shadow only on overlays".
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating."
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element"; "a view change focuses the new view's heading"; "Content blocks in a lesson carry the course's `lang`".
- `design-code.md#Components/Rail and phone tab bar`: "A role's item is current on its own routes only, each item with its own match, so at most one role item is current".
- `design-code.md#Copy and languages`: "formal «вы» in lower case"; "action buttons are verbs in the infinitive"; "A busy label on a button is a noun"; "A name stays in the base case through a colon form"; "In Russian copy a one-letter word is followed by a non-breaking space"; "No «пожалуйста»"; "Always write ё".
- `project-rules.md#Base rules`: "pages ... import no CSS and set no `className`: they use `src/ui/` components." C3 tokens only; C10 "neutral, in the second person, with no apologies"; C12 focus on error follows web-client R14, R17.
- `frontend-design-copy.md#Writing in the interface`: "An action keeps the same name through the whole flow".
- `checklist.md`: "Destructive actions need a confirmation in a native `<dialog>`"; "Checkboxes/radios: label + control share single hit target"; "Dates/times: use `Intl.DateTimeFormat`"; "User-generated content: anticipate short, average, and very long inputs".
- `accessibility.md#Live regions`: "Use live regions to announce dynamic content changes without moving focus."
- Code rule, `ui/StatusMessage.tsx`: a neutral message "is announced only if its status region was in the page before it: render the element always".
- Code rule (archived `ui-live-stream-client` design, "Rules for the pages"): "`<StatusMessage tone="neutral">{status === 'lost' ? announcement : null}</StatusMessage>` + `<LiveStatus message={status === 'lost' ? '' : announcement} />`; neutral, not `alert`; no focus move."

### Shot list

Desktop 1280x800, `en` unless said. No "before": the page is new. The preview page must look unchanged after the extraction: no shot, existing tests cover it.

1. Full: the running page, Cyrillic names, mixed presence (main screen).
2. Full: the ended state (second main state).
3. Crop: the end confirmation dialog.
4. Crop: the lost banner over the head.
5. Crop: the not-found banner and link.
6. Crop: the panel with a long Cyrillic name wrapping.

## Tests

- Vitest: `pages/LiveTeacherPage.test.tsx` through `App` in a `MemoryRouter`, `FakeEventSource` from `test-eventsource.ts`, stubbed `fetch`, fake timers for 8 s and the retry waits.
- E2e (`e2e/liveLesson.spec.ts`, runs first on `main`): what needs the real stack or a real layout (R2-S16, R2-S17, R3-S14). It seeds with `seedStudent` (the page ends logged in as the student and holds the stream by `page.evaluate` with an `EventSource` on `/api/student/live-session/events`), logs the teacher in in a second context, starts the session with `POST /api/teacher/live-sessions`, and waits for the text it reads. One teacher per test, so the one-session limit cannot collide across projects.
