# web-homework Specification

## Purpose
Homework in the web client, in English and Russian, on desktop and phones, and by keyboard.

## Requirements

### Requirement: R1 The teacher selects items of a lesson
The loaded lesson page SHALL offer a quiet "Select", without an icon, after "Preview" in the outline head. It SHALL start select mode, after "Discard changes?" when work is unsaved: the editor closes and the head, part and add actions are not shown. Item rows SHALL get checkboxes, disabled with a reason for display-only types and hidden items (web-content-items R23). A bar SHALL show the ticked count, "Add to homework" and "Cancel selection". Back or Forward to `?item` SHALL end the mode.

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
- **AND** every part's "Delete", "Rename", "Up" and "Down", every "Add item" and "Add part" are not rendered, and the head's "Rename", "Preview", "Select", "Import from a file" (web-import R1) and "Start live lesson" (web-live-lesson R1) are not shown: not visible, not focusable and not in the accessibility tree, while the part names, their item counts and the lesson tree stay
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
- **GIVEN** a lesson holding items of the types theory, image, audio, video, link, embed and wordlist, and a voice-recording item, a photo-answer item, a gap-fill item and an item of a type the client does not know
- **WHEN** the teacher enters select mode
- **THEN** the checkboxes of the first seven are natively disabled and not tab stops, each row shows "Cannot be added: there is nothing to answer." linked to its checkbox by `aria-describedby`, only the box is dimmed, and pressing the row ticks nothing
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
- **GIVEN** the UI language `ru`, where the five head controls may stand on several lines, and `en`, at 80rem and at 360 CSS px, with the parts request held, and in a second run failed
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
- **GIVEN** two items ticked and these runs: for a new homework the `POST` answering 409 `HOMEWORK_LIMIT_REACHED`, 409 `ITEM_TEACHER_ONLY` for `itemIds[0]`, 409 `UNKNOWN_CODE` for `itemIds[0]`, and 404; for "Week 1" the first `PUT` answering 409 `HOMEWORK_ITEM_LIMIT_REACHED`, 409 `HOMEWORK_LOCKED`, and 404
- **WHEN** the teacher presses "Add to homework"
- **THEN** the `POST` alerts read in turn "This student already has 100 homework assignments that are not completed."; "“{type}, {text}” cannot be added, so no homework was created. The item is hidden from students. Show it, or the part it is in, to students first."; "“{type}, {text}” cannot be added, so no homework was created. This item cannot be added (UNKNOWN_CODE)."; and "The student, the homework or an item is no longer available. Check your choice."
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
- **GIVEN** the UI language `ru`, a lesson with a theory item and a gap-fill item "Заполните пропуски", and the student "Анна Иванова", with the first `POST` answering 409 `ITEM_TEACHER_ONLY` for `itemIds[0]` and the next one 201
- **WHEN** the teacher enters select mode, ticks the item, opens the dialog, submits without a student, and then adds it to a new homework, pressing again after the refusal
- **THEN** the texts read «Выбрать», «Выбрано: 1», «Добавить в домашнее задание», «Отменить выбор», «Нельзя добавить: здесь не нужно отвечать.», «Ученик», «Домашнее задание», «Новое задание», «Название (необязательно)», «Инструкция (необязательно)», «Срок сдачи (необязательно)», «Отмена», «Выберите ученика.» and «Добавлено в домашнее задание. Ученик: Анна Иванова. Элементов: 1.», and no UI text is English
- **AND** the alert of the refused `POST` reads «Элемент «{type}, {text}» нельзя добавить, поэтому задание не создано. Элемент скрыт от учеников. Сначала откройте ученикам сам элемент или часть, в которой он находится.»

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

### Requirement: R4 The teacher's list of a student's homework
The lessons page (web-course-students R3), while its table shows, SHALL hold the link "Homework" to `/teacher/courses/{courseId}/students/{studentId}/homework`. That page, for teachers, SHALL list the `GET` of that path under `/api` in the order received: title, due date, status and item count; a `new` row has "Edit" and "Delete" (R5), another says why not. Each title links to that homework's page (R7). A name in the link state SHALL be used only when written for the signed-in user.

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
- **GIVEN** the list of "Anna Smith" in a course with target language "en", with homework of every status, among them an untitled one and two titled "Week 1"
- **WHEN** the teacher clicks a row outside its title, tabs through the table, and follows a title link
- **THEN** the click changes nothing, no row is a tab stop, and each row has one link, its title, named by the label of R4-S6, then "Edit" and "Delete" where the row has them; `lang="en"` is on the teacher's own title only
- **AND** the link leads to `/teacher/courses/c1/students/s1/homework/{homeworkId}` in the same tab, with the router state `{studentName: "Anna Smith", userId}`, `userId` being the signed-in teacher's id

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
- **AND** in a fourth run, where after the `PATCH` 404 the `GET` answers 200 with every item the teacher keeps, the dialog stays with the typed text, shows the client's usual message and focus is on "Save"
- **AND** in a further run where that `GET` answers 200 without an item the teacher keeps, nothing more is sent and the dialog stays with the typed text, showing the items as read with none marked, the alert "An item is no longer in this homework. The items have been updated." and focus on "Save"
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
- **AND** in a fifth such run, with A, B and C and A marked, the `DELETE` of A answers 404 and the `GET` returns A and B without C: nothing more is sent, the dialog shows A and B with none marked, the alert "An item is no longer in this homework. The items have been updated." and focus on "Save"
- **AND** when that `GET` holds A and every item the teacher keeps, the dialog shows the client's usual message instead, with focus on "Save"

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
- **WHEN** the teacher tabs from the top, presses Enter or Space on "Edit" and "Delete", and presses Enter on a title link
- **THEN** the order is the rail, the back link and then, per row, the title link and, on a `new` row, "Edit" and "Delete"; below 64rem the back button, the rows, then the tab bar; the locked row's only stop is its title link
- **AND** each stop shows the `:focus-visible` outline, both keys open the dialog, and Enter on a title link opens that homework's page (R7)

