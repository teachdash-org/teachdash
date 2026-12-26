# Design

## Context

See `proposal.md`. Paths are under `frontend/src/`.

- `ui/AppFrame.tsx` is the layout route of every signed-in page; `/join`, `/verify-email` and `/set-password` sit under `PublicFrame`.
- `pages/CoursesPage.tsx` holds the teacher's read (`readLive`) on `pages/usePolling.ts`; `api/liveSessions.ts` already has `getStudentLiveSession`.
- Bars on student pages: the fixed tab bar below 64rem, the sticky `HomeworkBar`, the sticky homework side panel. `ui/useReservedBottomBar.ts` sets `scroll-padding-bottom` from one bar; `ui/translateAnchor.ts` reads the first `[data-bottom-bar]`.

## Goals / Non-Goals

**Goals:** one place for the bar; no page code per student page; no content moves.

**Non-Goals:** see "Out of scope". No Flyway migration, no backend change, no new dependency.

## Decisions

### D1. One banner in the signed-in frame

`App` gives `AppFrame` a `banner` node (`pages/StudentLiveBanner`); the frame renders it after `<Outlet>` inside `.column`, only for `STUDENT` (`ui/` shows, `pages/` calls the API). After `<Outlet>` its read is sent after the page's own reads, so it takes no mocked answer meant for a page. `StudentLiveBanner` renders nothing on `/student/live` (`useMatch`), so the poll is not mounted there and reads at once on return (O3). The polling part is keyed by the user id (O4). The frame stays mounted over page changes and over the 64rem switch, so the state is kept.

Alternatives: a banner in each page (many places, a new read on every page change); a top bar (moves content or covers the title); a rail item (too narrow for a title); a reserved slot (permanent empty space). Rejected for those reasons.

### D2. The poll is shared

`pages/useLiveSessionPoll.ts`: `useLiveSessionPoll(read(signal), beforeClear()) -> session | null`, holding the 10 s abort, the mounted check, the silent catch and `usePolling(true, ..., { intervalMs: 15000, now: true })`. `beforeClear` runs before the render that removes the session, so each page moves focus its own way (the banner with `preventScroll`, `/teacher` as before). `CoursesPage` behaves the same.

### D3. Announcement

The status region (`StatusMessage tone="neutral"`) is rendered while there is no session. Its content is keyed by the session id, so another session, also with the same title, is new content and the same session changes no DOM (M6). Alternative: the text alone, which would leave a new session with the same title unsaid.

### D4. Bar and stacking

