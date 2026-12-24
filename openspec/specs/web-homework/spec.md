# web-homework Specification

## Purpose
Homework in the web client, in English and Russian, on desktop and phones, and by keyboard.

## Requirements

### Requirement: R1 The teacher selects items of a lesson
The loaded lesson page SHALL offer a quiet "Select", without an icon, after "Preview" in the outline head. It SHALL start select mode, after "Discard changes?" when work is unsaved: the editor closes; "Rename", "Preview", part actions, "Add item", "Add part" and "Select" are not shown. Item rows SHALL get checkboxes, disabled with a reason for display-only types. A bar SHALL show the ticked count, "Add to homework" and "Cancel selection". Back or Forward to `?item` SHALL end the mode.

#### Scenario: web-homework/R1-S1 "Select" follows "Preview" once the page has loaded
- **GIVEN** the lesson "Greetings" of the course "English B1", in one run with two parts, in a second with no parts, in a third with the parts request held and in a fourth with it failed
- **WHEN** the teacher opens the lesson page
- **THEN** in the first two runs a quiet button "Select", a word with no icon, stands after "Preview" in the outline head and is the next tab stop after it, whether or not any item can be selected
- **AND** in the third and fourth runs there is no "Select"
- **AND** at 360 CSS px "Select" is in the head row of the outline view, and the editor view has none

#### Scenario: web-homework/R1-S2 Entering select mode turns the rows into checkbox rows
- **GIVEN** the lesson page at 80rem with the gap-fill item "Fill the gaps" open with no unsaved changes, so the address has `?item`
- **WHEN** the teacher presses "Select"
- **THEN** every item row is a label holding a native checkbox, the type and the text, with the accessible name "{type}, {text}", and no row is a button
- **AND** every part's "Delete", "Rename", "Up" and "Down", every "Add item" and "Add part" are not rendered, and the head's "Rename", "Preview" and "Select" are not shown: not visible, not focusable and not in the accessibility tree, while the part names, their item counts and the lesson tree stay
- **AND** `?item` is gone from the address, the editor pane shows its empty text, the bar shows "Selected: 0", "Add to homework" and "Cancel selection", a live region says "Selected: 0", and focus is on the first enabled checkbox, or on "Cancel selection" when there is none
- **AND** a status message the page showed before, such as "Part added: Words.", is gone

#### Scenario: web-homework/R1-S3 Unsaved work asks "Discard changes?" first
- **GIVEN** an item with unsaved changes open, in a second run an open draft that is not saved, and in a third run an item whose Save is held
- **WHEN** the teacher presses "Select", presses "Keep editing", presses "Select" again and then "Discard changes"
- **THEN** after "Keep editing" the mode is not entered, the typed text is kept and focus is on "Select"
- **AND** after "Discard changes" the mode is entered and the editor is closed, and in the first two runs no request has saved the changes or created the draft
- **AND** in the third run the question is asked as for a row press, and the Save's answer then changes neither the mode nor the address

#### Scenario: web-homework/R1-S4 Ticking a row counts it and fills it
- **GIVEN** select mode on a lesson with the items "Fill the gaps" and "Скажи привет" in two parts
- **WHEN** the teacher presses the text of the first row, then presses Space on the second row's checkbox, then unticks the first
- **THEN** the count reads "Selected: 1", "Selected: 2" and "Selected: 1", a live region says each, and no editor opens
- **AND** a ticked row has the `--color-accent-subtle` fill and no 3px bar, and an unticked one does not

#### Scenario: web-homework/R1-S5 Only items of the display-only types are disabled
- **GIVEN** a lesson holding items of the types theory, image, audio, video, link and embed, and a wordlist item, a voice-recording item, a gap-fill item and an item of a type the client does not know
- **WHEN** the teacher enters select mode
- **THEN** the checkboxes of the first six are natively disabled and not tab stops, each row shows "Cannot be added: there is nothing to answer." linked to its checkbox by `aria-describedby`, only the box is dimmed, and pressing the row ticks nothing
- **AND** the checkboxes of the other four are enabled and show no reason

