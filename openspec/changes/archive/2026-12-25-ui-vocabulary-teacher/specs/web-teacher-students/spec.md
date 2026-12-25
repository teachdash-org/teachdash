## ADDED Requirements

### Requirement: R7 Dictionary link

Each student row SHALL have a "Dictionary" link to `/teacher/students/{studentId}/vocabulary`, first among its actions, with the `book` icon and a name that includes the student's name. It is navigation and SHALL stay enabled while the row's buttons are disabled. A scenario of this capability that counts a row's Tab stops SHALL include it before "Password reset link"; one that says "row actions" are disabled means the row's buttons.

#### Scenario: web-teacher-students/R7-S1 The link names the student
- **GIVEN** students "Anna Smith" and "Boris Ivanov"
- **WHEN** `/teacher/students` is shown in `en` and in `ru`
- **THEN** each row has, before "Password reset link", an element with role `link` with the decorative `book` icon and the visible text "Dictionary" (Russian «Словарь»), named "Dictionary: Anna Smith" and "Dictionary: Boris Ivanov" (Russian «Словарь: Anna Smith»), with the address `/teacher/students/{studentId}/vocabulary` of that student, in the look of the other row actions

#### Scenario: web-teacher-students/R7-S2 It opens the dictionary
- **GIVEN** the students page
- **WHEN** the teacher activates "Dictionary: Anna Smith", and in a second run clicks it with Ctrl or Meta
- **THEN** her dictionary opens without a reload, its h1 "Dictionary for Anna Smith" focused, and Back returns to the list
- **AND** in the second run the browser opens it in a new tab and the list stays

#### Scenario: web-teacher-students/R7-S3 Its place in the Tab order
- **GIVEN** the teacher has just added "Zoe Young", with focus on "Add student", and a student with homework on review
- **WHEN** the teacher presses Tab
- **THEN** the stops are Zoe's "Dictionary", her "Password reset link", her "Remove", the link box's field and then its Copy
- **AND** in the other student's row the count links come first, then "Dictionary", "Password reset link" and "Remove"

#### Scenario: web-teacher-students/R7-S4 It stays enabled during a link request
- **GIVEN** the answer to "Anna Smith"'s "Password reset link" request is held
- **WHEN** the teacher looks at the rows
- **THEN** every "Password reset link" and "Remove" is disabled and every "Dictionary" link keeps its address, has no `aria-disabled` and can be reached by Tab

#### Scenario: web-teacher-students/R7-S5 The rows fit a phone screen
- **GIVEN** a student with a long name, homework count links and a 40-character email
- **WHEN** `/teacher/students` is shown 360 CSS px wide in `en` and `ru`
- **THEN** all three actions are visible with icon and word, wrapping when needed, and the page has no horizontal scroll

## MODIFIED Requirements

### Requirement: R1 Student list

`/teacher/students`, opened from the Students item (web-client R36) by teachers only, SHALL show a Students heading with the count, "Add student" and a named table of the teacher's students in the backend's order: name, email, native language and time zone, with row actions (R3, R5), a "Dictionary" link (R7) and no status column. It SHALL cover loading, empty and load-error states, fit a phone screen and send a 401 to the session-ended flow (web-auth R6).

#### Scenario: web-teacher-students/R1-S1 Each student is shown
- **GIVEN** the backend returns the students "Anna Smith" (language "en", zone "Europe/Berlin") and "Boris Ivanov" (language "ru", zone "Europe/Moscow")
- **WHEN** a teacher opens `/teacher/students` from the Students item in the rail
- **THEN** there is one main heading, "Students", with count 2, and a table named "Students" with Name, Native language, Time zone and Actions column headers and no Status column
- **AND** each student has a row with the name, the email, the language name ("English", "Russian") and the time zone, in the backend's order
- **AND** the Students item has the `people` icon and `aria-current="page"`, and the Courses item does not

#### Scenario: web-teacher-students/R1-S2 No students yet
- **GIVEN** the backend returns an empty list
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the heading shows count 0 and the primary "Add student" button, and the list area shows a translated "no students yet" message without an empty table

#### Scenario: web-teacher-students/R1-S3 The list is loading
- **GIVEN** the first list response is held
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the list area shows plain localized loading text, no count appears yet, "Add student" remains available, and the empty message appears only if the response is an empty list

#### Scenario: web-teacher-students/R1-S4 The list fails to load
- **GIVEN** loading the list fails with a server error
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the heading has no count, "Add student" remains available, and the list area shows the translated "The students could not be loaded." alert with a separate secondary "Try again" button
- **AND** pressing it loads the list again and shows the students
- **AND** while that retry is pending the alert and the "Try again" button stay, and the button is marked `aria-disabled="true"` (not natively disabled), keeps focus and ignores presses
- **AND** a retry that fails too keeps the alert and the button, with focus still on "Try again"
- **AND** after a successful retry focus is on the h1, not on `<body>`, unless the teacher moved focus to another control meanwhile
- **AND** a first answer whose list holds a malformed student (a null entry, no usable id (a non-empty string or a number), or a name, email or time zone that is not a string) is the same load error: no student row and no count, never a partial list