#### Scenario: web-homework/R6-S5 The dialogs work by keyboard
- **GIVEN** the edit dialog of a homework with two items, and in a second run the delete dialog
- **WHEN** the teacher uses only the keyboard: tabs through, marks an item, saves; and in the second run confirms the delete
- **THEN** the edit order is the close button, title, instruction, due date (with the browser's own stops inside it), each item's "Remove" or "Undo", "Cancel", "Save"; the delete order is the close button, "Keep homework", "Delete homework"
- **AND** focus does not leave the open dialog by Tab and ends on the targets of R5-S5 and R5-S21, never on `<body>`

### Requirement: R7 The teacher reads a homework with the student's answers
The page `/teacher/courses/{courseId}/students/{studentId}/homework/{homeworkId}`, for teachers, SHALL show that homework as its `GET` returns it: a head, the instruction and the items in order, each with the student's answer or "Not answered". Answered items SHALL have the verdict and comment controls of web-course-students R7 and R8, writing to the item's `lessonId` with the answer's `submittedAt` in any status. A name in the link state SHALL be used only when written for the signed-in user.

#### Scenario: web-homework/R7-S1 The page opens from the list with its head and items
- **GIVEN** the course "English B1" (target "en"), the student "Anna Smith", today 2026-03-21, and her `returned` homework "Week 1" with the due date "2026-03-20", the instruction "Do both", the overall comment "Fix two" dated 2026-03-18 and two items, "Fill the gaps" then "Say hi", of the lesson "Greetings", UI language `en`, 64rem and wider
- **WHEN** the teacher follows the link "Week 1" on the homework list
- **THEN** the address is `/teacher/courses/c1/students/s1/homework/{homeworkId}`, the one `h1` reads "Week 1" and has focus, the rail item "Courses" is current, and one homework `GET` and one course `GET` are sent, with no course students and no lesson answers request
- **AND** above the `h1` the link "Back: Homework" stands; under it the head shows "Student: Anna Smith", "English B1", "Overdue: was due March 20, 2026", the badge "Returned", the note of R8-S1, "Overall comment from March 18, 2026" with "Fix two", and "Do both"
- **AND** the items follow as `h2` "1. Fill the gaps" and "2. Say hi", each with the muted line "Lesson: Greetings"

#### Scenario: web-homework/R7-S2 Each answered item shows the answer as it was answered
- **GIVEN** a homework of answered voice-recording, photo-answer, free-text and gap-fill items, the gap-fill item edited after it was answered, one entry with `attempts` 2 of `maxAttempts` 3
- **WHEN** the page is shown
- **THEN** each item shows its result line, the attempts line where the entry has both numbers, and the answer as on the results page (web-course-students R6, R15): the player, the thumbnails, the text and the result per gap
- **AND** the heading of the edited item is the answered snapshot's title, else its type's catalogue name, with the item's number
- **AND** every address of the student's audio and photos on the page starts with `/api/media/`

#### Scenario: web-homework/R7-S3 Unanswered, hidden, unknown, failing and untitled items
- **GIVEN** an `on review` homework with an unanswered item, an unanswered hidden item, an answered item whose entry has `teacherOnly` true, two answered items of one type with no title, an answered item of a type the client does not know, and (with a stub registry) an answered item whose `AnswerResult` throws
- **WHEN** the page is shown
- **THEN** each unanswered item shows "Not answered" in place of a result and an answer, with no verdict or comment control, and keeps "Done" and "Send back"; the unanswered hidden one shows no hidden marker
- **AND** the `teacherOnly` item shows the badge "Hidden from students" and keeps its controls
- **AND** the untitled items take the type's catalogue name after their own numbers, and the unknown type "Other item"
- **AND** the unknown and the throwing items show the heading, the result line and the controls with no answer content and no alert, and the other items are unchanged

#### Scenario: web-homework/R7-S4 Homework with no title, date, instruction or comment
- **GIVEN** a homework with `title`, `dueDate`, `instruction` and `reviewComment` null, created on 2026-12-03, and in further runs homework of each status due yesterday
- **WHEN** the page is shown
- **THEN** the `h1` reads "Homework of December 3, 2026" and the head has no due line, no overall comment and no instruction
- **AND** "Overdue: was due …" shows only for `new` and `returned`; `on review` and `completed` show "Due …"
- **AND** an overall comment that is not null shows in every status

#### Scenario: web-homework/R7-S5 The content language comes from the course
- **GIVEN** a homework of the course "Литература 9 класс" (instruction "ru", no target) with an instruction and answered items, the UI language `en`; in a second run the course "English B1" (target "en") with the UI language `ru`; in a third the course read fails with 500
- **WHEN** the page is shown
- **THEN** the instruction and the sent and right answers carry `lang="ru"` in the first run and `lang="en"` in the second
- **AND** the `h1` title, the item titles and the lesson titles the teacher wrote carry that `lang` too; fallback names, item numbers, labels and accessible names carry none
- **AND** in the third run the page is shown with no course name, no `lang` of its own and no error

#### Scenario: web-homework/R7-S6 Loading, a pasted address and another user's link state
- **GIVEN** the homework request held: in one run the page is opened by a pasted address, in a second with a history state written for another user that holds `studentName` "Boris"
- **WHEN** the page loads and the answer then arrives
- **THEN** while held the `h1` reads "Homework" with the back link and "Loading…", and no item and no closing block
- **AND** once shown, the head names no student in either run, "Boris" is nowhere, no course students request is sent and no focus moves

#### Scenario: web-homework/R7-S7 A failed or unusable response is a load error
- **GIVEN** the homework request fails with status 500; in other runs it answers 200 with a body that is not a homework: no usable id, an unknown `status`, `items` not a list, or one item with no usable `itemId` or `lessonId`, a `lessonTitle` or `type` that is not a string, a `title` neither a string nor null, an unknown `state`, an `answer` neither null nor an object, an `instruction` or `reviewComment` neither a string nor null, a `dueDate` neither a real `YYYY-MM-DD` date nor null, or a `createdAt` that is not a string
- **WHEN** the teacher opens the page and presses "Try again"
- **THEN** before the press an alert "The homework could not be loaded." and "Try again" are shown, with no partial homework
- **AND** while the retry is pending the button is `aria-disabled`, keeps focus and sends no second request; after a success focus is on the `h1` and after a failure on "Try again", only when the teacher has not moved focus meanwhile

#### Scenario: web-homework/R7-S8 The homework is not found
- **GIVEN** the homework request answers 404 `NOT_FOUND`, in one run on the first load from the list and in a second on a re-read after a write
- **WHEN** the answer arrives
- **THEN** the `h1` reads "Homework", one alert reads "This homework is not available. It may have been deleted, or the student unassigned." and the link "Go to homework" leads to `/teacher/courses/c1/students/s1/homework`
- **AND** no item, no closing block, no dialog and no student's name in the body is shown, and focus is on the `h1`
- **AND** leaving it asks nothing and no `beforeunload` is prevented, also when a comment was unsaved before the answer

#### Scenario: web-homework/R7-S9 Only a teacher gets the page
- **GIVEN** a signed-in admin, a signed-in student and a signed-out visitor, one at a time, and a teacher whose homework request answers 401
- **WHEN** each opens the page's address
- **THEN** the admin is sent to `/admin`, the student to `/student` and the visitor to the login page, with no homework request
- **AND** the teacher's 401 runs the session-ended flow of web-auth R6

#### Scenario: web-homework/R7-S10 The way back to the list
- **GIVEN** the page reached from the list, at 64rem and wider and in a second run below 64rem
- **WHEN** the teacher activates the way back
- **THEN** in the first run it is the link "Back: Homework", and in the second the title bar's back button with the parent line "Homework" and no back link in the body
- **AND** both lead to the student's homework list, pass `{studentName, userId}`, so that its `h1` reads "Homework for Anna Smith", and focus that `h1`

#### Scenario: web-homework/R7-S11 Verdict and comment write to the item's lesson in every status
- **GIVEN** homework of each of the four statuses whose items come from the lessons `l1` and `l2`, with an `unchecked` answer, a checked one and an auto-checked one
- **WHEN** the teacher marks, takes back a verdict, and saves and removes a comment on an item of `l2`
- **THEN** the controls are those of web-course-students R7 and R8, named with the item's numbered heading, in every status
- **AND** each write goes to `.../lessons/l2/items/{itemId}/answer/verdict` or `/comment`, the two `PUT` with the entry's `submittedAt` unchanged
- **AND** after its 204 the homework is read again, no "Loading…" is shown and "Saved." appears, with pending, failure and focus as in web-course-students R7 and R8

#### Scenario: web-homework/R7-S12 The student sent a new answer
- **GIVEN** an open comment editor with typed text, a `PUT` answered 409 `ANSWER_CHANGED`, and a homework read giving a new answer and `submittedAt`
- **WHEN** the teacher presses "Save", and after the read presses it again
- **THEN** the homework is read again, the item shows the new answer under the alert "The student sent a new answer", the editor keeps its text and focus stays on "Save"
- **AND** the second `PUT` carries the new `submittedAt` and the same text; nothing was sent without a press

#### Scenario: web-homework/R7-S13 A draft survives a re-read and a restarted answer is announced
- **GIVEN** typed comments on items B and C, and a re-read after a write on item A that in one run changes nothing else, in a second brings `answer` null for B while focus is in B's comment editor, in a third does so while focus is on B's "Done", and also brings it for an item D with no draft and no focus
- **WHEN** the re-read is applied
- **THEN** in the first run both editors keep their text under their own headings
- **AND** in the second B shows "Not answered", the page alert reads "This answer no longer exists. The list has been updated.", focus is on the `h1`, and C keeps its text
- **AND** the third shows the same alert and B "Not answered", and focus stays on B's "Done"
- **AND** D shows "Not answered", and on its own would give no alert and no focus move

#### Scenario: web-homework/R7-S14 A verdict or comment that finds nothing or cannot be read back
- **GIVEN** a verdict `PUT` answered 404 and a re-read that in one run answers 404, in a second lacks the item or brings `answer` null, and in a third still holds the answer; and in a fourth run a comment `PUT` answered 204 and a re-read that fails with 500, then succeeds
- **WHEN** the teacher makes the write, and in the fourth run presses "Try again"
- **THEN** the first run shows the state of R7-S8, the second the page alert "This answer no longer exists. The list has been updated." with focus on the `h1`, and the third "Something went wrong. Please try again." in the item
- **AND** the fourth shows "Your change is saved, but the answers could not be reloaded." with "Try again", which only reads, and then the saved comment

#### Scenario: web-homework/R7-S15 Leaving with an unsaved item comment asks first
- **GIVEN** an open comment editor with changed text
- **WHEN** the teacher presses the back link, the title bar's back button or a rail link, choosing "Keep editing" first and "Discard changes" then, and in a second run reloads the page
- **THEN** each asks "Discard changes?" with "The unsaved comment will be lost.": the first choice keeps the page and the text, the second leaves
- **AND** the reload gets the browser's prompt

### Requirement: R8 The teacher marks the items
While `on review`, each item SHALL have "Done" and "Send back", which set its state to `done` or `redo` with `PUT .../items/{itemId}/state` and then show what the homework read returns. The state SHALL show as icon and word in `on review`, `returned` and `completed`, not in `new`. Items SHALL be independent, one state request each; a refused or failed request SHALL say so. Both buttons SHALL ignore presses while a sent or refused return or completion is not read back.

#### Scenario: web-homework/R8-S1 States, buttons and the note follow the status
- **GIVEN** homework of each of the four statuses with items in the states `todo`, `done` and `redo`
- **WHEN** the page is shown
- **THEN** in `on review`, `returned` and `completed` the badges read "Not marked" (neutral, `todo` icon), "Done" (success, `right` icon) and "Sent back" (neutral, `todo` icon), and `new` shows none
- **AND** only `on review` has "Done" and "Send back" (secondary, after the answer and its controls, named "Done: 1. {title}" and "Send back: 1. {title}", with no `aria-pressed`) and the closing block of R9
- **AND** `new` shows the note "The student has not sent this homework yet.", `returned` "Sent back to the student. You can mark items again after they send it.", `completed` "Completed. These are the student's current answers; they can differ from the ones you reviewed.", and `on review` none

#### Scenario: web-homework/R8-S2 Marking an item, while pending and after
- **GIVEN** an `on review` homework, the state `PUT` and the re-read held, and in a second run a page alert of R9-S8 at the top
- **WHEN** the teacher presses "Done" of item 1, presses it and "Send back" of item 1 again, and the `PUT` then answers 204
- **THEN** one `PUT .../homework/{homeworkId}/items/{itemId}/state` with `{"state": "done"}` is sent; while pending both state buttons of item 1 keep their words, are `aria-disabled` and not natively disabled, the pressed one keeps focus and a `role="status"` line reads "Saving…"
- **AND** the item stays pending until the re-read ends; then its badge reads "Done", the status "Saved.", focus is still on "Done", and no "Loading…" was shown
- **AND** in the second run the press removes the page alert

#### Scenario: web-homework/R8-S3 A state is changed and sent again
- **GIVEN** an item with the state `done`
- **WHEN** the teacher presses "Done", waits, and presses "Send back"
- **THEN** a `PUT` with `done` and then one with `redo` are sent, with no dialog, and the badge then reads "Sent back"
- **AND** no control sends `todo`

#### Scenario: web-homework/R8-S4 Items are independent and the newest read wins
- **GIVEN** two items A and B with typed text in B's comment editor, and the re-reads held
- **WHEN** the teacher marks A, its `PUT` answers 204, marks B, its `PUT` answers 204, and the two reads answer in one run newest first and in a second oldest first
- **THEN** both items stay pending until the newer read answers, then both show their new states, and the older answer never replaces the newer one
- **AND** B's typed text is kept

#### Scenario: web-homework/R8-S5 The homework is no longer on review
- **GIVEN** a `PUT` answered 409 `HOMEWORK_NOT_ON_REVIEW` and a re-read giving the status `returned`
- **WHEN** the teacher presses "Done"
- **THEN** the homework is read again and that item shows the alert "This homework is no longer on review."
- **AND** the state buttons and the closing block are gone, and focus is on that item's `h2`, unless the teacher moved it meanwhile

#### Scenario: web-homework/R8-S6 A state write that finds nothing
- **GIVEN** a `PUT` answered 404, and a re-read that in one run answers 404, in a second lacks that item and in a third still holds it
- **WHEN** the teacher presses "Send back"
- **THEN** the first run shows the state of R7-S8
- **AND** the second shows the page alert "This item is no longer in this homework. The page has been updated.", no such item, and focus on the `h1`, unless the teacher moved it meanwhile
- **AND** the third shows "Something went wrong. Please try again." as an alert under that item's buttons, and no page alert

#### Scenario: web-homework/R8-S7 The homework cannot be read back
- **GIVEN** a re-read that fails with 500 and then succeeds, after a `PUT` answered 204 in one run, 409 `HOMEWORK_NOT_ON_REVIEW` in a second and 404 in a third; and in a fourth run a later verdict write on another item whose re-read succeeds
- **WHEN** the teacher presses "Done" and then "Try again", and in the fourth run makes the verdict write instead
- **THEN** the first run shows "Your change is saved, but the homework could not be reloaded." with "Try again", the second the alert of R8-S5 with "The homework could not be reloaded." and "Try again", the third "The homework could not be reloaded." with "Try again" and nowhere the word "saved"
- **AND** "Try again" is named "Try again: mark of " plus the item's numbered heading, and while the alert stands the closing button whose condition is met is `aria-disabled` and ignores presses, and the other stays natively disabled with its reason (R9-S1)
- **AND** every item stays shown, "Try again" sends no write, is `aria-disabled` and keeps focus while pending, and after its success the read homework is shown and focus never falls on `<body>`
- **AND** in the fourth run the newer read ends the alert and shows the read homework with no press of "Try again"

#### Scenario: web-homework/R8-S8 A refused or failed state write
- **GIVEN** runs in which the `PUT` answers 403, 500 or gets no response
- **WHEN** the teacher presses "Done"
- **THEN** an alert under that item's buttons reads "Something went wrong. Please try again.", the badge is unchanged, no re-read is sent and focus stays on "Done"
- **AND** the next press removes the alert

#### Scenario: web-homework/R8-S9 The session ends or the teacher leaves during a state write
- **GIVEN** in separate runs the state `PUT` and the re-read after it answering 401, and in a further run the `PUT` held and the teacher leaving with the browser's Back
- **WHEN** the answer arrives
- **THEN** the 401 runs the session-ended flow of web-auth R6 with no item alert
- **AND** in the further run no status, alert or focus move happens on the page the teacher is on

#### Scenario: web-homework/R8-S10 A re-read takes away the focused control
- **GIVEN** an `on review` homework with one item not `done`, an unanswered item B and an `unchecked` answer, and the re-reads held
- **WHEN** in one run the teacher presses "Done" of that last open item and tabs to "Send back to the student" during "Saving…", and in further runs a verdict re-read brings the status `returned` while focus is on B's "Done", on "Send back to the student", or on the back link; each re-read is then applied
- **THEN** where the read removes or natively disables the focused control, focus goes to B's `h2` from B's "Done" and to the `h1` from the closing block
- **AND** focus on the back link stays, and in no run does focus fall on `<body>`

### Requirement: R9 The teacher returns or completes a homework
An `on review` homework SHALL have after its items "Send back to the student", for an item not `done`, and "Complete", for all `done`. Each SHALL ask in a dialog with an optional comment, then `POST .../return` or `.../complete`, with `comment` only when not blank. Both SHALL ignore presses while an item-state change is pending or not read back. The dialog SHALL stay locked until request and re-read end. A refusal SHALL show on the page and keep the comment. No answer SHALL claim no success.

#### Scenario: web-homework/R9-S1 The closing block says what is missing
- **GIVEN** an `on review` homework of three items: in one run one is `done`, in a second all are, and in a third all but a hidden one
- **WHEN** the page is shown
- **THEN** after the last item stand "Items done: 1 of 3" (second run "3 of 3", third "2 of 3") and the secondary "Send back to the student" before the primary "Complete"
- **AND** in the first and third runs "Complete" is natively disabled with "To complete, mark every item done." linked by `aria-describedby`; in the second "Send back to the student" is, with "To send back, at least one item must not be done."

#### Scenario: web-homework/R9-S2 The return dialog
- **GIVEN** an `on review` homework with two items not `done`; in a second run it also has an earlier overall comment and a changed, unsaved item comment
- **WHEN** the teacher presses "Send back to the student"
- **THEN** a dialog "Send the homework back?" reads "Items to redo: 2. The student can change those answers and send the homework again.", has the field "Comment for the student (optional)" with no `maxlength` and the counter "0 of 2,000", and "Keep reviewing" before "Send back to the student"; focus is in the field and nothing is sent
- **AND** only in the second run it also reads "Your earlier overall comment is removed unless you write a new one." and "Some item comments are not saved. The student will not see them."

#### Scenario: web-homework/R9-S3 The complete dialog
- **GIVEN** an `on review` homework with every item `done`, and in a second run also an earlier overall comment and an unsaved item comment
- **WHEN** the teacher presses "Complete"
- **THEN** a dialog "Complete the homework?" reads "The student can no longer send this homework. This cannot be undone.", with the same field and counter, "Keep reviewing" before the primary, not danger, "Complete", and focus in the field
- **AND** only in the second run it also shows the two lines of R9-S2

#### Scenario: web-homework/R9-S4 Sending, and what the page shows after
- **GIVEN** the return dialog, and in a second run the complete dialog; further runs with the field empty, holding only spaces, and holding two lines with a leading space
- **WHEN** the teacher presses the confirm button and the 204 and the re-read arrive
- **THEN** one `POST .../return` (second run `.../complete`) is sent, with no `comment` for the empty and blank field and otherwise `comment` exactly as typed
- **AND** the dialog closes, the status "Homework sent back to the student." (second "Homework completed.") stands at the top, the badge, note and overall comment are as read, no state button or closing block is left, and focus is on the `h1`
- **AND** the sent comment is dropped: leaving asks nothing about it, and if a later read shows the homework `on review` again the dialog's field is empty
- **AND** a changed item comment that was not saved is still in its editor

#### Scenario: web-homework/R9-S5 While sending, the dialog is locked
- **GIVEN** a confirm dialog and the `POST` held, then answering 204 (in a second run 502) with the re-read held
- **WHEN** the teacher presses the confirm button twice, presses Escape and tries the close button, and meanwhile a verdict re-read begun earlier brings the status `returned`
- **THEN** the button reads "Sending back…" (complete: "Completing…") with `aria-busy="true"` and keeps its width, the field, "Keep reviewing" and the close button are disabled, the dialog stays open and one request has been sent
- **AND** it is the same while the re-read is held, with no status line yet; the dialog then closes (R9-S4) or stays (R9-S9) as that re-read says

#### Scenario: web-homework/R9-S6 The backend refuses the comment
- **GIVEN** the `POST` answered 400 `VALIDATION_FAILED` at `comment` with `TOO_LONG`, in a second run `INVALID_FORMAT`
- **WHEN** the teacher confirms with a comment of 2001 UTF-16 units (second run: a refused character)
- **THEN** the text is sent as typed, and under the field stands "Use at most 2,000 characters." or "This value is not valid. Check it."; the field is `aria-invalid="true"`, described by it and focused
- **AND** the dialog stays with the text, the counter shows its length ("2,001 of 2,000"), and nothing is read again

#### Scenario: web-homework/R9-S7 Closing the dialog keeps the typed comment
- **GIVEN** a confirm dialog with typed text
- **WHEN** the teacher presses "Keep reviewing", in other runs Escape or the close button, opens a closing dialog again, and then tries to leave the page or reload
- **THEN** nothing is sent, no question is asked on closing, focus returns to the button that opened the dialog, and the reopened dialog, of either kind, holds the text
- **AND** leaving inside the app asks "Discard changes?" and a reload gets the browser's prompt

#### Scenario: web-homework/R9-S8 Each refusal closes the dialog and shows on the page
- **GIVEN** a confirm dialog with typed text and the `POST` answering 409 `HOMEWORK_NOT_ON_REVIEW`, `HOMEWORK_ITEMS_ALL_DONE` (return) or `HOMEWORK_ITEMS_OPEN` (complete)
- **WHEN** the teacher confirms
- **THEN** the homework is read again, then the dialog closes, focus is on the `h1` and an alert at the top reads "This homework is no longer on review.", "Every item is done, so the homework cannot be sent back." or "Some items are not done, so the homework cannot be completed."
- **AND** after the last two, the other closing dialog, opened next, holds the typed text, and the press that opens it removes the alert
- **AND** when the teacher instead marks an item, the alert goes; a later successful return or completion shows only its status, and the same refusal met again is shown and announced again
- **AND** after the first, leaving asks nothing about the typed text, and if a later read shows the homework `on review` again, a closing dialog holds it

#### Scenario: web-homework/R9-S9 No answer to a return or completion
- **GIVEN** the `POST` getting no response, or answering 502, and a re-read that in one run gives the target status (`returned`, or `completed`), in a second still `on review`, in a third fails and in a fourth gives any other status
- **WHEN** the teacher confirms
- **THEN** the first run ends as the success of R9-S4
- **AND** the second keeps the dialog and text with "The homework could not be sent back. Try again." (complete: "The homework could not be completed. Try again."), focus on the confirm button
- **AND** the third keeps them with "No answer came from the server. The homework may have been sent back. Trying again is safe." (complete: "… may have been completed. …"), focus on the confirm button; no success is claimed
- **AND** the fourth ends as the `HOMEWORK_NOT_ON_REVIEW` refusal of R9-S8

#### Scenario: web-homework/R9-S10 Another failure stays in the dialog
- **GIVEN** the `POST` answering 403
- **WHEN** the teacher confirms
- **THEN** the dialog stays with the text and the client's usual message for that answer as an alert, focus is on the confirm button and nothing is read again

#### Scenario: web-homework/R9-S11 A return or completion answered 404
- **GIVEN** the `POST` answering 404, and the homework read answering 404 in one run, 200 with the status `on review` in a second and 500 in a third
- **WHEN** the teacher confirms
- **THEN** in the first run the dialog closes and the page shows the state of R7-S8 with focus on the `h1`
- **AND** the second keeps the dialog and typed text with the client's usual message, as in R9-S10
- **AND** the third closes the dialog and goes on as R9-S17, with "The homework could not be reloaded." and no refusal text, and never says the homework was sent back or completed

#### Scenario: web-homework/R9-S12 Sent, but the homework cannot be read back
- **GIVEN** the `POST` answering 204 and the re-read failing with 500, then succeeding; in a second run the successful read is that of a verdict write on an item
- **WHEN** the teacher confirms, and then presses "Try again" (second run: marks an answer)
- **THEN** the dialog closes, focus returns to the button that opened it, and the closing block shows "Your change is saved, but the homework could not be reloaded." with "Try again", named "Try again: homework"
- **AND** until a read succeeds the item state buttons are `aria-disabled`, not natively disabled, and ignore presses; the closing button whose condition is met is `aria-disabled` and ignores presses, and the other stays natively disabled with its reason (R9-S1); verdict and comment controls work
- **AND** "Try again" sends no `POST`; after it the alert is gone, the status line of R9-S4 and the new status are shown, with focus on the `h1`
- **AND** in the second run the newer read ends the alert and shows that status line, and focus moves to the `h1` only if the read removes the focused control

#### Scenario: web-homework/R9-S13 The session ends on return or completion
- **GIVEN** in separate runs the `POST` and the re-read after its 204 answering 401
- **WHEN** the teacher confirms
- **THEN** each runs the session-ended flow of web-auth R6

#### Scenario: web-homework/R9-S14 A pending state write holds the closing buttons
- **GIVEN** an `on review` homework with a state `PUT` held and then its re-read held; in a second run a verdict `PUT` and a comment `PUT` held; in a third a state `PUT` answered 204 with a re-read that fails, then succeeds on "Try again"
- **WHEN** the teacher presses the enabled closing button
- **THEN** in the first run, through the write and its re-read, the closing button whose condition is met is `aria-disabled` and ignores presses, and the other stays natively disabled with its reason (R9-S1); the press opens no dialog and sends nothing
- **AND** in the second the dialog opens
- **AND** in the third the two buttons stay so while the reload alert stands, and after the successful retry the press opens the dialog

#### Scenario: web-homework/R9-S15 Leaving while a return is pending
- **GIVEN** a confirm dialog with the `POST` held
- **WHEN** the teacher leaves with the browser's Back and the request then answers
- **THEN** no dialog, status, alert or focus move happens on the page the teacher is on

#### Scenario: web-homework/R9-S16 A review from return to completion, end to end
- **GIVEN** (Playwright against the real backend, `desktop-chromium`) a student who sent a homework with a written answer and a voice recording
- **WHEN** the teacher marks one item "Done" and one "Send back" and returns it with a comment, the student sends it again, and the teacher marks both "Done" and completes it
- **THEN** the student sees "Returned" with the comment and then "Completed"
- **AND** the recording is played from `GET /api/media/{id}` with the teacher's session

#### Scenario: web-homework/R9-S17 A refusal that cannot be read back
- **GIVEN** a confirm dialog with typed text, the `POST` answering each 409 refusal of R9-S8, and a re-read that fails with 500, then succeeds
- **WHEN** the teacher confirms, and then presses "Try again"
- **THEN** the dialog closes, focus is on the `h1`, and at the top stand the refusal's alert of R9-S8 and "The homework could not be reloaded." with "Try again"
- **AND** until a read succeeds the item state buttons are `aria-disabled` and ignore presses; the closing button whose condition is met is `aria-disabled` and ignores presses, and the other stays natively disabled with its reason (R9-S1); verdict and comment controls work
- **AND** "Try again" sends no `POST`; after it the read homework is shown, the reload message and button are gone, the refusal alert stays and focus is on the `h1`

### Requirement: R10 Homework review in Russian, on phones and by keyboard
With the UI language `ru` the page, dialogs and messages of R7 to R9 SHALL read in Russian as `design-code.md` "Copy and languages" requires. They SHALL fit 360 and 320 CSS px with long text wrapped, never truncated, and work at 200% zoom. Every control SHALL be native and reachable by keyboard in a meaningful order, with focus visible and never left on `<body>`.

#### Scenario: web-homework/R10-S1 The page reads in Russian
- **GIVEN** the UI language `ru`, the course «Литература 9 класс», the student «Анна Иванова» and homework of each status, one with no title
- **WHEN** the teacher reviews it: sees loading, the load error and the not-found state, marks items, opens both dialogs, and meets each refusal, each reload failure, no answer, a gone item and success
- **THEN** the page reads «Назад: Задания», «Задание», «Ученик: Анна Иванова», «Урок: {title}», «Нет ответа», «Не отмечено», «Принято», «На доработку», the buttons «Принять» and «Вернуть на доработку» (named «Принять: 1. {title}» and «Вернуть на доработку: 1. {title}»), «Вернуть ученику», «Завершить», «Принято элементов: 1 из 3», «Чтобы вернуть, хотя бы один элемент не должен быть принят.» and «Чтобы завершить, примите все элементы.»
- **AND** the notes read «Ученик ещё не отправил это задание.», «Задание возвращено ученику. Отмечать элементы можно после повторной отправки.» and «Задание выполнено. Здесь текущие ответы ученика, они могут отличаться от проверенных вами.», and the overall comment «Общий комментарий» or «Общий комментарий от {date}»
- **AND** the dialogs read «Вернуть задание?», «Завершить задание?», «Элементов на доработку: 2. Ученик сможет изменить эти ответы и отправить задание снова.», «Ученик больше не сможет отправить это задание. Отменить это нельзя.», «Прежний общий комментарий будет удалён, если не написать новый.», «Часть комментариев к элементам не сохранена. Ученик их не увидит.», «Комментарий для ученика (необязательно)», «Продолжить проверку», «Вернуть ученику», «Завершить», busy «Возврат…» and «Завершение…»
- **AND** the outcomes read «Не удалось вернуть задание. Попробуйте ещё раз.», «Не удалось завершить задание. Попробуйте ещё раз.», «Сервер не ответил. Возможно, задание уже возвращено. Повторить безопасно.», «Сервер не ответил. Возможно, задание уже выполнено. Повторить безопасно.», «Задание возвращено ученику.» and «Задание выполнено.»
- **AND** the alerts read «Задание больше не на проверке.», «Все элементы приняты, поэтому вернуть задание нельзя.», «Не все элементы приняты, поэтому завершить задание нельзя.», «Этого элемента больше нет в задании. Страница обновлена.», «Изменение сохранено, но обновить задание не удалось.» and «Не удалось обновить задание.», with «Повторить попытку» named «Повторить попытку: отметка, 1. {title}» or «Повторить попытку: задание»
- **AND** the not-found state reads «Это задание недоступно. Возможно, его удалили или ученика открепили.» with «К заданиям», loading and the load error «Загрузка…», «Не удалось загрузить задание.» and «Повторить попытку», a state write «Сохранение…» and «Сохранено.», and no new UI text is English

#### Scenario: web-homework/R10-S2 The page fits a phone
- **GIVEN** (Playwright) at 360 and 320 CSS px, in `en` and `ru`, a student name, homework title, item title and lesson title of 60 Cyrillic letters without spaces, a long overall comment and an open comment editor
- **WHEN** the teacher sees the page to its end and opens both dialogs
- **THEN** there is no horizontal scroll, nothing is truncated or clipped, buttons never touch, the closing buttons stack at full width, and the last block and a focused control are not hidden by the tab bar

#### Scenario: web-homework/R10-S3 Keyboard order
- **GIVEN** (Playwright) an `on review` homework with an answered `unchecked` item, a checked one with a comment and an unanswered one, with one item not `done`, at 64rem and wider and in a second run below 64rem
- **WHEN** the teacher tabs from the top
- **THEN** the order is the rail and the back link (narrow: the back button), then per item the answer's own controls, "Mark correct", "Mark not correct", "Take back verdict" when shown, the comment controls, "Done" and "Send back", then "Send back to the student" (narrow: then the tab bar); the disabled "Complete" is not a stop
- **AND** each stop shows the `:focus-visible` outline

#### Scenario: web-homework/R10-S4 Marking and returning by keyboard
- **GIVEN** (Playwright) the page of an `on review` homework
- **WHEN** the teacher uses only Tab, Enter, Space and Escape to mark items, open and close each dialog, and return the homework
- **THEN** focus does not leave an open dialog by Tab, goes where R8 and R9 say and is never on `<body>`

#### Scenario: web-homework/R10-S5 The page works at 200% zoom
- **GIVEN** (Playwright) the page with long titles, an item alert and an open dialog, at 200% browser zoom
- **WHEN** the teacher uses them
- **THEN** there is no horizontal scroll and no control or text is clipped

### Requirement: R11 The student's homework list

`/student/homework`, for students only, SHALL show the h1 "Homework" and list the homework of `GET /api/student/homework` in the order received: title (else "Homework of <created date>"), course title, status (icon and word) and due date; the title links to `/student/homework/:homeworkId`. A `new` or `returned` homework past its due date SHALL be marked overdue in words. It SHALL show loading, empty and load-error states and the logout-error banner (web-client R36-S11).

#### Scenario: web-homework/R11-S1 The homework is listed in the backend's order
- **GIVEN** a logged-in student and a backend that returns three homework with titles and course titles, in an order that is not alphabetical and not by due date
- **WHEN** the student activates the "Homework" link of the rail or tab bar
- **THEN** `/student/homework` shows the h1 "Homework", which takes focus (web-client R36-S9), and under it a list named "Your homework" with three rows in the order received, each with the homework title, the course title and one status
- **AND** exactly one `GET /api/student/homework` request is sent
- **AND** no row shows an item or answer count, each row holds one link and no button, and the page has no pager, search or action button

#### Scenario: web-homework/R11-S2 Each status has its icon and word
- **GIVEN** four homework with the statuses `new`, `on review`, `returned` and `completed`
- **WHEN** the list is shown
- **THEN** their rows show a badge "New" with the `todo` icon, "On review" with the `send` icon, "Returned" with the `todo` icon and "Completed" with the `right` icon
- **AND** the badges of the first three are neutral and that of "Completed" is success, and each icon is hidden from assistive technology

#### Scenario: web-homework/R11-S3 A homework without a title is called by its created date
- **GIVEN** a homework whose `title` is null and `createdAt` is "2026-03-09T12:00:00Z", with the browser in UTC
- **WHEN** the list is shown
- **THEN** its row shows "Homework of March 9, 2026" as the title, the name of its link, with its course title and status as any other row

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

#### Scenario: web-homework/R11-S8 A row holds one link, named by its title
- **GIVEN** the list is shown with homework of every status
- **WHEN** the student clicks a row outside its title, on its course line, and in another run its title
- **THEN** each row holds exactly one link, named by the title alone, to `/student/homework/<id>`, and no button
- **AND** either click opens that homework's page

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
- **WHEN** the student presses "Try again", moves focus to the "Teachers" link of the rail, or of the "More" menu below 64rem, while the request runs, and the answer then arrives
- **THEN** focus stays on "Teachers"
- **AND** the first run shows the list and the second the load-error alert with "Try again"

#### Scenario: web-homework/R11-S13 An unusable response is a load error
- **GIVEN** the backend answers 200 with, in separate runs, a body that is not a list, and a list holding one well-formed homework and one malformed entry: a null entry, no usable id (a non-empty string or a number), a `courseTitle` that is not a string, a `title` that is neither a string nor null, a `dueDate` that is neither a real calendar date in `YYYY-MM-DD` nor null (among them "2026-13-01" and "2026-02-30"), a `createdAt` that is missing or not a date-time, or an unknown `status`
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

#### Scenario: web-homework/R11-S16 The created date is the browser's local day
- **GIVEN** the browser's zone is "America/New_York" and an untitled homework has `createdAt` "2026-03-10T02:00:00Z" (March 9 there)
- **WHEN** the list is shown
- **THEN** the row's title is "Homework of March 9, 2026"

### Requirement: R12 The homework list in Russian, on phones and by keyboard

The student's homework list SHALL take every UI text from i18n in `en` and `ru`, show titles and course titles as received, fit 360 and 320 CSS px with long text wrapped and never truncated, and be usable by keyboard. Below 64rem the student's bar SHALL show Home, Homework, "More" and Profile, with Teachers and Dictionary under "More" (web-client R47).

#### Scenario: web-homework/R12-S1 The list reads in Russian
- **GIVEN** the UI language is `ru`, today is 2026-03-21, homework of all four statuses, a `new` one due "2026-03-20" among them, a `completed` one due "2026-03-20", an untitled one, and a title and a course title in English
- **WHEN** the student opens `/student/homework`
- **THEN** the h1 is «Задания», the list is named «Ваши задания», and the statuses read «Новое», «На проверке», «Возвращено» and «Выполнено»
- **AND** the overdue row reads «Просрочено. Срок: 20 марта 2026 г.», the completed one «Срок: 20 марта 2026 г.» and the untitled one, created on 2026-03-09, «Задание от 9 марта 2026 г.»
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

#### Scenario: web-homework/R12-S4 The student's tab bar has four columns with More
- **GIVEN** a logged-in student on `/student/homework` at 360 and 320 CSS px in English and Russian
- **WHEN** the bar is rendered
- **THEN** it shows "Home", "Homework", "More" and "Profile" (ru «Главная», «Задания», «Ещё», «Профиль») in four equal columns on one row, each label whole, with "Homework" current and "More" not current

#### Scenario: web-homework/R12-S5 The page works by keyboard
- **GIVEN** a logged-in student below 64rem, with the list shown in one run and the load error in a second
- **WHEN** the student moves through the page with Tab from the h1, presses Enter on a row's link, and in the second run presses Enter or Space on "Try again"
- **THEN** with the list shown focus stops once on each row's title link, in order, with a visible focus outline inside its row, and then on "Home", "Homework", "More" and "Profile"
- **AND** Enter on a row's link opens that homework
- **AND** with the load error "Try again" is reached before those four, has a visible focus outline and both keys retry the request
- **AND** the "Homework" link, reached with Tab and activated with Enter from `/student`, opens the page and focuses its h1

### Requirement: R17 Homework waiting counts on the Students page
The Students page SHALL request `GET /api/teacher/homework/waiting` with each request of its list, never delaying the list. A listed student with a count above 0 SHALL show "Homework waiting: n", linking per course to the homework page (R4). Only over a loaded, non-empty list, the header SHALL show `total` when above 0, and a line SHALL say the counts could not be loaded while none have loaded. A failed or malformed answer SHALL leave the list working.

#### Scenario: web-homework/R17-S1 One course: the whole count links to the homework list
- **GIVEN** the signed-in teacher, the UI language `en`, the student "Anna Smith" assigned to the course "English B1" with 2 homework on review
- **WHEN** the teacher opens `/teacher/students` and activates the count in Anna's row
- **THEN** the name cell shows under the email one link, a `clock` icon and "Homework waiting: 2", named "Homework waiting: 2, Anna Smith", with the address `/teacher/courses/{courseId}/students/{studentId}/homework` of that course and student
- **AND** the link carries the router state `{studentName: "Anna Smith", userId}`, `userId` being the signed-in teacher's id, so the homework page has the `h1` "Homework for Anna Smith" without a course students request, and its back link is "Back: Anna Smith" to her lessons page (R4-S8)

#### Scenario: web-homework/R17-S2 Several courses: one link per course
- **GIVEN** a count answer giving "Anna Smith" `count` 3 with the courses "Speaking club" 1 and "English B1" 2, in this order
- **WHEN** the teacher looks at Anna's row
- **THEN** under the email stands a line with a `clock` icon and "Homework waiting: 3" that is not a link, and under it the links "Speaking club: 1" and "English B1: 2", each on its own line, in the order received
- **AND** they are named "Speaking club: 1, homework waiting, Anna Smith" and "English B1: 2, homework waiting, Anna Smith", and each leads to Anna's homework page of its course with the router state of R17-S1

#### Scenario: web-homework/R17-S3 Nothing is shown for a count of 0
- **GIVEN** listed students "Anna" (`count` 2: one course with 2, another with 0), "Boris" (an entry with `count` 0) and "Carla" (no entry), and in a second run the answer `{"total": 0, "students": []}`
- **WHEN** the teacher looks at the page
- **THEN** only Anna has a marker, the one-course link "Homework waiting: 2" of R17-S1 to the course with 2; Boris and Carla have none
- **AND** in the second run no row has a marker, the header holds no "Homework waiting" text and no failure line is shown

#### Scenario: web-homework/R17-S4 The header shows the server's total
- **GIVEN** 3 listed students and a count answer with `total` 5 whose entries are a listed student with 2 and a student with 3 who is not in the list
- **WHEN** the list and the counts have loaded
- **THEN** the header shows after the students count "3" a `clock` icon and "Homework waiting: 5" in muted text that is not a link, and only the listed student with 2 has a marker

#### Scenario: web-homework/R17-S5 The list does not wait for the counts, and their arrival moves nothing in the header
- **GIVEN** the list request answers and the count request is held, at 360 and 320 CSS px, in `en` and `ru`
- **WHEN** the teacher looks at the page, and the counts then arrive while focus is on a row button
- **THEN** while held, the table and all its buttons work, with no loading text, reserved line, marker or total for the counts, and the page's header buttons stand on their own line
- **AND** on arrival the header keeps its height, the header buttons and the table's top do not move, focus stays on the button, and no status or alert message about the counts appears

#### Scenario: web-homework/R17-S6 No counts before the list has loaded
- **GIVEN** the count request has answered, and in one run the list request is held, in another the first list request fails with status 500
- **WHEN** the teacher looks at the page
- **THEN** there is no total, no marker and no count failure line, also when the count request failed in these runs
- **AND** after the list loads (in the second run by "Try again") the total and the markers of the newest answer show

#### Scenario: web-homework/R17-S7 A failed count request leaves the list working
- **GIVEN** a list of students, and in separate runs the count request answers 500, or fails with no response
- **WHEN** the list has loaded
- **THEN** the table is shown with all its rows and working buttons, with no total and no marker
- **AND** above the table one muted line "The homework counts could not be loaded." stands in a status region, with no icon, button or alert, and focus does not move
- **AND** that region was mounted empty before the line was put into it

#### Scenario: web-homework/R17-S8 A malformed answer is a count failure as a whole
- **GIVEN** a count answer 200 that is, in separate runs: not an object (`null`, a list, a string); with `total`, a student's `count` or a course's `count` missing, negative, a fraction or a string; with `students` or a `courses` that is not a list; with a `studentId` or `courseId` that is not a usable id; with a `courseTitle` that is not a string; with a student or a course that is not an object
- **WHEN** the list has loaded
- **THEN** each run shows the list and the failure line of R17-S7, with no total and no marker, also for the entries of the answer that were well formed
- **AND** an answer whose `total` or a student's `count` differs from the sum of its parts is not malformed: its numbers are shown as received
- **AND** a student with `count` above 0 and `courses: []`, or only courses with 0, is not malformed and has no marker

#### Scenario: web-homework/R17-S9 An empty list has no total and no failure line
- **GIVEN** the list is empty, and in one run the count request fails, in another it answers `total` 5
- **WHEN** the teacher looks at the page
- **THEN** it shows the empty text, no total and no count failure line

#### Scenario: web-homework/R17-S10 A failed refresh keeps the last counts
- **GIVEN** the counts have loaded and are shown
- **WHEN** a later count request fails, or answers a malformed body, while the list refresh succeeds
- **THEN** the last markers and total stay and no failure line is shown
- **AND** in a run where no count request has succeeded yet, the failure line stays while the next one is pending and leaves when one succeeds

#### Scenario: web-homework/R17-S11 The counts are requested again with the list
- **GIVEN** the page with its list and counts loaded
- **WHEN** in separate runs the teacher adds a student, removes one, issues a password reset link, presses "Try again" after a failed list request, or follows a count link and returns with the browser's Back
- **THEN** each sends a new count request and shows its counts
- **AND** focusing the window again or making the tab visible sends no count request

#### Scenario: web-homework/R17-S12 Only the newest count answer counts
- **GIVEN** two count requests are pending
- **WHEN** the newer one answers first and then the older one answers with other numbers, or fails
- **THEN** the newer numbers stay and no failure line appears
- **AND** a count answer that arrives after the teacher has left the page changes nothing

#### Scenario: web-homework/R17-S13 A removed student leaves the total at once
- **GIVEN** `total` 5, "Anna Smith" with 2, another listed student, and the count request after her removal held
- **WHEN** the teacher removes Anna (or the removal answers that she was already gone)
- **THEN** her row and marker leave and the header shows "Homework waiting: 3" at once
- **AND** it stays 3 when the list and count reloads fail
- **AND** when the removed student held the whole total, the total leaves the header

#### Scenario: web-homework/R17-S14 A 401 or 403 of the count request is handled as any request
- **GIVEN** the Students page being loaded
- **WHEN** the count request answers 401 `UNAUTHENTICATED`, and in a second run 403 `FORBIDDEN` while `GET /api/me` still answers the same teacher
- **THEN** in the first run the session-ended sign-in page is shown
- **AND** in the second run `GET /api/me` is requested, and the list stays with the failure line of R17-S7

#### Scenario: web-homework/R17-S15 Only the Students page of a teacher asks, and the rail has no marker
- **GIVEN** in separate runs a visitor, a student and an admin who open `/teacher/students`, and a teacher with homework waiting who opens another page of the rail
- **WHEN** the page is shown
- **THEN** no count request is sent
- **AND** on the Students page too the rail and tab bar items have no count or marker

### Requirement: R18 The homework counts in Russian, on phones and by keyboard
With the UI language `ru` the counts and the failure line SHALL read in Russian with Russian number format. The page SHALL fit 360 and 320 CSS px without horizontal scroll, course titles wrapped, never truncated. Every count link SHALL be reachable by keyboard before its row's buttons, with visible focus and a name telling the student and course; its target SHALL be at least 24 CSS px high or spaced to meet WCAG 2.5.8.

#### Scenario: web-homework/R18-S1 The counts read in Russian
- **GIVEN** the UI language `ru`, the student «Анна Иванова» with 1000 in one course «Литература 9 класс», the student «Борис Орлов» with 3 in that course (1) and "English B1" (2), and `total` 1003; in a second run the count request fails
- **WHEN** the teacher looks at the Students page
- **THEN** Анна's link reads «Задания на проверке: 1 000», named «Задания на проверке: 1 000, Анна Иванова»; Борис's line reads «Задания на проверке: 3» and his links «Литература 9 класс: 1» and «English B1: 2», named «{курс}: {число}, задания на проверке, Борис Орлов»; the header reads «Задания на проверке: 1 003», the thousands separated as `Intl.NumberFormat` does for `ru`
- **AND** in the second run the line reads «Не удалось загрузить число заданий на проверке.»
- **AND** course titles are shown unchanged

#### Scenario: web-homework/R18-S2 Long titles and many courses fit a phone
- **GIVEN** a student with a long name and homework in 20 courses, one of them with a title of 200 characters without spaces, in `en` and `ru`, at 360 and 320 CSS px
- **WHEN** the teacher scrolls through the page
- **THEN** the page has no horizontal scroll, every course link is shown, the titles wrap inside the name cell and none is truncated or clipped
- **AND** the row's buttons and the last row can be scrolled clear of the tab bar

#### Scenario: web-homework/R18-S3 The count links come before the row's buttons by keyboard
- **GIVEN** a student with homework in two courses and another with homework in one, at 64rem and wider and below 64rem
- **WHEN** the teacher tabs from the header through the table and presses Enter on a count link
- **THEN** in each row the stops are its count links in the order shown, then "Dictionary", then "Password reset link", then "Remove"; the lead line and the header total are not stops
- **AND** Enter opens the homework page of that link's course and student

#### Scenario: web-homework/R18-S4 A focused count link has a visible ring
- **GIVEN** a one-course link and course links, one of them wrapped over several lines, at 1280 and 360 CSS px
- **WHEN** each takes focus by keyboard
- **THEN** each shows the `:focus-visible` outline around its own text, not clipped by the row

#### Scenario: web-homework/R18-S5 Count links are spaced for touch
- **GIVEN** a student with homework in three courses with short titles, at 360 CSS px
- **WHEN** the link boxes are measured
- **THEN** each count link is at least 24 CSS px high, or a circle 24 CSS px across centred on it meets no other link or button and no other such circle

### Requirement: R13 The student reads and answers a homework

`/student/homework/:homeworkId`, for students only, SHALL show the homework of `GET /api/student/homework/{homeworkId}`: head, items numbered as received with stored answers and results, a "Your answers" panel and a count bar. Each item is saved by its own "Save" to the homework's `courseId` and its `lessonId`, a label-pictures item like the others. It SHALL show loading, load-error, not-available and logout-error states.

#### Scenario: web-homework/R13-S1 The page head of a new homework
- **GIVEN** today is 2026-03-21 and a `new` homework "Week 1" of the course "English B1" with the due date "2026-03-20", an instruction of two lines and no `reviewComment`
- **WHEN** the student opens `/student/homework/<id>`
- **THEN** exactly one `GET /api/student/homework/<id>` is sent and the page shows the h1 "Week 1", "English B1", the "New" badge with its icon, "Overdue: was due March 20, 2026" and the instruction with its two lines
- **AND** there is no teacher's comment and no status line, and a homework due 2026-03-25 shows "Due March 25, 2026" instead of the overdue words

#### Scenario: web-homework/R13-S2 A homework without a title or instruction
- **GIVEN** a homework whose `title`, `instruction` and `dueDate` are null, created at "2026-03-09T12:00:00Z", with the browser in UTC
- **WHEN** the page is shown
- **THEN** the h1 is "Homework of March 9, 2026", and there is no instruction, due line or placeholder for them

#### Scenario: web-homework/R13-S3 Items are numbered in the order received
- **GIVEN** a homework of an item of the lesson "Past", an item of the lesson "Food" and a second gap-fill item of "Past", in this order, the first with a title
- **WHEN** the page is shown and the student fills a gap of the third item
- **THEN** the three items appear in that order, each under a level 2 heading "Question 1", "Question 2" and "Question 3", with an item title as a level 3 heading under it
- **AND** the two gap-fill items keep their own inputs: typing in the third changes nothing in the first

#### Scenario: web-homework/R13-S4 Stored answers, results and the teacher's verdict and comment
- **GIVEN** a `new` homework with an answered item with the result `correct`, an answered one that the teacher checked `wrong` with a comment, and an unanswered one, the items arriving with the states `done`, `redo` and `todo`
- **WHEN** the page is shown
- **THEN** the two answered items are filled with their answers and show their result line, the second also "Checked by your teacher" and the comment, as the student's lesson page does
- **AND** the panel says "Answered", "Answered" and "Not answered", and nothing on the page says "Done" or "To redo"

#### Scenario: web-homework/R13-S5 Each item is saved to its own lesson
- **GIVEN** a `new` homework of the course 7 from the teacher "Anna" with unanswered items of the lessons 11 and 12
- **WHEN** the student answers the item of lesson 12 and presses its "Save", with the response held and then 200
- **THEN** one `PUT /api/student/courses/7/lessons/12/items/<itemId>/answer` is sent and the button is disabled, reads "Saving…", is marked `aria-busy` and keeps its width
- **AND** after the homework is read again the item shows its result, the panel says "Answered" for it and the bar "Answered: 1 of 2"
- **AND** the item's button reads "Save", not "Send", and is secondary; in the bar "Send to Anna" is primary

#### Scenario: web-homework/R13-S6 Voice and photo answers are recorded and saved on the page
- **GIVEN** a homework with a voice recording item and a photo answer item, the uploads succeeding
- **WHEN** the student records and attaches a recording and adds a photo, then presses "Save" on each
- **THEN** each sends its own `PUT` to the homework's course and the item's lesson with the uploaded media, and the panel says "Answered" for both

#### Scenario: web-homework/R13-S7 An answered item can be answered again
- **GIVEN** a `new` homework with a saved, unlocked answer
- **WHEN** the student presses "Answer again" and confirms in the dialog
- **THEN** a `DELETE` of the answer goes to the homework's course and the item's lesson, the item is empty, and the panel says "Not answered"
- **AND** a locked item and a read-only page have no "Answer again"
- **AND** the same for a saved voice or photo answer: after the restart the panel says "Not answered", not "Not saved"

#### Scenario: web-homework/R13-S8 A failed save keeps what the student typed
- **GIVEN** a `new` homework with an unanswered item, and a save that fails with a server error
- **WHEN** the student types an answer and presses "Save"
- **THEN** the typed answer stays, "The answer could not be saved. Try again." is shown under the item, "Save" is enabled again, and the panel says "Not saved"
- **AND** a 413 reads "The answer is too large to save. Shorten it and save again.", a 400 naming the answer "This item changed. Reload it and answer again.", and a failed read after a 200 "Your answer was saved, but the details of the result could not be loaded."

#### Scenario: web-homework/R13-S9 A save answered 404 re-reads the homework
- **GIVEN** a `new` homework with typed, unsaved answers in two items, and a save of the second that gets 404, in one run because its lesson was closed and in another because the homework was deleted
- **WHEN** the student presses "Save" on the second item
- **THEN** the homework is read again
- **AND** in the first run the second item shows "Not available now", its question heading takes focus, and the first item keeps what was typed
- **AND** in the second run the not-available page of R13-S20 is shown and its h1 takes focus

#### Scenario: web-homework/R13-S10 A save refused because the homework was sent
- **GIVEN** a `new` homework that has been sent from another tab
- **WHEN** the student presses "Save" on an item and gets 409 `HOMEWORK_LOCKED`
- **THEN** "This item is in homework you sent" takes focus and the homework is read again
- **AND** once it is read the page is read-only as R14-S13, that line and the bar are gone, and the status line takes focus

#### Scenario: web-homework/R13-S11 An item locked elsewhere leaves the others as typed
- **GIVEN** a `new` homework with two items, typed text in the first, and the second locked by a newer homework: already when read in one run, and only after its "Save" got 409 `HOMEWORK_LOCKED` in another
- **WHEN** the page is shown, and in the second run the student saves the second item and the homework is read again
- **THEN** the second item is read-only with no "Save", shows "This item is in homework you sent" and keeps the focus the line took
- **AND** the first item keeps the typed text and "Save", and the status stays "New" with the bar

#### Scenario: web-homework/R13-S12 The panel states of an editable homework
- **GIVEN** a `new` homework with a saved gap-fill item, an unanswered one and one of a closed lesson
- **WHEN** the page is shown, the student types in the saved and in the unanswered item, and then puts both back to what they were
- **THEN** on load the panel "Your answers" lists 1 "Answered", 2 "Not answered" and 3 "Not available now", each with an icon and the word, and no item says "Not saved"
- **AND** after typing 1 and 2 say "Not saved"; put back, they say "Answered" and "Not answered" again

#### Scenario: web-homework/R13-S13 A panel link goes to its question
- **GIVEN** a homework longer than the window
- **WHEN** the student activates the panel link "Question 3", with its state in its accessible name
- **THEN** the heading of question 3 takes focus and is scrolled into view, and the address does not change

#### Scenario: web-homework/R13-S14 The bar counts saved answers and unsaved changes
- **GIVEN** a `new` homework with two saved items, one unanswered item and one item of a closed lesson
- **WHEN** the page is shown, the student types in the unanswered item, and then saves it
- **THEN** the bar reads "Answered: 2 of 3" with no "Not saved", then also "Not saved: 1", then "Answered: 3 of 3" with no "Not saved"

#### Scenario: web-homework/R13-S15 An item of a closed lesson
- **GIVEN** a homework whose second item has `available` false, the title "Colours" and the lesson "Food"
- **WHEN** the page is shown
- **THEN** question 2 shows "Colours", "Lesson: Food", a lock icon and "Not available now", with no input, button, result or "Answered" word
- **AND** the panel still links to it

#### Scenario: web-homework/R13-S16 A homework with no items
- **GIVEN** a `new` homework whose `items` is `[]`
- **WHEN** the page is shown
- **THEN** the head is shown with "This homework has no questions to show.", with no panel, bar or send button

#### Scenario: web-homework/R13-S17 An item of an unsupported type
- **GIVEN** a homework with an item of a type the client does not know, between two others
- **WHEN** the page is shown
- **THEN** question 2 shows "This item cannot be shown yet.", the other items work, and the panel lists it as "Not answered"

#### Scenario: web-homework/R13-S18 The homework is loading
- **GIVEN** the homework response is held
- **WHEN** the student opens the page
- **THEN** the h1 reads "Homework" with "Loading…" under it, with no panel, bar or input

#### Scenario: web-homework/R13-S19 The homework fails to load and Try again works
- **GIVEN** the read fails with a server error
- **WHEN** the student opens the page and presses "Try again"
- **THEN** before the press an alert "The homework could not be loaded." and a secondary "Try again" are shown
- **AND** while the retry is pending the button keeps its label and focus, is `aria-disabled`, and a second press sends nothing
- **AND** a successful retry shows the homework and focuses the h1; a failed one keeps the alert with focus on "Try again"; focus the student has moved meanwhile stays

#### Scenario: web-homework/R13-S20 A homework that is not available
- **GIVEN** the read gets 404
- **WHEN** the student opens the page
- **THEN** the h1 reads "Homework", a danger banner reads "This homework is not available. It may have been deleted." and a link "Go to homework" leads to `/student/homework`, with no panel or bar

#### Scenario: web-homework/R13-S21 An unusable response is a load error
- **GIVEN** the read answers 200 with, in separate runs, a body that is not an object; no usable `id` or `courseId`; a `courseTitle` or `teacherName` that is not a string; a `title`, `instruction`, `sentAt` or `reviewComment` that is neither a string nor null; a `dueDate` that is neither a real `YYYY-MM-DD` date nor null; an unknown `status`; a `createdAt` that is missing or not a date-time; `items` that is not a list; or an item that is not an object, has no usable `id` or `lessonId`, a non-boolean `available` or `locked`, an unknown `state`, or an `answer` that is neither an object nor null
- **WHEN** the student opens the page
- **THEN** the load error of R13-S19 is shown, never a partial homework

#### Scenario: web-homework/R13-S22 Only a student reaches the page, and a session end is handled
- **GIVEN** an admin, a teacher and a signed-out visitor, one at a time, and a student whose "Save" gets 401
- **WHEN** each opens `/student/homework/<id>`, and the student presses "Save"
- **THEN** the admin and the teacher go where the guard sends their role and the visitor to the login page, with no homework request
- **AND** the student's 401 shows the login page with the translated "your session has ended" message

#### Scenario: web-homework/R13-S23 A failed Log out shows the banner on the page
- **GIVEN** a homework is shown and the logout request fails
- **WHEN** the student chooses "Log out" in the Profile menu
- **THEN** the danger banner of web-client R36-S11 is shown on the page and focus is on the Profile button

#### Scenario: web-homework/R13-S24 The item content carries the course language
- **GIVEN** a homework of a course with the target language `en`, shown in the `ru` UI, and in a second run a failing `GET /api/student/courses`
- **WHEN** the page is shown
- **THEN** in the first run the item content has `lang="en"`
- **AND** in the second run the homework is shown with no error and its content is marked with the UI language, as on the student's lesson page

#### Scenario: web-homework/R13-S25 The panel is beside the text or behind a disclosure
- **GIVEN** a homework with three items, at a main area of at least 59rem and at one narrower
- **WHEN** the page is shown
- **THEN** in the wide one "Your answers" and, under it, "When you send" stand beside the text, stay in view while it scrolls, and there is no disclosure button
- **AND** in the narrow one they are under the text: a button "Your answers" with `aria-expanded="false"` and `aria-controls` opens and closes the list

#### Scenario: web-homework/R13-S26 A recording or photo not yet saved is unsaved
- **GIVEN** a `new` homework with an unanswered voice item and an unanswered photo item
- **WHEN** the student, in separate runs, starts a recording, stops it without attaching it, has its upload running or failed, and picks a photo whose upload is running or failed
- **THEN** the panel says "Not saved" for that item and the confirmation counts it as not saved and as unanswered
- **AND** after "Cancel" of a recording not yet made the voice item says "Not answered" again
- **AND** with the recording attached, or the photo uploaded, and not saved, the panel says "Not saved" for that item

#### Scenario: web-homework/R13-S27 An item the student did not touch is never "Not saved"
- **GIVEN** a `new` homework with a saved gap-fill item and an unanswered one, both untouched, whose content the teacher then changes by adding a gap, and a third item
- **WHEN** the student saves the third item, so the page reads the homework again
- **THEN** the items show the new content, and the panel says "Answered" and "Not answered", with no "Not saved" line in the confirmation
- **AND** then typing in either of those two items says "Not saved" for it

#### Scenario: web-homework/R13-S28 The read after a refused save or restart fails
- **GIVEN** a `new` homework with typed text in two items, and a "Save" that gets 404 or 409 `HOMEWORK_LOCKED` while the read of the homework fails
- **WHEN** the student presses that "Save", in separate runs
- **THEN** the page and both typed values stay, with no page banner and no load error
- **AND** after the 404 the item shows "The answer could not be saved. Try again." with "Save" enabled; after the 409 it shows "This item is in homework you sent", which takes focus
- **AND** the next save or send reads the homework again

#### Scenario: web-homework/R13-S29 A restart answered 404
- **GIVEN** a `new` homework with typed text in one item and "Answer again" confirmed on another, whose `DELETE` gets 404
- **WHEN** the read of the homework shows, in separate runs, the lesson closed, the homework 404, the item still there, or fails
- **THEN** with the lesson closed only that item shows "Not available now", its question heading takes focus and the typed text stays
- **AND** with the homework 404 the page of R13-S20 is shown with focus on its h1; with the item there only that item starts again from the stored answer
- **AND** with the read failed the dialog stays with "The answer could not be removed. Try again."

#### Scenario: web-homework/R13-S30 A restart refused because the homework was sent
- **GIVEN** a `new` homework with a saved answer, sent from another tab
- **WHEN** the student confirms "Answer again" and gets 409 `HOMEWORK_LOCKED`
- **THEN** the dialog closes, "This item is in homework you sent" takes focus and the homework is read again
- **AND** once it is read the page is read-only and the status line takes focus

#### Scenario: web-homework/R13-S31 Reload starts one item again
- **GIVEN** typed text in one item and a "Save" of another that got a 400 naming the answer
- **WHEN** the student presses "Reload" under that item
- **THEN** the homework is read again, that item starts again from its stored answer and its new content, and the other keeps the typed text
- **AND** if the read fails the page stays as it was, with "Reload" usable

#### Scenario: web-homework/R13-S32 The retry of the result details finds a change
- **GIVEN** a save that got 200 while the read after it failed
- **WHEN** the student presses "Try again" under the result and the read gets 404, in one run, or shows the item's lesson closed, in another
- **THEN** the first run shows the page of R13-S20 with focus on its h1
- **AND** the second shows only that item as "Not available now", with focus on its question heading

#### Scenario: web-homework/R13-S33 A change made during a read is not undone
- **GIVEN** a `new` homework where item B has a saved answer, with the read that follows the save of item A held
- **WHEN** "Answer again" is confirmed on B with 204, and then the held read answers with B still answered
- **THEN** the panel says "Not answered" for B, and the bar does not count it as answered

#### Scenario: web-homework/R13-S34 A label-pictures item is answered on the page
- **GIVEN** a `new` homework with an unanswered "type" label-pictures item of two pictures, and an `on review` one with that item answered
- **WHEN** on the first the student presses "Save" with one picture without a label, then labels both and presses "Save", and then the second is opened
- **THEN** the first "Save" sends nothing and marks that picture "Label this picture." with focus on it
- **AND** after the second the panel goes "Not answered", "Not saved", "Answered", and two result rows are shown, one per picture
- **AND** exactly one `PUT` of the two labels goes to the homework's course and the item's lesson
- **AND** on the `on review` page the inputs hold the stored labels and are disabled, the two result rows are shown, and there is no "Save"

### Requirement: R14 The student sends a homework

A `new` or `returned` homework with items SHALL offer "Send to <teacher>" in the bar, with a confirmation that counts unanswered and unsaved answers of available items and still allows the send. Confirming calls `POST /api/student/homework/{homeworkId}/send`, reads the homework again and leaves it read-only, "On review". An `on review` page is read-only, with no item states of the review. The `reviewComment` box shows only in `returned` and `completed`.

#### Scenario: web-homework/R14-S1 The confirmation counts unanswered questions
- **GIVEN** a `new` homework with three available items, one of them answered
- **WHEN** the student presses "Send to Anna"
- **THEN** a dialog "Send the homework?" opens with "After you send it, you cannot change your answers until the homework is returned.", "2 questions have no answer.", "Keep editing", which has focus, and a primary "Send"
- **AND** no request is sent

#### Scenario: web-homework/R14-S2 A complete homework is confirmed without warnings
- **GIVEN** a `new` homework with every available item saved
- **WHEN** the student presses "Send to Anna"
- **THEN** the dialog has no line about unanswered or unsaved answers

#### Scenario: web-homework/R14-S3 Unsaved answers are named, a save in flight included
- **GIVEN** a `new` homework with a saved item that the student changed, and an unanswered item whose "Save" is pressed with the response held
- **WHEN** the student presses "Send to Anna", and the held save then succeeds with the dialog open
- **THEN** the dialog shows "2 answers are not saved and will not be sent." and "1 question has no answer."
- **AND** after the save succeeds it shows "1 answer is not saved and will not be sent." with no line about unanswered questions, and "Send" stays enabled

#### Scenario: web-homework/R14-S4 Items of closed lessons are not counted
- **GIVEN** a `new` homework with one saved item and one item of a closed lesson
- **WHEN** the student presses "Send to Anna"
- **THEN** the dialog has no line about unanswered questions and "Send" is enabled

#### Scenario: web-homework/R14-S5 Cancelling sends nothing
- **GIVEN** the open confirmation
- **WHEN** the student presses "Keep editing", Escape or the close button, in separate runs
- **THEN** the dialog closes, no send request is made, the typed answers stay, and focus is back on "Send to Anna"

#### Scenario: web-homework/R14-S6 A sent homework becomes read-only
- **GIVEN** a `new` homework with a saved item, an unanswered item and a changed, unsaved item
- **WHEN** the student confirms "Send" and gets 204
- **THEN** one `POST /api/student/homework/<id>/send` is sent, the homework is read again and the dialog closes
- **AND** the page shows "On review" and "Sent for review. You cannot change your answers now.", which takes focus, and "Homework sent." is announced
- **AND** every input is disabled and shows the stored answer, not the unsaved one; there is no "Save", "Answer again", bar or "When you send"; the unanswered item says "Not answered"

#### Scenario: web-homework/R14-S7 The send is pending
- **GIVEN** the send response is held
- **WHEN** the student presses "Send" in the dialog, presses it again and presses Escape
- **THEN** the button reads "Sending…", is disabled with `aria-busy`, "Keep editing" and the close button are disabled, the dialog stays open and one request is sent

#### Scenario: web-homework/R14-S8 A failed send can be retried
- **GIVEN** the send fails with a server error and the homework, read again, is still `new`
- **WHEN** the student confirms "Send"
- **THEN** the dialog stays with the alert "The homework could not be sent. Try again." under its buttons, focus on "Send", and the typed answers are kept
- **AND** the same is shown when that read fails too

#### Scenario: web-homework/R14-S9 A homework already sent from elsewhere
- **GIVEN** the homework has been sent from another tab
- **WHEN** the student confirms "Send" and gets 409 `HOMEWORK_NOT_SENDABLE`
- **THEN** the dialog closes, the homework is read again, the page shows its current status read-only, its status line takes focus and "This homework was already sent." is announced

#### Scenario: web-homework/R14-S10 A homework deleted before the send
- **GIVEN** the teacher has deleted the homework
- **WHEN** the student confirms "Send" and gets 404
- **THEN** the dialog closes, the homework is read again and the not-available page of R13-S20 is shown with focus on its h1

#### Scenario: web-homework/R14-S11 A lost response of a send that worked
- **GIVEN** the send request fails with a network error although the homework became `on review`
- **WHEN** the student confirms "Send"
- **THEN** the homework is read again and the page is as after a 204 (R14-S6), with no second `POST`

#### Scenario: web-homework/R14-S12 The read after a send fails
- **GIVEN** the send gets 204 and the read after it fails
- **WHEN** the student confirms "Send"
- **THEN** the dialog closes, the load error of R13-S19 replaces the homework with focus on "Try again", "Homework sent." is announced, and a successful retry shows the read-only page

#### Scenario: web-homework/R14-S13 A homework on review is read-only without the teacher's marks
- **GIVEN** an `on review` homework with a non-null `reviewComment`, an unanswered item and answered items that have the states `done` and `redo`, one with the teacher's comment
- **WHEN** the student opens it
- **THEN** the status line "Sent for review. You cannot change your answers now." is shown, every input is disabled, and there is no "Save", "Answer again", bar, "When you send" or "This item is in homework you sent"
- **AND** the panel says only "Answered" and "Not answered", and nothing says "Done", "To redo" or "Redone"
- **AND** the comment on the answer is shown as on the lesson page, and no `reviewComment` box

#### Scenario: web-homework/R14-S14 A homework with no available item
- **GIVEN** a `new` homework whose items are all of closed lessons
- **WHEN** the student presses "Send to Anna"
- **THEN** the bar shows the button with no "Answered: 0 of 0", and the dialog has no line about unanswered or unsaved answers
- **AND** "Send" is enabled

### Requirement: R15 A returned or completed homework

A `returned` homework SHALL show its status, the teacher's `reviewComment` when present and a mark on each item: `redo` items are editable and marked "To redo", then "Redone" once saved after the send; `done` and locked items are read-only; the student can send it again. A `completed` homework SHALL be read-only with the comment, whatever `locked` says.

#### Scenario: web-homework/R15-S1 A returned homework says what to do
- **GIVEN** a `returned` homework with the `reviewComment` "Check the verbs" of 2026-03-12 and an instruction
- **WHEN** the page is shown
- **THEN** it shows "Returned", "Returned to you. Redo the marked questions and send the homework again.", and above the instruction "Comment from your teacher on March 12, 2026" with "Check the verbs"

#### Scenario: web-homework/R15-S2 A return without a comment
- **GIVEN** a `returned` homework whose `reviewComment` is null
- **WHEN** the page is shown
- **THEN** there is no comment box or placeholder

#### Scenario: web-homework/R15-S3 A redo item is marked until it is saved again
- **GIVEN** a `returned` homework sent at T1 with a `redo` item answered before T1 and an unanswered `redo` item
- **WHEN** the student saves the first item, and then opens the page again
- **THEN** before the save both are editable and say "To redo", in a badge at the item and in the panel
- **AND** after the save the first says "Redone" in both places, also after the page is opened again, because its answer's `submittedAt` is later than `sentAt`; the second still says "To redo"

#### Scenario: web-homework/R15-S4 A done item is read-only
- **GIVEN** a `returned` homework with a `done` item whose `locked` is true in one run and false in another
- **WHEN** the page is shown
- **THEN** its inputs are disabled, it has no "Save", "Answer again" or "This item is in homework you sent", and a badge and the panel say "Done"

#### Scenario: web-homework/R15-S5 A locked redo item is read-only
- **GIVEN** a `returned` homework with a `redo` item locked by a newer homework
- **WHEN** the page is shown
- **THEN** the item is disabled with no "Save", shows "This item is in homework you sent" and keeps its "To redo" mark

#### Scenario: web-homework/R15-S6 A closed item in a returned homework
- **GIVEN** a `returned` homework with a `redo` item whose lesson is closed
- **WHEN** the page is shown
- **THEN** it shows "Not available now" as in R13-S15, with no "To redo" badge, and the panel says "Not available now"

#### Scenario: web-homework/R15-S7 A returned homework is sent again
- **GIVEN** a `returned` homework with a `reviewComment` and one `redo` item saved again
- **WHEN** the student presses "Send to Anna" and confirms
- **THEN** the send is made, and the page becomes read-only with "On review" as in R14-S6
- **AND** the `reviewComment` box is gone

#### Scenario: web-homework/R15-S8 A completed homework is read-only
- **GIVEN** a `completed` homework with a `reviewComment`, its items `done`, one of them arriving with `locked` false
- **WHEN** the page is shown
- **THEN** it shows "Completed", "Completed. Your answers can no longer be changed." and the comment box
- **AND** every input is disabled, there is no "Save", "Answer again", bar or "When you send", the panel says "Done", and no item has a badge in the text

### Requirement: R16 The homework page in Russian, on phones and by keyboard

The homework page SHALL take every UI text from i18n in `en` and `ru` with correct plural forms, show titles, names and instructions as received, fit 360 and 320 CSS px with long text wrapped and nothing truncated, keep its bar above the tab bar without covering a focused control, and be usable by keyboard.

#### Scenario: web-homework/R16-S1 The page reads in Russian
- **GIVEN** the UI language is `ru`, a `new` homework without a title created on 2026-03-09 from the teacher "Анна Петрова" with one saved, one unanswered and one closed item, then the same homework `on review`, `returned` and `completed`
- **WHEN** the page is shown and the confirmation of the `new` one is opened
- **THEN** the h1 is «Задание от 9 марта 2026 г.», the headings «Вопрос 1», «Ваши ответы», «Когда вы отправите», the buttons «Сохранить», «Отправить: Анна Петрова», «Продолжить» and «Отправить», the bar «Отвечено: 1 из 2» and the states «Есть ответ», «Нет ответа», «Сейчас недоступно»
- **AND** a failed save reads «Не удалось сохранить ответ. Попробуйте ещё раз.»
- **AND** the three other statuses show their Russian status lines and states, and the teacher's texts are unchanged

#### Scenario: web-homework/R16-S2 The counts have Russian plural forms
- **GIVEN** the UI language is `ru` and homework with 1, 2, 5 and 21 unanswered items, each with as many unsaved ones
- **WHEN** the confirmation is opened
- **THEN** the unanswered line reads «Без ответа остался 1 вопрос.», «Без ответа остались 2 вопроса.», «Без ответа осталось 5 вопросов.» and «Без ответа остался 21 вопрос.»
- **AND** the unsaved line reads «1 ответ не сохранён и не будет отправлен.», «2 ответа не сохранены и не будут отправлены.», «5 ответов не сохранены и не будут отправлены.» and «21 ответ не сохранён и не будет отправлен.»

#### Scenario: web-homework/R16-S3 Long text fits a phone screen
- **GIVEN** a homework whose title, teacher name and course title are 200 characters without spaces, with a long instruction
- **WHEN** the page and then the confirmation are shown 360 and 320 CSS px wide in English and Russian
- **THEN** every text wraps and nothing is clipped or truncated, the panel is under the text behind its disclosure, the dialog's buttons are stacked, and neither the page nor the dialog scrolls sideways

#### Scenario: web-homework/R16-S4 The bar stays above the tab bar and never hides focus
- **GIVEN** a `new` homework longer than the window at 360 CSS px, with no live lesson running
- **WHEN** the student scrolls, and moves through every control with Tab and Shift+Tab
- **THEN** while the questions continue below the window, the bar is in view directly above the tab bar with the counts on their own line and a full-width "Send to" button
- **AND** no focused control, whether a field, a button or a link, is covered by the bar or the tab bar

#### Scenario: web-homework/R16-S5 A homework is done and sent by keyboard
- **GIVEN** a `new` homework with a gap-fill item at 360 CSS px
- **WHEN** the student, by keyboard only, types an answer, saves it, opens and closes the "Your answers" disclosure, follows its link, and sends the homework through the confirmation
- **THEN** every step works, each control has a visible focus outline, the disclosure's `aria-expanded` follows, Tab stays inside the open dialog, and after the send the status line has focus

#### Scenario: web-homework/R16-S6 The tab order follows the page
- **GIVEN** a `new` homework with two items, at a wide and at a narrow window
- **WHEN** the student tabs from the h1
- **THEN** focus goes through the items in order, then "Send to", then the panel: its links when wide, its disclosure button when narrow
