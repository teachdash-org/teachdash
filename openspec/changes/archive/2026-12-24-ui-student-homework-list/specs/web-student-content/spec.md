## MODIFIED Requirements

### Requirement: R1 The student's course list

`/student` SHALL keep its heading, banner and join status and SHALL list the courses from `GET /api/student/courses` as a short link list capped at `--home-width`: one row per course in the backend's order, the title only, as a link to `/student/courses/<id>`. It SHALL show loading, empty (generic text, no link) and load-error states (a non-list 200 or a malformed course is a load error), and fit 360 and 320 CSS px in `en` and `ru`.

#### Scenario: web-student-content/R1-S1 The student's courses are listed as links
- **GIVEN** the backend returns three courses for a logged-in student
- **WHEN** the student opens `/student`
- **THEN** the page shows the h1 "Student cabinet" (Russian «Кабинет ученика») and under it a list named "Your courses" (Russian «Ваши курсы») with three rows in the order the backend returned them, each row showing only the course title as a link to `/student/courses/<id>`
- **AND** each link has the accent colour, weight 600 and the underline offset of the Courses table link, its accessible name equals the visible title, and no row shows a language, a count or an icon-only control
- **AND** the list is no wider than `--home-width` (44rem) plus one `--space-group` on each side, and the rail's Home item has `aria-current="page"` (web-client R36-S29)
- **AND** exactly one `GET /api/student/courses` request is sent

#### Scenario: web-student-content/R1-S2 A course link opens the lesson list
- **GIVEN** the student's course list is shown
- **WHEN** the student activates a course link with a plain click or with Enter
- **THEN** `/student/courses/<id>` is shown without a page reload and its h1 is focused (web-client R36-S9)
- **AND** a click with Cmd, Ctrl or the middle button is not intercepted, so the browser opens the link itself

#### Scenario: web-student-content/R1-S3 The courses are loading
- **GIVEN** the courses response is held
- **WHEN** the student opens `/student`
- **THEN** the h1 is shown with the plain localized loading text under it and no list, and the empty text is not shown
- **AND** the empty text appears only if the response is an empty list

#### Scenario: web-student-content/R1-S4 A student with no courses sees a generic text
- **GIVEN** the backend returns `[]`
- **WHEN** the student opens `/student`
- **THEN** the page shows "No courses have been assigned to you yet. Your teacher assigns them." (Russian «Вам пока не назначены курсы. Курсы назначает учитель.») under the h1, with no list, no box, no button and no link to Teachers

#### Scenario: web-student-content/R1-S5 The courses fail to load and Try again works
- **GIVEN** the request fails with a server error
- **WHEN** the student opens `/student`
- **THEN** an alert "Your courses could not be loaded." (Russian «Не удалось загрузить курсы.») and a separate secondary "Try again" button are shown under the h1, with no list
- **AND** while the retry is pending the alert and the button stay, the button keeps its label, is marked `aria-disabled="true"` (not natively disabled), a press sends no second request, and focus stays on it
- **AND** a successful retry shows the list or the empty text and, when the student has not moved focus meanwhile, moves focus to the h1, not to `<body>`
- **AND** a failed retry keeps the alert and the button, and, when the student has not moved focus meanwhile, focus is on "Try again"

#### Scenario: web-student-content/R1-S6 A response that is not a list is a load error
- **GIVEN** the backend answers 200 with a body that is not a list
- **WHEN** the student opens `/student`
- **THEN** the page shows the load-error alert and "Try again" of R1-S5, never the empty text or a list
- **AND** a list that holds a malformed course (a null entry, no usable id (a non-empty string or a number), or a title that is not a string) is the same load error, even when its other courses are well formed: never a partial list

#### Scenario: web-student-content/R1-S7 The join status stays above the list
- **GIVEN** a student who has just joined a teacher by the join link, with two courses
- **WHEN** `/student` is shown
- **THEN** the join status message is shown under the h1, above the course list, and the h1 takes focus as before
- **AND** the list is shown below it

#### Scenario: web-student-content/R1-S8 The page fits a phone screen
- **GIVEN** a course title of 200 characters without spaces and two ordinary titles
- **WHEN** `/student` is shown 360 and 320 CSS px wide in English and Russian, with the tab bar below
- **THEN** the long title wraps inside its row and is not clipped, the rows form a full-width band with dividers, and the page has no horizontal scroll
- **AND** the tab bar shows four items on one row with Home («Главная») current (web-client R36-S2)

#### Scenario: web-student-content/R1-S9 Only a student reaches the list, and a session end is handled
- **GIVEN** a logged-in admin, a logged-in teacher and a signed-out visitor, one at a time, and a student whose "Try again" gets 401
- **WHEN** each opens `/student`, and the student presses "Try again"
- **THEN** the admin and the teacher go where the guard sends their role, the visitor goes to the login page, and no courses request is sent
- **AND** the student's 401 shows the login page with the translated "your session has ended" message

#### Scenario: web-student-content/R1-S10 A retry of the courses leaves focus where the student moved it
- **GIVEN** the courses request failed and the retried one is held, succeeding in one run and failing in a second
- **WHEN** the student presses "Try again", moves focus to the "Teachers" link of the rail or tab bar while the request runs, and the answer then arrives
- **THEN** focus stays on "Teachers"
- **AND** the first run shows the course list and the second the load-error alert with "Try again"
