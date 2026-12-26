# A multiple-choice item with no right answers, in the web client

Issue #1071 (found by #1061). The backend is #1066 (`item-test` R5), merged.

## Clarifications

The gates and questions of this unattended run are delegated to the main agent.

### The engineer's written decisions (issue #1071, "Scope", "Decisions", "Edge cases")

- A switch "No right answers" («Без правильных ответов») in the test editor, for the whole item. Off: as today. On: the options stay, correct marks and "Clear correct option" are not shown, and the checks that ask for a correct option are skipped.
- `unchecked` is sent on every save; no option has `correct: true` while it is on.
- Turning it on when any option is marked or the item has an attempt limit asks first: "The correct marks and the limit of attempts are removed. Students who already answered may then see the results of their checked answers." Turning it off asks nothing; no correct marks come back.
- While it is on the editor shows no "Number of attempts" select and the preview box no attempt line.
- The student's button reads "Send" and its busy text "Sending…" for an item whose content has `unchecked`, decided from the content.
- After sending: "Waiting for the teacher", the picks stay checked, no marks, no right-answer line.
- The teacher's results and homework review: one row per question with the chosen option texts and no mark, although `marks` is null.
- If #1261 is already merged, an unchecked item is sent by the "Send" button and is not checked on leaving.
- All strings in `en` and `ru`; every screen at 360 CSS px and by keyboard.
- Edge cases: a several-answers question keeps checkboxes (stored `multiple`); a stored answer from before the switch shows by its snapshot; a changed item shows the existing note.

### Decided by the main agent on the engineer's delegation

