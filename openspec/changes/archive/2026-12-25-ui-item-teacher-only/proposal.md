# Proposal: ui-item-teacher-only (#486)

## Clarifications

Unattended run. The engineer delegated the gates and the questions of this issue to the main agent. Decisions 1-11 and D12-D44 below are all **decided by the main agent on the engineer's delegation** (D40 to D43 by the orchestrator in the same run). D25-D44 win over earlier text.

**Engineer must look:**

- There is no marker in the lesson tree, although the issue asks for one. The tree lists lessons and parts only, no items (decision 8).
- The badge is text only, which departs from design-code Badge ("Icon + word") (D29). The row proposed for the icon table, not added: "| eye-off | `M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z` + circle cx 10 cy 10 r 2.25 + `M3.5 16.5l13-13` |".
- Existing tests change (D30): the Tab walk of `[web-content-items/R8-S1]` gains the checkbox; `[web-homework/R1-S3]` and `[web-homework/R1-S11]` count checkboxes in the item rows only, still zero. Five more changed for the same new checkbox (D41).

1. Q1: a checkbox "Hidden from students" under the editor head, outside the Save form. None on a local draft or on an item that is gone.
2. Q2: it saves at once with its own call under the page's item guard. The input stays enabled and shows "Saving…"; the marker follows the server's answer, not the click. After a network or 5xx failure the list is read again. A fast double press sends no crossed requests; the last state the server confirmed wins.
3. Q3: 409 `ITEM_IN_HOMEWORK` is an alert under the checkbox; 404 behaves as a failed move (web-content-items R3-S13); 401 and 403 go through the client handlers.
4. Q4: a neutral badge with text, under the text in the item row and under the position line in the head; also part of the row's accessible name. The decision asked for an `eye-off` icon from the project's icon source, else text only: text only (D29). No new dependency, token, radius or shadow.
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
- D17. Network failure or 5xx: the part's items are requested again under the same guard, with "Saving…" still shown. If the list shows the item in the requested state, the change did happen: it counts as a success (badge, announcement, no alert). Otherwise the box shows the listed state and the alert "Something went wrong. Please try again." If the list request fails too: the box returns to the last confirmed state, the same alert, and the part shows "The items could not be loaded." with "Try again" (R3-S12). If the list no longer holds the item: D26 and D31. If it answers 404: the existing path (R3-S28).
- D18. 403: the client handler runs first; if the page is still shown, the box returns to the confirmed state with the same generic alert and no list request. 401: the session-ended flow, no text.
- D19. 404 uses the code path of a failed move (R3-S13, R3-S28, R3-S29, R3-S30): extracted, not copied.
- D20. The item left while the call runs: a 200 only updates its row (no announcement, as Save); a 409 or 403 shows nothing; after a network failure or 5xx the list is still requested, with no alert of the checkbox (D31); a 404 as R3-S29. If the item is open again when the answer arrives, it is shown as if never left. After leaving the lesson page the answer changes nothing.
- D21. Select mode: a hidden row is disabled with "Cannot be added: it is hidden from students.", also when its type is display-only. The badge is not repeated there. An item found hidden by a list read again after it was ticked is not counted and not sent.
- D22. The count line of a part keeps counting hidden items (items R9).
- D23. In the gone state: no checkbox and no badge.
- D24. Known and accepted: a list request of the part that started before the press and answers after it can put the old state back (only the re-read of select mode after a 404 runs outside the guard); Save has the same limit. A call that never answers holds the page's guard as every item request does; leaving the page is not blocked.

After the draft (orchestrator, unattended run):

- D25. In the gone state the line "Students do not see this item while it is hidden." is not shown either.
- D26. When the list read after a network failure or 5xx no longer holds the item, it is treated exactly as a 404 of the call (the shared path of D19: the alert "This item no longer exists. The list has been updated.", the row gone, focus on the neighbour row; unsaved changes give the gone state with focus on "Close item"). So focus never ends on <body>.
- D27. "Saving…" beside the checkbox is visible text only, not announced, as the Save button's; the outcome is announced.
- D28. A lesson with only hidden or display-only items shows "Nothing here can be added to homework."

