# Design

## Context

See proposal.md. `useKeepFieldClear` (`ui/keepFieldClear.ts`) scrolls a focused field with `scrollIntoView({ block: 'nearest' })`, except after a press or when the window returns. It is used by `EditorPane` and `HomeworkLayout`; the latter wires it to the `.text` block only. The bar and the tab bar are reserved by `scroll-padding-bottom`.

## Goals / Non-Goals

**Goals:** web-homework R16-S4 for every control of the homework page, whichever WebKit mechanism is at work.

**Non-Goals:** proving that mechanism; the content editor; the lesson page.

## Decisions

1. **An option of the hook widens the targets; only `HomeworkLayout` sets it.** The default stays "fields", so `EditorPane.tsx` is not edited. Alternative, the same rule in the editor: it would need the sticky-footer skip, change web-content-items R10-S9 tests and conflict with other work on the editor.
2. **Targets:** `a[href], button, input, select, textarea, summary, audio[controls], video, iframe, [tabindex]:not([tabindex="-1"])`. A selector, not `tabIndex >= 0`, which may miss `audio`. A radio or checkbox still reveals its label row.
3. **Skip a target that is, or is inside (up to the root), a box with computed `position: sticky` or `fixed`:** the bar, the wide sticky panel, the modal dialogs. Scrolling the document cannot move a fixed or a stuck box, so it would only jump the page. A sticky box that is not yet stuck does move; it is skipped too and left to the browser's own scroll (see Risks).
4. **Handlers and the root ref move from `.text` to `main`,** so the panel is included. Alternative, `.text` only: the disclosure and the panel links could still be under the tab bar.
5. **`scrollIntoView?.(...)`:** jsdom has none, and page tests focus buttons by script without a mock.
6. **`scroll-margin-block: var(--space-adjacent)` on the homework focus targets** in `HomeworkLayout.module.css`: scroll positions are whole pixels, the test allows 0.5 px, and the focus ring gets room.

7. **A target that is not a field (`input`, `textarea`, `select`) is skipped while the last input was a pointer:** a flag set on `pointerdown` and cleared only by `keydown` (the document listener, so a key pressed outside `main` counts). With no input yet it scrolls. The press guard alone is not enough: it ends on `click`, and reorder, sort, word box and label pictures then focus a unit button by script, so a tap would jump the page. Fields, and so `EditorPane`, behave as today.

No new dependency. No Flyway migration.

## Risks / Trade-offs

Page jumps, with the expected behaviour:

- Press (mouse or touch): no scroll, as today; neither does a focus by script that follows it on a control that is not a field (decision 7).
- Controls of the bar: skipped; the tab bar is outside `main`.
- Programmatic focus after save, "Try again" or "Answer again": after a key (or with no input yet), scrolls only if the control is not clear, to the nearest edge; after a tap or click, a control that is not a field is left alone. After send the status line has `tabindex="-1"`: unchanged.
- Dialog close: the same as programmatic focus, so no scroll after a tap. Dialog buttons: skipped.
- A control taller than the view (video, embed): `nearest` aligns one edge, and nothing moves if it already fills the view.
- [Side panel beside the text below 64rem, page at the top: the panel is not yet stuck, so the lowest links of a long list lie under the tab bar and are skipped] → known limit, left to the browser's own scroll; R16-S4 is at 360 CSS px.
- [Focus moving inside an iframe may not reach the handler (inferred)] → stays native.
- [WebKit is proven only on main] → a failing run of main reopens the work; the fix does not depend on which mechanism is at work.

## UI design

- **Screens touched:** `/student/homework/:id` (student).
- **Layout (desktop and 360 px):** unchanged.
- **States per screen:** empty, error, loading, disabled, success: unchanged.
- **Copy:** none.
- **a11y:** focus order, keyboard and `aria-*` unchanged; a control focused by key, or by script after a key, is not covered by the bar or the tab bar (limit: Risks, side panel).
- **Components and tokens:** `HomeworkLayout` reused; `--space-adjacent` reused; no new token.
- **Visual plan:** no visible change to any element (layout, copy, colour, token); hierarchy and density unchanged. One behaviour change: a control focused by Tab, or by script after a key, is scrolled just clear of the bar and the tab bar, with a `--space-adjacent` margin.
- **Live-check items:**
  - `/student/homework/{id}`, student, en, real iOS Safari or macOS Safari at 360 px: Tab and Shift+Tab through answered and unanswered items; nothing is under the bar (behaviour, not a shot).
  - Same route, touch: tap "Answer again", "Save", "Send to" and the disclosure; the page does not jump. The same for a reorder or word-box unit near the bar.
  - Same route at 1280 px with many items: Tab to the lowest panel links; the document does not scroll. The same at 1000x700 (panel beside the text, tab bar shown).
  - Same route, ru, 360 px: spot check (longer bar, larger padding).
- **Design rules in play** (valid for this change only; on a conflict `design-code.md` wins):
  - "Every sticky or fixed bottom bar (...) reserves its height on the scrolling container with `scroll-padding-bottom`, at every width and pointer type (WCAG 2.4.11)." (`design-code.md#Accessibility`)
  - "Sticky headers/footers/overlays must not cover the focused element" (`checklist.md#Focus States`)
  - "When an element receives keyboard focus, it must not be entirely hidden by other author-created content such as sticky headers, footers or overlapping panels." (`accessibility.md#Focus not obscured (2.4.11), new in 2.2`)
  - "`:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element" (`design-code.md#States`)
  - "Action bar: sticky at the bottom of the text area (above the tab bar on phones)" (`design-code.md#Components/Lesson and homework (student)`)
  - "A title bar (...) scrolls with the page and is not sticky or fixed" (`design-code.md#Components/Rail and phone tab bar`)
  - "`--space-adjacent` | `0.25rem` | parts of one thing" (`design-code.md#Tokens/Space (named by role)`)
- **Shot list:** no screenshots: nothing looks different, and desktop Chromium cannot show a WebKit focus scroll.
