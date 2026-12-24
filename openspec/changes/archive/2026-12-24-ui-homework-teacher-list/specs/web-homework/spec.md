# Spec Delta

## ADDED Requirements

### Requirement: R4 The teacher's list of a student's homework
The lessons page (web-course-students R3), while its table shows, SHALL hold the link "Homework" to `/teacher/courses/{courseId}/students/{studentId}/homework`. That page, for teachers, SHALL list `GET /api/teacher/courses/{courseId}/students/{studentId}/homework` in the order received: title, due date, status and item count; a `new` row has "Edit" and "Delete" (R5), another says why not. A row is not a link. A name in the link state SHALL be used only when written for the signed-in user.

#### Scenario: web-homework/R4-S1 The lessons page links to the homework list
- **GIVEN** the teacher's lessons page of "Anna Smith" (course `c1`, student `s1`) with its table shown, UI language `en`; in other runs the lessons request is held, fails with status 500, returns `[]` or answers 404 `NOT_FOUND`
- **WHEN** the teacher looks at the page and activates the link "Homework"
- **THEN** with the table, the accent text link "Homework", with no icon, stands alone on its own line at the top of the page body, before the total and the table; it is not in the header and is the next tab stop after "Close all"
- **AND** its address is `/teacher/courses/c1/students/s1/homework` and it carries the router state `{studentName: "Anna Smith", userId}`, `userId` being the signed-in teacher's id
- **AND** on the homework page the `h1` "Homework for Anna Smith" has focus, the rail item "Courses" is current, and no course students request is sent
- **AND** in the other runs there is no "Homework" link

#### Scenario: web-homework/R4-S2 The homework is listed in the backend's order
- **GIVEN** the course "English B1" (target "en") and three `new` homework of "Anna Smith" returned in an order that is neither alphabetical nor by due date: "Week 2" with due date "2026-03-20" and 3 items, "Week 1" with no due date and 1 item, "Неделя 3" with 2 items; today is 2026-03-10
- **WHEN** the teacher opens her homework page
- **THEN** a table named "Student's homework" has the column headers Homework, Status, Items and Actions and the three rows in the order received, each with its title, the badge "New" and "3 items", "1 item" or "2 items"
- **AND** "Week 2" shows "Due March 20, 2026" under its title, and "Week 1" shows no due line and no placeholder
- **AND** each row has the muted word buttons "Edit" and "Delete", named "Edit: Week 2" and "Delete: Week 2" and so on, and the page has no primary button
- **AND** each title carries `lang="en"`, the course's language (its target language, else its instruction language), from one `GET /api/teacher/courses/c1`; when that read fails the list is shown all the same and no title has a `lang`
- **AND** one homework list request is sent, and no request for a single homework

#### Scenario: web-homework/R4-S3 Statuses have an icon and a word, and a locked row says why
- **GIVEN** four homework with the statuses `new`, `on review`, `returned` and `completed`
- **WHEN** the list is shown
- **THEN** their badges read "New" with the `todo` icon, "On review" with `send`, "Returned" with `todo` and "Completed" with `right`; only "Completed" is success and the others are neutral, and each icon is hidden from assistive technology
- **AND** the `new` row has "Edit" and "Delete"
- **AND** the other three rows have no button and show under the title the muted line "Cannot be edited or deleted: only new homework can be changed."

#### Scenario: web-homework/R4-S4 Overdue is said only while the student still has to act
- **GIVEN** today is 2026-03-21 and four homework with due date "2026-03-20" and the statuses `new`, `returned`, `on review` and `completed`, and in a second run today is 2026-03-20
- **WHEN** the list is shown
- **THEN** in the first run the `new` and `returned` rows show "Overdue: was due March 20, 2026" in place of the due line, and the other two "Due March 20, 2026"
- **AND** in the second run all four show "Due March 20, 2026" and none says overdue

#### Scenario: web-homework/R4-S5 A browser west of UTC sees the same calendar day
- **GIVEN** the browser's zone is "America/New_York", the clock is at 2026-03-21T02:00:00Z (March 20 there) and a `new` homework has the due date "2026-03-20"
- **WHEN** the list is shown
- **THEN** the row shows "Due March 20, 2026", not March 19, and no overdue text