#### Scenario: web-teacher-students/R1-S5 A failed refresh keeps the last list and count
- **GIVEN** the list and its count are shown and the teacher issues a link for a student, triggering a refresh
- **WHEN** the refresh fails
- **THEN** the last successful list and its count stay visible with an error alert and "Try again" in the list area, and the issued link row stays after its student and is not counted
- **AND** pressing that "Try again" keeps the alert, the button and focus on it while pending and after a repeated failure, and after success focus is on the h1, as in R1-S4
- **AND** when a student is added while that retry is pending, the old alert goes at once, and if the new load fails the alert returns with a "Try again" that is not marked `aria-disabled` and sends a request when pressed

#### Scenario: web-teacher-students/R1-S6 A student without a language
- **GIVEN** the backend returns a student without `nativeLanguage` and another with the code "sv", which the translation resources do not name
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the first student's language cell is empty and the second shows "sv"

#### Scenario: web-teacher-students/R1-S7 The page fits a phone screen
- **GIVEN** a student with a 40-character email and the time zone "America/Argentina/ComodRivadavia", and a link just issued for them
- **WHEN** `/teacher/students` is shown 360 CSS px wide in English and Russian, and then the "Add student" dialog is opened
- **THEN** the page has no horizontal scroll and every row's action is visible with its icon and word
- **AND** the dialog's fields and buttons fit the screen without horizontal scroll

#### Scenario: web-teacher-students/R1-S8 Only a teacher reaches the page
- **GIVEN** a logged-in student, a logged-in admin and a signed-out visitor, one at a time
- **WHEN** each opens `/teacher/students`
- **THEN** each goes where the guard sends their role or the login page, as for `/teacher`, and no student request is sent

#### Scenario: web-teacher-students/R1-S9 Session ends during an action
- **GIVEN** a link is shown on `/teacher/students`
- **WHEN** the teacher presses "Password reset link" on a row and the request gets 401
- **THEN** the login page is shown with the translated "your session has ended" message, and after logging in again the page is shown without the old link

#### Scenario: web-teacher-students/R1-S10 A failed refresh of an empty list shows no empty text
- **GIVEN** the list answered empty and is shown, and the teacher adds a student, answered with a link
- **WHEN** the list request that follows fails
- **THEN** the link is shown above the list with the "The students could not be loaded." alert and "Try again", with no "no students yet" message and no table, and the count stays 0
- **AND** in a control run where "Try again" is then answered with an empty list, the alert is gone and the "no students yet" message is shown

### Requirement: R5 Remove a student

Each student row SHALL also have a quiet "Remove" action, after "Password reset link", whose accessible name includes the student's name. It SHALL open a confirmation dialog that says what is deleted. Only a confirmed removal SHALL send `DELETE /api/teacher/students/{id}`, then drop the row and the student's link box, report the result and keep keyboard focus on the page. A 404 SHALL count as already removed; any other failure except a 401 (web-auth R6) SHALL stay in the dialog.

#### Scenario: web-teacher-students/R5-S1 The row action names the student
- **GIVEN** "Anna Smith" (with a password) and "Boris Ivanov" (without one) in the list
- **WHEN** `/teacher/students` is rendered in English and in Russian
- **THEN** each row has, after "Password reset link", a button with the `trash` icon (decorative) and the visible text "Remove" (Russian «Удалить из списка»), in the same quiet look as "Password reset link"
- **AND** the accessible names are "Remove: Anna Smith" and "Remove: Boris Ivanov" (Russian «Удалить из списка: Anna Smith»)

#### Scenario: web-teacher-students/R5-S2 The dialog says what is deleted and keeping is the safe choice
- **GIVEN** "Anna Smith" in the list, in English and, in a second run, in Russian
- **WHEN** the teacher presses her "Remove"
- **THEN** a modal dialog opens with the title "Remove Anna Smith?" (Russian «Удалить из списка: Anna Smith?») and no request is sent
- **AND** its text is "The student is removed from your list. Their course assignments, lesson access and answers, with their answer files, are deleted. If the student joins you again, none of the deleted data comes back. The student's account is not deleted."
- **AND** in Russian it is «Ученик будет удалён из вашего списка. Его прикрепления к курсам, доступ к урокам и ответы вместе с файлами ответов будут удалены. Если ученик снова присоединится к вам, ничего из удалённого не вернётся. Учётная запись ученика не удаляется.»
- **AND** the footer has "Keep student" («Оставить ученика») first, with the focus, and then the danger button "Remove student" («Удалить из списка»), the only danger button

#### Scenario: web-teacher-students/R5-S3 Cancelling sends nothing
- **GIVEN** the dialog for "Anna Smith" is open
- **WHEN** the teacher presses "Keep student", in a second run Escape, and in a third run the dialog's "Close"
- **THEN** the dialog closes, no `DELETE` is sent, her row stays and focus is on her "Remove"

