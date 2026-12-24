# Spec Delta

## ADDED Requirements

### Requirement: R16 Copy a lesson into an own course

Each lesson row of the course page SHALL have a "Copy" button between "Rename" and "Up". It SHALL open a dialog with a select of the teacher's courses with the current course's instruction and target language (no target matches only no target), the current course first and preselected, and SHALL copy on confirmation with `POST /api/teacher/courses/{courseId}/lessons/copy` to the chosen course. The page SHALL stay and report success; failures SHALL show in it, a gone current course as not-found.

#### Scenario: web-content-structure/R16-S1 The dialog lists only same-pair courses, the current one first
- **GIVEN** the teacher's courses, newest first, "English B2" (instruction `en`, target `en`), "Russian for beginners" (`en`, `ru`), "English B1" (`en`, `en`, the open course), "Reading" (`en`, no target), "Английский B1" (`ru`, `en`) and "Speaking club" (`en`, `en`), and "English B1" holds the lesson "Greetings"
- **WHEN** the teacher presses the "Copy" button of "Greetings", named "Copy: Greetings"
- **THEN** a dialog titled "Copy “Greetings”" opens with the text "Students do not see the copy until you open it for them.", a native select labelled "Course", and the buttons Cancel and "Copy lesson" (without an icon)
- **AND** the select offers only "English B1 (this course)", "English B2" and "Speaking club", in that order, with "English B1 (this course)" preselected, and focus is on the select
- **AND** no copy request has been sent

#### Scenario: web-content-structure/R16-S2 A course without a target language matches only such courses
- **GIVEN** the open course "Литература 9 класс" (instruction `ru`, no target), with "Литература 10 класс" (`ru`, no target), "Английский B1" (`ru`, `en`) and "Reading" (`en`, no target), and in a second run no other `ru` course without a target
- **WHEN** the teacher opens the copy dialog of the lesson "Сказуемое"
- **THEN** in the first run the select offers only "Литература 9 класс (this course)", preselected, and "Литература 10 класс"
- **AND** in the second run it offers only the current course, preselected, and "Copy lesson" is enabled

#### Scenario: web-content-structure/R16-S3 A copy into the current course appears at the end
- **GIVEN** the open course `c1` lists "Greetings" (1), "At the market" (2) and "Past simple" (3), and the backend answers the copy request with 201 and a lesson "Greetings" with a new id at position 4
- **WHEN** the teacher opens the copy dialog of "Greetings" and presses "Copy lesson"
- **THEN** one `POST /api/teacher/courses/c1/lessons/copy` is sent with the body `{"sourceLessonId": "<id of Greetings>"}`
- **AND** the dialog closes, a fourth row "Greetings" with the position number 4 is shown last, the lesson list is not requested again, and the status "Lesson “Greetings” copied to the end of this course." is shown above the table with no link to a course
- **AND** focus is on the "Copy" button of the row that was copied

#### Scenario: web-content-structure/R16-S4 A copy into another course keeps the teacher on the page
- **GIVEN** the open course "English B1" (`c1`) and the matching course "English B2" (`c2`), and the backend answers the copy request with 201
- **WHEN** the teacher copies "Greetings" into "English B2"
- **THEN** one `POST /api/teacher/courses/c2/lessons/copy` is sent, the address stays `/teacher/courses/c1`, the lessons of "English B1" are unchanged, and focus is on the "Copy" button of "Greetings"
- **AND** the status "Lesson “Greetings” copied to “English B2”." is shown above the table, and under it the link "Open “English B2”"
- **AND** activating the link opens `/teacher/courses/c2`, whose `h1` reads "English B2" at once and has focus
- **AND** instead of the link, pressing a row's "Rename", in a second run "Assign student" and in a third run a row's "Copy", removes the status and the link

#### Scenario: web-content-structure/R16-S5 The course list is loading or failed to load
- **GIVEN** the dialog's course list request is held, in a second run it fails with a server error, and in a third run it answers a course with no title
- **WHEN** the teacher opens the copy dialog
- **THEN** while it is held the dialog shows "Loading…" in the place of the select, "Copy lesson" is disabled and focus is on "Cancel", and once the select appears focus moves to it if focus is on "Cancel", else it stays
- **AND** in every run the text "Students do not see the copy until you open it for them." is shown from the start
- **AND** in the second and third runs the dialog shows an alert "Your courses could not be loaded." and in its foot "Cancel" and then a secondary "Try again" in the place of "Copy lesson"
- **AND** while the retry is pending "Try again" is marked `aria-disabled="true"`, keeps focus and ignores presses; a retry that fails keeps the alert and focus on "Try again"; after a successful retry the select is shown and, if focus is on "Try again" or "Cancel", it moves to the select

