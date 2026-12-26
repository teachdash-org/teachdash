# Proposal

## Clarifications

All decided by the main agent on the engineer's delegation (issue #1054).

1. Point 1, option A: from 64rem the head is shifted 13 px (`--space-group` plus `--border-width`) and the identity block back, so a head on one line does not move. On the phone the "Up", "Down", "Move" line gets the shared start-edge class.
2. Point 2: `R3-S3` gets the badge line of R23 (empty for a saved item that is not hidden). The two code comments with the same omission (`EditorPane.tsx` above `EditorHead`, `EditorPane.module.css` above `.moves`) are corrected.
3. Point 3, option A: from 64rem the footer divider is an inset `::before` as wide as the form column; the settings form's divider goes back to the column width too. Below 64rem the footer divider stays full width.
4. Point 4, option A: the existing `useKeepFieldClear` also from 64rem, on the form column only, not on the preview. The code phase first reproduces the defect in the browser (a "before" shot or a measurement on the stack). If it does not happen: no code for it, say so, and take the scenario out by a spec correction that the main agent approves again.
5. MODIFIED R3 and R8 of `web-content-items`, copied from main as it is now; new scenario `R8-S41`; no new requirement. Existing scenarios keep their numbers. Changed THENs (`R3-S2`, `R3-S3`, the divider in `R8-S32`) are what the issue asks for and are named in "Decisions to check".
6. No token, radius, shadow or dependency change. The `design-code.md` texts of the research go to "Decisions to check" word for word; nobody edits `.agents/design/`.
7. E2e specs that assert the old look (`items.spec.ts` `R3-S2`, `R3-S27`, `R8-S32`; `itemsPhone.spec.ts` `R3-S3`) are updated, not run. The change of `EditorPane.test.tsx:546` follows from point 4.
8. Shots: the shot list of the research (1280x800, light, `en`), extended by shot 6 (item 14).

Critique round 1, decided by the main agent on the engineer's delegation:

9. F1: `R8-S41` asks "wholly visible, not covered by the footer"; "ends at or above the footer's top" only for fields of the item form.
10. F2: `R8-S41` holds for a footer of one row with no banner; reserving the banner's height is out of scope.
11. F3: the preview check uses a gap input in the preview of a gap-fill item.
12. F4: a pointer press on the field itself is excluded, and so is a field that gets focus back with the window or tab (added by F8 of round 2); script focus after a button press and a click on a label scroll, as on phones today.
13. F5: shots use a theory item saved with text, then cleared and not saved; shot 5 is a full screen, so there are 3.
14. F6: new crop, shot 6 (after only): the footer with the banner of a failed Save.

## Research

One agreed angle (frontend, the editor pane's edges). Conclusion: all four points still hold by code reading (the part-head half of #615 is already fixed). The fix is CSS in the editor pane, footer and settings form, and one focus-handler change. No token, no dependency. Nothing was run in a browser; point 4 is inferred.

## Why

In the item editor the wrapped head buttons, the footer divider and a focused empty text field do not keep the form's edges: the label "Up" sits 13 px right of the fields, the divider is 4 px wider than the column on each side, and from 64rem a focused textarea can stay partly under the footer.

## What Changes

- From 64rem a wrapped head button group starts with its label on the column's left edge; a head on one line does not move. On phones the "Up", "Down", "Move" line moves toward the edge.
- `R3-S3` names the badge line that the head already has; two code comments are corrected.
- From 64rem the footer divider and the divider of the attempts and hint form are as wide as the form column. The footer's surface keeps its width; below 64rem nothing changes.
- From 64rem a field of the form column that takes focus is scrolled clear of a one-row footer with no banner. Two cases are excluded: a pointer press on the field itself, and a field that gets focus back with the window or tab.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-items`: R3 (`R3-S2`, `R3-S3`) and R8 (`R8-S32`, new `R8-S41`). No requirement text changes.

## Out of scope

- Part heads (already aligned).
- The footer divider below 64rem.
- Focus inside "How students see it" (`revealInPreview` handles it).
- A field taller than the pane.
- Reserving the height of the footer's banner or of a footer of two rows (the reserve is as on `main`).
- Edits of `.agents/design/`, the dark theme.

## Impact

`frontend/src/ui/EditorPane.tsx`, `EditorPane.module.css`, `EditorFooter.module.css`, `ItemSettingsForm.module.css`, `EditorPane.test.tsx`, `frontend/e2e/items.spec.ts`, `itemsPhone.spec.ts`. No API, backend, migration, dependency or copy change.