#### Scenario: web-homework/R4-S6 Untitled and repeated titles are told apart
- **GIVEN** one homework with `title` null created on 2026-12-03, and two titled "Week 1" created on 2026-12-03 at different times
- **WHEN** the list is shown
- **THEN** the first is called "Homework of December 3, 2026", and each "Week 1" adds its creation date and time in brackets, with seconds where the minutes do not tell them apart, in the UI language
- **AND** the row titles, the names of "Edit" and "Delete" and the delete dialog's title use the same label, so no two read the same
- **AND** the text "Homework of December 3, 2026" carries no `lang`

#### Scenario: web-homework/R4-S7 A row is not a link
- **GIVEN** the list with homework of every status
- **WHEN** the teacher clicks a row and its title, and tabs through the page
- **THEN** the address does not change, no title is a link, no row is a tab stop, and the only stops inside the table are "Edit" and "Delete"

#### Scenario: web-homework/R4-S8 The way back to the lessons page
- **GIVEN** the homework page reached from the link of R4-S1, at 64rem and wider and in a second run below 64rem
- **WHEN** the teacher activates the way back
- **THEN** in the first run it is the link "Back: Anna Smith" above the `h1` ("Back: Lessons" while the name is not known and in the not-assigned state), and in the second the title bar's back button, whose parent line is "Anna Smith" (else "Lessons"), with no back link in the page body
- **AND** both lead to `/teacher/courses/c1/students/s1` and focus its `h1`
- **AND** the link passes no router state, so below 64rem that page's parent line reads "Course"

#### Scenario: web-homework/R4-S9 A page opened without the link finds the name itself
- **GIVEN** the address is opened directly, and in a second run with a history state written for another user that holds `studentName` "Boris"; the course students are "Anna Smith" (`s1`) and "Boris Ivanov", with the homework request answered before the students request
- **WHEN** the page loads
- **THEN** in both runs the homework and `GET /api/teacher/courses/c1/students` are requested once each; until both have answered the `h1` reads "Homework" with "Loading…" and no table, and then "Homework for Anna Smith", with no other student's name shown at any time

#### Scenario: web-homework/R4-S10 The list is loading
- **GIVEN** the homework response is held, with the name from the link state
- **WHEN** the teacher opens the page
- **THEN** the `h1` "Homework for Anna Smith" and "Loading…" are shown, with no table and no empty text

#### Scenario: web-homework/R4-S11 A student with no homework
- **GIVEN** the backend returns `[]`
- **WHEN** the teacher opens the page
- **THEN** it shows "This student has no homework in this course yet. To give one, open a lesson of the course, press “Select”, tick the items and press “Add to homework”." and the link "Go to the course" to `/teacher/courses/c1`, with no table

#### Scenario: web-homework/R4-S12 A failed or unusable response is a load error
- **GIVEN** the homework request fails with status 500; in other runs it answers 200 with a body that is not a list, or with one good entry and one malformed entry: null, no usable id, a `title` neither a string nor null, a `dueDate` neither a real `YYYY-MM-DD` date nor null, an unknown `status`, an `itemCount` that is not a non-negative integer, or a `createdAt` that is not a string
- **WHEN** the teacher opens the page and presses "Try again"
- **THEN** before the press an alert "The homework list could not be loaded." and a secondary "Try again" are shown, never the empty text and never a partial list
- **AND** while the retry is pending the button is `aria-disabled="true"`, keeps focus and sends no second request
- **AND** after a success the list is shown with focus on the `h1`, and after another failure focus stays on "Try again", in both only when the teacher has not moved focus meanwhile

