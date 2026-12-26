# Proposal

## Why

The backend runs live sessions and the teacher has a page for them (#504), but a student has none. Issue #505 asks for the student's live page `/student/live` and a banner with "Join" on every student page. This is PR 1 of 2 and builds the page, so that the banner of PR 2 never leads nowhere.

## Clarifications

Unattended run.

### Decisions of the main agent (decided by the main agent on the engineer's delegation)

1. Frontend only, no tests gate. `web-live-lesson` R4-R6 are reserved, at most 4 ADDED. Over the size limit: two PRs, the live page first, then the banner with "Join". The issue stays open until both are merged.
2. The banner (PR 2) is on every student page except the live page: tab bar, sticky homework bar (`useReservedBottomBar`), focus at 360 px; nothing covered, nothing moves under the finger while typing or tapping. Poll: visible tab only, 15 s, at window focus, one at a time, silent errors, code shared with the teacher's poll. "Engineer must look": the poll keeps an idle student login alive.
3. (PR 2) Every Vitest file and e2e spec changed by the new request is listed and named in tasks; additions or exact updates only.
4. The live page shows the lesson through the existing lesson view; answers use the existing flow. `answer-updated {itemId}` comes also for the student's own change and in bursts: debounce, re-read, never overwrite a focused or dirty input or an answer in flight. Connection lost: answer buttons keep working. After `ended`: read-only with the message, no redirect; typed and unsent text must not vanish without a word.
5. Cases: access closed during the session, lesson deleted, a new session while the old page is open, two tabs, several courses, 401 in the poll.
6. The translate control works on the live page through the shared item frame: scenario and test here; check the `lessonId`, `courseId`, `itemId` it sends.
7. The student never sees other participants, neither in the UI nor in what the page keeps from a payload.
8. #506 and #507 extend this page (follow the teacher, focus an item).
9. Reconnect, end, `EventSource` errors: Vitest with `frontend/src/test-eventsource.ts` and fake timers. E2e on the real stack with its own users, ends its session.
10. One live region per page, no double announcement. `en`, `ru`, 360 px, keyboard. No new dependency, token, radius or shadow.

### Decisions of the orchestrator (in the unattended run)

- **S1. Split.** This PR (`ui-live-student`) is the live page `/student/live`: R5 and R6. The second PR (`ui-live-student-banner`) is R4, the banner and poll on every student page. Reason: a new page plus a banner on every page is above "one page or one dialog flow"; page first, so no button leads nowhere. Until PR 2 the page is reachable by url only.
- **S2.** 2 ADDED (`web-live-lesson` R5 the live page, R6 lost, restored, ended and re-reads) and MODIFIED `web-translate` R1 (adds the live lesson page; new scenario R1-S26).
- **S3.** Extraction: `pages/useStudentLesson.ts` (load, retry, probe, recheck, course) and `pages/StudentLessonParts.tsx` (items, sections, `TranslateProvider`) out of `StudentLessonPage`, whose behaviour does not change. #507 adds optional props later; nothing is added for it now (#506 is teacher only).
- **S4.** Presence comes from the stream only (first `state` and `presence-changed`), no `GET .../presence` (departs from the issue; one ordered source, as on the teacher page). Text "Teacher connected" / "Teacher not connected", not announced.
- **S5.** No session (204 on load): "There is no live lesson now." and a link to Home (departs from the issue: a 204 has no course id, and after a fresh load the page cannot know that a lesson ended). The page does not poll here; PR 2 decides whether the banner's poll runs in this state.
- **S6.** One ended state for every cause (`ended` event, session read, foreign session, access closed, lesson deleted, 404 of a re-read or of a send's re-check). Notice "The live lesson has ended."; the loaded lesson stays, read-only; link "Go to the lesson"; no redirect; the teacher line goes. Latched by the page, the stream is closed. The page never says why (the hook gives no cause).
- **S7.** Unsent at the end: typed values stay visible in the disabled fields and the notice adds "Some answers were not sent. They stay on this page until you leave it. You may be able to send them from the lesson page." No leave guard. A send in flight at the end finishes: a success shows its result and the sentence goes when nothing is unsaved; a failure keeps it.
- **S8.** Focus at the end: to the `h1` when focus was on a control that became disabled or went away, or on `<body>`; else not moved.
- **S9.** A 404 while the page is live never replaces the loaded lesson with "not available". Only a 404 of the first lesson load shows the lesson page's "not available" text with the link to the course.
- **S10.** The answers are re-read on every `state`, every `answer-updated`, window focus and return to the tab; one debounce of 300 ms for all, one read at a time, a trigger during a read runs one more after it, aborted after 10 s, a failure silent. A read that started before the student's own send or restart was stored is dropped and repeated. Applied in place: no remount, no typed value, pick, caret or focus changes. The lesson content is not re-read (departs from the issue: new content could refit typed values). If the first answers read failed, a later good read opens the fields by a remount.
- **S11.** A teacher's verdict or comment that arrives is announced once in the page's region: "Your teacher reviewed an answer."; a teacher's reset with the item-restart text. The student's own change is never announced by the page.
- **S12.** "Start the lesson again" is not on the live page. The item's own restart stays.
- **S13.** `state.sessionId` differs from the session read before any state was adopted: the session is read again and the lesson is keyed by the new session. After adoption another session ends the page.
- **S14.** Two tabs, several courses: no special code; the session's `courseId` is used. A 401 leads to the login page.
- **S15.** `StudentLiveSession` without participants, built field by field; of `presence` only `teacherConnected` is kept.
- **S16.** Keep out of files of PR #1141: `AnswerFrame.tsx` (one exception, C1), `studentLessons.ts`, `RestartDialog.tsx`, `StudentLessonPage.test.tsx`. Known limits, logged and not fixed (design.md "Risks").
- **S17.** Words in `en` and `ru` as in the UI research: "Teacher connected" / «Учитель в сети», «Учитель не в сети».
- **S18.** E2e: one test in `frontend/e2e/liveLesson.spec.ts`: own users, start through the API, `/student/live` by url, send by keyboard, teacher verdict and comment without a reload, teacher ends, read-only. PR 2 adds the banner and "Join".
- **S19.** Shot list: the 6 shots of the research, the 360 px one included.
- **S20.** Existing tests changed by the poll on student pages belong to PR 2 and are listed there. This PR changes no existing test except additions.
- **S21.** An open "Answer this item again?" dialog stays open when the lesson ends; its confirm works as on the lesson page and the item then shows read-only and empty; focus is not moved while it is in the dialog. A 404 of the live page's lesson check latches the end and answers "failed" to the caller, also when already ended, so the dialog shows "The answer could not be removed. Try again." and can be cancelled. A send answered 404 still ends the page.
- **S22.** After the end nothing is re-read: a waiting or running re-read is dropped, focus and tab return start none.
- **S23.** A foreign first `state`: the second session read answering 204 gives the ended state when a lesson is loaded, else the "no live lesson" state. A failed one keeps the loaded lesson with the session read error and "Try again" above it. A successful one replaces the old lesson, typed text included (logged limit).

### Decisions on the spec critique (in the unattended run)

- **F1.** At the end the fields are disabled and no answer button is shown.
- **F2.** See S21.
- **F3.** The unsent sentence of S7, true also for a closed or deleted lesson and a locked or used-up item.
- **F4.** One page message, set by whichever source changed last, with no fallback to an older text.
- **F5.** Optional props of `StudentLessonParts`, used by the live page only, report the frame's own re-read and an own removal from its start.
- **F6.** A reload by the person's own press ("Reload" of a frame or of a word list, a restart's reload) that succeeds remounts the lesson as on the lesson page (logged limit); a failed one keeps the loaded lesson with the typed values and shows the load error with "Try again" above it; a 404 ends the page.
- **F7.** A trigger during a load runs one re-read after it; a load or a retry drops re-reads started before it. When the end comes before the lesson has loaded, the load finishes and the lesson shows read-only; a 404 of it leaves the ended notice alone, without the "not available" text and the lesson link; a failed one keeps its "Try again".
- **F8.** After a re-read is applied, when focus was in the page's content and fell to `<body>` because its control went or became disabled, the `h1` is focused without scrolling. A restart dialog closed after the end stays a logged limit.
- **F9.** A scenario for "Add" of a word list on the live page. No delta of `web-item-wordlist`.
- **F10.** A review is announced when any `answer-updated` came since the last applied re-read, whatever started the read.
- **F11.** See S23.
- **F12.** `web-translate` R1 keeps "to the translate endpoint"; two wordings are shortened for the 500 character limit (design.md).
- **F13.** The ended notice is one status text; when the unsent sentence goes, the shorter text is read again.
- **F14.** The e2e task names the keyboard send and both waits.
- **F15.** A reload whose answers read alone fails is a failed reload, "Try again" after a failed one included.
- **F16.** The "removed by this tab" mark is also cleared when the item's next entry is stored.
- **F17.** No re-read runs without a loaded lesson.
- **F18.** Each task slice lists only the scenarios it can prove.
- **F19.** The focus rule after a re-read covers a control that became disabled.

### Decisions after the build (decided by the main agent on the engineer's delegation)

- **C1.** R6-S14 also holds when the answers read after a send failed and the item shows its result with "Try again": one minimal optional prop of `ui/AnswerFrame.tsx` (`removedSave`) drops that state, and the page keeps the saved items that no applied page read has covered yet.
- **C2.** A review and a reset seen in one read: only the reset is said (one page message). R6 does not promise both; known limit.
- **C3.** Known limit: a change applied while the connection is lost is shown and not announced later. A teacher's reset first seen by the item's own read right after a send is announced by the next re-read after an `answer-updated`.
- **C4.** While the session error of a second session read stands, the kept lesson's own error keeps its text and has no "Try again", so the page has one page-level "Try again" (R5-S17). While the second read is pending or failed, the old lesson is not re-read and a 404 of its send or reload does not end the page.

### Research angles

- Backend contract (read from the code, nothing run): the student routes give no participants and no presence of other students; closed access sends no `ended`, the stream closes and the session read answers 204; `answer-updated` also echoes the student's own change, unordered and with no replay; an answer `PUT` still works after the end while the lesson is open, so read-only is UI only.
- UI (`frontend-researcher`): the item stack, the stream hook and `LiveHead` are reusable after extracting the lesson load and the parts render; the lesson page's load remounts every item and would drop typed text, so re-reads replace the answers in place. No new component style or token.

## What Changes

- New page `/student/live` for students: the running live lesson with its title, start time, the teacher's presence and the lesson, answered as on the lesson page; loading, error, none, not-available, lost, restored and ended states.
- The answers are re-read while it runs; a teacher's review or reset is announced.
- The load and the parts render of `StudentLessonPage` become shared code; the lesson page behaves the same.
- Translate works on the live page.
- New strings in `en` and `ru`.

## Out of scope

- PR 2 (`ui-live-student-banner`): `web-live-lesson` R4, the banner with "Join" and the poll on every student page, and the existing tests that the poll changes. **#505 stays open until PR 2 is merged.**
- Following the teacher (#507), answer counters (#506), drafts.
- Backend changes, including a read-only rule for answers after the end.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-live-lesson`: adds R5 (the student's live page) and R6 (its connection, end and answer changes). No existing requirement of it changes. Its Purpose is updated at archive.
- `web-translate`: R1 is MODIFIED to name the live lesson page; new scenario R1-S26.

## Impact

- `frontend/src`: new `pages/StudentLivePage.tsx`, `pages/useStudentLesson.ts`, `pages/StudentLessonParts.tsx`; changed `pages/StudentLessonPage.tsx` (extraction), `api/liveSessions.ts`, `App.tsx`, `i18n/en.json` and `ru.json`, and one optional prop of `ui/AnswerFrame.tsx` (lesson page and homework unchanged).
- `frontend/e2e/liveLesson.spec.ts`: one added test.
- Uses existing endpoints only. No backend change, no migration, no new dependency. `web-live-lesson` and `web-translate` are already in `FRONTEND_CAPABILITIES`.
- Open PR #1141 touches `AnswerFrame`, `studentLessons.ts`, `RestartDialog` and `StudentLessonPage.test.tsx`; this change edits none of them but `AnswerFrame`, away from the lines #1141 changes. #1141, #1142 and #1186 also edit `en.json` and `ru.json`.
