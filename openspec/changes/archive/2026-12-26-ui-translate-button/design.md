# Design

## Context

See proposal.md. Frontend only. `ui/translatePlacement.ts` (`placeTranslation`) places both the button and the popover, fed by `ui/translateAnchor.ts` (`watchSelectionPosition`), which reads the DOM; the popover passes its button as `clearOf`. The highest shown element with `data-bottom-bar` (homework bar, follow bar, select bar, live session banner) is the lower limit, ignored today below 64rem. `TranslateControl.tsx` `returnFocus` serves Escape, close, Tab out and a replaced panel. No Flyway migration, no new dependency.

## Goals / Non-Goals

**Goals:** the behaviour of the delta of `web-translate` R1 and R4.

**Non-Goals:** a new popover preference, `visualViewport` handling, any new token, component, copy or ARIA.

## Decisions

1. **The button gets its own placement; the popover's function and preference do not change** (D12, D22). A shared "above first" rule would open the popover upward, and it would jump when the answer arrives. From 64rem the button is above the whole selection, else below its end, else inside the window (D1, D5); above the words it stays clear of the bars and inside the window, also when the words are behind a bar (D28). The inline position does not change.
2. **Dock below 64rem** (D2-D4, D13-D15). The docked box stands `--space-group` above the highest counting bar or the tab bar, `--space-inline` from the inline end, and is aligned to the inline end when the hint wraps (`justify-content: flex-end` for the docked box). A bar counts only while the docked box fits above it, because the homework bar rides up at the end of the page. When the selection's bounds, with the gap, meet the docked box, it stands above the selection; with no room there it stays docked. The threshold is plain: no animation, no hysteresis.
3. **Words out of the window** (D16): hidden as today (`watchSelectionPosition` without `stays`); no code.
4. **Fields of a line** (D7, D17, D25). In `translateAnchor.ts`: `mark.parentElement.querySelectorAll('input, select, textarea, button')`, without anything inside `[data-translate-ui]` (the button's host is inserted inside the same `<p>`). Those that overlap the selection vertically grow `bounds.top/bottom`; those that overlap the last line grow `end.bottom`. Left and right are untouched. The grown rects go to the placement of the button and of the popover. `button` is in the list for the word-box gap.
5. **Placing again on a bar change** (D26). Every bar change already rewrites `scroll-padding-bottom` on the root element (`reserveBottomBars`), so one `MutationObserver` on the root's `style` attribute, in `watchSelectionPosition` (`translateAnchor.ts`), places the box again. The button and the popover from 64rem share that function, so the one observer covers both; the popover's placement rule does not change (D12, D35). It cannot loop: placing either box does not write to the root. Alternative rejected: observing each bar, which misses a bar that appears.
6. **Escape and close** (D8, D19, D29). They abort, remove panel and button, drop the pending timer and put focus on the item with `focusItem`. `dismissed` is set from the panel's capture only while the document selection still reads as that capture; after a collapsed selection it stays `null`, else a later double click on the same word would be swallowed. A later settle then gives nothing (collapsed) or returns early (equal to `dismissed`).
7. **Tab out and a replaced panel keep focus on "Translate"**, so Tab out needs its own callback from `TranslatePanel`, which today shares `onDismiss` with Escape. A press outside and Escape on the button alone do not change.
8. **Tab from a formula** (D9): `onTab` also proceeds when the focused element has `tabindex="-1"` and is inside `capture.mark`. A link, a field and a `tabindex="0"` region without the words stay native. Shift+Tab from the button goes to the element before it in the document, not back to the formula.
9. **Tests that would pass with no bar** (D24): the Vitest tests of `web-translate/R1-S22` (homework-bar flip) and `web-live-lesson/R4-S21` move the words so that only the bar explains the result (for example words at top 700, bar at 672: button top 632; without the bar 660) and must fail with the bar taken away. The placement tests in jsdom must set `--tabbar-occupied-height` in pixels.
10. **Older assertions** (D31) change with their scenarios, as the issue decides, not weakened: `translatePlacement.test.ts` ("In the middle" at both widths, the phone `test.each`, "stays below clear of the bar", "Below 64rem the homework bar moves nothing"), `TranslatePanel.test.tsx` (the `R4-S4` cases; "The button stays while its panel is open" uses Tab out) and `e2e/translate.spec.ts` (`R1-S22`, `R4-S2`, `R4-S4`; the phone half of `R1-S22` becomes an `R1-S28` test with a wrapped-hint case at 320, the only real-layout proof of the end alignment of D14). They are listed in the PR block "Decisions to check".

```
from 64rem                         below 64rem
  previous line   [hint][Translate]   text text text
  text  >selected words<  text        text >selected< text
  next line stays readable            text text  [Translate]
                                      [homework bar]
                                      [tab bar]
```

## Risks / Trade-offs

- [From 64rem the button can cover a gap or a radio of the line above; a click meant for it sends a translation] → accepted, follows from D1; "Engineer must look" (D22).
- [The docked button can cover the end of the lines above the highest bar, also the last line of a page] → scrolling or deselecting frees them; it reserves no space, as it is not a bar.
- [The docked button reserves no space, and `scroll-padding-bottom` brings a Tab-focused control to just above the bars, where the dock stands, so it may lie over that control] → live check L10: no focused control is entirely hidden.
- [A pinch zoom may put the docked button outside the visible part] → accepted, live check (D20).
- [The phone's native selection menu may lie over a button above the selection] → live check (D23).
- [The painted highlight may be a little higher than the letters and fields, so the visible gap can be about 8 px] → accepted; the shot of the gap line shows it (D27).
- [What a screen reader says at the item after Escape or close differs by reader] → no new ARIA (D18); "Not checked".

## UI design

### Screens touched

Student lesson, live and homework pages and the teacher lesson preview (`/student/courses/:courseId/lessons/:lessonId`, `/student/live`, `/student/homework/:homeworkId`, `/teacher/courses/:courseId/lessons/:lessonId/preview`). Only the floating "Translate" button and the place of the popover in a field line.

### Layout

- From 64rem (desktop): button above the selection, gap `--space-group`, its end at the selection's end, the hint runs past it. No room above: below. Popover below the words (`--picker-width`), above the button only when there is no room below, and inside the window when neither side holds it (as today).
- Below 64rem (360): docked at the inline end, `--space-inline` inset, `--space-group` above the highest of the bars and the tab bar; a wrapped hint box is end-aligned. Words under the dock: above the selection. The sheet is unchanged.

### States per screen

The states are the same on the four screens.

- Empty: no selection, no button.
- Loading and error: the panel's, unchanged.
- Disabled: over the limit the button is `aria-disabled` with its hint, placed by the same rules.
- Success: the panel's, unchanged.
- After Escape or close: no panel, no button, focus ring on the item block for keyboard users.

### Copy

No new or changed text and no i18n key.

### Accessibility

- Focus order: the button stays in the document after the marked text, so Tab order is unchanged although it is drawn above or at the corner.
- Keyboard: Escape and close remove panel and button and focus the item; Tab out focuses "Translate"; Tab from a focused formula of the marked text reaches the button.
- ARIA: none added or changed, no new announcement (D18).

### Components and tokens

Reused: the `secondary` `Button` with `--shadow-overlay`, `--control-height`, `--space-group`, `--space-inline`. No new component or token; none changed or deleted (D10).

### Visual plan

**V1. Lesson, 1280: words selected, button above** (also live and preview)
- Primary: the selected words; secondary: the secondary button with overlay shadow; tertiary: the over-limit hint (`--text-small`, muted).
- Above the whole selection, gap `--space-group`; its end at the selection's end; the hint runs past it. No room above: below the end.
- Nothing in the page moves. No new token.

**V2. Lesson, 1280: popover open** (Q1 = A)
- Button stays above; popover below the words as today (`--picker-width`); above the button only when there is no room below, and inside the window when neither side holds it (as today). Content unchanged.

**V3. Field line (gap-fill, dropdown, word box)**
- Bounds grow to the fields of the line; 12px from the field edge, above or below. Horizontal place unchanged.

**V4. Homework, 1280, near the sticky bar**
- Above the words (now the normal case); never over the bar while there is room above.

**V5. After Escape or close**
- Panel and button gone; the words may stay highlighted; keyboard users see the global focus ring on the item block. No message.

**V6. Below 64rem (not shot)**
- Docked: inline end, `--space-inline` inset, `--space-group` above the highest of bars and tab bar; wrapped hint box end-aligned.
- Words under the dock box: above the selection, end at the selection's end; no room above: stays docked. Words out of the window: hidden.
- Sheet unchanged. Density: one 2.75rem control, nothing reserved.

### Live-check items

- L1. `/student/courses/:courseId/lessons/:lessonId`, student, en, 360x740: docked in the middle of a lesson; jump when the words reach the dock and back. Phone: not shot.
- L2. Same, ru, 360 and 320: over-limit hint docked and above the words; one row or wrapped. Docked, the button and the hint end at the inline end; above the words a wrapped box fills the window and the button stands at its start. Phone and locale: not shot.
- L3. `/student/homework/:homeworkId`, student, ru, 360: docked above the homework bar; scrolled to "Your answers" so the bar rides up; button never over the tab bar. Scroll state: not shot.
- L4. `/student/live`, student, en, 1280 and 360: docked or placed with the follow bar, also with "Go to the teacher's place" appearing while the button is shown. Needs two users: not shot.
- L5. A student page with the live "Join" banner plus a homework bar, 360: dock above both. Needs a running lesson: not shot.
- L6. Real iOS Safari and Android Chrome: native selection menu and bottom panels against the button (above-selection case above all); tap on close leaves no button. WebKit may drop the selection when the panel opens (not measured): then the word selected again offers the button (R4-S13); else it does not (R4-S4). Device only.
- L7. VoiceOver or NVDA on the lesson: after Escape and close, what is read at the item. Assistive technology only.
- L8. 1280 at 400% zoom (320 CSS px wide) and a phone pinch zoom: the button is reachable or the loss is known. Not shot.
- L9. `/teacher/courses/:courseId/lessons/:lessonId/preview`, teacher, ru, 1280: button above the words. Same component: not shot.
- L10. `/student/courses/:courseId/lessons/:lessonId`, student, en, 360x740: with words selected, Tab on through the controls of the page; no focused control is entirely hidden under the docked button. Needs real focus scrolling: not shot.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "Shadow only on overlays: dialog, tooltip, menu, picker." `design-code.md#Space and shape`
- "Transitions: background-color, border-color, color and opacity only, `--duration-fast`." `design-code.md#Space and shape`
- "Buttons never touch fields, cards or each other (`--space-button-gap` between buttons...)." `design-code.md#Space and shape`
- "`--space-inline` | siblings on one line"; "`--space-group` | inside a group". `design-code.md#Tokens/Space (named by role)`
- "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element". `design-code.md#States`
- "Secondary: surface fill, control border." "Height `--control-height`". `design-code.md#Buttons, icons and tooltips/Button roles`
- "Wide is `64rem` and up (rail); narrow is below (tab bar, title bar)." "At 360 every page fits without horizontal scroll". `design-code.md#Layout and screens`
- "A title bar (...) scrolls with the page and is not sticky or fixed". `design-code.md#Components/Rail and phone tab bar`
- "Every sticky or fixed bottom bar (...) reserves its height on the scrolling container with `scroll-padding-bottom`". `design-code.md#Accessibility`
- "When the pressed control disappears, focus moves to a named target, never to `<body>`". `design-code.md#Accessibility`
- "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping". `design-code.md#Layout and screens`
- "Sticky headers/footers/overlays must not cover the focused element". `checklist.md#Focus States`
- "Native elements first"; "Never add key handlers to a `<button>`". `project-rules.md#Resolved conflicts` (C7)
- "Do empty, loading and error states keep the layout steady, with no jumps?" `visual-criteria.md#6. Density`
- "Interactive targets must be at least 24 × 24 CSS pixels". `accessibility.md#Target size (2.5.8), new in 2.2`

### Shot list

Desktop 1280x800, en. "Before" = the look changes; taken by the implementer first (D11).

- S1 full `lesson-selection` (V1): button above a mid-page selection, previous line visible. Before and after.
- S2 full `lesson-popover` (V2): panel open with translation, button above. Before and after.
- S3 full `homework-gapfill-selection` (V3, V4): word in a gap line, gap to the field and highlight, sticky bar in view. Before and after.
- S4 crop `selection-top` (V1): first visible line, button below. After only (the same as today's look).
- S5 crop `selection-multiline` (V1): two lines, button above the whole selection. After only; same component as S1.
- S6 crop `held-hint` (V1): 11 words, button and hint above. Before and after.
- S7 crop `dropdown-or-wordbox-gap` (V3): a `<select>` or word-box gap line, proves the `button`/`select` part of D7. After only.
- S8 crop `after-escape` (V5): item block with focus ring, no button. Before (button focused) and after.
- S9 crop `popover-above` (V2, the homework case of R1-S22): homework page, words with no room below, popover above the button, two layers over the previous lines. Before and after.
- No shot: docked place and phone sheet, V6 (L1-L3; Vitest placement tests, e2e phone tests).
- No shot: Tab from a formula (Vitest R4-S3; the ring looks the same as today).
- No shot: popover loading and error states, hover (unchanged).
