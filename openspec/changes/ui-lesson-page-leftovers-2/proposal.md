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

Decided by the main agent on the engineer's delegation (the open questions of the first draft and the findings of the spec critic):

22. #954 in select mode: focus on the removed row's checkbox goes to the next row's checkbox, else the previous one's, else "Cancel selection" ("Add item" is hidden there; web-homework does the same). Its wording is replaced by 24.
23. #963: the editor's own "Remove row?" dialog is closed by the switch (as today, nothing is removed); focus that was in it follows the fallback of decision 17: Title, else heading. This narrows the "or in a dialog" of 17: dialogs of the page that stay open across the switch keep their focus.
24. Replaces the wording of 22: the next enabled checkbox, else the previous enabled one, else "Cancel selection". The "Selected: N" announcement may change when a ticked item leaves.
25. #962: every late part or item answer (create, save, move, delete, rename) after the lesson is found gone returns early after its guard release: no announcement, no address change, no reload, no focus move.
26. #953: "Close item" after a Save 404 when the part has already left the page sends no request and shows no "This part no longer exists"; it closes and focuses the neighbour part, as the part case does.
27. The first run of R1-S46 uses a theory item.
28. "Else its heading" leaves the scenario (it stays as the last fallback in the code, with a unit test); the outside-focus run uses a control that exists on both sides of 64rem, with one behaviour per scenario.
29. Live-check item 6 names account, locale and state.
30. The rows that other list answers remove under focus or keep stale exist on main: a follow-up issue of their own (#1030), in milestone 14 Teaching comfort.

Decided by the main agent on the engineer's delegation (code review):

31. R8-S38, "nothing else is announced": when the removed item was the last one of the whole lesson that can be selected, the bar also says "Nothing here can be added to homework.", as web-homework R1 requires. The runs of R8-S38 keep an item to select in another part.
32. R21-S11: the parent line exists only in the phone title bar, so only the 360 px run checks it.
33. #963: one general focus key serves every control of the pane (design decision 7), with no special keys for the head buttons.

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

- `web-content-items`: R1 (R1-S38 changed, R1-S43 to R1-S49 new), R8 (R8-S35 changed, R8-S38 and R8-S39 new), R21 (R21-S11 new).
- `web-content-structure`: R9 (R9-S44 new).

No ADDED requirement.

## Impact

Frontend only: `frontend/src/pages/LessonPage.tsx`, `pages/useItems.ts`, `pages/PartDialogs.tsx` (callers only, if needed), `ui/EditorPane.tsx`, `pages/LessonPreviewPage.tsx`, and their Vitest and Playwright tests. No API, data, copy, i18n or dependency change. Open PR #1020 will edit two of these files.

## Out of scope

- What the 64rem switch still loses (half-typed markup, empty lines in word lists, a running upload, undo history, scroll, "Replace" and row-removal dialogs): #695.
- Keeping one mounted editor across the switch.
- The student lesson page's title order (web-student-content R3-S7).
- #612 (pending focus tied to a render).
- Focus on a control outside the editor that the 64rem switch itself removes (an outline row, the tree).
- A parts list answer that drops a part with no open unsaved item: no message and no focus handling is added.
