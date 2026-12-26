# Spec Delta

## MODIFIED Requirements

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
