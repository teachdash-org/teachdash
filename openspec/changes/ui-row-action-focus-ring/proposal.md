# Proposal

## Why

A row button keeps the width of its longer busy label, and that hidden width is inside the button. On `/admin` the focus ring of "New invite link" therefore surrounds about 51 px of blank space after the label against 13 px before the icon's drawing (issue #1087), and the hover and pressed fills are lopsided the same way. The layout must still not jump while the request runs.

The issue also names `/teacher/students`. There the idle label is the longest in `en` and `ru`, so the focused ring is already even; only `/admin` is visibly lopsided (research).

## Clarifications

### The engineer's standing answers

1. No edit under `.agents/design/`.
2. No new dependency; no new or changed token, radius or shadow (else a question, and the change is parked).
3. Locale keys go next to the own section (this change adds none).
4. Unattended run: the engineer delegated the gates and the questions (spec, code, archived).

### Decisions after research

All decided by the main agent on the engineer's delegation.

- **D1. Which fix?** Options: A1 centre the label (detaches the icon, still lopsided); A2 centre icon and label (content indents unevenly per row and jumps at the start of a request); B1 kept width outside the button (the button grows while busy, against R29, R29-S2 and design-code "Loading"); B2 an inner face that hugs the shown icon and label carries the ring and the fills, the button keeps its size; C shorter busy copy (fragile). Chosen: B2. Reason: the only one with an even ring where nothing moves and the look at rest is the same. It is the issue's second fix ("keep the kept width outside the ring"). Undo: revert the `Button.tsx` branch and the CSS; no page changes.
- **D2. Hover and pressed fill: move to the face with the ring, or stay on the whole button?** Chosen: move. Reason: otherwise the fill has the same lopsided blank and disagrees with the ring. Undo: one CSS rule group.
- **D3. Forced colours: the button's transparent outline is painted there, so two rings show.** Options: accept; zero the button's outline. Chosen: accept (R29 excepts forced colours, D10). Reason: the current rail item does the same by design-code "States", and `outline: none` is never used. Undo: one media rule.
- **D4. Scope: every `rowAction` button with a `busyLabel` (`/admin` and `/teacher/students`), or `/admin` only?** Chosen: every one, in the shared `Button` (narrowed by D11 to the `quiet` ones); `StudentsPage.tsx` is not edited. On `/teacher/students` nothing changes to the eye today (its idle label is the longest); the issue's claim about that page is corrected in this proposal. Reason: one rule in one component, and a later longer busy label stays even. Undo: none needed apart from D1's.
- **D5. Spec delta.** Options: a new scenario in web-client R29; a new requirement; deltas in the page capabilities. Chosen: MODIFIED web-client R29 with one new scenario, R29-S10; S1-S9 keep their text. No delta for `web-teacher-students` (draft #1324) or `web-admin-teachers`. R30-S1 stays true: the global rule is kept and no `outline: none` is written; R29 says where the ring of these buttons is drawn. Reason: R29 already owns the kept width, and one shared component has one rule. Undo: drop the scenario and the sentence.
- **D6. Is a ring on an inner part against the design code? ENGINEER MUST LOOK.** "States" asks for a visible outline on every interactive element, never `outline: none`, and itself draws the ring of the current rail item on an inner part with the item's own outline transparent. It neither forbids nor contradicts D1, so this is no stop-list item. The file is not edited (standing answer); the rule is recorded in R29 and in `design.md`. `design-code.md` "States" does not name this second inner ring; whether to add a line there is the engineer's choice. The missing line is not filed as an issue.
- **D7. Hit area.** Options: the whole button; the face only. Chosen: stays the whole button, including the kept width (as today), larger than the ring. Reason: WCAG 2.5.8 allows it, and shrinking it would move targets. Undo: none needed.
- **D8. Tests.** Options: Vitest only; Vitest and one Playwright test. Chosen: new Vitest tests (DOM and CSS text) and one Playwright geometry test for R29-S10 (runs on `main` only). No existing test changes; the DOM must keep `busyButton.spec.ts`'s `:scope > span > span` selectors. If an existing test turns out to need a change, it is reported, not made silently. Reason: jsdom has no layout, so the spaces around the content are measured only in a browser. Undo: delete the new tests.

### Decisions after the spec critic

Decided by the main agent on the engineer's delegation (findings of frontend-spec-critic-1).

- **D9. web-client R27-S8 says the icon is the button's first child, which a face breaks.** Options: MODIFIED R27 with S8 reworded; an exception written only in R29. Chosen: MODIFIED R27, S8 only. Reason: a main-spec scenario must stay true. No open PR has a `web-client` delta (checked again 2026-12-27). The R27-S8 tests stay as they are. Undo: restore the S8 text.
- **D10. The R29 sentence and forced colours.** Options: except them in the sentence; suppress one of the two rings there. Chosen: except; D3 stands. Reason: the rail precedent, and a second full ring still shows the focus. Undo: one media rule.
- **D11. Which row actions get the face?** Options: only `variant="quiet"`; face styles for all variants. Chosen: only `quiet`; a row action of another variant with a busy label keeps today's look. Reason: no caller uses another variant (constitution §7), and an unstyled face would be broken. This replaces D4's "every `rowAction` button with a `busyLabel`": today the two sets are the same. Undo: widen the condition.
- **D12 (code phase). How is a faced button marked?** Options: a class `faced`, as design D5 first said; the attribute `data-faced`. Chosen: the attribute. Reason: the existing test web-teacher-students/R5-S1 compares the class names of "Password reset link" and "Remove", and no existing test changes (D8). Undo: rename in `Button.tsx` and `Button.module.css`.
- **D13 (code phase). The box at rest in forced colours.** There the system paints a button's transparent border; a faced button has none, its face has it. Options: accept that the box hugs the icon and label; keep a border on the button too. Chosen: accept. Reason: it agrees with the ring and the fills, and two boxes at rest would be noise. Undo: one border rule.
- **D14 (code phase). The full build broke web-teacher-students/R7-S1**, which reads the reset button's label at `svg + span > span` and compares its class names and its parent's with the "Dictionary" link's. Options: change the test's selector; keep that shape inside the face. Chosen: keep the shape (the label stays in its `labels` wrapper, as in every other row action). Reason: no existing test changes (D8), and the wrapper classes stay comparable. Undo: drop the wrapper and change the test.
- **D15 (code phase). A quiet row button with a busy label and no icon.** No caller has one, but the props allow it, and the first code kept room for the missing icon. Options: leave it; no face without an icon; take the icon's room only where there is an icon. Chosen: the last. Reason: R29 covers every such button, and the other row action rules already depend on the icon-led class. Undo: two CSS rules.

## Research

One angle, a frontend research (frontend-researcher-1): the users of `rowAction`, the geometry in `en` and `ru`, the fix options and the specs and tests that state the geometry. Conclusion: keep the button's width and hit area and draw the ring and the fills on an inner face around the shown icon and label (B2); it stays inside the shared `Button`, uses existing tokens only and is the same at rest (measured in Chromium and WebKit).

## What Changes

- A quiet row button that keeps width for its busy label draws its focus ring and its hover and pressed fill around the shown icon and label only (in forced colours the button's own ring shows too). Its size, hit area and content position do not change, idle or busy.
- web-client R27-S8: the icon is first in the button's content, which is the button or, for such a row button, its inner face, and the face then has the icon-led start inset; no behaviour change.
- web-client R29: one sentence for the above and the new scenario R29-S10. To stay under the length limit the other sentences are reworded and the sentence on the disabled login, set-password and "Add teacher" fields leaves the text, because R29-S9 already states it; no behaviour change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-client`: R27 (wording of R27-S8 only) and R29 (where the ring and fills of a quiet row button with a busy label are drawn).

## Impact

Frontend only, one PR: `frontend/src/ui/Button.tsx`, `frontend/src/ui/Button.module.css`, `frontend/src/ui/Button.test.tsx` and `frontend/e2e/busyButton.spec.ts`. No API, backend, migration, dependency, token or locale key. No page file changes.

## Out of scope

- Row actions of a variant other than `quiet`, buttons without a busy label, form submits, the password toggle and other `reserveLabel` buttons.
- `StudentsPage.tsx` and `web-teacher-students` (draft #1324).
- A ring while the button is busy.
- Any edit under `.agents/design/`, and any change of copy.
