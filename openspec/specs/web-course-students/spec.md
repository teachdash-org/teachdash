# web-course-students Specification

## Purpose
The teacher's work with the students of a course in the web client: assigning and unassigning them
on the course page, opening and closing lessons for them, and the results page of one student's
lesson, with each answer's result, the attempts used and the marker of an item hidden from
students. In English and Russian, on desktop and phones, and by keyboard.

## Requirements

### Requirement: R1 Assign and unassign students on the course page

The course page (web-content-structure R5) SHALL show, once the course and lessons have loaded, a "Students" section with the course's assigned students from `GET /api/teacher/courses/{courseId}/students`; a 404 there gives the page's not-found state. "Assign student" SHALL open a dialog with a native select of students not yet assigned and send `PUT`. "Unassign" SHALL open a confirmation dialog and send `DELETE` only on confirmation. The scenarios give errors, empty states and focus.

#### Scenario: web-course-students/R1-S1 The assigned students are listed under the lessons
- **GIVEN** the course "English B1" with three lessons, the browser time zone fixed to UTC (`timezoneId: 'UTC'`), and the backend returns, by name, the students "Anna Smith" with `assignedAt` 2026-12-01T10:00:00Z, "Boris Ivanov" with 2026-12-03T10:00:00Z and "Zed" with 2026-12-05T10:00:00Z
- **WHEN** the teacher opens `/teacher/courses/c1` at 64rem and wider
- **THEN** under the lessons table there is an `h2` "Students", then the button "Assign student" with a plus icon, placed before the table, then a table named "Assigned students" with the column headers Name and Actions and the rows in the order returned
- **AND** each row shows the name and under it the muted line, formatted by `Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'long' })` in the browser zone: "Assigned December 1, 2026", "Assigned December 3, 2026" and "Assigned December 5, 2026" (Russian «Дата прикрепления: 1 декабря 2026 г.», «Дата прикрепления: 3 декабря 2026 г.» and «Дата прикрепления: 5 декабря 2026 г.»), and the word button "Unassign" with the accessible name "Unassign: " followed by the name
- **AND** the section shows no student count and the lessons table, the header and "Add lesson" are unchanged
- **AND** the students' names are in regular weight (400), as the lesson titles above are, not the 600 of a main table's names

#### Scenario: web-course-students/R1-S2 The section waits for the course and the lessons
- **GIVEN** the course request and the lesson request are held, and in a second run only the students request is held after both have answered (the students request is a separate request with its own state, started after the course and the lessons answer)
- **WHEN** the teacher opens the course page
- **THEN** in the first run "Loading…" is the only body text under the header (web-content-structure R5-S3) and the page shows no "Students" heading, no "Assign student" button and no table
- **AND** in the second run the lessons table and "Add lesson" are already shown, the "Students" heading and "Loading…" are shown without the "Assign student" button or a table, and the button appears when the students request has answered
- **AND** when either the course request or the lesson request fails, the section is not shown and web-content-structure R5-S5 holds

#### Scenario: web-course-students/R1-S3 No student is assigned
- **GIVEN** the backend returns `[]` for the course's students
- **WHEN** the teacher opens the course page
- **THEN** the section shows the `h2`, the button "Assign student" and the plain text "No students assigned yet. Use the button above to assign the first one." (Russian «Ученики пока не прикреплены. Прикрепите первого кнопкой выше.»), with no table and no second "Assign student" button
- **AND** the text has no `role` and is not announced

#### Scenario: web-course-students/R1-S4 A failed load of the students can be retried
- **GIVEN** the course and the lessons load, and the students request fails with status 500
- **WHEN** the teacher opens the course page, then the backend recovers and the teacher presses "Try again"
- **THEN** the section shows the alert "The assigned students could not be loaded." with a separate secondary "Try again" button, with no "Assign student" button and no table, and the lessons table and "Add lesson" are shown and work, because the section's own request does not hold them
- **AND** while the retry is pending the button is busy and keeps focus, and after the answer the table and the "Assign student" button are shown and, when the teacher has not moved focus meanwhile, focus is on "Assign student"

#### Scenario: web-course-students/R1-S5 A 404 on the students request is the not-found state
- **GIVEN** the course and the lesson requests answer 200 and `GET /api/teacher/courses/c1/students` answers 404 `NOT_FOUND` after the lessons were shown, and in a second run the students request is held until a lesson dialog (rename or delete) is open or a lesson move request is held, then answers 404 `NOT_FOUND`
- **WHEN** the teacher opens the course page
- **THEN** the `h1` reads "Course", even though the lessons table was shown a moment before, the page shows the message and the "Go to courses" link of web-content-structure R5-S6 and no "Add lesson" button, no lessons table and no section
- **AND** a 401 on that request runs the session-ended flow of web-auth R6
- **AND** in the second run the not-found state replaces the page at once, the open dialog is gone, the late answer of the lesson request changes nothing, and focus is on the `h1` "Course" (web-content-structure R5-S6, as R1-S7)

#### Scenario: web-course-students/R1-S6 The assign dialog offers only students who are not assigned
- **GIVEN** the teacher has the students "Anna Smith", "Boris Ivanov", "Zed" and "Zed" (two students with the same name and the emails "zed1@example.com" and "zed2@example.com"), and "Anna Smith" is assigned to the course
- **WHEN** the teacher presses "Assign student"
- **THEN** a dialog titled "Assign a student" opens with a labelled native select "Student" with the placeholder "Choose a student…", the buttons "Cancel" and then the primary "Assign", and the list of the teacher's students is requested when the dialog opens
- **AND** the select offers "Boris Ivanov", "Zed (zed1@example.com)" and "Zed (zed2@example.com)" in name order, not "Anna Smith", and a name that occurs once has no email in its label
- **AND** while the list is loading the dialog shows "Loading…", "Assign" is disabled and focus is on "Cancel"; once the select appears focus moves to it if focus is on "Cancel" or on the "Try again" button that the select replaced, else it stays where it is
- **AND** with a teacher of 120 students, loaded in two pages by `listStudents()`, the select offers every student not assigned

#### Scenario: web-course-students/R1-S7 A student is assigned
- **GIVEN** the assign dialog is open and the backend answers the `PUT` with 204 and then the students list with the new student included
- **WHEN** the teacher chooses "Boris Ivanov" and presses "Assign"
- **THEN** the request is `PUT /api/teacher/courses/c1/students/{id}` with no body; after the 204 the dialog stays open with "Assign" busy (as R1-S9) and the page's lock stays held until the re-`GET` of the assigned list answers, then the dialog closes and the row "Boris Ivanov" is in the table in name order
- **AND** the status "Boris Ivanov is assigned to this course." (Russian «Ученик прикреплён к курсу: Boris Ivanov.») is shown above the table with `role="status"`, and focus returns to "Assign student"
- **AND** in a second run the `PUT` answers 204 and the students re-`GET` fails with status 500: the dialog closes when the re-`GET` answers, the status "Boris Ivanov is assigned to this course." is not shown, the section shows its load error with "Try again" (the assignment is not lost, the retry shows it), and focus is on "Try again"
- **AND** in a third run where the re-`GET` answers 404 `NOT_FOUND` the dialog closes and the page shows the not-found state of R1-S5

#### Scenario: web-course-students/R1-S8 Assigning without a choice is refused
- **GIVEN** the assign dialog is open with the select ready and nothing chosen
- **WHEN** the teacher presses "Assign"
- **THEN** no request is sent, the text "Choose a student." is shown under the select with an alert icon, the select has `aria-invalid="true"` and `aria-describedby`, and focus is on the select
- **AND** at 1280 and at 360 CSS px the label "Student" and the select stay where they were in the dialog when the text appears: their distance from the top of the dialog does not change

#### Scenario: web-course-students/R1-S9 The assign dialog is locked while the request runs and failures stay in it
- **GIVEN** the `PUT` request is held, and in a second run it fails with status 500
- **WHEN** the teacher chooses a student and presses "Assign"
- **THEN** while held, "Assign" is disabled, reads "Assigning…", has `aria-busy="true"` and keeps its width, "Cancel" and the close control are disabled and Escape does nothing
- **AND** in the second run the translated generic error is shown as an alert banner in the dialog, the dialog stays open, the choice stays, focus is on the "Assign" button that was pressed, and the table and the status are unchanged

#### Scenario: web-course-students/R1-S10 The student list of the dialog cannot be loaded or is empty
- **GIVEN** the teacher's students request fails with status 500 in one run, returns `[]` in a second run, and returns only students who are already assigned in a third run
- **WHEN** the teacher presses "Assign student"
- **THEN** in the first run the dialog shows an alert "Your students could not be loaded." and in its foot "Cancel" and then a secondary "Try again" in the place of "Assign", which reloads the list; "Cancel" is the only other button besides the close control, while the retry is pending "Try again" is busy and keeps focus, and after a successful retry the select is shown and focus is on the select, unless the teacher moved focus to the close control
- **AND** a retry that fails too sends one request, the alert stays, and focus is on "Try again" in the foot, not on `<body>`
- **AND** at 1280 and at 360 CSS px, in English and Russian, the dialog has the same height, and the top of its title and of its foot buttons is the same, while the list loads, with the select ready and on the load error; a foot button may shift sideways
- **AND** in the second run a neutral banner with `role="status"` reads "You have no students yet. Add a student on the Students page first.", followed by the link "Go to students" to `/teacher/students` and the single button "Close"
- **AND** in the third run a neutral banner with `role="status"` reads "All your students are already assigned to this course." with the single button "Close"
- **AND** in the second and third runs there is no select and no "Assign" button, and focus is on "Close" (not on the link, not on `<body>`); when the list answers with none or all-assigned after a retry or while focus was on "Cancel", focus is on "Close", unless the teacher moved focus to the close control
- **AND** a 200 whose list holds a malformed student (a null entry, no usable id (a non-empty string or a number), or a name, email or time zone that is not a string) is the load error of the first run: no select, never a partial list of students

#### Scenario: web-course-students/R1-S11 A student that no longer exists
- **GIVEN** the assign dialog is open and the `PUT` is answered with 404 `NOT_FOUND`, the course check `GET /api/teacher/courses/c1` answers 200 and the students list no longer holds that student
- **WHEN** the teacher chooses a student and presses "Assign"
- **THEN** the dialog stays open, shows the alert "This student no longer exists. The list has been updated.", the list of the dialog is requested again and the select is cleared, and focus is on the select
- **AND** in a second run where the course check also answers 404, the dialog closes and the page shows the not-found state of web-content-structure R5-S6 with the `h1` focused
- **AND** in a third run where the course check answers 500, the dialog stays open with the translated generic error as an alert banner, the choice is cleared, the message "This student no longer exists." is not shown, and focus is on the "Assign" button

#### Scenario: web-course-students/R1-S12 Cancel and Escape close the assign dialog without a request
- **GIVEN** the assign dialog is open
- **WHEN** the teacher presses "Cancel", in a second run presses Escape, and in a third run presses Escape twice
- **THEN** in every run the dialog closes, no `PUT` is sent, the table is unchanged, and focus is on "Assign student"
- **AND** in the third run the page stays usable after the second Escape
- **AND** when the dialog is closed while its student list is still loading, a late answer (success or failure) changes nothing and shows no error, and a dialog reopened meanwhile shows only the answer of its own request, never a list or an assigned set of the earlier one

#### Scenario: web-course-students/R1-S13 The unassign dialog asks first and puts the safe choice first
- **GIVEN** the table holds "Anna Smith"
- **WHEN** the teacher presses the "Unassign" button of "Anna Smith"
- **THEN** a dialog titled "Unassign Anna Smith?" opens with the text "The student no longer sees the course. Their lesson access and answers in this course, with their answer files, are deleted. If the course is assigned again, none of the deleted data comes back, and all lessons start closed." and the buttons "Keep student" (secondary) and then "Unassign student" (danger), and focus is on "Keep student"
- **AND** no request is sent, and on a screen below 64rem the buttons are stacked with "Keep student" first

#### Scenario: web-course-students/R1-S14 Keeping the student closes the dialog without a request
- **GIVEN** the unassign dialog is open
- **WHEN** the teacher presses "Keep student", and in a second run presses Escape
- **THEN** in both runs the dialog closes, no request is sent, the table is unchanged, and focus is on the "Unassign" button that opened it

#### Scenario: web-course-students/R1-S15 An unassigned student is removed and focus moves on
- **GIVEN** the table holds "Anna Smith", "Boris Ivanov" and "Zed", and the backend answers the `DELETE` with 204
- **WHEN** the teacher unassigns "Boris Ivanov"
- **THEN** the request is `DELETE /api/teacher/courses/c1/students/{id}`, the dialog closes, the row is removed at once without a reload, and the status "Boris Ivanov is unassigned from this course." is shown above the table with `role="status"`
- **AND** the status sits above the table; after unassigning the only student, with no table, it sits between "Assign student" and the empty text
- **AND** focus is on the "Unassign" button of "Zed", the row that took its place
- **AND** after unassigning the last row focus is on the "Unassign" button of the row before it, and after unassigning the only student focus is on "Assign student" and the empty text is shown

#### Scenario: web-course-students/R1-S16 The unassign dialog is locked while the request runs and failures stay in it
- **GIVEN** the `DELETE` request is held, and in a second run it fails with status 500
- **WHEN** the teacher presses "Unassign student"
- **THEN** while held, "Unassign student" is disabled, reads "Unassigning…", has `aria-busy="true"` and keeps its width, "Keep student" and the close control are disabled and Escape does nothing
- **AND** in the second run the generic error banner is shown in the dialog, the dialog stays open, the row stays, no status is shown, and focus is on the "Unassign student" button that was pressed

#### Scenario: web-course-students/R1-S17 A student who is already unassigned
- **GIVEN** the backend answers the `DELETE` with 404 `NOT_FOUND`
- **WHEN** the teacher confirms the unassignment
- **THEN** the dialog closes, the row is removed without a reload, and the message "This student is no longer assigned. The list has been updated." is shown above the table as an alert (with no table left, between "Assign student" and the empty text)
- **AND** focus is on the "Unassign" button of the next row, else the previous row, else "Assign student"

#### Scenario: web-course-students/R1-S18 Row actions are ignored while a request runs
- **GIVEN** a lesson position request (a move or a delete of a lesson) is held, and in a second run the `PUT` of an assignment answered 204 and the re-`GET` of the assigned list is held
- **WHEN** in the first run the teacher presses "Assign student" or a row's "Unassign"; in the second run the teacher looks at the page
- **THEN** in the first run no dialog opens and no second request is sent, and the buttons are not disabled
- **AND** in the second run the assign dialog is still open with "Assign" busy, "Cancel" and the close control disabled and Escape doing nothing (R1-S9), and the page behind it is inert, so no lesson button, "Assign student" or "Unassign" can be pressed until the re-`GET` settles (rows, load error or not-found as R1-S7)
- **AND** the lessons and the students share the same lock (the one `actionLock` ref of the page), so a dialog of the students section can never overlap a lesson action, and the lock stays held from the `PUT` until the re-`GET` settles

#### Scenario: web-course-students/R1-S19 The status of the section is replaced by the next action
- **GIVEN** the status "Boris Ivanov is assigned to this course." is shown in the section
- **WHEN** the teacher presses "Assign student" (the press opens the dialog) or an "Unassign" button, and in a second run presses a lesson action such as "Down", and in a third run moves a lesson and the lessons reload
- **THEN** in the first run the status of the section is cleared when the press opens the dialog, as for the lessons (web-content-structure R6-S14), and a later status or alert (including the alert of R1-S17) replaces the earlier one, so the page never shows two messages of the section and the lessons status at once
- **AND** in the second run the section's status is cleared and the lessons status shows
- **AND** in the third run the lesson reload does not request the students again: the rows, the status and the section's state are unchanged
- **AND** with a table the status sits above the table, with no table it sits between the button and the empty text

#### Scenario: web-course-students/R1-S20 The session ends during a request
- **GIVEN** a logged-in teacher with the assign dialog open, and in a second run the unassign dialog open
- **WHEN** the `PUT`, the `DELETE`, the students list request or the dialog's student list request is answered with 401, one per run
- **THEN** in every run the session-ended flow of web-auth R6 runs and the login page is shown, with no dialog left open over it

### Requirement: R2 The course students in Russian, on phones and by keyboard

