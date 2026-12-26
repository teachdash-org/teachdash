# The "Sent answer" box: a readable line length

## Clarifications

Unattended run (orchestrator mode). Sources: `.agents/reports/ui-sent-answer-measure/clarify.md` and `.agents/reports/ui-sent-answer-measure/frontend-researcher-1.md`.

### The engineer's words

1. "#1015 touches the free-text item on the student lesson page, which another run's #505 also changes: keep edits there minimal."
2. "en.json and ru.json: add keys next to your own section." (no key is added by this change)
3. Earlier pattern (#956, `ui-teacher-comment-measure`): the comment text is capped at 50ch with a `ch` max-width, no token change.

### Decided by the main agent on the engineer's delegation (2026-12-26)

**Engineer must look: D1, D2 and D3.**

- **D1 The cap is on the text, not on the box (departs from the issue's "only a cap on the box fits").** One CSS line on `.sentBox` in `frontend/src/items/free-text/entry.module.css`, after `padding`: `padding-inline-end: max(var(--space-group), 100% - 50ch - var(--space-group));`, with a short CSS comment saying why. The box keeps the full column. No TSX change, no refactoring, rename or moved code (#505). Undo: delete the line.
- **D2 The value is `50ch`, as in #956.** Undo: change the value.
- **D3 All four pages that show the box are covered, not only the two the issue names:** student lesson, student homework, teacher lesson results and teacher homework review, through the one shared rule. Undo: the same line.
- **D4 Spec (routine).** MODIFIED `web-item-free-text` R6 only, no ADDED requirement: the requirement copied whole, one sentence added, the padding clause of R6-S2 adjusted (the end padding is `--space-group` at least and grows in a wide column), and a new scenario R6-S8. The added sentence is "The box fills the item column; its text is at most 50ch wide."; every sentence of the requirement on `main` stays.
- **D5 R6-S8 (routine).** A Playwright scenario over the real backend, 1280x800, `en` and `ru`, a long answer of about 900 characters, on the student lesson page and the teacher's lesson results page. No character count is asserted (fonts differ): it is a measurement in design.md and a live-check item. The narrow case (end padding `--space-group`) is read in the same test at 360 CSS px.
- **D6 (routine)** A Vitest CSS-text guard in `frontend/src/items/free-text/AnswerResult.test.tsx` (precedent: `ui/Button.test.tsx`, `ui/SearchField.test.tsx`), since e2e runs only on `main` after the merge. Undo: delete the guard.
- **D7 (routine)** The shot list of the research, plus one full student homework page with the long answer (critic F4). No existing shot shows a long sent answer, so nothing is retaken (the issue's second checkbox).
- **Critic round 1 (routine).** `frontend-spec-critic-1`: F1-F5, all fixed as it proposed (R6-S8 limits and width assertion, the requirement sentence kept, the homework shot, the live-check accounts).

### Research

One angle, `frontend-researcher-1` (where the cap goes, its value and its proof). Conclusion: cap the text with the end padding of the box (D1); `50ch` gives 74 characters on the fullest line in `en` and 63 in `ru` (Chromium, measured on a standalone page); the box is drawn on four pages; no existing test should break (from reading their assertions; none was run).

## Why

A long free-text answer in the "Sent answer" box fills the whole column, up to 90 characters a line in `en` and 76 in `ru` on desktop, past the readable measure of about 80 that the design rules ask for (#1015).

## What Changes

- The text in the "Sent answer" box keeps its lines to at most `50ch` of its own font. The box keeps its full width, fill and markup.
- `web-item-free-text` R6 gains one sentence, its scenario R6-S2 says how the end padding behaves, and a new scenario R6-S8 proves the cap in a browser.

## Out of scope

- The student's text area (it stays uncapped, so the sent text wraps differently from the typed text).
- The teacher's comment box (#956), tokens, copy, i18n, focus, keyboard and `aria-*`; TSX and page files.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-item-free-text`: MODIFIED R6 (the result and the stored answer of a free-text item): the measure of the sent text and the new scenario R6-S8.

## Impact

`frontend/src/items/free-text/entry.module.css` (one declaration and a comment), a guard in `frontend/src/items/free-text/AnswerResult.test.tsx` and a new test in `frontend/e2e/itemFreeTextAnswer.spec.ts`. No backend, API, data or dependency change.