#### Scenario: web-homework/R4-S13 The student is not assigned
- **GIVEN** the homework request answers 404 `NOT_FOUND`; in a second run a page opened directly gets a students list without `s1`, in a third the students request answers 404, and in a fourth the page is reached from the link of R4-S1, with the name in the link state, and the homework request answers 404
- **WHEN** the page loads
- **THEN** the `h1` reads "Homework", the alert "This student is no longer assigned to this course." and the link "Go to the course" are shown, with no table and no student's name
- **AND** in the fourth run too "Anna Smith" is nowhere: the back link reads "Back: Lessons", and below 64rem the back button's parent line is "Lessons"

#### Scenario: web-homework/R4-S14 Only a teacher gets the page
- **GIVEN** a signed-in admin, a signed-in student and a signed-out visitor, one at a time, and a teacher whose list request answers 401
- **WHEN** each opens `/teacher/courses/c1/students/s1/homework`
- **THEN** the admin is sent to `/admin`, the student to `/student` and the visitor to the login page, with no homework request
- **AND** the teacher's 401 runs the session-ended flow of web-auth R6

### Requirement: R5 The teacher edits and deletes a new homework
"Edit" SHALL open a dialog with the title, instruction, due date and items. "Save" SHALL send `PATCH` only when a field changed or an outcome is unknown, then one item `DELETE` at a time for items marked "Remove", stopping at a failure or a missing unmarked item; the last unmarked item cannot be removed. "Delete" SHALL send `DELETE` only after a confirmation saying answers stay. A homework read as locked, a 409 or a 404 SHALL read the data again. No answer (none, or 5xx) SHALL claim no outcome.

#### Scenario: web-homework/R5-S1 "Edit" opens the dialog on the stored homework
- **GIVEN** the `new` homework "Week 1" with the instruction "Do both", the due date "2026-03-20" and two items: a gap-fill item "Fill the gaps" of the lesson "Greetings" and a voice-recording item with no title of "Урок два", in a course with target language "en", and `GET .../homework/{homeworkId}` held
- **WHEN** the teacher presses "Edit" on its row and the answer then arrives
- **THEN** while held, the dialog "Edit homework" shows "Loading…", "Save" cannot be used and focus is on "Cancel"
- **AND** then it shows "Title (optional)", "Instruction (optional)" and "Due date (optional)" (a native date input) filled with the stored values, and under "Items" an ordered list in the received order, named "Gap fill, Fill the gaps" and "Voice recording", each with its lesson title in muted text and a muted "Remove" named "Remove item 1: Gap fill, Fill the gaps" and "Remove item 2: Voice recording"
- **AND** focus moves to "Title (optional)", unless the teacher moved it from "Cancel", and the title and instruction fields, the item names and the lesson titles carry `lang="en"`
- **AND** in a second run, where the title, instruction and due date are null, one item title is null and one item has a type the client does not know, the dialog opens normally with those fields empty and both items listed

#### Scenario: web-homework/R5-S2 The homework cannot be loaded, or is gone
- **GIVEN** the `GET` of the homework fails with status 500; in other runs it answers 200 with a malformed body: not an object, no usable id, a `title` or `instruction` neither a string nor null, a `dueDate` neither a real `YYYY-MM-DD` date nor null, an unknown `status`, `items` not a list, or an item that is null, has no usable `itemId`, has a `lessonTitle` or `type` that is not a string or a `title` neither a string nor null; and in a last run it answers 404 `NOT_FOUND` and the list read again no longer holds it
- **WHEN** the teacher presses "Edit", and in every run but the last then presses "Try again"
- **THEN** in every run but the last the dialog shows the alert "The homework could not be loaded." with "Try again" in the place of "Save"; the press reads the homework again, with focus on "Cancel" while it loads and then on "Title (optional)"
- **AND** in the last run the dialog closes, the list is read again, the alert "This homework no longer exists." is shown on the page and focus is on the `h1`

