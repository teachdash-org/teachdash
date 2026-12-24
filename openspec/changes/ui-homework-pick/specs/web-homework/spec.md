# Spec Delta

## Purpose

Homework in the web client: on the teacher's lesson page, selecting items of the lesson and adding them to a new or existing homework of one student of the course, in English and Russian, on desktop and phones, and by keyboard.

## ADDED Requirements

### Requirement: R1 The teacher selects items of a lesson
The loaded lesson page SHALL offer a quiet "Select" after "Preview" in the outline head. It SHALL start select mode, after "Discard changes?" when work is unsaved: the editor closes and "Rename", "Preview", part actions, "Add item", "Add part" and "Select" are not shown. Each item row SHALL have a checkbox, disabled with a reason for a display-only type. A bar SHALL show the count of ticked items, "Add to homework" and "Cancel selection". Back or Forward to `?item` SHALL end the mode.

#### Scenario: web-homework/R1-S1 "Select" follows "Preview" once the page has loaded
- **GIVEN** the lesson "Greetings" of the course "English B1", in one run with two parts, in a second with no parts, in a third with the parts request held and in a fourth with it failed
- **WHEN** the teacher opens the lesson page
- **THEN** in the first two runs a quiet button "Select" stands after "Preview" in the outline head and is the next tab stop after it, whether or not any item can be selected
- **AND** in the third and fourth runs there is no "Select"
- **AND** at 360 CSS px "Select" is in the head row of the outline view, and the editor view has none

#### Scenario: web-homework/R1-S2 Entering select mode turns the rows into checkbox rows
- **GIVEN** the lesson page at 80rem with the gap-fill item "Fill the gaps" open with no unsaved changes, so the address has `?item`
- **WHEN** the teacher presses "Select"
- **THEN** every item row is a label holding a native checkbox, the type and the text, with the accessible name "{type}, {text}", and no row is a button
- **AND** "Rename", "Preview", every part's "Delete", "Rename", "Up" and "Down", every "Add item", "Add part" and "Select" are not rendered, while the part names, their item counts and the lesson tree stay
- **AND** `?item` is gone from the address, the editor pane shows its empty text, the bar shows "Selected: 0", "Add to homework" and "Cancel selection", a live region says "Selected: 0", and focus is on the first enabled checkbox, or on "Cancel selection" when there is none

#### Scenario: web-homework/R1-S3 Unsaved work asks "Discard changes?" first
- **GIVEN** an item with unsaved changes open, and in a second run an open draft that is not saved
- **WHEN** the teacher presses "Select", presses "Keep editing", presses "Select" again and then "Discard changes"
- **THEN** after "Keep editing" the mode is not entered, the typed text is kept and focus is on "Select"
- **AND** after "Discard changes" the mode is entered, the editor is closed and no request has saved the changes or created the draft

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

#### Scenario: web-homework/R1-S6 A lesson with nothing to select, and parts not loaded
- **GIVEN** a lesson whose items are all of display-only types, in a second run one part's items request held, and in a third run one part's items request failed
- **WHEN** the teacher enters select mode
- **THEN** in the first run the bar says "Nothing here can be added to homework."
- **AND** in the second and third runs that part shows its "Loading…" or its error with "Try again" as outside the mode, the bar does not say "Nothing here can be added to homework.", and once its items have loaded their rows come as checkbox rows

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
- **GIVEN** a part move still reloading the list of parts, select mode entered meanwhile, and items of two parts ticked, "Selected: 2"
- **WHEN** the reloaded list no longer holds one of those parts
- **THEN** its rows are gone and the count reads "Selected: 1"

#### Scenario: web-homework/R1-S11 Back or Forward to an item ends the mode
- **GIVEN** the lesson page at 360 CSS px where the teacher opened an item, went back to the outline with the browser's Back, entered select mode and ticked an item
- **WHEN** the teacher presses the browser's Forward, which puts `?item` in the address
- **THEN** the mode ends with no question, that item is shown as outside the mode, and after returning to the outline and pressing "Select" nothing is ticked

### Requirement: R2 The teacher adds the selected items to a student's homework
"Add to homework" SHALL open a dialog to pick a student assigned to the course, then "New homework" (optional title, instruction and due date) or that student's homework with status `new`. A new homework SHALL be one `POST` with the ticked items in outline order; an existing one SHALL get one `PUT` per item in that order. Success SHALL close the dialog, end select mode and say what was added.

#### Scenario: web-homework/R2-S1 The dialog opens on the student field
- **GIVEN** select mode with two items ticked, in the course with the assigned students "Anna Smith" and "Boris Ivanov"
- **WHEN** the teacher presses "Add to homework"
- **THEN** a dialog "Add to homework" opens with the select "Student" (its empty first option "Choose a student…", then the students of `GET /api/teacher/courses/{courseId}/students`), the select "Homework" with "New homework" chosen, the fields "Title (optional)", "Instruction (optional)" and "Due date (optional)" (a native date input), and "Cancel" before "Add to homework"
- **AND** focus is on "Student"

