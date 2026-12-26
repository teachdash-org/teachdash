# Design: fix-translate-tab-focus

## Context

See proposal.md, "Why". The button stands in the document right after its marked text. `main` has `tabindex="-1"` (for the skip link), so a click or a mouse drag in the content leaves focus on `main`, and the next Tab goes to the first link inside it. The document already has one `keydown` listener in `ui/useTranslateSelection.ts` for Escape.

## Goals / Non-Goals

**Goals:** one Tab after a selection reaches "Translate" (R4-S3); every other Tab is as before (R4-S12).

**Non-Goals:** no change of tab order in the document, of `main`, of the button, its look or copy.

## Decisions

### A Tab branch in the existing document handler

The branch runs only when all of these hold.

| Condition | Why |
|---|---|
| key is Tab, no Shift | Shift+Tab goes backwards and the button is forward |
| no Ctrl, no Meta | those are browser and system shortcuts |
| Alt is allowed | Option+Tab is Safari's key for all controls |
| not `defaultPrevented` | another handler has taken the key |
| no panel open | the panel handles its own Tab (R4-S5) |
| a capture and the button exist | otherwise there is nothing to focus; a Tab within 250 ms of selecting stays native |
| the marked element is still in the document | the range of words that left the page moves to an ancestor that stayed |
| `document.activeElement` is null or contains the selected words (`range.commonAncestorContainer`) | focus is on the page or on a container of the words; a control that does not contain them keeps its own tab order |

The test is on the selected words, not on the marked element or the button's host: a container of the words can stand inside the mark, as the scroll region of a `Content` table or code block does (`role="group" tabindex="0"`), and a mouse drag there leaves focus on it.

Two decisions of fix round 1: (1) test the words, with `mark.isConnected`; (2) a focused element that itself contains all the selected words, a link included, counts as a container of the text (R4-S3), with no special case for links. R4-S12 speaks only of a control that does not contain all the selected words.

Then: `button.focus({ preventScroll: true, focusVisible: true })` first, and `preventDefault()` only if `document.activeElement` is now the button. A focus that fails (the button is inert behind a modal dialog) must not swallow the Tab.

- `preventScroll`: the button is `position: fixed` and stays visible while focused, also when its words are scrolled away.
- `focusVisible`: without it Option+Tab gets no ring. A browser that does not know the option ignores it.

**Alternatives.** Test the marked element: misses the containers inside it. Focus the button when it appears: against R4-S3. Drop `tabindex="-1"` from `main`: breaks the skip link. Change only the e2e test: hides the defect. No `focusVisible`, or no Alt: Safari users with Option+Tab keep the defect or get no ring.

### E2E reads after #1150

`textLayout` in `itemWordBoxAnswer.spec.ts` takes the child nodes of `:scope > span:not([class])` of the paragraph, then filters text nodes as now. The segment spans carry no class; a gap's wrapper and a mark's description do, so hidden text is not measured. `itemGapFill.spec.ts` takes `el.nextSibling!.firstChild!`. `translate.spec.ts` R4-S3 is not changed.

No new dependency. No Flyway migration.

## Risks / Trade-offs

- [The handler departs from the native tab order] → limited to focus on the page or a container of the selected words; R4-S3 asks for it.
- [A keyboard user on `main` with a selection left on screen who wants the first link gets "Translate" first, also right after the skip link] → Shift+Tab or Escape recovers.
- [Tab within 250 ms of selecting behaves as today] → accepted.
- [Real Safari was not tried, only Playwright WebKit] → live-check item.
- [E2E first runs on `main` after the merge] → the rule is covered by Vitest; the next `main` run is the e2e proof. The option half of the e2e R4-S3 passes by native Tab from the radio, so the drag-in-a-label case is covered in Vitest.

## UI design

No visible change; only where keyboard focus lands.

### Screens touched

Student lesson, homework, teacher lesson preview; only the "button shown" state.

### Layout (desktop and 360 px)

Unchanged. At 360 px there is nothing to check (no keyboard, no layout change).

### States per screen

Empty, error, loading, disabled, success: unchanged. The `aria-disabled` button over the limit stays focusable and is reached the same way.

### Copy

No i18n change.

### A11y

Tab from the page or a container of the text focuses "Translate"; the next Tab is native and goes to the next stop after the button. Escape works as before. No new `aria-*`. The handler stays on `document`.

### Components and tokens

Reused; no new component or token.

### Visual plan

For all three screens, "button shown": hierarchy, layout, density, tokens and components unchanged. The only difference is that Tab from the page puts focus on "Translate" with the existing `:focus-visible` ring, and the page does not scroll.

### Live-check items

- `/student/courses/{courseId}/lessons/{lessonId}`, student, `en`, desktop Chrome: mouse-select in a paragraph and in an option, Tab: "Translate" with ring. Reason: keyboard behaviour, no shot.
- Same route, desktop Safari, Option+Tab and Tab: ring shown. Reason: e2e runs no desktop WebKit.
- `/student/homework/{id}`, student, `ru`, 1280: select, scroll the words away, Tab: button visible, page does not move.
- `/teacher/courses/{courseId}/lessons/{lessonId}/preview`, teacher, `en`, a lesson of a course with a target language: select text, Tab. Reason: third host of the control, no e2e Tab case.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- design-code.md#States: "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used."
- design-code.md#Accessibility: "Use native keyboard behavior first (project rules C7)."
- accessibility.md#Focus not obscured (2.4.11), new in 2.2: a focused element "must not be entirely hidden by other author-created content".
- project-rules.md#Resolved conflicts, C7: "Never add key handlers to a `<button>`" (the handler stays on `document`).

### Shot list

no screenshots: nothing visible changes except where focus lands, and the ring is the existing global one, asserted by `translate.spec.ts` R4-S3.