#### Scenario: web-homework/R1-S6 A lesson with nothing to select, empty, or not loaded
- **GIVEN** a lesson whose items are all of display-only types; in a second run one part's items request held; in a third run one part's items request failed; in a fourth run a lesson with one part that has no items; and in a fifth run a lesson with no parts
- **WHEN** the teacher enters select mode, and in the third run presses that part's "Try again" after the backend recovers
- **THEN** in the first, fourth and fifth runs the bar says "Nothing here can be added to homework."
- **AND** in the second and third runs that part shows its "Loading…" or its error with "Try again" as outside the mode, the bar does not say "Nothing here can be added to homework.", and once its items have loaded their rows come as checkbox rows
- **AND** in the third run focus, if still on "Try again", goes to that part's first enabled checkbox, else to the part's head, else to the next part's head, else to "Cancel selection", never to `<body>`
- **AND** the empty part reads "No items yet." and the lesson with no parts "No parts yet." (Russian «Элементов пока нет.» and «Частей пока нет.»), with no words about a button

#### Scenario: web-homework/R1-S7 "Add to homework" with none or more than 50 ticked
- **GIVEN** select mode on a lesson with 51 items that can be selected
- **WHEN** the teacher presses "Add to homework" with none ticked, then with all 51 ticked, then with 50 ticked
- **THEN** the button is enabled each time, the first two presses show "Choose at least one item." and "Choose no more than 50 items." as an alert in the bar above its buttons, with no dialog and no request, and the message goes when the number ticked changes
- **AND** with 50 ticked the dialog of R2 opens

#### Scenario: web-homework/R1-S8 "Cancel selection" ends the mode
- **GIVEN** select mode with two items ticked
- **WHEN** the teacher presses "Cancel selection", then presses "Select" again
- **THEN** after the first press the rows, the head and part actions, "Add item", "Add part" and "Select" are as before the mode, the bar is gone, no question is asked and focus is on "Select"
- **AND** after the second press nothing is ticked

#### Scenario: web-homework/R1-S9 Another lesson or page ends the mode without a question
- **GIVEN** select mode with an item ticked
- **WHEN** the teacher opens another lesson from the tree and comes back, and in a second run leaves for the course page and comes back
- **THEN** no dialog asks anything, and the lesson page is in its normal state with nothing ticked after a new "Select"

#### Scenario: web-homework/R1-S10 An item that leaves the lesson leaves the selection
- **GIVEN** a part move whose list reload failed, so the list alert with "Try again" is shown, then select mode entered and items of two parts ticked, "Selected: 2"
- **WHEN** the teacher presses "Try again" and the list no longer holds one of those parts
- **THEN** its rows are gone and the count reads "Selected: 1"
- **AND** focus, if still on "Try again" when it goes, moves to "Cancel selection", never to `<body>`

#### Scenario: web-homework/R1-S11 Back or Forward to an item ends the mode
- **GIVEN** the lesson page at 360 CSS px where the teacher opened an item, went back to the outline with the browser's Back, entered select mode and ticked an item
- **WHEN** the teacher presses the browser's Forward, which puts `?item` in the address
- **THEN** the mode ends with no question, that item is shown as outside the mode, and after returning to the outline and pressing "Select" nothing is ticked

#### Scenario: web-homework/R1-S12 "Select" is ignored while a request holds the page
- **GIVEN** "Theory" picked in a part's picker and the create held, and in a second run a part move and its list reload held
- **WHEN** the teacher presses "Select"
- **THEN** nothing changes: the mode is not entered, no question is asked and no request is sent
- **AND** once the request has answered, "Select" enters the mode

#### Scenario: web-homework/R1-S13 The head row keeps its height, so nothing under the h1 moves
- **GIVEN** the UI language `ru`, where the three head buttons may stand on two lines, and `en`, at 80rem and at 360 CSS px, with the parts request held, and in a second run failed
- **WHEN** the page loads (second run: the teacher presses "Try again"), then the teacher presses "Select" and then "Cancel selection"
- **THEN** what is under the outline head starts at the same height while loading or failed, once loaded, in select mode and after it
- **AND** while loading or failed the unseen head buttons are not visible, not focusable and not in the accessibility tree

### Requirement: R2 The teacher adds the selected items to a student's homework
"Add to homework" SHALL open a dialog to pick a student of the course, then "New homework" (optional title, instruction and due date) or that student's homework with status `new`. Submit SHALL send what the form shows: one `POST` with the ticked items in outline order for a new homework, one `PUT` per item in that order for an existing one. Success SHALL close the dialog, end select mode and say what was added. Options SHALL be told apart.