#### Scenario: web-content-structure/R16-S6 The dialog is locked while the copy runs
- **GIVEN** the copy request is held
- **WHEN** the teacher double presses "Copy lesson", presses Escape and presses the close control
- **THEN** one copy request is sent
- **AND** the submit button is disabled, reads "Copying…", has `aria-busy="true"` and keeps its width, the select, Cancel and the close control are disabled, and the dialog stays open

#### Scenario: web-content-structure/R16-S7 The target course is at the lesson limit
- **GIVEN** the backend answers the copy into "English B2" with status 409 and code `LESSON_LIMIT_REACHED`, and the copy into the current course with 201
- **WHEN** the teacher chooses "English B2" and presses "Copy lesson"
- **THEN** the dialog stays open with "English B2" chosen and shows the alert "“English B2” has reached the lesson limit. Choose another course or delete a lesson there.", the select is not marked invalid, focus is on "Copy lesson", and no status is shown above the table
- **AND** choosing the current course removes the alert, and "Copy lesson" then succeeds as R16-S3 says

#### Scenario: web-content-structure/R16-S8 The source lesson no longer exists
- **GIVEN** the list holds "Greetings" and "At the market", the backend answers the copy of "Greetings" with 404 `NOT_FOUND`, and the course list read that follows still holds the current and the chosen course
- **WHEN** the teacher presses "Copy lesson", and then "Close", in a second run Escape and in a third run the close control
- **THEN** after the 404 the courses are requested again and the dialog stays busy until they answer
- **AND** it then shows the alert "This lesson no longer exists.", not the text "Students do not see the copy until you open it for them.", no select, and in its foot only the secondary "Close", which has focus
- **AND** in every run the dialog closes, the row "Greetings" is removed, the lesson list is requested again, the alert "This lesson no longer exists. The list has been updated." is shown above the table, and focus is on the "Rename" button of the next lesson, else the previous one, else on "Add lesson"

#### Scenario: web-content-structure/R16-S9 The chosen course no longer exists
- **GIVEN** the teacher chose "English B2", the backend answers the copy with 404 `NOT_FOUND`, and the course list read that follows holds the current course and "English B3" but not "English B2"
- **WHEN** the teacher presses "Copy lesson"
- **THEN** the dialog stays open with the alert "“English B2” no longer exists. The list has been updated.", the select offers the reloaded matching courses without "English B2", shows "Choose a course…" with no course chosen, and has focus
- **AND** pressing "Copy lesson" now sends no request and shows "Choose a course." under the select, which is marked invalid and has focus
- **AND** choosing a course removes both messages, and "Copy lesson" then sends the copy for that course

#### Scenario: web-content-structure/R16-S10 The current course no longer exists
- **GIVEN** the dialog's first course list does not hold the current course; in a second run the copy answers 404 `NOT_FOUND` and the course list read that follows does not hold the current course, nor the chosen one; in a third run the page's students request answers 404 while the dialog is open
- **WHEN** the teacher opens the dialog, and in the second run presses "Copy lesson"
- **THEN** in every run the dialog closes, the page shows the course not-found state of R5-S6, and focus is on its `h1`, never on `<body>`

#### Scenario: web-content-structure/R16-S11 Another failure shows the generic banner
- **GIVEN** the backend answers the copy request with status 500, and in a second run no answer arrives
- **WHEN** the teacher presses "Copy lesson"
- **THEN** in both runs the translated generic error is shown as an alert in the dialog, the dialog stays open with the chosen course, and focus is on "Copy lesson"
- **AND** pressing "Copy lesson" again sends the request again, and a 201 closes the dialog
- **AND** choosing another course after a failure removes the alert

#### Scenario: web-content-structure/R16-S12 The session ends during a request
- **GIVEN** a logged-in teacher with the copy dialog
- **WHEN** the course list request, in one run, and the copy request, in another, is answered with 401
- **THEN** in both runs the session-ended flow of web-auth R6 runs and the login page is shown, with no dialog left open over it