#### Scenario: web-homework/R5-S3 "Save" sends the three fields when one changed
- **GIVEN** the dialog of "Week 1"
- **WHEN** the teacher changes the title to "Неделя 2", clears the instruction to spaces and clears the due date, and presses "Save"
- **THEN** one `PATCH .../homework/{homeworkId}` is sent with `{"title": "Неделя 2", "instruction": null, "dueDate": null}`, and no `DELETE`
- **AND** after the 200 the dialog closes, "Homework saved." is shown as a status, focus is on that row's "Edit", and the list is read again, the rows staying until it answers, with the row then showing "Неделя 2" and no due line
- **AND** in further runs where that list read fails, answers 404, or returns that row locked or without it, focus moves to the `h1`, also after a save with removals (R5-S5): the first shows the load error of R4-S12 below "Homework saved.", the second the not-assigned state of R4-S13
- **AND** in all these, focus moves to the `h1` only when it is still on the target row's control or on `<body>`: in a further run where the teacher moves focus to the "Courses" link of the rail while that list read is held and it returns the row locked, focus stays on "Courses"

#### Scenario: web-homework/R5-S4 Nothing changed closes and sends nothing
- **GIVEN** the dialog of a homework with a null title and two items, with no save yet
- **WHEN** the teacher presses "Save" without any change, and in a second run after typing spaces in the title, pressing "Remove" and then "Undo" on an item
- **THEN** the dialog closes with focus on that row's "Edit", no `PATCH` and no `DELETE` is sent, and no status is shown

#### Scenario: web-homework/R5-S5 "Remove" marks an item and "Save" removes it
- **GIVEN** the dialog of a homework with three items, the first `DELETE` held
- **WHEN** the teacher presses "Remove" on the first and third items, and then "Save"
- **THEN** each press sends nothing: the item shows "Will be removed when you save.", which a polite status announces, its button reads "Undo", named "Undo removal of item 1: {name}", and keeps focus
- **AND** on "Save" no `PATCH` is sent; `DELETE .../homework/{homeworkId}/items/{itemId}` is sent for the first item, and for the third only after the 200 of the first
- **AND** after both the dialog closes, "Homework saved." is shown, focus is on the row's "Edit" and the row reads "1 item"

#### Scenario: web-homework/R5-S6 The fields go before the removals
- **GIVEN** the dialog with the title changed and one item marked, and the `PATCH` held
- **WHEN** the teacher presses "Save"
- **THEN** only the `PATCH` is sent, and the item `DELETE` is sent after its 200

#### Scenario: web-homework/R5-S7 The last remaining item cannot be removed
- **GIVEN** the dialog of a homework with one item, and in a second run with two items
- **WHEN** the dialog is shown, and in the second run the teacher presses "Remove" on the first item and then "Undo"
- **THEN** in the first run "Remove" is natively disabled and under the list stands "A homework keeps at least one item. To remove it, delete the homework.", linked to the button by `aria-describedby`
- **AND** in the second run, once the first item is marked, the second's "Remove" is disabled with that reason, and "Undo" enables it and takes the reason away

#### Scenario: web-homework/R5-S8 Cancel, the close button and Escape discard the edits
- **GIVEN** the dialog with a changed title and one item marked
- **WHEN** the teacher presses "Cancel", in a second run the close button and in a third Escape, and opens the dialog again
- **THEN** no question is asked, no `PATCH` or `DELETE` is sent and focus returns to that row's "Edit"
- **AND** the reopened dialog reads the homework again and shows the stored values with nothing marked

#### Scenario: web-homework/R5-S9 A reload with unsaved edits warns
- **GIVEN** the dialog open, in one run with a changed field, in a second with an item marked, in a third unchanged and in a fourth closed after a change
- **WHEN** the teacher reloads the page or closes the tab
- **THEN** the browser asks before leaving in the first two runs and not in the other two

#### Scenario: web-homework/R5-S10 While saving, the dialog is locked
- **GIVEN** the dialog with changes and the request held
- **WHEN** the teacher presses "Save" twice, presses Escape and tries the close button
- **THEN** the button reads "Saving…" with `aria-busy="true"` and keeps its width, the fields, "Remove", "Cancel" and the close button are disabled, the dialog stays open and one request has been sent

#### Scenario: web-homework/R5-S11 Leaving the page stops the requests
- **GIVEN** two items marked and the first `DELETE` held, and in a second run the `PATCH` held with an item marked
- **WHEN** the teacher leaves the page with the browser's Back and the held request then answers
- **THEN** no further request of the save is sent, and no dialog, status or alert appears on the page the teacher is on