#### Scenario: web-homework/R2-S1 The dialog opens on the student field
- **GIVEN** select mode with two items ticked, in a course in Russian with the assigned students "Anna Smith" and "Boris Ivanov"
- **WHEN** the teacher presses "Add to homework"
- **THEN** a dialog "Add to homework" opens with the select "Student" (its empty first option "Choose a student…", then the students of `GET /api/teacher/courses/{courseId}/students`), the select "Homework" with "New homework" chosen, the fields "Title (optional)", "Instruction (optional)" and "Due date (optional)" (a native date input), and "Cancel" before "Add to homework"
- **AND** once the students are shown focus is on "Student"
- **AND** the title and instruction fields carry `lang="ru"`, the course's language

#### Scenario: web-homework/R2-S2 "Homework" offers a new one and the student's new homework
- **GIVEN** the dialog, and Anna with homework in the order returned: one titled "Week 1" with status `new`, one with no title, created on 2026-12-03, with status `new`, and others `on review`, `returned` and `completed`; the UI language `en`, and `ru` in a second run
- **WHEN** the teacher chooses Anna, then chooses "Week 1", then chooses Boris
- **THEN** "Homework" offers "New homework", "Week 1" and "Homework of December 3, 2026" (Russian «Новое задание», "Week 1" and «Задание от 3 декабря 2026 г.») and no others, from `GET .../students/{studentId}/homework`
- **AND** the option "Week 1" carries the course's `lang`
- **AND** with "Week 1" chosen the title, instruction and due date fields are gone, and choosing Boris reads his homework and sets "Homework" back to "New homework" with the fields

#### Scenario: web-homework/R2-S3 A new homework is one POST with the items in outline order
- **GIVEN** select mode where the teacher ticked an item of the second part first and then an item of the first part, and the dialog with Anna chosen
- **WHEN** the teacher submits with the title "Неделя 1", the instruction "Do both" and a due date in the past, and in a second run with title and instruction of spaces only and no date
- **THEN** one `POST .../students/{studentId}/homework` is sent with `itemIds` of the first part's item then the second's, and no `PUT`
- **AND** the first run sends the typed title and instruction and the date as `YYYY-MM-DD`, and the second sends `title`, `instruction` and `dueDate` as null

#### Scenario: web-homework/R2-S4 An existing homework gets the items one by one
- **GIVEN** the dialog with Anna and her homework "Week 1" chosen, and three items ticked, the second already in "Week 1"
- **WHEN** the teacher presses "Add to homework"
- **THEN** `PUT .../homework/{homeworkId}/items/{itemId}` is sent once per item in outline order, each after the answer to the one before, all three answer 200, and no `POST` is sent

#### Scenario: web-homework/R2-S5 Success closes the dialog and the mode
- **GIVEN** the dialog with "Anna Smith" chosen and two items ticked, for a new homework and in a second run for an existing one
- **WHEN** every request succeeds
- **THEN** the dialog closes, select mode ends, focus is on "Select", and a success message reads "Added to homework. Student: Anna Smith. Items: 2." with no link
- **AND** in a third run, where the list alert of a failed part list reload is shown on the page, the message is shown too

#### Scenario: web-homework/R2-S6 What was typed stays while the mode is on
- **GIVEN** the dialog with Anna, her homework "Week 1" or "New homework" with a title, instruction and due date typed
- **WHEN** the teacher presses "Cancel" and opens the dialog again, and in a second run presses Escape and opens it again
- **THEN** the student, homework, title, instruction and due date are as left, and the student list and Anna's homework list are read again
- **AND** when the new homework list no longer offers the chosen homework, "New homework" is chosen
- **AND** when the new student list no longer holds Anna, "Student" shows "Choose a student…" and "Homework" "New homework", with the typed title, instruction and date kept
- **AND** after a successful add, or after "Cancel selection" and a new "Select", the dialog opens with no student, "New homework" and empty fields

#### Scenario: web-homework/R2-S7 While sending, the dialog is locked
- **GIVEN** the dialog ready to submit and the answer held
- **WHEN** the teacher presses "Add to homework", then presses it again, presses Escape and tries the close button
- **THEN** the button reads "Adding…" with `aria-busy="true"` and keeps its width, the fields, "Cancel" and the close button are disabled, the dialog stays open and only one request has been sent

