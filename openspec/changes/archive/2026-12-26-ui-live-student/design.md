# Design

## Context

See proposal.md. Paths are relative to `frontend/src/`.

- `useLiveStream` (`api/useLiveStream.ts`) owns the stream: retries, the session read after the browser gives up, `lost` after 8 s, keep-alive. It returns `status` and `announcement`, tells no cause for `ended`, a null url resets it to `connecting`, and a `state` of another session after the first one ends it.
- Student routes: `GET /api/student/live-session` answers 200 `{id, courseId, lessonId, lessonTitle, teacherName, startedAt}` or 204; `.../events` sends `state {sessionId, lessonId, endedAt, partId, itemId, presence: {teacherConnected}}`, `presence-changed {teacherConnected}`, `answer-updated {itemId}`, `ended`, and `state-changed` (#507). Lesson, answers and the answer `PUT` are those of the lesson page. Answers carry no version, so reads are ordered on the client.
- `StudentLessonPage` holds the load (lesson and answers together), the retries, the 404 re-checks, the course lookup and the parts render. Its load bumps `generation`, which remounts every item and drops typed text.
- `ui/AnswerFrame` keeps the typed value, the baseline and the shown result in itself; a new `stored` prop replaces only what is shown. It has `readOnly`, `hideLockLine`, `onUnsavedChange`, `onSaved`, `onStoredChange`. Nothing is autosaved.

## Goals / Non-Goals

**Goals:** one student page with one stream and one region per text, which #507 extends with handlers and optional props.

**Non-Goals:** see proposal "Out of scope". No Flyway migration, no new dependency, no new or changed token. Same origin only (constitution §10). The frontend logs nothing; names and answers are not written to logs; the backend checks access (constitution §3, §5, §8). Lesson content carries the course's `lang` (constitution §9).

## Decisions

### Components

| Piece | What it does |
|---|---|
| `pages/useStudentLesson.ts` | Moved out of `StudentLessonPage`: the loaded state, load, retry, reload, report, probe, recheck, not-available, course lookup; new quiet `refreshAnswers`. A load, probe or not-available of an earlier `identity` does nothing. It takes null ids and loads nothing, so the live page can call it before the session read. It takes three options the lesson page does not pass. `onLoad(answers)`: the answers a load took, which end a removal mark and an uncovered save of their items. `identity` (the session id): a new value drops the loaded lesson and reads it again, also under the same ids. `onGone` (live only): a 404 keeps a loaded lesson and calls it, `probe` answers `failed` for that 404, and a failed `reload` keeps the lesson and resolves `false`. Null ids also drop a read still pending. `recordAnswer` keeps what an item read itself. The name `StudentLessonView` is taken by `api/studentLessons.ts`. |
| `pages/StudentLessonParts.tsx` | Moved out: the item render, the sections and `TranslateProvider`. Props: `courseId, lessonId, parts, answers, held, generation, lang, translation, readOnly, onReload, recheck, probe, onNotFound, onStoredChange, onSaved, onUnsavedChange`, and the optional `readOwn(itemId, read)` (runs the frame's own re-read, and may answer it with the page's newer answers) and `onRemove(itemId, request)` (when an own removal starts), which the lesson page does not pass. `readOnly` sets the frame's `readOnly` and `hideLockLine`. |
| `pages/StudentLivePage.tsx` | The route page: session read and its states, the one `useLiveStream` call, presence, ended latch, re-reads, announcements, focus. |
| `ui/AnswerFrame.tsx` | A reset (a new `stored` without the entry, or `removedSave`) leaves nothing saved: the baseline and a refused send's lock go (a read also ends that lock when the entry is of another save, or the 409 was `HOMEWORK_LOCKED` and the entry is not locked; else the line stays), and the `View` is told the removed answers (`RemovedProps` of `items/registry.ts`), so voice recording and photo answer drop their deleted files and keep a newer take. A "could not be sent" banner goes when a read brings the sent value. One new optional prop `removedSave`, the `submittedAt` of a saved answer that a page read no longer found, passed by the live page through `removedSaves` of `StudentLessonParts`: it drops the "result with `Try again`" state (details not loaded) of an item whose answer a later read no longer holds (R6-S14). The lesson page does not change what it passes. The homework page passes no `removedSave` but shares the other rules: after a re-read, the lock, the unsent text, the banner and the deleted files follow them. The change keeps away from the lines PR #1141 changes. |
| `ui/LiveHead.tsx` | Unchanged: notices and both regions; `connected` carries the teacher line (null keeps its room), `action` the "Go to the lesson" link. Rendered in every state. |
| `api/liveSessions.ts` | Adds `StudentLiveSession` (no participants) and `getStudentLiveSession(signal?)`: built field by field, never by spreading the body, shape check, 204 gives null. |
| `App.tsx` | `/student/live` inside `AppFrame`, `RequireRole role="STUDENT"`. |

The lesson page keeps what is its own: titles from the navigation state, the lesson restart button and dialog, and its copy. Its behaviour does not change; its tests pass unedited.

No delta of `web-item-wordlist`: the rules of the shared word list do not change; the live page only offers "Add" as the lesson page does (`web-live-lesson` R5-S18). `web-translate` R1 is shortened in two places to stay within 500 characters with the live page added: "live" in the list of pages, and "not the reader's native one" for "other than the reader's native one".

### Session and stream

- The stream url is `student/live-session/events` while a session is read and the page has not ended, else null; the session url is `student/live-session`.
- The page holds `ended` itself and latches `status === 'ended'` into it, so the null url cannot bring the running page back.
- A first `state` whose `sessionId` differs from the read one: the session is read again, the lesson and its state are keyed by the new id, and the presence of that `state` is shown with it. A later other session is ended by the hook.
- That second session read: 204 ends the page when a lesson is loaded, else shows the "none" state (a lesson read still pending is dropped, R5-S16); a failure keeps the loaded lesson with "The live lesson could not be loaded." and "Try again" above it (no teacher line until it succeeds); a success replaces the old lesson (S23). While the second read is pending or failed, the old lesson is not re-read and a 404 of its send or reload does not end the page (the send shows its own banner); a read that answers the same session re-reads at once. What a request of an earlier session brings is ignored, and the answer bookkeeping starts again with a new session. While that error stands the page has one page-level "Try again" (an item's "details could not be loaded" keeps its own): the kept lesson's own error (failed answers read or reload) keeps its text without one (if that button had focus, the `h1` takes it), and a lesson that failed to load shows no error of its own. A second read still pending at the end is dropped, and after the end the session error is gone.
- Presence is one boolean from `presence.teacherConnected` and `presence-changed`. `presence.participants` is never read.

### Ending and read-only

- Every cause sets the same flag: the hook's `ended`, a 404 of a re-read, a 404 of the lesson in a frame's `recheck` or `probe`, and a 404 of a reload. The live page's not-found path of the shared hook keeps the loaded lesson and sets the flag instead; only the first load's 404 while running shows "not available" (S9); if the page then ends, that text and the course link go.
- The live `probe` answers `failed` for that 404, also when already ended. The frame then does not expect the page to replace it: the restart dialog shows its own "could not be removed" text and can be cancelled. A send answered 404 still ends the page, as the flag is set inside `probe`; the frame's send banner is hidden by `readOnly`.
- An open restart dialog is left alone at the end; its confirm works as on the lesson page (S21).
- A reload by the person's own press (frame, word list, restart) that succeeds remounts the lesson as on the lesson page. A failed one keeps the loaded lesson and the typed values, shows `studentLesson.loadFailed` with "Try again" above it and resolves `false`, so a restart dialog shows its error. A reload fails when either read does, the answers alone too; "Try again" after a failed reload is such a reload. One exception: on a page with held fields, answers that fail again are not a failed reload and the "earlier answers" error stays. A failed reload asked by a frame or a restart dialog moves no focus, as the pressed control is still there.
- End before the lesson has loaded: the load finishes and the lesson shows read-only; a 404 of it (or of a retry) leaves the ended notice alone, without `studentLesson.notFound` and without the lesson link; a failure keeps "Try again".
- While ended the parts get `readOnly`. The lesson is not remounted, so typed values stay.
- "Unsent" is the set of items reported by `onUnsavedChange`; the notice adds the sentence while it is not empty, so it goes when a send in flight succeeds.
- Focus: a layout effect on the change to ended focuses the `h1` when the focused element is now disabled, has left the page, or is `<body>`; else nothing.

### Re-reads (S10)

1. Triggers: every `state` (it covers first connect and restore), every `answer-updated`, window focus, the tab becoming visible. No re-read runs without a loaded lesson (a failed or 404 first load). A trigger during a load runs one re-read after it, when it gave a lesson; a load or a retry drops re-reads started before it. While ended there is none: a waiting or running one is dropped (S22).
2. One `useDebouncedCallback` of 300 ms; a `reading` and an `again` flag; an own 10 s abort, as `apiRequest` never times out.
3. A write counter, bumped by `onSaved` and `onStoredChange`: a read started under an older value is dropped and scheduled again.
4. An item's own read that an applied re-read overtook is not applied: the frame gets the page's answers (no read at all when they hold no entry of its item, so `removedSave` applies), and a re-read is scheduled. Nothing is sent after the page is left.
5. Apply: replace `answers`, clear `reported`, keep `generation`. A 404 ends; any other failure changes nothing. Then, when focus was in the page's content and fell to `<body>` because its control went or became disabled by this read, focus the `h1` with `preventScroll`. Stale and unmounted answers are ignored.
6. Exception: after a failed first answers read, a good read bumps `generation`, or the held fields would stay empty under a result. Nothing can be typed there before.
6. The page's answers also hold what an item stored itself since the last page read: `onRead` puts that item's entry into the map, so that a later read without the entry removes the result (R6-S14). An item that saved (`onSaved`) while its own read failed has no entry: the page keeps the items saved here that no applied page read has covered yet, and the next applied read without the entry counts as a reset: it drops the item's "details not loaded" state through `removedSave` and is announced as any reset. An own removal takes the item out. `onRemove` marks the item as removed by this tab from the start of the request, so a re-read that lands before the `DELETE` answers is not a teacher's reset; a failed request clears the mark. So does the item's next stored entry: from `onSaved`, `onRead`, or an applied read that holds it after the removal has answered.

### Announcements and regions

- One `StatusMessage tone="neutral"` (in `LiveHead`): the ended text (with the unsent sentence) when ended, else the lost text while `lost`, else nothing.
- One `LiveStatus` beside it: one page message, set by whichever changes last, the hook's announcement or a review or reset; no fallback to an older text; `''` while lost or ended. A re-read trigger clears a review or reset text at once (not when the debounced read starts), so the same text is spoken again, and leaves "Connection restored.".
- The ended notice is one status text: when the unsent sentence goes, the shorter text is read again (accepted).
- After an applied re-read, when any `answer-updated` came since the last applied one (a dropped or failed read keeps that), whatever started the read: for the same item and the same `submittedAt`, a changed non-null `checkedAt` or `commentedAt` gives `live.reviewed`; an entry gone that this tab did not remove gives `studentLesson.restart.item.done`. An own send changes `submittedAt`, so it is never said by the page. A save that no re-read has covered counts too: the same `submittedAt` with `checkedAt` or `commentedAt` set gives `live.reviewed`, as only a teacher sets them.
- Known limit: a review and a reset seen in one read say only the reset (one page message); R6 does not promise both.
- A teacher's reset first seen by the item's own read right after a send is shown at once, and announced by the next applied re-read after an `answer-updated`.
- Known limit: a change applied while the connection is lost is shown but not announced later.
- Items keep their own regions, which speak only after the student's own presses.

### Alternatives rejected

- `GET .../presence`: a second source that can overwrite a newer event (S4).
- Calling the page's `reload()` on `answer-updated`: the own "Check" echoes back, every item remounts and a half-typed answer is emptied.
- Re-reading the lesson on restore: new content can refit typed values.
- One lesson component with a `mode` prop: two pages' states in one, harder for #507.
- A leave guard for unsent answers at the end: the lesson page has none; easiest to add later.

## Proof by layer

- Vitest, `pages/StudentLivePage.test.tsx` through `App` in a `MemoryRouter`, `FakeEventSource` from `test-eventsource.ts`, stubbed `fetch`, fake timers: every scenario of R5 except S15, every scenario of R6, and `web-translate/R1-S26`.
- Vitest, `api/liveSessions.test.ts`: the student read (R5-S4, with 204 and a wrong shape).
- E2e, one test in `e2e/liveLesson.spec.ts`: R5-S15, on all 3 projects, waiting for each state; it sets the 360 px width itself. The answer is sent by keyboard. It waits for the Home course list before `goto('/student/live')` and for "Waiting for the teacher" before `teacherReview`. It runs first on `main`.
- The unchanged lesson page: its existing tests, unedited.

## Risks / Trade-offs

- [Read-only is UI only: the answer `PUT` still works after the end, from the lesson page or by request] -> accepted (S6).
- [A restart dialog closed after the end has neither its opener nor "Send": focus drops to `<body>`] -> known limit (S21); a fix edits `AnswerFrame` or `RestartDialog`, which #1141 changes.
- [A reload by the person's own press (frame, word list, restart, or "Try again" after a failed one, also after the end) that succeeds remounts the lesson and drops typed text] -> known limit (S16).
- [A successful second session read of a foreign first `state` drops what was typed into the old lesson] -> known limit (S23).
- [A block inserted above the focused field may move it in Safari] -> known limit (S16); live check.
- [Two tabs, or a send from the lesson page: the field keeps the older value and shows "Result of your previous answer" over the newer result] -> deliberate: what is in a field is never re-seeded.
- [While the lesson is read-only, the locked line of an item in sent homework is hidden too] -> accepted.
- [Races left between the item's own read, a page read and a load, and a reset first seen by the item's own read, which leaves the sent value counted as saved] -> known limit, issue #1200.
- [Content edited during the session] -> shows after a reload (S10).
- [Until PR 2 the page is reachable by url only, and a student on the ended or none state hears of no new lesson until a reload] -> accepted (S1).

## Open Questions

None.

## Migration Plan

Frontend only; deploy and roll back with the image. No data change.

## Decisions to check

Engineer must look:

- The split into two PRs, and "Closes #505" of the PR template: #505 is reopened after the merge (S1).
- No presence request (S4).
- The "no live lesson" state (S5).
- The lesson content is not re-read (S10).
- Read-only is UI only, while the answer request still works on the lesson page (S6).
- Unsent text handling: shown, a sentence, no leave guard (S7).
- The poll of PR 2 keeps an idle login alive.

Routine: every other decision of proposal.md "Clarifications", among them those made after the build:

- A reset is also seen after a send whose own read failed; one optional prop of `ui/AnswerFrame` (C1).
- A review and a reset in one read: only the reset is said (C2).
- Not announced: a change applied while the connection is lost (C3).
- While the second session read has failed, the page has one page-level "Try again"; while it is pending or failed, the old lesson is not re-read and its 404 does not end the page (C4).

## UI design

### Screens touched

- New: the student's live page, `/student/live`.
- The student lesson page: its load and parts render move to shared code; no visible change.

### Layout (desktop and 360 px)

`Page layout="lesson"`, the text column `--reading-width`, `LiveHead` in `PageIntro`, no side panel.

```
1280                                        360
| rail | Back: <course>               |     | < <course>                 |
|      | <Lesson title>        (h1)   |     |   <Lesson title>           |
|      | [lost / ended banner]        |     | [lost / ended banner]      |
|      | Started: ...                 |     | Started: ...               |
|      | Teacher connected            |     | Teacher connected          |
|      | (ended: Go to the lesson)    |     | <parts and items>          |
|      | <part heading>               |     | ------------------------   |
|      | <items>                      |     | tab bar                    |
```

Back is the course. The `h1` is `lessonTitle` of the session read, "Live lesson" until then. No lesson restart button. No rail item is current.

### States per screen

| State | Shown | Focus / announce |
|---|---|---|
| Loading session or lesson | `h1` "Live lesson" then the title; `ui.loading` | frame's `h1` focus on navigation; none |
| Session read failed | `live.loadFailed` + Try again (secondary) | success: `h1` if focus unmoved |
| None (204) | `live.none`, link to `/student` | none |
| Before the first `state` | lesson, the teacher line's room kept | none |
| Running | `live.started`, teacher line | presence not announced |
| Lost | neutral notice `liveStream.lost`; nothing disabled; last presence | once; no focus move |
| Restored | notice gone; `liveStream.restored` hidden | once |
| Ended | notice `live.ended` (+ `live.unsent`), lesson read-only with no answer button, link `live.toLesson`; no teacher line, no back link | visible status; `h1` if the focused control went or is disabled, or focus is on body; not moved from an open dialog |
| Ended before the lesson loaded | as Ended once it loads; lesson 404: the notice alone, no lesson link; failed: `studentLesson.loadFailed` + Try again | as above |
| Reload failed | the loaded lesson stays, `studentLesson.loadFailed` + Try again above it | asked by a frame or a dialog: focus stays; a failed "Try again": focus stays on it |
| Second session read failed | the loaded lesson stays, `live.loadFailed` + Try again above it; the lesson's own error (answers, reload) without "Try again" | `h1` if the lesson's "Try again" had focus; success: `h1` if focus unmoved |
| Lesson 404 at first load | `studentLesson.notFound` + `toCourse` | none |
| Lesson / answers read failed | `studentLesson.loadFailed` / `answersFailed` + Try again; held fields disabled | as the lesson page |
| No parts / empty part | `studentLesson.empty` / `partEmpty` | none |
| Sending an answer | as the lesson page: busy button, disabled item | as the frame |
| Success | the frame's result block in place below its input; no highlight, no motion | review: announced once |
| A re-read removes or disables the focused control | the changed item | `h1`, no scroll |
| 401 | the login page | as the app |

### Copy (i18n keys and text)

New keys inside the `live` section of `en.json` and `ru.json`; no key is moved or reordered.

| Key | en | ru |
|---|---|---|
| `live.none` | There is no live lesson now. | Сейчас нет онлайн-урока. |
| `live.teacherConnected` | Teacher connected | Учитель в сети |
| `live.teacherNotConnected` | Teacher not connected | Учитель не в сети |
| `live.unsent` | Some answers were not sent. They stay on this page until you leave it. You may be able to send them from the lesson page. | Часть ответов не отправлена. Они останутся на этой странице, пока вы её не закроете. Возможно, их получится отправить на странице урока. |
| `live.reviewed` | Your teacher reviewed an answer. | Учитель проверил ответ. |

In `ru` a one-letter word is followed by U+00A0. Reused: `live.title`, `live.started`, `live.loadFailed`, `live.ended`, `live.toLesson`, `liveStream.lost`, `liveStream.restored`, `studentLessons.toHome`, `studentLesson.*`, `lessons.pageTitleFallback`, `ui.loading`, `ui.tryAgain`.

### A11y (focus order, keyboard, aria)

- Order: back link, the lesson's controls, or the "Go to the lesson" link when ended. Every action is a native button or link; no new shortcut.
- Focus: see "Ending and read-only"; after a successful session retry to the `h1` unless the person moved it; after an applied re-read that removed or disabled the focused control to the `h1` without scrolling. Lost, restored, review and presence move no other focus.
- Regions: see "Announcements and regions". Each text stands in one region. Errors are `role="alert"` through `ErrorWithRetry` and `StatusMessage tone="danger"`.
- Lesson content carries the course's `lang`.

### Components and tokens

Changed: `ui/AnswerFrame` gets one optional prop (see "Components"); the frame's rules for a new `stored` also reach the homework page after a re-read (see "Components"). Reused as they are: `ui/LessonItemView`, `ui/Section`, `ui/TranslateProvider`, `items/wordlist/actions`, `ui/LiveHead`, `ui/TitleBar`, `ui/BackLink`, `Page layout="lesson"`, `ErrorWithRetry`, `TextLink`, `Text`, `translationFor`. New, without styles of their own: `pages/StudentLivePage`, `pages/StudentLessonParts`, `pages/useStudentLesson`. New tokens, radius, shadow, icon: none.

### Visual plan

Common: `Page layout="lesson"`, text column `--reading-width`, `LiveHead` in `PageIntro`; no side panel; no new token, radius, shadow or icon. Density as the lesson page.

- **Running, 1280:** primary h1 and lesson items; secondary `LiveHead` lines ("Started: …", teacher line, muted-weight plain `Text`); tertiary back link "Back: <course>".
- **Running, 360:** title bar with back button and course parent line, head lines, parts; answer buttons full width as on the lesson page; tab bar clearance from the frame.
- **Before first `state`:** teacher line's room kept, nothing moves when it arrives.
- **Loading:** h1 "Live lesson" or the title, `ui.loading`.
- **Read failures:** `ErrorWithRetry` secondary under the head.
- **None:** h1 "Live lesson", one text, one `TextLink`; no banner.
- **Lost:** neutral banner under h1; page unchanged, buttons enabled. **Restored:** banner gone.
- **Ended:** neutral banner (ended, plus unsent sentence), "Started" line, "Go to the lesson" link under the head; lesson disabled at `--opacity-disabled`, no answer button, results and comments stay readable; no back link, teacher line removed.
- **Verdict arriving:** the frame's result block appears in place below its input; no highlight, no motion.
- **Left out by name:** nothing.

### Live-check items

Student account, `/student/live` (teacher in a second browser), local stack.

- 360 px, `ru`: head, lost and ended banners wrap, no side scroll, tab bar covers no focused field (phone; not shot).
- iOS Safari: type in a lower item while the teacher comments an upper one; does the field move (scroll anchoring).
- Ended while typing with the phone keyboard open: where focus and scroll land (real device).
- Backend restart: one lost notice, one restore, verdict set meanwhile appears (needs live stack).
- Teacher closes the lesson for this student, and in a second run deletes the lesson (two accounts).
- Two student tabs: send in one, the other shows the result and keeps its typed text.
- Screen reader: lost, restored, review line and ended spoken once each (ended again, shorter, when a send in flight succeeds).
- Translate a word on the live page: panel at 360 and 1280 (no paid provider: the local stack has no real translation; record the request only).
- Voice recording and photo upload running at `ended` (needs a device).
- `en` 360 px: ready page with a long lesson title.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- `design-code.md#Direction`: "A calm working tool"; "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- `design-code.md#Components/Lesson and homework (student)`: "The text column is `--reading-width`, centred in a white reading area, `--text-reading` on `--line-height-reading`".
- `design-code.md#Components/Banner`: "Error banners are `role="alert"`; success and neutral banners are `role="status"`." "A banner fills its column or container".
- `design-code.md#States`: "Loading ... Page loading is the text "Loading…""; "Disabled: see Space and shape"; "Empty: text that says what is missing and, where there is one, a `src/ui/` action"; "Error: ... A form-level error is a banner."
- `design-code.md#Space and shape`: "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute"; "Buttons never touch fields, cards or each other".
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating."
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "nothing is restored when the person moved focus to another control during the request"; "a view change focuses the new view's heading"; "Content blocks in a lesson carry the course's `lang`"; "Every sticky or fixed bottom bar ... reserves its height ... with `scroll-padding-bottom`".
- `design-code.md#Components/Rail and phone tab bar`: "at most one role item is current".
- `design-code.md#Copy and languages`: "neutral, sentence case, second person, no apologies"; "formal «вы» in lower case"; "`…` for the ellipsis"; "a one-letter word is followed by a non-breaking space"; "session = «сеанс»" (login session; the live lesson is «онлайн-урок»); "Always write ё".
- `project-rules.md#Base rules`: "pages ... import no CSS and set no `className`: they use `src/ui/` components."; C10 "A message says what happened and how to fix it."; C14 "Empty states are text plus a `src/ui/` action."
- `accessibility.md#Live regions (4.1.3)`: "Use live regions to announce dynamic content changes without moving focus."
- `checklist.md#Forms`: "Warn before navigation with unsaved changes (`beforeunload` or router guard)" (departed from: D1 option a; the student lesson page has no guard either).
- `critique-rubric.md#9. Help users recognise, diagnose and recover from errors`: "the user's input kept."
- Code rules: `ui/StatusMessage.tsx` "render the element always and pass no children for "no message""; `ui/LiveStatus.tsx` "has to be in the page before its text changes"; hook design "One hook call per page"; "neutral, not `alert`; no focus move".

### Shot list

1280x800 unless said. No "before": the page is new; the lesson page must look unchanged (existing tests).

1. Full, `en`: running page, teacher connected, one item with a verdict and comment (main screen).
2. Full, `ru`: ended with one unsent typed answer (read-only look and the longest text).
3. Full, `en`: no live lesson.
4. Crop, `en`: head with the lost banner.
5. Crop, `en`: failed session read with "Try again".
6. Crop, 360 px, `ru`: ended head (extra to the desktop-only rule, because the brief asks and it is the longest copy at the narrowest width; drop if not wanted).
7. Crop, `en`: reload failed, the error above the kept lesson (`live-reload-failed`).
8. Crop, `en`: lesson 404 at first load (`live-not-available`).
9. Crop, `en`: ended with a failed lesson read (`live-ended-load-failed`).
10. Crop, `en`: before the first `state`, the teacher line's room (`live-before-state`).