With the UI language `ru` the section, both dialogs and their messages SHALL show Russian text that follows `design-code.md` "Copy and languages", in neutral tone. The section and the dialogs SHALL fit 360 CSS px in both languages and work at 200% zoom. The dialogs SHALL be native `<dialog>` elements, reachable and closable by keyboard, returning focus to their opener, and every control SHALL be reachable by keyboard in a meaningful order. Plural and number forms follow web-client R15 and R16.

#### Scenario: web-course-students/R2-S1 The section and dialogs read in Russian
- **GIVEN** the UI language is `ru`, the browser time zone fixed to UTC, the course "Английский B1" with the assigned students «Анна Иванова» (`assignedAt` 2026-12-01T10:00:00Z) and «Борис Петров» (2026-12-03T10:00:00Z), and the teacher's student «Вера Сидорова» not assigned
- **WHEN** the teacher opens the course page, the assign dialog, an assign without a choice, an assign, an unassign dialog, an unassign, an unassign answered with 404, an assign answered with 404, and the empty and all-assigned states of the assign dialog
- **THEN** the section reads «Ученики», the button «Прикрепить ученика», the table is named «Прикреплённые ученики» with the columns «Имя» and «Действия», each row shows the line «Дата прикрепления: 1 декабря 2026 г.» (and «Дата прикрепления: 3 декабря 2026 г.») and the button «Открепить» with the accessible name «Открепить: » and the student's name
- **AND** the assign dialog reads «Прикрепление ученика», the field «Ученик» with the placeholder «Выберите ученика…», the error «Выберите ученика.», and the buttons «Отмена» and «Прикрепить», busy «Прикрепление…»
- **AND** the unassign dialog reads «Открепить ученика: Анна Иванова?» with the text «Ученик больше не будет видеть курс. Его доступ к урокам и ответы в этом курсе вместе с файлами ответов будут удалены. Если снова прикрепить ученика к курсу, ничего из удалённого не вернётся, и все уроки будут закрыты.», the buttons «Оставить ученика» and «Открепить ученика», busy «Открепление…»
- **AND** the statuses read «Ученик прикреплён к курсу: …» and «Ученик откреплён от курса: …», the gone messages «Этого ученика больше нет. Список обновлён.» and «Этот ученик уже не прикреплён. Список обновлён.»
- **AND** the empty section text reads «Ученики пока не прикреплены. Прикрепите первого кнопкой выше.», the load errors «Не удалось загрузить прикреплённых учеников.» and «Не удалось загрузить список учеников.», the dialog banners «Учеников пока нет. Сначала добавьте ученика на странице «Ученики».» with the link «К списку учеников», «Все ваши ученики уже прикреплены к этому курсу.» with «Закрыть», and no text is English

#### Scenario: web-course-students/R2-S2 The section and dialogs fit a phone in both languages
- **GIVEN** the UI language is `en` in one run and `ru` in another, at 360 CSS px, with a student whose 60-letter Cyrillic name has no spaces and a student with a short name
- **WHEN** the teacher opens the course page, the assign dialog with the select open and with a field error, the unassign dialog and the empty and error states of the section and the dialog, after an assign and after an unassign of the long-named student
- **THEN** in every case the page has no horizontal scroll, the long name wraps and is never truncated, in the table, in the dialog title "Открепить ученика: <name>?" and in the status banner "Ученик откреплён от курса: <name>.", the dialog fits the screen and scrolls inside itself when it is taller than the viewport, and the dialog buttons are stacked with "Cancel" or the safe choice above the primary or danger button
- **AND** the section is one column with the `h2`, the button under it, and each row shows the name, the date line and then the "Unassign" button on its own line
- **AND** in `ru` with the main container 72rem or less and the window 64rem or wider, the single «Открепить» button sits under the name (the `primary-fit` shape rule applies as it is, decided), and with a wider main container it sits beside the name
- **AND** the last row is not hidden by the fixed tab bar, and the arrow of the native select is inset like text

#### Scenario: web-course-students/R2-S3 Keyboard order, Escape and focus return
- **GIVEN** a teacher on the course page with two lessons and two assigned students, at 64rem and wider, and in a second run below 64rem
- **WHEN** the teacher tabs from the top of the page, opens each dialog with Enter and closes it with Escape
- **THEN** the order is the page controls of web-content-structure R8-S3, the lesson rows' buttons, then "Assign student", then each student row's name link and then its "Unassign", then the tab bar below 64rem
- **AND** in the assign dialog the order is the close control, the select, "Cancel" and "Assign", and focus does not leave an open dialog by Tab
- **AND** after Escape or "Cancel" focus returns to "Assign student", and after Escape or "Keep student" on the unassign dialog it returns to the "Unassign" button that opened it

#### Scenario: web-course-students/R2-S4 The section works at 200% zoom
- **GIVEN** a course page with assigned students, at 200% browser zoom
- **WHEN** the teacher uses the section and opens each dialog
- **THEN** the page has no horizontal scroll and no control or text is clipped

### Requirement: R3 Open and close lessons for one student
Each student's name in the course page's Students section (R1) SHALL link to `/teacher/courses/{courseId}/students/{studentId}`, listing the course's lessons for that student, each with a "Closed" badge or hidden "Open", "Results" (R5), a button "Open" or "Close" and "All students" (R13), under the link "Homework" (web-homework R4). Lessons SHALL show only once the student's name is known. A press SHALL send `PUT` or `DELETE`, one at a time, and change the row after the 204.

#### Scenario: web-course-students/R3-S1 The lessons of one student are listed with their access
- **GIVEN** the course "English B1" (id `c1`) with the assigned students "Anna Smith" (id `s1`) and "Boris Ivanov", and the backend returns for `s1`, in this order, the lessons "Greetings" (position 1, closed), "At the market" (position 2, open since 2026-12-02T10:00:00Z) and "Past simple" (position 3, closed)
- **WHEN** the teacher opens `/teacher/courses/c1` at 64rem and wider and activates the link "Anna Smith" in the Students table
- **THEN** the address is `/teacher/courses/c1/students/s1`, the request is `GET /api/teacher/courses/c1/students/s1/lessons`, the one `h1` reads "Lessons for Anna Smith" and has focus, and the rail item "Courses" has `aria-current="page"`
- **AND** a table named "Lessons of the course" has the column headers Lesson and Actions (no Access column) and the rows in the order returned; each row shows its position number in muted text before the title
- **AND** the rows "Greetings" and "Past simple" show the badge "Closed" with the `lock` icon on the title line after the title and the button "Open" with the accessible name "Open lesson: " followed by the title; the row "At the market" shows no badge, has the visually hidden word "Open" after its title (read by a screen reader, not seen) and the button "Close" with the accessible name "Close lesson: At the market"
- **AND** every row also shows the link "Results" with the accessible name "Results: " followed by the title, before the button in the same actions cell (R5-S1), and after that button a button "All students" with the accessible name "All students: " followed by the title (R13-S1)
- **AND** the header holds the buttons "Open all" and "Close all" (R12-S1), and the page has no primary button, no switch or checkbox, no count of open lessons, and no `aria-pressed` on the row buttons, and on this width no link back to the course is shown in the page body: the only links in the page body are the link "Homework" (web-homework R4) and the three "Results" links

#### Scenario: web-course-students/R3-S2 The student's name in the Students table is a link and nothing else about the row changes
- **GIVEN** the course page at 64rem and wider with the students "Anna Smith" (assigned 2026-12-01T10:00:00Z, browser zone UTC) and "Boris Ivanov"
- **WHEN** the teacher looks at the Students table and tabs through it
- **THEN** each name is a link in accent text with the page's link underline offset, whose address is `/teacher/courses/c1/students/` followed by the student's id; the muted "Assigned December 1, 2026" line and the muted "Unassign" button with the accessible name "Unassign: Anna Smith" are unchanged
- **AND** the tab order in a row is the name link, then "Unassign"
- **AND** the link carries the router state `{title: "Anna Smith", courseTitle: "English B1"}` and the key `userId` (the signed-in teacher's id, web-client R49), so the target page shows the name and the course title without a lookup

#### Scenario: web-course-students/R3-S3 A page opened without the link finds the name itself
- **GIVEN** the teacher opens `/teacher/courses/c1/students/s1` directly (a pasted address, so there is no router state), the backend returns "Anna Smith" with id `s1` and "Boris Ivanov" from `GET /api/teacher/courses/c1/students`, and the lessons request answers 200
- **WHEN** the page loads, with the lessons request answered before the students request in one run
- **THEN** the page requests the lessons and the course's students once each, together; until both have answered it shows the loading state of R3-S4 (the `h1` reads "Lessons", never another student's name, and no table or row button is shown); then the `h1` reads "Lessons for Anna Smith", taken from the entry whose id is `s1`, and the table is shown
- **AND** in a second run where the students request fails with status 500 the page shows the load error of R3-S4 with "Try again" and no table, and "Try again" requests both again
- **AND** in a third run where the students request answers 200 without `s1`, and in a fourth where the students request answers 404 `NOT_FOUND`, the page shows the not-assigned state of R3-S9
- **AND** when the signed-in teacher's own router state (web-client R49) holds a name the students request is not made, and on the phone title bar the parent line and the back button's label are the course title from that state or, without one, the word "Course"

#### Scenario: web-course-students/R3-S4 The lessons are loading, or cannot be loaded and can be retried
- **GIVEN** the lessons request is held in one run and fails with status 500 in a second run (the students lookup of R3-S3 failing with a status other than 404 gives the same state)
- **WHEN** the teacher opens the student's lessons page
- **THEN** in the first run the `h1` and the text "Loading…" in the body are shown, with no table
- **AND** in the second run an alert "The lessons could not be loaded." is shown with a separate secondary "Try again" button and no table
- **AND** when the teacher presses "Try again" the button is busy and keeps focus while the request is pending; after a successful answer the table is shown and, when the teacher has not moved focus meanwhile, focus is on the `h1`; after another failure the alert stays and, on the same condition, focus stays on "Try again"

#### Scenario: web-course-students/R3-S5 A course without lessons
- **GIVEN** the backend returns `[]` for the student's lessons
- **WHEN** the teacher opens the page
- **THEN** the page shows the plain text "This course has no lessons yet. Add a lesson on the course page." and the link "Go to the course" to `/teacher/courses/c1`, with no table and no button besides the link
- **AND** the text has no `role` and is not announced

#### Scenario: web-course-students/R3-S6 A closed lesson is opened after the backend answers
- **GIVEN** the lesson "Greetings" is closed for "Anna Smith" and the `PUT` request is held, then answers 204
- **WHEN** the teacher presses "Open" on the row "Greetings"
- **THEN** the request is `PUT /api/teacher/courses/c1/students/s1/lessons/{lessonId}/access` with no body and the CSRF header; while it is held the pressed button keeps its word "Open" and its focus, has `aria-disabled="true"` (not the native `disabled` attribute) and is dimmed, the row still shows the badge "Closed", and the status line above the table, `role="status"`, reads "Opening Greetings…"
- **AND** after the 204 the badge is gone, the row has the visually hidden word "Open" after its title, the button reads "Close" with the accessible name "Close lesson: Greetings", the status "Greetings is open." replaces the pending status and the other rows are unchanged
- **AND** focus is on the button of the same row, never on `<body>` (at no moment during the request), and the list is not requested again

#### Scenario: web-course-students/R3-S7 An open lesson is closed after the backend answers
- **GIVEN** the lesson "At the market" is open for "Anna Smith" and the `DELETE` request is held, then answers 204
- **WHEN** the teacher presses "Close" on the row "At the market"
- **THEN** the request is `DELETE /api/teacher/courses/c1/students/s1/lessons/{lessonId}/access`; while it is held the pressed button keeps its word "Close" and its focus, has `aria-disabled="true"` (not native `disabled`) and is dimmed, the row shows no badge, and the status line reads "Closing At the market…" with `role="status"`
- **AND** after the 204 the badge "Closed" with the `lock` icon is shown after the title, the hidden word "Open" is gone, the button reads "Open" with the accessible name "Open lesson: At the market", the status "At the market is closed." replaces the pending status, and focus is on the button of the same row

#### Scenario: web-course-students/R3-S8 Only one request runs at a time and the next press replaces the status
- **GIVEN** a `PUT` for the row "Greetings" is held, and in a second run the status "Greetings is open." is shown
- **WHEN** in the first run the teacher presses "Open" on "Past simple" or "Close" on "At the market" (Enter or Space on a focused button) and the held request then answers 204; in the second run the teacher presses a button of another row
- **THEN** in the first run every row button has `aria-disabled="true"` and none is natively disabled, the second press sends no request, changes nothing and moves no focus, and after the 204 only the row "Greetings" has changed and no button is `aria-disabled`
- **AND** in the second run the earlier status is cleared when the press starts, the pending status shows in its place and the answer shows only its own status, so the page never shows two statuses or a status with a failure banner

#### Scenario: web-course-students/R3-S9 The student is no longer assigned
- **GIVEN** the lessons request answers 404 `NOT_FOUND` (the student was unassigned, the course or the student does not exist, or the id is malformed such as `not-a-uuid`)
- **WHEN** the teacher opens the page, and in a second run presses "Open" on a row, the `PUT` answers 404 and the reload of the list answers 404; and in a third run the teacher opens the address directly, the name comes from the students lookup of R3-S3, and after the student is unassigned elsewhere presses "Open" with the same two 404 answers
- **THEN** in every run the page shows the alert "This student is no longer assigned to this course." and the link "Go to the course" to `/teacher/courses/c1`, with no table and no "Open" or "Close" button
- **AND** in the second and third runs the table is replaced and focus is on the `h1`; when the not-found state answers the first load (a pasted address or a reload) the app moves no focus, as web-client R36-S17 says, while a view change from the name link focuses the `h1`
- **AND** the `h1` reads "Lessons" in every run, also when the name was known from the link or from the students lookup, and no student's name is shown anywhere on the page

#### Scenario: web-course-students/R3-S10 A lesson that no longer exists
- **GIVEN** the lesson "Greetings" was deleted in another tab, so the `PUT` answers 404 `NOT_FOUND`, and the reload of the list answers 200 without it
- **WHEN** the teacher presses "Open" on the row "Greetings"
- **THEN** the page requests the list again, the row "Greetings" is gone, the other rows show the reloaded access, and the alert "This lesson no longer exists. The list has been updated." is shown above the table with no success status
- **AND** focus is on the button of the next row that took its place, else of the row before it, else on the `h1` when no lesson is left (the page then shows the text of R3-S5)
- **AND** in a second run where the lesson "At the market" was deleted and the `DELETE` (close) answers 404 `NOT_FOUND`, the outcome is the same as for the `PUT`
- **AND** in a third run where the reload answers 500 instead, the rows stay as they were, the alert shows the translated generic error, and focus is on the button that was pressed
- **AND** in a fourth run where the 404 has another cause and the reload answers 200 with the pressed lesson still listed, the rows show the reloaded state, the alert shows the translated generic error (not "This lesson no longer exists"), and focus is on the button that was pressed

#### Scenario: web-course-students/R3-S11 A failed press changes nothing
- **GIVEN** the `PUT` request for the row "Greetings" fails with status 500, and in a second run the `DELETE` for "At the market" fails with status 403 `CSRF_INVALID`
- **WHEN** the teacher presses "Open" on "Greetings", and in the second run "Close" on "At the market"
- **THEN** in each run the page shows the translated error as an alert banner above the table, the row keeps its badge and its button word, no success status is shown, and focus is on the button that was pressed
- **AND** no row button is `aria-disabled` any more and a new press sends a new request; the next press clears the banner when it starts

#### Scenario: web-course-students/R3-S12 The phone back button leads to the course
- **GIVEN** the student's lessons page is open below 64rem, reached from the course page's link
- **WHEN** the teacher presses the back button of the title bar
- **THEN** the title bar shows the back button with the course title as its parent line, the address becomes `/teacher/courses/c1` and focus is on that page's `h1`
- **AND** at 64rem and wider the page has no back button and no link to the course besides the not-assigned, no-lessons states (the only links in the page body are the link "Homework" and the "Results" links of the rows), and the rail item "Courses" is current

#### Scenario: web-course-students/R3-S13 The session ends during a request
- **GIVEN** a logged-in teacher on the student's lessons page, in one run with the lessons request answered with 401 and in a second run with the `PUT` of a row answered with 401
- **WHEN** the page loads or the teacher presses "Open"
- **THEN** in both runs the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-course-students/R3-S14 Only a teacher gets the page
- **GIVEN** a signed-in admin in one run, a signed-in student in a second run and a signed-out visitor in a third
- **WHEN** the person opens `/teacher/courses/c1/students/s1`
- **THEN** as for every route under `/teacher` (web-auth R2-S1 and R2-S4), the admin is sent to `/admin`, the student to `/student` and the visitor to the login page, and no lessons or students request for the course is made in any run

