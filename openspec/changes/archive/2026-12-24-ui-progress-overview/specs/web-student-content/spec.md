## ADDED Requirements

### Requirement: R12 The student sees the result counts on the lesson list

The lesson list of one course SHALL send `GET /api/student/courses/{courseId}/progress` in the same moment as the lessons request and, without blocking it, show under each lesson that the list gives as open the four counts "Correct", "Not correct", "Waiting for the teacher" and "Not answered" (zeros included) and above the list the total, only while the list is shown. A closed lesson and a lesson with no answerable items show no counts. See R13.

#### Scenario: web-student-content/R12-S1 An open row shows the four counts under its link
- **GIVEN** the open lesson "Greetings", the closed lesson "Numbers" and the open lesson "Colours" of R2-S1, and a progress answer of `answerable` 5, `correct` 2, `wrong` 1, `unchecked` 1, `unanswered` 1 for "Greetings", `answerable` 3, `correct` 3, `wrong` 0, `unchecked` 0, `unanswered` 0 for "Colours" and no count properties for "Numbers"
- **WHEN** the student opens the course
- **THEN** inside the list item of "Greetings", under the link row and not inside the link, a list holds in this order "Correct 2", "Not correct 1", "Waiting for the teacher 1" and "Not answered 1", each with its icon (`right`, `wrong`, `clock`, `todo`) and the word and number as text; the words are muted and the numbers strong
- **AND** the line starts under the lesson title and is `--text-small`, and the `GET` of the progress is sent once with the course id, in the same moment as the lessons request (Russian «Верно», «Неверно», «Ждёт проверки учителем», «Без ответа»)

#### Scenario: web-student-content/R12-S2 A zero count is shown
- **GIVEN** the progress answer of R12-S1, where "Colours" has `wrong`, `unchecked` and `unanswered` of 0
- **WHEN** the student opens the course
- **THEN** the item "Colours" shows "Correct 3", "Not correct 0", "Waiting for the teacher 0" and "Not answered 0", all four, in the look of non-zero counts

#### Scenario: web-student-content/R12-S3 A lesson with nothing to answer shows no counts
- **GIVEN** the open lesson "Theory" whose progress entry has `answerable` 0 and all counts 0
- **WHEN** the student opens the course
- **THEN** the item shows only its link row and no counts line

#### Scenario: web-student-content/R12-S4 The total for the open lessons stands above the list
- **GIVEN** the progress answer of R12-S1 with a `total` of `answerable` 8, `correct` 5, `wrong` 1, `unchecked` 1, `unanswered` 1
- **WHEN** the student opens the course
- **THEN** in the intro block before the list a plain line (no box) reads "Total for open lessons" followed by "Correct 5", "Not correct 1", "Waiting for the teacher 1" and "Not answered 1" in the item look at `--text-base`, and the list of the four is named by that label
- **AND** in a second run the `total` has `answerable` 0 and no total line is shown
- **AND** the page shows no count of open lessons

#### Scenario: web-student-content/R12-S5 A closed lesson shows no counts
- **GIVEN** the closed lesson "Numbers" of R12-S1, whose progress entry has no count properties
- **WHEN** the student opens the course
- **THEN** its row is the one of R2-S1 (`lock` icon, muted text, "Closed") with no counts line and no zero counts, and the total does not include it
- **AND** the row's own state in the lessons list decides: a row the list gives as closed shows no counts even when its progress entry has counts, and a row the list gives as open shows counts when its entry has them, even when the entry says it is closed

#### Scenario: web-student-content/R12-S6 A line says that progress is loading
- **GIVEN** the lessons request is answered and the progress request is held
- **WHEN** the student opens the course
- **THEN** the list is shown with every row and its links and no counts, and in the intro block a muted line "Loading progress…" is shown, without a spinner
- **AND** when the progress answer arrives the line is replaced by the total and the open rows gain their counts, and the links stay usable at every moment

#### Scenario: web-student-content/R12-S7 A failed progress request shows an error and keeps the list usable
- **GIVEN** the lessons request is answered and the progress request answers 500 in one run and 404 `NOT_FOUND` in a second
- **WHEN** the student opens the course
- **THEN** in both runs the intro block shows the alert "The progress could not be loaded." with the secondary button "Try again", no row shows counts, and no other alert appears and the not-found state of R2 is not shown
- **AND** the open lessons stay links that open their lesson page

#### Scenario: web-student-content/R12-S8 Try again on the progress error asks again
- **GIVEN** the progress error of R12-S7 and a held second progress request, answering 200 in one run and 500 in another
- **WHEN** the student presses "Try again"
- **THEN** the button is `aria-disabled` while the request runs, one progress request is sent, and the lessons are not requested again
- **AND** on 200 the error is replaced by the total and the counts, and focus goes to the `h1` when it was on the removed button and the student has not moved it; on 500 the alert stays and focus stays on "Try again"; when the student moved focus to another control meanwhile, it stays there

#### Scenario: web-student-content/R12-S9 The list's Try again asks for progress again
- **GIVEN** the lessons request failed and the page shows the load-error alert of R2 with "Try again", and no progress state is shown
- **WHEN** the student presses "Try again" and both requests are answered 200
- **THEN** the lessons and the progress are requested, the list shows the counts and the total, and focus follows R2-S15
- **AND** when the course has no lessons or is not found, no progress loading line, error or total is shown
- **AND** when a later reload of the list turns the page into the not-found state of R2, the total and the counts go with the list