#### Scenario: web-homework/R5-S12 Field errors stand under their fields
- **GIVEN** the dialog with the title changed and an item marked, and the `PATCH` answering 400 with `TOO_LONG` for `title` and `instruction`
- **WHEN** the teacher presses "Save"
- **THEN** each field shows its field error, linked by `aria-describedby` with `aria-invalid="true"`, focus is on "Title (optional)", the typed text and the mark are kept and no `DELETE` is sent

#### Scenario: web-homework/R5-S13 A date that is not complete is not sent
- **GIVEN** the dialog with the due date half typed over a stored one, in a second run holding a year of five digits, and in a third half typed over an empty stored date with nothing else changed
- **WHEN** the teacher presses "Save"
- **THEN** "Enter the full date or clear the field." is shown under "Due date (optional)", focus is on that field, nothing is sent and the dialog stays open

#### Scenario: web-homework/R5-S14 The homework became locked
- **GIVEN** the dialog of a homework the student has since sent: in one run a field is changed and the `PATCH` answers 409 `HOMEWORK_LOCKED`; in a second three items are marked, the first `DELETE` answers 200 and the second 409 `HOMEWORK_LOCKED`; and in other runs a row still listed "New" is of a homework whose `GET` answers 200 with the status "on review", "returned" or "completed"
- **WHEN** the teacher presses "Save", and in the other runs "Edit"
- **THEN** no further request of the save is sent, the dialog closes, the list is read again, the alert "This homework can no longer be changed." is shown and focus is on the `h1`
- **AND** the row then shows the new status with no "Edit" or "Delete", and in the second run one item fewer
- **AND** in the other runs no field or item is shown: the dialog closes with the same list read, alert and focus, and no write is sent

#### Scenario: web-homework/R5-S15 The homework no longer exists
- **GIVEN** the dialog, with the `PATCH` answering 404 `NOT_FOUND`, and in a second run the item `DELETE` answering 404; in both the `GET` of the homework then answers 404; in a third run the list read answers 404 too; and in later runs the `GET` after a 404 gets no response, answers 502 or answers 403 `FORBIDDEN`
- **WHEN** the teacher presses "Save"
- **THEN** in the first two runs the dialog closes, the list is read again, the alert "This homework no longer exists." is shown and focus is on the `h1`
- **AND** in the third the page shows the not-assigned state of R4-S13 with focus on the `h1`
- **AND** in a fourth run, where after the `PATCH` 404 the `GET` answers 200, the dialog stays with the typed text, shows the client's usual message and focus is on "Save"
- **AND** when the `GET` gets no response or answers 502 the dialog stays with the typed text and marks and the no-answer alert of R5-S16, and when it answers 403 with the client's usual message; focus is on "Save"

#### Scenario: web-homework/R5-S16 A retry after a removal with no answer
- **GIVEN** the title changed and two items marked; the `PATCH` answers 200 and the first `DELETE` gets no response although the backend removed the item
- **WHEN** the teacher presses "Save", then "Save" again when the backend answers
- **THEN** after the first press no second `DELETE` is sent, the dialog stays with both marks and the alert "No answer came from the server. Your changes may have been saved. Saving again is safe.", with focus on "Save"
- **AND** the second press sends the `PATCH` with the shown values; its 200 lacks the first item, which leaves the dialog as removed, the second `DELETE` is sent, and after its 200 the dialog closes with "Homework saved."
- **AND** in a second run, where "Undo" is pressed on the first item before the second press, the `PATCH` is sent and its 200 lacks that item: no `DELETE` is sent, the dialog stays open showing the items as read, without the first and with none marked, with the alert "An item is no longer in this homework. The items have been updated." and focus on "Save"
- **AND** in a further such run on a homework of two items, where only the first was marked at the first press, and before the second press the teacher presses "Undo" on it and "Remove" on the other: no `DELETE` is sent, the other item stays, unmarked, with "Remove" disabled as in R5-S7, and the dialog stays open with that alert and focus on "Save"
- **AND** in a third run, with no save left unanswered, a `DELETE` answers 404 and the `GET` answers 200 without that item: it leaves the dialog as removed and the save goes on
- **AND** in a fourth such run, with A, B and C, where A and B are marked and A and C were removed elsewhere, the `DELETE` of A answers 404 and the `GET` returns only B: no further `DELETE` is sent, the dialog stays open showing B unmarked, with the alert "An item is no longer in this homework. The items have been updated." and focus on "Save"