#### Scenario: web-course-students/R3-S15 A retry leaves focus where the teacher moved it
- **GIVEN** the lessons request failed and the retried one is held, answering 200 in one run, 500 in a second and 404 `NOT_FOUND` in a third
- **WHEN** the teacher presses "Try again", moves focus to the "Courses" link of the rail while the request runs, and the answer then arrives
- **THEN** focus stays on "Courses"
- **AND** the first run shows the table, the second the load-error alert with "Try again", and the third the not-assigned alert of R3-S9

### Requirement: R4 The student's lessons page in Russian, on phones and by keyboard

With the UI language `ru` the page and its messages SHALL show Russian text that follows `design-code.md` "Copy and languages", in neutral tone. The page and the Students table's name links SHALL fit 360 CSS px in both languages and work at 200% zoom. Every control SHALL be a native element, reachable by keyboard in a meaningful order, with focus visible.

#### Scenario: web-course-students/R4-S1 The page reads in Russian
- **GIVEN** the UI language is `ru`, the course "Английский B1" and the student «Анна Иванова» with the lessons «Приветствия» (closed), «На рынке» (open) and «Прошедшее время» (closed), reached from the link on the course page
- **WHEN** the teacher opens the page, opens «Приветствия», closes «На рынке», and in other runs sees the load error, the empty course, the not-assigned state, the lesson-gone alert and a failed press
- **THEN** the `h1` reads «Уроки ученика: Анна Иванова» (without the name, «Уроки»), the table is named «Уроки курса» with the columns «Урок» and «Действия», the badge reads «Закрыт» after the title, the visually hidden word of an open row reads «Открыт», and the link above the table reads «Задания», the buttons read «Открыть» and «Закрыть» with the accessible names «Открыть урок: » and «Закрыть урок: » and the lesson title
- **AND** the pending statuses read «Открытие урока: Приветствия…» and «Закрытие урока: На рынке…», the statuses «Урок открыт: Приветствия.» and «Урок закрыт: На рынке.», the load error «Не удалось загрузить уроки.» with «Повторить попытку», the empty text «В курсе пока нет уроков. Добавьте урок на странице курса.» with the link «К курсу», the not-assigned alert «Ученик больше не прикреплён к этому курсу.», and the gone alert «Этого урока больше нет. Список обновлён.»
- **AND** no text on the page is English

#### Scenario: web-course-students/R4-S2 The page fits a phone in both languages
- **GIVEN** the UI language is `en` in one run and `ru` in another, at 360 CSS px, with a student whose name is 60 Cyrillic letters without spaces and a lesson whose title is 60 Cyrillic letters without spaces, and the course page's Students table holding that student
- **WHEN** the teacher opens the course page, follows the student's name link, opens a lesson and closes it, and sees the load error, the empty state and the not-assigned state
- **THEN** in every case the page has no horizontal scroll, the long name wraps and is never truncated in the Students table, in the `h1`, in the title bar and in the status line, and the long lesson title wraps in its row and in the pending status and the status and in the accessible names of the link and of both buttons
- **AND** the link "Homework" («Задания») stands whole on its own line above the total and the table
- **AND** each row is a block: the title with its position number and, when closed, the badge after the title (wrapping under it when narrow), and, on their own line, the link "Results", the word button and the button "All students" (wrapping under each other only when the line is too narrow), and a long pending status wraps instead of widening the page
- **AND** the last row is not hidden by the fixed tab bar

#### Scenario: web-course-students/R4-S3 Keyboard order and focus
- **GIVEN** the student's lessons page with three lessons, at 64rem and wider, and in a second run below 64rem
- **WHEN** the teacher tabs from the top of the page and presses Enter or Space on a row button
- **THEN** the order is the page controls of the app frame, then "Open all" and "Close all" (R12), then the link "Homework", then, for each row from the first to the last, the link "Results", the row button and "All students", then the tab bar below 64rem; each link and button shows the `:focus-visible` outline and is reached by Tab only once, also while another request runs (the buttons are `aria-disabled`, not natively disabled; the links never are)
- **AND** pressing Enter or Space on "Open" or "Close" starts one request, and after the answer focus is on the same row's button, so the teacher can press again with the keyboard
- **AND** after the link on the course page is activated by Enter, focus is on the `h1` of the new page

#### Scenario: web-course-students/R4-S4 The page works at 200% zoom
- **GIVEN** the student's lessons page with lessons, a status line and an error banner, at 200% browser zoom
- **WHEN** the teacher uses the page and the Students table's links
- **THEN** the page has no horizontal scroll and no control or text is clipped

### Requirement: R5 The Results link and the results page of one student's lesson

Each row of the student's lessons page (R3) SHALL hold a link "Results" to `/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}`, a page for teachers only that reads that lesson's answers and shows them (R6) below the list to check (R9). The heading and the back link take the lesson title and the student's name from the router state only. The scenarios give the states, access, languages, phones, keyboard and the whole flow.

#### Scenario: web-course-students/R5-S1 Every row has the link "Results" before its button
- **GIVEN** (Playwright against the real backend; a Vitest test of `StudentLessonsPage` with a memory router and a held `PUT` for the router state and the last point) the course "English B1" (id `c1`), the UI language `en`, 64rem and wider and in a second run 360 CSS px, and the student "Anna Smith" (id `s1`) with the lessons "Greetings" (closed, never opened), "At the market" (open) and "Past simple" (closed)
- **WHEN** the teacher opens `/teacher/courses/c1/students/s1`
- **THEN** the actions cell of each of the three rows holds, in the one row of controls and in this order, a link with the word "Results" and the accessible name "Results: Greetings", "Results: At the market" or "Results: Past simple", then the button "Open" or "Close" of R3-S1, and then the button "All students" of R13-S1; closed and never-opened lessons have the link too
- **AND** the link is an `a` element with the address `/teacher/courses/c1/students/s1/lessons/` followed by the lesson's id, has no icon, the muted look (muted text colour, `--control-height` high, the text colour on hover only where the device can hover) and the global focus ring, and both buttons beside it keep their muted look
- **AND** the link carries the router state `{lessonTitle: "Greetings", studentName: "Anna Smith"}` (the lesson's own title and the student's name), the keys `lessonTitle`, `studentName` and `userId` (the signed-in teacher's id, web-client R49) only
- **AND** while the `PUT` or `DELETE` of a row is held, the link is not `aria-disabled` and a press on it still navigates, and the pending row's button keeps R3-S6 and R3-S8

#### Scenario: web-course-students/R5-S2 Activating the link opens the results page with the names from the state
- **GIVEN** (Playwright against the real backend) the student "Anna Smith" has answered the gap-fill item of the open lesson "Greetings" (course `c1`, student `s1`), UI language `en`, 64rem and wider
- **WHEN** the teacher opens the student's lessons page and activates the link "Results: Greetings" by a click, and in a second run by Enter
- **THEN** in both runs the address is `/teacher/courses/c1/students/s1/lessons/{lessonId}`, the page requests `GET /api/teacher/courses/c1/students/s1/lessons/{lessonId}/answers` once, the course once and `GET /api/teacher/courses/c1/students/s1/answers/unchecked` once, the one `h1` reads "Results: Greetings" and has focus, and the rail item "Courses" has `aria-current="page"`
- **AND** above the `h1` a back link reads "Back: Anna Smith" and leads to `/teacher/courses/c1/students/s1`, the page is the reading layout of the lesson pages (a white reading area with a `--reading-width` column), and no table is shown
- **AND** the page makes no request for the student's lessons and none for the course's students

#### Scenario: web-course-students/R5-S3 A modified click opens the page in a new tab
- **GIVEN** (Playwright against the real backend, on the Chromium projects: WebKit opens no tab on a modified click) the student's lessons page of R5-S2
- **WHEN** the teacher clicks "Results: Greetings" with Ctrl or Cmd held, and in a second run with the middle button
- **THEN** in both runs a new tab opens with the address of R5-S2 and the page of R5-S4 (no names), and the first tab stays on the student's lessons page with its rows unchanged

#### Scenario: web-course-students/R5-S4 A pasted address and a reload
- **GIVEN** (Playwright against the real backend) the answered lesson "Greetings" of "Anna Smith" as in R5-S2, UI language `en`
- **WHEN** the teacher opens the results address directly (a pasted address has no router state), and in a second run opens it from the link and then reloads the page
- **THEN** in the first run the page requests the answers, the course and the list to check (R9) once each, together, and no other request to `/api/teacher` is made; the `h1` reads "Results" before and after the answers arrive, never a student's name or another lesson's title, the back link reads "Back: Lessons" and leads to `/teacher/courses/c1/students/s1`, the items of R6 are shown, and below 64rem the title bar has the back button named "Back: Lessons" and the parent line "Lessons" (`lessonAccess.titleFallback`, as R3-S3 shows "Course")
- **AND** in the second run, after the reload, the `h1` still reads "Results: Greetings" and the back link "Back: Anna Smith" (the browser keeps the history state across a reload)
- **AND** in a Vitest test each key of the signed-in teacher's own router state (web-client R49) is read on its own: a `lessonTitle` or a `studentName` that is missing, empty or not a string is ignored and its fallback of the first run is shown, so such a state with a valid `studentName` and no `lessonTitle` gives the `h1` "Results" and the back link "Back: Anna Smith", and the reverse gives "Results: Greetings" and "Back: Lessons"
- **AND** a first load moves no focus (web-client R36-S17)

#### Scenario: web-course-students/R5-S5 The answers are loading
- **GIVEN** (Playwright with `page.route` holding the answers request, and in a third run only the list request of R9) the results page opened from the link in one run and by a pasted address in a second, UI language `en`
- **WHEN** the page loads
- **THEN** the `h1` reads "Results: Greetings" (first run) or "Results" (second run), the back link is shown, and the body text "Loading…" is shown with no items, no "To check" section, no "No answers yet." and no alert
- **AND** after the held request answers the items are shown, the `h1` is unchanged, and no focus moves

#### Scenario: web-course-students/R5-S6 The results cannot be loaded and the load can be retried
- **GIVEN** (Playwright with `page.route`) the answers request fails with status 500, and in the first run the next request answers 200 with one answered item, in a second run it fails again, and in a third run it answers 404 `NOT_FOUND`
- **WHEN** the teacher opens the results page from the link and presses "Try again"
- **THEN** the page shows the `h1`, the back link and an alert "The results could not be loaded." with a separate secondary "Try again" button, no items and no "To check" section
- **AND** while the retry is pending the button is busy (`aria-disabled="true"`, not natively disabled) and keeps focus; in the first run the item is shown and, when the teacher has not moved focus meanwhile, focus is on the `h1`; in the second run the alert stays and, on the same condition, focus stays on "Try again"
- **AND** in the third run the page shows the not-found state of R5-S7 and, when the teacher has not moved focus meanwhile, focus is on the `h1`

#### Scenario: web-course-students/R5-S7 Not found is one state for every cause
- **GIVEN** (Playwright against the real backend) teacher A's course `c1` with the student "Anna Smith" and the lesson "Greetings", UI language `en`, and the answers request answered 404 `NOT_FOUND` in each of the first four runs: the student was unassigned after the teacher opened the student's page; the lesson was deleted; teacher B (who owns neither) opens the address of teacher A; the address has the malformed lesson id `not-a-uuid`; and in a fifth run the answers request answers 200 with one answered item and the course read answers 404 (as R6-S8 run 4); a sixth run repeats the first at 360 CSS px
- **WHEN** the teacher presses "Results: Greetings" (the first, second and sixth runs) or opens the address (the others)
- **THEN** in every run the page shows the alert "These results are not available. The student may have been unassigned or the lesson removed." and the link "Go to the course" to `/teacher/courses/c1`, no items (the answered item of the fifth run is not shown), no "To check" section and no "No answers yet.", and the `h1` reads "Results" even when the router state holds a title, and no title or name of teacher A's data is shown to teacher B
- **AND** at 64rem and wider the back link reads "Back: Lessons", and below 64rem there is no back link, the parent line reads "Lessons" and the back button is named "Back: Lessons": no student's name is shown, also to the teacher who opened the page from the link
- **AND** when the page was reached from the link, focus is on the `h1`; on a first load (a pasted address) the app moves no focus

#### Scenario: web-course-students/R5-S8 A lesson without answers
- **GIVEN** (Playwright against the real backend) "Anna Smith" has answered nothing in the open lesson "Greetings", and in a second run in the closed lesson "Past simple" (the endpoint answers 200 `[]`), and in a third run she answered "Past simple" while it was open and the teacher then closed it (a student cannot answer a closed lesson; the answers endpoint still returns the entries, answers R9-S3)
- **WHEN** the teacher opens the results page from the link
- **THEN** in the first two runs the page shows the `h1`, the back link, the "To check" section (R9) and, under it, the plain text "No answers yet." in the reading column, and the text element itself has no `role`, no icon, no control, no table and no image, and the text is not announced
- **AND** in the third run the closed lesson's items are shown as in an open one

#### Scenario: web-course-students/R5-S9 The way back
- **GIVEN** (Playwright against the real backend) the results page opened from the link, UI language `en`, at 64rem and wider and in a second run below 64rem
- **WHEN** the teacher presses the back link, and in the second run the back button of the title bar
- **THEN** the address becomes `/teacher/courses/c1/students/s1`, the page shows the lessons of R3 and focus is on its `h1` "Lessons for Anna Smith"
- **AND** below 64rem the title bar shows the back button named "Back: Anna Smith", the parent line "Anna Smith" and the `h1`, and no back link is shown in the page body
- **AND** the back link and the back button carry no router state, so the student's page runs the lookup of R3-S3: it shows "Lessons" until the students request answers, then "Lessons for Anna Smith", and below 64rem its parent line and back button read the word "Course", not the course title

#### Scenario: web-course-students/R5-S10 The session ends
- **GIVEN** (Playwright with `page.route`) a logged-in teacher, with the answers request answered 401 in one run and the retry of R5-S6 answered 401 in a second run
- **WHEN** the page loads or the teacher presses "Try again"
- **THEN** in both runs the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-course-students/R5-S11 Only a teacher gets the page
- **GIVEN** (Playwright against the real backend) a signed-in admin in one run, a signed-in student in a second and a signed-out visitor in a third
- **WHEN** the person opens `/teacher/courses/c1/students/s1/lessons/l1`
- **THEN** as for every route under `/teacher` (web-auth R2-S1 and R2-S4), the admin is sent to `/admin`, the student to `/student` and the visitor to the login page, and no answers, course or list-to-check request is made in any run

#### Scenario: web-course-students/R5-S12 The link and the page read in Russian
- **GIVEN** (Playwright against the real backend, and `page.route` for the load error) the UI language is `ru`, the course "Английский B1" (instruction language `ru`, no target language), the student «Анна Иванова» and the lesson «Приветствия» with an answered gap-fill item, reached from the link
- **WHEN** the teacher opens the student's lessons page and the results page, the same page by a pasted address, the load error, the not-found state and a lesson without answers
- **THEN** the row link reads «Результаты» with the accessible name «Результаты: Приветствия», the `h1` reads «Результаты: Приветствия» and the back link «Назад: Анна Иванова»; by a pasted address the `h1` reads «Результаты» and the back link «Назад: Уроки»
- **AND** the loading text reads «Загрузка…», the load error «Не удалось загрузить результаты.» with «Повторить попытку», the not-found alert «Эти результаты недоступны. Возможно, ученик откреплён или урок удалён.» with the link «К курсу», and the empty text «Ответов пока нет.»
- **AND** no text on either page is English

#### Scenario: web-course-students/R5-S13 The link and the page fit a phone in both languages
- **GIVEN** (Playwright against the real backend, and `page.route` for the error state) the UI language is `en` in one run and `ru` in another, at 360 CSS px, a student whose name is 60 Cyrillic letters without spaces and a lesson whose title is 60 Cyrillic letters without spaces, answered with long Cyrillic answers
- **WHEN** the teacher opens the student's lessons page, follows "Results", and sees the loading, load-error, not-found and empty states
- **THEN** in every case the page has no horizontal scroll, the long title and name wrap and are never truncated (in the row, in the `h1`, in the title bar, in the parent line and in the accessible names), and on the student's lessons page the link and the two buttons share the row's own line and wrap under each other only when the line is too narrow
- **AND** the last block of the results page is not hidden by the fixed tab bar

#### Scenario: web-course-students/R5-S14 Keyboard order and 200% zoom
- **GIVEN** (Playwright against the real backend) the student's lessons page with three lessons and the results page of an answered lesson, at 64rem and wider and in a second run below 64rem, and each at 200% browser zoom
- **WHEN** the teacher tabs through the rows, presses Enter on a link "Results", and tabs through the results page
- **THEN** on the student's lessons page the order is R4-S3's ("Open all" and "Close all", then for each row the link "Results", the row button and "All students"), and Enter on a link opens the results page with focus on its `h1`
- **AND** on the results page the order is the page controls of the app frame, then (at 64rem and wider) the back link or (below it) the back button, then the controls of the page's content in order (the links of the list to check, R9, then the controls of each item, R7 and R8), then the tab bar below 64rem; "Try again" of R5-S6 is reachable by keyboard
- **AND** at 200% zoom neither page has horizontal scroll and no control or text is clipped

#### Scenario: web-course-students/R5-S15 The whole flow: build, assign, open, answer, result
- **GIVEN** (one Playwright test against the real backend, UI language `en`) a teacher who builds a course "English B1" with a lesson "Greetings" holding a gap-fill item "Cats" with the gaps ("cat", "kitty") and ("mat", "rug"), assigns the student "Anna Smith" and opens the lesson for her, and "Anna Smith" who answers ["kitty", "dog"] in the student UI
- **WHEN** the teacher logs in, opens the course, follows the link "Anna Smith" of the Students table, and activates "Results: Greetings"
- **THEN** the results page shows the `h1` "Results: Greetings", the `h2` "Cats", the result "Not correct", the first gap marked right with "kitty" and the second marked wrong with "dog" and "Right answer:" followed by its accepted answers (R6-S1)
- **AND** the teacher never sees the student's form or a Send button

#### Scenario: web-course-students/R5-S16 A retry leaves focus where the teacher moved it
- **GIVEN** the results page opened from the link, the answers request failed and the retried one held, answering with one answered item in one run and 404 `NOT_FOUND` in a second
- **WHEN** the teacher presses "Try again", moves focus to the back link above the `h1` while the request runs, and the answer then arrives
- **THEN** focus stays on the back link
- **AND** the first run shows the item and the second the not-found state of R5-S7

### Requirement: R6 The result of each answered item

The results page SHALL list the answered items flat, in the answers endpoint's order, each as an `h2` (the snapshot title, else the type's catalogue name), the result line and, when the type's registry entry has an `AnswerResult`, that component over the entry's `project` of the snapshot payload with `answer`, `marks`, `acceptedAnswers` and the content language. An unknown type or a missing or failing `AnswerResult` draws nothing there. The controls of R7 and R8 follow in every case.

