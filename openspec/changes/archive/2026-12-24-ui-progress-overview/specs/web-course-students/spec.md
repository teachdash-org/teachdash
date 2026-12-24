## ADDED Requirements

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
