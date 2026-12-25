# Review, return and complete a homework on the teacher's page

Issue #493. Frontend only.

## Clarifications

Run: unattended. The spec gate, the code gate, the archived tick and all questions of #493 are
delegated to the main agent.

### The engineer's answers of 2026-12-24

- E1. No edit under `.agents/design/`. If the design code contradicts the issue, follow the
  issue and log it under "Engineer must look".
- E2. No new dependency.
- E3. No new design token, no changed token, radius or shadow. If not buildable from existing
  tokens: QUESTION, the issue parks.

### Points left on the issue

- P1 (from #492, D3): the homework title in the row becomes a link to the new page: taken into
  this change (MODIFIED R4, R6).
- P2 (from #492, F6): two 404 branches of `EditHomeworkDialog.tsx` drop the items of a readable
  `GET` 200: taken into this change; `take(homework.items)` is called first in both branches and
  the usual message is shown only when it returns true; a test for each branch (MODIFIED R5). It
  can lose a user's data and is small; a MODIFIED requirement does not count against the limit.

### Decided by the main agent on the engineer's delegation

Options, reasons and copy: the frontend research, same Q numbers.

- D1 (Q1). One reading column as the results page: back link "Back: Homework" (title bar when narrow) to the student's homework list, passing {studentName, userId}; head (student, course, due/overdue, status badge, status note, overall comment, instruction); items; closing block after the last item, not sticky: "Send back to the student" secondary, "Complete" primary. No "To check" list. The student name comes from the link state only, used only when written for the signed-in user; a pasted address shows none. h1 = title, else "Homework of {date}", "Homework" while loading. Course read once with getCourse for `lang`; its failure only leaves `lang` out.
- D2 (Q2). Item: h2 "{n}. {heading}" (the answered snapshot's title/type when answered, else the item's), lesson line, badges, result, answer, verdict, comment, divider, "Done" and "Send back". Badge: "Not marked" / "Done" / "Sent back", in `on review`, `returned`, `completed`; none in `new`. The issue's "only while on review" is read as: the buttons only. ENGINEER MUST LOOK.
- D3 (Q2). No way back to `todo` (the issue names two actions). Both buttons always usable in `on review`; pressing the set one sends again. Pending / saved / failure as #481 D3: aria-disabled, focus stays, "Saving…", "Saved.", alert under the buttons. One state request at a time per item; items are independent; newest re-read wins.
- D4. While an item-state write or its re-read is pending, "Send back to the student" and "Complete" ignore presses (`aria-disabled`), so a homework is never closed on states not yet read. A pending verdict or comment does not block them (those writes do not depend on the homework status). Extended by D28.
- D5. Unanswered item: "Not answered" in place of result and answer, no verdict or comment, state buttons stay. No question text is shown (the API has none); accepted, no backend issue.
- D6 (Q3). In `new`, `returned`, `completed` verdict and comment work, no state buttons, no closing block, one neutral note per status; `completed` says the answers are the current ones.
- D7 (Q4). The closing button whose condition is not met is natively disabled with a visible reason linked by aria-describedby, under "Items done: n of m".
- D8 (Q4). Dialog: optional field, counter "n of 2,000" (UTF-16), no maxLength, no client length check; blank or whitespace-only = `comment` omitted; else sent as typed; TOO_LONG under the field. Lines for a dropped earlier overall comment and for unsaved item comments. Confirm buttons keep the opener's name: "Send back to the student" / "Complete" (ru «Вернуть ученику» / «Завершить»); safe button "Keep reviewing". Cancel keeps the typed text for reopening either dialog; it counts as unsaved for the leave guard.
- D9 (Q4). Unknown outcome (no response, 5xx): read again. Target status reached = success; still on review = dialog stays with the text and "could not be ... Try again."; read failed = dialog stays with "No answer came from the server...". Success: dialog closes, status line at the top, focus on the h1 on #481 D22's condition.
- D10 (Q5). HOMEWORK_NOT_ON_REVIEW, HOMEWORK_ITEMS_ALL_DONE, HOMEWORK_ITEMS_OPEN of return/complete: dialog closes, homework read again, alert at the top of the page, focus h1, typed comment kept. The issue ("shown in the page") wins over design-code "Dialog" by E1. ENGINEER MUST LOOK.
- D11 (Q5). Item-state 409: read again, alert in that item, focus to its h2 when the pressed button is gone. 404 of a state or closing write: read again; 404 = not-found state (one alert, link to the list); item gone = page alert, focus h1. 401 = session-ended flow. 204 then failed re-read: "Your change is saved, but the homework could not be reloaded." + "Try again" that only reads. Verdict/comment behaviour is that of web-course-students R7, R8 unchanged, the re-read being the homework GET. A re-read never shows "Loading…" and never drops another item's draft.
- D12. When a re-read brings `answer` null for an item with an open draft or focus (the student restarted it), the alert "This answer no longer exists. The list has been updated." of #481 D10/D29 applies. Where focus goes: D27.
- D13 (Q6, P1). The title of every row, in every status, is the only link of the row, with state {studentName when known, userId}; the row itself is not clickable. Order per row: title, "Edit", "Delete".
- D14 (Q7). Copy as the table of frontend-researcher-1.md with D8's confirm names; existing keys win where one exists. The spec-writer checks the item-state words against the student's page (`homeworkPage`) and reports a clash.
- D15 (P2). F6 fixed as in the research conclusions, a scenario run and a test for each branch.
- D16. No item link to the lesson results page (O1). `previous` stays unshown until #580, which adds it in the shared component.
- D17. Reuse: AnswerResultItem, AnswerReview, CommentReview, useRowReview shared, no copies; AnswerResultItem gets an unanswered mode, HomeworkHead optional course and instruction `lang`; a new hook useHomeworkReview; the draft and leave-guard state of StudentResultsPage is moved to a shared hook without behaviour change.
- D18. Existing tests that change because the approved text changes: TeacherHomeworkPage.test.tsx R4-S7, e2e/teacherHomeworkFit.spec.ts R6-S4; extended: EditHomeworkDialog.test.tsx R5-S15, R5-S16. ENGINEER MUST LOOK.

Answers to the open questions of the first draft:

- D19. A kept closing comment counts as unsaved only while the closing block shows; after HOMEWORK_NOT_ON_REVIEW the text stays in page state (shown again if the homework is on review again on this page) and does not hold the teacher. A sent comment is dropped (D31). ENGINEER MUST LOOK.
- D20. An unknown outcome whose re-read is neither on review nor the target status: as HOMEWORK_NOT_ON_REVIEW (D10).
- D21. Return/complete 404 while the re-read gives 200: dialog stays, text kept, client's usual message. A failed re-read never claims that it was sent back or completed; what shows is D26.
- D22. A failed course read leaves out the course name and `lang` only.
- D23. The title, item titles and lesson titles written by the teacher carry the course `lang` as in R4-S2 and R5-S1; fallback names, numbers and labels do not.
- D24. Replaced by D28.
- D25. The teacher's words stay as the issue gives them ("Send back"); the ru item button is «Вернуть на доработку» (an infinitive, design-code "Copy and languages"), the badge «На доработку». ENGINEER MUST LOOK.

After the first spec critique (all of its findings F1-F15 are fixed as it recommends):

- D26 (F1). The not-on-review text is "This homework is no longer on review." / «Задание больше не на проверке.» everywhere, with no claim about the page. A refusal (or a return/complete 404, D21) whose re-read fails: a refusal closes the dialog, the refusal alert stands at the top with "The homework could not be reloaded." and "Try again" (reads only), focus on the h1; the page is locked as in D28 until a read succeeds. ENGINEER MUST LOOK.
- D27 (F2, F5; replaces the focus part of D12). One rule: a re-read moves focus only when the element that has focus is removed or natively disabled by it: in the answer, verdict, comment or state part of an item to that item's h2; in the closing block to the h1. Exceptions are the named targets of web-course-students R7/R8 and D9-D11. The h1 for a removed answer applies only when the focused element was in the removed answer, verdict or comment; on a surviving "Done"/"Send back" focus stays and the alert still shows.
- D28 (F3, F4, F13; replaces D24, extends D4; narrowed by D36). The closing dialog is busy and locked until its POST and its own re-read have settled, then closes (success or refusal) or stays (D9, D21); no other read unmounts it. After a 204 (or refusal) with a failed re-read the item state buttons and the closing buttons are aria-disabled and ignore presses; verdict and comment stay usable. While a state write is pending or its reload alert stands, the closing buttons are aria-disabled too. Any newer applied read, whoever started it, ends every reload alert, and after a 204 shows the success status line; focus goes to the h1 only by D27. ENGINEER MUST LOOK.
- D29 (F6). One page-level message at a time; a press of a state button, a closing button or a dialog's confirm clears it, so the same text is announced again.
- D30 (F8). The requirement says "claims no success"; the texts of D9 stay.
- D31 (F10). A sent closing comment is dropped at success. The not-found state asks nothing on leaving and has no reload prompt.
- D32 (F11). Shared parts extended without behaviour change for their present users: AnswerResultItem (slot between heading and result, unanswered mode, optional number), Section and TitleBar/Title (a title whose teacher-written part carries `lang`), HomeworkHead. Number, fallback names and accessible names carry no `lang`.
- D33 (F14). "Try again" names: item state "Try again: mark of {numbered heading}" / «Повторить попытку: отметка, {…}»; closing block "Try again: homework" / «Повторить попытку: задание».
- D34 (F15). R10-S1 lists the ru texts in the scenario, as R6-S1 does.
- D35 (reading of D26, D28, D33). A return/complete 404 whose re-read fails closes the dialog as a refusal does: "The homework could not be reloaded." with "Try again" at the top of the page and the page locked. The page-top "Try again" keeps its plain name. After a state-write refusal with a failed re-read only the closing buttons lock; the item buttons stay usable, the server refusing a stale press.
- D36 (F16; narrows D28). In every held state the closing button whose condition is not met stays natively disabled with its visible reason (D7); only the other one, which would be usable, is `aria-disabled` and ignores presses. F15: task 4.1 tests the first run of R9-S14 and the lock of the third; 4.2 the second run and the third run's last step.

In the code phase, on the engineer's delegation:

- D37 (code review F2). One read can both end the hold of a sent or refused return or completion and find an answer or item gone. The page shows one message (D29): the closing's outcome stands (R9-S12, R9-S17), and the lost answer or item is not announced by that read.
- D38. The backend group of `scripts/full-build` does not start on this machine (no Java runtime). The change has no backend file; CI on the PR runs the backend tests.
- D39 (visual review F3). A held primary button keeps its full fill: shared `Button` behaviour already on `main`, left to issue #1134.

### Research angles and conclusions

The engineer's delegation covered the angles; two were run.

1. UI of the review page (`frontend-researcher`): the page is built from #481's
   `AnswerResultItem` and `AnswerReview` in the results page's reading column, with one new
   item-state control, one closing block and one dialog; no new token or dependency.
2. API contract, reuse and existing requirements (`researcher`): the existing endpoints give
   everything the page needs (`homework` R7, R8; verdict and comment go to the item's own
   lesson); the results loader is bound to the lesson endpoints, so a new hook with the same
   re-read contract is needed; `web-homework` R4, R5, R6 are modified; the F6 leftover is
   confirmed.

## Why

A teacher can give a homework and the student can send it, but the teacher has no page to read
it, mark its items, and return or complete it.

## What Changes

- A new teacher page for one homework: head, instruction, items with the student's answers, and
  the verdict and comment controls of the results page.
- "Done" and "Send back" per item while the homework is on review.
- "Send back to the student" and "Complete", each with a confirmation and an optional comment.
- The homework title in the teacher's list becomes a link to the page.
- A fix in the edit dialog: a 404 during a save no longer drops the items of a readable answer.
- The same in Russian, on phones, by keyboard and at 200% zoom.

Student audio and photos stay on the existing `/api/media/{id}` with the backend's access check.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-homework`: ADDED R7 (read answers), R8 (mark items), R9 (return and complete), R10
  (Russian, phones, keyboard); MODIFIED R4, R5, R6.

## Out of scope

- Any backend, API or database change.
- A way to set an item back to `todo`.
- A link from an item to the lesson's results page; showing `previous` (#580).
- The question text of an unanswered item (the API has none).
- Guarding browser Back with unsaved text (#666).
- New dependencies, tokens, radii or shadows; edits under `.agents/design/`.

## Impact

`frontend/` only: a new page and loader, `api/homework.ts`, a few `ui/` components, the teacher's
homework list, the edit dialog, `en.json`, `ru.json`, and the existing tests listed in design.md.
