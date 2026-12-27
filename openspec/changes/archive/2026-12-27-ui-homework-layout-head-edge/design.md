## Context

`HomeworkLayout` puts the panel beside the text when `main` is at least 59rem wide. While the window is below 64rem the head spans both columns again, so its padding `max(--space-page, (100% - --reading-width) / 2)` centres the reading width in the whole main area (W), while the text is centred in the first column, which is exactly 704px in the range. The `.noPanel > .head` override does the same. Result: the head starts at x = (W - 640) / 2, the text at x = 32 (see proposal.md "Research"). Values are computed from the CSS at a 16px root, not rendered.

| Window | Head x now | Text x now |
|---|---|---|
| 943 | 151.5 | 151.5 |
| 944 | 152 | 32 |
| 1023 | 191.5 | 32 |
| 1024 | 32 | 32 |

With a 15px classic scrollbar the affected range is 959 to 1023 instead of 944 to 1023.

## Goals / Non-Goals

**Goals:** one left edge for head and text in the range, on both pages of the layout; the head of the live page no wider than the text; a full-width title bar.

**Non-Goals:** any change below 59rem or from 64rem; any change of a page component.

## Decisions

**Symmetric `--space-page` padding in the range.** Inside `@container main (min-width: 59rem)` and `@media (max-width: 63.999rem)`, `.head` and `.noPanel > .head` get `margin-inline-end: 0; padding-inline: var(--space-page)`. This replaces the present `.noPanel > .head` block of that media query and must stay after the `.noPanel > .head, .noPanel > .text` rule. The head then starts at x=32, where column 1 centres the text.

**The padding stays symmetric.** The title bar spans `main` with `margin-inline: calc((100% - 100cqi) / 2)`, where `100%` is the head's content width. With equal start and end padding the bar starts at x=0; with start s and end e it is shifted by (s - e) / 2.

**The cap is on `LiveHead`.** `LiveHead.module.css` `.head` gets `max-inline-size: var(--reading-width)`, so its lines and banners end where the text column ends (x=672). At other widths the head's content is already at most 640px, and the same holds on the student's live page, the other user of `LiveHead`.

**Comments.** The comments beside the two rules are brought in line with them.

Rejected:
- No cap: head lines and banners would run to W - 32 (991 at 1023), wider than the text.
- A cap as `.head > * + *` in the layout: one file, but it relies on the title bar being the first child.
- Asymmetric padding (end = `100% - 672px`), or the head in column 1: both shift or shorten the title bar.
- The panel beside the text only from 64rem: contradicts `web-homework` R13-S25 and the design code.

No token, copy, i18n, ARIA or focus order changes. No new dependency and no Flyway migration.

## Risks / Trade-offs