#### Scenario: web-homework/R2-S2 "Homework" offers a new one and the student's new homework
- **GIVEN** the dialog, and Anna with homework in the order returned: one titled "Week 1" with status `new`, one with no title, created on 2026-12-03, with status `new`, and others `on review`, `returned` and `completed`; the UI language `en`, and `ru` in a second run
- **WHEN** the teacher chooses Anna, then chooses "Week 1", then chooses Boris
- **THEN** "Homework" offers "New homework", "Week 1" and "Homework of December 3, 2026" (Russian «Новое задание», "Week 1" and «Задание от 3 декабря 2026 г.») and no others, from `GET .../students/{studentId}/homework`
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

#### Scenario: web-homework/R2-S6 What was typed stays while the mode is on
- **GIVEN** the dialog with Anna chosen and a title, instruction and due date typed
- **WHEN** the teacher presses "Cancel" and opens the dialog again, and in a second run presses Escape and opens it again
- **THEN** the student, homework, title, instruction and due date are as left, and Anna's homework list is read again
- **AND** a chosen homework that the new list no longer offers gives way to "New homework"
- **AND** after a successful add, or after "Cancel selection" and a new "Select", the dialog opens with no student, "New homework" and empty fields

#### Scenario: web-homework/R2-S7 While sending, the dialog is locked
- **GIVEN** the dialog ready to submit and the answer held
- **WHEN** the teacher presses "Add to homework", then presses it again, presses Escape and tries the close button
- **THEN** the button reads "Adding…" with `aria-busy="true"` and keeps its width, the fields, "Cancel" and the close button are disabled, the dialog stays open and only one request has been sent

#### Scenario: web-homework/R2-S8 The student list is loading, empty or failed
- **GIVEN** the course students request held, in a second run returning no students and in a third run failing
- **WHEN** the dialog opens
- **THEN** in the first run it shows "Loading…" in the field's place and "Add to homework" cannot be used
- **AND** in the second it shows "No students are assigned to this course yet." with the link "Go to the course"
- **AND** in the third it shows the alert "The students could not be loaded." with "Try again", which reads them again

#### Scenario: web-homework/R2-S9 The homework list is loading or failed
- **GIVEN** Anna's homework request held, and in a second run failing
- **WHEN** the teacher chooses Anna
- **THEN** "Homework" keeps "New homework" chosen and usable, with its fields
- **AND** the first run shows "Loading…" under it, and the second the alert "The homework list could not be loaded." with "Try again", which reads it again

#### Scenario: web-homework/R2-S10 Submitting without a student
- **GIVEN** the dialog with no student chosen
- **WHEN** the teacher presses "Add to homework"
- **THEN** "Choose a student." is shown under "Student", focus is on it and nothing is sent

#### Scenario: web-homework/R2-S11 A date that is not complete is not sent
- **GIVEN** the dialog with Anna chosen and "New homework", the due date half typed, and in a second run holding a year of five digits
- **WHEN** the teacher presses "Add to homework"
- **THEN** "Enter the full date or clear the field." is shown under "Due date (optional)", focus is on that field and nothing is sent

### Requirement: R3 Errors, Russian, phones and keyboard
A refused or failed request SHALL keep the dialog open with its message and focus on the submit button, or on the first field with a field error. A closed lesson SHALL link to the student's page. When a `PUT` fails, the dialog SHALL send no more, list the added items and name the failed one. Select mode and the dialog SHALL work in Russian, at 360 CSS px and by keyboard.

#### Scenario: web-homework/R3-S1 A refused item of a new homework is named
- **GIVEN** the dialog for a new homework with a title typed, and the `POST` answering 409 `ITEM_NOT_ANSWERABLE` with `errors[0].field` `itemIds[1]`, and in a second run 409 `ITEM_IN_HOMEWORK`
- **WHEN** the teacher presses "Add to homework"
- **THEN** an alert above the buttons reads "“{type}, {text}” cannot be added, so no homework was created." for the second item sent, then "There is nothing to answer in this item." (second run: "The item is already in another homework of this student that is not completed.")
- **AND** the dialog stays open, focus is on "Add to homework", and the student, typed values and ticked items are unchanged

#### Scenario: web-homework/R3-S2 A closed lesson links to the student's page
- **GIVEN** the dialog with "Anna Smith" chosen, and the request answering 409 `LESSON_NOT_OPEN`
- **WHEN** the teacher presses "Add to homework"
- **THEN** the alert says "The lesson is not open for this student." and holds the link "Go to Anna Smith's lessons" to `/teacher/courses/{courseId}/students/{studentId}`
- **AND** following it opens that page in the same tab