On the critique, round 1 (orchestrator, unattended run):

- D29 (F1). No new icon: `ui/icons.tsx` has no `eye-off`, and `web-client` R21 allows no icon outside the design-code table, which is not edited in this run. The badge is text only, in the neutral badge look; the icon of `StatusBadge` becomes optional.
- D30 (F2). `[web-homework/R1-S3]` and `[web-homework/R1-S11]` count all checkboxes of the page to say "no row checkboxes"; their locators are scoped to the item rows (`[data-item-id]`), the assertion (zero) stays. A fresh `reviewer` checks the diff of these tests in the code phase.
- D31 (F3). D26 applies to the open item. For both the open and a left item the list just read is the only list read, the row leaves, and the alert "This item no longer exists. The list has been updated." stands above the rows. For a left item the selection and focus stay (R3-S29). "No alert" in D20 means the alert of the checkbox.
- D32 (F4). The row badge stands on its own line from column 2 to the end, at most as wide as that space, and its text wraps below 64rem when it does not fit (`wrapLabelOnNarrow`); the head badge the same.
- D33 (F5). The page never moves focus because of a success, a 409, a 5xx or a network failure. "Focus stays on the checkbox" is promised when it was pressed by keyboard (WebKit gives a clicked checkbox no focus).
- D34 (F6). The press empties the page's hidden status (the drawer's too), so hiding a second item is announced again. "Saving…" stands outside the label, so the checkbox's name never changes.
- D35 (F7). The label is used as in the project's forms: its hit area starts at the head's left edge and the box sits inset by its own padding. No negative margin.
- D36 (F8, corrected). Only a `new` homework can be deleted (web-homework R4, R5), so the text does not ask to delete it: "This item is in a homework that is not completed, so it cannot be hidden. You can hide it once the homework is completed." / «Этот элемент входит в незавершённое домашнее задание, поэтому скрыть его нельзя. Его можно будет скрыть, когда задание будет завершено.» (U+00A0 after the first «в»).
- D37 (F9). `web-homework` R1 is MODIFIED: one clause (a hidden item is disabled too, web-content-items R23) and the title of R1-S5; the scenario's steps stay. The title stays as it is after all: `openspec validate` refuses a renamed scenario in a MODIFIED block.
- D38 (F10). The refusal text of `ITEM_TEACHER_ONLY` is not part of this change: follow-up issue #1092, milestone 14.

In the code phase (unattended run):

