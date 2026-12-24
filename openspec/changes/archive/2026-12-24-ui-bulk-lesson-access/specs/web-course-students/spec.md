## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: R3 Open and close lessons for one student

Each student's name in the course page's Students section (R1) SHALL link to `/teacher/courses/{courseId}/students/{studentId}`, a page that lists the course's lessons for that student, each with a "Closed" badge or the visually hidden word "Open", the link "Results" (R5), one word button "Open" or "Close" and "All students" (R13). The page SHALL list lessons only when the student's name is known, and a press SHALL send `PUT` or `DELETE`, one request at a time, and change the row after the 204.

#### Scenario: web-course-students/R3-S1 The lessons of one student are listed with their access
- **GIVEN** the course "English B1" (id `c1`) with the assigned students "Anna Smith" (id `s1`) and "Boris Ivanov", and the backend returns for `s1`, in this order, the lessons "Greetings" (position 1, closed), "At the market" (position 2, open since 2026-12-02T10:00:00Z) and "Past simple" (position 3, closed)
- **WHEN** the teacher opens `/teacher/courses/c1` at 64rem and wider and activates the link "Anna Smith" in the Students table
- **THEN** the address is `/teacher/courses/c1/students/s1`, the request is `GET /api/teacher/courses/c1/students/s1/lessons`, the one `h1` reads "Lessons for Anna Smith" and has focus, and the rail item "Courses" has `aria-current="page"`
- **AND** a table named "Lessons of the course" has the column headers Lesson and Actions (no Access column) and the rows in the order returned; each row shows its position number in muted text before the title
- **AND** the rows "Greetings" and "Past simple" show the badge "Closed" with the `lock` icon on the title line after the title and the button "Open" with the accessible name "Open lesson: " followed by the title; the row "At the market" shows no badge, has the visually hidden word "Open" after its title (read by a screen reader, not seen) and the button "Close" with the accessible name "Close lesson: At the market"
- **AND** every row also shows the link "Results" with the accessible name "Results: " followed by the title, before the button in the same actions cell (R5-S1), and after that button a button "All students" with the accessible name "All students: " followed by the title (R13-S1)
- **AND** the header holds the buttons "Open all" and "Close all" (R12-S1), and the page has no primary button, no switch or checkbox, no count of open lessons, and no `aria-pressed` on the row buttons, and on this width no link back to the course is shown in the page body: the only links in the page body are the three "Results" links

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
- **AND** at 64rem and wider the page has no back button and no link to the course besides the not-assigned, no-lessons states (the only links in the page body are the "Results" links of the rows), and the rail item "Courses" is current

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
- **THEN** the `h1` reads «Уроки ученика: Анна Иванова» (without the name, «Уроки»), the table is named «Уроки курса» with the columns «Урок» and «Действия», the badge reads «Закрыт» after the title, the visually hidden word of an open row reads «Открыт», and the buttons read «Открыть» and «Закрыть» with the accessible names «Открыть урок: » and «Закрыть урок: » and the lesson title
- **AND** the pending statuses read «Открытие урока: Приветствия…» and «Закрытие урока: На рынке…», the statuses «Урок открыт: Приветствия.» and «Урок закрыт: На рынке.», the load error «Не удалось загрузить уроки.» with «Повторить попытку», the empty text «В курсе пока нет уроков. Добавьте урок на странице курса.» with the link «К курсу», the not-assigned alert «Ученик больше не прикреплён к этому курсу.», and the gone alert «Этого урока больше нет. Список обновлён.»
- **AND** no text on the page is English

#### Scenario: web-course-students/R4-S2 The page fits a phone in both languages
- **GIVEN** the UI language is `en` in one run and `ru` in another, at 360 CSS px, with a student whose name is 60 Cyrillic letters without spaces and a lesson whose title is 60 Cyrillic letters without spaces, and the course page's Students table holding that student
- **WHEN** the teacher opens the course page, follows the student's name link, opens a lesson and closes it, and sees the load error, the empty state and the not-assigned state
- **THEN** in every case the page has no horizontal scroll, the long name wraps and is never truncated in the Students table, in the `h1`, in the title bar and in the status line, and the long lesson title wraps in its row and in the pending status and the status and in the accessible names of the link and of both buttons
- **AND** each row is a block: the title with its position number and, when closed, the badge after the title (wrapping under it when narrow), and, on their own line, the link "Results", the word button and the button "All students" (wrapping under each other only when the line is too narrow), and a long pending status wraps instead of widening the page
- **AND** the last row is not hidden by the fixed tab bar