#### Scenario: web-course-students/R6-S1 A wrong and a correct gap-fill item
- **GIVEN** (Playwright against the real backend) the course "English B1" (instruction and target language `en`), the lesson "Greetings" with the gap-fill items "Cats" (gaps ("cat", "kitty") and ("mat", "rug")) and "Dogs" (one gap ("dog")), answered by "Anna Smith" with ["kitty", "dog"] and ["dog"], UI language `en`
- **WHEN** the teacher opens the results page
- **THEN** the item "Cats" is an `h2` "Cats" followed by the result line "Not correct" with its icon and the list "Result per gap" with the row "Gap 1" with the sent answer "kitty" and the hidden word "Correct", and the row "Gap 2" with "dog", the hidden word "Not correct" and the line "Right answer:" followed by the accepted answers of that gap; the sentence around the gaps is not shown
- **AND** the item "Dogs" is an `h2` "Dogs" followed by the result line "Correct" and one row "Gap 1" with "dog" and no "Right answer:" line
- **AND** each result line has an icon and a word (never colour alone) in the text colour of its tone, and the list of items has no form and no input, neither item has a verdict button (R7), and the only button under each is "Add comment" (R8)

#### Scenario: web-course-students/R6-S2 A type with no `AnswerResult` shows the heading and the result line only
- **GIVEN** (Playwright with `page.route` answering the answers request) an item of the type `video` (a registered type whose entry has no `AnswerResult`, never answerable) titled "Describe your room" with the result `unchecked`, next to a gap-fill item, and a Vitest test with a stub registry holding an entry with no `AnswerResult` and an item of the type `photo-answer` that the stub registry has no entry for
- **WHEN** the teacher opens the results page, and in the Vitest test the stub entry's item is rendered
- **THEN** the `video` item is an `h2` "Describe your room" followed by the result line "Waiting for the teacher", the buttons "Mark correct" and "Mark not correct" (R7) and "Add comment" (R8), and nothing else: no answer text and no "cannot be shown" line
- **AND** the item of the stub entry and the `photo-answer` item the stub registry has no entry for show the same: the heading, the result line and the controls of R7 and R8, with no other element
- **AND** the neighbouring gap-fill item is shown as in R6-S1

#### Scenario: web-course-students/R6-S3 The list is flat, in the backend's order, with answered items only
- **GIVEN** (Playwright against the real backend) the lesson "Greetings" with the part "Warm-up" holding the items "A" (answered), "B" (not answered) and the part "Practice" holding the items "C" and "D" (both answered)
- **WHEN** the teacher opens the results page
- **THEN** the page shows the `h2` headings "A", "C" and "D" in this order, no heading for "B", and no part title "Warm-up" or "Practice" anywhere on the page
- **AND** the headings of the page are the `h1`, the `h2` "To check" (R9) and these `h2` only, with no level skipped

#### Scenario: web-course-students/R6-S4 An item with no title takes the type's catalogue name
- **GIVEN** (Playwright with `page.route` answering the answers request) entries whose `item.title` is `null` or an empty string and whose `item.type` is `video` (a registered type with no `AnswerResult`), another with an empty title and the code `free-text` and the answer "A text", and another with the title `null` and the code `x-unknown` that is in no catalogue, UI language `en`, and a second run with `ru`; and a Vitest test with a stub registry that has no `photo-answer` entry and an item of that type with an empty title (a catalogue code with no registry entry), in `en` and in `ru`
- **WHEN** the teacher opens the results page, and in the Vitest test the untitled `photo-answer` item is rendered
- **THEN** the headings read "Video", "Written answer" and "Other item", the first and the third followed by their result line and no answer content and "Written answer" followed by its result line, the label "Sent answer" and the box holding "A text", and in `ru` «Видео», «Письменный ответ» and «Другой элемент» (the label «Отправленный ответ»); the Vitest case shows the heading "Photo answer" («Ответ фотографией») followed by the result line and no answer content
- **AND** a title that is not empty is shown as it is, and no heading is empty

#### Scenario: web-course-students/R6-S5 The item is shown as it was answered
- **GIVEN** (Playwright against the real backend) "Anna Smith" has answered the gap-fill item "Cats" (gaps ("cat", "kitty")) and the teacher then edits the item to the title "Dogs" and the gap ("dog")
- **WHEN** the teacher opens the results page
- **THEN** the heading reads "Cats", the rows and the right answers are those of the answered item ("cat", "kitty"), and nothing says that the item has changed
- **AND** the result line is the result of the answer as it was marked

#### Scenario: web-course-students/R6-S6 The comment and the other fields of the entry are not shown
- **GIVEN** (Playwright with `page.route` answering the answers request) a gap-fill entry with `result` `wrong`, `comment` "Check the spelling", `commentedAt`, `checkedAt`, `itemChanged` true and `previous` `{result: "correct", checkedAt: "2026-11-20T10:00:00Z", comment: "Earlier note", commentedAt: "2026-11-21T10:00:00Z", answerSubmittedAt: "2026-11-19T10:00:00Z"}`, UI language `en`
- **WHEN** the teacher opens the results page
- **THEN** the comment "Check the spelling" is shown with its date as R8 says, and the buttons "Mark correct", "Mark not correct" and "Take back verdict" are shown because `checkedAt` is set (R7)
- **AND** of `previous` only the earlier check of R14 is shown (the group "Earlier check" with "For the answer sent November 19, 2026", "Correct", "Checked on November 20, 2026", "Comment from November 21, 2026" and "Earlier note"); nothing of `itemChanged` is shown, the result line has no date line, and no text "Checked by your teacher" or "Comment from your teacher" is on the page
- **AND** the heading, the result line and the `AnswerResult` rows are those of R6-S1

#### Scenario: web-course-students/R6-S7 A failing item leaves its heading and result line
- **GIVEN** (Vitest tests with a stub registry in `ItemTypesContext`, and Playwright with `page.route` for the data cases) a stub entry whose `project` throws, one whose `AnswerResult` throws, and gap-fill entries with `marks` null, with `marks` of another length than the gaps, and with an `answer` that is not a list of strings
- **WHEN** the results page is rendered with these entries between two normal items
- **THEN** in every case the item keeps its `h2` and its result line, shows no error text and no alert, and in the throwing and the malformed-data cases no list "Result per gap" is shown for it, and the two normal items are shown as in R6-S1
- **AND** nothing is thrown out of the page and the page's `h1`, back link and other items are unchanged

#### Scenario: web-course-students/R6-S8 The content language comes from the course
- **GIVEN** (Playwright against the real backend, and `page.route` for the failing course read) the course "Литература 9 класс" (instruction language `ru`, no target language) with a gap-fill item answered with Cyrillic words, the UI language `en`, in one run; the course "English B1" (target language `en`) with the UI language `ru` in a second run; and in a third run the course read answers 500 and in a fourth 404
- **WHEN** the teacher opens the results page
- **THEN** in the first run the sent answers and the right answers carry `lang="ru"` and in the second `lang="en"` (the target language, else the instruction language), while the page's own text stays in the UI language
- **AND** in the third run the items are shown with the UI language as the content language and no `lang` attribute of their own, with no error or alert shown for the course
- **AND** in the fourth run (the answers request answers 200 with items) the page shows the not-found state of R5-S7 and none of the items, as in its fifth run

#### Scenario: web-course-students/R6-S9 The results read in Russian
- **GIVEN** (Playwright against the real backend) the UI language `ru`, the course «Литература 9 класс» (instruction language `ru`) and the student «Анна Иванова» with the gap-fill item «Лес» (gaps («ёлка») and («ёж»)) answered with ["ёлка", "уж"], and the free-text item «Опишите комнату» answered with «Зелёная дверь»
- **WHEN** the teacher opens the results page
- **THEN** the `h2` «Лес» is followed by the result «Неверно», the list named «Результат по пропускам» with the rows «Пропуск 1» and «Пропуск 2» and, for the wrong gap, «Правильный ответ:» with «ёж», and the free-text item shows «Опишите комнату», the result «Ждёт проверки учителем», the label «Отправленный ответ» and the box with «Зелёная дверь»
- **AND** no text on the page is English

#### Scenario: web-course-students/R6-S10 Many gaps and long answers fit a phone
- **GIVEN** (Playwright against the real backend) at 360 CSS px, in `en` and in `ru`, a gap-fill item whose title is 60 letters without spaces with 25 gaps all answered wrongly with answers of 40 letters without spaces
- **WHEN** the teacher opens the results page
- **THEN** the heading, the sent answers and the right answers wrap and are never truncated, the page has no horizontal scroll, and the last row is not hidden by the fixed tab bar

### Requirement: R7 The teacher sets and takes back a verdict
The results page SHALL give an answered item whose `result` is `unchecked` or whose `checkedAt` is not null the actions "Mark correct" and "Mark not correct", and, only with a `checkedAt`, "Take back verdict". They SHALL write the verdict of `answers` R10 and then show what the server reads back. A re-read that changes an answer, or removes one whose row had focus or a draft, SHALL say so. Focus moves only if the teacher has not moved it or a re-read removes the focused element.

#### Scenario: web-course-students/R7-S1 Which rows have the verdict buttons
- **GIVEN** (Vitest) entries: a `free-text` and a `video` item with `result` `unchecked`; a `photo-answer` item with `result` `correct` and a `checkedAt`; a gap-fill item `correct` and another `wrong`, both with `checkedAt` null; and, with a stub registry, an `unchecked` item whose `AnswerResult` throws
- **WHEN** the results page is shown
- **THEN** the `free-text`, `video` and throwing items have the secondary buttons "Mark correct" and "Mark not correct", named "Mark correct: " and "Mark not correct: " plus the item's heading, and no "Take back verdict"; the `photo-answer` item has both and the muted "Take back verdict" ("Take back verdict: " plus its heading); the two gap-fill items have none of the three
- **AND** the buttons stand after the answer and before the comment block, no result line has a date line, and the text "Checked by your teacher" is nowhere

#### Scenario: web-course-students/R7-S2 Marking an answer, while pending and after
- **GIVEN** (Vitest) two `unchecked` items "Your room" and "Your day", the first with `submittedAt` "2026-12-02T10:00:00.1234567Z", a held `PUT` and a held re-read
- **WHEN** the teacher presses "Mark correct" of "Your room", presses it and "Mark not correct" again, and the `PUT` then answers 204
- **THEN** one `PUT` `/api/teacher/courses/c1/students/s1/lessons/l1/items/{itemId}/answer/verdict` is sent with the body exactly `{"result": "correct", "submittedAt": "2026-12-02T10:00:00.1234567Z"}`; while it is pending the two buttons and "Add comment" of that row keep their words, have `aria-disabled="true"` and no native `disabled`, the pressed button keeps focus, and a `role="status"` line in the row reads "Saving…"
- **AND** the buttons of "Your day" are not `aria-disabled` and a press there sends its own request
- **AND** after the 204 the answers and the list to check are requested again, and the row stays pending until that re-read ends; then the result line reads "Correct", "Take back verdict" appears, the status reads "Saved.", focus is still on "Mark correct", and no "Loading…" was shown

#### Scenario: web-course-students/R7-S3 A verdict is changed and repeated
- **GIVEN** (Vitest) an item with `result` `correct` and a `checkedAt`
- **WHEN** the teacher presses "Mark correct", waits for the re-read, and presses "Mark not correct"
- **THEN** a `PUT` with `result` `correct` is sent for the first press and a `PUT` with `result` `wrong` for the second, each with the `submittedAt` of the latest read
- **AND** no dialog is shown, and after the second re-read the result line reads "Not correct"

#### Scenario: web-course-students/R7-S4 Taking a verdict back
- **GIVEN** (Vitest) two items with a `checkedAt`, a held `DELETE`, and a second run in which the teacher moves focus to the back link while it is held
- **WHEN** the teacher presses "Take back verdict" and the `DELETE` answers 204 with the re-read giving `unchecked` and `checkedAt` null
- **THEN** the request is `DELETE .../items/{itemId}/answer/verdict` with no body, sent with no dialog; the row shows "Waiting for the teacher", no "Take back verdict" and "Saved."
- **AND** focus is on "Mark correct" of that row in the first run, never on `<body>`, and stays on the back link in the second

#### Scenario: web-course-students/R7-S5 Overlapping re-reads never show an old answer
- **GIVEN** (Vitest) two `unchecked` items A and B, and the re-reads held
- **WHEN** the teacher marks A, its `PUT` answers 204, then marks B, its `PUT` answers 204, and the second re-read answers (both checked) before the first one (only A checked); in a second run the first one answers before the second
- **THEN** both rows stay pending until the newer re-read answers, then both show their verdicts and "Saved."
- **AND** in the first run the late older answer changes nothing: B still reads its verdict
- **AND** in the second run, after the older answer alone, both rows are still pending and B reads "Waiting for the teacher"

#### Scenario: web-course-students/R7-S6 The student sent a new answer
- **GIVEN** (Vitest) an `unchecked` item, a `PUT` answered 409 `ANSWER_CHANGED`, and a re-read giving a new answer and `submittedAt` "2026-12-03T09:00:00Z"
- **WHEN** the teacher presses "Mark correct", and after the re-read presses it again
- **THEN** an alert in that row reads "The student sent a new answer", the answers and the list are read again, the new answer is shown, focus stays on "Mark correct", and no `PUT` is sent without a press
- **AND** the second press sends `submittedAt` "2026-12-03T09:00:00Z" and removes the alert

