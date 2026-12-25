# Proposal: ui-item-teacher-only (#486)

## Clarifications

Unattended run. The engineer delegated the gates and the questions of this issue to the main agent. Decisions 1-11 and D12-D24 below are all **decided by the main agent on the engineer's delegation**.

**Engineer must look:** there is no marker in the lesson tree, although the issue asks for one. The tree lists lessons and parts only, no items (decision 8).

1. Q1: a checkbox "Hidden from students" under the editor head, outside the Save form. None on a local draft or on an item that is gone.
2. Q2: it saves at once with its own call under the page's item guard. The input stays enabled and shows "Saving…"; the marker follows the server's answer, not the click. After a network or 5xx failure the list is read again. A fast double press sends no crossed requests; the last state the server confirmed wins.
3. Q3: 409 `ITEM_IN_HOMEWORK` is an alert under the checkbox; 404 behaves as a failed move (web-content-items R3-S13); 401 and 403 go through the client handlers.
4. Q4: a neutral badge with text and an `eye-off` icon, under the text in the item row and under the position line in the head; also part of the row's accessible name. The icon comes from the project's own icon source (`ui/icons.tsx`, hand-written inline SVG): an `eye-off` drawn from the `eye` path and a slash. No new dependency, token, radius or shadow.
5. Q5: "How students see it" stays; a hidden item adds the line "Students do not see this item while it is hidden."
6. Q6: select mode (homework) disables hidden rows with a visible reason. It is written into R23.
7. Q7, Q8: the preview page leaves hidden items out, an emptied part shows the existing "Nothing in this part yet."; `en` and `ru`, 360 px and keyboard.
8. O1: no marker in the lesson tree, because the tree lists no items. A deviation from the issue's text. It is checked again after PR #1080 (lesson tree) is merged: if the tree then lists items, the marker is added.
9. O2: R23 and R24 are new, R22 and R8 are modified. Within the size limit.
10. O3: the head leaves room for the fields of #487 (attempts and hint).
11. The text for `design-code.md` goes only into the PR block "Decisions to check"; the file is not edited.

Added by the orchestrator (orchestrator, unattended run):

- D12. The checkbox and the badge are part of the editor head (the checkbox is its last row), so "the head alone" of R1-S4, R3-S31 and R7-S3 and "directly under the head" of R3-S11 stay true. An item of an unknown type has the checkbox too.
- D13. The head shows at most one alert, in the existing notice place under the head, directly under the checkbox: a press of the checkbox clears the alert of a failed move, a press of "Up" or "Down" clears the alert of the checkbox. The checkbox alert also goes when another item is selected.
- D14. While the call runs the box shows the requested state with "Saving…", the badge and the preview line show the last state the server confirmed. A further press sends nothing and changes nothing. All other item and part requests are ignored, Save included; the typed text stays. A press on another row still selects.
- D15. A press of the checkbox while any other request holds the guard (Save, move, delete, create, part move, a retry of a part's items) sends nothing and the box keeps its state.
- D16. The 200 answer replaces the row (as Save does); the draft is not touched: unsaved title and text stay unsaved, nothing of them is sent, and the next Save sends the version the draft was based on. The save-error and conflict banners stay.
- D17. Network failure or 5xx: the part's items are requested again under the same guard, with "Saving…" still shown. If the list shows the item in the requested state, the change did happen: it counts as a success (badge, announcement, no alert). Otherwise the box shows the listed state and the alert "Something went wrong. Please try again." If the list request fails too: the box returns to the last confirmed state, the same alert, and the part shows "The items could not be loaded." with "Try again" (R3-S12). If the list no longer holds the item, or answers 404: the existing paths (R8-S19, R1-S39, R3-S28).
- D18. 403: the client handler runs first; if the page is still shown, the box returns to the confirmed state with the same generic alert and no list request. 401: the session-ended flow, no text.
- D19. 404 uses the code path of a failed move (R3-S13, R3-S28, R3-S29, R3-S30): extracted, not copied.
- D20. The item left while the call runs: a 200 only updates its row (no announcement, as Save); a 409 or 403 shows nothing; after a network failure or 5xx the list is still requested, with no alert; a 404 as R3-S29. If the item is open again when the answer arrives, it is shown as if never left. After leaving the lesson page the answer changes nothing.
- D21. Select mode: a hidden row is disabled with "Cannot be added: it is hidden from students.", also when its type is display-only. The badge is not repeated there. An item found hidden by a list read again after it was ticked is not counted and not sent.
- D22. The count line of a part keeps counting hidden items (items R9).
- D23. In the gone state: no checkbox and no badge.
- D24. Known and accepted: a list request of the part that started before the press and answers after it can put the old state back (only the re-read of select mode after a 404 runs outside the guard); Save has the same limit. A call that never answers holds the page's guard as every item request does; leaving the page is not blocked.

Research angles (agreed by the main agent on the delegation):

- frontend-researcher-1, the control, its saving and errors, the marker, the preview and Russian or phone layout: the backend on main is ready; the frontend drops `teacherOnly` today, so the preview page shows hidden items now; a native checkbox under the head, saving at once under the item guard, plus an `eye-off` badge and a preview filter cover the issue; the lesson tree has no items to mark.

## Why

A teacher can hide an item from students in the backend (#427), but the web client has no switch for it and drops the flag: hidden items look like any other, and the teacher's preview shows them as if students saw them.

## What Changes

- The editor head of a saved item gets the checkbox "Hidden from students", which saves at once.
- A hidden item carries an "eye-off" badge with text in its row and in the editor head; "How students see it" says students do not see it.
- Select mode (homework) does not let a hidden item be ticked and says why.
- The teacher's preview page leaves hidden items out.
- English and Russian, phones and keyboard.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-items`: R23 (the switch, the marker, select mode) and R24 (Russian, phones, keyboard) added; R22 (hidden items left out of the preview, R22-S14) and R8 (R8-S1 tab order) modified.

## Impact

Frontend only: `frontend/src/api/items.ts`, `pages/LessonPage.tsx`, `pages/useItems.ts`, `pages/useLessonPreview.ts` or `pages/LessonPreviewPage.tsx`, `ui/EditorPane.tsx`, `ui/ItemRows.tsx`, `ui/icons.tsx`, `i18n/en.json`, `i18n/ru.json`, and Vitest and Playwright tests. Uses the existing `PUT`/`DELETE .../teacher-only` calls. No backend, data, migration, dependency or token change. Open PR #1080 edits `LessonPage.tsx` and `items.spec.ts`; #1047 and #1065 edit the i18n files.

## Out of scope

- A marker in the lesson tree (decision 8).
- The hint and attempts fields of #487.
- Editing `.agents/design/design-code.md` (decision 11).
- A change of `web-homework` R1: the select-mode rule is in R23.
- The student pages and the backend.