`ui/LiveSessionBanner` gets a `bottom` variant: wrapper with the status region and the "Join" `ButtonLink`, sticky at `bottom: var(--tabbar-occupied-height)` below 64rem and `0` above. While it is filled, its measured height is set on the root as `--live-bar-height` (as the tab bar's clearance is set); it is removed when it goes. `HomeworkBar` adds it to its offset and the homework panel's `max-block-size` subtracts it.

### D5. Shared bar rules

`useReservedBottomBar` reserves the sum of all `[data-bottom-bar]` heights (plus the tab bar's below 64rem) and releases what goes. Only the filled banner carries the attribute. `translateAnchor` takes the highest of the shown bars.

### D6. Focus, scroll, early tap

- Gone while "Join" has focus: focus `main h1`, else `main`, with `preventScroll: true`.
- Appearing (not a later text change): when the focused element is not `body`, is outside the bar, no `dialog[open]` exists and its bottom is below the bar's top, `scrollIntoView({ block: 'nearest' })` once, after the reservation is set, so `scroll-padding-bottom` clears all bars (O5).
- Early tap (O2): the implementer chooses the detection. Observable rule in R4-S23; `onClick` must leave modified and middle clicks alone, and a click with no pointer press (`detail` 0) always works.

### D7. Test default

As O1: one `vi.mock` in `test-setup.ts`, `vi.unmock` in the three files that need the real read. No test hook in production code.

### D8. The token

`--live-bar-height: 0px` in `styles/tokens.css`. It must be declared there (`web-client` R25) and therefore R24 is MODIFIED. A variable only in a module would break R25; an inline offset on the homework bar would couple the two bars in code.

## How layout scenarios are proven

jsdom has no layout. These scenarios cannot be measured by Vitest:

| Scenario | Vitest proves | What else proves it |
|---|---|---|
| R4-S13 (no scroll) | `focus` called with `preventScroll: true` | live check (keyboard) |
| R4-S19 | DOM order after `main`, sticky and offset declarations in the CSS, no scroll call | shots 1, 3; live check |
| R4-S20 | stubbed heights: reserve sum and release, `--live-bar-height`; the CSS offsets of the homework bar and panel | shots 2, 5; live check 360 px; the 360 px check in the e2e if it adds no flake |
| R4-S21 | stubbed rects: the highest bar is taken | live check |
| R4-S22 | stubbed rects and a stubbed `scrollIntoView` | live check (keyboard open on a phone) |
| R4-S23 | the event sequence pointerdown, appear, click | live check on a real phone |
| R4-S27 | the CSS has wrapping, no clamp and the full-width rule | shots 4, 5; live check |

Not testable at all: that a screen reader says the text once and stays silent behind a dialog (O9). Live check.

## Risks / Trade-offs

- The bar covers the bottom strip of the window until the student scrolls → focused field scrolled clear (D6), page grows at its end.
- A page exactly as high as the window gets a scrollbar when the bar appears; with a classic scrollbar the content narrows by its width → accepted, live check.
- A test or spec that treats an unknown request as 401 logs the student out → O1, two e2e filters (`tasks.md`).
- The poll keeps an idle student login alive; "Join" drops unsent text without a question → "Engineer must look" (M7).
- A session ended elsewhere (401) now takes a typing student to login without a press, as for any request.
- "Join" lands on a session ended since the last read → the live page says so (O8).
- Homework page at 360 px in Russian: three bars take about a third of the window → shot 5.
- The title has no `lang` (O6), a gap against `design-code.md#Accessibility`.
- Behind an open dialog the text may not be announced (O9).
- `web-homework` R16-S4 says the homework bar is "directly above the tab bar": it holds with no live lesson. While one runs the live bar is between them (R4-S20); the requirement R16 ("above the tab bar") stays true.

## UI design

### Screens touched

Every signed-in student page except `/student/live`: `/student`, course, lesson, homework list and page, teachers, dictionary, practice, `/profile`, not-found. `/teacher` behaves as before.

### Layout

In the DOM after `main`, `position: sticky` at the bottom of the main column.

```
 >= 64rem                                   < 64rem
+------+-----------------------------+     +------------------------+
| rail | page content                |     | title bar              |
|      |                             |     | page content           |
|      +-----------------------------+     |------------------------|
|      | [homework bar]              |     | [homework bar]         |
|      +-----------------------------+     |------------------------|
|      | (i) Your teacher ...  Join  |     | (i) Your teacher       |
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
- Sticky bar reserved with `scroll-padding-bottom` (WCAG 2.4.11).

### Components and tokens

Reused: `ui/LiveSessionBanner` (new `bottom` variant), `StatusMessage tone="neutral"`, `ButtonLink` with `play`, `--color-divider`, `--border-width`, `--space-group`, `--space-inline`, `--reading-width`, `--tabbar-occupied-height`. New: `--live-bar-height` (`0px`): none fits, the height varies with the title; `--action-bar-height` is fixed.

### Visual plan

Common: reuse `ui/LiveSessionBanner` with a `bottom` variant: a wrapper after `main` holding `StatusMessage tone="neutral"` and `ButtonLink to="/student/live" icon="play"`. Surface fill, `--border-width` `--color-divider` top edge, `--space-group` padding, `--space-inline` gap, no shadow, no new radius. Styles only when filled.
New token: `--live-bar-height: 0px` (the measured height, set from code like the tab bar clearance).
Hierarchy: the page's own content and primary action stay first; the banner text second; "Join" is the one control of the bar, quiet weight.

- No session, loading, read failed, 204: nothing visible, no space.
- Running, >= 64rem: bar across the main column (right of the rail), content centred at `--reading-width`, text left, "Join" right, one row; wraps when long.
- Running, below 64rem: sits at `bottom: var(--tabbar-occupied-height)`; text on its own line(s), "Join" full width under it; wraps anywhere for long words.
- Homework page with a send bar: order from the bottom: tab bar, live bar, homework bar. The homework bar's offset adds `--live-bar-height`; the side panel's `max-block-size` subtracts it on wide.
- Translate panel open: the sheet (`z-index: 3`) covers the bar below 64rem, as it covers the page.
- Title change (new session): text replaced in place, no motion.
- Gone: bar removed; focus to `h1` without scroll if it was inside.
- Density: one compact banner, no heading, no close button, no motion.

### Live-check items

Student account, teacher in a second browser.

- 360 px `ru`, `/student/homework/<id>` with a send bar: three bars stack, the last field and "Send" can be scrolled clear (phone, locale; not shot).
- iOS Safari and Android Chrome, lesson page with the keyboard open: the bar appears; the typed field is not covered or moved (real device).
- `/student/vocabulary/practice`: bar appears mid-question; options stay reachable (timing).
- A 200-character title at 360 px (content extreme).
- Network tab: one read per 15 s, none while hidden, none on `/student/live`, one at focus.
- Screen reader: said once per session, not on every poll; with a dialog open (assistive technology).
- Keyboard: Tab reaches "Join" after the page content; teacher ends the lesson while it has focus, focus is on the title without a jump.
- "Join" after the teacher ended: the "no live lesson" text.
- 1280 and 1920 `ru`: one row, no overlap with the homework side panel.

### Shot list

1280x800, `en`. No "before" (the bar is new and absent without a session).

1. Full: `/student` (Home) with the bar.
2. Full: homework page with the bar under the send bar (the stacking is the new risk).
3. Full: lesson page scrolled mid-lesson with the bar.
4. Crop: the bar with a long title (wrap).
5. Crop, `ru` 360 px: homework page bottom with three bars. Extra to the desktop-only rule: narrowest width and longest copy at the only stacked layout; drop if not wanted.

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