#### Scenario: web-course-students/R7-S7 The new answer cannot be read
- **GIVEN** (Vitest) the `PUT` answers 409 `ANSWER_CHANGED` and the re-read answers 500, then 200; in a second run it answers 500, 500 (held), then 200; in a third the `PUT` answers 404 and the re-read 500, then 200 with the item
- **WHEN** the teacher presses "Mark correct" and then "Try again" in the row
- **THEN** first the row shows "The student sent a new answer", "The answers could not be reloaded." and "Try again", and the rows stay
- **AND** "Try again" is named "Try again: " plus the heading and sends only reads; after it the new answer is shown, the reload message and button are gone, the new-answer alert stays, and focus is on the row's `h2`
- **AND** in the second run, while the retry is held the button is `aria-disabled`, keeps focus and a second press sends nothing; after its 500 the message, the button and focus stay
- **AND** the third shows "The answers could not be reloaded." with "Try again" and nowhere the word "saved"; after the successful retry the row shows the generic error of R7-S8

#### Scenario: web-course-students/R7-S8 The answer is not found
- **GIVEN** (Vitest) a `PUT` answered 404, and a re-read that in one run answers 404, in a second run lacks that item, in a third still holds it, and in a fourth lacks it while held, the teacher having moved focus to the back link
- **WHEN** the teacher presses "Mark correct"
- **THEN** the first run shows the not-found state of R5-S7 with focus on the `h1`
- **AND** the second shows the page alert "This answer no longer exists. The list has been updated.", the other rows, no row for that item, and focus on the `h1`
- **AND** the third shows "Something went wrong. Please try again." as an alert in the row and no page alert
- **AND** the fourth shows what the second shows, with focus still on the back link

#### Scenario: web-course-students/R7-S9 Saved, but the answers cannot be reloaded
- **GIVEN** (Vitest) an open comment editor with typed text on item B, and on item A a `PUT` of a verdict answered 204 followed by a re-read answered 500, then 200
- **WHEN** the teacher marks A and then presses "Try again" in A's row
- **THEN** first A's row is no longer pending, "Saving…" is gone and an alert reads "Your change is saved, but the answers could not be reloaded." with "Try again"; every row is still shown, B's text is kept, and no "Loading…" is shown
- **AND** "Try again" sends no `PUT` or `DELETE`, the new verdict is then shown, the alert is gone and focus is on "Mark correct" of A

#### Scenario: web-course-students/R7-S10 A refused or failed verdict
- **GIVEN** (Vitest) runs in which the `PUT` or `DELETE` of a verdict answers 409 `ANSWER_AUTO_CHECKED`, 413, 500 or fails in the network
- **WHEN** the teacher presses the verdict button
- **THEN** in every run an alert in that row reads "Something went wrong. Please try again.", the result line is unchanged, no re-read is sent, the row's buttons are usable again and focus stays on the pressed one
- **AND** the next press removes the alert

#### Scenario: web-course-students/R7-S11 The session ends during a review action
- **GIVEN** (Vitest) runs in which a 401 answers the verdict `PUT`, the verdict `DELETE`, the comment `PUT`, the comment `DELETE` or the re-read after a 204
- **WHEN** the teacher makes that action
- **THEN** in every run the session-ended flow of web-auth R6 runs, the login page is shown and no row error appears

#### Scenario: web-course-students/R7-S12 Review of voice, photo and written answers, end to end
- **GIVEN** (Playwright against the real backend, on `desktop-chromium`) a student who sent a voice recording, a photo answer and a written answer
- **WHEN** the teacher opens the results page, marks the recording correct, the photo not correct and the text correct, takes the last verdict back, and the student then opens the lesson
- **THEN** the teacher has the player, the thumbnails and the text of each answer, and every file request is a `GET /api/media/{id}` answered to the teacher's session
- **AND** after a reload the teacher sees the same verdicts, and the student sees "Correct" and "Not correct" with "Checked by your teacher" and "Waiting for the teacher" for the third

#### Scenario: web-course-students/R7-S13 A re-read brings another answer or drops one
- **GIVEN** (Vitest) `unchecked` items A and B and a checked item C, with no editor open
- **WHEN** in turn: the re-read after a mark of A gives B a new `submittedAt`; the take back of C answers 204 and its re-read gives C a new `submittedAt` and `checkedAt` null; the re-read after a mark of A lacks B while focus is in B's row, and in a last run while focus is elsewhere
- **THEN** B shows its new answer under an alert "The student sent a new answer", focus does not move, and B's next press sends the new `submittedAt` and removes the alert
- **AND** C's row shows that alert instead of "Saved.", and focus is on "Mark correct" of C
- **AND** with focus in B's row the page alert of R7-S8 is shown and focus is on the `h1`; in the last run B goes with no alert and no focus move

### Requirement: R8 The teacher comments on an answer
Every answered item of the results page SHALL show its saved comment and let the teacher add, edit and remove it in the row as plain text (`answers` R12), sending the text as typed and the entry's `submittedAt` unchanged. Unsaved text SHALL survive a re-read, and leaving inside the app or closing the tab SHALL ask first. Saving and failure show in the row. After a request, focus moves only if the teacher has not moved it or a re-read removes the focused element.

#### Scenario: web-course-students/R8-S1 Adding a comment opens an editor in the row
- **GIVEN** (Vitest) an auto-checked gap-fill item and an `unchecked` item, neither with a comment
- **WHEN** the teacher presses "Add comment" on the first and then on the second
- **THEN** each row has had the quiet button "Add comment" named "Add comment: " plus the heading, and now shows in its place a field "Comment" with no `maxlength`, the counter "0 of 2,000", "Save" (enabled with the field empty) and "Cancel"; both editors stay open
- **AND** the accessible names of each field and its buttons are "Comment: ", "Save: " and "Cancel: " plus that row's heading, as in every later scenario
- **AND** focus is in the field of the row just pressed, and typing sends no request

#### Scenario: web-course-students/R8-S2 A saved comment
- **GIVEN** (Vitest) an entry with a two-line `comment`, its second line `**a** <b>b</b> https://example.com`, and `commentedAt` "2026-12-05T10:00:00Z", and another with a `comment` and a `commentedAt` that is not a date
- **WHEN** the results page is shown
- **THEN** the first shows the label "Comment from December 5, 2026", the text with its line break as typed, and the muted buttons "Edit comment" and "Remove comment" named with the heading; the second shows the label "Comment"
- **AND** neither shows "Comment from your teacher" or "Add comment"
- **AND** the second line is shown literally as plain text: no bold, no element made of it and no link

#### Scenario: web-course-students/R8-S3 Saving a comment
- **GIVEN** (Vitest) a saved comment, `submittedAt` "2026-12-02T10:00:00.1234567Z", a held `PUT`, in a second run text typed into the field while it is held, and in a third the teacher moving focus to another row's button while it is held
- **WHEN** the teacher presses "Edit comment", changes the text to two lines with a leading space, and presses "Save" twice
- **THEN** one `PUT .../items/{itemId}/answer/comment` is sent with the body exactly `{"text": <the field's text, unchanged>, "submittedAt": "2026-12-02T10:00:00.1234567Z"}`; while pending "Save" and "Cancel" keep their words and are `aria-disabled` and not natively disabled, "Save" keeps focus, the row's verdict buttons are `aria-disabled`, the status reads "Saving…", and another row is usable
- **AND** after the 204 and the re-read the editor is replaced by the new comment, the status reads "Saved." and focus is on "Edit comment"; in the second run the editor stays open with the later text; in the third the new comment is shown and focus stays on the other row's button

#### Scenario: web-course-students/R8-S4 The backend refuses the text
- **GIVEN** (Vitest) an open editor and a `PUT` answered 400 `VALIDATION_FAILED` at the field `text` with `REQUIRED`, `TOO_LONG` and `INVALID_FORMAT` in turn
- **WHEN** the teacher presses "Save" with a blank text, with 2001 UTF-16 units (an emoji counts two) and with a refused character
- **THEN** each text is sent as typed, and under the field stands "Fill this in.", "Use at most 2,000 characters." or "This value is not valid. Check it."; the field is `aria-invalid="true"`, described by the message, and has focus
- **AND** the text is kept, the counter shows its length ("2,001 of 2,000" in the second run), and nothing is read again

#### Scenario: web-course-students/R8-S5 A comment on a replaced answer keeps the draft
- **GIVEN** (Vitest) an open editor with typed text, a `PUT` answered 409 `ANSWER_CHANGED`, and a re-read giving a new answer, `comment` null and a new `submittedAt`
- **WHEN** the teacher presses "Save", and after the re-read presses it again
- **THEN** an alert in the row reads "The student sent a new answer", the editor stays with the same text, focus stays on "Save", and nothing is sent without a press
- **AND** the second `PUT` carries the new `submittedAt` and the same text

#### Scenario: web-course-students/R8-S6 A draft survives another row's re-read
- **GIVEN** (Vitest) an open editor with typed text on the second item, and a re-read, after a verdict on the first, that also holds a newly answered item placed before both
- **WHEN** the teacher marks the first item
- **THEN** after the re-read the editor of the same item is still open with the same text, under its own heading
- **AND** the new item has no editor

#### Scenario: web-course-students/R8-S7 Removing a comment
- **GIVEN** (Vitest) a saved comment, a held `DELETE`, and a second run in which the teacher moves focus to the back link while it is held
- **WHEN** the teacher presses "Remove comment", closes the dialog with "Keep comment", presses it again and confirms
- **THEN** the dialog is titled "Remove the comment?" with "The student will no longer see it." and focus on "Keep comment", before the danger "Remove comment"; keeping or Escape sends nothing and returns focus to the row's button
- **AND** confirming closes the dialog at once, sends one `DELETE .../answer/comment` with no body, the status reads "Saving…", and the row's button keeps focus with `aria-disabled="true"`
- **AND** after the 204 and the re-read the comment is gone and the status reads "Saved."; focus is on "Add comment" in the first run and stays on the back link in the second

#### Scenario: web-course-students/R8-S8 A failed removal shows in the row
- **GIVEN** (Vitest) a saved comment and a `DELETE` answered 500
- **WHEN** the teacher confirms the removal
- **THEN** no dialog is open, an alert in the row reads "Something went wrong. Please try again.", the comment stays and focus is on "Remove comment"

#### Scenario: web-course-students/R8-S9 Cancelling the editor
- **GIVEN** (Vitest) an editor opened by "Add comment", and one opened by "Edit comment"
- **WHEN** the teacher presses "Cancel" with the text unchanged, and in other runs after changing it, choosing "Keep editing" first and "Discard changes" then
- **THEN** unchanged text (also text changed back to the saved one) closes the editor at once with focus on the button that opened it
- **AND** changed text asks "Discard changes?" with "The unsaved comment will be lost.": "Keep editing" keeps the text and returns focus to "Cancel"; "Discard changes" closes the editor and focuses the button that opened it; no request is sent

#### Scenario: web-course-students/R8-S10 Leaving with unsaved text
- **GIVEN** (Vitest) an open editor with changed text on the results page, at 64rem and wider and in a second run below it
- **WHEN** the teacher presses the back link (below 64rem the title bar's back button), a "To check" link of another lesson, a rail or tab bar link, "Log out" in the Profile menu, and reloads or closes the tab
- **THEN** each in-app control asks "Discard changes?" with "The unsaved comment will be lost." and leaves only after "Discard changes"; "Keep editing" keeps the page and the text and returns focus to the control
- **AND** the reload or tab close is met by the browser's prompt (`beforeunload` is prevented)
- **AND** a "To check" link of the same lesson and a modified click ask nothing, and with no changed text nothing asks

#### Scenario: web-course-students/R8-S11 A comment that cannot be saved or reloaded
- **GIVEN** (Vitest) an open editor with typed text, and in turn: the `PUT` answers 500; answers 404 with a re-read lacking the item; answers 204 with a re-read answering 500 and then 200; answers 404 with a re-read answering 500; answers 404 with a re-read answering 404
- **WHEN** the teacher presses "Save" and, in the third run, "Try again"
- **THEN** the first run keeps the editor and text under an alert "Something went wrong. Please try again."
- **AND** the second shows the page alert of R7-S8, no row and no prompt on leaving
- **AND** the third shows "Your change is saved, but the answers could not be reloaded." with the editor and text still there and leaving unasked; "Try again" only reads, then the saved comment replaces the editor and focus is on "Edit comment"
- **AND** the fourth shows "The answers could not be reloaded." with "Try again", not the word "saved", the editor and text stay and leaving asks
- **AND** the fifth shows the not-found state of R5-S7, and leaving it asks nothing and no `beforeunload` is prevented

#### Scenario: web-course-students/R8-S12 A comment from teacher to student
- **GIVEN** (Playwright against the real backend) a student's answered gap-fill item, UI language `en`
- **WHEN** the teacher adds a two-line comment, edits it, and later removes it, the student opening the lesson after each step
- **THEN** the student sees the added and then the edited text under "Comment from your teacher", and no comment after the removal
- **AND** the teacher's page shows the same text after a reload

#### Scenario: web-course-students/R8-S13 A re-read under an open editor or a removed comment
- **GIVEN** (Vitest) an open editor with changed text on item B, focus on a verdict button of item A, and a saved comment on item C
- **WHEN** in turn: the re-read after a mark of A gives B a new `submittedAt` and `comment` null, and B is then saved; the `DELETE` of C's comment answers 204 and its re-read gives C a new `submittedAt` and `comment` null; the re-read after a mark of A lacks B, and in a last run lacks B while focus is in B's field
- **THEN** B shows "The student sent a new answer" with the editor and text kept and focus not moved, and its `PUT` carries the new `submittedAt`
- **AND** C's row shows that alert instead of "Saved.", and focus is on "Add comment" of C
- **AND** when B is removed the page alert of R7-S8 is shown, its draft is forgotten and leaving asks nothing; focus stays on A's button, and in the last run goes to the `h1`

### Requirement: R9 The list of answers to check
The results page, once shown, SHALL hold above the items a section "To check" listing this student's answers in this course that wait for a check (`GET /api/teacher/courses/{courseId}/students/{studentId}/answers/unchecked`), oldest first, each a link to that answered item on the results page of its lesson. A list change after a row's action SHALL NOT move that row on screen, as far as the page can scroll, except to bring into view focus that the same read moved.

#### Scenario: web-course-students/R9-S1 Answers of two lessons
- **GIVEN** (Playwright against the real backend) a student with unchecked answers in the lessons "Greetings" and "Food" of the course, one of them then closed, one item without a title, and an unchecked answer in another course
- **WHEN** the teacher opens the results page of "Greetings"
- **THEN** an `h2` "To check" stands between the `h1` and the first item, with "Answers to check in this course: 3" and one entry per answer of this course, oldest first
- **AND** each entry has a link with the item's title (else the type's catalogue name), named "{item}: {lesson}", then the lesson title and "Sent " with the long date; its `href` is `/teacher/courses/c1/students/s1/lessons/{lessonId}#answer-{itemId}`

#### Scenario: web-course-students/R9-S2 The cap of 200
- **GIVEN** (Vitest) a list of 199 entries, and in a second run of 200
- **WHEN** the results page is shown
- **THEN** the count line reads "Answers to check in this course: 199" and, in the second, "Answers to check in this course: 200 or more. The oldest 200 are shown."
- **AND** every entry received is listed

#### Scenario: web-course-students/R9-S3 Nothing to check, and no section without results
- **GIVEN** (Vitest) an empty list with answered items, in a second run with no answered item, and runs in which the page is loading (the list held), failed or not found
- **WHEN** the results page is shown
- **THEN** the first two show "To check" with "Nothing to check.", no count line and no list, the second also "No answers yet."
- **AND** the other runs have no "To check" section, and while the list is held the page shows "Loading…" and no items

#### Scenario: web-course-students/R9-S4 The list cannot be loaded
- **GIVEN** (Vitest) the answers answer 200 and the list 500, then in one run 500 again and in another 200
- **WHEN** the teacher presses "Try again" in the section
- **THEN** before the press the section shows an alert "The list to check could not be loaded." with "Try again" and the items are shown
- **AND** the retry requests the list only; while pending the button is `aria-disabled` and keeps focus; a failure keeps the alert and focus; a success shows the entries with focus on the `h2` "To check", unless the teacher moved focus meanwhile

#### Scenario: web-course-students/R9-S5 The list is not found or the session has ended
- **GIVEN** (Vitest) runs in which the list request answers 404, and 401, while the answers answer 200
- **WHEN** the results page loads
- **THEN** the first shows the not-found state of R5-S7 with its one alert and no items
- **AND** the second runs the session-ended flow of web-auth R6

