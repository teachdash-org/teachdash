# web-student-teachers Specification

## Purpose
The student's Teachers page in the web client: showing the student their teacher, in English
and Russian, on desktop and phones, and by keyboard.

## Requirements

### Requirement: R1 The student's teachers page

`/student/teachers`, opened by students from the Teachers item (web-client R36), SHALL show the heading "Teachers" and the teacher from `GET /api/student/teachers` (at most one entry with id and name) as one plain line of text with no box, count, email, action or back button. It SHALL render the logout-error banner under the heading (web-client R36-S11); a response that is not a list, or holds a malformed teacher, is a load error. The cabinet at `/student` is unchanged.

#### Scenario: web-student-teachers/R1-S1 The student's teacher is shown
- **GIVEN** the backend returns `[{id, name: "Anna Smith"}]` for a logged-in student
- **WHEN** the student presses the Teachers item in the rail, or in the "More" menu below 64rem
- **THEN** `/student/teachers` shows one main heading "Teachers" (Russian «Учителя») and the teacher's name "Anna Smith" as one plain line with no box, and with no count, email, button or back button
- **AND** the page's h1 is focused after the press and is not focused after a first load of the URL
- **AND** exactly one `GET /api/student/teachers` request is sent, and the Teachers item has `aria-current="page"`, and below 64rem "More" has it too (web-client R36-S29)

#### Scenario: web-student-teachers/R1-S2 The student has no teacher
- **GIVEN** the backend returns `[]`, as for a student who has not joined, whose teacher removed them or whose teacher was deactivated
- **WHEN** the student opens `/student/teachers`
- **THEN** the page shows "You do not have a teacher. To join one, open the link the teacher gave you." (Russian «У вас нет учителя. Чтобы присоединиться, откройте ссылку, которую вам дал учитель.») under the heading, with no name line, no button and no word "yet"
- **AND** the status region announces that text once

#### Scenario: web-student-teachers/R1-S3 The teacher is loading
- **GIVEN** the teacher response is held
- **WHEN** the student opens `/student/teachers`
- **THEN** the heading is shown with plain localized loading text under it and no name line
- **AND** the empty text appears only if the response is an empty list

#### Scenario: web-student-teachers/R1-S4 The teacher fails to load and Try again works
- **GIVEN** the request fails with a server error
- **WHEN** the student opens `/student/teachers`
- **THEN** an alert "Your teacher could not be loaded." (Russian «Не удалось загрузить учителя.») and a separate secondary "Try again" button are shown under the heading
- **AND** while the retry is pending the alert and the "Try again" button stay on the page, the button keeps its label, is marked `aria-disabled="true"` (not natively disabled), a press sends no second request, and focus stays on that same button
- **AND** a successful retry shows the name or the empty text and, when the student has not moved focus meanwhile, moves focus to the h1, not to `<body>`
- **AND** a failed retry keeps the alert and the button, and, when the student has not moved focus meanwhile, focus is on "Try again", not on `<body>`
- **AND** also a mouse press on the pending button in WebKit keeps focus on it

#### Scenario: web-student-teachers/R1-S5 The result is announced
- **GIVEN** a polite status region present from the first render
- **WHEN** the teacher loads, in separate runs with one teacher, with none, and with a failed first load followed by a successful Try again
- **THEN** the region announces "Teacher: Anna Smith" (Russian «Учитель: Anna Smith», the name unchanged) or the empty text of R1-S2, once per successful load or retry, and announces nothing while loading or on a load error

#### Scenario: web-student-teachers/R1-S6 The page fits a phone screen
- **GIVEN** a teacher name of 200 characters without spaces
- **WHEN** `/student/teachers` is shown 360 and 320 CSS px wide in English and Russian, with the tab bar below
- **THEN** the name wraps inside its line, the title bar shows the heading, the page has no horizontal scroll, and the bar's four items are each complete on one row (web-client R36-S2)

#### Scenario: web-student-teachers/R1-S7 Only a student reaches the page
- **GIVEN** a logged-in admin, a logged-in teacher and a signed-out visitor, one at a time
- **WHEN** each opens `/student/teachers`
- **THEN** each goes where the guard sends their role or the login page, as for `/student`, and no teacher request is sent

#### Scenario: web-student-teachers/R1-S8 Session ends on the page
- **GIVEN** the Teachers page is shown with a load error
- **WHEN** the student presses "Try again" and the request gets 401
- **THEN** the login page is shown with the translated "your session has ended" message

#### Scenario: web-student-teachers/R1-S9 A response that is not a list is a load error
- **GIVEN** the backend answers 200 with a body that is not a list
- **WHEN** the student opens `/student/teachers`
- **THEN** the page shows the load-error alert and "Try again" of R1-S4, never the empty text or a name
- **AND** a list that holds a malformed teacher (a null entry, no usable id (a non-empty string or a number), or a name that is not a string) is the same load error: no name is shown

#### Scenario: web-student-teachers/R1-S10 A failed Log out shows the banner on the page
- **GIVEN** the Teachers page is shown and the logout request fails
- **WHEN** the student chooses "Log out" in the Profile menu
- **THEN** the danger banner of web-client R36-S11 is shown under the h1, and focus is on the Profile button

#### Scenario: web-student-teachers/R1-S11 A retry leaves focus where the student moved it
- **GIVEN** the teacher request failed and the retried one is held, succeeding in one run and failing in a second
- **WHEN** the student presses "Try again", moves focus to the "Home" link of the rail or tab bar while the request runs, and the answer then arrives
- **THEN** focus stays on "Home"
- **AND** the first run shows the teacher and the second the load-error alert with "Try again"