#### Scenario: web-homework/R2-S8 The student list is loading, empty or failed
- **GIVEN** no student kept, and the course students request held, in a second run returning no students and in a third run failing
- **WHEN** the dialog opens
- **THEN** in the first run it shows "Loading…" in the field's place, "Add to homework" cannot be used and focus is on "Cancel"; when the students are ready focus moves to "Student", unless the teacher moved it from "Cancel"
- **AND** in the second it shows "No students are assigned to this course yet." with the link "Go to the course", and focus is on "Cancel"
- **AND** in the third it shows the alert "The students could not be loaded." with "Try again", and focus is on "Cancel"
- **AND** pressing that "Try again" reads them again, with focus on "Cancel" while they load and then on "Student"

#### Scenario: web-homework/R2-S9 The homework list is loading, failed or gone
- **GIVEN** no homework kept, and Anna's homework request held, in a second run failing, and in a third run answering 404 because Anna is no longer assigned to the course
- **WHEN** the teacher chooses Anna
- **THEN** in the first two runs "Homework" keeps "New homework" chosen and usable, with its fields
- **AND** the first run shows "Loading…" under it, and the second the alert "The homework list could not be loaded." with "Try again", which reads the list again with focus moved to "Homework"
- **AND** in the third the students are read again, "Student" shows "Choose a student…" without Anna, "Homework" shows "New homework" and no "Try again" is left that can never succeed

#### Scenario: web-homework/R2-S10 Submitting without a student
- **GIVEN** the dialog with no student chosen
- **WHEN** the teacher presses "Add to homework"
- **THEN** "Choose a student." is shown under "Student", focus is on it and nothing is sent

#### Scenario: web-homework/R2-S11 A date that is not complete is not sent
- **GIVEN** the dialog with Anna chosen and "New homework", the due date half typed, and in a second run holding a year of five digits
- **WHEN** the teacher presses "Add to homework"
- **THEN** "Enter the full date or clear the field." is shown under "Due date (optional)", focus is on that field and nothing is sent

#### Scenario: web-homework/R2-S12 Options with the same label are told apart
- **GIVEN** two assigned students named "Anna Smith" with different emails and a third student "Boris Ivanov", and one student's two `new` homework with no title, both created on 2026-12-03 at different times, and two titled "Week 1"
- **WHEN** the teacher opens the dialog and chooses that student
- **THEN** the two students read "Anna Smith ({email})", each with its own email from `GET` of the teacher's students (as the assign dialog reads it), and "Boris Ivanov" has none
- **AND** each homework option of a repeated label adds its creation date and time in brackets, in the UI language, so no two options read the same, and an option with a label of its own adds nothing

#### Scenario: web-homework/R2-S13 Submit sends what the form shows while the lists are read again
- **GIVEN** the dialog reopened with Anna and "Week 1" kept, and the two list requests held, and in a second run failing
- **WHEN** the teacher presses "Add to homework", and in the first run the held lists then answer without "Week 1" before the `PUT` answers 409 `ITEM_IN_HOMEWORK`
- **THEN** in both runs "Student" and "Homework" show Anna and "Week 1", and the `PUT` requests go to her "Week 1"
- **AND** in the first run the form keeps showing "Week 1" until the submit has ended, and only then shows "New homework"
- **AND** in the second run the form and "Add to homework" stay, and the alert "The students could not be loaded." with its own "Try again" stands under "Student"; pressing that "Try again" reads the students again, with focus then on "Student"

### Requirement: R3 Errors, Russian, phones and keyboard
A refused or failed request SHALL keep the dialog open with its message and focus on the submit button, or on the first field with a field error. A closed lesson SHALL link to the student's page. A 404 SHALL re-read the items and students. A failed `PUT` SHALL stop the loop, list the added items and name the failed one. No answer (none, or 5xx) SHALL claim no outcome. Select mode and the dialog SHALL work in Russian, at 360 CSS px and by keyboard.

#### Scenario: web-homework/R3-S1 A refused item of a new homework is named
- **GIVEN** the dialog for a new homework with a title typed, and the `POST` answering 409 `ITEM_NOT_ANSWERABLE` with `errors[0].field` `itemIds[1]`, and in a second run 409 `ITEM_IN_HOMEWORK`
- **WHEN** the teacher presses "Add to homework"
- **THEN** an alert above the buttons reads "“{type}, {text}” cannot be added, so no homework was created." for the second item sent, then "There is nothing to answer in this item." (second run: "The item is already in another homework of this student that is not completed.")
- **AND** the dialog stays open, focus is on "Add to homework", and the student, typed values and ticked items are unchanged

