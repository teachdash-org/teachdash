# Proposal

## Why

The backend runs live sessions and the frontend has the stream client (#587), but a teacher has no page for a running live lesson. Issue #504 asks for the start dialog, the live page and a banner on `/teacher`; this is PR 1 of 2 and builds the live page, so that the start of PR 2 never leads nowhere.

## Clarifications

Unattended run. Each entry below was decided by the main agent on the engineer's delegation.

### Decisions of the main agent (from the brief)

1. Frontend only, no tests gate. `web-live-lesson` R1-R3 are reserved, at most 4 ADDED requirements; MODIFIED requirements of touched pages as needed. Over the size limit: split into two PRs, and the issue stays open until both are merged.
2. Not here: the group shortcut #606, counters #506, follow controls #507, drafts. The participants list and the lesson area must be extendable by #505, #506 and #507 without a rewrite.
3. One live region per page: it renders the hook's `announcement`, never announced twice. The page compares `state.sessionId` with the session it read.
4. Reconnect, end, `EventSource` errors, presence, polling (visible tab only, 15 s) and every start error: Vitest with a stubbed stream (`frontend/src/test-eventsource.ts`) and fake timers. E2e: start, live page, end on the real stack, 3 projects, waiting for the state it reads.
5. Every existing Vitest and e2e test that reads the lesson page head, `/teacher`, tab order, button lists or heights is listed and named in tasks.
6. End needs a confirmation; a second press or two tabs ending at once shows no false error. A start whose answer is lost: 409 `LIVE_SESSION_ACTIVE` leads to the running session.
7. 360 px, keyboard, en and ru, Cyrillic names, long names, a course with no students, all closed, a student removed during the session, the lesson deleted during the session.
8. No new dependency, no new or changed token, radius or shadow. A needed `design-code.md` text goes to "Decisions to check".

The parts of items 4 to 7 that concern the start dialog, the banner and polling belong to PR 2.

Earlier split decision, tentative until the research and confirmed by S1: the issue covers a dialog flow on the lesson page, a new page and a banner on `/teacher`, above "one page or one dialog flow".

### Decisions after research

- **S1. Split.** This PR (`ui-live-teacher`) is the live page: R2 and R3, 2 ADDED requirements. The second PR (`ui-live-start`) is R1: start dialog, head button, `/teacher` banner. Reason: the issue has a page, a dialog flow and a banner, above "one page or one dialog flow". The page comes first so that `main` never has a button that leads nowhere; this order breaks no existing test, while the head button and the poll do. Until PR 2 the page is reachable by url only. #504 stays open: the PR template writes "Closes #504", so the main agent reopens the issue after the merge.
- **S2. Presence comes from the stream only** (departs from the issue): the first `state` and every later `state` carry the full list of participants with marks, and `presence-changed` updates one. No `GET .../presence`. Names come from the session read. Before the first `state`: names without a mark and no "Connected" line. Reason: one ordered source, so a slow presence read cannot overwrite a newer event, and one request and one error state less.
- **S3** (departs from the issue's "re-reads the session and presence"). After a restore the new `state` is the re-read: marks are replaced and participants missing from it leave the list. No extra session read; the hook does its own when the browser gives up.
- **S4.** A participant removed or closed out during the session: the backend sends no event, so the row stays until the next `state` (reconnect, return to the tab after 60 s, reload). A known limit, stated in the design. A `presence-changed` for an unknown student is ignored. Reason: a backend event is outside a frontend change.
- **S5.** A `state` whose `sessionId` differs from the session read: the page reads the session again and does not apply that state's marks.
- **S6.** One ended state for every cause (own end, another tab, 12 h, lesson deleted, session read): heading, start time, neutral notice, link to the lesson; the list, the lesson and the End button go. The page keeps its own `ended` flag beside `status`, because a null url resets the hook. Loading an ended session shows the same without reading the lesson; the heading is the lesson title when it is known, else "Live lesson".
- **S7.** End: a secondary button in the head, a confirmation with `ConfirmCloseDialog`, the safe choice first. 204 and 404 both give the ended state (404: the lesson was deleted meanwhile). Any other failure: the error in the dialog, retry possible. An end from elsewhere while the dialog is open closes it with no error. The button stays usable while the connection is lost. One `POST` for a double press.
- **S8.** Focus goes to the `h1` when the focused element was removed (after an own end always), else it is not moved.
- **S9.** Words: "End live lesson" (the issue says "End session"), keep choice "Keep it running" / «Не завершать». Reason: «сеанс» is the login session in the glossary.
- **S10.** Presence changes are not announced; only lost, restored and ended. Reason: 30 students would be noise; #506 adds answer announcements.
- **S11. Not found** (404, departs from the issue): a danger notice and a link to Courses, not to the lesson. Reason: a 404 carries no lesson id.
- **S12.** Layout: participants in the side panel of `HomeworkLayout`, below the lesson under 59rem; "Connected: n of m" in the head. End is visible at 360 px, with no menu.
- **S13.** A muted line above the lesson: "Students do not see what you enter here."
- **S14.** Lesson area: extract `LessonParts` from `LessonPreviewPage` with no new slot; no `TranslateProvider`. #506 and #507 add optional props later. The preview page behaves the same.
- **S15.** Times are in the browser's time zone, as on every page. No rail item is current. No per-page title. A static route.
- **S16.** E2e starts the session through the API; the student's presence is made with an `EventSource` in the student's own browser context (the student page is #505). PR 2 changes the start to the button.
- **S17.** For PR 2, not now: a start answered 404 re-reads the list, and is not found only if that answers 404 too; at most 30 students ticked; a "Closed" badge; the running session is reached from the lesson page by the 409 message; the banner is its own requirement R15.
- **S18.** A failed second read after a foreign `sessionId` changes nothing; a lesson 404 during an active session shows the preview's "lesson not found" text without a link; the ended and not-found states have no back link (they have their own link); no participants shows "Connected: 0 of 0". S3 also departs from the issue.

### After the spec critic (round 1)

- F1: the e2e starts the session through the API, then opens the student's `EventSource` and waits for its `state`, then reads the teacher page.
- F2: the lost, ended and not-found notices stand after the back link and the `h1` at every width.
- F3: a `src/ui` head component of the live page lays out the head with existing spacing tokens; pages set no class.
- F4: the participants panel's section is the named tab stop that scrolls; `StateList` gets an opt-out of its own scroll box and tab stop, used only here; `AllStudentsDialog` is unchanged.
- F5: 3 full screens and crops of the other states.
- F6: a session retry answered 404 or with `endedAt` puts focus on the `h1`.
- F7: an admin is sent to `/admin`.
- F8: `web-client` R50 is MODIFIED to name the end confirmation.
- F9: while the lesson title is unknown the back link reads with `parts.pageTitleFallback`.
- F10: the "End live lesson" button, without its dialog, is part of task 2.3.
- Round 2: F11 (the 30-student keyboard test is skipped on phones) and F12 (inset focus ring) are fixed. F13 (no crop for the pending session read and for a lesson 404) repeats the class of F5, so by the re-review rule the shot list stays as it is and the cause is recorded on #1059.

### During the implementation

- R2-S1 wording: `lang="ru"` belongs to the shown item. The part heading has no `lang`, as on the preview page, whose render the live page shares. The code follows the preview; only the sentence of the scenario is made exact.
- R2-S5 gains a line: a second read answered 404 closes an open end confirmation and puts focus on the `h1` when it removed the focused element (code review F2; R3 already asks for the focus).
- "Students do not see what you enter here." is shown only when the lesson has parts: with the lesson loading, failed, not found or empty there is nothing to enter (visual review F2).
- When focus is already on `<body>` and the lesson ends elsewhere, focus goes to the `h1` too: the page cannot tell it from a removed element, and nothing of the teacher is lost.

### Research angles

- UI (`frontend-researcher`): the split is right and almost everything is reusable; the preview's lesson render is not yet a component; the backend gives no lesson title with a session and no event when a participant is removed.
- Existing tests at risk (#504): the new route breaks nothing; the lesson page head button and the `/teacher` poll of PR 2 do.
- Backend contract, checked in code: the session read also answers after the end (`endedAt` set); end is idempotent; `ended` also reaches the teacher's own streams; a deleted lesson makes the read 404.

## What Changes

- New page `/teacher/live/:sessionId` for teachers: lesson title, start time, participants with connected marks, the lesson as the preview shows it (local state only), "End live lesson" with a confirmation, and the loading, error, not-found, ended, lost and restored states.
- The lesson render of the preview page becomes a shared component; the preview page behaves the same.
- New strings in `en` and `ru`.

## Out of scope

- PR 2 (`ui-live-start`): the start dialog, the lesson page button, the `/teacher` banner and polling (`web-live-lesson` R1 and R15).
- The group shortcut (#606), the student page (#505), answer counters (#506), follow controls (#507), drafts.
- Backend changes, including an event for a removed participant.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-live-lesson`: adds R2 (the teacher's page of a running live lesson) and R3 (ending it, and its connection). No existing requirement of it changes.
- `web-client`: R50 (confirmation dialogs) is MODIFIED: "end a live lesson" joins the lists of R50-S1 and R50-S4.

## Impact

- `frontend/src`: new page, new `api/liveSessions.ts`, a route in `App.tsx`, `LessonParts` extracted from `LessonPreviewPage`, new `ui/LiveHead` and `ui/LiveParticipants`, small additions to `useLessonPreview`, `StateList` and `ConfirmCloseDialog`, `i18n/en.json` and `ru.json`.
- `frontend/e2e`: one new spec file.
- Uses existing endpoints `GET /api/teacher/live-sessions/{id}`, `POST .../end`, `GET .../events` and the preview's reads. No backend change, no migration, no new dependency. `web-live-lesson` is already in `FRONTEND_CAPABILITIES`.