#### Scenario: web-homework/R3-S3 Limits, a locked homework, other refusals and a gone target
- **GIVEN** the dialog, and runs answering 409 `HOMEWORK_LIMIT_REACHED`, `HOMEWORK_ITEM_LIMIT_REACHED`, `HOMEWORK_LOCKED` and `ITEM_TEACHER_ONLY`, and 404
- **WHEN** the teacher presses "Add to homework"
- **THEN** the alerts read in turn "This student already has 100 homework assignments that are not completed.", "A homework can hold no more than 50 items.", "This homework can no longer be changed. Choose another one.", "This item cannot be added (ITEM_TEACHER_ONLY)." and "The student, the homework or an item is no longer available. Check your choice."
- **AND** in each the dialog stays open, the chosen options are unchanged and focus is on "Add to homework"

#### Scenario: web-homework/R3-S4 Field errors stand under their fields
- **GIVEN** the dialog for a new homework, and the `POST` answering 400 with `TOO_LONG` for `title` and `instruction`
- **WHEN** the teacher presses "Add to homework"
- **THEN** each of the two fields shows its field error, linked by `aria-describedby` with `aria-invalid="true"`, focus is on "Title (optional)" and the typed text is kept

#### Scenario: web-homework/R3-S5 A refusal part way through an existing homework
- **GIVEN** an existing homework chosen and three items ticked, the second `PUT` answering 409 `ITEM_IN_HOMEWORK`
- **WHEN** the teacher presses "Add to homework", and then presses it again after the cause is gone
- **THEN** after the first press no third `PUT` is sent, and the alert reads "Added 1 of 3. “{type}, {text}” was not added.", the reason, "Already added:" and the first item, with focus on "Add to homework" and all three still ticked
- **AND** the second press sends all three again in order, the first answers 200, and the result is that of R2-S5 with "Items: 3."

#### Scenario: web-homework/R3-S6 Any other failure stops the loop too
- **GIVEN** an existing homework chosen and three items ticked, the first `PUT` failing with no response, and in a second run answering 500
- **WHEN** the teacher presses "Add to homework"
- **THEN** no second `PUT` is sent, the alert reads "Added 0 of 3. “{type}, {text}” was not added." followed by the client's usual message for that failure, with no "Already added:" list, and focus is on "Add to homework"

#### Scenario: web-homework/R3-S7 A new homework with no response may exist
- **GIVEN** a new homework with a title typed, and the `POST` failing with no response
- **WHEN** the teacher presses "Add to homework"
- **THEN** the homework list is read again, "New homework" stays chosen with the typed values, the alert says "The homework may have been created. Check the list above." and focus is on "Add to homework"

#### Scenario: web-homework/R3-S8 A failed POST with a response shows the usual message
- **GIVEN** a new homework, and the `POST` answering 500, and in a second run 403 `CSRF_INVALID`
- **WHEN** the teacher presses "Add to homework"
- **THEN** the alert shows the client's usual message for that answer, the dialog stays open with focus on "Add to homework" and the typed values kept

#### Scenario: web-homework/R3-S9 Leaving the page stops the requests
- **GIVEN** an existing homework, three items ticked and the first `PUT` held
- **WHEN** the teacher leaves the page with the browser's Back and the held `PUT` then answers
- **THEN** no further `PUT` is sent, and no message or dialog appears on the page the teacher is on

#### Scenario: web-homework/R3-S10 The flow reads in Russian
- **GIVEN** the UI language `ru`, a lesson with a theory item and a gap-fill item "Заполните пропуски", and the student "Анна Иванова"
- **WHEN** the teacher enters select mode, ticks the item, opens the dialog, submits without a student, and then adds it to a new homework
- **THEN** the texts read «Выбрать», «Выбрано: 1», «Добавить в домашнее задание», «Отменить выбор», «Нельзя добавить: здесь не нужно отвечать.», «Ученик», «Домашнее задание», «Новое задание», «Название (необязательно)», «Инструкция (необязательно)», «Срок сдачи (необязательно)», «Отмена», «Выберите ученика.» and «Добавлено в домашнее задание. Ученик: Анна Иванова. Элементов: 1.», and no UI text is English

#### Scenario: web-homework/R3-S11 The flow fits a 360 px screen
- **GIVEN** a viewport of 360 CSS px, a long lesson with long Russian item texts and a disabled item, in `en` and in `ru`
- **WHEN** the teacher enters select mode, scrolls to the end, presses "Add to homework" with none ticked, then ticks an item and opens the dialog
- **THEN** the page and the dialog have no horizontal scroll and no clipped label, the bar stays above the tab bar with its message, the last row and a focused checkbox are not hidden behind the bars, and the dialog's buttons stand in a column with "Cancel" first

#### Scenario: web-homework/R3-S12 The flow works by keyboard
- **GIVEN** the lesson page at 80rem with a disabled item between two items that can be selected
- **WHEN** the teacher uses only the keyboard, from "Select" through ticking both, choosing a student and adding a new homework
- **THEN** in the mode the tab order is the tree, then the enabled checkboxes in outline order, then "Add to homework" and "Cancel selection", Space ticks, the dialog keeps focus inside it, and focus ends on "Select", never on the page body
