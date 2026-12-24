# Spec Delta

## MODIFIED Requirements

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