#### Scenario: web-homework/R3-S2 A closed lesson links to the student's page
- **GIVEN** the dialog with "Anna Smith" chosen and two items ticked: for a new homework the `POST` answering 409 `LESSON_NOT_OPEN` with `errors[0].field` `itemIds[0]`, and in a second run for "Week 1" the first `PUT` answering 409 `LESSON_NOT_OPEN`
- **WHEN** the teacher presses "Add to homework"
- **THEN** the alert of the first run reads "“{type}, {text}” cannot be added, so no homework was created. The lesson is not open for this student.", and of the second "Added 0 of 2. “{type}, {text}” was not added. The lesson is not open for this student.", both naming the first item sent
- **AND** each holds the link "Go to Anna Smith's lessons" to `/teacher/courses/{courseId}/students/{studentId}`, and following it opens that page in the same tab

#### Scenario: web-homework/R3-S3 Limits, a locked homework, other refusals and a gone target
- **GIVEN** two items ticked and these runs: for a new homework the `POST` answering 409 `HOMEWORK_LIMIT_REACHED`, 409 `ITEM_TEACHER_ONLY` for `itemIds[0]`, and 404; for "Week 1" the first `PUT` answering 409 `HOMEWORK_ITEM_LIMIT_REACHED`, 409 `HOMEWORK_LOCKED`, and 404
- **WHEN** the teacher presses "Add to homework"
- **THEN** the `POST` alerts read in turn "This student already has 100 homework assignments that are not completed."; "“{type}, {text}” cannot be added, so no homework was created. This item cannot be added (ITEM_TEACHER_ONLY)."; and "The student, the homework or an item is no longer available. Check your choice."
- **AND** each `PUT` alert starts "Added 0 of 2. “{type}, {text}” was not added." and goes on in turn "A homework can hold no more than 50 items.", "This homework can no longer be changed. Choose another one." and "The student, the homework or an item is no longer available. Check your choice."
- **AND** in each the dialog stays open, focus is on "Add to homework", and the chosen options are unchanged where the lists still hold them

#### Scenario: web-homework/R3-S4 Field errors stand under their fields
- **GIVEN** the dialog for a new homework, and the `POST` answering 400 with `TOO_LONG` for `title` and `instruction`
- **WHEN** the teacher presses "Add to homework"
- **THEN** each of the two fields shows its field error, linked by `aria-describedby` with `aria-invalid="true"`, focus is on "Title (optional)" and the typed text is kept

#### Scenario: web-homework/R3-S5 A refusal part way through an existing homework
- **GIVEN** an existing homework chosen and three items ticked, the second `PUT` answering 409 `ITEM_IN_HOMEWORK`
- **WHEN** the teacher presses "Add to homework", and then presses it again after the cause is gone
- **THEN** after the first press no third `PUT` is sent, and the alert reads "Added 1 of 3. “{type}, {text}” was not added.", the reason, "Already added:" and the first item, with focus on "Add to homework" and all three still ticked
- **AND** the second press sends all three again in order, the first answers 200, and the result is that of R2-S5 with "Items: 3."

#### Scenario: web-homework/R3-S6 A PUT with no answer stops the loop and claims nothing
- **GIVEN** an existing homework chosen and three items ticked, the first `PUT` failing with no response, in a second run answering 500 and in a third the second `PUT` answering 502
- **WHEN** the teacher presses "Add to homework"
- **THEN** no further `PUT` is sent, the alert reads "Added 0 of 3. No answer came for “{type}, {text}”: it may have been added. Adding again is safe." (third run: "Added 1 of 3. …", with "Already added:" and the first item), and focus is on "Add to homework"

#### Scenario: web-homework/R3-S7 A new homework with no answer may exist
- **GIVEN** a new homework with a title typed, and the `POST` failing with no response, in a second run answering 500, in a third 504, and in a fourth with no response and the homework list request failing too
- **WHEN** the teacher presses "Add to homework"
- **THEN** the homework list is read again, "New homework" stays chosen with the typed values and focus is on "Add to homework"
- **AND** in the first three runs the alert says "No answer came from the server. The homework may have been created. Check the list above."
- **AND** in the fourth it says "No answer came from the server. The homework may have been created." with no words about the list

