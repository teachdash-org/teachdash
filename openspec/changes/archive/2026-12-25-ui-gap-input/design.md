# Design

## Context

See proposal.md "Why". `ui/InlineAnswerInput` (gap fill, numeric) has a fixed `inline-size: var(--answer-width)` and `vertical-align: middle`; `ui/InlineSelect` (dropdown) has `middle` too. The gap-fill input has `margin-inline: var(--space-adjacent)` (4 px, the width of the focus ring with its offset). Numeric puts the input in a wrapping flex row (`items/numeric/entry.module.css`) with no margin.

## Goals / Non-Goals

**Goals:** growth, baseline and spacing in CSS; one line-start rule for both inline controls.

**Non-Goals:** no JS measurement, no change of the DOM of the shared components, no new token, no dependency, no Flyway migration.

## Decisions

Decided by the main agent on the engineer's delegation.

### D1 Growth by `field-sizing: content`

```css
.input { inline-size: var(--answer-width); max-inline-size: 100%; vertical-align: baseline; }
@supports (field-sizing: content) {
  .input { field-sizing: content; inline-size: auto; min-inline-size: min(var(--answer-width), 100%); }
}
```

The fixed width stays as the base rule, since `inline-size: auto` without `field-sizing` gives the browser's 20-character default. In gap fill the maximum is `calc(100% - 2 * var(--space-inline))`, at a line start `calc(100% - var(--space-inline))`; in numeric it is the row. Support: Chrome and Edge 123, Safari 26.2, Firefox 152.

Rejected: a hidden mirror element (changes the DOM of the shared component, so selectors and tests follow); measuring in JS (a runtime inline style, against design-code "Departures from the project rules"); the `size` attribute (clips wide letters).

### D2 `design-code.md` is not edited here

The written design says "a short input (`--answer-width`)", which growth changes. The owner applies the text below. Rejected: editing the file in this PR (it needs the owner).

### D3 Side margins of `--space-inline`

As `InlineSelect`; the ring then ends 4 px from the punctuation. Rejected: keeping `--space-adjacent` (the ring ends about 1 px from it).

### D4 `margin-block: --space-adjacent` on inline inputs and selects

On the gap-fill input (`.text input`) and the select's wrapper. A line with a control is `--control-height` plus twice `--space-adjacent`, which replaces the issue's "a line stays `--control-height` high". Numeric's row gets none. Rejected: half the margin (the ring touches the next box); a larger `line-height` (changes the text rhythm and guarantees nothing).

### D5 Line start by a prop

The View knows the segments: a gap is at a line start when no segment stands before it, or the segment before it is a text that ends with a line break. It passes a `lineStart` prop to the control, which drops the start margin and allows one margin more width. A gap that wraps to a new visual line, or follows a gap, keeps its margin; CSS cannot detect the wrap. For the implementer: `.text input { margin-inline }` (specificity 0,1,1) outranks a `lineStart` class in the control's own module (0,1,0), so the selector must account for it. Rejected: `:first-child` (ignores text nodes); gap fill only (the dropdown has the same edge).

### D6 and D7 Two message keys

A stray `]` whose text before it on its line is empty after trimming takes `strayAtLineStart` in all three editors. A backend `REQUIRED` at an answer of a gap whose only answer is blank takes `noAnswer`; a gap with more than one answer (`[go/]`, `[/]`) keeps `emptyAnswer`. Rejected for D6: quoting the text after `]` (the message says "after"); quoting `]` itself (redundant).

### D8 The weaker test

The test of web-content-items/R10-S4 for a long text with no gap asserts focus and the typed value too.

## Text for design-code.md

NOT applied by this change; the owner applies it.

"Tokens", the `--answer-width` table row. Old:

```
| `--answer-width` | `10ch` | inline answer input |
```

New:

```
| `--answer-width` | `10ch` | minimum width of the inline answer input; it grows with the typed text to the line |
```

"Components", "Lesson and homework (student)", the "Homework" line. Old:

```
- Homework: questions in a grid `--space-section` apart: a number column of `--control-height` (`--space-block` on phones) with the number in `--text-large` 600, a muted `--text-base` instruction, then the question text; inline answers are an inline select or a short input (`--answer-width`), and the full-sentence answer a textarea. Result lines are icon + word: right (success), not quite (danger), waiting for the teacher (neutral). A listening block is indented with the text and opened by a divider; it never uses the bar.
```