#### Scenario: web-course-students/R4-S3 Keyboard order and focus
- **GIVEN** the student's lessons page with three lessons, at 64rem and wider, and in a second run below 64rem
- **WHEN** the teacher tabs from the top of the page and presses Enter or Space on a row button
- **THEN** the order is the page controls of the app frame, then "Open all" and "Close all" (R12), then, for each row from the first to the last, the link "Results", the row button and "All students", then the tab bar below 64rem; each link and button shows the `:focus-visible` outline and is reached by Tab only once, also while another request runs (the buttons are `aria-disabled`, not natively disabled; the links never are)
- **AND** pressing Enter or Space on "Open" or "Close" starts one request, and after the answer focus is on the same row's button, so the teacher can press again with the keyboard
- **AND** after the link on the course page is activated by Enter, focus is on the `h1` of the new page

#### Scenario: web-course-students/R4-S4 The page works at 200% zoom
- **GIVEN** the student's lessons page with lessons, a status line and an error banner, at 200% browser zoom
- **WHEN** the teacher uses the page and the Students table's links
- **THEN** the page has no horizontal scroll and no control or text is clipped

### Requirement: R5 The Results link and the results page of one student's lesson

Each row of the student's lessons page (R3) SHALL hold a link "Results" to `/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}`, a page for teachers only that reads `GET /api/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}/answers` and shows the answered items (R6). The heading and the back link take the lesson title and the student's name from the router state only. The scenarios give the states, access, languages, phones, keyboard and the whole flow.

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
- **THEN** in both runs the address is `/teacher/courses/c1/students/s1/lessons/{lessonId}`, the page requests `GET /api/teacher/courses/c1/students/s1/lessons/{lessonId}/answers` once and the course once, the one `h1` reads "Results: Greetings" and has focus, and the rail item "Courses" has `aria-current="page"`
- **AND** above the `h1` a back link reads "Back: Anna Smith" and leads to `/teacher/courses/c1/students/s1`, the page is the reading layout of the lesson pages (a white reading area with a `--reading-width` column), and no table is shown
- **AND** the page makes no request for the student's lessons and none for the course's students

#### Scenario: web-course-students/R5-S3 A modified click opens the page in a new tab
- **GIVEN** (Playwright against the real backend, on the Chromium projects: WebKit opens no tab on a modified click) the student's lessons page of R5-S2
- **WHEN** the teacher clicks "Results: Greetings" with Ctrl or Cmd held, and in a second run with the middle button
- **THEN** in both runs a new tab opens with the address of R5-S2 and the page of R5-S4 (no names), and the first tab stays on the student's lessons page with its rows unchanged

#### Scenario: web-course-students/R5-S4 A pasted address and a reload
- **GIVEN** (Playwright against the real backend) the answered lesson "Greetings" of "Anna Smith" as in R5-S2, UI language `en`
- **WHEN** the teacher opens the results address directly (a pasted address has no router state), and in a second run opens it from the link and then reloads the page
- **THEN** in the first run the page requests the answers and the course once each, together, and no other request to `/api/teacher` is made; the `h1` reads "Results" before and after the answers arrive, never a student's name or another lesson's title, the back link reads "Back: Lessons" and leads to `/teacher/courses/c1/students/s1`, the items of R6 are shown, and below 64rem the title bar has the back button named "Back: Lessons" and the parent line "Lessons" (`lessonAccess.titleFallback`, as R3-S3 shows "Course")
- **AND** in the second run, after the reload, the `h1` still reads "Results: Greetings" and the back link "Back: Anna Smith" (the browser keeps the history state across a reload)
- **AND** in a Vitest test each key of the signed-in teacher's own router state (web-client R49) is read on its own: a `lessonTitle` or a `studentName` that is missing, empty or not a string is ignored and its fallback of the first run is shown, so such a state with a valid `studentName` and no `lessonTitle` gives the `h1` "Results" and the back link "Back: Anna Smith", and the reverse gives "Results: Greetings" and "Back: Lessons"
- **AND** a first load moves no focus (web-client R36-S17)

