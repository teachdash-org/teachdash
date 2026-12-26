# Proposal

## Why

The live page of a running lesson is on `main` (`ui-live-teacher`, PR 1 of 2 of issue #504), but it is reachable by url only: a teacher cannot start a live lesson in the UI, and is not told that one is running. This is PR 2 of 2; it closes #504.

## Clarifications

Unattended run. Every entry below was decided by the main agent on the engineer's delegation.

### Decisions of the main agent (from the brief)

1. Decided already in PR 1 (S17): a start answered 404 re-reads the list, and is not found only if that answers 404 too (departs from the issue, see "Departures"); at most 30 students are ticked (backend limit, `TOO_LONG`); a "Closed" badge with "Open the lesson"; the running session is reached from the lesson page by the 409 message; the banner is its own requirement R15. Reason: the backend also answers 404 for an unassigned student.
2. Every existing Vitest and e2e test that the head button or the poll changes is named in `tasks.md` with its change: additions or exact list updates only, nothing weaker.
3. The poll: visible tab only, no two requests at once, a late answer after leaving changes nothing, an error is silent and the next tick tries again, window focus or a return to the tab checks at once (401 and 403: see F9). The banner appears without moving focus; the layout shifts only as the design code allows.
4. Cases covered: a lost start answer, a double press, two tabs, a student removed or closed out while the dialog is open, 409 `LESSON_NOT_OPEN` (re-read, the other ticks kept), a course with no students, all closed.
5. `frontend/e2e/liveLesson.spec.ts` keeps its API start or uses the button, whichever is safer; at least one e2e test starts with the button on the real stack and ends the session.
6. Frontend only: no tests gate. No new dependency, no new or changed token, radius or shadow. The group shortcut (#606) is not here.

### Decisions after the UI research

- **P1. Head button:** quiet, `play` icon and word, last in the row, with the same label in the unseen row; shown and hidden with the rest of the row; ignores a press while a move or item request holds the page. Reason: page-level quiet actions are icon and word; the editor's "Save" stays the only primary.
- **P2. One name** (departs from the issue): "Start live lesson" / «Начать онлайн-урок» for the button, the dialog title and the submit; busy "Starting…" / «Запуск…». Reason: an action keeps the same name through the whole flow.
- **P3. Unsaved item:** the same discard question as "Preview", before the dialog; "Discard" itself drops the draft (also a new item's draft). Reason: the teacher may cancel the dialog and stay on the page.
- **P4. Ticks:** on load all open students when they are 30 or fewer, else none. A re-read keeps the ticks of students still open, drops closed and removed ones and ticks no newcomer. A student opened with the row button is ticked when fewer than 30 are. Reason: sensible defaults.
- **P5. Limit:** only with more than 30 open students, the hint "You can choose up to 30 students."; at 30 ticked the unticked boxes are disabled. Reason: a constraint is better than an error.
- **P6. Nothing ticked:** the submit stays enabled, sends nothing, shows "Choose at least one student." and focuses the first enabled checkbox, else the first "Open the lesson". Reason: a submit button stays enabled until the request starts.
- **P7. Closed student** (the badge word departs from the issue): a disabled checkbox, the badge "Closed" with `lock` (the app's existing word, not "Lesson closed"), a secondary "Open the lesson". After 204 the list is re-read and focus goes to that row's checkbox unless the person moved. A failure: an error banner and focus on that button. A 404 on opening re-reads the list as a start 404 does.
- **P8. Start 404** (departs from the issue): re-read; 404 again gives the page's not-found state, else "The list of students has changed…", also when the list looks unchanged. Start 409 `LESSON_NOT_OPEN`: the same re-read and text. The re-read shows no "Loading…" and keeps the rows mounted. If the re-read fails: the load error with "Try again" (more in F3 and F7).
- **P9. 409 `LIVE_SESSION_ACTIVE`:** reads `current` and shows "A live lesson is already running." with the link; when `current` answers 204 or fails, the text has no link and the next press tries again. A lost answer or any other failure: the general request error; the next press meets the 409 when the session was created. Reason: the 409 carries no id.
- **P10. Pending start or access opening:** no Escape, no close, one request. A 201 after the page was left does not navigate (the banner and the 409 message lead to the session). Reason: never move a person who has left.
- **P11. Focus on open** is "Cancel" and stays there when the list arrives (as `AllStudentsDialog`; the dialog has no field yet when it opens). Closing returns focus to the head button, else to the `h1`.
- **P12. No students:** text and a "Go to the course" link, a foot with "Cancel" only. Reason: assigning is on the course page.
- **P13. Banner:** neutral, between the page header and the content (a second empty status inside the content would add a 20 px gap); "A live lesson has been running since {{time}}." and "Go to the live lesson"; no lesson title (it needs one more read); no reserved space; moves no focus (one exception: F2).
- **P14. Poll:** extend `usePolling` with `{ intervalMs, now }`, its two users unchanged. The first read at once, then 15 s after each answer, at once on window focus and on return to the tab; one at a time; a read with no answer after 10 s is aborted, so a hung request does not stop the poll. 204 removes the banner; an error keeps what is shown (401 and 403: F9).
- **P15. Login session:** a 15 s poll on a visible `/teacher` tab keeps the login session from expiring by idleness while the tab stays visible. The issue orders this poll. See "Engineer must look".
- **P16. Shot list:** the 3 full screens and 11 dialog crops of the research and 2 "before" crops.

### Decisions on the existing tests

- **P17.** The poll hook is called in `CoursesPage`, after its list load; `ui/LiveSessionBanner` only shows. So the first poll is the last request of the mount.
- **P18.** The three open height cases (`items` R9-S49 and R9-S38, `parts` R9-S41) are measured in the code phase in the local stack at the test's own size, with the page state of the test, with no e2e run. When one does not fit any more, only its window height grows by the measured row; every assertion stays. Logged as a changed existing test and read by a fresh reviewer.
- **P19.** `e2e/liveLesson.spec.ts` keeps its API start (its tests are about the live page); one new e2e test starts with the button on the real stack and its cleanup ends the session also after a failure.

### Decisions after the draft

- **P20.** A student opened with the row button whose checkbox is then disabled or absent (30 ticked, closed again, unassigned; widened by F5) is not ticked, and focus goes to "Cancel". Reason: focus never falls to `<body>`, and Enter on "Cancel" starts nothing without that student.
- **P21.** A list re-read that fails after a successful opening: the same load error with "Try again" as P8; the retry keeps the ticks and the tick of the opened student (P4). Reason: work is kept when something fails.
- **P22.** "Choose at least one student." goes as soon as a student is ticked, or at the next submit (as widened by F6).
- **P23.** The `current` read after a 409 is aborted after 10 s, as the poll: the text shows without the link and the dialog can be closed (F7 extends this to the re-read).
- **P24.** `web-homework/R1-S13` counts the new head button (wording: F12).
- **P25.** Open students' checkboxes stay usable while another row is "Opening…".

### Decisions on frontend-spec-critic-1

All findings are accepted.

- **F1.** The poll tests are added to the existing `pages/usePolling.test.tsx`; its tests stay unchanged. Reason: a new file of that name would drop their coverage.
- **F2.** When a read removes the banner while its link has focus, focus goes to the page's `h1`; otherwise focus is not moved. Reason: focus never falls to `<body>`.
- **F3.** A re-read that fails: "Try again" takes the submit's place and gets the focus. The retry keeps the ticks by P4 and shows "The list of students has changed…" again when the re-read followed a failed start (404, `LESSON_NOT_OPEN`), and no banner when it followed an opening. After any successful retry focus is on "Cancel", as after the first load. A re-read that answers an empty list shows the no-students state with focus on "Cancel" and no banner. Reason: a named focus target, and no student left out without a word.
- **F4.** "Discard changes" also drops typed exercise settings. Reason: discarded settings must not stay typed and be saved later.
- **F5.** P20 covers a disabled or absent checkbox. Reason: all three cases leave no checkbox to focus.
- **F6.** The field error goes as soon as a student is ticked, by hand or by an opening, or at the next submit. An opening press and a submit clear the dialog's banner. Reason: no stale message, never two banners.
- **F7.** Every read inside the pending dialog (the re-read of the list and `current`) is aborted after 10 s; the re-read then ends in the load error with "Try again". The `POST` and the `PUT` keep no time limit, as in every form dialog. Reason: a hung read must not lock the modal dialog.
- **F8.** R1-S30 also requires that the list does not scroll sideways and the name is inside the window. Reason: the list is a scroll box, so the page check alone cannot fail.
- **F9.** A 401 or 403 of the poll is handled as on any request (login page, role check); every other failure changes nothing. Reason: the API client already does this for every request.
- **F10.** R15-S1: no other page sends the read on its own. Reason: the dialog sends it after a 409.
- **F11.** The exact new sentence for `design-code.md` "Builder", "Outline head" goes in the PR block "Decisions to check". Reason: this run may not edit `.agents/design/`.
- **F12.** `web-homework/R1-S13`: five head controls, which may stand on several lines. Reason: with five it is three lines in `ru` at 360 px.

### Departures from the issue

- P2: the dialog's submit reads "Start live lesson", not "Start".
- P7: the badge reads "Closed", not "Lesson closed".
- P8: a 404 of a start re-reads the list first and shows the page's not-found state only when that is 404 too.

### Engineer must look

- P15: a 15 s poll on a visible `/teacher` tab keeps the login session from expiring by idleness while the tab stays visible. The issue orders this poll.

### Research angles

- UI (`frontend-researcher`): two API functions, a pick list, a small banner and an options argument of `usePolling`; the traps are an unsaved draft that survives "Discard", a late 201 that still navigates and a second empty status region that adds a gap.
- Existing tests at risk: the poll changes fake backends, request counts and status-region counts; the head button changes button lists, tab order walks and maybe three window heights.
- Backend contract (PR 1's research, checked in code): a start answers 404 for the course, the lesson or any unassigned student, then 409 `LIVE_SESSION_ACTIVE` (no id), then 409 `LESSON_NOT_OPEN` (no list); at most 30 students; `current` answers 200 or 204.

## What Changes

- "Start live lesson" in the head of the teacher's lesson page, opening a dialog that lists the course's students, can open the lesson for a closed one and starts the session.
- A banner on `/teacher` while a live lesson runs, read every 15 s while the tab is visible.
- `usePolling` takes an optional interval and an immediate read; its users stay as they are.
- New strings in `en` and `ru`.

## Out of scope

- The group shortcut (#606), the student page (#505), answer counters (#506), follow controls (#507), drafts.
- Backend changes, including a session id or a list of students in a 409.
- A banner or a poll on any page other than `/teacher`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-live-lesson`: adds R1 (starting a live lesson from the lesson page) and R15 (the running lesson on `/teacher`).
- `web-content-items`: R1, R14 and R21 are MODIFIED: the new head button in their tab orders and head rows.
- `web-content-structure`: R9 and R20 are MODIFIED: the new head button in their tab orders.
- `web-homework`: R1 is MODIFIED: select mode does not show the new head button.

## Impact

- `frontend/src`: `api/liveSessions.ts`, `pages/usePolling.ts`, `pages/CoursesPage.tsx`, `pages/LessonPage.tsx`, new `pages/StartLiveDialog.tsx`, `ui/StudentPickList`, `ui/LiveSessionBanner`, `i18n/en.json` and `ru.json`, existing tests.
- `frontend/e2e`: new tests in `liveLesson.spec.ts`; additions to the specs that list the head's buttons.
- Existing endpoints only: `GET .../lessons/{lessonId}/students`, `PUT .../students/{studentId}/lessons/{lessonId}/access`, `POST /api/teacher/live-sessions`, `GET /api/teacher/live-sessions/current`. No backend change, no migration, no new dependency. Every capability is already in `FRONTEND_CAPABILITIES`.
