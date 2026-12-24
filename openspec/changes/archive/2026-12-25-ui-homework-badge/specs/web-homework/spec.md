## ADDED Requirements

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
- **THEN** in each row the stops are its count links in the order shown, then "Password reset link", then "Remove"; the lead line and the header total are not stops
- **AND** Enter opens the homework page of that link's course and student

#### Scenario: web-homework/R18-S4 A focused count link has a visible ring
- **GIVEN** a one-course link and course links, one of them wrapped over several lines, at 1280 and 360 CSS px
- **WHEN** each takes focus by keyboard
- **THEN** each shows the `:focus-visible` outline around its own text, not clipped by the row

#### Scenario: web-homework/R18-S5 Count links are spaced for touch
- **GIVEN** a student with homework in three courses with short titles, at 360 CSS px
- **WHEN** the link boxes are measured
- **THEN** each count link is at least 24 CSS px high, or a circle 24 CSS px across centred on it meets no other link or button and no other such circle