#### Scenario: web-course-students/R5-S5 The answers are loading
- **GIVEN** (Playwright with `page.route` holding the answers request) the results page opened from the link in one run and by a pasted address in a second, UI language `en`
- **WHEN** the page loads
- **THEN** the `h1` reads "Results: Greetings" (first run) or "Results" (second run), the back link is shown, and the body text "Loading…" is shown with no items, no "No answers yet." and no alert
- **AND** after the held request answers the items are shown, the `h1` is unchanged, and no focus moves

#### Scenario: web-course-students/R5-S6 The results cannot be loaded and the load can be retried
- **GIVEN** (Playwright with `page.route`) the answers request fails with status 500, and in the first run the next request answers 200 with one answered item, in a second run it fails again, and in a third run it answers 404 `NOT_FOUND`
- **WHEN** the teacher opens the results page from the link and presses "Try again"
- **THEN** the page shows the `h1`, the back link and an alert "The results could not be loaded." with a separate secondary "Try again" button and no items
- **AND** while the retry is pending the button is busy (`aria-disabled="true"`, not natively disabled) and keeps focus; in the first run the item is shown and, when the teacher has not moved focus meanwhile, focus is on the `h1`; in the second run the alert stays and, on the same condition, focus stays on "Try again"
- **AND** in the third run the page shows the not-found state of R5-S7 and, when the teacher has not moved focus meanwhile, focus is on the `h1`

#### Scenario: web-course-students/R5-S7 Not found is one state for every cause
- **GIVEN** (Playwright against the real backend) teacher A's course `c1` with the student "Anna Smith" and the lesson "Greetings", UI language `en`, and the answers request answered 404 `NOT_FOUND` in each of the first four runs: the student was unassigned after the teacher opened the student's page; the lesson was deleted; teacher B (who owns neither) opens the address of teacher A; the address has the malformed lesson id `not-a-uuid`; and in a fifth run the answers request answers 200 with one answered item and the course read answers 404 (as R6-S8 run 4); a sixth run repeats the first at 360 CSS px
- **WHEN** the teacher presses "Results: Greetings" (the first, second and sixth runs) or opens the address (the others)
- **THEN** in every run the page shows the alert "These results are not available. The student may have been unassigned or the lesson removed." and the link "Go to the course" to `/teacher/courses/c1`, no items (the answered item of the fifth run is not shown) and no "No answers yet.", and the `h1` reads "Results" even when the router state holds a title, and no title or name of teacher A's data is shown to teacher B
- **AND** at 64rem and wider the back link reads "Back: Lessons", and below 64rem there is no back link, the parent line reads "Lessons" and the back button is named "Back: Lessons": no student's name is shown, also to the teacher who opened the page from the link
- **AND** when the page was reached from the link, focus is on the `h1`; on a first load (a pasted address) the app moves no focus

#### Scenario: web-course-students/R5-S8 A lesson without answers
- **GIVEN** (Playwright against the real backend) "Anna Smith" has answered nothing in the open lesson "Greetings", and in a second run in the closed lesson "Past simple" (the endpoint answers 200 `[]`), and in a third run she answered "Past simple" while it was open and the teacher then closed it (a student cannot answer a closed lesson; the answers endpoint still returns the entries, answers R9-S3)
- **WHEN** the teacher opens the results page from the link
- **THEN** in the first two runs the page shows the `h1`, the back link and the plain text "No answers yet." in the reading column, and the text element itself has no `role`, no icon, no control, no table and no image, and the text is not announced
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
- **THEN** as for every route under `/teacher` (web-auth R2-S1 and R2-S4), the admin is sent to `/admin`, the student to `/student` and the visitor to the login page, and no answers or course request is made in any run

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
- **AND** on the results page the order is the page controls of the app frame, then (at 64rem and wider) the back link or (below it) the back button, then the controls of the page's content in order, then the tab bar below 64rem; "Try again" of R5-S6 is reachable by keyboard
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