#### Scenario: web-student-content/R12-S10 A lesson that only one answer has gets no counts
- **GIVEN** the lessons list holds the open lessons "Greetings" and "Colours" and the progress answer holds "Greetings" with counts and a lesson "Removed" that the list does not have
- **WHEN** the student opens the course
- **THEN** "Greetings" shows its counts, "Colours" shows no counts, no row "Removed" is added, and no error is shown

#### Scenario: web-student-content/R12-S11 The counts do not rely on colour and leave the row as it was
- **GIVEN** the list with the counts of R12-S1
- **WHEN** the student reads the page without colour (a greyscale run) and tabs through it
- **THEN** every count has its word and its number as text, the icons differ in shape and are `aria-hidden`, and a screen reader reads each item as the word followed by the number (for example "Correct 2")
- **AND** the link of "Greetings" keeps the accessible name "Greetings Open", the closed row keeps its text, and the counts are not tab stops, so the tab order is that of R2-S2

#### Scenario: web-student-content/R12-S12 A progress answer that comes before the list shows nothing yet
- **GIVEN** the lessons request is held, and in another run it answers 500, in a third 404 `NOT_FOUND`, while the progress request answers 200 first (and 500 in one more run)
- **WHEN** the student opens the course
- **THEN** while the list is held, failed or not found, no progress loading line, no total, no counts and no progress alert are shown, and the loading state, the load error or the not-found state of R2 is the only content
- **AND** in the held run, when the list arrives, the counts and the total of the 200 answer are shown, and the 500 answer shows the alert of R12-S7

#### Scenario: web-student-content/R12-S13 A session end or refusal on the progress request is handled as on the other requests
- **GIVEN** a logged-in student, the lessons request answered 200, and the progress request answered 401 in one run, 403 in a second, and 200 then 401 on the request of "Try again" after a failure in a third
- **WHEN** the student opens the course, and in the third run presses "Try again" on the progress error
- **THEN** on every 401 the session-ended flow of web-auth R6 runs and the login page is shown with the translated "your session has ended" message, as in R2-S12, and no progress alert is shown for it
- **AND** a 403 shows the progress error of R12-S7, with the links usable

### Requirement: R13 The result counts in Russian, on phones and by keyboard

With the UI language `ru` the counts, the totals and their loading and error messages on the teacher's lessons page (web-course-students R11) and on the student's lesson list (R12) SHALL show Russian text that follows `design-code.md` "Copy and languages". Both pages SHALL fit 360 CSS px in both languages and work at 200% zoom, and the progress controls SHALL be reachable in a meaningful keyboard order with focus visible.

#### Scenario: web-student-content/R13-S1 The counts read in Russian
- **GIVEN** the UI language is `ru`, the student's lesson list and the teacher's lessons page of the course «Английский B1» with the lesson «Приветствия» with counts, the total, and in other runs the loading line and the progress error
- **WHEN** each page is opened
- **THEN** the items read «Верно», «Неверно», «Ждёт проверки учителем» and «Без ответа» each followed by its number, the total labels read «Итого по курсу» (teacher) and «Итого по открытым урокам» (student), the loading line «Загрузка прогресса…», the error «Не удалось загрузить прогресс.» with the button «Повторить попытку»
- **AND** no text added by the counts is English, and the numbers are formatted by the UI language

#### Scenario: web-student-content/R13-S2 Both pages fit a phone in both languages
- **GIVEN** the UI language is `en` in one run and `ru` in another, at 360 CSS px (and, on the student's list, at 320 CSS px), a lesson whose title is 60 Cyrillic letters without spaces, counts of three digits, and the total
- **WHEN** the teacher opens the lessons page and the student opens the lesson list, and in other runs they see the loading line and the progress error
- **THEN** in every case the page has no horizontal scroll, the items of a counts line and of the total wrap onto further lines and are never truncated or cut, and the long title wraps
- **AND** on the teacher's page each row stays a block: title with number and badge, then the counts, then on their own line the link "Results" and the button; and the last row is not hidden by the fixed tab bar on either page

#### Scenario: web-student-content/R13-S3 Keyboard order and focus are those of the pages
- **GIVEN** the teacher's lessons page and the student's lesson list with counts, at 64rem and wider, and in a second run below 64rem
- **WHEN** the person tabs from the top of the page
- **THEN** the order is the one of web-course-students R4-S3 on the teacher's page and of R2-S2 on the student's page, and no count, total or loading line is a tab stop
- **AND** the "Try again" of the progress error is reached by Tab once, in the place of the total before the table or list, shows the `:focus-visible` outline and works with Enter and Space

#### Scenario: web-student-content/R13-S4 Both pages work at 200% zoom
- **GIVEN** the teacher's lessons page and the student's lesson list with counts, the total and a progress error, at 200% browser zoom
- **WHEN** the person uses the page
- **THEN** the page has no horizontal scroll, no count, label or control is clipped, and the total line, the progress alert and its "Try again" button are fully visible and reachable by scrolling
