# Proposal

## Why

A student now has a live lesson page (`/student/live`, PR 1 of #505), but nothing leads to it: it is reachable by url only. This PR (2 of 2) tells the student on every page that a live lesson is running and offers "Join". It closes #505.

## Clarifications

Unattended run.

### Decisions of the main agent (decided by the main agent on the engineer's delegation)

- **M1.** Scope: `web-live-lesson` R4 only (ADDED, one requirement). Frontend-only: no tests gate. This PR closes #505.
- **M2.** Placement: one `StudentLiveBanner` in `AppFrame` after `<Outlet>`, sticky at the bottom above the tab bar; the homework bar and its side panel stack above it. `useReservedBottomBar` adds up all bars; `translateAnchor` takes the highest bar. It appears and goes without moving content. (O10 replaces "sticky" and the place after `<Outlet>`.)
- **M3.** A focused element that the bar covers when it appears is scrolled clear once (`block: 'nearest'`); nothing else scrolls. A tap that began before the bar appeared must not press "Join". ("Nothing else scrolls": see O11. "Covers": see O12.)
- **M4.** "Join" is a `ButtonLink` with the `play` icon to `/student/live`. The title wraps, is never cut. Copy: "Your teacher started a lesson: {{title}}" / «Учитель начал онлайн-урок: {{title}}», "Join" / «Присоединиться».
- **M5.** `useLiveSessionPoll` moves out of `CoursesPage` and is shared; the existing tests of `CoursesPage` stay unchanged. 15 s after each answer, visible tab, window focus, one read at a time, 10 s abort, silent errors. No poll on `/student/live` in any of its states, none for a teacher, an admin or a page without login. A 401 behaves as for any request.
- **M6.** A banner that goes while "Join" has focus moves focus to the `main h1` without scrolling. One polite announcement per session; the same session again is silent, also after a page change (the banner lives in `AppFrame`).
- **M7.** No leave question on "Join": the lesson page has none either. Unsent text is lost as with any link. "Engineer must look": this, and the idle login that the poll keeps alive.
- **M8.** The tests at risk are named in `tasks.md`; one shared default is preferred over 46 edits.
- **M9.** One e2e on the real stack: a teacher starts a lesson, the student on Home sees the banner within 15 s, presses "Join", the live page opens; the teacher ends it and the banner is gone on Home. Own users; the session is ended.
- **M10.** The two `design-code.md` sentences go word for word into the PR block "Decisions to check". (O14 corrects the second sentence.)

### Decisions of the orchestrator (decided in the unattended run)

- **O1.** Shared test default: `src/test-setup.ts` gets one `vi.mock` of `./api/liveSessions` that keeps the real module (`importActual`) and replaces only `getStudentLiveSession` by "no session" (null). `vi.unmock` is added to the three files that need the real read: `api/liveSessions.test.ts`, `pages/StudentLivePage.test.tsx` and the new `pages/StudentLiveBanner.test.tsx`. The banner itself stays rendered (empty) in every other test, so the two assertions on status regions still change. Reason: 46 one-line edits become one place, and production code gets no test hook. Fallback, if the mock does not work with the `vmForks` pool: the 46 edits of the research.
- **O2.** Early tap: only the press already in progress when the bar appears is ignored on "Join" (no navigation, also when its click arrives after the bar is there). A press that starts afterwards, the keyboard and assistive technology always work, a modified click still opens a tab. How it is detected is up to the implementer.
- **O3.** Leaving the live page while the lesson still runs shows the banner again and says it again: the region is new content after a page without the banner. Accepted, a remembered session id would not change it cheaply.
- **O4.** Another student signing in within the same tab never sees the earlier student's banner: the state belongs to one user (key by user id).
- **O5.** The scroll of M3 is skipped while a modal dialog is open (its content is not under the bar) and when focus is on nothing.
- **O6.** The lesson title carries no `lang`: the session read has no course language, as on the live page. Logged as a known gap of `design-code.md#Accessibility`.
- **O7.** New token `--live-bar-height` (0px by default, measured in code): adding is allowed, no token is changed or removed.
- **O8.** A press on "Join" after the lesson ended: the live page says "There is no live lesson now." (R5-S6). No extra code.
- **O9.** The banner is not announced while a modal dialog is open (the page behind is inert); it stays there when the dialog closes. Accepted, live-check item.

### Decisions of the orchestrator after the spec critic, round 1 (unattended run)

- **O10** (F1; replaces "sticky" of M2, same visible result). The bar is `position: fixed` at the bottom, as the tab bar is, and is rendered by `AppFrame` after `.column` and before the phone tab bar, OUTSIDE `.column` (`.column` is a size container, which can contain fixed descendants). It spans the main column (inline start `--rail-width` from 64rem, 0 below). `AppFrame.module.css` adds `--live-bar-height` to the end padding of the main area in both layouts, so the page grows at its end only. Reason: a sticky bottom bar stands mid-window on a short page, and full-height flex columns would change the width of every page. The React slot of the bar and of `.column` stays the same over the 64rem switch, so nothing remounts.
- **O11** (F4). While the bar is shown, a control that gets focus later under a bar is kept clear the way the homework page does it: the existing `useKeepFieldClear` with `targets: 'controls'` on the frame's column, active only while the bar is shown. M3's "nothing else scrolls" is about the moment the bar appears, a poll and a text change. No scroll while a press is under way (the hook already does that).
- **O12** (F2, F3). "Covered" = the focused element is inside `.column`, is not `main`, is not in a sticky or fixed box, and its box overlaps the box of any shown bottom bar (live bar, homework bar) after `--live-bar-height` is applied. A field scrolled out of the window is not covered: no scroll.
- **O13** (F7). From 64rem the bar's content starts at the same inline start as a left-aligned page's `main` (Home, teachers, lists), on every page; "Join" follows the text after `--space-button-gap` and is not pushed to the far right; the text is at most `--reading-width` wide. On the lesson and homework pages, whose text is centred, the bar keeps this edge: it belongs to the frame, not to the page.
- **O14** (F8). The second `design-code.md` sentence of M10 is corrected, because "sticky" and "below no other bar" are wrong: "Live lesson bar: on every student page but the live page, fixed at the bottom of the main area: directly above the tab bar below 64rem, at the bottom of the window from 64rem; any other bottom bar (the homework action bar) stands above it; a neutral banner and "Join"; a divider on top, no shadow."
- **O15** (F9). `web-homework` R16 is MODIFIED: only S4 says that no live lesson is running; the rest word for word as on `main`.
- **O16** (F11). Shot 5 (360 px) is dropped, only desktop is shot; a crop of the bar with keyboard focus on "Join" takes its place. The 360 px state stays a live-check item.

### Decisions of the main agent after the code gate and visual review, round 1

Findings: `.agents/reports/ui-live-student-banner/code-gate-reviewer-1.md` and `visual-reviewer-1.md`.

- **O17** (code F1). Only a press that was already under way when the bar appeared is blocked. A click whose `pointerdown` was never seen (assistive technology) opens the live page.
- **O18** (visual F1). From 40rem to below 64rem wide and at most 30rem high the live bar is one row; so is the homework bar there, also with no live lesson. Below 64rem the homework panel beside the text is shorter by the title bar's height, also with no live lesson (visual F4, code F6).
- **O19** (visual F2). Below 40rem wide and at most 30rem high the bar stands at the end of the page, sets no height, reserves nothing and counts as no bottom bar. Cost: the student sees it only at the end of the page; the status region still says it.
- **O20** (visual F5). The `scroll-margin` for the focus ring applies only while the bar is shown; a page without it does not change.

### Research angles

- UI (`frontend-researcher`): one banner in the signed-in frame as a bottom bar, fixed as O10 says (no placement is at once always visible, covering nothing and moving nothing without a permanently reserved slot); the teacher's poll is reusable; three shared bar rules need the sum or the highest bar. A request on every student page puts existing tests at risk (`tasks.md`).
- Found while writing: `--live-bar-height` in `tokens.css` would make `web-client` R24 ("exactly the design-code token tables ... no other custom property") false, so R24 is MODIFIED to name it (follows from O7).

## What Changes

- Every signed-in student page but `/student/live` shows a bar at the bottom with the running lesson's title and "Join". It reads the current session as the teacher's start page does.
- The bar is fixed at the bottom of the main column, on short pages too; the page gets its height as extra end padding. In a very small window it stands at the end of the page instead (O19).
- While it is shown, a control that gets focus under a bar is scrolled clear.
- The homework send bar and its side panel stand above it; the reserved height is the sum of the bars; the translate button stands above the highest one.
- The poll of `CoursesPage` becomes a shared hook; the teacher's page behaves the same.
- New token `--live-bar-height`; two new strings in `en` and `ru`.

## Out of scope

- A leave question on "Join" with unsent answers (M7).
- Following the teacher (#507), answer counters (#506).
- Backend changes: the read `GET /api/student/live-session` exists. `lang` on the lesson title (O6).
- Editing `design-code.md` (its text goes into "Decisions to check").

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-live-lesson`: ADDED R4 (the student's banner with "Join"). No existing requirement of it changes. Its Purpose is updated at archive.
- `web-client`: MODIFIED R24, only to allow the token `--live-bar-height` (98 names).
- `web-homework`: MODIFIED R16, only its scenario S4, which now says that no live lesson is running (O15).

## Impact

- `frontend/src`: new `pages/StudentLiveBanner.tsx`, `pages/useLiveSessionPoll.ts`; changed `App.tsx`, `ui/AppFrame.tsx` and its CSS, `ui/LiveSessionBanner.tsx` and its CSS, `ui/useReservedBottomBar.ts`, `ui/keepFieldClear.ts` (shared release events, `revealCoveredFocus`), new `ui/liveBarShown.ts`, `ui/translateAnchor.ts`, `ui/HomeworkBar.module.css`, `ui/HomeworkLayout.module.css`, `pages/CoursesPage.tsx`, `styles/tokens.css`, `i18n/en.json`, `i18n/ru.json`, `ui/AppFrame.module.css`, `ui/Page.module.css`, `ui/useMediaQuery.ts`, `test-setup.ts`, `test-viewport.ts`.
- `frontend/e2e`: one added test in `liveLesson.spec.ts`, the poll left out of the requests of six item specs (`itemFreeText`, `itemLabelPictures`, `itemReorder`, `itemSort`, `itemTrueFalse`, `itemWordBox`), a helper in `studentSetup.ts`.
- One more request every 15 s from each open student tab; it keeps an idle login alive.
- No backend change, no migration, no new dependency. `web-live-lesson`, `web-client` and `web-homework` are already in `FRONTEND_CAPABILITIES`.
- Open PRs: #1209 will edit `App.tsx` and `frame.test.tsx`; #1198 and #1203 edit `en.json` and `ru.json`. #1210 changes `ui/keepFieldClear.ts` (drops its `enabled` argument) and `ui/HomeworkLayout.tsx` and is merged into this branch. None modifies `web-client` R24 or `web-homework` R16.
