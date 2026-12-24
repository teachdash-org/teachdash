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

- **A4** Requirement overlap, 2026-12-24, open PRs 982, 978, 976, 974, 973, 966, 951, 941. Modified by them in `web-*`: #976 `web-content-structure` R5, R8; #951 `web-item-dropdown` R5, `web-item-free-text` R5, `web-item-matching` R5, `web-student-content` R4. Also backend: #966 `groups` R2, R3; #941 `answers`, `api-errors`, `content-copy`, `content-sharing`, `homework` R3, R4, R7, `item-wordlist`, `items`, `live-lesson`, `media-files`, `student-content`, `translation`, `vocabulary`. This change must not modify any of these. Checked again the same day against #984 (`web-client` R36, R47; `web-student-content` R1; `web-student-teachers` R1) and #985 (`web-content-items` R2, R7, R12, R13): no overlap with this change's `web-content-items` R1, R14, R21 and `web-content-structure` R9, R20.
- **A5** IDs: `web-homework` R1-R3 only.
- **A6** After the last slice and before the full test run, final shots and PR-level reviews, `origin/main` is merged with a plain merge commit if it moved; after the reviews start only when the engineer asks.

### Decisions D1-D23, each decided by the main agent on the engineer's delegation

Where no reason is given, the easiest option to undo was taken. Option letters are those of the research.