#### Scenario: web-course-students/R9-S6 A link to an item of the same lesson
- **GIVEN** (Playwright against the real backend) the results page with an unchecked answer of this lesson far below the list and typed, unsaved text in another row, and in a Vitest run an entry of this lesson whose item is not on the page
- **WHEN** the teacher activates the entry's link by a plain click or Enter
- **THEN** focus is on that item's `h2`, scrolled into view and clear of the tab bar, the address and the history length are unchanged, no request is sent and nothing asks
- **AND** in the Vitest run nothing happens: focus stays on the link and no error is shown

#### Scenario: web-course-students/R9-S7 A link to an item of another lesson
- **GIVEN** (Playwright against the real backend, the answers of "Food" held by `page.route`) the results page of "Greetings" opened from the link
- **WHEN** the teacher activates the entry of an item of "Food", and in a second run moves focus to the back link while held, and in a third the item is reset before the release
- **THEN** the address is that lesson's results address with the hash, the `h1` reads "Results: Food" with focus, and the back link still names the student (the state holds `lessonTitle`, `studentName`, `userId` only)
- **AND** once shown, focus moves to the item's `h2` scrolled into view; in the second run it stays on the back link, and in the third it stays on the `h1` with no error

#### Scenario: web-course-students/R9-S8 A new tab and a pasted address
- **GIVEN** (Playwright against the real backend; the new tab on the Chromium projects) an entry of another lesson
- **WHEN** the teacher clicks it with Ctrl or Cmd, and in a second run opens its address directly
- **THEN** the click opens a new tab and leaves the first page and its drafts unchanged, without a question
- **AND** on each first load the page scrolls to the item once the answers are shown, the app moves no focus, and the back link reads "Back: Lessons" for the pasted address

#### Scenario: web-course-students/R9-S9 The list follows the review
- **GIVEN** (Playwright against the real backend, on all three projects) two unchecked answers on a page long enough that each row's buttons can stand mid-window with the whole list above it
- **WHEN** the teacher marks one, takes the verdict back, saves a comment on the other, and then marks both
- **THEN** after the mark the entry is gone and the count is 1, after take back it is there again and the count is 2
- **AND** the comment leaves both entries, and after both marks the section reads "Nothing to check."
- **AND** after every verdict press the pressed button (after take back, "Mark correct") is, once "Saved." shows, within 2 CSS px of its place in the window before the press, with no animated scroll

#### Scenario: web-course-students/R9-S10 The list fails or is late on a re-read
- **GIVEN** (Vitest) two `unchecked` items, and after a verdict the answers re-read answering 200 with the list: in one run 500, in a second 404, in a third an older list request (a "Try again" of the section or an earlier re-read) answering after a newer one
- **WHEN** the teacher marks an item
- **THEN** the first run shows the row with its verdict and "Saved.", and in the section, in place of the old list, "The list to check could not be loaded." with "Try again"; focus stays on the pressed button
- **AND** the second shows the not-found state of R5-S7, as does a 404 to the section's "Try again"
- **AND** in the third the older answer changes nothing
- **AND** with focus moved to the marked item's "To check" link while the re-read is held, focus ends on the `h2` "To check", both in the first run and in a further run whose re-read drops that entry
- **AND** in a run where the section already shows that error and focus is moved to its "Try again" while a verdict's re-read is held, the list then answering 200, focus ends on the `h2` "To check"