- D1. The control is the native `Choice` checkbox "No right answers", in the test editor between Title and the "Questions" group, one per item, with a muted description. The issue says "switch": same behaviour, no new component (project-rules C7). Not chosen: under the questions; in the pane head.
- D2. The attempts select and the preview attempt line show only when neither the draft nor the saved item is unchecked. Not chosen: follow the draft only (the teacher could send a limit the backend refuses); disabled with a hint.
- D3. While on: no correct marks, no "Correct" and "Option" headings, no "no correct option" note, no "Clear correct option". Not chosen: keep the "Option" heading.
- D4. While on, "Several answers are correct" reads "Several options can be chosen". The flag never changes `multiple`, on or off.
- D5. Dialog: title "Turn on “No right answers”?", the body fixed by the issue, "Cancel" (safe, first focus) and "Turn on" (danger). Shown only when an option is marked or a limit exists; otherwise the checkbox goes on at once. Reuses `RemoveRowDialog` or `Dialog`.
- D6. Teacher rows: `ResultRows` without a mark icon or colour, list label "Answer per question", "Your answer: …" or "No answer". Not chosen: keep "Result per question".
- D7. `unchecked` is sent as a boolean on every save of a test item (the engineer's decision), also when only the title changed, and on the create of a draft. An absent or null stored flag counts as false in every draft comparison, so an existing item does not become "Unsaved changes" by itself or after an edit and its undo. Not chosen: omit the key when off (contradicts the issue).
- D8. The confirm counts a stored limit or a typed, unsaved one. On confirm the typed limit goes back to the stored one (else a hidden "Unsaved changes" stays). Nothing is sent before "Save"; Discard restores marks and flag.
- D9. MODIFIED also: `web-item-test` R1 and `web-student-content` R4 (and R5 only if its text really becomes false). **Engineer must look: beyond the issue's MODIFIED list.** R5 of `web-student-content` is modified: its "Null or misaligned `marks` ... give neither" is false for the teacher's unmarked rows.
- D10. "Send" / "Sending…" is decided from the content: `teacherChecked` becomes `true` or a function of the content. Homework keeps its own "Save" label. #1261 is open on 2026-12-26: the scenario "not checked on leaving" is not written; re-check at the code gate.
- D11. A student may send with nothing chosen, as today (`item-test` R5-S7).
- D12. The visible texts are those of the copy table in `design.md` "UI design", `en` and `ru`.

After the spec critic (`frontend-spec-critic-1`), also decided by the main agent on the engineer's delegation:

- D13 (F11). One change, as the issue scopes it, although it touches the editor, the student frame and the teacher's rows. Not chosen: split the student and teacher views into a follow-up (an editor-only merge gives items whose picks the teacher cannot see).
- D14 (F6). The import region draft and `useRegionDraft.ts` are not touched: the importer is out of scope (#1233). The shared Editor shows the checkbox there, and a create without the key is read as false by the backend.
- D15 (F1). While the attempts controls are hidden, the limit neither counts as unsaved nor is sent, on every path (the dialog, a held `PUT` that settles later, an item saved as unchecked by another tab). The reset of D8 on confirm stays. Once the saved item is unchecked the hidden limit follows the stored one, so nothing old returns when the checkbox goes off.
- Under D9 and D15, **engineer must look: beyond the issue's MODIFIED list.** `web-content-items` R8 (R8-S1 said "for a type checked automatically") and R33 (its "unsaved attempts count" and "no answer overwrites a typed value" are false for a hidden limit) are modified too. The Purpose line of `web-student-content` ("a type the teacher checks") is edited at archive.

In the code phase, also decided by the main agent on the engineer's delegation:

- D16. **Engineer must look.** The test Editor reads the limit of attempts from a React context, not from a new prop `attemptLimit` of `EditorProps`. Reason: `web-content-items` R7-S8 fixes the exact props, so the prop changes the THEN of an existing scenario and the contract of every item type. Not chosen: the optional prop with a MODIFIED `web-content-items` R7 (one prop more in the scenario and its test).
- D17. Existing tests changed, with no assertion dropped: `web-item-test` R1-S5 and R1-S14 (expected payloads gain `unchecked: false`), R1-S1 (the expected draft gains it), R2-S11 (one run more), and the stub entry of `items/test/Editor.test.tsx`, which takes the real `normalisePayload`. A fresh `reviewer` checks this test diff against the scenarios.
- D18 (review round 1). While the limit is hidden, the message of a failed limit save is neither shown nor announced and does not return with the select; decided by the main agent on the engineer's delegation. Reason: a message about a field that is not on the page cannot be acted on. Not chosen: keep the message until the next save.

### Readings where the issue and the log are silent (each is one line to change)

- `web-item-test` R5 is in the issue's MODIFIED list and none of its text becomes false; it gets one sentence pointing to R7 for the button's label.
- The draft that the import page builds from a marked region (D14) may be created without `unchecked` when the questions are not edited.

## Research

Agreed angle: `frontend-researcher-1` (what changes on each screen that shows a `test` item, and what already works). Conclusion: three places need code (the test editor with the settings form and preview, the answer frame's button label, the teacher's per-question rows); the student's result, picks, lesson, homework and live flows already work; no new token, component type, dependency or backend change.

## Why

The backend accepts `unchecked: true` on a `test` payload, but the teacher cannot set it in the web client, and a save of such an item drops it: the item turns back into a checked one with no correct option.

## What Changes

- The test editor gets the checkbox "No right answers" with a confirmation when marks or a limit would be removed.
- A save of a test item always sends `unchecked`.
- The attempts select and the preview attempt line are hidden for an unchecked item, and the hidden limit is neither unsaved nor sent.
- The student's button reads "Send" for an unchecked item; the result reads "Waiting for the teacher".
- The teacher's results, homework review and live answers show the chosen options per question with no mark.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-item-test`: ADDED R7 (editor, student view, result, teacher rows) and R8 (Russian, phones, keyboard); MODIFIED R1, R2, R5, R6.
- `web-content-items`: MODIFIED R8, R25, R32, R33.
- `web-student-content`: MODIFIED R4, R5.

## Impact

Frontend only (`frontend/src/items/test`, `items/registry.ts`, `items/attemptLimit.ts`, `ui/EditorPane.tsx`, `ui/AnswerFrame.tsx`, `ui/ResultRows.tsx`, `pages/useItemDraft.ts`, `pages/useItemSettings.ts`, `pages/LessonPage.tsx`, `i18n/en.json`, `i18n/ru.json`), one bullet of `.agents/design/design-code.md`, and its tests. No API, database or dependency change. Access to another teacher's data is unchanged (no new request; the backend scopes it, `item-test` R5-S17).

## Out of scope

- The importer (#1233), the import region draft included.
- Checking on leaving a live item (#1261): re-check at the code gate whether it is merged.
- Changes to the answer frame other than the button label (#596).