#### Scenario: web-homework/R5-S17 A partial failure during the removals
- **GIVEN** a homework of four items with three marked; the first `DELETE` answers 200 and the second 403 `CSRF_INVALID`, in a second run the second answers 500, and in a third the first answers 403
- **WHEN** the teacher presses "Save"
- **THEN** no further `DELETE` is sent, the dialog stays open and focus is on "Save"; in the first two runs the first item has left the dialog and the other two stay marked
- **AND** the first run's alert reads "Removed 1 of 3 items. The others are still in the homework. Save again to remove them.", the second's "No answer came from the server. Your changes may have been saved. Saving again is safe.", and the third's is the client's usual message for that answer, with all three marked
- **AND** pressing "Save" again sends `DELETE` for the items still marked, in order, in the second run after a `PATCH`, its outcome being unknown
- **AND** closing the dialog instead, after anything was saved or a save got no answer, reads the list again, with focus on that row's "Edit", or on the `h1` as in R5-S3

#### Scenario: web-homework/R5-S18 No answer to the change of the fields
- **GIVEN** the title changed and an item marked, and the `PATCH` getting no response, in a second run answering 502
- **WHEN** the teacher presses "Save", and then presses it again when the backend answers
- **THEN** after the first press no `DELETE` is sent, the dialog stays with the typed text and the mark, the alert of R5-S16 is shown and focus is on "Save"
- **AND** the second press sends the `PATCH` again and then the `DELETE`
- **AND** in further runs where the old title is typed back and "Undo" pressed before the second press, the `PATCH` is still sent, with the stored values, no `DELETE` follows and the dialog closes with "Homework saved."
- **AND** in further runs where the teacher presses "Cancel" instead, the list is read again, with focus on that row's "Edit", or on the `h1` as in R5-S3

#### Scenario: web-homework/R5-S19 A removal that answers 204
- **GIVEN** a homework of two items, one marked, whose other item was deleted elsewhere, so the `DELETE` answers 204
- **WHEN** the teacher presses "Save"
- **THEN** the dialog closes, the homework's row is gone, "Homework deleted." is shown, the list is read again and focus moves as R5-S21 says

#### Scenario: web-homework/R5-S20 "Delete" asks first
- **GIVEN** the `new` homework "Week 1"
- **WHEN** the teacher presses "Delete", then "Keep homework"; and in other runs Escape and the close button
- **THEN** a dialog "Delete Week 1?" opens, described by its body "The student no longer sees this homework. Their answers are kept.", with "Keep homework" (focused first) before the danger button "Delete homework"
- **AND** each way of closing sends nothing and returns focus to that row's "Delete"

#### Scenario: web-homework/R5-S21 A confirmed delete removes the row
- **GIVEN** three `new` homework and one `on review` between the second and third, and `DELETE .../homework/{homeworkId}` answering 204: for the second in one run, for the third (the last row) in a second, and for the only homework in a third
- **WHEN** the teacher presses "Delete" and then "Delete homework"
- **THEN** one `DELETE` is sent, the dialog closes, the row is gone, "Homework deleted." is shown as a status and the list is read again
- **AND** focus is on "Edit" of the next row that has buttons (the first run, past the locked row), else of the previous one (the second), else on the `h1`, the page showing the empty text of R4-S11 (the third)
- **AND** in further runs where that list read fails, answers 404, or returns the focused row locked or without it, focus moves to the `h1`, on the condition of R5-S3