New:

```
- Homework: questions in a grid `--space-section` apart: a number column of `--control-height` (`--space-block` on phones) with the number in `--text-large` 600, a muted `--text-base` instruction, then the question text; inline answers are an inline select or a short input (`--answer-width` is its minimum width; it grows with the typed text to the line), and the full-sentence answer a textarea. Result lines are icon + word: right (success), not quite (danger), waiting for the teacher (neutral). A listening block is indented with the text and opened by a divider; it never uses the bar.
```

## UI design

### Screens touched

Student lesson page and lesson preview (gap fill, dropdown, numeric); the builder's "How students see it" box (the same Views); the gap-fill, dropdown and word-box editors (message text only). Practice or other pages that render these Views follow.

### Layout (desktop and 360 px)

The input's text stands on the line's baseline. It grows with typing to the column width less its margins and wraps as one box. Side margins `--space-inline`, none at the start side at a line start; block margins `--space-adjacent`. The same rules at 360 px: the column is the limit and the page never scrolls sideways. Numeric: the input grows inside its row; the unit stays beside it and wraps under when it no longer fits.

### States per screen

- Empty: the input is `--answer-width` wide; a text with no words shows the muted line, as before.
- Typed: grown; at the maximum the text scrolls inside the input.
- Error: the strong danger border, no shift in size or place; the message list under an editor's text area is as before with two new texts.
- Disabled (sending, held): dimmed at its grown width.
- Loading and success: unchanged.

### Copy (i18n keys and text)

| Key | en | ru |
|---|---|---|
| `items.gapFill.errors.strayAtLineStart` | A ] at the start of a line has no [ before it. Write \] to use it as text. | В начале строки стоит ] без парной [. Напишите \], чтобы использовать её как текст. |
| `items.gapFill.errors.noAnswer` | Gap {{number}} “{{snippet}}” has no answer. Write the answer inside the brackets. | В пропуске {{number}} «{{snippet}}» нет ответа. Напишите ответ внутри скобок. |

In both Russian texts the one-letter word «В» is followed by U+00A0 (written `\u00a0` in `ru.json`). `\]` is `\\]` in JSON.

### A11y

Focus order, keyboard, accessible names, `aria-invalid` and `aria-describedby` are unchanged. The global focus ring is unchanged and now clear of punctuation and of the next line's controls.

### Components and tokens

Reused: `ui/InlineAnswerInput`, `ui/InlineSelect` (both gain a `lineStart` prop). Tokens, all existing: `--answer-width` (now the minimum), `--control-height`, `--space-inline`, `--space-adjacent`, `--text-reading`, `--line-height-reading`. New tokens: none.

### Visual plan

- Student lesson page and lesson preview, gap fill. Hierarchy: the sentence is primary, inputs are part of the line, messages and result below, no new chrome. Tokens: as above. Layout: input baseline = text baseline; grows to the column less its margins; start margin 0 at text or line start. Density: lines with a control are `--control-height` + 2 x `--space-adjacent`.
- Dropdown on the same pages: baseline and block margin; width rules unchanged; line start as gap fill.
- Numeric: grows the same way inside its row; unit beside, then under; no margins added.
- Builder preview box (gap fill, numeric): as above in the narrower column.
- Editors, errors: the same message list under the text area; only the text of two cases changes.
- States: empty 10ch; typed grown; full line width with inner scroll; invalid strong danger border, no shift; disabled dimmed at its grown width.

### Live-check items

