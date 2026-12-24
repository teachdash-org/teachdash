# Proposal: ui-lesson-page-leftovers-2 (#1001)

## Clarifications

Unattended run. Decisions of the owner, 2026-12-24 (issue #1001 and its comment):

1. All seven points (#953, #954, #955, #957, #962, #963, #964) in one change and one PR.
2. #954: a late 404 of a left Save removes the row of the deleted item; the selection and the focus do not change. The 404 run of web-content-items R8-S35 changes.
3. #955: the notice "This item no longer exists" goes away after the next successful create in that part or the next successful list answer, whichever comes first.

Decided by the main agent on the engineer's delegation:

4. #957 reverses decision 7 of the archived `ui-lesson-preview` design; the student lesson page stays out of scope.
5. web-content-items R2 and R3 stay unmodified if possible: open PR #1019 modifies R2, open PR #1020 modifies R3 (and web-content-structure R21); `workflow.md` forbids parallel changes of one requirement. #1020 also edits `LessonPage.tsx` and `EditorPane.tsx` later.
6. At most 4 ADDED requirements; MODIFIED is preferred.
7. D1 (#954): the late row removal is silent, with no banner (R8-S35 says no banner for a dropped answer).
8. D2 (#954), ENGINEER MUST LOOK: only when the focus is on the removed row itself does it move: next row, else previous, else "Add item". Everywhere else the owner's "focus does not change" holds.
9. D3 (#964): with the drawer open (64-80rem) the part head is inert, so focus goes to the current lesson's link in the drawer.
10. O1 (#954), ENGINEER MUST LOOK: if the same item is open again when the late 404 arrives, nothing changes (removing the row would drop the selection); its next Save shows the gone state.
11. O2 (#955): "list answer" means that part's items list; the gone path's own reload does not count; a failed list request replaces the notice with the reload alert, as now. The notice leaves silently.
12. O3 (#962): late part delete and rename-404 answers that change `?item` are included.
13. O4 (#953): the variant "Close item" after a Save 404 when a list answer already removed the row is included (same function).
14. #964: not "always focus after gone" (it would pull focus on a plain first load); focus moves only when the focused element left the page with that render.
15. O-A1 (#963): the focus is saved and restored around the remount by a small hook in the editor pane; no portal or single mount position (hazards with modals, iframes and #1020; harder to undo).
16. D-A1 (#963): the caret and the selection of a text field are restored together with the focus where the control supports it.
17. #963 target: the same control, else the Title field, else the editor heading; in the gone state "Close item" stays "Close item". Focus outside the editor pane, or in a dialog, is not touched. The scenario covers only focus that is on a control of the pane at the moment of the switch (O-A4: a control disabled by a running Save has already lost it).
18. O-A2, O-A3, ENGINEER MUST LOOK: the remount also rewrites half-typed gap, dropdown and word-box markup, drops empty lines in word lists and silently cancels a running upload. Out of scope; the spec claims neither that such text nor an upload survives.
19. O-B1 (#957): the loaded title replaces the router-state title once the page has loaded (course, lessons and parts settled, as now for the back label).
20. D-B1 (#957): no announcement when the `h1` text changes after the load.
21. The follow-up of decision 18 is a comment on the open issue #695 (same root cause), not a new issue. The open issue #612 (pending focus tied to a render) stays separate.

Research angles (agreed by the main agent on the delegation):

- frontend-researcher-1, the gone paths and late answers (#953, #954, #955, #962, #964): all five are still on main 7b340ff4a; small shared pieces fix them; web-content-items R2 and R3 can stay unmodified and no ADDED requirement is needed.
- frontend-researcher-2, the preview title and the layout switch (#957, #963): both are still there; #963 is fixed by restoring focus around the remount, #957 by the loaded title first in the `h1`; the remount loses more than focus (decision 18).

## Why

Seven small defects of the teacher's lesson page and its preview, found in reviews and merged into one issue: focus falls to the wrong place or to `<body>`, a row of a deleted item and an old notice stay, answers that arrive after the lesson is gone still act, and the preview shows an old lesson title.

## What Changes

- "Close item" after a list answer removed the row or part focuses the nearest one left (#953).
- A late 404 of a left Save removes the row of the deleted item, silently (#954).
- The notice "This item no longer exists" leaves after the next create or items list answer of its part (#955).
- Item and part answers that arrive after the lesson not-found state change nothing (#962).
- A tree link of a part that leaves after its first items load hands focus on (#964).
- The item editor keeps focus and the caret when the window crosses 64rem (#963).
- The preview `h1` takes the loaded lesson title over the router-state one (#957).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-items`: R1 (R1-S38 changed, R1-S43 to R1-S47 new), R8 (R8-S35 changed, R8-S38 and R8-S39 new), R21 (R21-S11 new).
- `web-content-structure`: R9 (R9-S44 new).

No ADDED requirement.

## Impact

Frontend only: `frontend/src/pages/LessonPage.tsx`, `pages/useItems.ts`, `pages/PartDialogs.tsx` (callers only, if needed), `ui/EditorPane.tsx`, `pages/LessonPreviewPage.tsx`, and their Vitest and Playwright tests. No API, data, copy, i18n or dependency change. Open PR #1020 will edit two of these files.

## Out of scope

- What the 64rem switch still loses (half-typed markup, empty lines in word lists, a running upload, undo history, scroll, "Replace" and row-removal dialogs): #695.
- Keeping one mounted editor across the switch.
- The student lesson page's title order (web-student-content R3-S7).
- #612 (pending focus tied to a render).
- A parts list answer that drops a part with no open unsaved item: no message and no focus handling is added.