#### Scenario: web-homework/R5-S22 While deleting, the dialog is locked
- **GIVEN** the delete dialog and the `DELETE` held
- **WHEN** the teacher presses "Delete homework" twice and presses Escape; and in a second run leaves the page with the browser's Back before the answer
- **THEN** the button reads "Deleting…" with `aria-busy="true"` and keeps its width, both buttons and the close button are disabled, the dialog stays open and one request has been sent
- **AND** in the second run no status or alert appears on the page the teacher is on

#### Scenario: web-homework/R5-S23 A delete refused because the homework is locked or gone
- **GIVEN** the delete dialog, with the `DELETE` answering 409 `HOMEWORK_LOCKED` in one run and 404 `NOT_FOUND` in a second
- **WHEN** the teacher presses "Delete homework"
- **THEN** in the first run the dialog closes, the list is read again, the alert "This homework can no longer be changed." is shown and focus is on the `h1`
- **AND** in the second the outcome is that of a successful delete (R5-S21), with no error

#### Scenario: web-homework/R5-S24 A delete with no answer or another failure
- **GIVEN** the delete dialog, with the `DELETE` getting no response, in a second run answering 500 and in a third 403 `CSRF_INVALID`
- **WHEN** the teacher presses "Delete homework", and then presses it again when it answers 404
- **THEN** after the first press the dialog stays open with the client's usual message for that answer as an alert under the buttons, focus is on "Delete homework" and the row is still listed
- **AND** the second press closes it as a successful delete
- **AND** in further runs where "Keep homework" is pressed instead of the second press, after no response or a 500 the list is read again, with focus on that row's "Delete", or on the `h1` when that read fails, answers 404 or returns the row locked or without it, on the condition of R5-S3; after the 403 no list is read

#### Scenario: web-homework/R5-S25 The session ends in a dialog
- **GIVEN** in separate runs the `GET` of the homework, the `PATCH`, an item `DELETE` and the homework `DELETE` answering 401
- **WHEN** the teacher reaches that request
- **THEN** each runs the session-ended flow of web-auth R6, and no further request of the save is sent

#### Scenario: web-homework/R5-S26 The page shows one message at a time, above the table
- **GIVEN** the list with three `new` homework
- **WHEN** the teacher saves a change to the first, deletes the second, deletes the third, then presses "Edit" on the first, changes it and presses "Save", which answers 409 `HOMEWORK_LOCKED`; and in a second run the list read after a successful save fails
- **THEN** each status or alert stands in one place above the table, and a status line and an alert are never shown together
- **AND** pressing "Edit" or "Delete" clears the message, so the second "Homework deleted." is announced again
- **AND** in the second run "Homework saved." stands above the load error

### Requirement: R6 The teacher's homework list in Russian, on phones and by keyboard
With the UI language `ru` the link, the list, both dialogs and their messages SHALL read in Russian as `design-code.md` "Copy and languages" requires. The list and dialogs SHALL fit 360 and 320 CSS px with long text wrapped, never truncated, and work at 200% zoom. Every control SHALL be native, reachable by keyboard in a meaningful order, with focus visible and never left on `<body>`.

#### Scenario: web-homework/R6-S1 The list reads in Russian
- **GIVEN** the UI language `ru`, today is 2026-03-21, the student «Анна Иванова», and homework of all four statuses: a `new` one due "2026-03-20" with 1 item, an untitled one created on 2026-12-03 with 2 items, one with 5 and one titled "Week 1" with 21
- **WHEN** the teacher opens the page from the link «Задания», and in other runs sees loading, the empty list, the load error and the not-assigned state
- **THEN** the `h1` reads «Задания ученика: Анна Иванова» (without the name «Задания»), the back link «Назад: Анна Иванова» («Назад: Уроки»), the table is named «Задания ученика» with the columns «Задание», «Статус», «Элементы», «Действия»
- **AND** the statuses read «Новое», «На проверке», «Возвращено», «Выполнено»; the counts «1 элемент», «2 элемента», «5 элементов», «21 элемент»; the overdue line «Просрочено. Срок: 20 марта 2026 г.»; the untitled one «Задание от 3 декабря 2026 г.»; the buttons «Изменить» and «Удалить», named «Изменить: {title}» and «Удалить: {title}»; the locked line «Изменить или удалить можно только новое задание.»
- **AND** the other states read «Загрузка…», «У этого ученика пока нет заданий по этому курсу. Чтобы задать, откройте урок курса, нажмите «Выбрать», отметьте элементы и нажмите «Добавить в домашнее задание».» with «К курсу», «Не удалось загрузить список заданий.» with «Повторить попытку», and «Ученик больше не прикреплён к этому курсу.»
- **AND** "Week 1" is shown unchanged and no UI text is English

