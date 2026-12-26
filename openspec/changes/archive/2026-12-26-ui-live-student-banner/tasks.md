# Tasks

Paths are under `frontend/src/` unless they start with `frontend/`. Each test title starts with its scenario ID. Each new or changed Vitest test is proven able to fail (break the code, see it fail for the right reason, restore, name the break in the report). A slice runs only its own Vitest files and `scripts/frontend-files <check|format|test> <file>...` on its changed files. No agent runs e2e.

## 1. Shared bar rules and the token

- [x] 1.1 Add `--live-bar-height: 0px` to `styles/tokens.css`; in `styles/tokens.test.ts` add it to the list (97 to 98, `[web-client/R24-S1]`, `[web-client/R24-S2]`). Verify with that file and `styles/cssRules.test.ts`.
- [x] 1.2 `ui/useReservedBottomBar.ts` reserves the sum of all shown bars and releases what goes; `ui/HomeworkBar.module.css` and the panel in `ui/HomeworkLayout.module.css` take `--live-bar-height` into account: the homework bar stays sticky and adds it to its offset; both `max-block-size` rules of the panel (`100dvh`, and `100dvh` minus the tab bar below 64rem) subtract it. Verify with a new test file `pages/StudentLiveBanner.test.tsx`: `[web-live-lesson/R4-S20]` with stubbed heights and the CSS text, both panel rules included (first as a bar-level test; `vi.unmock('../api/liveSessions')` is added in 2.3).
- [x] 1.3 `ui/translateAnchor.ts` takes the highest `[data-bottom-bar]`. Verify with `[web-live-lesson/R4-S21]` added to `ui/TranslatePanel.test.tsx`; its existing `[web-translate/R1-S22]` homework bar test (stubs `data-bottom-bar`) stays green unchanged.

## 2. The banner and the poll

- [x] 2.1 Move the read of `pages/CoursesPage.tsx` into `pages/useLiveSessionPoll.ts` (design D2). Verify: `pages/CoursesPage.test.tsx` and `pages/CoursesPageLive.test.tsx` pass unchanged.
- [x] 2.2 `pages/StudentLiveBanner.tsx`, the `bottom` variant of `ui/LiveSessionBanner.tsx` and its CSS, the `banner` prop of `ui/AppFrame.tsx` (rendered after `.column`, before the phone tab bar, the same slot in both layouts), the end padding of `.column` in `ui/AppFrame.module.css` (design D4), `App.tsx`, `live.invite` and `live.join` in `i18n/en.json` and `ru.json` (next to the `live` keys). The height is set as `--live-bar-height` while filled, and the filled bar uses `useReservedBottomBar`. Verify with 2.5.
- [x] 2.3 Test default (O1): in `test-setup.ts` one `vi.mock('./api/liveSessions', ...)` with `importActual`, replacing only `getStudentLiveSession` by `null`; `vi.unmock` in `api/liveSessions.test.ts`, `pages/StudentLivePage.test.tsx` and `pages/StudentLiveBanner.test.tsx`. Verify with those three files and `App.test.tsx`. Break proof: without one `vi.unmock` its real-read tests fail.
  - Fallback only if the mock does not work with the `vmForks` pool: add the route `'student/live-session': () => new Response(null, { status: 204 })` to the fetch stub of each of these 46 files: `App.test.tsx`, `frame.test.tsx`, `moreMenu.test.tsx`, `languageSwitch.test.tsx`, `auth/sessionEnded.test.tsx`; `items/dropdown/{Answer,StudentPage}`, `items/free-text/{Answer,StudentPage}`, `items/labelPictures/{AnswerPage,DragAnswerPage,Result,StoredAnswerPage}`, `items/matching/{Marks,Result,StudentPage}`, `items/numeric/{Answer,Send,StudentPage}`, `items/photo-answer/Frame`, `items/reorder/{Answer,Result,StudentPage}`, `items/sort/{Answer,Result,StudentPage}`, `items/test/{Answer,StudentPage}`, `items/true-false/{Answer,StudentPage}`, `items/voice-recording/{AnswerResult,Review}`, `items/wordBox/{Answer,StudentPage}`; `pages/{CabinetPage,PracticePage,StudentCoursePage,StudentHomeworkDoPage,StudentHomeworkPage,StudentLessonPage,StudentTeachersPage,VocabularyPage,translate,AdminTeacherPage,LessonPreviewPage,StudentResultsPage}` (all `.test.tsx`). Report which way was taken.
