# Teacher's comment: a readable line length

## Clarifications

Unattended run (orchestrator mode). Sources: `.agents/reports/ui-teacher-comment-measure/clarify.md` and `.agents/reports/ui-teacher-comment-measure/frontend-researcher-1.md`.

### The engineer's decisions (issue #956)

1. (2026-12-24, not objected to the main agent's assumption) Cap the teacher's comment text with a `ch` max-width, about 75 characters; no design token change. Changing or deleting a token, radius or shadow, or a new dependency, is on the stop list.
2. (2026-12-23, stands) The result word is "Not correct" / «Неверно».

### Decided by the main agent on the engineer's delegation (unattended run)

**Engineer must look: D1 and D3.**

- **D1 The value is `50ch`, not `75ch` (departs from the issue's number).** The issue's "about 75ch" means about 75 characters. 1ch is about 10 px at 16 px system-ui and prose averages about 7.2 px per character, so `75ch` (about 756 px) is wider than the 616 px text column and changes nothing; `50ch` gives at most 77 characters per full line in en and 63 in ru (Chromium). Undo: change one value.
- **D2 The cap is on the comment text (`.text`), not on the box.** The box keeps the full column and `web-student-content/R7-S2` ("the box fills the column") stays true; a box cap would fail it at 640 px (200% zoom). Cost: a strip of sunken fill to the right of a long text. Undo: move one declaration.
- **D3 The "Sent answer" box is left as it is (departs from the issue's scope; engineer must look).** It is the student's own text in a box of `items/free-text/entry.module.css` shared with the teacher's results page and holds the text itself, so only a box cap fits it and that would make it narrower than the comment box above it. Follow-up issue #1015. Undo: cap it in #1015.
- **D4 Spec (routine).** MODIFIED `web-student-content` R6 (copied whole, one sentence added) and one new scenario R6-S10, a Playwright test in a new test of `frontend/e2e/studentVerdict.spec.ts`; no existing scenario or test changes. No token, copy, i18n, focus or `aria-*` change.
- **D5 (F1, routine) CI asserts only the font-independent part of R6-S10.** The text is no wider than `50ch` of its own font and the box spans the column with the R6-S2 fill and padding, in `en` and `ru` at 1280x800. The at-most-80-characters line count stays a measurement in design.md and a live-check item (e2e runs in CI only after the merge and the count was measured on macOS fonts only). Undo: add the assertion back.
- **D6 (F2, routine)** The R6 sentence names the cap as the test checks it: "The comment text is at most 50ch wide, so its lines hold about 80 characters at most."
- **D7 (F3, routine)** The shot list justifies one full screen and makes the short-comment crop required; task 2.1 is one test per language in a loop with the language in the title.
- **Overlap check (2026-12-24).** Open PRs #1013 (web-client R24, web-item-numeric R1), #1009, #999, #997 and #987 change no `web-student-content` requirement. This change adds no token and does not modify web-client R24, so it does not overlap #1013 (which adds `--hint-width`).

### Code phase, decided by the orchestrator on the engineer's delegation (unattended run)

- **D8 (routine) No second merge of `main`.** `origin/main` had not moved at the check before the full runs (task 3.3), so no merge was made; it moved by 19 commits during the 30-minute e2e run, none touching `TeacherComment`, `studentVerdict.spec.ts`, `studentSetup.ts` or `web-student-content`. A merge then would have needed the full runs again. Undo: merge `origin/main` into the branch and rerun the full suites.
- **D9 (routine) The ru crop shows a Russian comment text.** Shot list item 2 is about Russian line length; the first final take used the English comment, so that one crop was retaken with a Russian comment of 826 characters (longest full line 62 characters). Undo: retake with the English text. Report: `frontend-implementer-6.md`.
- **D10 (routine, process)** The slice commits b966de48 and cdf2b88d came from implementer runs that went on after an interim hand-back; the later overlapping runs were stopped. Lint, format, design-token and scenario checks, the full Vitest run (5196 passed) and the full 3-project Playwright run (3933 passed, 0 failed, 693 skipped) ran on cdf2b88d after that. Report: `frontend-implementer-1.md`.

## Why

A long teacher's comment fills the whole 616 px text column, 91 characters per line in en and 76 in ru, past the readable measure of about 75 and under 80 characters that the design rules ask for (#956).

## What Changes

- The comment text in the box of the result block keeps its lines to at most `50ch` of its own font. The box keeps its full width, fill and padding.
- `web-student-content` R6 gains one sentence and a new scenario R6-S10 proves the cap in a browser.

## Out of scope

- The "Sent answer" box (D3, follow-up #1015).
- Tokens, copy, i18n, focus, keyboard and `aria-*`; the verdict line, rows, banner and the teacher's results page.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-student-content`: MODIFIED R6 (the teacher's verdict and comment on the result): one sentence on the measure and the new scenario R6-S10.

## Impact

`frontend/src/ui/TeacherComment.module.css` (one declaration) and one new test in `frontend/e2e/studentVerdict.spec.ts`.