#### Scenario: web-content-structure/R16-S13 Cancel, close and Escape send no copy
- **GIVEN** the copy dialog is open, and in a second round of runs its course list request is still held
- **WHEN** the teacher presses Cancel, in a second run the close control and in a third run Escape
- **THEN** in each of these runs the dialog closes, no copy request is sent, the lessons are unchanged, and focus is on the row's "Copy" button
- **AND** a course list that answers after the close changes nothing on the page
- **AND** reopening the dialog reads the courses again and preselects the current course
- **AND** in further runs, where a pending list reload drops the row while the dialog is open, Cancel, and in another run Escape, closes the dialog and focus is on "Add lesson", never on `<body>`

#### Scenario: web-content-structure/R16-S14 The course list cannot be read after a 404
- **GIVEN** the copy into "English B2" answers 404 `NOT_FOUND` and the course list read that follows fails with a server error
- **WHEN** the teacher presses "Copy lesson" and, after the failure, "Try again"
- **THEN** after the failure the dialog shows the alert "Your courses could not be loaded.", no select, and in its foot "Cancel" and "Try again", with focus on "Try again", and the lesson rows are unchanged
- **AND** when the retried list holds the current course and "English B2", the dialog shows the lesson-gone state of R16-S8; when it holds the current course but not "English B2", the course-gone state of R16-S9; when it does not hold the current course, the dialog closes and the page shows not-found with the `h1` focused, as R16-S10
- **AND** a retry that fails keeps the alert, and "Cancel" closes the dialog with the lesson rows unchanged

#### Scenario: web-content-structure/R16-S15 The source lesson and the chosen course are both gone
- **GIVEN** the lesson "Greetings" and the course "English B2" were both deleted elsewhere while the dialog was open
- **WHEN** the teacher chooses "English B2" and presses "Copy lesson", and then chooses the current course and presses "Copy lesson"
- **THEN** after the first 404 the dialog shows the course-gone state of R16-S9
- **AND** after the second 404 it shows the lesson-gone state of R16-S8

#### Scenario: web-content-structure/R16-S16 "Copy" is ignored while a row action is finishing
- **GIVEN** a move request is held, and in a second run the list reload after a delete is held
- **WHEN** the teacher presses the "Copy" button of a row
- **THEN** no dialog opens and no course list request is sent, and the button is not disabled
- **AND** after the reload answers, "Copy" opens the dialog

#### Scenario: web-content-structure/R16-S17 A pending list load does not drop the copy
- **GIVEN** the reload after a lesson move failed and its "Try again" is pending, and in a second run the list reload after a rename answered 404 is held; a third and a fourth run start as the first, with the copy request held too
- **WHEN** the teacher copies a lesson into the current course; in the first two runs the copy answers 201 and then the held load answers with a list without the copy; in the third and fourth runs the load answers first, with a newer order of the lessons, without the copy in the third run and with it in the fourth, and then the copy answers 201
- **THEN** in every run the copy is shown once in the list at its position, with the status of R16-S3
- **AND** in the first two runs the late answer changes nothing, and in the third and fourth runs the page keeps the newer order
- **AND** in the first run the load alert and its "Try again" stay, and the button is not marked `aria-disabled`

#### Scenario: web-content-structure/R16-S18 A late copy answer changes no other page
- **GIVEN** the copy request into the current course is held
- **WHEN** the teacher goes Back to `/teacher`, and in a second run the page's students request answers 404, and then the copy answers 201
- **THEN** no status, link or row appears, focus does not move and no further request is sent
- **AND** the first run stays on `/teacher` and the second on the not-found state

### Requirement: R18 Lesson copy in Russian, on phones and by keyboard

With the UI language `ru` the copy dialog and its messages SHALL show Russian text that follows `design-code.md` "Copy and languages". The course page and the dialog SHALL fit 360 CSS px in both languages and work at 200% zoom. The dialog SHALL be a native `<dialog>`, usable and closable by keyboard in a meaningful order, returning focus to the row's "Copy" button while that row is still shown.

