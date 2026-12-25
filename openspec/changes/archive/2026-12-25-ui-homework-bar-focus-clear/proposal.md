# Proposal

## Clarifications

Decided by the main agent on the engineer's delegation:

1. Ordinary frontend change (the fix is in `frontend/src`) with a minimal spec delta: MODIFY web-homework R16 only as far as needed, no added requirement.
2. Proof before the merge is a Vitest test that fails without the fix; the e2e spec runs on main after the merge. The e2e test is not weakened.
3. The PR has `Closes #1132`; #1127 is the same failure, named here and closed by hand.
4. If research shows a different cause, follow the evidence and log it.
5. `EditorPane` stays unchanged, by an option of the hook.

Decided in the unattended run:

6. The rule covers the whole homework `main`, the panel included; it skips controls inside a sticky or fixed box.
7. The homework focus targets get `scroll-margin-block: var(--space-adjacent)` (scroll positions are whole pixels; the test allows 0.5 px).
8. `EditorPane` is unchanged, through an option of the hook.
9. Spec: MODIFIED R16, where only the last line of S4 names fields, buttons and links; no new requirement or scenario.
10. The researcher's proposal of a `workflow_dispatch` e2e run is rejected: the night rules forbid e2e before the merge.
11. The student lesson page has the same gap against the tab bar: outside this change, follow-up issue.
12. No screenshots: nothing looks different.
13. The follow-up issue for the lesson page is #1137.
14. A control that is not a field is skipped while the last input was a pointer (a flag set on `pointerdown`, cleared only by `keydown`); fields and `EditorPane` behave as today.
15. A control in a sticky panel that is not yet stuck (side panel below 64rem) is left to the browser's own scroll; design.md names it as a known limit.
16. The live check of the side panel is at 1000x700, and task 1.3 names the selector and how it is verified.

Research angle (one, frontend): why the focused control is covered on phone-safari. Conclusion: the page is wrong and the test is right.

## Why

The e2e test of web-homework/R16-S4 fails on phone-safari on main (#1132; #1127 is the same failure, to be closed by hand by the main agent). A button focused by Tab stays under the homework bar, which R16 forbids.

- Proven: the homework page scrolls only fields (input, textarea, select) into the clear; in CI the "Answer again" button, focused by Tab, is covered by the bar. Later controls (Save, "Send to", the disclosure, all of Shift+Tab) were never reached in CI.
- Inferred, not proven: WebKit's mechanism. It either ignores the reserving `scroll-padding` or reveals the focus on a timer, after the test has looked.

## What Changes

- On the student homework page every control focused by key, or by script after a key, not only a field, is scrolled clear of the bar and the tab bar, if it is not clear already. A tap or click scrolls nothing new. Controls inside a sticky or fixed box are left alone.
- web-homework R16-S4 names fields, buttons and links.
- The content editor behaves as before.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-homework`: R16, last line of scenario S4.

## Impact

`frontend/src/ui`: `keepFieldClear.ts`, `HomeworkLayout.tsx`, `HomeworkLayout.module.css`, `HomeworkLayout.test.tsx`. No API, dependency, migration or copy change.

Proof before the merge is Vitest. phone-safari is proven only by the next run of main after the merge.

## Out of scope

- The student lesson page, which has the same gap against the tab bar: follow-up issue #1137.
- The content editor.
- Changes to the e2e test.
