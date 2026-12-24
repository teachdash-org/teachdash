# The teacher adds items of a lesson to a student's homework

## Why

The backend can give a student a homework of items from open lessons (#422), but the web client has no way to do it. A teacher needs to pick items where they see them, on the lesson page. Issue #491.

## Clarifications

Unattended run (orchestrator mode).

### The engineer's written decisions (issue #491, "Scope" and "Decisions")

- A "Select" mode on the lesson page puts a checkbox on each item. Items of the display-only types (theory, image, audio, video, link, embed) are disabled with the reason as text. Any other type can be selected; if the backend says it cannot be answered yet (`ITEM_NOT_ANSWERABLE`) the dialog shows that.
- "Add to homework" opens a dialog: a student of the course, then "New homework" (optional title, optional instruction, optional due date) or an existing `new` homework of that student. A new homework is one `POST` of #422 with all selected items; an existing one gets `PUT .../items/{itemId}` once per item in item order, stopping at the first refusal, and the dialog lists the items already added and shows the error of the one that failed.
- Errors in the dialog with focus kept: `LESSON_NOT_OPEN` (with a link to `/teacher/courses/:courseId/students/:studentId`), `ITEM_NOT_ANSWERABLE`, `ITEM_IN_HOMEWORK`, `HOMEWORK_LIMIT_REACHED`, `HOMEWORK_ITEM_LIMIT_REACHED`, `HOMEWORK_LOCKED`; any other 409 shows "This item cannot be added" with the code. Teacher-only items belong to the milestone 08 issues.
- Design code: edit `.agents/design/design-code.md` (see A1). A part has no homework flag: homework is a set of items.
- UI strings in `en` and `ru` (constitution §9); the backend checks access, the UI only hides (§3); every screen works at 360 CSS px and by keyboard.

### The engineer's answers (2026-12-24)

- **A1** `design-code.md` gets exactly the edits the issue names (remove the "Students send it" badge sentence and the homework-part words in the part head description; replace "the homework panel follows #56" and "The homework concept and due dates: #56, #135" by a reference to #422-#424 and #491-#496). No other edit under `.agents/design/`.
- **A2** The due date is the native `<input type="date">`; no library, no new dependency.
- **A3** No new or changed token, radius or shadow; if one is needed, it is a stop.

### Main agent's findings

- **A4** Requirement overlap, 2026-12-24, open PRs 982, 978, 976, 974, 973, 966, 951, 941. Modified by them in `web-*`: #976 `web-content-structure` R5, R8; #951 `web-item-dropdown` R5, `web-item-free-text` R5, `web-item-matching` R5, `web-student-content` R4. Also backend: #966 `groups` R2, R3; #941 `answers`, `api-errors`, `content-copy`, `content-sharing`, `homework` R3, R4, R7, `item-wordlist`, `items`, `live-lesson`, `media-files`, `student-content`, `translation`, `vocabulary`. This change must not modify any of these.
- **A5** IDs: `web-homework` R1-R3 only.
- **A6** After the last slice and before the full test run, final shots and PR-level reviews, `origin/main` is merged with a plain merge commit if it moved; after the reviews start only when the engineer asks.

### Decisions D1-D20, each decided by the main agent on the engineer's delegation

Where no reason is given, the easiest option to undo was taken. Option letters are those of the research.

- **D1** Entry: a quiet "Select" button after "Add part" at the end of the outline (O1-B). Options: after "Preview" in the outline head (O1-A, visible on a long lesson, needs MODIFIED `web-content-items` R21 and `web-content-structure` R9); after "Add part" (O1-B); a row of its own between head and list (the worst). ADDED requirements only; no existing requirement or test changes; easiest to undo. Known cost: on a long lesson the teacher scrolls to it. **ENGINEER MUST LOOK.**
- **D2** Select mode (O2-A; other options: keep the editor open beside checkbox rows; disable "Select" while unsaved): entering asks "Discard changes?" through the existing leave guard when there are unsaved changes or a draft; then the editor closes (`?item` cleared). In the mode "Rename", "Preview", part actions, "Add item", "Add part" and "Select" are not shown; part names, counts and the lesson tree stay. A lesson change or leaving the page ends the mode and drops the selection without a question.
- **D3** A sticky bottom bar of the outline (O3-A; other option: the same controls in the head row) with "Selected: N", "Add to homework" (primary), "Cancel selection". Reason: the actions stay in reach on a long lesson; undoing it is one CSS change.
- **D4** A row in the mode is a label with a native checkbox, named "{type}, {text}"; ticked = `--color-accent-subtle` fill, no 3px bar.
- **D5** Display-only types = the catalogue group `material`: native disabled checkbox, a visible reason linked by `aria-describedby`, only the box dimmed. Every other type, also wordlist and unknown types, is selectable (the issue); the server's `ITEM_NOT_ANSWERABLE` is shown in the dialog. Other option: also disable wordlist.
- **D6** "Select" is shown whenever the page is ready. When every part's items are loaded and none is selectable the bar says "Nothing here can be added to homework.". Parts still loading or failed keep their states in the mode, and their items cannot be ticked until loaded. Other option: hide the button.
- **D7** "Add to homework" stays enabled; with 0 or more than 50 ticked it shows a message by the bar and opens no dialog. Other options: disable the unticked boxes at 50; let the server answer.
- **D8** An item that leaves the lesson's loaded item list leaves the selection too.
- **D9** Dialog fields: Student; Homework (one select, "New homework" default, then the student's homework with status `new`; O4-A, other option: two radios and a second select); for "New homework" Title, Instruction, Due date, all "(optional)". "Cancel" first; focus on Student first. Submit without a student shows "Choose a student." with focus on the field. Changing the student resets Homework to "New homework".
- **D10** A homework option is its title, or "Homework of <created date>" (as #492), dates in the UI language; a due date, if shown, is a calendar date (UTC), never moved by the time zone.
- **D11** Items are sent in outline order (part, then position), not tick order.
- **D12** A blank title, instruction or date is sent as null. A half-typed date (`validity.badInput`) or a year of more than 4 digits is an error under the field and nothing is sent. A past due date is accepted (the backend rule). Title and instruction lengths are left to the server's 400, shown under the field.
- **D13** The typed student, homework, title, instruction and date are kept while the mode is on; cleared on success and on leaving the mode.
- **D14** A refusal is a danger message above the footer, focus stays on the submit button; 400 field errors go under their fields with focus on the first. `LESSON_NOT_OPEN` has the link "Go to {{name}}'s lessons" in the same tab (the selection is lost; the issue names a plain link).
- **D15** Existing homework: `PUT` one by one in order, stop at the first failure of any kind; list the added items and name the failed one with its error; the page selection stays whole and a retry resends all (an item already in it answers 200). Other option: untick the added ones. The loop stops when the page is left. While sending, the dialog cannot be closed and a second submit does nothing.
- **D16** `HOMEWORK_LOCKED` or 404 does not change the chosen option; the homework list is read again when the student is chosen or the dialog is opened.
- **D17** A `POST` with no response: read the homework list again, keep "New homework" chosen and say that the homework may have been created (`POST` is not idempotent).
- **D18** Success: the dialog closes, the mode ends, focus goes to "Select", a success message "Added to homework. Student: {{name}}. Items: {{count}}.", no link (no homework page until #492).
- **D19** Copy: the en/ru list of the research's design question 12, as written (design.md "Copy").
- **D20** MODIFIED requirements of this change: none, so no overlap with an open PR.

### Research angles

One angle, `frontend-researcher` (lesson page, homework API, shared components, design rules, visual plan and shot list). Conclusion: the change fits the current builder with no new token, radius, shadow or dependency; it needs a `disabled` checkbox and a date input in `src/ui`, a new `api/homework.ts` and one dialog modelled on `AssignStudentDialog`; the existing `POST` and `PUT` accept what the issue assumes. Its recommendation for the entry point (the outline head) was not taken (D1).

## What Changes

- The lesson page gets a "Select" button after "Add part" and a select mode with checkbox rows and a sticky bar.
- A dialog adds the selected items to a new or existing homework of one student of the course, with every refusal shown in it.
- `ChoiceInput` gains `disabled`; a date field is added to the shared fields; a homework API client is added.
- `.agents/design/design-code.md` loses the homework-part badge words and points to the homework issues (A1).

## Capabilities

### New Capabilities

- `web-homework`: R1 (select items), R2 (the dialog: new or existing homework), R3 (errors; Russian, phones, keyboard).

### Modified Capabilities

None.

## Impact

- `frontend/src`: `LessonPage`, `ItemRows`, `Choice`, `TextInput`, a new dialog and `api/homework.ts`, `en.json`, `ru.json`; new tests.
- `scripts/check-scenario-coverage.sh`: `web-homework` added to `FRONTEND_CAPABILITIES`.
- No backend, API, migration or dependency change.

## Out of scope

- Homework pages for the teacher or the student (#492 and later), so no link after success; showing due dates.
- Teacher-only items (milestone 08); editing, deleting or removing items from a homework; homework for several students at once.
- A new design-code sentence describing select mode (A1 excludes it).