#### Scenario: web-content-structure/R18-S1 The dialog and the results read in Russian
- **GIVEN** the UI language is `ru`, the open course "Английский B1" with the lesson "Приветствия" and the matching course "Английский B2"
- **WHEN** the teacher goes, one run each, through: the dialog loading, ready and in a failed load; a held copy; a copy into the current course and into the other one; the lesson limit; a gone lesson; a gone course followed by a press with no course chosen
- **THEN** the row button reads «Копировать» with the accessible name «Копировать: Приветствия», the dialog title is «Копировать урок «Приветствия»», the text «Ученики не увидят копию, пока вы не откроете её для них.» (not shown for a gone lesson), the field «Курс», the current option «Английский B1 (этот курс)», and the buttons «Отмена», «Копировать урок», «Копирование…», «Повторить попытку» and «Закрыть»
- **AND** the messages read «Загрузка…», «Не удалось загрузить список курсов.», «Урок «Приветствия» скопирован в конец этого курса.», «Урок «Приветствия» скопирован в курс «Английский B2».» with the link «Открыть курс «Английский B2»», «В курсе «Английский B2» достигнут предел числа уроков. Выберите другой курс или удалите там урок.», «Этого урока больше нет.», «Курса «Английский B2» больше нет. Список обновлён.», «Выберите курс…» and «Выберите курс.», each one-letter word followed by a non-breaking space
- **AND** no text is English

#### Scenario: web-content-structure/R18-S2 The dialog and the rows fit a phone in both languages
- **GIVEN** the UI language is `en` in one run and `ru` in another, at 360 CSS px, with a 200-letter Cyrillic lesson title and a matching other course with a 200-letter Cyrillic title, both without spaces
- **WHEN** the teacher opens the course page, the copy dialog, the dialog with the limit alert and the dialog for a gone lesson, and copies the lesson into the long-named course
- **THEN** in every case the page has no horizontal scroll, the dialog fits the screen and scrolls inside itself when it is taller than the viewport, and a dialog with two buttons stacks them with Cancel above the primary
- **AND** the five row buttons wrap rather than overflow, and the titles wrap in the dialog title, the alert, the status and the link and are never truncated there

#### Scenario: web-content-structure/R18-S3 Keyboard order, Escape and focus return
- **GIVEN** a teacher on the course page with two lessons, at 64rem and wider, and in a second run below 64rem
- **WHEN** the teacher tabs to a row's "Copy", opens the dialog with Enter, tabs through it and presses Escape
- **THEN** the row's tab order is the title link, "Rename", "Copy", "Up", "Down", "Delete", with a disabled button skipped
- **AND** the dialog's order is the close control, the select, "Cancel" and "Copy lesson", focus does not leave the open dialog by Tab, and after Escape it is on the "Copy" button that opened it

#### Scenario: web-content-structure/R18-S4 The dialog works at 200% zoom
- **GIVEN** a course page with lessons, at 200% browser zoom
- **WHEN** the teacher opens the copy dialog and copies a lesson into another course
- **THEN** the page has no horizontal scroll and no control or text of the dialog, the status or the link is clipped

## MODIFIED Requirements

### Requirement: R5 Open a course and list its lessons

`/teacher/courses/{courseId}` SHALL list the lessons from `GET /api/teacher/courses/{courseId}/lessons` by position in a named table (Title, Actions) under the course title `h1`. "Add lesson" SHALL show only once the list loads; a 404 on either request SHALL give not-found. It SHALL show loading, empty and load-failed states and fit a phone. Rail "Courses" SHALL stay current; below 64rem a back button SHALL lead to `/teacher`. Link state titles SHALL count only for their writer.

#### Scenario: web-content-structure/R5-S1 A course title opens the course page
- **GIVEN** a logged-in teacher on `/teacher` with the course "English B1" (id `c1`), at 64rem and wider
- **WHEN** the teacher activates the title link "English B1"
- **THEN** the address is `/teacher/courses/c1`, the one `h1` reads "English B1" and has focus, and the primary "Add lesson" button is in the page header
- **AND** the rail item "Courses" has `aria-current="page"`, and no other page chrome is added

#### Scenario: web-content-structure/R5-S2 Each lesson is shown in order with its position and actions
- **GIVEN** the backend returns, by position, the lessons "Greetings" (position 1), "At the market" (2) and "Past simple" (3) for the course "English B1"
- **WHEN** the teacher opens `/teacher/courses/c1` at 64rem and wider
- **THEN** there is a table named "Lessons" with the column headers Title and Actions, and the rows are in the order returned
- **AND** each row shows its position number in muted text before the title, and the title is a link named by the lesson title to `/teacher/courses/c1/lessons/{lessonId}` that passes the lesson and course titles in the router state
- **AND** each row has, in this order, the word buttons "Rename", "Copy", "Up", "Down" and "Delete", whose accessible names are "Rename: ", "Copy: ", "Up: ", "Down: " and "Delete: " followed by the lesson title
- **AND** the position numbers are not part of the buttons' names and the page shows no lesson count beside the title

