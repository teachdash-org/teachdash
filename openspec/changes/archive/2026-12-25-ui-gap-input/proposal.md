# Proposal

## Why

A gap input has a fixed width of 10ch, so a longer answer is cut ("has never seen" shows as "has never s", issue #1050). The same inline controls sit about 2 px off the text's baseline, touch across wrapped lines and crowd punctuation, and two editor messages are wrong.

## Clarifications

Decided by the main agent on the engineer's delegation (unattended run). The rejected options are in design.md.

- **D1 Growth.** CSS `field-sizing: content` under `@supports`; the minimum is `--answer-width`, the maximum the line. Browsers without it keep the fixed 10ch (said in the PR).
- **D2 Design text.** `.agents/design/design-code.md` is not edited here. design.md holds the exact new text; the owner applies it (PR block "Decisions to check").
- **D3 Side margins.** The gap-fill input takes `--space-inline`, as the dropdown select.
- **D4 Lines that touch.** Inline inputs and selects get `margin-block: --space-adjacent`; web-content-items/R11-S4 changes to match. This replaces the issue's "a line stays `--control-height` high": a line with a control is `--control-height` plus twice `--space-adjacent` (said in the PR).
- **D5 Line start.** A gap at the start of the text or of a line has no start margin, in gap fill and dropdown, by a prop and not by `:first-child`. "Line start" means nothing before the gap, or the text right before it ends with a line break. A gap that wraps to a new visual line, or stands directly after another gap, keeps its margin.
- **D6 `]` at a line start.** New key `items.gapFill.errors.strayAtLineStart` in the gap-fill, dropdown and word-box editors.
- **D7 A gap with no answer.** New key `items.gapFill.errors.noAnswer` for `[]` and `[ ]`; `[go/]` and `[/]` keep `emptyAnswer`. New keys stand next to their section in `en.json` and `ru.json`; nothing is reordered.
- **D8 Test strength.** The web-content-items/R10-S4 test for a long text with no gap gets the focus and value asserts.
- **D9 Already done on `main`, no task.** The mount-effect race of the gap-fill View (#892, 6d4d6c8c1, with a test) and the fix clause of `textTooLongNoGap` (decision D28 of PR #690).
- **D10 Spec shape.** MODIFIED requirements only, no ADDED one.
- **D11 After critique rounds 1 and 2.** Scenarios measure the text instead of `scrollWidth` (false in WebKit), R11 and both R3 state the new behaviour, the test strings are literal, one shot of the invalid and disabled states is added, and the live-check items name route and state; after round 2 `scrollLeft` may be 2 CSS px and growth is required only with `field-sizing`.

## Research

One angle, a frontend research (frontend-researcher-1): every point of the issue holds on `main` except the two of D9. CSS alone does the growth, the baseline and the margins; no dependency and no new token.

## What Changes

The points of issue #1050, each as a change or as already done:

| Issue point | Here |
|---|---|
| #945: the input grows with the typed text, from `--answer-width` to the text column | D1: gap fill and numeric |
| #945: the width follows only what is typed, never the right answer | by construction (D1); web-content-items/R11-S10 |
| #945: no sideways scroll at 360 px | web-content-items/R11-S9, web-item-numeric/R3-S8 |
| #945: check gap fill and numeric | both |
| #696: empty quote for a `]` at a line start | D6 |
| #696: "remove the extra slash" for `[]` | D7 |
| #696: the input sits below the baseline | `vertical-align: baseline`; "line stays `--control-height`" replaced by D4 |
| #696: `textTooLongNoGap` has no fix clause | already done (D9) |
| #696: the no-gap long-text test is weaker than its scenario | D8 |
| #696: the first input sits 4 px right of the column edge | D5 |
| #696: the input margin equals the focus ring's width | D3 |
| #696: the dropdown select sits below the baseline | `vertical-align: baseline` |
| #696: a character typed before the mount effect is overwritten | already done (D9) |
| #696: controls on consecutive lines touch (gap fill, dropdown, numeric, preview) | D4; numeric questions are already `--space-section` apart, so its row gets no margin |

The issue's text names a "web-item-gap-fill" spec line. No such capability exists: the gap-fill editor and View are web-content-items R9 to R11, and answering is web-student-content R4 and R5 (not changed).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-items`: R10 (messages for a `]` at a line start and for a gap with no answer), R11 (growth, baseline, margins, line height).
- `web-item-numeric`: R3 and R5 (`--answer-width` becomes the least width of the field).
- `web-item-dropdown`: R2 (the `]` message), R3 (baseline, block margin, line start).
- `web-item-word-box`: R2 (the `]` message).

## Impact

Frontend only, one PR. `ui/InlineAnswerInput`, `ui/InlineSelect`, the gap-fill and dropdown Views and their CSS, the three editors' message mappers, `en.json` and `ru.json`. No API, backend, migration or dependency. Pages with inline controls get taller lines.

## Out of scope

- Editing `.agents/design/design-code.md` (D2).
- Growth in browsers without `field-sizing` (D1).
- The word-box gap buttons (they also use `vertical-align: middle`): issue #1096.
- web-student-content R4 and R5, and any backend behaviour.
