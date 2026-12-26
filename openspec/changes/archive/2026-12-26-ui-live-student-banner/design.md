# Design

## Context

See `proposal.md`. Paths are under `frontend/src/`.

- `ui/AppFrame.tsx` is the layout route of every signed-in page; `/join`, `/verify-email` and `/set-password` sit under `PublicFrame`.
- `pages/CoursesPage.tsx` holds the teacher's read (`readLive`) on `pages/usePolling.ts`; `api/liveSessions.ts` already has `getStudentLiveSession`.
- Bars on student pages: the fixed tab bar below 64rem, the sticky `HomeworkBar`, the sticky homework side panel. `ui/keepFieldClear.ts` scrolls a focused control clear on the homework page; WebKit ignores `scroll-padding` for a focused field. The lesson page has no such hook. `ui/useReservedBottomBar.ts` sets `scroll-padding-bottom` from one bar; `ui/translateAnchor.ts` reads the first `[data-bottom-bar]`.

## Goals / Non-Goals

**Goals:** one place for the bar; no page code per student page; no content moves.

**Non-Goals:** see "Out of scope". No Flyway migration, no backend change, no new dependency.

## Decisions

### D1. One banner in the signed-in frame

`App` gives `AppFrame` a `banner` node (`pages/StudentLiveBanner`); the frame renders it after `.column` and before the phone tab bar, outside `.column` (O10), only for `STUDENT` (`ui/` shows, `pages/` calls the API). As a later sibling of the outlet's column its read is sent after the page's own reads, so it takes no mocked answer meant for a page. `StudentLiveBanner` renders nothing on `/student/live` (`useMatch`), so the poll is not mounted there and reads at once on return (O3). The polling part is keyed by the user id (O4). The frame stays mounted over page changes, and the React slots of the column and of the bar are the same below and above 64rem, so nothing remounts and the state is kept.

Alternatives: a banner in each page (many places, a new read on every page change); a top bar (moves content or covers the title); a rail item (too narrow for a title); a reserved slot (permanent empty space). Rejected for those reasons.

### D2. The poll is shared

`pages/useLiveSessionPoll.ts`: `useLiveSessionPoll(read(signal), beforeClear()) -> session | null`, holding the 10 s abort, the mounted check, the silent catch and `usePolling(true, ..., { intervalMs: 15000, now: true })`. `beforeClear` runs before the render that removes the session, so each page moves focus its own way (the banner with `preventScroll`, `/teacher` as before). `CoursesPage` behaves the same.

### D3. Announcement

The status region (`StatusMessage tone="neutral"`) is rendered while there is no session. Its content is keyed by the session id, so another session, also with the same title, is new content and the same session changes no DOM (M6). Alternative: the text alone, which would leave a new session with the same title unsaid.

### D4. Bar and stacking

`ui/LiveSessionBanner` gets a `bottom` variant: a wrapper with the status region and the "Join" `ButtonLink` (O10, O13).

- Short windows (at most 30rem high), so that the bars leave room for the content:
  - from 40rem to below 64rem wide the bar is one row, "Join" beside the text, and `HomeworkBar` is one row too;
  - below 40rem wide (R4-S31) the bar is `position: static` at the end of the page. `ui/LiveSessionBanner` reads the query with `useMediaQuery` and then sets no `--live-bar-height`, reserves nothing (no `data-bottom-bar`) and tells the frame nothing. The element and its content stay, so a switch says nothing twice.