- A later change of only the start padding moves the title bar off the left edge: the Playwright title bar assertions of R52-S1 to S3 catch it.
- jsdom computes no layout, so the Vitest check proves the rule text, its two enclosing queries and its order after the `.noPanel > .head, .noPanel > .text` rule, not the positions. The positions are proven by e2e, which first runs on `main` (R52-S1 and S2 also at 943 and 1280, outside the range), and by the shots and live checks before it.
- R52-S3 already holds before the fix (the student's head is only the title bar): it guards against a regression.
- A classic scrollbar moves the start of the range to 959px; the query conditions make the rule follow. A live check covers it.
- PR #1326 may add a control near the live head or panel: a rebase conflict in `liveLesson.spec.ts` is possible.

## UI design

### Screens touched

The teacher's live page (`/teacher/live/<sessionId>`). The student's homework page (`/student/homework/<id>`) shares the layout and does not look different.

### Layout (desktop and 360 px)

From a main width of 59rem to a window of 64rem: the title bar runs from 0 to W; the head lines and buttons, then the lesson, are all on x=32 to 672; the panel is in column 2 under the head, as now. At 360 px and at all other widths nothing changes.

### States per screen

Teacher live page: running, the same edges as above; loading, load error, not found and ended with no panel, the same edges; ended with a kept answers panel, as running. Disabled and success states have no own layout. Student homework page: no change in any state.

### Copy

None added or changed.

### A11y

No change of focus order, keyboard behaviour or `aria-*`.

### Components and tokens

Reused: `HomeworkLayout`, `LiveHead`, `TitleBar`; tokens `--space-page` and `--reading-width`. No new token.

### Visual plan

Teacher live page, main width 59rem up to window 64rem, running
- Hierarchy: unchanged. Primary h1 in the title bar; secondary the lesson text and the head's actions; tertiary the start and count lines.
- Layout: title bar 0..W; head lines and buttons, then the lesson, all on x=32..672; panel in column 2 under the head, as now.
- Tokens: `--space-page`, `--reading-width` (reused; none new). Density and vertical spacing unchanged.

Teacher live page, same widths, no panel (loading, load error, not found, ended)
- Same edges as running; the panel's width stays free at the end; nothing moves when the panel arrives.
- Ended or not found: the banner's box (not its text, which stands after the icon) is at x=32 and at most 640 wide.

Student homework page, same widths
- No visible change: the head is the title bar only; the text stays at x=32.

All other widths (below 59rem, from 64rem)
- No change.

### Live-check items

- `/teacher/live/<sessionId>`, teacher, ru, window 1023: running; head, lesson and bar edges. Not a shot: other locale.
- Same, en, 1023: loading (slow network), load error (the session request blocked) and not found (an unknown session id); head and content on x=32, title bar full width. Not a shot: see the shot list.
- Same, en: windows 943, 944, 1000, 1024: the jump only at 944 and back at 1024, head and text together. Not shots: extra widths.
- Same, en, a browser with an always-visible scrollbar, windows 958, 959, 1023. Not a shot: headless has no scrollbar.
- Same, en, 1023: open a participant's answers, then end the session with typed comment text (kept panel). Not a shot: same geometry as running.
- Same, en, 360: unchanged, no sideways scroll. Not a shot: phone width.
- `/student/homework/<id>`, student, en and ru, windows 1000 and 1023, with items and with none: title bar full width, text at x=32. Not a shot: no look change.

### Shot list

Desktop, height 800. Reason for 1023 instead of 1280: the change shows only below 64rem.

- Shot 1, full: `/teacher/live/<id>` running, 1023x800, before and after.
- Shot 2, crop: title bar, head and the link to the lesson, ended state (no panel), 1023x800, before and after.
- Shot 3, full: the same page running, 1280x800, after only: shows the wide layout unchanged.
- Loading and load error: no shot: the head has nothing visible; live-check items and the CSS-text test.
- Not found: no shot: same no-panel rule as shot 2; the CSS-text test and the live-check item (R52-S2 loads an ended page only).
- Ended with a kept panel: no shot: same geometry as running (shot 1); the live-check item.
- Below 59rem: no shot: unchanged; the live-check items at 943 and 360.
- Student homework page: no shot: no look change; `web-homework/R13-S25` e2e and the live check.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `design-code.md#Components/Lesson and homework (student)`: "The text column is `--reading-width`, centred in a white reading area". "It sits beside the text from a main width of `59rem` (text column plus the page gutters plus `--side-panel-min`), at `--side-panel-now` wide ... Below `59rem` it moves below the text".
- `design-code.md#Layout and screens`: "Wide is `64rem` and up (rail); narrow is below (tab bar, title bar). The page gutter is `--space-page` wide".
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll". "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping".
- `design-code.md#Components/Rail and phone tab bar`: "A title bar (`--color-rail`, at least `--topbar-height`, a divider below; it scrolls with the page and is not sticky or fixed ...)".
- `design-code.md#Components/Banner`: "A banner fills its column or container".
- `design-code.md#Space and shape`: "Space by role: ... `--space-page` is the desktop page gutter. Parents lay children out with `gap`; components do not carry outer margins."
- `design-code.md#States`: "Space is reserved for what has a known height".
- `design-code.md#Tokens/Layout`: "`--side-panel-now` ... must not be read inside `editor` or any other nested container, and the `main` element must not read them itself." "wide is `@media (min-width: 64rem)`, narrow is `@media (max-width: 63.999rem)`".
- `project-rules.md#Base rules`: "CSS has no raw colours and no raw px or rem lengths"; `project-rules.md#Resolved conflicts` C3: "Reuse an existing token first".
- `refactoring-ui.md#7. Layout and composition`: "a consistent left edge gives the eye a fixed return point per line"; "Use alignment to create relationships between unrelated elements".
- `frontend-design-principles.md#Design principles`: "Default to line lengths of less than 80 characters."
- `visual-criteria.md#5. Alignment`: "Do elements share clear left edges and a consistent column or grid?"
- `visual-criteria.md#6. Density`: "Do empty, loading and error states keep the layout steady, with no jumps?"
- `visual-layout.md#Verify`: "Long text, empty states, localization, zoom and dynamic content do not break the structure."