- D39 (reviewer-1 F1, decided by the main agent on the engineer's delegation). An approved THEN is corrected: R23-S31 said the "Add to homework" dialog "lists and sends the second item only", but the dialog lists no items (web-homework R2). It now says "sends the second item only"; the test asserts that the `itemIds` of the `POST` hold exactly that item.
- D40 (reviewer-4 F8). R24-S2 asked for the alert of R23-S13 with hidden items only, but that alert comes from hiding an item that is not hidden. The GIVEN and WHEN now name such an item; the THEN is unchanged.
- D41 (reviewer-2 F4). The new head checkbox also changes these existing tests, with no weaker assertion and no changed THEN (checked by a fresh `reviewer`): `[web-content-items/R1-S22]` in `items.spec.ts` (one more control in the list), `[web-content-items/R7-S3]` in `ItemEditor.test.tsx`, `[web-homework/R3-S9]` in `HomeworkDialog.test.tsx`, `[web-content-items/R11-S5]` in `items/gapFill/View.test.tsx`, and the badge test of slice 1 in `EditorPane.test.tsx`.
- D42 (visual-reviewer-1 F1). The head of a saved item keeps the line of the badge free while the item is not hidden, so the checkbox and the buttons under or beside it stay where they are when the badge comes or goes. Without it the box moved about 30px down after a tick, and a second click at the same spot pressed "Up", "Down" or "Delete". Cost: an empty line in the head of a visible item. No scenario changes. Rejected: the badge below the checkbox (against R23-S4 "under its position line", D12 and D13).
- D43. With the line of D42 the editor of a short item is about 20px taller than an 800px window, so the page can scroll. On macOS the "End" key then scrolls the page and does not move the caret, as it does on every longer page. In `items.spec.ts` five tests that pressed "End" only to put the caret at the end of a field now set the caret directly: `[web-content-items/R7-S12]`, `R8-S6`, `R8-S17`, `R8-S19` and `R8-S30`. Only this caret setup changes (in some of them it stands inside the WHEN or THEN part of the test); no assertion changes. `R8-S27` keeps its two presses of "End": a click before them already puts the caret at the end. A fresh `reviewer` checked the diff.
- D44 (full Linux e2e run on 19c9ad08c, direction by the main agent). With the wider fonts of Linux the head badge wrapped to two lines at 320px, because on a phone it stood in the narrow title column beside "Delete", and the checkbox moved again. In the phone layout (below 64rem) the badge's line now takes the full width of the head, still under the position line, so one line of the badge fits with wider fonts too. The words still wrap when they do not fit even there (R24-S2). The badge stays before the buttons in the reading order; the focus order does not change. Rejected: room for two lines (a bigger hole), no wrapping (it could clip or overlap), a smaller font. The position test also runs with wider text, because the fonts of one machine cannot show the defect.

Research angles (agreed by the main agent on the delegation):

- frontend-researcher-1, the control, its saving and errors, the marker, the preview and Russian or phone layout: the backend on main is ready; the frontend drops `teacherOnly` today, so the preview page shows hidden items now; a native checkbox under the head, saving at once under the item guard, plus a badge and a preview filter cover the issue; the lesson tree has no items to mark.

## Why

A teacher can hide an item from students in the backend (#427), but the web client has no switch for it and drops the flag: hidden items look like any other, and the teacher's preview shows them as if students saw them.

## What Changes

- The editor head of a saved item gets the checkbox "Hidden from students", which saves at once.
- A hidden item carries a badge with text in its row and in the editor head; "How students see it" says students do not see it.
- Select mode (homework) does not let a hidden item be ticked and says why.
- The teacher's preview page leaves hidden items out.
- English and Russian, phones and keyboard.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-items`: R23 (the switch, the marker, select mode) and R24 (Russian, phones, keyboard) added; R22 (hidden items left out of the preview, R22-S14) and R8 (R8-S1 tab order) modified.
- `web-homework`: R1 modified (select mode also disables hidden items; its scenarios are unchanged).

## Impact

Frontend only: `frontend/src/api/items.ts`, `pages/LessonPage.tsx`, `pages/useItems.ts`, `pages/useLessonPreview.ts` or `pages/LessonPreviewPage.tsx`, `ui/EditorPane.tsx`, `ui/ItemRows.tsx`, `ui/StatusBadge.tsx`, `i18n/en.json`, `i18n/ru.json`, and Vitest and Playwright tests. Uses the existing `PUT`/`DELETE .../teacher-only` calls. No backend, data, migration, dependency or token change. Files shared with open PRs: #1080 (ready) edits `LessonPage.tsx`, `LessonPage.test.tsx` and `items.spec.ts`; #1047 edits `items.spec.ts` and the i18n files; #1076 edits the i18n files.

## Out of scope

- A marker in the lesson tree (decision 8).
- The hint and attempts fields of #487.
- Editing `.agents/design/design-code.md` (decision 11).
- The refusal text of `ITEM_TEACHER_ONLY` in the homework dialog (#1092).
- A new icon (D29).
- The student pages and the backend.