#### Scenario: web-homework/R3-S8 Another answered failure of a POST shows the usual message
- **GIVEN** a new homework, and the `POST` answering 403 `CSRF_INVALID`
- **WHEN** the teacher presses "Add to homework"
- **THEN** the alert shows the client's usual message for that answer, the dialog stays open with focus on "Add to homework" and the typed values kept

#### Scenario: web-homework/R3-S9 Leaving the page or the mode stops the requests
- **GIVEN** an existing homework, three items ticked and the first `PUT` held, in a second run the same where the browser's Forward would put `?item` in the address, and in a third run a new homework with its `POST` held
- **WHEN** in the first run the teacher leaves the page with the browser's Back, in the others presses Forward, and the held request then answers
- **THEN** no further `PUT` is sent, and no message or dialog appears on the page the teacher is on
- **AND** in the second and third runs the dialog is closed and the mode has ended, with that item shown

#### Scenario: web-homework/R3-S10 The flow reads in Russian
- **GIVEN** the UI language `ru`, a lesson with a theory item and a gap-fill item "Заполните пропуски", and the student "Анна Иванова"
- **WHEN** the teacher enters select mode, ticks the item, opens the dialog, submits without a student, and then adds it to a new homework
- **THEN** the texts read «Выбрать», «Выбрано: 1», «Добавить в домашнее задание», «Отменить выбор», «Нельзя добавить: здесь не нужно отвечать.», «Ученик», «Домашнее задание», «Новое задание», «Название (необязательно)», «Инструкция (необязательно)», «Срок сдачи (необязательно)», «Отмена», «Выберите ученика.» and «Добавлено в домашнее задание. Ученик: Анна Иванова. Элементов: 1.», and no UI text is English

#### Scenario: web-homework/R3-S11 The flow fits a 360 px screen
- **GIVEN** a viewport of 360 CSS px, a long lesson with long Russian item texts and a disabled item, in `en` and in `ru`
- **WHEN** the teacher enters select mode, scrolls to the end, presses "Add to homework" with none ticked, then ticks an item and opens the dialog
- **THEN** the page and the dialog have no horizontal scroll and no clipped label, the bar stays above the tab bar with its message, the last row and a focused checkbox are not hidden behind the bars (the reserve follows the bar's measured height, plus the tab bar's), and the dialog's buttons stand in a column with "Cancel" first

#### Scenario: web-homework/R3-S12 The flow works by keyboard
- **GIVEN** the lesson page at 80rem with a disabled item between two items that can be selected
- **WHEN** the teacher uses only the keyboard, from "Select" through ticking both, choosing a student and adding a new homework
- **THEN** in the mode the tab order is the tree, then the enabled checkboxes in outline order, then "Add to homework" and "Cancel selection", Space ticks, the dialog keeps focus inside it, and focus ends on "Select", never on the page body

#### Scenario: web-homework/R3-S13 A 404 reads the items and students again
- **GIVEN** two items ticked and a title typed: in a first run a new homework where one ticked item was deleted elsewhere; in a second "Week 1" where the student was unassigned elsewhere; in a third a new homework where both ticked items were deleted
- **WHEN** the teacher presses "Add to homework", the request answers 404, and in the first and third runs the teacher presses it again
- **THEN** after the 404 the lesson's items and the course's students are read again, and the alert of R3-S3 stays
- **AND** in the first run the deleted item's row is gone, the count is 1, the title is kept, and the second `POST` holds only the other item
- **AND** in the second run "Student" shows "Choose a student…", "Homework" "New homework", and the typed title is kept
- **AND** in the third run nothing is sent the second time and the dialog shows "Choose at least one item."

### Requirement: R11 The student's homework list

`/student/homework`, for students only, SHALL show the h1 "Homework" and list the homework of `GET /api/student/homework` in the order received: title, course title, status (icon and word) and due date; a row is not a link. A `new` or `returned` homework past its due date SHALL be marked overdue in words. It SHALL show loading, empty and load-error states and the logout-error banner (web-client R36-S11).

#### Scenario: web-homework/R11-S1 The homework is listed in the backend's order
- **GIVEN** a logged-in student and a backend that returns three homework with titles and course titles, in an order that is not alphabetical and not by due date
- **WHEN** the student activates the "Homework" link of the rail or tab bar
- **THEN** `/student/homework` shows the h1 "Homework", which takes focus (web-client R36-S9), and under it a list named "Your homework" with three rows in the order received, each with the homework title, the course title and one status
- **AND** exactly one `GET /api/student/homework` request is sent
- **AND** no row shows an item or answer count, and the page has no pager, search or action button

