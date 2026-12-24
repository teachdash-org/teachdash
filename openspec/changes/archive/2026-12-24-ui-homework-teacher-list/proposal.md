# The teacher sees, edits and deletes a student's homework

## Why

A teacher can give a student homework from a lesson (#491), but the web client shows the teacher nothing afterwards: not what was given, its due date or status, and there is no way to correct or remove it. The backend already has these endpoints (#422). Issue #492.

## Clarifications

Unattended run (orchestrator mode).

### The engineer's answers (2026-12-24)

- **E1** No edit under `.agents/design/` in this change. If the design code contradicts the issue, follow the issue and log it under "Engineer must look".
- **E2** The due date field is the native `<input type="date">` of the "Add to homework" dialog (#491), its input and patterns; no date-picker library, no new dependency.
- **E3** No new design token, and no changed token, radius or shadow. If the existing tokens are not enough it is a question, and the issue parks.

"Delete" of a homework is the product feature of #422, not a stop-list item.

### Main agent's findings

- Requirement overlap, 2026-12-24, open PRs #1021, #1020, #1019, #1017, #1016, #997. MODIFIED near this change: `web-course-students` R6 (#1019), `web-client` R36 (#1016) and R50 (#1020), `homework` R1, R4, R7 (#997, #1021), `web-student-content` R6 (#1017). None touches `web-homework`. This change modifies `web-course-students` R3 and R4 only (no overlap) and stays out of `web-client` R36, R50 and `web-course-students` R6.
- IDs: `web-homework` R4, R5, R6 (reserved by the issue).

### Decisions D1-D14, decided by the main agent on the engineer's delegation

- **D1** (Routine) The link "Homework" on the student's lessons page is a plain text link on its own line at the top of the page body, before the total and the table, only while the table is shown, with router state `{studentName, userId}`. Not in the header: that would also modify `web-course-students` R12 and its reserved height at 360 px.
- **D2** (Routine) The list page is a data table: Homework (title; due line; locked reason), Status, Items, Actions; `h1` "Homework for {name}", "Homework" when the name is not known; wide back link "Back: {name}", title-bar back on phones. The name comes from the router state, else from `GET .../courses/{courseId}/students`; a list without the student or a 404 is the not-assigned state.
- **D3** (ENGINEER MUST LOOK) A row is **not** a link until #493 builds the page: a departure from the issue's "A row opens the homework". Other options: a link now that ends on the not-found page; a placeholder page. Precedents: ui-student-courses (until #135), `web-homework` R11 (until #495). #493 makes the title a link and modifies R4; a comment on #493 says so.
- **D4** (Routine) Overdue is said in words for `new` and `returned` only, and the due day itself is not overdue, as `web-homework` R11-S5 and S6.
- **D5** (Routine) "Remove" in the edit dialog marks the item ("Undo" takes it back); the requests go on "Save": first the `PATCH` (only when a field changed), then one `DELETE` at a time, stopping at the first failure. Other option: remove at once, but then "Cancel" does not cancel.
- **D6** (Routine) The last remaining item cannot be removed in the dialog ("Remove" disabled, the reason in text): the API would delete the whole homework.
- **D7** (Routine) "Cancel", close and Escape discard the edits as the other form dialogs do; a reload or tab close with unsaved edits warns. "Save" with nothing changed closes and sends nothing.
- **D8** (Routine) Locked (`on review`, `returned`, `completed`): no "Edit" and "Delete", one sentence under the title says why.
- **D9** (Routine) Errors: 400 field errors with focus on the first; 409 `HOMEWORK_LOCKED` closes the dialog, reads the list again and alerts on the page; 404 reads the homework again (gone: close, list again, alert; only an item gone: it leaves the dialog); no answer or 5xx: the dialog stays with "may have been saved", saving again is safe; a retry first settles an item `DELETE` that now answers 404 as removed. Delete dialog: 404 counts as deleted; 409 as above; no answer: it stays open.
- **D10** (Routine) Focus: after "Save" on that row's "Edit"; after "Delete" on the next row's "Edit", else the previous one's, else the `h1`; locked or gone: the `h1`.
- **D11** (Routine) `listHomework` and its tests stay; the page has a separate strict reader (a malformed entry is a load error, as `web-homework` R11-S13).
- **D12** (Routine) Copy: the table in design.md "UI design" (the locked and gone alerts as changed by D24).
- **D13** (ENGINEER MUST LOOK: changed existing tests) MODIFIED: `web-course-students` R3 (S1, S12) and R4 (S3; the link is named in S1 and S2). Existing tests gain the link and lose no assertion (design.md "Existing tests that change").
- **D14** (Routine) The phone parent line of the lessons page reads "Course" after "Back" from the homework page (no state is passed), as from the results page.

### After the spec critique (round 1), decided by the main agent on the engineer's delegation

All Routine.

- **D15** (F1; refines D7 and D9; changed by D23) After a save with an unknown outcome (no answer, 5xx) nothing counts as unchanged: the next "Save" always sends the `PATCH` with the shown values, and the homework in its 200 is the new baseline. Marked items missing from it count as removed; the rest are deleted one by one, unless an item the teacher wants to keep (its mark undone) is missing from it: then, as D23 says, the dialog stays open without that item, with the alert "An item is no longer in this homework. The items have been updated." / «Одного из элементов больше нет в задании. Элементы обновлены.» and focus on "Save"; saying nothing would claim the undo worked.
- **D16** (F2) A homework read by "Edit" with a status other than `new` gets the locked outcome of D9 (close, list again, alert, focus `h1`).
- **D17** (F3; refines D10; changed by D26) When the list read after a write fails, answers 404, or returns the focus row locked or gone, focus goes to the `h1`.
- **D18** (F5) The status line and the locked/gone alert stand in one place above the table (above the load error when the read after the write failed, since the write is still true); one replaces the other; pressing "Edit" or "Delete" clears them, so a second identical message is announced.
- **D19** (F6) Closing either dialog after an unknown outcome reads the list again; focus on the row's "Edit" ("Delete" from the delete dialog), or the `h1` as D17.
- **D20** (F9) When the read after a 404 in a save fails: no answer or 5xx gives the no-answer text, another error the usual message; the dialog stays with the typed text and marks, focus on "Save".
- **D21** (F10) Empty text: "This student has no homework in this course yet. To give one, open a lesson of the course, press “Select”, tick the items and press “Add to homework”." / «У этого ученика пока нет заданий по этому курсу. Чтобы задать, откройте урок курса, нажмите «Выбрать», отметьте элементы и нажмите «Добавить в домашнее задание».»
- **D22** (F13) `ui/Button` gets an additive `aria-describedby` prop; the overdue line uses the existing `Text strong`; no `DataTable` change.

### After the round 1 fixes, decided by the main agent on the engineer's delegation

Both Routine.

- **D23** (changes D15) When the `PATCH` answer after an unknown outcome lacks an item the teacher wants to keep, the save stops there: no item `DELETE` is sent, and the dialog shows the items as read with no marks, with the alert of D15. Otherwise the marked items could be the last ones and the whole homework would be deleted, against D6.
- **D24** (changes the copy of D12) The locked and gone alerts drop "The list has been updated." / «Список обновлён.»: when the list read fails the sentence is untrue.

### After the round 2 critique, decided by the main agent on the engineer's delegation

Both Routine.

- **D25** (F15; extends D23 to the 404 path of D9) The rule of D23 holds on the 404 path of an item `DELETE` too: when the homework read after that 404 lacks an unmarked item, the save stops with the alert of D15 and sends no further `DELETE`.
- **D26** (F16; refines D17) After the list read that follows a write, focus moves to the `h1` only when it is still on the target row's control or on `<body>`; a teacher who moved it elsewhere keeps it.

### During the code phase, decided by the main agent on the engineer's delegation

- **D27** (Routine; refines D22) `ui/Text` gets an additive `noMargin` prop, so that the overdue line (`Text strong`) adds no gap inside a table row. No token and no existing caller changes.
- **D28** (Routine) The title of `ui/Dialog` gets `overflow-wrap: anywhere`, so that a homework title of one long word wraps in the delete dialog on a phone (R6-S3). It applies to every dialog title and changes only a word wider than the dialog.
- Overlap check at the merge of `main` (2026-12-24): `main` did not change `web-course-students` or `web-homework`; the only open PR on them is #1019 (`web-course-students` R6). None.
- **D29** (Routine) The full run on 34e80e72 had 2 failures, both phone-safari, in specs and dialogs this change does not touch: `web-homework` R2-S3 (`homeworkSelect.spec.ts:314`, the instruction text lost in the "Add to homework" dialog; 2 of 30 on repeat, cause not known) and `web-content-structure` R2-S12 (`courses.spec.ts:190`, known, passed alone). Both are added to #817, not fixed here. The new specs of this change passed 72 of 72 on phone-safari with `--repeat-each=6`.
- **D30** (Routine; widens D23 and D25 to every answer) After every `PATCH` 200 and every item `DELETE` 200 the client reads the homework in the body. If an unmarked item is missing from it, the save stops as in D23: no further `DELETE`, the dialog shows the items as read with no marks, the `itemGone` alert, focus on "Save". Marked items missing from it count as removed and leave the dialog. Otherwise, with A and B marked and C removed elsewhere, `DELETE` A answers with only B, and `DELETE` B would delete the whole homework, against D6. A 200 whose body cannot be read has an unknown outcome: the no-answer text, and D15 applies. The race with no earlier answer (R5-S19) stays as specified.
- **D31** (Routine) The shot list gains two crops: the edit dialog with 10 or more items (the numbers stay inside the fields' edge), and "Homework saved." above the load error.

## Research

One angle: the UI of the list, the two dialogs and the link (`frontend-researcher`). Conclusion: buildable in the frontend only with existing components and tokens (a `DataTable` list page, a form dialog with deferred item removal, a confirmation dialog); only `web-course-students` R3 and R4 become untrue; no new token, dependency, icon or `.agents/design/` edit; no blocking backend gap. No other angle was agreed.

## What Changes

- The student's lessons page gets the link "Homework".
- New page `/teacher/courses/:courseId/students/:studentId/homework`: the student's homework of the course with title, due date, status and item count.
- "Edit" (title, instruction, due date, remove items) and "Delete" for a `new` homework; a locked one says why it cannot be changed.
- All of it in `en` and `ru`, at 360 CSS px and by keyboard.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-homework`: ADDED R4 (the teacher's list), R5 (edit and delete), R6 (Russian, phones, keyboard).
- `web-course-students`: MODIFIED R3 and R4 (the link on the lessons page).

## Impact

- Frontend only: a route, a page, two dialogs, functions in `api/homework.ts`, `teacherHomework.*` strings, the link on `StudentLessonsPage`, additive props on `ui/Button` (`aria-describedby`) and `ui/Text` (`noMargin`), wrapping of a long word in the `ui/Dialog` title.
- No backend, database, dependency, token or design-source change. `web-homework` is already in `FRONTEND_CAPABILITIES`.
- Existing tests of the lessons page change (D13).

## Out of scope

- The page of one homework (#493) and the link from a row to it (D3).
- Adding items to a homework (#491).
- The review badge (#496).
- Any backend change.