#### Scenario: web-homework/R6-S2 The dialogs and messages read in Russian
- **GIVEN** the UI language `ru` and a `new` homework "Week 1"
- **WHEN** the teacher uses both dialogs: marks and unmarks an item, saves, deletes, and in other runs meets the load failure, the last item, a half typed date, a partial failure, no answer, an item gone meanwhile, a locked homework and a gone homework
- **THEN** the edit dialog reads «Изменить задание», «Название (необязательно)», «Инструкция (необязательно)», «Срок сдачи (необязательно)», «Элементы», «Убрать» (named «Убрать элемент 1: {name}»), «Вернуть» (named «Вернуть элемент 1: {name}»), «Будет убран после сохранения.», «Отмена», «Сохранить», busy «Сохранение…», and on success «Задание сохранено.»
- **AND** its other messages read «Не удалось загрузить задание.», «В задании должен остаться хотя бы один элемент. Чтобы убрать его, удалите задание.», «Введите дату полностью или очистите поле.», «Убрано элементов: 1 из 2. Остальные ещё в задании. Сохраните ещё раз, чтобы убрать их.», «Сервер не ответил. Возможно, изменения уже сохранены. Сохранить ещё раз безопасно.», «Одного из элементов больше нет в задании. Элементы обновлены.», «Это задание уже нельзя изменить.» and «Этого задания больше нет.»
- **AND** the delete dialog reads «Удалить: Week 1?», «Ученик больше не будет видеть это задание. Его ответы сохранятся.», «Оставить задание», «Удалить задание», busy «Удаление…», then «Задание удалено.»

#### Scenario: web-homework/R6-S3 Long text fits a phone screen and 200% zoom
- **GIVEN** a student name, a homework title, an item title and a lesson title of 60 Cyrillic letters without spaces, a locked homework and 12 items, in `en` and `ru`, at 360 and 320 CSS px and in a further run at 200% browser zoom
- **WHEN** the teacher looks at the list, opens both dialogs and scrolls the edit dialog to its end
- **THEN** the page and the dialogs have no horizontal scroll, nothing is truncated or clipped, the text wraps, and each narrow row shows title and status, then due line and item count, then its actions on their own line
- **AND** the dialogs' buttons stand in a column with "Cancel" or "Keep homework" first, the edit dialog scrolls inside, and the last row is not hidden by the tab bar

#### Scenario: web-homework/R6-S4 The list works by keyboard
- **GIVEN** the list with two `new` rows and a locked one, at 64rem and wider and in a second run below 64rem
- **WHEN** the teacher tabs from the top and presses Enter or Space on "Edit" and "Delete"
- **THEN** the order is the rail, the back link and then "Edit" and "Delete" of each `new` row; below 64rem the back button, the rows, then the tab bar; the locked row has no stop
- **AND** each stop shows the `:focus-visible` outline and both keys open the dialog

#### Scenario: web-homework/R6-S5 The dialogs work by keyboard
- **GIVEN** the edit dialog of a homework with two items, and in a second run the delete dialog
- **WHEN** the teacher uses only the keyboard: tabs through, marks an item, saves; and in the second run confirms the delete
- **THEN** the edit order is the close button, title, instruction, due date (with the browser's own stops inside it), each item's "Remove" or "Undo", "Cancel", "Save"; the delete order is the close button, "Keep homework", "Delete homework"
- **AND** focus does not leave the open dialog by Tab and ends on the targets of R5-S5 and R5-S21, never on `<body>`