#### Scenario: web-content-structure/R5-S3 The title is shown at once on a deep link
- **GIVEN** the course request and the lesson request are held
- **WHEN** the teacher opens `/teacher/courses/c1` by typing the address, and in a second run opens it from the title link "English B1"
- **THEN** while held, the `h1` reads "Course" in the first run and "English B1" in the second, and "Loading…" is the only body text under the header, which holds no "Add lesson" button yet
- **AND** once `GET /api/teacher/courses/c1` answers, the `h1` reads the course title in both runs

#### Scenario: web-content-structure/R5-S4 A course without lessons
- **GIVEN** the backend returns an empty lesson list
- **WHEN** the teacher opens the course page
- **THEN** the header shows the `h1` and "Add lesson", and the body shows the text "No lessons yet. Use the button above to add the first one." (Russian «Уроков пока нет. Добавьте первый урок кнопкой выше.») with no table and no second "Add lesson" button

#### Scenario: web-content-structure/R5-S5 A failed load can be retried
- **GIVEN** the lesson request fails with a server error, and in a second run the course request fails with a server error and the lesson request succeeds
- **WHEN** the teacher opens the course page, by the title link "English B1" in one check of each run and by typing the address in another
- **THEN** in the first run the `h1` reads the course title
- **AND** in the second run the `h1` reads "English B1" when opened by the link and "Course" when typed
- **AND** in both runs an alert "The lessons could not be loaded." with a separate secondary "Try again" button is shown under the header, and there is no "Add lesson" button and no table
- **AND** after the backend recovers, pressing "Try again" loads the course and the lessons, shows the table and the "Add lesson" button
- **AND** while that retry is pending the alert and the "Try again" button stay, and the button is marked `aria-disabled="true"` (not natively disabled), keeps focus and ignores presses
- **AND** a retry that fails too keeps the alert and the button, with focus still on "Try again"
- **AND** after a successful retry focus is on "Add lesson", not on `<body>`, unless the teacher moved focus to another control meanwhile
- **AND** when the reload after a lesson move or delete fails, and a lesson is created or renamed while its retry is pending, the late answer of that retry is ignored, the alert and the "Try again" button stay, the button is not marked `aria-disabled`, and pressing it sends the requests

#### Scenario: web-content-structure/R5-S6 An unknown or foreign course is not found
- **GIVEN** the backend answers `GET /api/teacher/courses/{id}` and the lesson request with 404 `NOT_FOUND` for the id of another teacher's course, in a second run for the id `not-a-uuid`, in a third run only the course request with 404 and the lesson request with 200, and in a fourth run only the lesson request with 404 and the course request with 200
- **WHEN** the teacher opens `/teacher/courses/` followed by that id
- **THEN** in every run the `h1` reads "Course", the page shows the message "This course could not be found. Go back to your courses and pick another one." and a link "Go to courses" to `/teacher`, and shows no "Add lesson" button, no table and no data of the course, even when the other request succeeded
- **AND** the runs look the same and pressing the link opens `/teacher` and focuses its `h1`

#### Scenario: web-content-structure/R5-S7 The session ends during a request
- **GIVEN** a logged-in teacher
- **WHEN** the course request, the lesson list request, a create, rename, move or delete request is answered with 401, one per run
- **THEN** in every run the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-structure/R5-S8 The rail stays on Courses and the phone has a way back
- **GIVEN** a logged-in teacher on the course page, in a run at 64rem and wider and in a run at 360 CSS px
- **WHEN** the page is shown, and in the phone run the teacher activates the back button
- **THEN** at 64rem and wider the rail item "Courses" has `aria-current="page"` and there is no back button
- **AND** at 360 px the title bar shows a back button named "Back: Courses", the muted parent line "Courses" and the `h1` with the course title, and the fixed tab bar's "Courses" item has `aria-current="page"`
- **AND** the back button opens `/teacher`, whose `h1` "Courses" takes focus

#### Scenario: web-content-structure/R5-S9 The page fits a 360 px screen
- **GIVEN** a course with a 200-letter Cyrillic lesson title without spaces and a lesson with a short title, and the UI language is `en` in one run and `ru` in another
- **WHEN** the teacher opens the course page at 360 CSS px
- **THEN** the page has no horizontal scroll, the long title wraps and is never truncated, and each row's five word buttons are on their own line below the number and the title, wrapping to a second line when they do not fit
- **AND** "Add lesson" sits under the title bar and the last row is not hidden by the fixed tab bar
- **AND** the position number sits beside the first line of the title and a wrapped title continues under the title, not under the number

