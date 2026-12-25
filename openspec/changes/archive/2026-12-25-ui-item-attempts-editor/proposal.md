# Proposal: ui-item-attempts-editor (#487)

## Clarifications

Unattended run. The engineer delegated the gates and the questions of this issue to the main agent. Decision 1 is the engineer's own. Decisions 2-33 are **decided by the main agent on the engineer's delegation** (20-29 answer the spec critic's findings F1-F11), and so are O1-O27 (taken by the orchestrator in the same run). On a conflict O wins over the research reports, and the numbered decisions win over O. D15 is widened by R33 (still at most 4 ADDED).

### Engineer must look

- **O21.** The Tab lists of about eleven item capabilities (footer, then preview) stop being true. One sentence in R25 says that in every saved item's editor the settings controls stand between the footer and the preview, whatever Tab list another capability gives; those capabilities are not modified here (ten large copies, conflicts with open PRs).
- **D2.** The limit is a `Select` ("No limit", first and selected when the item has null, then 1 to 10), not a number field. "No limit" is the "empty" of decision 1; nothing invalid can be typed.
- **D7.** The hint is offered on every type, as the issue says, material types included. No student sees a hint of a material type until #596, whose answer frame does not cover those types.
- **O7** departs from the research: after a network failure or a 5xx the part's list is read once, so choosing the old value back cannot show "Saved" while the server holds the new one.
- **Existing tests change** (O26): the list is in design.md "Existing tests that change". No assertion is weakened.
- **D26** departs from `design-code.md#States` (a form-level error is a banner) and from web-content-items/R8-S14 (a 5xx or network error marks no field): a failed settings call shows "Something went wrong. Please try again." under its own field, with the field's normal error look, so the teacher sees which of the two values was not saved (decision 4).

### Routine

1. (Engineer) The teacher sets the limit, empty means unlimited, no default of 3.
2. See above.
3. One own button saves both fields, in an own form between the item footer and the preview. Not on blur, not with the item's Save. Only a changed field is sent; an empty hint or "No limit" sends DELETE.
4. The two requests can end differently: the saved one counts as saved, the other keeps the typed value and shows its error at its field. No silent loss.
5. The button is "Save hint and attempts" (material and non-auto types: "Save hint"). Existing e2e "Save" locators get `exact: true`; every changed existing test is listed in the PR.
6. The limit field shows only where `autoChecked` is true (10 of the 19 registry entries at 38abfb176; `wordlist`, added on main since, is not one of them). A test compares the flags with the backend's list, or the PR states plainly that nothing syncs them; no build-time link is invented.
7. See above.
8. The preview box follows the typed values, local state only, nothing sent. The lesson preview page (R22) stays as it is.
9. The label is "Hint for students (optional)"; the reorder editor already has "Hint (optional)".
10. No warning for a limit below attempts already used; the field help says that used attempts count. The backend answers the next submit 409 `NO_ATTEMPTS_LEFT`.
11. The existing "Saved" / "Unsaved changes" keys are reused next to the button.
12. Unsaved settings live in `LessonPage` and join `leaveGuarded` and `keepsGone`; they are kept on a resize across 64rem.
13. A draft (item not created yet, R15-R17) has no settings form; it appears after the first Save.
14. The blank check of the hint matches the backend (Unicode White_Space); `items/isBlank.ts` is not reused unchanged. Length 1-500 in UTF-16 units.
15. ADD web-content-items R25, R29, R32 (preview); MODIFY R8 (tab order). R26-R28 belong to #235, R30-R31 to #1074.
16. One comment is posted on #596 (its answer frame does not cover material types, and it does not mention the lesson preview page). Done: https://github.com/teachdash-org/teachdash/issues/596#issuecomment-8062762688
17. (2026-12-25, main 38abfb176; #486 and #597 merged.) #1112 MODIFIES R2, R7, R12, R13 and adds a registry entry: those four are not modified, the `autoChecked` rule goes into R25. #1106 adds `teacherChecked?: true` to the registry entry type; it is not the opposite of `autoChecked` (material types are neither): the flags stay apart, smallest hunk in `items/registry.ts`, own line. #1103 moves `keepFieldClear` out of `ui/EditorPane.tsx`: that function is not touched.
18. `autoChecked` is optional (`autoChecked?: true`), so an entry of another open PR still compiles. A test compares the set of entries with the flag with the backend's ten types by name; the PR says plainly that nothing links it to the backend at build time.
19. No assertion depends on one machine's font widths (`widenText` of `e2e/studentSetup.ts`). The new form must not move the footer or the buttons of the item form when a note or an error comes or goes under the pointer.

20. (F1) The list of changed existing tests is complete, over unit and e2e tests. The settings prop of `EditorView` is required for a saved item, not optional, so no test passes without the form; the `EditorPane` tests change.
21. (F2) "Changes saved." is announced only when every sent field was saved and no settings field is unsaved then. Corrects O5.
22. (F3) Only a changed hint is checked for 500 units. Corrects O14.
23. (F4) A clean field is replaced only when the listed value differs from its base, as `useItemDraft.resolve` does; typed blanks stay in the textarea. Corrects O3 and O11.
24. (F5) A list read after a lost answer that answers 404 is handled as for the checkbox: the parts are read again, and a part that is gone keeps the typed values in the gone state. No list read follows a 401 or 404 of either call: 404 goes to the gone state, 401 to the session flow. Narrows O7.
25. (F6) The drop of the settings also clears their errors and the "Saved" note; the gone path clears the errors. Corrects O18.
26. (F7) The generic failure stays under its field with the field's normal error look (see "Engineer must look").
27. (F8) The `Select` stretches to the field column like the other fields; the shot list gains a third full screen (`ru`) and crops of the "Saved" note, the untouched empty section and the gone state.
28. (F9) The existing tests and the new e2e file are their own task group. The listed existing tests are red between that group and the one before it, and the change is pushed for review only after both.
29. (F10, F11, round 2) `ui/ItemRows.test.tsx` also passes the required settings prop. A saved value replaces the typed one only when the typed one is exactly what it was at the press, so blanks typed while a removal is being saved stay (O4). Both gaps came from the fixes of F1 and F4, so they were fixed here and no issue was filed.
30. (Code phase, e2e of group 3) A control focused by keyboard in a sticky preview taller than the pane is scrolled into view (design decision 12): the longer left column made web-item-true-false/R4-S5 red. No spec and no test of main changes. Accepted by the main agent with conditions: nothing on a pointer press, on phones or when the control is in view, and the item form's own focus handling stays as it is.
31. (Code phase, group 4) When a list read removes the open item, focus goes to "Close item" of the gone state also after "Try again", where it stayed on `<body>` (on main too, with a changed title). It is needed for R33-S14.
32. (Code phase, reviews of groups 4 and 5) After the part of the open item is deleted, by this page or already before (404), focus goes to the neighbour part's head also when that saved item has unsaved settings or an unsaved draft. On main an unsaved draft left it on `<body>`. Needed for R33-S5.
33. (Code phase, group 6) Enter on the closed "Number of attempts" select never sends the form (R29-S3); where the browser opens the list on Enter, it no longer does so here (design decision 9). The same as `InlineSelect`.

- **O1.** One press sends the changed fields one after the other, the limit first, then the hint, under the page's one item guard (`items.hold()`), held until the last answer (and list read) is done. Not in parallel: each answer carries the whole item.
- **O2.** After a failure of the first field the second is still sent, except after 401 (session flow) and 404 (item gone), and except when the item was left or the page is over (O6).
- **O3.** An answer sets only the base of the field it was sent for. The listed item is replaced by the answer as the checkbox does, so the row, the head and a clean item form follow it; a dirty item form keeps its typed values and its base version. Clean settings fields follow the listed item when its value differs from their base (D23); dirty ones never.
- **O4.** A value typed or chosen while the save runs stays and stays unsaved.
- **O5.** A failed field keeps its value, is unsaved and shows the error under itself: the 400 code's text, else the generic error. Focus goes to the first field with an error if focus is still on the button or lost; otherwise it stays. Success: note "Saved", announced "Changes saved." once, only when every sent field was saved and no settings field is unsaved (D21). Partial: no success announcement; the error is announced.
- **O6.** Left during the save: the running request is not cancelled and its answer updates only the row; a field not sent yet is not sent (the teacher confirmed "Discard changes"). The same after the page is left or the lesson is gone.
- **O7.** After a network failure or a 5xx, with no 401 or 404 from the other call (D24), the part's list is read once under the same guard, as #486 does, after the last request. If it holds the sent value the field counts as saved with no error. If the read fails too, the field stays unsaved whatever its value until an answer or a list confirms it.
- **O8.** A hanging request: "Saving...", guard held, fields editable, second press ignored, leaving asks. No new timeout.
- **O9.** The item's Save, the checkbox, move and delete are ignored while settings are being saved and the other way round (one guard). An ignored press changes nothing; the values stay and stay unsaved.
- **O10.** 404: as the item's Save (R8-S19): the gone state, typed values kept, no settings button or note; "Close item" goes on. Left: the row goes (R8-S38).
- **O11.** Changed means the value differs from its base; for the hint a blank hint equals "no hint" and line ends are normalised, so a stored hint with CRLF is not unsaved by being opened; blanks typed into the textarea stay there (D23).
- **O12.** Every way out that asks for the item form also asks for unsaved settings. One dialog covers both; confirming drops both.
- **O13.** The footer's "Discard" and "Load saved version" act on the item form only and never drop settings. The settings form has no "Discard" of its own.
- **O14.** A changed hint over 500 UTF-16 units (D22): error under the hint, focus there, and nothing is sent, the limit included. NUL and lone surrogates are sent as typed; the 400 shows at the field.
- **O15.** A stored limit that is an integer outside 1-10 is shown as its own extra option, selected; anything else malformed reads as "No limit". An unchanged field is never sent.
- **O16.** A type with no registry entry keeps the head alone: no fields.
- **O17.** "Attempt 1 of N" when the type is auto-checked and a limit is chosen; "Show hint" when the typed hint is not blank. The press replaces the button by the text and focus moves to it. Cleared hint: the text goes, and the next typed hint starts with the button. Nothing is sent. Both follow the typed values.
- **O18.** The note beside the settings button: nothing until something changes; "Unsaved changes" while unsaved; "Saved" after a settings save until the next change, or until the item is left. Its line is reserved. A field's error line may push what is below it; an error never appears or goes between a pointer press and its release (errors are cleared on submit, by the drop of O19, which also clears "Saved", and by the gone path, D25).
- **O19.** The settings have their own drop, called only where a leave keeps the item open or replaces it (`openMove`, `openPickerDiscarding`, a selection change). `dropDraft` stays for the item form.
- **O20.** Unsaved settings count in `leaveGuarded`, `keepsGone`, `lastDraft`, `openItemUnsaved` and the picker checks.
- **O21.** See above.
- **O22.** R8 is MODIFIED: S1, S33 and the requirement sentence "changes only on Save".
- **O23.** Delete, Up and Down ask nothing about unsaved settings, and browser Back is not intercepted (#666): as the item form. Delete drops them; Up and Down and a language or width change keep them.
- **O24.** A malformed or cut 200 answer has an unknown outcome: handled as O7.
- **O25.** 400 with a known field and code shows `fieldErrors.*`, except TOO_LONG, which shows the hint's own text; everything else (403, 429, 5xx, network) shows `errors.generic` under the field.
- **O26.** No existing test is weakened: locators are scoped or get `exact` or `.first()`; Tab walks gain the new stops; fixtures gain two nulls.
- **O27.** Requirement numbers R25, R29, R32, R33 are free (checked in specs, open changes and issues).

### Research

- frontend-researcher-1 (fields, saving, errors, leaving, preview, Russian and phones): the backend is ready and the change is frontend only; the fields fit in the shared editor pane as their own small form between the item form and the preview, with a `Select` for the limit; unsaved text must live in the page and join the leave guard, or it is lost silently.
- frontend-researcher-2 (facts at 38abfb176): the design works in the code, with four traps, all closed here: a permanent "Saved" note would break about 20 test locators (O18); the two-column editor needs a left-column wrapper; `dropDraft` is shared by leaves and by "Discard" (O19); item capabilities' Tab-order scenarios stop being true (O21).

## Why

A teacher can set the number of attempts and a hint of an item in the backend (#430, #530), but the web client has no fields for them and drops both values.

## What Changes

- The editor of a saved item gets, between the item form and "How students see it", a hint field, for auto-checked types a "Number of attempts" select, and one own save button.
- Unsaved values are guarded like the item form's: leaving asks, a gone item keeps them.
- "How students see it" shows "Attempt 1 of N" and a "Show hint" button, following the typed values.
- English and Russian, phones and keyboard.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-items`: R25 (fields and saving), R33 (unsaved values), R32 (preview box) and R29 (Russian, phones, keyboard) added; R8 modified (title and content only on the item's Save; R8-S1 tab order; R8-S33 phone order).

## Impact

Frontend only: `frontend/src/api/items.ts`, `items/registry.ts` and the ten auto-checked entries, `pages/LessonPage.tsx`, a new hook beside `pages/useItemDraft.ts`, `ui/EditorPane.tsx` and its CSS, two new components in `ui/`, `i18n/en.json`, `i18n/ru.json`, Vitest and Playwright tests. Uses the existing `PUT`/`DELETE .../hint` and `.../attempts` calls (items R12, R13). No backend, data, migration, dependency or token change. Files shared with open PRs: #1106 (`items/registry.ts`), #1103 (`ui/EditorPane.tsx`), and the i18n files.

## Out of scope

- The student side (#596): no student sees a limit line or a hint through this change.
- The lesson preview page (R22).
- The backend.
- A question on browser Back (#666): not intercepted today, for the item form or for these fields.
- A request timeout, a "Discard" button for the settings, a warning for a limit below attempts used.
- Editing `.agents/design/design-code.md`.

## Decisions to check (proposed design-code.md text; the file is not edited)

`#Components/Builder`, after "Editor": "Under the item form a saved item has its own form 'Hint and attempts': a Select 'Number of attempts' (auto-checked types only, first option 'No limit'), a textarea 'Hint for students (optional)' and a secondary button with its own note; it is saved apart from the item. 'How students see it' shows 'Attempt 1 of N' and 'Show hint' under the view when set."