- `position: fixed`, as the tab bar is; `inset-block-end: var(--tabbar-occupied-height)` below 64rem and `0` from 64rem. It spans the main column: inline start `0` below 64rem and `var(--rail-width)` from 64rem, inline end `0`.
- It stands outside `.column`: `.column` is a size container, which can contain fixed descendants.
- `ui/AppFrame.module.css` adds `--live-bar-height` as the end padding of the main area, `.column`, which serves both layouts (below 64rem the tab bar's padding of `.withTabs` stays as it is), so the page grows at its end only. It is not put on `.withRail`: the rail is `100vh` tall, so padding there would make a short page scroll.
- While the bar is filled, its measured height is set on the root as `--live-bar-height` (as the tab bar's clearance is set); it is removed when it goes. `HomeworkBar` adds it to its offset. The homework panel's `max-block-size` subtracts it in both rules of `HomeworkLayout.module.css`: `100dvh`, and `100dvh` minus the tab bar below 64rem.
- The pages that stretch to the window (the four `min-block-size` rules of `ui/Page.module.css` `.lesson` and `ui/HomeworkLayout.module.css` `.main`) subtract `--live-bar-height`, so a short lesson or homework page gets no scrollbar. Below 64rem the homework panel's `max-block-size` also subtracts `--topbar-height`, so at the top of the page none of its content is under the bar (at most about 5px of its empty end padding is). This and the one-row homework bar of a short window also apply with no live lesson (code F6): the panel is 56px shorter there and no longer runs under the window's edge at the top of the page.
- While the bar is fixed and shown, `ui/AppFrame.module.css` gives the column's controls `scroll-margin-block: var(--space-adjacent)` (`.column:has(+ [data-bottom-bar])`), as the homework page has: room for the focus ring.
- From 64rem the content starts at the inline start of a left-aligned page's `main` content (`--space-page` after the rail), on every page, also where the text is centred (lesson, homework): the bar belongs to the frame. The text is at most `--reading-width` wide and "Join" follows it after `--space-button-gap`.

Alternatives: a sticky `bottom` bar (it stands mid-window on a short page); full-height flex columns around a sticky bar (they change the width of every page). Rejected for those reasons.

### D5. Shared bar rules

`useReservedBottomBar` reserves the sum of all `[data-bottom-bar]` heights (plus the tab bar's below 64rem) and releases what goes. Only the filled banner carries the attribute. `translateAnchor` takes the highest of the shown bars.

### D6. Focus, scroll, early tap

- Gone while "Join" has focus: focus `main h1`, else `main`, with `preventScroll: true`.
- Appearing, or becoming fixed again after a small window (not a later text change): the focused element is scrolled once with `scrollIntoView({ block: 'nearest' })` when it is covered, after `--live-bar-height` is applied and the reservation is set, so `scroll-padding-bottom` clears all bars. Covered (O12): it is inside `.column`, is not `main`, is not in a sticky or fixed box (as `isPinned` of `keepFieldClear.ts`), and its box overlaps the box of any shown bottom bar (live bar, homework bar). A field scrolled out of the window overlaps none. Nothing is scrolled while a `dialog[open]` exists (O5). "Its bottom is below the live bar's top" is rejected: it is true for a field scrolled out of view and misses one under the displaced homework bar.
- Focus under a shown bar (O11): `AppFrame` uses `useKeepFieldClear` on its column with `targets: 'controls'` and the release events of `HomeworkLayout`, and calls its `onFocus` only while the bar is shown, which the banner tells the frame. `onPointerDown` and the release listeners of the hook always run, for every role (`onKeyDown` is not attached: `keydown` is one of the release events), so a press that began before the bar appeared is known. The condition is in the frame, because the hook has no switch of its own; no bar is ever shown to a teacher or an admin, so nothing scrolls there. It scrolls nothing while a press is under way and skips pinned boxes. On the homework page its own hook also runs; a second `nearest` scroll moves nothing.
- Early tap (O2, O17): `ui/LiveSessionBanner` listens on the document for `pointerdown` and the release events. A press under way when the bar appears is marked, and only its click on "Join" is stopped; the mark ends with that click, a click outside the bar, `pointercancel`, `keydown` or a new `pointerdown`. A click whose press was never seen joins (R4-S23). `onClick` leaves modified and middle clicks and a click with `detail` 0 alone.

### D7. Test default

As O1: one `vi.mock` in `test-setup.ts`, `vi.unmock` in the three files that need the real read. No test hook in production code.

### D8. The token

`--live-bar-height: 0px` in `styles/tokens.css`. It must be declared there (`web-client` R25) and therefore R24 is MODIFIED. A variable only in a module would break R25; an inline offset on the homework bar would couple the two bars in code.

## How layout scenarios are proven

jsdom has no layout. These scenarios cannot be measured by Vitest:

| Scenario | Vitest proves | What else proves it |
|---|---|---|
| R4-S13 (no scroll) | `focus` called with `preventScroll: true` | live check (keyboard) |
| R4-S19 | DOM place after the column, fixed position, offsets and the frame's end padding in the CSS, no scroll call | shots 1, 3; live check |
| R4-S20 | stubbed heights: reserve sum and release, `--live-bar-height`; the CSS offsets of the homework bar and panel | shot 2; live check 360 px; the 360 px check in the e2e if it adds no flake |
| R4-S21 | stubbed rects: the highest bar is taken | live check |
| R4-S22 | stubbed rects and positions, a stubbed `scrollIntoView` | live check (keyboard open on a phone) |
| R4-S23 | the event sequence pointerdown, appear, click | live check on a real phone |
| R4-S27 | the CSS has wrapping, no clamp, the full-width rule, the start padding, the text width and the gap | shots 1, 2, 4; live check |
| R4-S29 | focus events with a stubbed `scrollIntoView`, with and without the bar | live check (iOS, next-field control) |
| R4-S30 | fixed position, the frame's end padding, DOM place outside the column, the four minimum heights in the CSS | shot 1; e2e R4-S28 (bar at the window bottom); live check |
| R4-S31 | a stubbed media query: nothing reserved or scrolled, the same element and no mutation at a switch; the `static` rule in the CSS | live check (400% zoom) |

Not testable at all: that a screen reader says the text once and stays silent behind a dialog (O9). Live check.

## Risks / Trade-offs

- The bar covers the bottom strip of the window until the student scrolls → focus scrolled clear (D6), page grows at its end.
- In a very small window the student sees the bar only at the end of the page; a screen reader still says it (R4-S31).
- A page shorter than the window by less than the bar's height gets a scrollbar when the bar appears; with a classic scrollbar the content narrows by its width → accepted, live check.
- A test or spec that treats an unknown request as 401 logs the student out → O1, two e2e filters (`tasks.md`).
- The poll keeps an idle student login alive; "Join" drops unsent text without a question → "Engineer must look" (M7).
- A session ended elsewhere (401) now takes a typing student to login without a press, as for any request.
- "Join" lands on a session ended since the last read → the live page says so (O8).
- Homework page at 360 px in Russian: three bars take about a third of the window → live check.
- In a window at most 30rem high a very long title makes the live bar cover the homework bar at the top of the page, until it is scrolled → accepted (visual F6): the title is never cut (R4-S27).
- The title has no `lang` (O6), a gap against `design-code.md#Accessibility`.
- Behind an open dialog the text may not be announced (O9).
- While a lesson runs the live bar stands between the homework bar and the tab bar (R4-S20), so `web-homework` R16-S4 is MODIFIED to say that no live lesson is running (O15).

## UI design

### Screens touched

Every signed-in student page except `/student/live`: `/student`, course, lesson, homework list and page, teachers, dictionary, practice, `/profile`, not-found. `/teacher` behaves as before.

### Layout

In the DOM after the main column and before the phone tab bar, `position: fixed` at the bottom of the main column, also when the page is shorter than the window.

```
 >= 64rem                                   < 64rem
+------+-----------------------------+     +------------------------+
| rail | page content                |     | title bar              |
|      |                             |     | page content           |
|      +-----------------------------+     |------------------------|
|      | [homework bar]              |     | [homework bar]         |
|      +-----------------------------+     |------------------------|
|      | (i) Your teacher ... Join   |     | (i) Your teacher       |
+------+-----------------------------+     |     started a lesson:  |
                                           |     <title>            |
                                           | [ > Join             ] |
                                           |------------------------|
                                           | tab bar                |
                                           +------------------------+
```

### States per screen

- Empty (no session, 204), loading, read failed: nothing visible, no space.
- Success (running): the bar.
- Error: none shown.
- Disabled: none.
- Gone: bar removed; focus to the `h1` without scroll if it was inside.

### Copy

| Key | en | ru |
|---|---|---|
| `live.invite` | Your teacher started a lesson: {{title}} | Учитель начал онлайн-урок: {{title}} |
| `live.join` | Join | Присоединиться |

### A11y

- Focus order: after the page content; DOM order equals visual order.
- "Join" is a link (`ButtonLink`), reached by Tab, activated by Enter.
- One always-rendered polite status region; no `alert`. No focus move on appearance.
- Fixed bar reserved with `scroll-padding-bottom` and end padding; a covered or later focused control is scrolled clear, also on WebKit (WCAG 2.4.11, D6).

### Components and tokens

Reused: `ui/LiveSessionBanner` (new `bottom` variant), `StatusMessage tone="neutral"`, `ButtonLink` with `play`, `--color-divider`, `--border-width`, `--space-group`, `--space-inline`, `--space-page`, `--space-button-gap`, `--rail-width`, `--reading-width`, `--tabbar-occupied-height`. New: `--live-bar-height` (`0px`): none fits, the height varies with the title; `--action-bar-height` is fixed.

### Visual plan

Common: reuse `ui/LiveSessionBanner` with a `bottom` variant: a fixed wrapper after the main column holding `StatusMessage tone="neutral"` and `ButtonLink to="/student/live" icon="play"`. Surface fill, `--border-width` `--color-divider` top edge, `--space-group` padding, `--space-inline` gap, no shadow, no new radius. Styles only when filled.
New token: `--live-bar-height: 0px` (the measured height, set from code like the tab bar clearance).
Hierarchy: the page's own content and primary action stay first; the banner text second; "Join" is the one control of the bar, quiet weight.

- No session, loading, read failed, 204: nothing visible, no space.
- Running, >= 64rem: bar across the main column (right of the rail), one row; its content starts at the left edge of a left-aligned page's content (`--space-page`) on every page, lesson and homework included; text at most `--reading-width`, "Join" after `--space-button-gap`, not at the far right; wraps when long.
- Running, below 64rem: sits at `bottom: var(--tabbar-occupied-height)`; text on its own line(s), "Join" full width under it; wraps anywhere for long words.
- Short window (at most 30rem high): from 40rem to below 64rem wide one row, "Join" beside the text, and the homework bar one row; below 40rem wide the bar stands at the end of the page.
- Homework page with a send bar: order from the bottom: tab bar, live bar, homework bar. The homework bar stays sticky and its offset adds `--live-bar-height`; the side panel's `max-block-size` subtracts it at every width (both rules).
- Translate panel open: the sheet (`z-index: 3`) covers the bar below 64rem, as it covers the page.
- Title change (new session): text replaced in place, no motion.
- Gone: bar removed; focus to `h1` without scroll if it was inside.
- Short page: the bar stands at the bottom of the window, not under the content.
- Density: one compact banner, no heading, no close button, no motion.

### Live-check items

`S` is a student account, its teacher starts and ends the lesson in a second browser. "Running" means the lesson is started for `S`.

1. `/student/homework/<id>`, `S`, `ru`, 360 px, running, a homework with a send bar: tab bar, live bar, homework bar stack; the last field and "Send" can be scrolled clear (R4-S20).
2. `/student/courses/<courseId>/lessons/<lessonId>`, `S`, iOS Safari and Android Chrome, keyboard open in a field at the bottom, then start: the typed field is not covered, the caret stays (R4-S22).
3. The same route, `S`, iOS Safari, running, keyboard open: the next-field control moves to a field under the bar; it is scrolled clear (R4-S29).
4. `/student`, `S`, a real phone, finger held where the bar will stand, then released after it appears: no navigation; the next tap on "Join" opens the live page (R4-S23).
5. `/student/homework/<id>`, `S`, >= 64rem, running: select words just above the homework bar; the translate button covers neither bar (R4-S21).
6. `/student/courses/<courseId>/lessons/<lessonId>`, `S`, 1280 px, a long lesson scrolled to its middle, start then end: nothing above the bar moves, the scroll position stays, the last line can be scrolled clear (R4-S19).
7. `/student` with one course and `/student/teachers`, `S`, 360 px and 1920 px, running: a short page has the bar at the bottom of the window and no scrollbar (R4-S30).
8. `/student/vocabulary/practice`, `S`, running started mid-question: the options stay reachable.
9. `/student`, `S`, `ru`, 360 px, a lesson title of 200 characters: wraps in full, no horizontal scroll (R4-S27).
10. `/student`, `S`, running, network tab: one read per 15 s, none while the tab is hidden, one at focus; on `/student/live` none from the bar.
11. `/student`, `S`, a screen reader, start: said once per session, not at every read (R4-S15); "Join" activated by the screen reader opens the live page (R4-S23); with a dialog open on `/student/teachers` at start, the bar is there after it closes (O9).
12. `/student`, `S`, keyboard, running: Tab reaches "Join" after the page content; the teacher ends the lesson while it has focus, focus is on the title without a jump (R4-S13).
13. `/student`, `S`, the teacher ends and "Join" is pressed before the next read: the "no live lesson" text (R4-S25).
14. `/student/homework/<id>`, `S`, `ru`, 1280 and 1920 px, running: one row, its left edge as on Home, no overlap with the side panel (R4-S27).
15. `/student/homework/<id>`, `S`, `ru` and `en`, a phone held sideways (667x375, 740x360), running, a short and a 200-character title, keyboard closed and open: the live bar and the homework bar are one row each, and the focused field can be seen (R4-S27); with the long title the homework bar may be covered until the page is scrolled (R4-S20).
16. `/student/homework/<id>` and a lesson, `S`, 1280x1024 at 400% zoom, running: the bar is at the end of the page, a focused field is visible; zoom back while it runs, the bar is at the bottom again and not said twice (R4-S31).
17. `/student/homework/<id>`, `S`, 1000x700, running, page at its top: no content of the side panel is under the bar (R4-S20). A short lesson and homework at 1920x1080: no scrollbar (R4-S30).

### Shot list

1280x800, `en`. No "before" (the bar is new and absent without a session).

1. Full: `/student` (Home) with the bar: a short page, the bar at the window bottom; the left edge of the bar's content.
2. Full: homework page with the bar under the send bar (the stacking is the new risk; the left edge beside centred text).
3. Full: lesson page scrolled mid-lesson with the bar.
4. Crop: the bar with a long title (wrap).
5. Crop: the bar with keyboard focus on "Join" (a state of the changed component).

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- `design-code.md#Direction`: "A calm working tool"; accent "used rarely, for actions and place, never for status"; "Status is never colour alone"; "No dead space".
- `design-code.md#Components/Banner`: "success and neutral banners are `role="status"`"; "no shadow"; "A banner fills its column or container".
- `design-code.md#Space and shape`: "Shadow only on overlays: dialog, tooltip, menu, picker"; "Buttons never touch fields, cards or each other"; "Parents lay children out with `gap`"; "Transitions: background-color, border-color, color and opacity only".
- `design-code.md#Components/Lesson and homework (student)`: "Action bar: sticky at the bottom of the text area (above the tab bar on phones), a divider on top".
- `design-code.md#Components/Rail and phone tab bar`: bar of "2 to 4 columns, never more than 4".
- `design-code.md#States`: "A list of unknown height reserves no space"; "Space is reserved for what has a known height".
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; Russian is absorbed "with wrapping ..., not by truncating."
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "a view change focuses the new view's heading"; "Every sticky or fixed bottom bar ... reserves its height ... with `scroll-padding-bottom`".
- `design-code.md#Copy and languages`: "neutral, sentence case, second person, no apologies"; formal «вы»; action buttons are infinitives; "A name stays in the base case through a colon form"; non-breaking space after a one-letter word; always ё.
- `design-code.md#Departures from the project rules`: inline style only for "runtime geometry for overlays and phone tab bar clearance" (the bar height is a third case: add it to the PR's `design-code.md` text).
- `project-rules.md#Base rules`: pages "import no CSS and set no `className`: they use `src/ui/` components"; C3 reuse a token first; C6 reduced motion.
- `accessibility.md#Focus not obscured`: the focused element "must not be entirely hidden" by sticky content.
- `accessibility.md#Live regions`: "announce dynamic content changes without moving focus."
- `checklist.md#Focus States`: "Sticky headers/footers/overlays must not cover the focused element"; `#Safe Areas & Layout`: "Gaps use `--space-*` tokens".
- `visual-layout.md#Verify`: "Keyboard, touch and assistive-technology order agree with the visual order."
- Code, `ui/StatusMessage.tsx`: a neutral message "is announced only if its status region was in the page before it".