#### Scenario: web-course-students/R9-S11 Focus moved by a re-read is brought into view after the row is kept in place
- **GIVEN** (Vitest; `window.scrollBy`, the pressed button's `getBoundingClientRect` with two different tops and `Element.prototype.scrollIntoView` stubbed) two `unchecked` items A and B, A showing "Your change is saved, but the answers could not be reloaded." with "Try again", and in a second run an ordinary mark of B whose re-read moves no focus
- **WHEN** the teacher presses "Mark correct" of B, moves focus to A's "Try again" while the re-read is held, and the re-read then answers and ends A's alert
- **THEN** focus is on A's `h2`, and after the `window.scrollBy` that keeps B's row in place that `h2` receives `scrollIntoView({block: 'nearest', behavior: 'instant'})`
- **AND** in the second run, with focus still on the pressed button, the row is kept in place and `scrollIntoView` is not called

### Requirement: R10 Answer review in Russian, on phones and by keyboard
With the UI language `ru` the controls, comment, dialogs and list of R7 to R9 SHALL show Russian text that follows `design-code.md` "Copy and languages". They SHALL fit 360 CSS px in both languages, work at 200% zoom and be reachable by keyboard, and no action SHALL leave focus on `<body>`.

#### Scenario: web-course-students/R10-S1 The review reads in Russian
- **GIVEN** (Playwright against the real backend, and `page.route` for the failures) the UI language `ru`, the course «Литература 9 класс» and unchecked and auto-checked answers of «Анна Иванова»
- **WHEN** the teacher marks, takes back, adds, edits and removes a comment, opens both dialogs, and sees the new-answer alert, the gone answer, both reload failures, a blank and a too long text, an empty list and a failed list
- **THEN** the buttons read «Отметить как верный», «Отметить как неверный», «Отменить оценку», «Добавить комментарий», «Изменить комментарий», «Удалить комментарий», «Сохранить», «Отмена», the statuses «Сохранение…» and «Сохранено.», the section «На проверку» with «Ответов на проверку в этом курсе: 2» and «Отправлено: » with the date
- **AND** the field and the row buttons are named «Комментарий: », «Сохранить: », «Отмена: » and «Повторить попытку: » plus the item's heading
- **AND** every other new text is the Russian text of design.md "Copy", and no new text is English

#### Scenario: web-course-students/R10-S2 The review fits a phone
- **GIVEN** (Playwright against the real backend) at 360 CSS px, in `en` and `ru`, item and lesson titles of 60 letters without spaces, a comment with a word of 60 letters and an open editor
- **WHEN** the teacher sees the list, the rows with all three verdict buttons, a saved comment, the editor and both dialogs
- **THEN** there is no horizontal scroll, buttons wrap with a gap between them, titles and comment wrap and are never truncated, and a focused target of a list link is not under the tab bar

#### Scenario: web-course-students/R10-S3 Keyboard order and focus
- **GIVEN** (Playwright against the real backend) the results page with two unchecked answers, one with a comment
- **WHEN** the teacher uses only Tab, Enter, Space and Escape to follow a list link, mark, take back, add, save, edit, cancel and remove
- **THEN** the Tab order is the list links, then per item the answer's own controls, "Mark correct", "Mark not correct", "Take back verdict" when shown, then the comment's controls; each shows the global focus ring
- **AND** after every action focus is where R7 and R8 say and never on `<body>`

#### Scenario: web-course-students/R10-S4 The review works at 200% zoom
- **GIVEN** (Playwright against the real backend) the results page with the list, a saved comment, an open editor and a row alert, at 200% browser zoom
- **WHEN** the teacher uses them
- **THEN** there is no horizontal scroll and no control or text is clipped

### Requirement: R11 The teacher sees the result counts on the student's lessons page

The student's lessons page SHALL send `GET /api/teacher/courses/{courseId}/students/{studentId}/progress` in the same moment as the lessons request and, without blocking it, show under each lesson's title the four counts "Correct", "Not correct", "Waiting for the teacher" and "Not answered" (zeros included) and above the table the total, only while the table is shown. A lesson with no answerable items shows no counts. See web-student-content R13 for Russian, phones and keyboard.

#### Scenario: web-course-students/R11-S1 Each row shows the four counts under its title
- **GIVEN** the lessons "Greetings" (open) and "Numbers" (closed) of the course "English B1" for the student "Anna Smith", and a progress answer of `answerable` 5, `correct` 2, `wrong` 1, `unchecked` 1, `unanswered` 1 for "Greetings" and `answerable` 2, `correct` 2, `wrong` 0, `unchecked` 0, `unanswered` 0 for "Numbers"
- **WHEN** the teacher opens the page
- **THEN** below the title line of "Greetings" a list holds, in this order, "Correct 2", "Not correct 1", "Waiting for the teacher 1" and "Not answered 1", each with its icon (`right`, `wrong`, `clock`, `todo`) and the word and number as text; the words are muted and the numbers strong
- **AND** the `GET` of the progress is sent once, in the same moment as the lessons request and with the same course and student ids
- **AND** the counts stand in the primary cell of the row, so the badge, the link "Results" and the Open or Close button stay where R3 and R4 put them (Russian «Верно», «Неверно», «Ждёт проверки учителем», «Без ответа»)

#### Scenario: web-course-students/R11-S2 A zero count is shown
- **GIVEN** the progress answer of R11-S1, where "Numbers" has `wrong`, `unchecked` and `unanswered` of 0
- **WHEN** the teacher opens the page
- **THEN** the row "Numbers" shows "Correct 2", "Not correct 0", "Waiting for the teacher 0" and "Not answered 0", all four, with the same look as non-zero counts

#### Scenario: web-course-students/R11-S3 A lesson with nothing to answer shows no counts
- **GIVEN** the lesson "Theory" whose progress entry has `answerable` 0 and all counts 0, next to the lessons of R11-S1
- **WHEN** the teacher opens the page
- **THEN** the row "Theory" shows its title, badge and buttons and no counts line, and the other rows show theirs
- **AND** the total is hidden only when `total.answerable` is 0 (R11-S4), not because one row has no counts

#### Scenario: web-course-students/R11-S4 The total for the course stands above the table
- **GIVEN** the progress answer of R11-S1 with a `total` of `answerable` 7, `correct` 4, `wrong` 1, `unchecked` 1, `unanswered` 1
- **WHEN** the teacher opens the page
- **THEN** after the `h1` and before the status line and the table a plain line (no box) reads "Total for the course" followed by "Correct 4", "Not correct 1", "Waiting for the teacher 1" and "Not answered 1" in the same item look at `--text-base`, and the list of the four is named by that label
- **AND** in a second run the `total` has `answerable` 0 and no total line and no row counts are shown
- **AND** the page shows no count of open lessons

#### Scenario: web-course-students/R11-S5 A closed lesson shows its counts
- **GIVEN** the lesson "Numbers" of R11-S1, closed for the student, with `answerable` 2 and `correct` 2
- **WHEN** the teacher opens the page
- **THEN** the row shows the badge "Closed" and, under its title, the counts "Correct 2" and the others, and the total of R11-S4 includes it

#### Scenario: web-course-students/R11-S6 A line says that progress is loading
- **GIVEN** the lessons request is answered and the progress request is held
- **WHEN** the teacher opens the page
- **THEN** the table is shown with every row and its buttons and no counts, and in the place of the total a muted line "Loading progress…" is shown, without a spinner
- **AND** when the progress answer arrives the line is replaced by the total and the rows gain their counts, and the Open and Close buttons stay usable at every moment

#### Scenario: web-course-students/R11-S7 A failed progress request shows an error and keeps the list usable
- **GIVEN** the lessons request is answered and the progress request answers 500 in one run and 404 `NOT_FOUND` in a second
- **WHEN** the teacher opens the page
- **THEN** in both runs the place of the total shows the alert "The progress could not be loaded." with the secondary button "Try again", the table shows no counts, and no other alert appears
- **AND** the teacher can open and close a lesson and follow "Results" links as in R3 and R4, and the status line of such a press is the one of R3

#### Scenario: web-course-students/R11-S8 Try again on the progress error asks again
- **GIVEN** the progress error of R11-S7 and a held second progress request, answering 200 in one run and 500 in another
- **WHEN** the teacher presses "Try again"
- **THEN** the button is `aria-disabled` while the request runs, one progress request is sent, and the lessons are not requested again
- **AND** on 200 the error is replaced by the total and the counts, and focus goes to the `h1` when it was on the removed button and the teacher has not moved it; on 500 the alert stays and focus stays on "Try again"; when the teacher moved focus to another control meanwhile, it stays there

#### Scenario: web-course-students/R11-S9 The list's Try again asks for progress again
- **GIVEN** the lessons request failed and the page shows the load-error alert of R3 with "Try again", and no progress state is shown
- **WHEN** the teacher presses "Try again" and both requests are answered 200
- **THEN** the lessons and the progress are requested, the table shows the counts and the total, and focus follows R3-S15
- **AND** when the course has no lessons, or the student is not assigned (R3-S9), no progress loading line, error or total is shown
- **AND** when a press of "Open" ends in the not-assigned state of R3-S9 after the total and the counts were shown, the total and the counts go with the table

#### Scenario: web-course-students/R11-S10 A lesson that only one answer has gets no counts
- **GIVEN** the lessons list holds "Greetings" and "Numbers" and the progress answer holds "Greetings" and a lesson "Removed" that the list does not have
- **WHEN** the teacher opens the page
- **THEN** "Greetings" shows its counts, "Numbers" shows no counts, no row "Removed" is added, and no error is shown

#### Scenario: web-course-students/R11-S11 Open and Close do not refresh the counts
- **GIVEN** the page shows the counts of R11-S1
- **WHEN** the teacher presses "Open" on "Numbers" and the request is answered
- **THEN** no further progress request is sent and the counts and the total stay as they were

#### Scenario: web-course-students/R11-S12 The counts do not rely on colour
- **GIVEN** the page with the counts of R11-S1
- **WHEN** the teacher reads the page without colour (a greyscale run)
- **THEN** every count has its word and its number as text, the icons differ in shape (`right`, `wrong`, `clock`, `todo`), the icons are `aria-hidden`, and a screen reader reads each item as the word followed by the number (for example "Correct 2")
- **AND** the existing row content is unchanged: the title, the badge or the visually hidden word "Open", the link "Results" and the button keep their text and accessible names, and the counts are not tab stops, so the tab order is that of R4-S3

#### Scenario: web-course-students/R11-S13 A progress answer that comes before the list shows nothing yet
- **GIVEN** the lessons request is held, and in other runs it answers 500, and in another the students lookup of R3-S3 answers 404 `NOT_FOUND`, while the progress request answers 200 first (and 500 in one more run)
- **WHEN** the teacher opens the page
- **THEN** while the list is held, failed or not found, no progress loading line, no total, no counts and no progress alert are shown, and the loading state, the load error or the not-assigned state of R3 is the only content
- **AND** in the held run, when the list arrives, the counts and the total of the 200 answer are shown, and the 500 answer shows the alert of R11-S7

#### Scenario: web-course-students/R11-S14 A session end or refusal on the progress request is handled as on the other requests
- **GIVEN** a logged-in teacher, the lessons request answered 200, and the progress request answered 401 in one run, 403 in a second, and 200 then 401 on the request of "Try again" after a failure in a third
- **WHEN** the teacher opens the page, and in the third run presses "Try again" on the progress error
- **THEN** on every 401 the session-ended flow of web-auth R6 runs and the login page is shown, as in R3-S13, and no progress alert is shown for it
- **AND** a 403 shows the progress error of R11-S7, with the table usable

### Requirement: R12 Open and close all lessons for one student

While the student's lessons page (R3) shows its table, the header SHALL hold the secondary buttons "Open all" and "Close all". "Open all" SHALL send `PUT .../courses/{courseId}/students/{studentId}/lessons/access` at once, "Close all" `DELETE` after a confirmation. After a 204 the page SHALL read the lessons list again, without a progress request. A failure other than 404 SHALL keep the old rows and offer a retry. Only one access request runs at a time.

#### Scenario: web-course-students/R12-S1 The two buttons show with the table only
- **GIVEN** the course "English B1" (id `c1`) with the student "Anna Smith" (id `s1`), whose lessons are "Greetings" (closed), "At the market" (open) and "Past simple" (closed), UI language `en`; in other runs the lessons request is held, fails with status 500, returns `[]` or answers 404 `NOT_FOUND`
- **WHEN** the teacher opens `/teacher/courses/c1/students/s1`
- **THEN** with the table, the header holds, after the `h1` and in this order, the secondary word buttons "Open all" and "Close all", with no icon, and the page still has no primary button
- **AND** while the list loads, on the load error, on the empty course and in the not-assigned state neither button exists
- **AND** below 64rem the space of the buttons is kept while the list loads, so their arrival moves nothing below the header, and no empty space is kept on the load error, the empty course or the not-assigned state

#### Scenario: web-course-students/R12-S2 "Open all" sends one request and reads the list again
- **GIVEN** the page of R12-S1 with its counts and total (R11) shown, the `PUT` held and then answered 204, and the next lessons request held and then answered with every lesson open
- **WHEN** the teacher presses "Open all"
- **THEN** the request is `PUT /api/teacher/courses/c1/students/s1/lessons/access` with no body and the CSRF header, sent at once with no dialog; the status line above the table, `role="status"`, reads "Opening all lessons…"; "Open all", "Close all", every row button and every "All students" button have `aria-disabled="true"` and none is natively disabled; "Open all" keeps focus
- **AND** after the 204 the request is `GET /api/teacher/courses/c1/students/s1/lessons`; until it answers the rows, the counts, the total and the pending status stay as they were, and no "Loading…" or "Loading progress…" is shown
- **AND** after the answer every row shows the answered state, the status reads "All lessons are open.", no button is `aria-disabled` and focus is still on "Open all"
- **AND** no progress request is sent and the counts and the total are unchanged
- **AND** in a second run where every lesson is already open, "Open all" is not disabled and a press sends the same request

#### Scenario: web-course-students/R12-S3 "Close all" asks first and puts the safe choice first
- **GIVEN** the page of R12-S1, in one run with the status "All lessons are open." shown
- **WHEN** the teacher presses "Close all", and then, one per run, presses "Keep open", presses Escape and presses the close control
- **THEN** a dialog titled "Close all lessons for Anna Smith?" opens with the text "The student stops seeing these lessons. Their answers are kept." and the buttons "Keep open" (secondary) and then "Close all lessons" (danger), and focus is on "Keep open"
- **AND** an earlier status, or the alert of a failed "Open all", is cleared when the press opens the dialog
- **AND** in every run the dialog closes, no `DELETE` and no lessons request is sent, the rows are unchanged, and focus is on "Close all"

#### Scenario: web-course-students/R12-S4 A confirmed "Close all" locks the dialog until the list is read again
- **GIVEN** the "Close all" dialog of R12-S3, the `DELETE` held and then answered 204, and the next lessons request held and then answered with every lesson closed
- **WHEN** the teacher presses "Close all lessons" and then presses Escape
- **THEN** the request is `DELETE /api/teacher/courses/c1/students/s1/lessons/access` with no body; while it is held and then while the lessons request is held, the dialog stays open, the pressed button is disabled, reads "Closing…", has `aria-busy="true"` and keeps its width, "Keep open" and the close control are disabled, Escape does nothing and the rows behind are unchanged
- **AND** after the answer the dialog closes, every row shows the badge "Closed", the status reads "All lessons are closed." with `role="status"` and focus is on the `h1` "Lessons for Anna Smith"
- **AND** no progress request is sent and the counts and the total are unchanged

#### Scenario: web-course-students/R12-S5 A failed "Close all" stays in its dialog
- **GIVEN** the "Close all" dialog of R12-S3 and the `DELETE` failing with status 500
- **WHEN** the teacher presses "Close all lessons"
- **THEN** the dialog stays open with the translated generic error as an alert banner, focus is on "Close all lessons", no lessons request is sent, the rows are unchanged and no status is shown
- **AND** a second press of "Close all lessons" sends a new `DELETE`, and "Keep open" closes the dialog with the rows unchanged and focus on "Close all"

#### Scenario: web-course-students/R12-S6 A failed "Open all" can be tried again
- **GIVEN** the page of R12-S1 and the first `PUT` of "Open all" failing with status 500; the second `PUT` is held and then answers 204 in one run and 500 in another, and the following lessons request answers with every lesson open
- **WHEN** the teacher presses "Open all" and then "Try again"
- **THEN** after the first answer the pending status is cleared, an alert with the translated generic error and a secondary button "Try again" stands between the status line and the table, the rows are unchanged, no lessons request is sent, focus is on "Open all" and no button is `aria-disabled`
- **AND** "Try again" sends the `PUT` again; while it runs the alert stays, the button keeps focus with `aria-disabled="true"`, a second press sends nothing and no pending status is shown
- **AND** while the retry runs, "Open all", "Close all", every row button and every "All students" button have `aria-disabled="true"`, none is natively disabled, and a press on any of them sends nothing and opens no dialog
- **AND** on the 204 the list is read again, the alert goes, the status reads "All lessons are open." and focus is on the `h1`; when the teacher moved focus to another control meanwhile, it stays there
- **AND** on the 500 the alert stays and focus stays on "Try again"
- **AND** in a further run a press of a row button while the alert shows clears the alert and sends the row's own request

#### Scenario: web-course-students/R12-S7 The change is saved but the list cannot be read again
- **GIVEN** the page of R12-S1, the bulk call answered 204 and the following lessons request answered 500, in one run for "Close all lessons" and in a second for "Open all"
- **WHEN** the teacher sends the call
- **THEN** in both runs the old rows, counts and total stay, no success status is shown, and between the status line and the table an alert "Your change is saved, but the list could not be reloaded." has a secondary button "Try again"
- **AND** in the first run the dialog closes and focus is on "Try again"; in the second run focus is still on "Open all"
- **AND** "Open all", "Close all", every row button and every "All students" button stay `aria-disabled="true"`; a press on any of them sends nothing, opens no dialog and leaves the alert
- **AND** the "Results" links are not disabled and a press on one still opens the results page

#### Scenario: web-course-students/R12-S8 "Try again" after a failed re-read only reads the list
- **GIVEN** the alert of R12-S7 and a held second lessons request, answering 200 in one run, 500 in a second and 404 `NOT_FOUND` in a third
- **WHEN** the teacher presses "Try again" twice
- **THEN** one `GET /api/teacher/courses/c1/students/s1/lessons` is sent and no `PUT`, `DELETE` or progress request; while it runs the alert stays and the button keeps focus with `aria-disabled="true"`
- **AND** while it runs, "Open all", "Close all", every row button and every "All students" button stay `aria-disabled="true"`, and a press on any of them sends nothing and opens no dialog
- **AND** on 200 the rows show the answered state, the alert goes, no status is shown, no button is `aria-disabled` and focus is on the `h1`; when the teacher moved focus to another control meanwhile, it stays there
- **AND** on 500 the alert stays, the buttons stay `aria-disabled` and focus stays on "Try again"
- **AND** on 404 the page shows the not-assigned state of R3-S9 and focus is on the `h1`

#### Scenario: web-course-students/R12-S9 The student is no longer assigned, or the session ends
- **GIVEN** the page of R12-S1, and in separate runs: the `PUT` of "Open all" answers 404 `NOT_FOUND`; the `DELETE` of "Close all" answers 404; the call answers 204 and the following lessons request 404; the call answers 401; the call answers 204 and the lessons request 401
- **WHEN** the teacher sends the call
- **THEN** in the first three runs any dialog closes and the page shows the not-assigned state of R3-S9 with the `h1` "Lessons" focused, no header buttons, no table, no total and no "Try again"
- **AND** in the last two runs the session-ended flow of web-auth R6 runs and the login page is shown, with no dialog left open over it

#### Scenario: web-course-students/R12-S10 The list read again has no lessons
- **GIVEN** the page of R12-S1, the bulk call answered 204 and the following lessons request answered `[]`, in one run for "Open all" and in a second for "Close all"
- **WHEN** the teacher sends the call
- **THEN** the page shows the empty text and the "Go to the course" link of R3-S5, with no table, no total, no "Open all" or "Close all" button, no status and no alert
- **AND** any dialog closes and focus is on the `h1`

#### Scenario: web-course-students/R12-S11 Only one request runs at a time
- **GIVEN** the page of R12-S1, with the `PUT` of "Open all" held in one run, its re-read held in a second run and the `PUT` of the row "Greetings" held in a third
- **WHEN** the teacher presses, in the first two runs, "Open all" again, "Close all", a row button and an "All students" button, and in the third run "Open all", "Close all" and an "All students" button
- **THEN** no further request is sent, no dialog opens, nothing on the page changes and no focus moves
- **AND** while the request runs "Open all", "Close all", every row button and every "All students" button have `aria-disabled="true"` and none is natively disabled; after the last answer none has it

#### Scenario: web-course-students/R12-S12 A late answer changes nothing on another page
- **GIVEN** "Open all" pressed for "Anna Smith" with the re-read of her list held
- **WHEN** the teacher goes to the course page, opens the lessons page of "Boris Ivanov", and the held request then answers
- **THEN** Boris's page keeps his rows, shows no status and no alert of the earlier call, and no focus moves

#### Scenario: web-course-students/R12-S13 A progress error and a bulk error show together
- **GIVEN** the progress request failed (R11-S7), and then "Open all" failed with status 500, in a second run with its re-read failing after a 204
- **WHEN** the teacher looks at the page and presses each "Try again"
- **THEN** there are two alerts, the progress one first and the bulk one between it and the table, each with its own button named "Try again"
- **AND** the first button sends only the progress request and leaves the bulk alert; the second sends only the bulk retry (the `PUT` in the first run, the lessons `GET` in the second) and leaves the progress alert

#### Scenario: web-course-students/R12-S14 "Open all" and "Close all" read in Russian
- **GIVEN** the UI language `ru` and the student «Анна Иванова»
- **WHEN** the teacher uses "Open all" and "Close all", opens the confirmation, and in other runs sees a failed call and a failed re-read
- **THEN** the buttons read «Открыть все» and «Закрыть все», the pending status «Открытие всех уроков…», and the statuses «Все уроки открыты.» and «Все уроки закрыты.»
- **AND** the dialog reads «Закрыть все уроки для ученика: Анна Иванова?» with the text «Ученик перестанет видеть эти уроки. Его ответы сохранятся.», the buttons «Оставить открытыми» and «Закрыть все уроки», busy «Закрытие…»
- **AND** the failed re-read reads «Изменение сохранено, но обновить список не удалось.», the button «Повторить попытку», and no text is English

#### Scenario: web-course-students/R12-S15 The buttons and the confirmation fit a phone and 200% zoom
- **GIVEN** the UI language `en` in one run and `ru` in another, a student whose name is 60 Cyrillic letters without spaces, the progress error and a failed "Open all" shown, at 360 CSS px and, in a second run, at 200% browser zoom
- **WHEN** the teacher looks at the page and opens the "Close all" confirmation
- **THEN** the page has no horizontal scroll, "Open all" and "Close all" are fully visible (they wrap under each other only when one line is too narrow) and no control or text is clipped
- **AND** in the dialog the name wraps and is never truncated, and at 360 CSS px the buttons are stacked with "Keep open" first

#### Scenario: web-course-students/R12-S16 "Open all" and "Close all" work by keyboard
- **GIVEN** the page of R12-S1 with three lessons, at 64rem and wider, and in a second run below 64rem
- **WHEN** the teacher tabs from the top of the page, presses Enter on "Open all", then opens "Close all" with Space and closes it with Escape
- **THEN** "Open all" and then "Close all" come after the app frame's controls (and the back button below 64rem) and before the table's controls, and each shows the `:focus-visible` outline
- **AND** Enter sends the `PUT`; in the dialog the order is the close control, "Keep open", "Close all lessons", focus does not leave the open dialog by Tab, and after Escape focus is on "Close all"

### Requirement: R13 Open or close one lesson for every student of the course

Each row of the student's lessons page SHALL end with a button "All students" that opens a dialog listing the course's students with the lesson's state from `GET .../courses/{courseId}/lessons/{lessonId}/students`. "Open for all" SHALL send `PUT .../courses/{courseId}/lessons/{lessonId}/access` at once, "Close for all" `DELETE` after a confirmation. After a 204 the page SHALL read its lessons list again, without a progress request. A failed call other than 404 SHALL stay in the dialog.

#### Scenario: web-course-students/R13-S1 Every row ends with "All students"
- **GIVEN** the page of R12-S1
- **WHEN** the teacher looks at the table
- **THEN** each row's controls are, in this order, the link "Results", the button "Open" or "Close", and a button with the word "All students" and the accessible name "All students: " followed by the lesson title, muted as the word button beside it

#### Scenario: web-course-students/R13-S2 The dialog lists the course's students with the lesson's state
- **GIVEN** the lesson "Greetings" (id `l1`) with the students "Anna Smith" (open) and "Boris Ivanov" (closed), and the students request held, then answered; in a second run every student is already open
- **WHEN** the teacher presses "All students" on the row "Greetings"
- **THEN** a dialog titled "All students: Greetings" opens and `GET /api/teacher/courses/c1/lessons/l1/students` is sent; while it is held the dialog shows "Loading…", "Close for all" and "Open for all" are disabled and focus is on "Cancel"
- **AND** after the answer a list named "Students of the course" holds the students in the order returned, each with the name and, visibly, the word "Open" or the badge "Closed" with the `lock` icon
- **AND** an earlier status, or the alert of a failed "Open all", is cleared when the press opens the dialog
- **AND** the foot holds "Cancel", "Close for all" (secondary) and "Open for all" (primary), focus stays on "Cancel", and in the second run both actions are enabled too

#### Scenario: web-course-students/R13-S3 The list cannot be loaded or is empty
- **GIVEN** the students request fails with status 500 in one run, answers 200 with a malformed entry (no id, a name that is not a string, or `open` that is not a boolean) in a second, and answers `[]` in a third
- **WHEN** the teacher presses "All students", and in the first run presses "Try again"
- **THEN** in the first two runs the dialog shows the alert "The students could not be loaded." with no list, and in its foot "Cancel" and a secondary "Try again" in the place of "Open for all", with no "Close for all"
- **AND** while the retry is pending "Try again" keeps focus with `aria-disabled="true"`; after a successful retry the list is shown and focus is on "Cancel"; after another failure the alert stays and focus stays on "Try again"
- **AND** in the third run the dialog shows "No students are assigned to this course." with "Cancel" as the only foot button, focused

#### Scenario: web-course-students/R13-S4 Closing the dialog sends nothing and a late list is ignored
- **GIVEN** the "All students" dialog of "Greetings", with the list shown in one run and the students request held in a second
- **WHEN** the teacher presses "Cancel", Escape or the close control
- **THEN** the dialog closes, no `PUT`, `DELETE` or lessons request is sent, the rows are unchanged and focus is on the "All students" button of "Greetings"
- **AND** in the second run a late answer (success, 404 or another failure) changes nothing and shows nothing, and a dialog opened meanwhile for "Past simple" shows only the answer of its own request

#### Scenario: web-course-students/R13-S5 "Open for all" opens the lesson and reads the list again
- **GIVEN** the dialog of R13-S2, the `PUT` held and then answered 204, and the next lessons request held and then answered with "Greetings" open
- **WHEN** the teacher presses "Open for all" and then presses Escape
- **THEN** the request is `PUT /api/teacher/courses/c1/lessons/l1/access` with no body and the CSRF header; while it and then the lessons request are held, the dialog stays open, the pressed button is disabled, reads "Opening…", has `aria-busy="true"` and keeps its width, "Cancel", "Close for all" and the close control are disabled and Escape does nothing
- **AND** after the answer the dialog closes, the row "Greetings" is open with the button "Close", the status reads "Greetings is open for all students." with `role="status"` and focus is on the `h1`
- **AND** `GET /api/teacher/courses/c1/students/s1/lessons` is sent once, no progress request is sent and the counts and the total are unchanged

#### Scenario: web-course-students/R13-S6 "Close for all" asks first in a dialog that replaces the list
- **GIVEN** the dialog of R13-S2
- **WHEN** the teacher presses "Close for all", and then, one per run, presses "Keep open", presses Escape and presses the close control
- **THEN** the list dialog is gone and one dialog titled "Close Greetings for all students?" is shown with the text "No student of the course sees this lesson. Their answers are kept." and the buttons "Keep open" (secondary) and "Close for all" (danger), with focus on "Keep open"
- **AND** in every run the list dialog is shown again with the same list, without a new request, focus is on its "Close for all" button, and no `DELETE` is sent

#### Scenario: web-course-students/R13-S7 A confirmed "Close for all" closes the lesson
- **GIVEN** the confirmation of R13-S6, the `DELETE` held and then answered 204, and the next lessons request held and then answered with "Greetings" closed
- **WHEN** the teacher presses "Close for all"
- **THEN** the request is `DELETE /api/teacher/courses/c1/lessons/l1/access`; while it and then the lessons request are held, the confirmation stays open, "Close for all" reads "Closing…" with `aria-busy="true"` at the same width, "Keep open" and the close control are disabled and Escape does nothing
- **AND** after the answer the dialog closes, the row "Greetings" shows the badge "Closed", the status reads "Greetings is closed for all students." and focus is on the `h1`
- **AND** no progress request is sent

#### Scenario: web-course-students/R13-S8 A failed call stays in the dialog
- **GIVEN** the `PUT` of "Open for all" failing with status 500 in one run and the `DELETE` of "Close for all" in a second
- **WHEN** the teacher sends the call
- **THEN** in each run the dialog that sent it stays open with the translated generic error as an alert banner, focus is on the pressed button, the other buttons are usable, no lessons request is sent and the page behind is unchanged
- **AND** a second press sends a new request, and closing the dialogs afterwards returns focus to the row's "All students"

#### Scenario: web-course-students/R13-S9 The change is saved but the list cannot be read again
- **GIVEN** the `PUT` of "Open for all" in one run and the `DELETE` of "Close for all" in a second answered 204, and the following lessons request answered 500
- **WHEN** the teacher sends the call, and then presses "Try again" with the next lessons request held and then answering 200
- **THEN** the dialog closes, the old rows stay, no success status is shown, the alert "Your change is saved, but the list could not be reloaded." with "Try again" is shown with focus on the button, and the page's buttons stay `aria-disabled` as in R12-S7
- **AND** "Try again" sends only the lessons `GET`; while it is held, "Open all", "Close all", every row button and every "All students" button stay `aria-disabled="true"`, and a press on any of them sends nothing and opens no dialog
- **AND** after the answer the rows show the new state, the alert goes and focus is on the `h1`

#### Scenario: web-course-students/R13-S10 A lesson, student or course that is gone
- **GIVEN** in separate runs the students request, the `PUT` or the `DELETE` answers 404 `NOT_FOUND`, and the page's lessons request then answers: a list without "Greetings"; 404; a list that still holds "Greetings"; status 500
- **WHEN** the teacher opens the dialog of "Greetings" or sends the call
- **THEN** the page requests its lessons list again (no progress request) and no dialog is left open; after a 404 of a call the dialog stays locked until the list answers; after a 404 of the students request it closes first and the page's buttons are `aria-disabled` until then
- **AND** without "Greetings": its row goes, the alert "This lesson no longer exists. The list has been updated." shows with no success status, and focus is on the "All students" button of the next row, else of the row before, else on the `h1` with the empty text of R3-S5
- **AND** on 404: the page shows the not-assigned state of R3-S9 with focus on the `h1`
- **AND** with "Greetings" still listed, or on 500: the rows show the list's answer (on 500 the old rows), the translated generic error shows as an alert with no "Try again", and focus is on the "All students" button of "Greetings"

#### Scenario: web-course-students/R13-S11 The list read again is empty or not found, or the session ends
- **GIVEN** in separate runs: a call of the dialog answered 204 and the lessons request `[]`; a call of the dialog answered 204 and the lessons request 404 `NOT_FOUND`; the students request answered 401; the `PUT` or `DELETE` answered 401; the call answered 204 and the lessons request 401
- **WHEN** the teacher opens the dialog or sends the call
- **THEN** in the first run the dialog closes, the page shows the empty state of R12-S10 with no status, and focus is on the `h1`
- **AND** in the second run the dialog closes and the page shows the not-assigned state of R3-S9 with focus on the `h1`, with no success status and no "Try again"
- **AND** in every other run the session-ended flow of web-auth R6 runs and the login page is shown, with no dialog left open over it

#### Scenario: web-course-students/R13-S12 The per-lesson action reads in Russian
- **GIVEN** the UI language `ru`, the lesson «Приветствия», the students «Анна Иванова» (open) and «Борис Петров» (closed)
- **WHEN** the teacher opens the dialog, opens the lesson for all, closes it for all, and in other runs sees the loading, load-error and empty states
- **THEN** the row button reads «Все ученики» with the accessible name «Все ученики: Приветствия», which is also the dialog title; the list is named «Ученики курса», the states read «Открыт» and «Закрыт», and the foot «Отмена», «Закрыть всем» and «Открыть всем», busy «Открытие…» and «Закрытие…»
- **AND** the confirmation reads «Закрыть урок для всех учеников: Приветствия?» with «Ни один ученик курса не будет видеть этот урок. Ответы сохранятся.» and «Оставить открытым»
- **AND** the load error reads «Не удалось загрузить учеников.», the empty text «К курсу не прикреплён ни один ученик.», and the statuses «Урок открыт всем ученикам: Приветствия.» and «Урок закрыт для всех учеников: Приветствия.», and no text is English

#### Scenario: web-course-students/R13-S13 The dialogs fit a phone, a long list and 200% zoom
- **GIVEN** the UI language `en` in one run and `ru` in another, 100 students with names of up to 60 letters without spaces, a lesson title of 60 letters without spaces, at 360x640 CSS px in one run and at 640x400 CSS px (1280x800 at 200% browser zoom) in another
- **WHEN** the teacher opens "All students" and then the "Close for all" confirmation
- **THEN** at 360x640, on opening the list, the dialog title, the list's own scroll area and all three foot buttons are in view and focus is on "Cancel"; the list scrolls in its own area without scrolling the page behind
- **AND** at 640x400 the dialog may scroll as a whole, and the title, the list and every foot button can be reached by scroll and by keyboard
- **AND** there is no horizontal scroll, names and the title wrap and are never truncated, and at 360 CSS px the foot buttons are stacked with "Cancel" or "Keep open" first
- **AND** the row controls of the page wrap without horizontal scroll or clipping

#### Scenario: web-course-students/R13-S14 The per-lesson action works by keyboard
- **GIVEN** the page of R12-S1, at 64rem and wider, and a lesson with 30 students
- **WHEN** the teacher reaches "All students" by Tab, presses Enter, tabs through the dialog, scrolls the list with the arrow keys, and presses Escape
- **THEN** the dialog order is the close control, the list (a named tab stop with a visible focus outline), "Cancel", "Close for all", "Open for all", and focus does not leave the open dialog by Tab
- **AND** the arrow keys scroll the focused list
- **AND** after Escape focus is on the "All students" button that opened the dialog

### Requirement: R14 The earlier check on the teacher's pages
Each answered row of the results page and each answered item of the homework review page SHALL show the entry's `previous` review (`answers` R22) after the answer and before the review controls, in a group titled "Earlier check": the date of the answer it was about, the verdict and the comment, each only when there. A `previous` that is null or has neither a verdict `correct` or `wrong` nor a non-blank comment SHALL show nothing. Its form is that of web-student-content R15.

#### Scenario: web-course-students/R14-S1 A waiting answer shows the earlier verdict and comment before the buttons
- **GIVEN** (Vitest, browser time zone UTC, UI language `en`) the results page with a `free-text` entry with `result` `unchecked`, `checkedAt`, `comment` and `commentedAt` null and `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`
- **WHEN** the page is shown
- **THEN** the row reads, in DOM order, the `h2`, "Waiting for the teacher", the answer, a group named "Earlier check" and then the buttons "Mark correct" and "Mark not correct" and "Add comment"
- **AND** the group reads "Earlier check", "For the answer sent December 20, 2026", "Not correct" with its icon, "Checked on December 21, 2026", "Comment from December 22, 2026" and "Say it slowly", in this order

#### Scenario: web-course-students/R14-S2 A verdict only and a comment only
- **GIVEN** (Vitest, UI language `en`) one entry whose `previous` has `result` `correct`, a `checkedAt`, `comment` and `commentedAt` null, and another whose `previous` has `result` and `checkedAt` null, `comment` "Repeat the ending" and a `commentedAt`, both with `answerSubmittedAt`
- **WHEN** the results page is shown
- **THEN** the first group has the title, the sent line, "Correct" and "Checked on" with its date, and no comment label
- **AND** the second has the title, the sent line, "Comment from" with its date and "Repeat the ending", and no verdict word, icon or "Checked on"

#### Scenario: web-course-students/R14-S3 A missing or unusable earlier review shows nothing and breaks nothing
- **GIVEN** (a unit test of the reader and a Vitest test of the page) entries whose `previous` is null, absent, a string, a number, a list, `{}`, `{result: "unchecked", comment: "  "}`, `{result: "other", comment: 7}`, and one with `result` `wrong` and `checkedAt`, `commentedAt` and `answerSubmittedAt` that are not dates, with `comment` "Kept"
- **WHEN** the results page is shown
- **THEN** every entry but the last shows its row as before, with no group "Earlier check" and no error
- **AND** the last shows the group with "Not correct", no "Checked on" and no "For the answer sent" line, the label "Comment" and "Kept", and nothing reads "Invalid Date"

#### Scenario: web-course-students/R14-S4 The earlier check stands beside a new review
- **GIVEN** (Vitest, UI language `en`) an entry with `result` `correct`, a `checkedAt`, `comment` "Much better" and a `commentedAt`, and `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`
- **WHEN** the results page is shown
- **THEN** the row reads, in DOM order, the `h2`, the current result "Correct", the answer, the group "Earlier check" with "Not correct" and "Say it slowly", the three verdict buttons and then "Much better" with its "Edit comment" and "Remove comment"
- **AND** "Say it slowly" is inside the group and "Much better" is not

#### Scenario: web-course-students/R14-S5 The homework review page shows the same
- **GIVEN** (Vitest, UI language `en`) an `on review` homework with an answered `unchecked` item whose `answer.previous` is `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`, an answered item with `previous` null and an unanswered item
- **WHEN** the homework review page is shown
- **THEN** the first item reads, in DOM order, the answer, the group "Earlier check" with the texts of R14-S1, "Mark correct", "Mark not correct", "Add comment", "Done" and "Send back"
- **AND** the other two items have no group "Earlier check"

#### Scenario: web-course-students/R14-S6 The block stays when the type draws nothing or the row has no verdict buttons
- **GIVEN** (Vitest) entries with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`: a `teacherOnly` item, an item of an unknown type, an item whose `AnswerResult` throws, and an auto-checked gap-fill entry (`correct`, `checkedAt` null)
- **WHEN** the results page is shown
- **THEN** each row shows the group "Earlier check"
- **AND** in the auto-checked row, which has no verdict buttons, it stands before "Add comment"

#### Scenario: web-course-students/R14-S7 A re-read brings the earlier check, and a new review keeps it
- **GIVEN** (Vitest) an `unchecked` entry with `previous` null, a verdict `PUT` answered 409 `ANSWER_CHANGED` with a re-read giving a new answer with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`, and then a `PUT` answered 204 with a re-read giving `result` `correct` and the same `previous`
- **WHEN** the teacher presses "Mark correct" twice
- **THEN** after the first re-read the group "Earlier check" appears above "Mark correct" and the row's new-answer alert stays below the buttons, with focus still on "Mark correct"
- **AND** after the second the row reads "Correct" and the group is unchanged

### Requirement: R15 Attempts used and the hidden marker in an entry
An entry of the results page SHALL show the badge "Hidden from students" under its heading when its `teacherOnly` is `true`, and the line "Attempts: {used} of {max}" under its result line when `attempts` and `maxAttempts` are both positive integers, with the numbers as sent. Both show whatever the result and the item's type, also where the type draws nothing. Otherwise the entry gains nothing and no error shows.

#### Scenario: web-course-students/R15-S1 A limited, a hidden and a plain entry
- **GIVEN** (Playwright against the real backend) UI language `en`, a lesson of an `en` course with the gap-fill item "Cats" (gaps ("cat", "kitty") and ("mat", "rug")) with `maxAttempts` 3, answered wrong twice with ["kitty", "dog"]; a free-text item "Describe your room", answered and then hidden from students; and the gap-fill item "Dogs" (one gap ("dog")) with no limit, not hidden, answered with ["dog"]
- **WHEN** the teacher opens the results page
- **THEN** "Cats" is an `h2`, the result line "Not correct", the line "Attempts: 2 of 3" and the rows of R6-S1, with no badge
- **AND** "Describe your room" is an `h2`, the badge "Hidden from students", the result line "Waiting for the teacher" and the sent answer, with no attempts line
- **AND** "Dogs" is as in R6-S1, with neither the badge nor the line

#### Scenario: web-course-students/R15-S2 An item that is both hidden and limited
- **GIVEN** (Playwright against the real backend) a gap-fill item with `maxAttempts` 3, answered wrong once and then hidden from students
- **WHEN** the teacher opens the results page
- **THEN** the entry reads in this order: the `h2`, the badge "Hidden from students", the result line "Not correct", the line "Attempts: 1 of 3", the answer rows

#### Scenario: web-course-students/R15-S3 A correct answer to a limited item
- **GIVEN** (Playwright against the real backend) a gap-fill item with `maxAttempts` 3, answered correctly at the first attempt
- **WHEN** the teacher opens the results page
- **THEN** the result line "Correct" is followed by the line "Attempts: 1 of 3"

#### Scenario: web-course-students/R15-S4 A lowered limit, then no limit and not hidden
- **GIVEN** (Playwright against the real backend) a gap-fill item with `maxAttempts` 3, answered wrong twice, then hidden from students, its limit lowered to 1
- **WHEN** the teacher opens the results page
- **THEN** the entry shows the badge and the line "Attempts: 2 of 1"
- **AND** after the teacher removes the limit and shows the item to students, a reload of the page shows the entry with neither the line nor the badge

#### Scenario: web-course-students/R15-S5 Missing and malformed values
- **GIVEN** (Vitest tests of the parser and of the results page with stubbed answers) entries whose `attempts`, `maxAttempts` or `teacherOnly` are missing, `null` or malformed: a string, 0, a negative number, a fraction or an object for a number, and "true" or 1 for `teacherOnly`; among them an entry with an unusable `attempts` and a valid `maxAttempts`, one with a valid `attempts` and an unusable `maxAttempts`, and a valid control entry that is hidden and limited
- **WHEN** the entries are read and shown
- **THEN** no attempts line shows when either number is unusable, and no badge unless `teacherOnly` is `true`
- **AND** neither of the two entries with one usable number shows the line, and the control entry shows both the line and the badge
- **AND** no error shows, and each entry keeps its heading, result line and answer

#### Scenario: web-course-students/R15-S6 The type or the result shows nothing
- **GIVEN** (Vitest tests with a stub registry) hidden and limited entries: of an unknown type, of a type without `AnswerResult`, of a type whose `AnswerResult` throws, of a type whose `project` throws, one with no title, and one whose `result` is unknown
- **WHEN** they are rendered
- **THEN** each shows, in this order, its heading (the catalogue name for the untitled one), the badge, the result line where the result is known, and the attempts line
- **AND** the entry with the unknown result has no result line and still shows the badge and the attempts line

### Requirement: R16 Attempts and the marker in Russian, on phones and by keyboard
The badge and the line of R15 SHALL be in the UI language, also in a course of another language, SHALL wrap when they do not fit and never be cut off at 360 and 320 CSS px and at 200% zoom, and SHALL be plain text in reading order after the heading: neither is focusable or has a role or a name of its own.

#### Scenario: web-course-students/R16-S1 Both texts read in Russian in an English course
- **GIVEN** (Playwright against the real backend) the UI language `ru`, a course with the target language `en`, and a hidden gap-fill item with `maxAttempts` 3, answered wrong twice
- **WHEN** the teacher opens the results page
- **THEN** the entry shows the badge «Скрыт от учеников» and the line «Попытки: 2 из 3», with no English text among them
- **AND** neither carries the course's `lang`, on itself or on an element around it in the page's content

#### Scenario: web-course-students/R16-S2 Phones, wider text and 200% zoom
- **GIVEN** (Playwright against the real backend) in `en` and in `ru`, a hidden and limited gap-fill item whose title is 60 letters without spaces, answered wrong
- **WHEN** the teacher opens the results page at 360 and at 320 CSS px, at 200% zoom of a 1280 px window and at a 1280 px window
- **THEN** with the normal font at 360, at 320 and at 200% zoom the page has no horizontal scroll, the badge and the line are complete and inside the reading column, and the attempts text starts where the result word starts
- **AND** with the letter spacing widened to 0.12em and to 0.2em at 360 and at 320, the badge and the line are complete and inside the column
- **AND** with the letter spacing widened to 1em at 320, where the words cannot fit on one line with any font, the badge and the line are still complete and inside the column
- **AND** with the normal font at the 1280 px window, where the words fit on one line with any font, the badge is not stretched: its width equals the width of its words plus its two inline paddings, within 1 px

#### Scenario: web-course-students/R16-S3 Keyboard and reading order
- **GIVEN** (Playwright against the real backend) the results page with a hidden and limited entry
- **WHEN** the entry is read in document order and the badge and the line are inspected
- **THEN** the order is the heading, the badge, the result line, the attempts line
- **AND** neither the badge nor the line is focusable or holds anything focusable, so they add no tab stop, and neither has a `role` or an `aria-label`
