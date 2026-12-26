# Design

## Context

See proposal.md "Why". The gaps of the word-box View are native buttons with class `.gap` in `items/wordBox/entry.module.css` (`display: inline-block`, `vertical-align: middle`). A filled gap holds a visually hidden prefix span and a span with the word. An empty gap holds only the visually hidden span, which is absolutely positioned: the button has no text to take a baseline from. An input or a select (#1050) always has a text baseline, so #1050 did not meet this.

## Goals / Non-Goals

**Goals:** the word of a filled gap on the text baseline; an empty gap level with a filled one; CSS only.

**Non-Goals:** no TSX, copy, token, dependency or Flyway migration; no change of margins, widths or line breaking; no change of `ui/UnitMark`.

## Decisions

### D1 `vertical-align: baseline` and an empty box for the empty gap

In `frontend/src/items/wordBox/entry.module.css`:

```css
.gap {
  /* other declarations unchanged */
  vertical-align: baseline; /* was middle */
}

/* An empty gap holds only its hidden name, so it has no text to take a baseline from: an empty
   box gives it the line a filled one has. */
.gap:has(> .visuallyHidden:only-child)::before {
  content: '';
  display: inline-block;
}
```

A filled gap has two element children, so the selector matches the empty one only. The pseudo-element has no text, so the accessible name is unchanged. `:has` is already used in `ui/` CSS.

| Rejected | Why |
|---|---|
| `baseline` alone | an empty gap moves 13.6 px up (Chromium) or 6.4 px down (WebKit) and jumps when filled; in Chromium the line also shrinks from 51.2 to 48 px |
| a zero-width or no-break character as `content` | may enter the accessible name where the alternative-text syntax is not supported |
| a character on every gap (`::after`) | a marked gap grows to 56.4 px, since the word's span is `display: block` there |
| a class on the empty button in `entry.tsx` | a TSX change for nothing |
| the box on every gap | an atomic box before a long word is a break opportunity and could leave an empty first line (inferred, not measured) |

### D2 Measured numbers

A static probe with the real CSS and hand-built markup, Chromium and WebKit on macOS. The number is the distance from the gap's top to a baseline, CSS px.

| Pointer, width | Engine | word in the gap | text, `middle` (today) | text, `baseline` alone, empty gap | text, both rules, empty and filled |
|---|---|---|---|---|---|
| fine, 1280 | Chromium | 25.41 | 24.47 | 39 (invalid 38) | 25.41 |
| fine, 1280 | WebKit | 26.42 | 24.47 | 20 | 26.42 |
| coarse, 360 and 320 | Chromium | 27.41 | 26.47 | 43 | 27.41 |
| coarse, 360 and 320 | WebKit | 28.42 | 26.47 | 22 | 28.42 |

The paragraph of one gap line is 48 px (fine) or 52 px (coarse), today and with both rules. A paragraph of 14 words and many gaps has the same height before and after at 640, 336, 312, 296 and 272 px in both engines.

### D3 The spec pins the visible result

R3-S11 changes `middle` to `baseline`, and the new R3-S15 pins what the student sees, since the computed value alone does not show that an empty gap is level. R3's text is not touched: it is close to the 500-character limit.

### D4 How the e2e test measures

In `frontend/e2e/itemWordBox.spec.ts`, on the student page:

- the words' baseline is the bottom of a `display: inline-block; width: 0; height: 0` element inserted just before the gap (before the mark wrapper on the student page);
- the label's baseline is the bottom of the same element appended inside the word's span (the last child of a filled gap);
- assert `|label - words| <= 0.5` CSS px;
- never put a probe inside an empty gap, since it would give the button the baseline that is under test: compare `words baseline - gap top` of the same gap empty and filled, and marked and not (`<= 0.5`), and the paragraph height empty and filled.

The text is short, and the wrong answer is in the last gap, so that the "Right answer" text cannot move a gap away from the word before it.

`e2e/inline.ts` `baselineOffset` (used by #1050) is not reused: it computes the control's baseline from canvas font metrics with a tolerance of 1 px, and `middle` is only 0.94 px off in Chromium, so it would pass today.

What guards what:

- the `vertical-align` assertion of R3-S11 is the deterministic one that fails on today's CSS;
- the label assertion of R3-S15 fails on today's CSS on macOS (0.94 and 1.95 px); with the Linux fonts of CI this is not measured;
- the empty-gap assertion passes on today's CSS; it guards against `baseline` without the `::before`, also if a second element is later added to the empty button and `:only-child` stops matching.

### D5 A wrapped word: the icon by the last line

A wrapped gap is as wide as its line, so no words stand beside it. Its baseline is its last line, so the right or wrong icon of `ui/UnitMark` moves from the middle of the box to beside the last line. Accepted (clarification 4): the word must be longer than the line, and `ui/UnitMark` stays shared with the other types unchanged. The gap and the paragraph keep their size. The `design-code.md#Components/Banner` rule of an icon on the first line is a banner rule.

### D6 What this means for #1099

#1099 is about `text-wrap: pretty` on `.text` and line breaks, in the same stylesheet among others. This change adds no break opportunity in the paragraph (the empty box is inside the button) and neither fixes nor worsens it, so #1099 stays its own change.

### D7 What still differs from #1050

The word-box gap keeps `margin-inline: --space-adjacent` (the input and select have `--space-inline`, #1050 D3) and has no line-start rule (#1050 D5). The block margins (#1050 D4) are already there. The baseline needs neither. Both stay out of scope with no issue filed; the PR names them.

## Risks / Trade-offs

- [Firefox is not measured (not installed, no Playwright project); the baseline of an empty button differs per engine] → live check.
- [CI's Linux fonts and real iOS Safari are not measured] → the test reads no font metric; e2e on `main` covers Linux; iOS is a live check.
- [The probe is not the app: `ui/Button` and the question blocks were left out] → the e2e test measures the real page.
- [Before and after shots look nearly the same] → the PR quotes the numbers of D2.
- [jsdom has no layout] → both scenarios are Playwright tests.

## Migration Plan

Static files only; rollback by reverting the PR.

## UI design

### Screens touched

Every place that renders the word-box View: the builder's "How students see it" box, the lesson preview page, the student lesson and homework pages. Results and homework review draw result rows with no gap buttons and do not change.

### Layout (desktop and 360 px)

The word in a gap stands on the baseline of the line; an empty gap stands level with a filled one. No size, width or margin changes. The same rule at 360 px, with no width media query; a long word wraps inside its gap on its own line; no horizontal scroll.

### States per screen

- Empty: level with a filled gap.
- Filled: the word on the text baseline.
- Error (invalid): the same alignment; the strong danger border and reduced padding as today.
- Success and wrong (checked): the same alignment; the mark icon stays on the gap's line, beside a wrapped gap by its last line.
- Disabled and loading (sending, held): the same alignment, dimmed as today.

### Copy (i18n keys and text)

No new or changed key.

### A11y

Focus order, keyboard, accessible names, `aria-invalid` and `aria-describedby` are unchanged: the `::before` has no text.

### Components and tokens

Only `items/wordBox/entry.module.css`; `ui/UnitMark` unchanged. Tokens, all existing: `--control-height`, `--space-adjacent`, `--space-group`, `--answer-width`. New tokens: none.

### Visual plan

- Builder preview and lesson preview, empty and filled. Hierarchy: the sentence is primary, gaps are part of the line, box words secondary, hint and caption tertiary (unchanged). Tokens: as above. Layout: the word in a gap on the line's baseline, an empty gap level with a filled one. Density: a gap line is `--control-height` + 2 x `--space-adjacent`, unchanged.
- Student lesson and homework, empty, filled, invalid, correct, wrong, disabled. Same alignment in every state; borders, fills and padding as today. The mark icon on the gap's line, by the last line of a wrapped gap.

### Live-check items

- `/student/courses/<c>/lessons/<l>`, student, `en` and `ru`, 360 px: empty, filled and checked gaps level with the words; fill and empty a gap, nothing jumps.
- Same route, 320 px, a gap with a word of 100 letters, checked: wraps, icon by the last line, no sideways scroll.
- Same route, real iPhone Safari: the empty gap level before and after filling.
- Same route, student, Firefox desktop, 1280: empty, filled and marked gaps level.
- `/teacher/courses/<c>/lessons/<l>` ("How students see it") and `.../preview`, teacher, `ru`, 1280 and 360 px: one gap empty and one filled with a Cyrillic word, both level with the words; no sideways scroll.
- `/student/homework/<h>`, student, `en` and `ru`, 1280 and 360 px: empty, filled and checked gaps level with the words.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- design-code.md#Tokens/Controls and icons: `--control-height` "`2.75rem`; `2.5rem` where `@media (pointer: fine)`".
- design-code.md#Tokens/Space (named by role): `--space-adjacent` "parts of one thing"; `--space-inline` "siblings on one line".
- design-code.md#Components/Lesson and homework (student): "`--text-reading` on `--line-height-reading`"; "Result lines are icon + word".
- design-code.md#States: "`:focus-visible` shows a `--border-width-strong` outline"; error: "padding reduced by one border width so the text does not move".
- design-code.md#Layout and screens: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping".
- design-code.md#Components/Banner: "The icon is aligned to the first text line." (see D5; a banner rule)
- project-rules.md#Resolved conflicts: C3 "Tokens only. Reuse an existing token first"; C9 "The touch target floor is 24 CSS px".
- project-rules.md#Base rules: "CSS has no raw colours and no raw px or rem lengths".
- visual-criteria.md#5. Alignment: "Is any element off by a few pixels, or is text not optically aligned with icons and controls?"
- visual-criteria.md#6. Density: "Do empty, loading and error states keep the layout steady, with no jumps?"
- checklist.md#Safe Areas & Layout: "Flex/grid over JS measurement for layout".
- accessibility-wcag22.md#Level AA (standard): "**1.4.10** Reflow | Content reflows at 320 CSS pixels wide without horizontal scroll".
- accessibility-wcag22.md#Level A (minimum): "**2.5.3** Label in Name".

### Shot list (1280x800)

1. Full, after: the student lesson page with a word-box item, one gap filled and one empty, punctuation after a gap: the changed screen.
2. Full, after: the builder with a word-box item open and "How students see it" with one gap filled and one empty.
3. Full, after: the lesson preview page with a word-box item, one gap filled and one empty.
4. Crop, before and after: a line "word [empty] word [filled] word": the baseline and the empty gap.
5. Crop, before and after: a checked line with a correct and a wrong gap and their icons: the marked states.
6. Crop, before and after: the invalid empty gap beside a filled one ("Send" with one gap empty).
7. Crop, after: a checked gap with a wrapped word: the icon position (D5).
8. Crop, after: the disabled state while the send is held (the answer `PUT` route-stubbed and not answered). Both gaps are filled: an empty gap stops the send before the busy state, so a held send with an empty gap is not reachable.
9. Crop, after: an empty gap with keyboard focus beside a filled one: the focus ring.

360 px is a live check only (`zshots.md` shoots desktop only).