#### Scenario: web-homework/R11-S2 Each status has its icon and word
- **GIVEN** four homework with the statuses `new`, `on review`, `returned` and `completed`
- **WHEN** the list is shown
- **THEN** their rows show a badge "New" with the `todo` icon, "On review" with the `send` icon, "Returned" with the `todo` icon and "Completed" with the `right` icon
- **AND** the badges of the first three are neutral and that of "Completed" is success, and each icon is hidden from assistive technology

#### Scenario: web-homework/R11-S3 A homework without a title is called Untitled homework
- **GIVEN** a homework whose `title` is null
- **WHEN** the list is shown
- **THEN** its row shows "Untitled homework" as the title, with its course title and status as any other row

#### Scenario: web-homework/R11-S4 The due date is shown as a long date, and only when there is one
- **GIVEN** today is 2026-03-10, a `new` homework with the `dueDate` "2026-03-20" and a `new` homework whose `dueDate` is null
- **WHEN** the list is shown
- **THEN** the first row shows "Due March 20, 2026"
- **AND** the second row shows no due line, no overdue text and no placeholder

#### Scenario: web-homework/R11-S5 Overdue is said only while the student still has to act
- **GIVEN** today is 2026-03-21 and four homework with the `dueDate` "2026-03-20" and the statuses `new`, `returned`, `on review` and `completed`
- **WHEN** the list is shown
- **THEN** the `new` and `returned` rows show "Overdue: was due March 20, 2026" in place of the due line
- **AND** the `on review` and `completed` rows show "Due March 20, 2026" and no overdue text

#### Scenario: web-homework/R11-S6 The due day itself is not overdue
- **GIVEN** the browser's date is 2026-03-20 and a `new` and a `returned` homework have the `dueDate` "2026-03-20"
- **WHEN** the list is shown
- **THEN** both rows show "Due March 20, 2026" and no overdue text

#### Scenario: web-homework/R11-S7 A browser west of UTC sees the same calendar day
- **GIVEN** the browser's zone is "America/New_York", the clock is at 2026-03-21T02:00:00Z (March 20 there) and a `new` homework has the `dueDate` "2026-03-20"
- **WHEN** the list is shown
- **THEN** the row shows "Due March 20, 2026", not March 19, and no overdue text

#### Scenario: web-homework/R11-S8 A row is not a link
- **GIVEN** the list is shown with homework of every status
- **WHEN** the student clicks a row, and tabs through the page
- **THEN** the address does not change, no row holds a link or a button, and no row is a tab stop

#### Scenario: web-homework/R11-S9 A student with no homework sees a text
- **GIVEN** the backend returns `[]`
- **WHEN** the student opens `/student/homework`
- **THEN** the page shows "You have no homework yet. Your teacher gives it." under the h1, with no list and no button

#### Scenario: web-homework/R11-S10 The homework is loading
- **GIVEN** the homework response is held
- **WHEN** the student opens `/student/homework`
- **THEN** the h1 is shown with the loading text "Loading…" under it, with no list and no empty text

#### Scenario: web-homework/R11-S11 The homework fails to load and Try again works
- **GIVEN** the request fails with a server error
- **WHEN** the student opens `/student/homework` and presses "Try again"
- **THEN** before the press an alert "Your homework could not be loaded." and a separate secondary "Try again" button are shown under the h1, with no list
- **AND** while the retry is pending the alert and the button stay, the button keeps its label, is marked `aria-disabled="true"` (not natively disabled), a press sends no second request, and focus stays on it
- **AND** a successful retry shows the list or the empty text and, when the student has not moved focus meanwhile, moves focus to the h1
- **AND** a failed retry keeps the alert and the button, and, when the student has not moved focus meanwhile, focus is on "Try again"

#### Scenario: web-homework/R11-S12 A retry leaves focus where the student moved it
- **GIVEN** the request failed and the retried one is held, succeeding in one run and failing in a second
- **WHEN** the student presses "Try again", moves focus to the "Teachers" link of the rail or tab bar while the request runs, and the answer then arrives
- **THEN** focus stays on "Teachers"
- **AND** the first run shows the list and the second the load-error alert with "Try again"

