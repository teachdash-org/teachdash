# Proposal

## Why

The gap buttons of the word-box View have `vertical-align: middle`, so the word in a gap stands off the baseline of the text round it, by about 1 px in Chromium and 2 px in WebKit (issue #1096). The inline input and select were moved to the baseline by #1050; the word-box gaps were left out of it.

## Clarifications

Decided by the orchestrator on the engineer's delegation (unattended run). The rejected options are in design.md.

1. The change modifies web-item-word-box R3, not R4: `middle` is pinned in R3-S11; R4 is the picker, the preview and the pages. PR #1047 is merged.
2. `.gap` gets `vertical-align: baseline`. An empty gap has no text and so no text baseline: it gets an empty inline-block through `.gap:has(> .visuallyHidden:only-child)::before { content: ''; display: inline-block; }`. Without it an empty gap moves 13.6 px up (Chromium) or 6.4 px down (WebKit) and jumps when filled. Rejected: a zero-width or no-break character (may enter the accessible name), a character on every gap (a marked gap grows to 56.4 px), a class in `entry.tsx` (a TSX change for nothing), the box on every gap (a break opportunity before a long word).
3. R3-S11: only "`vertical-align: middle`" becomes "`vertical-align: baseline`"; a new scenario R3-S15 pins the visible result. R3's text and all other scenarios stay word for word.
4. A checked gap with a wrapped word: the right or wrong icon stands by the last line, not by the middle of the box. Accepted; `ui/UnitMark` is unchanged.
5. The side margins (`--space-adjacent`; #1050 decision D3 is `--space-inline`) and the line-start rule (#1050 D5) stay out of scope; no issue is filed; they are named in the design and the PR.
6. #1099 stays a change of its own.
7. E2e: a direct measurement with a zero-size inline-block probe (the words before the gap; the label inside the word's span), tolerance 0.5 CSS px, no font metrics; never a probe inside an empty gap: compare `words baseline - gap top` empty and filled, and the paragraph height.
8. No `design-code.md` edit, no token, no TSX, no copy, no dependency.

## Research

One angle, a frontend research (frontend-researcher-1): `baseline` alone moves empty gaps by 6 to 16 px, so the empty gap needs its own inline box. The spec sentence to change is in R3-S11 (the issue names R4). With both rules the visible change for a filled gap is about 1 px (Chromium) and 2 px (WebKit).

## What Changes

- The word in a word-box gap stands on the baseline of the text.
- An empty gap stands at the same height as a filled one, and a line does not grow or shrink when its gap is filled.
- web-item-word-box/R3-S11 says `baseline`; new scenario R3-S15.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-item-word-box`: R3 (the vertical alignment of the gap buttons).

## Impact

Frontend only, one PR: `frontend/src/items/wordBox/entry.module.css` and `frontend/e2e/itemWordBox.spec.ts`. No API, backend, migration or dependency. The View is the same in the builder preview, the lesson preview and the student lesson and homework pages, so all of them change.

## Out of scope

- The side margins of the gap buttons and the line-start rule (clarification 5).
- Line breaking round the gaps (#1099).
- `ui/UnitMark` and the place of the mark icon beside a wrapped gap (clarification 4).
- `.agents/design/design-code.md`.