#### Scenario: web-teacher-students/R5-S4 Confirming removes the student
- **GIVEN** "Anna Smith" and "Boris Ivanov" are listed, the dialog for "Anna Smith" is open, `DELETE` answers 204 and the next list request is held
- **WHEN** the teacher presses "Remove student"
- **THEN** exactly one `DELETE /api/teacher/students/{id}` with her id is sent, the dialog closes and, before the list answers, her row is gone and the count is 1
- **AND** a success message says "Anna Smith is removed from your students." (Russian «Ученик удалён из списка: Anna Smith.»)
- **AND** the list is requested again

#### Scenario: web-teacher-students/R5-S5 Focus after a removal
- **GIVEN** the students "Anna Smith", "Boris Ivanov" and "Carol White", in this order, and `DELETE` answers 204
- **WHEN** the teacher removes "Boris Ivanov", then "Carol White" (now the last row), then "Anna Smith" (the only student)
- **THEN** after the first removal focus is on the "Remove" of "Carol White" (the next row as displayed), after the second on the "Remove" of "Anna Smith" (the previous row, there being no next one)
- **AND** after the third the count is 0, the "no students yet" message is shown under the success message, there is no table and focus is on "Add student"
- **AND** in a second run "Zoe Young", just added and therefore shown first although the backend lists her last, is removed: focus is on the "Remove" of the row shown second, "Anna Smith"
- **AND** focus is never left on the page body

#### Scenario: web-teacher-students/R5-S6 The list fails to reload after a removal
- **GIVEN** `DELETE` answers 204 and the list request after it fails
- **WHEN** the teacher confirms the removal of "Anna Smith"
- **THEN** her row stays gone and the success message is shown together with the "The students could not be loaded." alert and "Try again"
- **AND** pressing "Try again" with a working list shows the list without the alert

#### Scenario: web-teacher-students/R5-S7 Only the removed student's link box closes
- **GIVEN** a password link for "Anna Smith" is shown; in a second run it is a link for a student just added, shown with the "Just added" badge; in a third run it is a link for "Boris Ivanov"
- **WHEN** the teacher removes "Anna Smith" (in the second run, the added student)
- **THEN** in the first two runs the link box is gone, also above the table, and in the third run the link of "Boris Ivanov" stays after his row

#### Scenario: web-teacher-students/R5-S8 The student was already removed
- **GIVEN** the dialog for "Anna Smith" is open with her link box shown behind it, and `DELETE` answers 404 `NOT_FOUND`
- **WHEN** the teacher presses "Remove student"
- **THEN** the dialog closes, her row and link box are gone, focus moves as in R5-S5 and the list is requested again
- **AND** an alert on the page says "This student is no longer in your list. The list has been updated." (Russian «Этого ученика больше нет в списке. Список обновлён.») and no success message is shown

#### Scenario: web-teacher-students/R5-S9 A failure stays in the dialog and can be retried
- **GIVEN** the dialog for "Anna Smith" is open and `DELETE` fails: without reaching the backend, in a second run with 500, in a third with 403 `CSRF_INVALID`
- **WHEN** the teacher presses "Remove student"
- **THEN** the dialog stays open with the translated message of the failure as an alert inside it, focus is on "Remove student", all its buttons are enabled and her row stays
- **AND** pressing "Remove student" again sends one more `DELETE`: a 204 ends as R5-S4, and a 404 (the first request had removed her) as R5-S8
- **AND** in a fourth run, where the first `DELETE` answers 401, instead the login page is shown with the translated "your session has ended" message and no error is shown in the dialog

#### Scenario: web-teacher-students/R5-S10 The request is sent once and the dialog stays while it runs
- **GIVEN** the dialog is open, in English and in Russian, and the answer to `DELETE` is held
- **WHEN** the teacher presses "Remove student", then presses it again and presses Escape twice
- **THEN** the button shows its busy label "Removing…" (Russian «Удаление…») with `aria-busy="true"` and is disabled, "Keep student" and "Close" are disabled, the dialog stays open and only one `DELETE` was sent

#### Scenario: web-teacher-students/R5-S11 Remove is disabled while a link request runs
- **GIVEN** the answer to a "Password reset link" request is held
- **WHEN** the teacher tries to press any row's "Remove"
- **THEN** every "Remove" is disabled, none shows a busy label and no dialog opens
- **AND** after the answer every "Remove" is enabled again

#### Scenario: web-teacher-students/R5-S12 Old messages are cleared
- **GIVEN** a removal message, or an alert from a refused link request, is shown on the page
- **WHEN** the teacher, in separate runs, presses a "Remove", presses a "Password reset link", or adds a student
- **THEN** the old message is gone

#### Scenario: web-teacher-students/R5-S13 Removal fits a phone screen
- **GIVEN** a student with a name of more than 100 characters including one unbroken word of 40, a 40-character email and the time zone "America/Argentina/ComodRivadavia"
- **WHEN** `/teacher/students` is shown 360 CSS px wide in English and Russian, and that student's "Remove" is pressed
- **THEN** neither the page nor the dialog has horizontal scroll, both row actions and the "Dictionary" link are visible with icon and word, and the dialog's title and both buttons can be reached, scrolling inside the dialog if needed