- **D1** (replaces the first D1) Entry: a quiet "Select" button in the outline head after "Preview" (O1-A), visible without scrolling, on phones too. Options: after "Preview" in the head (O1-A); after "Add part" at the end of the outline (O1-B); a row of its own between head and list (the worst). Why D1 changed: the first D1 took O1-B because it seemed to need only ADDED requirements, but the writing of the spec showed that every place of "Select" changes existing tab-order scenarios (O1-B would break `web-content-structure` R9-S4 and R9-S33), so "ADDED only" does not exist and O1-B lost its advantage. Existing test assertions that spell out the head order get "Select" added and lose nothing. **ENGINEER MUST LOOK.**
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
- **D17** (changed by D34) A `POST` with no response: read the homework list again, keep "New homework" chosen and say that the homework may have been created (`POST` is not idempotent).
- **D18** Success: the dialog closes, the mode ends, focus goes to "Select", a success message "Added to homework. Student: {{name}}. Items: {{count}}.", no link (no homework page until #492).
- **D19** Copy: the en/ru list of the research's design question 12, as written (design.md "Copy").
- **D20** (replaces the first D20) MODIFIED: `web-content-items` R1 and R21 and `web-content-structure` R9 and R20, each only where its text or scenarios name the head order or need the D21 clause; `web-content-items` R14 is added, because R14-S1 and R14-S9 name the head's "Rename" then "Preview". Open PRs modify `web-content-structure` R5 and R8 only (#976) and no `web-content-items` requirement: no overlap (checked 2026-12-24).
- **D21** The MODIFIED requirement texts also say in one clause that select mode (web-homework R1) hides or replaces the controls they name; requirements that need no other change (`web-content-items` R2) are not modified, web-homework R1 states the exception.
- **D22** A browser Back or Forward that puts `?item` in the address while the mode is on ends the mode, drops the selection and shows that item as today.
- **D23** Accepted details: a kept homework no longer offered falls back to "New homework"; a bar message clears when the ticked count changes; entering announces "Selected: 0"; `{{item}}` in messages is "{type}, {text}"; `?item` is removed by replacing the history entry.

### Decisions D24-D39 on the spec critic's findings, each decided by the main agent on the engineer's delegation

F numbers are the findings of `frontend-spec-critic-1`.

- **D24** (F1) "Select" is ignored while "Add part" is ignored and while an item create runs. A Save in flight or unsaved changes go through the leave guard as a row press does. Forward or Back that ends the mode also closes an open dialog; a running `PUT` loop stops after the request in flight, as when the page is left, and no answer is reported.
- **D25** (F2) In the mode the focus fallbacks "Add item", "Add part" and the hidden head actions become: the part's first enabled checkbox, else the part's head, else the next part's head, else "Cancel selection"; never `<body>`.
- **D26** (F3) In the mode the empty texts are "No items yet." and "No parts yet." without the clause about the button (new keys; `ru` takes the first sentence of the existing texts).
- **D27** (F4; options: reserve two lines in `ru`; move "Select"; relax the claim) While the lesson loads or is retried the head lays out the same three buttons unseen (`visibility: hidden`: not focusable, not in the accessibility tree), so the row has its final height in every language and width, one or two lines, and nothing moves; R20-S14 and R21-S2 keep their THEN. In select mode the row is kept the same way, so nothing moves on entering or leaving (F14). `ru` may show two lines. Reason: easiest to undo, weakens nothing. **ENGINEER MUST LOOK.**
- **D28** (F14) "Select" is a word without an icon: every icon has a fixed meaning in the design code, none means "select", and A1 allows no other design-code edit. A logged departure from "icon + word" of page-level quiet actions.
- **D29** (F5) Each run of R3-S2 and R3-S3 states the kind of homework, the ticked items and the full alert text. For a new homework: "“x” cannot be added, so no homework was created." and the reason; for an existing one: "Added n of N. “x” was not added." and the reason.
- **D30** (F6) On a 404 of the `POST` or a `PUT` the lesson's items and the course's students are read again: a vanished item leaves the selection (D8), a vanished student is reset to "Choose a student…" and Homework to "New homework", typed fields stay. The chosen homework is not changed (D16). A 404 of the homework list read also reads the students again, so "Try again" is never endless.
- **D31** (F7) Two students with one name get their email in the option, from the same read `AssignStudentDialog` uses. Two homework options with one label get the creation date and time added.
- **D32** (F8) Dialog focus: "Cancel" while students load, when there are none and when the load failed; to "Student" when they are ready if focus is still on "Cancel" by the dialog's own doing; after "Try again" of the students to "Cancel" and then "Student"; after "Try again" of the homework list to "Homework".
- **D33** (F9) What the form shows is what submit sends. On reopen the kept student and homework stay shown while the lists are read again and when that read fails; when it succeeds, a student no longer listed resets as in D30, a homework no longer offered becomes "New homework". An answer of these reads that comes while a submit runs is applied after it. Without a kept homework "New homework" is chosen while the list loads.
- **D34** (F11, changes D17) "No answer" is no status or a 5xx. `POST`: "No answer came from the server. The homework may have been created." and, only when the list was read again, "Check the list above.". `PUT`: "Added n of N. No answer came for “x”: it may have been added." and that adding again is safe. `ru` in the same neutral tone.
- **D35** (F12) Entering the mode clears the page's status message; the success message is shown also while the parts-reload alert is up.
- **D36** (F15) The scroll reserve is the bar's measured height plus the tab bar's, not `--action-bar-height`.
- **D37** (F18) Typed Title and Instruction and homework titles in options carry the course's `lang`.
- **D38** (details the fix round had to settle) A Save in flight goes through the leave guard, although it also locks "Add part"; with every ticked item gone while the dialog is open nothing is sent and "Choose at least one item." is shown; with no part left the focus fallback is "Cancel selection"; options with one label read "label (date, time)".
- **D39** (F19 of `frontend-spec-critic-2`) When the students read fails while a kept student is shown (reopened dialog), the form and "Add to homework" stay, and the danger message "The students could not be loaded." with its own secondary "Try again" stands under the Student field, as the homework list failure does under Homework; focus after that "Try again" goes to "Student". Only without a kept student does "Try again" take the primary's place.

The other findings (F10, F13, F16, F17) are fixed as the critic wrote them.

### Decisions of the code phase, each decided by the main agent on the engineer's delegation

- **D40** An existing test the list in design.md missed: `web-content-structure/R20-S25` (`frontend/e2e/lessonMarks.spec.ts:1680-1684`) counts exactly one button in the head row. The count becomes two, and the test gains the check behind it: "Preview" and "Select" stand at least `--space-button-gap` clear of «Переименовать», at both widths. The THEN ("touches neither the title nor another button") is unchanged and is now measured, so nothing is weakened. **ENGINEER MUST LOOK.**

- **D41** (F1, F3 of `code-gate-reviewer-1`) The dimmed box of a disabled row is a rule of the select row, not of the shared `ChoiceInput`, so the student's test and true-false answers are not dimmed twice. An existing student e2e test gains the assertion that the input's own opacity is 1 and loses nothing. **ENGINEER MUST LOOK.**
- **D42** (F2, F5 of `code-gate-reviewer-1`) The refusal message goes when the teacher picks another student or homework, as in the assign and copy dialogs; the automatic reset after a 404 keeps it (R3-S13). The date error goes when a half-typed date is cleared.
- **D43** (F4 of `code-gate-reviewer-1`; other option: a number) Homework options that still read the same with the minutes show the seconds.
- **D44** (F1-F3 of `visual-reviewer-1`) The line under "Homework" keeps its height with and without "Loading…", except when the homework list failed and its alert stands there (F4 of `visual-reviewer-2`); from 64rem the bar reaches the edges of the outline pane with the existing `--space-block`; the state of D39 is shot.

- **D45** (F6 of `code-gate-reviewer-2`, fixed here instead of in a follow-up issue) The date error goes when the choice of an existing homework hides the date field.
- **D46** (the engineer's words, 2026-12-24: merging main "must not cause additional workflow steps") `main` is merged into the branch after the reviews, with no rerun of the full Vitest and Playwright suites, no retaken shots and no re-review. The only conflict was the `FRONTEND_CAPABILITIES` list, where both sides are kept. `main` now has `web-homework` with R11 and R12 (`ui-student-homework-list`); R1-R3 of this change do not collide with them. **ENGINEER MUST LOOK.**

### Research angles

One angle, `frontend-researcher` (lesson page, homework API, shared components, design rules, visual plan and shot list). Conclusion: the change fits the current builder with no new token, radius, shadow or dependency; it needs a `disabled` checkbox and a date input in `src/ui`, a new `api/homework.ts` and one dialog modelled on `AssignStudentDialog`; the existing `POST` and `PUT` accept what the issue assumes. Its recommendation for the entry point (the outline head) is taken (D1 as replaced).

## What Changes

- The lesson page gets a "Select" button in the outline head after "Preview" and a select mode with checkbox rows and a sticky bar.
- A dialog adds the selected items to a new or existing homework of one student of the course, with every refusal shown in it.
- `ChoiceInput` gains `disabled`; a date field is added to the shared fields; a homework API client is added.
- `.agents/design/design-code.md` loses the homework-part badge words and points to the homework issues (A1).

## Capabilities

### New Capabilities

- `web-homework`: R1 (select items), R2 (the dialog: new or existing homework), R3 (errors; Russian, phones, keyboard).

### Modified Capabilities

- `web-content-items`: R1 (tab order; a row and focus targets in select mode), R14 (tab order around the first skip link), R21 (the head row and its order).
- `web-content-structure`: R9 (tab order; select mode), R20 (keyboard order; select mode).

## Impact

- `frontend/src`: `LessonPage`, `ItemRows`, `BuilderHeader`, `Choice`, `Select`, `TextInput`, a new dialog (which also reads the teacher's students) and `api/homework.ts`, `en.json`, `ru.json`; new tests, and "Select" added to existing tests that spell out the head order (design.md).
- `scripts/check-scenario-coverage.sh`: `web-homework` added to `FRONTEND_CAPABILITIES`.
- No backend, API, migration or dependency change.

## Out of scope

- Homework pages for the teacher or the student (#492 and later), so no link after success; showing due dates.
- Teacher-only items (milestone 08); editing, deleting or removing items from a homework; homework for several students at once.
- A new design-code sentence describing select mode (A1 excludes it).