- [x] 2.4 Two assertion changes for the one added status region outside `main`: `pages/StudentTeachersPage.test.tsx` `status()` and its `findByRole('status')` look `within(screen.getByRole('main'))`; `pages/StudentLessonPage.test.tsx` the `querySelectorAll('[role="status"]')` count goes from 3 to 4, with a comment naming the banner. Verify with both files.
- [x] 2.5 In `pages/StudentLiveBanner.test.tsx` (fake timers, stubbed `document.hidden`, as `CoursesPageLive.test.tsx`): one test per scenario `R4-S1` to `R4-S18`, `R4-S24` to `R4-S26`. Verify the file passes.

## 3. Scroll, early tap and layout of the bar

- [x] 3.1 The one scroll of a covered focused element, "covered" as design D6 (O12, O5). Verify with `[web-live-lesson/R4-S22]` (stubbed rects and `scrollIntoView`), every run of it.
- [x] 3.2 The early tap (O2). Verify with `[web-live-lesson/R4-S23]`.
- [x] 3.3 Layout declarations of the bar: fixed position and offsets, wrapping, full-width "Join" below 64rem; from 64rem one row with the start edge, text width and gap of design D4. Verify with `[web-live-lesson/R4-S19]`, `[web-live-lesson/R4-S27]` and `[web-live-lesson/R4-S30]` (CSS text and DOM place; see design "How layout scenarios are proven"). The very small window (design D4, O19): verify with `[web-live-lesson/R4-S31]` (stubbed media query, a switch both ways).
- [x] 3.4 `useKeepFieldClear` on the frame's column (design D6, O11): only `onFocus` depends on the shown bar, presses are recorded all the time, for the lesson and homework pages. Verify with `[web-live-lesson/R4-S29]` (stubbed `scrollIntoView`; none without the bar, none for a press that began before the bar appeared).

## 4. E2e

- [x] 4.1 One test `[web-live-lesson/R4-S28]` in `frontend/e2e/liveLesson.spec.ts`, with `test.slow()`: own users, student on Home, wait for the course link, start through the API with the `startLive` fixture (ends the session also after a failure). Expect the bar with a timeout above 15 s, its bottom at the window's bottom, or at the tab bar's top where there is one. "Join" by `focus()` and Enter; wait for the lesson title as `h1` before going back to Home; on Home wait for the course link and see the bar shown again; then the teacher ends and the bar is gone, again with a timeout above 15 s. Wait for a page's own content before any `goto`. Add a 360 px check that the live bar, the homework bar and the tab bar do not overlap only if it needs no extra wait on timing; else leave it out and say so. Verify by reading it: waits for the state it reads, no macOS font or focus dependence, all 3 projects; `scripts/frontend-files check` passes.
- [x] 4.2 Leave the 15 s poll out of six request lists and counts: skip it (`isLivePoll` of `frontend/e2e/studentSetup.ts`) in the `itemFreeText`, `itemLabelPictures`, `itemReorder`, `itemSort`, `itemTrueFalse` and `itemWordBox` specs. Verify by reading them and `scripts/frontend-files check`.

## 5. Before the code gate

- [x] 5.1 Compare the scenarios with what was built, then run `scripts/full-build` once (in the background). Verify it is green, the scenario coverage check included.
- [x] 5.2 Write the PR block "Decisions to check" with "Engineer must look" (no leave question on "Join"; the poll keeps an idle student login alive) and the `design-code.md` texts below, and put the live-check items of design "UI design" into the PR block "Live check". Nobody edits `design-code.md`. Verify the first block holds the texts word for word and the second every item.
  - In `#Accessibility` "(phone tab bar, homework action bar, builder editor footer)" add "the student's live lesson bar".
  - After the "Action bar" line add "Live lesson bar: on every student page but the live page, fixed at the bottom of the main area: directly above the tab bar below 64rem, at the bottom of the window from 64rem (in a window below 40rem wide and at most 30rem high it stands at the end of the page instead); any other bottom bar (the homework action bar) stands above it; a neutral banner and "Join"; a divider on top, no shadow."
  - Departure for the bar height: in `#Departures from the project rules`, "Inline style", replace "runtime geometry for overlays and phone tab bar clearance" by "runtime geometry for overlays, phone tab bar clearance and the height of the student's live lesson bar".
  - In `#Tokens`, beside `--tabbar-occupied-height`, add the row "`--live-bar-height` | `0px` | the measured height of the student's live lesson bar, `0px` while there is none or it stands at the end of the page".
  - Note: the title carries no `lang` (O6).

## Workflow follow-up

- Code review gate (with the visual review of the shot list).
- Archive in the same PR; update the Purpose of `web-live-lesson` with the student's banner.
- Mark the PR ready for the final code owner review. The PR closes #505.