#### Scenario: web-content-structure/R5-S10 A title written for another account is not shown
- **GIVEN** teacher B is logged in in a tab whose history entry `/teacher/courses/c1` holds the link state written when teacher A activated the title link "English B1", in a second run link state with that title and no user id, and the course request and the lesson request are held
- **WHEN** teacher B goes Back to that entry
- **THEN** while held, in both runs, the `h1` reads "Course" and "English B1" is nowhere on the page
- **AND** once both requests answer 404 `NOT_FOUND` the page shows the not-found state of R5-S6
- **AND** for teacher A, going Back to the entry A wrote, or reloading it, shows "English B1" in the `h1` while the requests are held

### Requirement: R8 The course page in Russian, on phones and by keyboard

With the UI language `ru` the course page, its dialogs and its messages SHALL show Russian text that follows `design-code.md` "Copy and languages". The page and the dialogs SHALL fit 360 CSS px in both languages. The dialogs SHALL be native `<dialog>` elements, reachable and closable by keyboard, returning focus to their opener, and every control SHALL be reachable by keyboard in a meaningful order.

#### Scenario: web-content-structure/R8-S1 The page and dialogs read in Russian
- **GIVEN** the UI language is `ru` and a course "Английский B1" with the lessons "Приветствия" and "На рынке"
- **WHEN** the teacher opens the course page, the create dialog, a create that fails with the title code `REQUIRED`, the rename dialog, a move, a delete and a create that fails with `LESSON_LIMIT_REACHED`
- **THEN** the h1 reads the course title, the header button «Добавить урок», the table is named «Уроки» with the columns «Название» and «Действия», and the row buttons read «Переименовать», «Копировать», «Вверх», «Вниз» and «Удалить» with the accessible names «Переименовать: », «Копировать: », «Вверх: », «Вниз: » and «Удалить: » and the lesson title
- **AND** the dialogs read «Новый урок», «Переименовать урок» and «Удалить «…»?» with the text «Урок и всё его содержимое будут удалены. Это действие нельзя отменить.», the field «Название», and the buttons «Отмена», «Создать урок», «Переименовать», «Оставить урок» and «Удалить урок»
- **AND** the statuses read «Урок «…» добавлен.», «Урок переименован: «…».», «Урок «…» удалён.» and «Урок «…» перемещён на позицию 2 из 2.», the gone message «Этого урока больше нет. Список обновлён.» and the limit banner «Достигнут предел числа уроков.»
- **AND** the empty text reads «Уроков пока нет. Добавьте первый урок кнопкой выше.», the not-found text «Курс не найден. Вернитесь к списку курсов и выберите другой.» with the link «К списку курсов», and the back button's parent line reads «Курсы»
- **AND** no text is English

#### Scenario: web-content-structure/R8-S2 Dialogs and list fit a phone in both languages
- **GIVEN** the UI language is `en` in one run and `ru` in another, at 360 CSS px, with a long Cyrillic lesson title
- **WHEN** the teacher opens the course page, the create dialog with a field error and the limit banner, the rename dialog and the delete dialog
- **THEN** in every case the page has no horizontal scroll, the dialog fits the screen and scrolls inside itself when it is taller than the viewport, no text is truncated, and the dialog buttons are stacked with the safe choice or Cancel above the primary or danger button
- **AND** the five Russian row buttons wrap to a second line rather than overflow

#### Scenario: web-content-structure/R8-S3 Keyboard order, Escape and focus return
- **GIVEN** a teacher on the course page with two lessons, at 64rem and wider, and in a second run below 64rem
- **WHEN** the teacher tabs from the top of the page, opens each dialog with Enter and closes it with Escape
- **THEN** the order is the skip link, the rail item and then "Add lesson" at 64rem and wider, or the title bar's back button, "Add lesson" and the tab bar's items below 64rem
- **AND** each row's title link comes first, then its buttons in the visual order "Rename", "Copy", "Up", "Down", "Delete", between "Add lesson" and the tab bar, with a disabled button skipped
- **AND** focus does not leave an open dialog by Tab, and after Escape it returns to "Add lesson" or to the row button that opened it

#### Scenario: web-content-structure/R8-S4 The page works at 200% zoom
- **GIVEN** a course page with lessons, at 200% browser zoom
- **WHEN** the teacher uses the page and opens each dialog
- **THEN** the page has no horizontal scroll and no control or text is clipped