#### Scenario: web-homework/R11-S13 An unusable response is a load error
- **GIVEN** the backend answers 200 with, in separate runs, a body that is not a list, and a list holding one well-formed homework and one malformed entry: a null entry, no usable id (a non-empty string or a number), a `courseTitle` that is not a string, a `title` that is neither a string nor null, a `dueDate` that is neither a real calendar date in `YYYY-MM-DD` nor null (among them "2026-13-01" and "2026-02-30"), or an unknown `status`
- **WHEN** the student opens `/student/homework`
- **THEN** the page shows the load-error alert and "Try again" of R11-S11, never the empty text and never a partial list

#### Scenario: web-homework/R11-S14 Only a student reaches the page, and a session end is handled
- **GIVEN** a logged-in admin, a logged-in teacher and a signed-out visitor, one at a time, and a student whose "Try again" gets 401
- **WHEN** each opens `/student/homework`, and the student presses "Try again"
- **THEN** the admin and the teacher go where the guard sends their role, the visitor goes to the login page, and no homework request is sent
- **AND** the student's 401 shows the login page with the translated "your session has ended" message (web-auth R6)

#### Scenario: web-homework/R11-S15 A failed Log out shows the banner on the page
- **GIVEN** the homework list is shown and the logout request fails
- **WHEN** the student chooses "Log out" in the Profile menu
- **THEN** the danger banner of web-client R36-S11 is shown under the h1, and focus is on the Profile button

### Requirement: R12 The homework list in Russian, on phones and by keyboard

The student's homework list SHALL take every UI text from i18n in `en` and `ru`, show titles and course titles as received, fit 360 and 320 CSS px with long text wrapped and never truncated, and be usable by keyboard. Below 64rem the student's bar SHALL show Home, Homework, Teachers and Profile with no "More" (web-client R47).

#### Scenario: web-homework/R12-S1 The list reads in Russian
- **GIVEN** the UI language is `ru`, today is 2026-03-21, homework of all four statuses, a `new` one due "2026-03-20" among them, a `completed` one due "2026-03-20", an untitled one, and a title and a course title in English
- **WHEN** the student opens `/student/homework`
- **THEN** the h1 is «Задания», the list is named «Ваши задания», and the statuses read «Новое», «На проверке», «Возвращено» and «Выполнено»
- **AND** the overdue row reads «Просрочено. Срок: 20 марта 2026 г.», the completed one «Срок: 20 марта 2026 г.» and the untitled one «Задание без названия»
- **AND** the titles and course titles are shown unchanged

#### Scenario: web-homework/R12-S2 The loading, empty and error states read in Russian
- **GIVEN** the UI language is `ru`, with the response held, then `[]`, and in a separate run a server error
- **WHEN** the student opens `/student/homework`
- **THEN** the page shows «Загрузка…», then «Заданий пока нет. Их даёт учитель.»
- **AND** the failed run shows «Не удалось загрузить задания.» and «Повторить попытку»

#### Scenario: web-homework/R12-S3 Long text fits a phone screen
- **GIVEN** a homework whose title and course title are each 200 characters without spaces, and two ordinary ones, one of them overdue
- **WHEN** `/student/homework` is shown 360 and 320 CSS px wide in English and Russian
- **THEN** the title and the course title wrap inside their row, nothing is truncated or clipped, the status badge stays at the right of the row and whole, the rows form a full-width band with dividers, and the page has no horizontal scroll

#### Scenario: web-homework/R12-S4 The student's tab bar has four columns and no More
- **GIVEN** a logged-in student on `/student/homework` at 360 and 320 CSS px in English and Russian
- **WHEN** the bar is rendered
- **THEN** it shows "Home", "Homework", "Teachers" and "Profile" (ru «Главная», «Задания», «Учителя», «Профиль») in four equal columns on one row, each label whole, with "Homework" current and no "More"

#### Scenario: web-homework/R12-S5 The page works by keyboard
- **GIVEN** a logged-in student below 64rem, with the list shown in one run and the load error in a second
- **WHEN** the student moves through the page with Tab from the h1, and in the second run presses Enter or Space on "Try again"
- **THEN** with the list shown focus goes straight to "Home", "Homework", "Teachers" and "Profile", with no stop on a row
- **AND** with the load error "Try again" is reached before those four, has a visible focus outline and both keys retry the request
- **AND** the "Homework" link, reached with Tab and activated with Enter from `/student`, opens the page and focuses its h1