- `/student/courses/<c>/lessons/<l>`, student, `en` and `ru`, 360 px, a gap-fill item of three or more gaps with nothing sent: type a long Latin and Cyrillic answer in the first, a middle and the last gap: no sideways scroll, caret visible, input clear of the tab bar.
- Same route, real iPhone Safari: typing across the wrap point, the keyboard stays, no zoom or jump.
- Same route, reload after "Send": stored long answers open at full width; disabled while sending keeps the width.
- `/teacher/courses/<c>/lessons/<l>/preview`, teacher, 1280 and 1920: numeric with a unit after a 32-character value.
- `/teacher/courses/<c>/lessons/<l>`, teacher, `ru`, 360 px, a gap-fill item opened in the editor; "Save" with the text `] кот`, then with `кот []` (a syntax error stops the request, so one save shows one of them): the two new messages wrap.
- `/student/courses/<c>/lessons/<l>`, student, Firefox desktop, 1280, a gap-fill and a dropdown item, the inputs empty and then holding "has never seen": baseline and growth (no Playwright project).

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- design-code.md#Tokens/Controls and icons: `--control-height` "`2.75rem`; `2.5rem` where `@media (pointer: fine)`".
- design-code.md#Tokens/Layout: "`--answer-width` | `10ch` | inline answer input".
- design-code.md#Components/Lesson and homework (student): "inline answers are an inline select or a short input (`--answer-width`)".
- design-code.md#Tokens/Space (named by role): `--space-adjacent` "parts of one thing"; `--space-inline` "siblings on one line: words, chips, a control and its note".
- design-code.md#Space and shape: "components do not carry outer margins" (inline controls are the existing exception; InlineSelect has one).
- design-code.md#States: "`:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`"; error: "padding reduced by one border width so the text does not move".
- design-code.md#Layout and screens: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating."
- design-code.md#Departures from the project rules: runtime inline geometry only for "overlays and phone tab bar clearance".
- design-code.md#Copy and languages: "UI copy is neutral, sentence case, second person, no apologies"; "In Russian copy a one-letter word is followed by a non-breaking space (U+00A0)".
- project-rules.md#Resolved conflicts: C3 "Tokens only. Reuse an existing token first"; C9 "The touch target floor is 24 CSS px"; C10 "A message says what happened and how to fix it"; C11 "Quotes follow each language's typography".
- project-rules.md#Base rules: "`.ts` and `.tsx` files have no inline styles"; "CSS has no raw colours and no raw px or rem lengths".
- accessibility.md#Operable: "Focused element is not entirely hidden" (2.4.11, sticky footer and tab bar); testing: "No horizontal scroll at 360 px ... WCAG 1.4.10 sets the threshold at 320 CSS px".
- visual-criteria.md#5. Alignment: "Is any element off by a few pixels, or is text not optically aligned with icons and controls?"
- visual-criteria.md#6. Density: "Do empty, loading and error states keep the layout steady, with no jumps?"
- checklist.md#Safe Areas & Layout: "Flex/grid over JS measurement for layout".
- index.md#Precedence: "A change which alters a behaviour stated in a `.agents/design/` file updates that file in the same PR." (D2 departs from it: the owner applies the text.)

### Shot list (1280x800)

1. Full: student lesson page with gap fill (first gap at the text start, one long answer, punctuation after a gap), dropdown and numeric: the main changed screen.
2. Full: builder, gap-fill item, "How students see it" with several wrapped lines of gaps: lines no longer touch.
3. Full, two captures: builder, gap-fill editor with the message of a `]` at a line start, and with that of `[]` (a syntax error stops the request, so one save shows one of them): the copy change.
4. Crop, before and after: a line "word [input]. [select] word": baseline and punctuation distance.
5. Crop, before and after: two consecutive lines of controls, one focused: clearance and ring.
6. Crop: an input at maximum width, and a numeric input grown beside its unit: the grown states.
7. Crop: the invalid and disabled states of input and select on the student lesson page, one crop of two captures (route-stubbed): after a refused send the marked empty input and the marked select with their messages, and during a held send the disabled grown input and select: the baseline and margins of the changed components in these states.
8. Crop: a dropdown text that starts with a gap and wraps to two lines with a select on both, the first select focused: line start, clearance between lines and the ring.

## Risks / Trade-offs

- [Safari below 26.2 and Firefox below 152 keep the cut answer] → accepted (D1), said in the PR; the text scrolls inside the input as today.
- [Typing a long answer moves the input to the next line and may reflow words before it] → accepted; the caret stays in the input.
- [At the maximum width, punctuation after a gap can drop to the next line] → accepted.
- [A gap that wraps to a new visual line keeps its start margin] → stated in web-content-items/R11-S12 and web-item-dropdown/R3-S8.
- [Pages with inline controls get taller] → intended (D4).
- [jsdom has no layout] → width, baseline and distance scenarios are Playwright tests.

## Migration Plan

Static files only; rollback by reverting the PR.
