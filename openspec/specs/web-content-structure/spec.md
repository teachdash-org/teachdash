# web-content-structure Specification

## Purpose
The teacher's content structure screens in the web client: the Courses page, the course page with its lessons, and the lesson page with its parts and lesson tree. Creating, renaming and deleting courses; creating, renaming, moving and deleting lessons and parts; copying lessons; showing and hiding parts, with a mark on each part that is hidden from students, and how the items of a hidden part are treated where the teacher picks items or brings students to them; moving items to another part, lesson or course; the affected-student count in delete dialogs; in English and Russian, on desktop and phones, and by keyboard.

## Requirements

### Requirement: R1 Course list

The teacher's page `/teacher` SHALL be the Courses page: the `h1` "Courses", the primary "Add course" in the header and the teacher's own courses from `GET /api/teacher/courses` in a named table (Title, Language, Actions), newest first, each title a link to the course page, with a "Rename" row action. It SHALL show all the courses, and loading, empty and error states; a failed load SHALL never show an empty list. It SHALL fit a phone and take its text from the `en` and `ru` resources.

#### Scenario: web-content-structure/R1-S1 Each course is shown with its title and language
- **GIVEN** the backend returns, newest first, the course "English B1" (instruction language `en`, no target language) and the course "Russian for beginners" (instruction language `en`, target language `ru`)
- **WHEN** the teacher opens `/teacher` at 64rem and wider
- **THEN** there is one `h1` "Courses", the primary "Add course" button in the header, and a table named "Courses" with the column headers Title, Language and Actions
- **AND** the rows are in the order returned, "English B1" first, and each title is a link whose accessible name is the title and whose target is `/teacher/courses/` followed by that course's id
- **AND** the first row's Language cell reads "English" and the second row's reads "English" with a second muted line "Target language: Russian"
- **AND** every row has a "Rename" button whose accessible name is "Rename: " followed by the course title
- **AND** the rail item "Courses" has `aria-current="page"`

#### Scenario: web-content-structure/R1-S2 The teacher lands on the Courses page
- **GIVEN** a teacher, an admin and a student, one at a time, with a logged-in session
- **WHEN** each opens `/` and then, as the teacher, `/teacher`
- **THEN** the teacher is shown the Courses page at `/teacher`, with no redirect away from it and with no extra path
- **AND** the admin and the student see no "Courses" item in the rail or the phone tab bar, and a student opening `/teacher` is sent to `/student` as web-auth R2-S4 says

#### Scenario: web-content-structure/R1-S3 No courses yet
- **GIVEN** the backend returns a page with no items and `total` 0
- **WHEN** the teacher opens `/teacher`
- **THEN** the header shows the h1 and the primary "Add course" button, and the page body shows the text "No courses yet. Use the button above to add the first one." (Russian «Курсов пока нет. Добавьте первый курс кнопкой выше.») with no table and no second "Add course" button

#### Scenario: web-content-structure/R1-S4 Loading and a failed load
- **GIVEN** the course request is held, and in a second run it fails with a server error
- **WHEN** the teacher opens `/teacher`
- **THEN** while it is held, the body shows the plain text "Loading…" under the header, which already holds the h1 and "Add course", and no skeleton or spinner
- **AND** in the second run the body shows an alert "The courses could not be loaded." with a separate secondary "Try again" button, the header action stays, and pressing "Try again" loads the list and shows the courses
- **AND** while that retry is pending the alert and the "Try again" button stay, and the button is marked `aria-disabled="true"` (not natively disabled), keeps focus and ignores presses
- **AND** a retry that fails too keeps the alert and the button, with focus still on "Try again"
- **AND** after a successful retry focus is on the h1, not on `<body>`, unless the teacher moved focus to another control meanwhile
- **AND** the courses are loaded with `?page=&size=100`, page by page until there are as many as the response's `total`, and shown in the order received; a response that is not a page `{items, total}` is a failed load

#### Scenario: web-content-structure/R1-S5 The session ends during a request
- **GIVEN** a logged-in teacher on `/teacher`
- **WHEN** the course list request, in one run, and a create or rename request, in another, is answered with 401
- **THEN** in both runs the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-structure/R1-S6 The list fits a 360 px screen
- **GIVEN** the backend returns a course with a 200-letter Cyrillic title without spaces and a course with a short title and a target language, and the UI language is `en` in one run and `ru` in another
- **WHEN** the teacher opens `/teacher` at 360 CSS px
- **THEN** the page has no horizontal scroll, the long title wraps and is never truncated, and each row's "Rename" button is on its own line below the title and language
- **AND** the title bar holds the h1 and the "Add course" button sits under it, and the last row is not hidden by the fixed tab bar
- **AND** long titles wrap and the page has no horizontal scroll

#### Scenario: web-content-structure/R1-S7 Russian actions drop under the title on a narrow main area
- **GIVEN** the UI language is `ru` and the backend returns a course
- **WHEN** the teacher opens `/teacher` at 1024 CSS px and, in a second run, at 1920 CSS px
- **THEN** at 1024 px «Переименовать» sits on its own line directly under the title, starting at the title's left edge
- **AND** at 1920 px it sits beside the title on the same line
- **AND** in both runs the label is not truncated or clipped, and the page has no horizontal scroll

#### Scenario: web-content-structure/R1-S8 A failed re-read of an empty list shows no empty text
- **GIVEN** `/teacher` shows "No courses yet. Use the button above to add the first one."
- **WHEN** the teacher's UI language changes to Russian and the list request that follows fails
- **THEN** the alert «Не удалось загрузить курсы.» with "Try again" is shown, with no "no courses yet" message in either language and no table
- **AND** in a control run where "Try again" is then answered with an empty page, the alert is gone and «Курсов пока нет. Добавьте первый курс кнопкой выше.» is shown

### Requirement: R2 Create a course

"Add course" SHALL open a dialog with Title, a required Language of instruction and an optional Target language, each select offering only languages that `GET /api/languages` lists with `content` true. The form SHALL run no title or language rules of its own and show the backend's field errors under their fields, `COURSE_LIMIT_REACHED` as a banner. On success the new course SHALL be the first row; a failure SHALL keep the dialog open with its values.

#### Scenario: web-content-structure/R2-S1 The dialog offers only content languages
- **GIVEN** `GET /api/languages` returns `en` and `ru` with `content` true and `de` with `content` false
- **WHEN** the teacher presses "Add course"
- **THEN** the dialog shows the fields Title, Language of instruction and Target language, the hint "The languages of a course cannot be changed later." under Target language (the description of both selects), and the buttons Cancel and "Create course" (without an icon), and focus is on Title
- **AND** the Language of instruction select has no language chosen and offers "English" and "Russian" and not "German"
- **AND** the Target language select shows "None" and offers "None", "English" and "Russian"

#### Scenario: web-content-structure/R2-S2 A course is created without a target language
- **GIVEN** the list holds one course, "English B1", and the backend answers `POST /api/teacher/courses` with 201 and a course titled "Reading club"
- **WHEN** the teacher enters "Reading club", chooses the language of instruction "English", leaves the target "None" and presses "Create course"
- **THEN** the request body has the title "Reading club", `instructionLanguage` `en` and `targetLanguage` `null`
- **AND** the dialog closes, "Reading club" is the first row above "English B1", the list is not requested again, and the status "Course “Reading club” added." is shown above the table
- **AND** focus is on the "Add course" button

#### Scenario: web-content-structure/R2-S3 A course is created with a target language
- **GIVEN** the backend answers the create request with 201
- **WHEN** the teacher enters "Russian for beginners", chooses the language of instruction "English" and the target language "Russian" and presses "Create course"
- **THEN** the request body has `instructionLanguage` `en` and `targetLanguage` `ru`, and the new row shows "English" with the muted line "Target language: Russian"

#### Scenario: web-content-structure/R2-S4 Missing fields are reported by the backend under their fields
- **GIVEN** the backend answers the create request with status 400, code `VALIDATION_FAILED` and `errors` `[{field: "title", code: "REQUIRED"}, {field: "instructionLanguage", code: "REQUIRED"}]`
- **WHEN** the teacher presses "Create course" with the empty dialog
- **THEN** the request is sent, the message "Choose the language of the course." is shown under Language of instruction and the translated required message under Title, and both fields are marked invalid with their message as the description
- **AND** no form-level message is shown, focus is on Title, the topmost field with an error, and the dialog stays open

#### Scenario: web-content-structure/R2-S5 A title the teacher already uses
- **GIVEN** the backend answers the create request with status 409, code `TITLE_TAKEN` and `errors` `[{field: "title", code: "TITLE_TAKEN"}]`
- **WHEN** the teacher presses "Create course" with a title and a language
- **THEN** "You already have a course with this title. Choose a different title." is shown under Title, the field is marked invalid, focus is on Title, and the entered title and language stay
- **AND** no form-level message is shown

#### Scenario: web-content-structure/R2-S6 A language the backend rejects is shown on the language field
- **GIVEN** two runs: the backend answers the create request with status 400, code `VALIDATION_FAILED` and `errors` `[{field: "instructionLanguage", code: "UNSUPPORTED_COURSE_LANGUAGE"}]`, and then `[{field: "targetLanguage", code: "UNSUPPORTED_COURSE_LANGUAGE"}]`
- **WHEN** the teacher presses "Create course" with a title and languages chosen
- **THEN** in each run "This language cannot be used for a course. Choose another one." is shown under the select the error names, that select is marked invalid, focus is on it, and no form-level message is shown
- **AND** the dialog stays open with the entered values

#### Scenario: web-content-structure/R2-S7 The course limit is shown as a banner
- **GIVEN** the list holds 20 courses and the backend answers the create request with status 409, code `COURSE_LIMIT_REACHED` and no `errors`
- **WHEN** the teacher opens the dialog, enters the title "Course 21", chooses the language of instruction "English" and presses "Create course"
- **THEN** the "Create course" button is enabled and a request is sent whatever the count of rows
- **AND** a danger banner "You have reached the course limit." with no number is shown in the dialog, no field is marked invalid, the dialog stays open with the entered values, and the list is unchanged

#### Scenario: web-content-structure/R2-S8 Another failure shows the generic banner
- **GIVEN** the backend answers the create request with status 500
- **WHEN** the teacher presses "Create course" with a title and a language
- **THEN** the translated generic error banner is shown in the dialog, the dialog stays open with the entered values, and no field is marked invalid

#### Scenario: web-content-structure/R2-S9 The dialog is locked while the request runs
- **GIVEN** the create request is held
- **WHEN** the teacher presses "Create course"
- **THEN** the submit button is disabled, reads "Creating…", has `aria-busy="true"` and keeps its width, and Cancel and the dialog's close control are disabled
- **AND** pressing Escape does not close the dialog

#### Scenario: web-content-structure/R2-S10 The language list fails to load
- **GIVEN** `GET /api/languages` fails with a server error
- **WHEN** the teacher opens the dialog
- **THEN** both language selects share one load: the request is sent once, one translated message "The list of languages could not be loaded." with one "Try again" button is shown for both selects, and Title stays usable
- **AND** after the backend recovers, pressing "Try again" sends one request and fills both selects with the content languages

#### Scenario: web-content-structure/R2-S11 Cancel and Escape close the dialog without a request
- **GIVEN** the dialog is open with a title typed
- **WHEN** the teacher presses Cancel, and in a second run presses Escape
- **THEN** in both runs the dialog closes, no create request is sent, the list is unchanged, and focus is on the "Add course" button
- **AND** reopening the dialog shows empty fields

#### Scenario: web-content-structure/R2-S12 A title in another case is a duplicate, against the real backend
- **GIVEN** the local stack is running, a logged-in teacher and a course titled "English B1"
- **WHEN** the teacher creates a course titled "english b1" with the language "English"
- **THEN** the translated "title taken" message is shown under Title and focus is on Title
- **AND** after the teacher changes the title to "English B2" and presses "Create course", the course appears as the first row

#### Scenario: web-content-structure/R2-S13 A field error the form cannot place shows the form-level banner
- **GIVEN** the backend answers the create request with status 400, code `VALIDATION_FAILED` and `errors` `[{field: "title", code: "SOMETHING_NEW"}]`, and in a second run `[{field: "color", code: "REQUIRED"}]`
- **WHEN** the teacher presses "Create course" with a title and a language of instruction
- **THEN** in both runs the translated form-level error banner is shown in the dialog, no field is marked invalid and shows a backend message, and the dialog stays open with the entered values

### Requirement: R3 Rename a course

A row's "Rename" action SHALL open a dialog with one Title field holding the current title and no language field, and send `PATCH /api/teacher/courses/{id}` with the title only, with no title rules of its own. On success the row SHALL change in place, list order unchanged. Errors SHALL follow R2, and the dialog SHALL be locked while the request runs.

#### Scenario: web-content-structure/R3-S1 The rename dialog starts with the current title
- **GIVEN** the list holds "English B1" and "Reading club"
- **WHEN** the teacher presses the "Rename" button of "English B1"
- **THEN** a dialog titled "Rename course" opens with one Title field holding "English B1", no language field, and the buttons Cancel and "Rename", and focus is on the Title field

#### Scenario: web-content-structure/R3-S2 A renamed course changes in place
- **GIVEN** the list holds "Reading club" first and "English B1" second, and the backend answers `PATCH /api/teacher/courses/{id}` for "English B1" with 200 and the title "English B2"
- **WHEN** the teacher renames "English B1" to "English B2"
- **THEN** the request body holds only `title` "English B2"
- **AND** the dialog closes, "English B2" is still the second row and the list is not requested again, and the status "Course renamed to “English B2”." is shown above the table
- **AND** focus is on the "Rename" button of that row

#### Scenario: web-content-structure/R3-S3 A title the teacher already uses
- **GIVEN** the backend answers the rename request with status 409, code `TITLE_TAKEN` and `errors` `[{field: "title", code: "TITLE_TAKEN"}]`
- **WHEN** the teacher presses "Rename" with another course's title
- **THEN** the translated "title taken" message is shown under Title, the field is marked invalid, focus is on it, and the entered title stays
- **AND** the row in the list keeps its old title and the dialog stays open

#### Scenario: web-content-structure/R3-S4 A rename in the same title with another case, against the real backend
- **GIVEN** the local stack is running, a logged-in teacher and a course titled "English B1"
- **WHEN** the teacher renames it to "english b1", and then renames it again to "English B1" unchanged
- **THEN** both renames succeed, the row shows the new title each time, and no error is shown

#### Scenario: web-content-structure/R3-S5 Rename failures and the busy state
- **GIVEN** the rename request is held, and in a second run it fails with status 500
- **WHEN** the teacher presses "Rename"
- **THEN** while held, the submit button is disabled, reads "Renaming…" and has `aria-busy="true"`, and Cancel, the close control and Escape do nothing
- **AND** in the second run the generic error banner is shown in the dialog, the dialog stays open with the entered title, and no field is marked invalid

#### Scenario: web-content-structure/R3-S6 The status is replaced by the next action
- **GIVEN** the status "Course “Reading club” added." is shown after a create
- **WHEN** the teacher renames a course successfully
- **THEN** the status above the table reads only "Course renamed to “…”." and the earlier one is gone
- **AND** when the teacher opens the create dialog or reloads the page, no status from an earlier action is shown

### Requirement: R4 Courses in Russian, on phones and by keyboard

With the UI language `ru` the Courses page and its dialogs SHALL show Russian text that follows `design-code.md` "Copy and languages". The page and the dialogs SHALL fit 360 CSS px in both languages and follow the design code on phones as on desktop. The dialogs SHALL be native `<dialog>` elements, reachable and closable by keyboard, returning focus to their opener.

#### Scenario: web-content-structure/R4-S1 The page and dialogs read in Russian
- **GIVEN** the UI language is `ru` and the backend returns a course
- **WHEN** the teacher opens `/teacher`, the create dialog, a create that fails with `TITLE_TAKEN` and the rename dialog, then a successful create and a successful rename
- **THEN** the rail item and the h1 read «Курсы», the header button «Добавить курс», the table named «Курсы» with columns «Название», «Язык» and «Действия», and the row action «Переименовать» with the accessible name «Переименовать: » and the title
- **AND** the dialogs read «Новый курс» and «Переименовать курс», with the fields «Название», «Язык обучения» and «Изучаемый язык» (default «Нет») and the hint «Языки курса нельзя изменить после создания.» under «Изучаемый язык»
- **AND** the status messages read «Курс «…» добавлен.» and «Курс переименован: «…».», and the buttons read «Отмена», «Создать курс» and «Переименовать»
- **AND** no text is English, and the limit banner reads «Достигнут предел числа курсов.»

#### Scenario: web-content-structure/R4-S2 Dialogs and list fit a phone in both languages
- **GIVEN** the UI language is `en` in one run and `ru` in another, at 360 CSS px, with the keyboard closed and with a long Cyrillic title
- **WHEN** the teacher opens the create dialog with a field error and the limit banner, then the rename dialog with the `TITLE_TAKEN` error
- **THEN** in every case the page has no horizontal scroll, the dialog fits the screen and scrolls inside itself when it is taller than the viewport, the buttons are stacked with Cancel above the primary, and no text is truncated

#### Scenario: web-content-structure/R4-S3 Keyboard order, Escape and focus return
- **GIVEN** a teacher on `/teacher` with two courses, at 64rem and wider, and in a second run below 64rem
- **WHEN** the teacher tabs from the top of the page, opens each dialog with Enter and closes it with Escape
- **THEN** the order is the skip link, the rail item and then "Add course" at 64rem and wider, or "Add course" and then the tab bar's items below 64rem, with each row's title link followed by its "Rename" button between "Add course" and the tab bar
- **AND** focus does not leave an open dialog by Tab, and after Escape it returns to "Add course" or to the row's "Rename" button that opened it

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

### Requirement: R6 Create and rename lessons

"Add lesson" SHALL open a dialog with one Title field and send `POST`; "Rename" SHALL do the same with `PATCH`. The forms SHALL run no title rules, show backend errors under Title and `LESSON_LIMIT_REACHED` as a banner, stay open on failure and lock while a request runs. A created lesson goes where its 201 `position` says. A 404 on rename SHALL show the gone message and reload; a create answered with 404 SHALL show the course not-found state.

#### Scenario: web-content-structure/R6-S1 The create dialog starts empty
- **GIVEN** a course page with lessons
- **WHEN** the teacher presses "Add lesson"
- **THEN** a dialog titled "Add a lesson" opens with one empty Title field and the buttons Cancel and "Create lesson" (without an icon), and focus is on Title

#### Scenario: web-content-structure/R6-S2 A lesson is created and appears last
- **GIVEN** the list holds "Greetings" and "At the market", and the backend answers `POST /api/teacher/courses/c1/lessons` with 201 and the lesson "Past simple" at position 3
- **WHEN** the teacher enters "Past simple" and presses "Create lesson"
- **THEN** the request body holds only `title` "Past simple"
- **AND** the dialog closes, "Past simple" is the last row, placed by the `position` 3 the response returned, with the position number 3, and the status "Lesson “Past simple” added." is shown above the table
- **AND** focus is on the "Add lesson" button

#### Scenario: web-content-structure/R6-S3 The first lesson replaces the empty state
- **GIVEN** the course has no lessons and the backend answers the create request with 201
- **WHEN** the teacher creates the lesson "Greetings"
- **THEN** the empty text is gone, the table shows "Greetings" with the position number 1, and the status "Lesson “Greetings” added." is shown

#### Scenario: web-content-structure/R6-S4 Title errors are shown by the backend's codes under Title
- **GIVEN** the backend answers the create request with status 400, code `VALIDATION_FAILED` and `errors` `[{field: "title", code: "REQUIRED"}]`, and in other runs the code `TOO_LONG` and the code `INVALID_FORMAT`
- **WHEN** the teacher presses "Create lesson" with an empty field in the first run, and with a title in the others
- **THEN** the request is sent in every run, the translated message of the code is shown under Title, the field is marked invalid with the message as its description, and focus is on Title
- **AND** no form-level message is shown, the entered title stays and the dialog stays open

#### Scenario: web-content-structure/R6-S5 A lesson title may repeat, against the real backend
- **GIVEN** the local stack is running, a logged-in teacher and a course with a lesson titled "Greetings"
- **WHEN** the teacher creates another lesson titled "Greetings"
- **THEN** the dialog closes and the list shows two rows titled "Greetings", and no "title taken" message exists in the page's text

#### Scenario: web-content-structure/R6-S6 The lesson limit is shown as a banner
- **GIVEN** the backend answers the create request with status 409, code `LESSON_LIMIT_REACHED` and no `errors`
- **WHEN** the teacher enters "Lesson 101" and presses "Create lesson"
- **THEN** the "Create lesson" button was enabled and a request was sent whatever the count of rows
- **AND** a danger banner "You have reached the lesson limit." with no number is shown in the dialog, the Title field is not marked invalid, the entered title stays, the dialog stays open and the list is unchanged

#### Scenario: web-content-structure/R6-S7 Another failure shows the generic banner
- **GIVEN** the backend answers the create request with status 500, and in a second run with status 400 and `errors` `[{field: "title", code: "SOMETHING_NEW"}]`
- **WHEN** the teacher presses "Create lesson" with a title
- **THEN** in both runs the translated generic error banner is shown in the dialog, the dialog stays open with the entered title, and no field is marked invalid and shows a backend message

#### Scenario: web-content-structure/R6-S8 The dialog is locked while the request runs
- **GIVEN** the create request is held
- **WHEN** the teacher presses "Create lesson"
- **THEN** the submit button is disabled, reads "Creating…", has `aria-busy="true"` and keeps its width, and Cancel and the dialog's close control are disabled
- **AND** pressing Escape does not close the dialog

#### Scenario: web-content-structure/R6-S9 Cancel and Escape close the dialog without a request
- **GIVEN** the create dialog is open with a title typed
- **WHEN** the teacher presses Cancel, and in a second run presses Escape
- **THEN** in both runs the dialog closes, no request is sent, the list is unchanged, and focus is on the "Add lesson" button
- **AND** reopening the dialog shows an empty field

#### Scenario: web-content-structure/R6-S10 The rename dialog starts with the current title
- **GIVEN** the list holds "Greetings" and "At the market"
- **WHEN** the teacher presses the "Rename" button of "Greetings"
- **THEN** a dialog titled "Rename lesson" opens with one Title field holding "Greetings", the buttons Cancel and "Rename", and focus on the Title field

#### Scenario: web-content-structure/R6-S11 A renamed lesson changes in place
- **GIVEN** the list holds "Greetings" first and "At the market" second, and the backend answers `PATCH /api/teacher/courses/c1/lessons/{id}` for "At the market" with 200 and the title "At the shop"
- **WHEN** the teacher renames "At the market" to "At the shop"
- **THEN** the request body holds only `title` "At the shop"
- **AND** the dialog closes, "At the shop" is still the second row with the position number 2, and the status "Lesson renamed to “At the shop”." is shown above the table
- **AND** focus is on the "Rename" button of that row

#### Scenario: web-content-structure/R6-S12 Rename errors and the busy state follow the create dialog
- **GIVEN** the rename request answers with 400 `VALIDATION_FAILED` and `errors` `[{field: "title", code: "TOO_LONG"}]`, in a second run with status 500, and in a third run it is held
- **WHEN** the teacher presses "Rename"
- **THEN** in the first run the translated message is shown under Title, the field is marked invalid, focus is on it, the entered title stays and the row keeps its old title
- **AND** in the second run the generic error banner is shown in the dialog with the entered title kept
- **AND** in the third run, while held, the submit button is disabled, reads "Renaming…" and has `aria-busy="true"`, and Cancel, the close control and Escape do nothing

#### Scenario: web-content-structure/R6-S13 A lesson that no longer exists
- **GIVEN** the backend answers the rename request with status 404 and code `NOT_FOUND`
- **WHEN** the teacher presses "Rename"
- **THEN** the dialog closes, the list is requested again and no longer holds that lesson, and the message "This lesson no longer exists. The list has been updated." is shown above the table as an alert
- **AND** focus is on the "Rename" button of the next lesson, else the previous one, else on the "Add lesson" button
- **AND** when the create request is answered with 404 `NOT_FOUND` instead (the course was deleted elsewhere), the dialog closes and the page shows the course not-found state of R5-S6, not the lesson-gone message, and focus moves to the not-found state's h1

#### Scenario: web-content-structure/R6-S14 The status is replaced by the next action
- **GIVEN** the status "Lesson “Past simple” added." is shown after a create
- **WHEN** the teacher renames a lesson successfully
- **THEN** the status above the table reads only "Lesson renamed to “…”." and the earlier one is gone
- **AND** when the teacher opens a dialog or reloads the page, no status from an earlier action is shown

#### Scenario: web-content-structure/R6-S15 "Add lesson" is offered only once the list has loaded
- **GIVEN** the lesson request is held, and in a second run it fails with a server error
- **WHEN** the teacher opens the course page
- **THEN** in both runs the header holds the `h1` and no "Add lesson" button, so no lesson can be created into a list that was not loaded
- **AND** once the list is loaded, by the answer in the first run or by "Try again" in the second, "Add lesson" appears in the header

### Requirement: R7 Move and delete lessons

"Up" and "Down" SHALL move a lesson one position with `PATCH` on its `/position`, then reload the list while the rows stay on screen. Until the reload answers, other row actions and "Add lesson" SHALL be ignored. "Up" SHALL be disabled on the first row and "Down" on the last. "Delete" SHALL open a confirmation dialog with the safe choice first and send `DELETE` only on confirmation. Focus SHALL never fall to `<body>` after an action.

#### Scenario: web-content-structure/R7-S1 The first row cannot move up and the last cannot move down
- **GIVEN** a course with three lessons, in a second run with one lesson
- **WHEN** the teacher opens the course page
- **THEN** with three lessons the first row's "Up" and the last row's "Down" are disabled and the other move buttons are enabled
- **AND** with one lesson both "Up" and "Down" are disabled
- **AND** a disabled button is skipped by Tab and shown at reduced opacity

#### Scenario: web-content-structure/R7-S2 A lesson moves down by one position
- **GIVEN** the list holds "Greetings" (1), "At the market" (2) and "Past simple" (3), and the backend answers the position request with 200
- **WHEN** the teacher presses "Down" on "At the market"
- **THEN** the request body is `{"position": 3}`, the list is requested again and shows "Greetings", "Past simple", "At the market" with the position numbers 1, 2, 3
- **AND** the status "“At the market” moved to position 3 of 3." is shown above the table with `role="status"`
- **AND** focus is on the "Down" button of the moved lesson, or on its "Up" button when "Down" is now disabled

#### Scenario: web-content-structure/R7-S3 A lesson moves up and focus follows the enabled button
- **GIVEN** the list holds "Greetings" (1) and "At the market" (2)
- **WHEN** the teacher presses "Up" on "At the market"
- **THEN** the request body is `{"position": 1}` and the list shows "At the market" first, and its "Up" button is now disabled
- **AND** the status "“At the market” moved to position 1 of 2." is shown, and focus is on that row's "Down" button, not on `<body>`

#### Scenario: web-content-structure/R7-S4 Repeated presses while a move runs are ignored
- **GIVEN** the position request is held
- **WHEN** the teacher presses "Down" on a row and then presses it or any other move button again, and activates "Rename" or "Delete" of any row and "Add lesson"
- **THEN** only one position request is sent, and the buttons are not disabled while the request runs
- **AND** no dialog opens while the move runs and no other request is sent
- **AND** after the position answer the list is requested again, and presses on any row action or "Add lesson" are still ignored until that reload answers, whether it succeeds or fails
- **AND** after the reload answers the list and the status are updated once, focus is set as the move rules say, and row actions work again

#### Scenario: web-content-structure/R7-S5 A failed move shows an alert and reloads the list
- **GIVEN** the backend answers the position request with status 500, and in a second run with 404 `NOT_FOUND`
- **WHEN** the teacher presses "Down" on a row
- **THEN** in the first run the translated generic error is shown above the table as an alert, the list is requested again, and focus stays on the pressed button
- **AND** in the second run the message "This lesson no longer exists. The list has been updated." is shown as an alert, the reloaded list no longer holds that lesson, and focus is on the "Rename" button of the next lesson, else the previous one, else on "Add lesson"

#### Scenario: web-content-structure/R7-S6 The delete dialog asks first and puts the safe choice first
- **GIVEN** the list holds "Past simple"
- **WHEN** the teacher presses the "Delete" button of "Past simple"
- **THEN** a dialog titled "Delete “Past simple”?" opens with the text "The lesson and everything in it are deleted. This cannot be undone." and the buttons "Keep lesson" (secondary) and then "Delete lesson" (danger), and focus is on "Keep lesson"
- **AND** no `DELETE` is sent, and on a screen below 64rem the buttons are stacked with "Keep lesson" first

#### Scenario: web-content-structure/R7-S7 Keeping the lesson closes the dialog without a request
- **GIVEN** the delete dialog is open
- **WHEN** the teacher presses "Keep lesson", and in a second run presses Escape
- **THEN** in both runs the dialog closes, no `DELETE` is sent, the list is unchanged, and focus is on the "Delete" button that opened it

#### Scenario: web-content-structure/R7-S8 A deleted lesson is removed and focus moves on
- **GIVEN** the list holds "Greetings" (1), "At the market" (2) and "Past simple" (3), and the backend answers the delete request with 204
- **WHEN** the teacher deletes "At the market"
- **THEN** the delete request is `DELETE /api/teacher/courses/c1/lessons/{id}`, the dialog closes, the row "At the market" is removed at once, "Greetings" (1) and "Past simple" (2) are shown with the status "Lesson “At the market” deleted.", and the list is then requested again and shows the same rows
- **AND** focus is on the "Rename" button of "Past simple", the lesson that took its place
- **AND** after deleting the last row, focus is on the "Rename" button of the lesson before it, and after deleting the only lesson, focus is on the "Add lesson" button and the empty text is shown

#### Scenario: web-content-structure/R7-S9 The delete dialog is locked while the request runs and failures stay in it
- **GIVEN** the delete request is held, and in a second run it fails with status 500
- **WHEN** the teacher presses "Delete lesson"
- **THEN** while held, "Delete lesson" is disabled, reads "Deleting…", has `aria-busy="true"` and keeps its width, "Keep lesson" and the close control are disabled and Escape does nothing
- **AND** in the second run the generic error banner is shown in the dialog, the dialog stays open, the list is unchanged and no status is shown above the table

#### Scenario: web-content-structure/R7-S10 A lesson that is already gone
- **GIVEN** the backend answers the delete request with status 404 and code `NOT_FOUND`
- **WHEN** the teacher confirms the deletion
- **THEN** the dialog closes, the row is gone after the list is requested again, and the message "This lesson no longer exists. The list has been updated." is shown above the table as an alert
- **AND** focus is on the "Rename" button of the next lesson, else the previous one, else "Add lesson"

#### Scenario: web-content-structure/R7-S11 A failed reload keeps the rows and focus
- **GIVEN** the list holds "Greetings" (1), "At the market" (2) and "Past simple" (3), the move or delete request is answered with success, and the following list request fails with status 500
- **WHEN** the teacher presses "Down" on "At the market", and in a second run deletes "At the market"
- **THEN** in the move run the rows that were on screen stay in place; in the delete run the deleted row is already removed and the remaining rows stay, with the status "Lesson “At the market” deleted." shown at once, replaced by the alert below when the reload fails; in both runs the table is not replaced by "Loading…", and an alert "The lessons could not be loaded." with a "Try again" button is shown above the table
- **AND** after the move focus is on the pressed row's "Down" button, or on its "Up" button when "Down" is disabled
- **AND** after the delete focus is on the "Rename" button of the lesson that was next, else the previous one, else "Add lesson", chosen on the local list, and never on `<body>`
- **AND** pressing "Try again" loads the list and replaces the rows
- **AND** while that retry is pending the alert and the "Try again" button stay, and the button is marked `aria-disabled="true"` (not natively disabled), keeps focus and ignores presses
- **AND** a retry that fails too keeps the alert and the button, with focus still on "Try again"
- **AND** after a successful retry focus is on "Add lesson", not on `<body>`, unless the teacher moved focus to another control meanwhile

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

### Requirement: R9 The lesson page and the lesson tree

The page SHALL list parts by position under the `h1`. A missing lesson or 404 SHALL give not-found. It SHALL show loading, empty and load-failed states, and "Add part" once loaded. The tree SHALL be in place from 80rem, a drawer from 64rem, else absent. Heads SHALL show counts, actions by the reveal rule, unshown ones keeping space; a hidden part's always shows them. Link state titles and parts SHALL count only for their writer. Select mode (web-homework R1) hides "Add part" and part actions.

#### Scenario: web-content-structure/R9-S1 A lesson title opens the lesson page
- **GIVEN** a logged-in teacher on `/teacher/courses/c1` with the lesson "Greetings" (id `l1`), at 64rem and wider
- **WHEN** the teacher activates the title link "Greetings"
- **THEN** the address is `/teacher/courses/c1/lessons/l1`, the one `h1` reads "Greetings" and has focus
- **AND** the rail item "Courses" has `aria-current="page"` and there is no back button

#### Scenario: web-content-structure/R9-S2 Each part is shown in order with its actions
- **GIVEN** the backend returns, by position, the parts "Vocabulary" (1), "Dialogues" (2) and "Quiz" (3) for the lesson "Greetings", and the items request of each part answers an empty list
- **WHEN** the teacher opens the lesson page at 80rem and wider
- **THEN** a list named "Parts" shows the parts in the order returned, each as a heading of level 2 with the part title and the word button "Delete" at the right on the first line, and the word buttons "Rename", "Up", "Down" and "Hide from students" on a second line, wrapping to a next line when they do not fit
- **AND** the accessible names of the buttons are "Rename: ", "Up: ", "Down: ", "Hide from students: " and "Delete: " followed by the part title, and every part shows all five buttons at once because every part is empty (R9-S18)
- **AND** each head shows the count "0 items" beside the title and no badge, each part shows the text "No items yet. Use the button below to add the first one." and then its "Add item" button, and "Add part" is the last element after the last part

#### Scenario: web-content-structure/R9-S3 The title is shown at once and on a deep link
- **GIVEN** the course request, the lessons request and the parts request are held
- **WHEN** the teacher opens the lesson page from the title link "Greetings", and in a second run opens `/teacher/courses/c1/lessons/l1` by typing the address
- **THEN** while held, the `h1` reads "Greetings" in the first run and "Lesson" in the second, and "Loading…" is the only text in the outline, which shows no "Add part" button
- **AND** until the first load (course, lessons and parts) has answered, if the link gave no course title, the tree shows its label "Course" over an empty name line that keeps its height, and with a link title it shows that title
- **AND** once the lesson list answers, the `h1` reads the lesson title in both runs

#### Scenario: web-content-structure/R9-S4 A lesson without parts
- **GIVEN** the backend returns an empty part list
- **WHEN** the teacher opens the lesson page
- **THEN** the outline shows the text "No parts yet. Use the button below to add the first one." (Russian «Частей пока нет. Добавьте первую часть кнопкой ниже.") and then the quiet button "Add part", with no list and no second "Add part" button
- **AND** the tree shows one muted row "No parts yet." under the current lesson

#### Scenario: web-content-structure/R9-S5 A failed load can be retried
- **GIVEN** the parts request fails with a server error, in a second run the lessons request fails with a server error, and in a third run only the course request fails with a server error
- **WHEN** the teacher opens the lesson page, by the title link in one check of each run and by typing the address in another
- **THEN** in the first run the `h1` reads the lesson title and an alert "The parts could not be loaded." with a separate secondary "Try again" button is shown in the outline, with no "Add part" button and no list, and the tree keeps the course name and its controls
- **AND** in the second run the `h1` reads the link state title when opened by the link and "Lesson" when typed, and the same alert with "Try again" is shown in the outline, with no list and no "Add part" button, and the tree shows only the course name and "Hide"
- **AND** in the third run the page is not an error page: the `h1` reads the lesson title, the parts and "Add part" are shown, the tree lists the lessons, and the tree's course name and, at 360 px, the parent line read "Course" in place of the course name
- **AND** after the backend recovers, pressing "Try again" loads the lessons and the parts, shows the list and "Add part", and focus stays on the `h1`, or on "Add part" when focus was on "Try again"
- **AND** in a further run of each of the first two, with the retried requests held, the teacher moves focus from "Try again" to the tree's "Hide" before they answer successfully: the page loads as above and focus stays on "Hide"

#### Scenario: web-content-structure/R9-S6 An unknown or foreign lesson is not found
- **GIVEN** the backend answers the parts request with 404 `NOT_FOUND` for the lesson of another teacher, in a second run the id `not-a-uuid`, in a third run an id missing from a lesson list that loaded, and in a fourth run the course request and the lessons request with 404
- **WHEN** the teacher opens `/teacher/courses/c1/lessons/` followed by that id
- **THEN** in every run the `h1` reads "Lesson", the page shows the message "This lesson could not be found. Go back to the course and pick another lesson." and a link "Go to the course" to `/teacher/courses/c1`, and shows no tree, no "Add part" button and no part list
- **AND** the runs look the same and pressing the link opens the course page and focuses its `h1`

#### Scenario: web-content-structure/R9-S7 The session ends during a request
- **GIVEN** a logged-in teacher
- **WHEN** the lessons request, the parts request, the list request after a move or delete, or a create, rename, move or delete request of a part is answered with 401, one per run
- **THEN** in every run the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-structure/R9-S8 The tree at 80rem and wider lists the lessons and expands them
- **GIVEN** the course "English B1" has the lessons "Greetings" (current), "At the market" and "Past simple", and the parts of "Greetings" are loaded, the lessons list answering counts
- **WHEN** the teacher opens the lesson page at 80rem and wider, and then presses the chevron of "At the market"
- **THEN** the tree shows the muted label "Course" over the course name, the button "Hide" with the sidebar icon on its own line above them, and the lessons in position order, each with a chevron button that has `aria-expanded` and `aria-controls`, and the accessible name "Show parts: " followed by the lesson title
- **AND** "Greetings" is expanded, shown as the current lesson with `aria-current="page"`, with its parts listed under it
- **AND** pressing the chevron of "At the market" requests its parts, shows "Loading…" with `aria-busy="true"` under it until they answer, then lists them, and sets `aria-expanded="true"`; pressing it again collapses it
- **AND** each lesson row has the count line of web-content-structure/R21 (the tree's "Add lesson" button below the lessons is R20)

#### Scenario: web-content-structure/R9-S9 The tree shows loading and error states per lesson
- **GIVEN** the parts request of "At the market" is held, in a second run fails with a server error, and in a third run the lesson has no parts
- **WHEN** the teacher expands "At the market" in the tree
- **THEN** in the first run the muted text "Loading…" with `aria-busy="true"` replaces its list, and the rest of the tree stays usable
- **AND** in the second run a compact alert "The parts could not be loaded." with a "Try again" button is shown under that lesson only, and pressing it loads the parts
- **AND** in the third run one muted row "No parts yet." is shown under it, and in every run the tree is never disabled as a whole

#### Scenario: web-content-structure/R9-S10 "Hide" collapses the tree and "Show lessons" brings it back
- **GIVEN** the lesson page at 80rem and wider
- **WHEN** the teacher presses "Hide", and then presses "Show lessons"
- **THEN** after "Hide" the tree is gone, the button "Show lessons" with the sidebar icon is shown above the lesson title, and focus is on "Show lessons"
- **AND** after "Show lessons" the tree is shown again with the current lesson expanded and focus is on the current lesson's link
- **AND** the Hide state belongs to the page: after "Hide", leaving to the course page and opening a lesson again shows the tree

#### Scenario: web-content-structure/R9-S11 Between 64rem and 80rem the tree is a drawer
- **GIVEN** the lesson page at 1024 CSS px
- **WHEN** the teacher presses "Show lessons", and then closes the drawer in each of four runs: with Escape, with a click on the backdrop, with its close icon button named "Close the lessons", and by picking a part of the current lesson
- **THEN** the drawer is a modal `<dialog>` named "Lessons" of the tree's width over a backdrop, the page behind it is inert, and opening it puts focus on the current lesson's link
- **AND** in every run the drawer closes and focus returns to "Show lessons"
- **AND** picking a part of the current lesson closes the drawer, the outline scrolls so that the part's head is visible, and focus is on "Show lessons" (D5: the focus target of a drawer pick)
- **AND** picking another lesson in the drawer opens that lesson's page, the drawer is closed, and the new page's `h1` has focus
- **AND** picking a part of another lesson in the drawer follows R9-S12, with the drawer closed

#### Scenario: web-content-structure/R9-S12 Picking a part scrolls the outline to it and focuses its head
- **GIVEN** the lesson "Greetings" with twelve parts, at 80rem and wider, and the tree shows all of them
- **WHEN** the teacher activates the tree row "Quiz", the eleventh part
- **THEN** the outline scrolls so that the head of "Quiz" is visible and focus is on that heading, and the pick marks no part by itself: no bar or `aria-current` marks "Quiz", and the current-part marker follows only the selected item (R19)
- **AND** activating a part row of another lesson opens that lesson's page, and once its parts have loaded the outline scrolls to that part and focuses its heading
- **AND** when the part is not in the loaded list (deleted meanwhile) focus is on the `h1` and no message is shown, and the router state is cleared after use so Back or a reload does not scroll again

#### Scenario: web-content-structure/R9-S13 On phones there is no tree and the back button leads to the course
- **GIVEN** a logged-in teacher on the lesson page at 360 CSS px
- **WHEN** the page is shown, and the teacher activates the back button
- **THEN** the title bar shows a back button named "Back: English B1", the muted parent line "English B1" (or "Course" while the course name is not loaded) and the `h1` with the lesson title, which wraps; there is no tree, no "Hide" and no "Show lessons", and the fixed tab bar's "Courses" item has `aria-current="page"`
- **AND** the back button opens `/teacher/courses/c1`, whose `h1` takes focus

#### Scenario: web-content-structure/R9-S14 The page fits a 360 px screen in both languages
- **GIVEN** a part with a 200-letter Cyrillic title without spaces and a part with a short title, and the UI language is `en` in one run and `ru` in another
- **WHEN** the teacher opens the lesson page at 360 CSS px
- **THEN** the page has no horizontal scroll, the long title wraps and is never truncated, "Delete" stays at the right of the first line, and "Rename", "Up", "Down" and "Hide from students" are on the next line, wrapping to a second line when they do not fit
- **AND** "Add part" fills the row height under the last part and the last element is not hidden by the fixed tab bar

#### Scenario: web-content-structure/R9-S15 The page reads in Russian and works by keyboard
- **GIVEN** the UI language is `ru`, the course "Английский B1" with the lessons "Приветствия" and "На рынке" and the parts "Лексика" and "Диалоги"
- **WHEN** the teacher opens the lesson page at 80rem and wider, and tabs from the top of the page
- **THEN** the list is named «Части», the buttons read «Добавить часть», «Переименовать», «Вверх», «Вниз», «Скрыть от учеников» and «Удалить» with the accessible names «Переименовать: », «Вверх: », «Вниз: », «Скрыть от учеников: » and «Удалить: » and the part title, the empty text reads «Частей пока нет. Добавьте первую часть кнопкой ниже.», each part reads «0 элементов», «Элементов пока нет. Добавьте первый элемент кнопкой ниже.» and «Добавить элемент», the load error reads «Не удалось загрузить части.» and the not-found text reads «Урок не найден. Вернитесь к курсу и выберите другой урок.» with the link «К курсу»
- **AND** the tree reads «Курс», «Скрыть», «Показать уроки», «Закрыть список уроков», «Загрузка…» and «Частей пока нет.», each chevron is named «Показать части: » and the lesson title, the drawer is named «Уроки», and no text is English
- **AND** the tab order is the skip link, the rail item, the tree (its "Hide" button, then each lesson's chevron and link and the part links of an expanded lesson, then "Add lesson" (R20)), then the outline head's "Rename" (R20), then its "Preview" (web-content-items/R21), then its "Select" (web-homework R1), then its "Import from a file" (web-import R1), then its "Start live lesson" (web-live-lesson R1), then the outline, where each part's buttons come in the visual order "Delete", "Rename", "Up", "Down", «Скрыть от учеников» (the name heading is not a tab stop), then that part's "Add item" and then the next part, and after the last part "Add part", with a disabled button skipped
- **AND** at 200% browser zoom the page has no horizontal scroll and no control or text is clipped

#### Scenario: web-content-structure/R9-S16 A revealed part head shows both action lines
- **GIVEN** the lesson "Greetings" with the parts "Vocabulary" (three items, the second selected) and "Dialogues" (two items, none selected), at 80rem and wider
- **WHEN** the lesson page is shown
- **THEN** the head of "Vocabulary" has a name line with the `h2` "Vocabulary", the muted count "3 items" beside it and the word button "Delete" at the right on that line's baseline, `--space-inline` apart, and a second line with "Rename", "Up", "Down" and "Hide from students", wrapping to a next line when they do not fit, `--space-adjacent` apart and `--space-adjacent` below the name line
- **AND** the tab order inside the head is "Delete", "Rename", "Up", "Down", "Hide from students" and their names are "Delete: ", "Rename: ", "Up: ", "Down: " and "Hide from students: " followed by the part title

#### Scenario: web-content-structure/R9-S17 A part head that is not revealed shows only its name and count
- **GIVEN** the same lesson, and the head of "Dialogues" with items, no selected item in it, no keyboard focus in it and not the part of the last action
- **WHEN** the lesson page is shown at 80rem and wider
- **THEN** the head of "Dialogues" shows the name line with the `h2` and the count "2 items"; "Delete" and the second line are not visible, and each keeps its space
- **AND** the five buttons are not visible, not in the accessibility tree, not in the tab order and cannot be pressed: a press where one of them would be opens nothing and sends no request
- **AND** the head is as tall, and its rows are at the same place, as when it shows its actions

#### Scenario: web-content-structure/R9-S18 An empty part always shows its actions
- **GIVEN** a part whose items have loaded and are none, with no item selected, no keyboard focus in it and not the part of the last action, at 80rem and wider
- **WHEN** the lesson page is shown
- **THEN** its head shows both lines as in R9-S16, with the count "0 items", and it stays so while another part is selected, focused or acted on
- **AND** it does not count towards the three parts of R9-S29

#### Scenario: web-content-structure/R9-S19 A part whose items are loading shows its actions
- **GIVEN** the items request of a part is held, with no selected item, focus or action in it, at 80rem and wider
- **WHEN** the lesson page is shown
- **THEN** its head shows both lines as in R9-S16 without the count, and the body shows "Loading…"
- **AND** once the items answer with items, the head follows the reveal rule (R9-S17) and with none it stays as R9-S18

#### Scenario: web-content-structure/R9-S20 A part whose items failed to load shows its actions
- **GIVEN** the items request of a part fails with a server error, with no selected item, focus or action in it, at 80rem and wider
- **WHEN** the lesson page is shown
- **THEN** its head shows both lines as in R9-S16 without the count, and the body shows the alert with "Try again"
- **AND** after "Try again" succeeds with items, the head follows the reveal rule

#### Scenario: web-content-structure/R9-S21 On phones every part head shows its actions
- **GIVEN** three parts with items, none selected, at 360 CSS px, and in a second run the UI language `ru` with a 200-letter Cyrillic part title
- **WHEN** the outline is shown
- **THEN** every head shows the name line with "Delete" at the right of the first line and the second line with "Rename", "Up", "Down" and "Hide from students", wrapping to a second line when they do not fit, and the count beside the name
- **AND** the heads never change with selection, focus or action (the editor is another view), and the page has no horizontal scroll
- **AND** every head keeps its height and place, and each enabled button of every head is reached by Tab and activates on a tap

#### Scenario: web-content-structure/R9-S22 The part holding the selected item shows its actions
- **GIVEN** three parts with items and no item selected, at 80rem and wider, with the heads of all three hidden (R9-S17)
- **WHEN** the teacher selects an item of the second part, and then an item of the third part
- **THEN** after the first selection the head of the second part shows both lines and the other two stay hidden
- **AND** after the second selection the head of the third part shows both lines and the head of the second part is hidden again, unless another source holds it
- **AND** when the selected item is deleted (selection cleared), its part stays revealed as the part of the last action (R9-S25)

#### Scenario: web-content-structure/R9-S23 The part holding keyboard focus shows its actions
- **GIVEN** three parts with items, the heads hidden, no item selected, at 80rem and wider, and focus on the "Add item" of the first part
- **WHEN** the teacher presses Tab, so that focus enters the first row of the second part, and then presses Shift+Tab
- **THEN** when focus enters the row by keyboard the head of the second part shows both lines, and Shift+Tab reaches its "Hide from students", then "Down", "Up", "Rename" and "Delete" in turn; the heading is not a tab stop
- **AND** when focus leaves the second part its head is hidden again, unless another source holds it

#### Scenario: web-content-structure/R9-S24 The part of an added item shows its actions
- **GIVEN** three parts with items, the heads hidden, no item selected
- **WHEN** the teacher adds an item to the first part with the picker (web-content-items/R2-S14)
- **THEN** the head of the first part shows both lines (the new item is selected and it is the part of the last action), and the other heads stay hidden

#### Scenario: web-content-structure/R9-S25 The part of a moved or deleted item shows its actions
- **GIVEN** three parts with items, the heads hidden, the first part's item selected
- **WHEN** the teacher moves that item with "Up" or "Down", and in a second run deletes it and nothing is selected afterwards
- **THEN** in both runs the first part's head stays shown as the part of the last action until another action is done in another part; the delete makes the part the part of the last action even though the selection is cleared

#### Scenario: web-content-structure/R9-S26 The part of a renamed or moved part shows its actions
- **GIVEN** three parts with items, no item selected, the heads hidden except the one of the part holding the focus
- **WHEN** the teacher renames a part through the dialog, and in a second run moves it with "Up" or "Down"
- **THEN** in both runs that part's head stays shown with focus on the pressed button or its "Rename", and when focus later moves away the head stays shown as the part of the last action

#### Scenario: web-content-structure/R9-S27 The next action in another part replaces the part of the last action
- **GIVEN** the first part shown as the part of the last action and nothing selected or focused in it
- **WHEN** the teacher adds an item to the second part
- **THEN** the head of the second part is shown (last action and selected), and the head of the first part is hidden again
- **AND** every part head, and every row and "Add item" above the new item, stays within 1 CSS px of where it was, and the window scroll does not change

#### Scenario: web-content-structure/R9-S28 A mouse down never adds an action line
- **GIVEN** three parts with items, the heads hidden, no item selected, at 80rem and wider
- **WHEN** the teacher presses the mouse button down on a row of the second part and holds it, and on release; in a further run the head of the first part is shown only by keyboard focus on its row when the button goes down
- **THEN** while the button is down the head of the second part stays hidden and no part head or row moves
- **AND** on release the click selects the item and the head is shown by the selection (R9-S22), not by the mouse down
- **AND** a mouse down on a part's name heading or on blank space adds no action line either
- **AND** in the further run the first part's head stays shown while the button is down, although focus has left it, and is hidden after the click, with no part head or row moving

#### Scenario: web-content-structure/R9-S29 At most three parts show their actions
- **GIVEN** five parts with items at 80rem and wider: an item selected in the first, keyboard focus in the second, the last action done in the third, and a sixth part that is empty
- **WHEN** the lesson page is shown
- **THEN** the heads of the first, second and third parts show both lines, the heads of the fourth and fifth are hidden, and the empty sixth part shows its actions too (R9-S18)
- **AND** when the three sources name only two parts, only those two show

#### Scenario: web-content-structure/R9-S30 Choosing a row keeps it under the pointer when action lines go
- **GIVEN** the outline scrolled so that a row of the third part is under the pointer, the head of the first part shown by an earlier selection (its action lines visible above the row)
- **WHEN** the teacher clicks that row, which selects it and hides the first part's lines, and in a second run focuses the row by Tab and presses Enter, and in a third run Space
- **THEN** in every run the first part's lines are hidden, the third part's are shown, and the row's top edge stays within 1 CSS px of where it was before the activation, at every frame
- **AND** no part head and no row moves, and the window scroll does not change

#### Scenario: web-content-structure/R9-S31 Choosing a row keeps it under the pointer when its own part's lines appear
- **GIVEN** the head of the third part hidden and a row of that part under the pointer
- **WHEN** the teacher clicks that row, which reveals the part's two action lines above it
- **THEN** the row's top edge stays within 1 CSS px of where it was before the click, at every frame
- **AND** no part head and no row moves, and the window scroll does not change
- **AND** Enter and Space are not run here: a keyboard focus on the row has already revealed the head (R9-S32), so they are covered by R9-S30

#### Scenario: web-content-structure/R9-S32 Tabbing into a hidden part keeps the focused row in view
- **GIVEN** the head of a part hidden and focus on the last control of the part above it
- **WHEN** the teacher presses Tab into the part's first row, which reveals its head above the row
- **THEN** the row's top edge is within 1 CSS px of where it was, at every frame, so the focused row does not jump down
- **AND** no part head and no row moves, and the window scroll does not change

#### Scenario: web-content-structure/R9-S33 Tab order across parts skips hidden actions
- **GIVEN** three parts with items, the second selected, the others hidden, and the first part's last row focused
- **WHEN** the teacher presses Tab repeatedly
- **THEN** focus goes from the first part's "Add item" to the second part's "Delete", "Rename", "Up", "Down", "Hide from students", its rows (the second skip link "Go to the item editor" right after the selected row of the second part, web-content-items/R14), its "Add item", then the third part's first row (its head is hidden until focus enters it, R9-S23), its remaining rows, its "Add item", "Add part" and then the editor pane's controls

#### Scenario: web-content-structure/R9-S34 A rename dialog opened from a head revealed only by keyboard focus keeps the head
- **GIVEN** three parts with items, the heads hidden, no item selected, at 80rem and wider, and a part's head revealed only by keyboard focus (Tab into its first row, then Shift+Tab to "Rename")
- **WHEN** the teacher presses Enter on "Rename", so the modal dialog opens and focus moves into it, and then presses "Cancel", and in a second run Escape
- **THEN** the head stays rendered while the dialog is open, because the part is the part of the last action from the moment the dialog opens
- **AND** in both runs the dialog closes and focus returns to that part's "Rename", which still exists

#### Scenario: web-content-structure/R9-S35 A delete dialog opened from a head revealed only by keyboard focus keeps the head
- **GIVEN** the state of R9-S34 with the focus on the part's "Delete"
- **WHEN** the teacher presses Enter, so the dialog opens, and then activates "Keep part", and in a second run presses Escape
- **THEN** the head stays rendered while the dialog is open and in both runs focus returns to that part's "Delete", which still exists (web-content-structure/R12-S2)

#### Scenario: web-content-structure/R9-S36 A part moved by keyboard from a head revealed only by keyboard focus keeps the head
- **GIVEN** the state of R9-S34 with focus on the part's "Down"
- **WHEN** the teacher presses Enter
- **THEN** the part is the part of the last action from the press, before the request, so the head stays rendered while the request runs and after it, and focus stays on the pressed button (web-content-structure/R11-S8)
- **AND** once focus moves to another part the head stays shown until an action is done in another part (R9-S27)

#### Scenario: web-content-structure/R9-S37 Tab out of a revealed part keeps the focused row where it was
- **GIVEN** three parts with items, the heads hidden, the second part's head revealed only by keyboard focus on its "Add item"
- **WHEN** the teacher presses Tab, so focus enters the third part's first row, which hides the lines of the second part above it, and in a second run presses Shift+Tab back
- **THEN** in both runs the focused control's top edge is within 1 CSS px of where it was before the key, at every frame
- **AND** no part head and no row moves, and the window scroll does not change

#### Scenario: web-content-structure/R9-S38 At the end of the document the compensation is limited by the scroll range
- **GIVEN** the window scrolled to the end of the document with a row of the last part, whose head is hidden, under the pointer, and the head of an earlier part shown; in a second run the window scrolled to 0 and a row under the pointer in a part whose head is hidden
- **WHEN** the teacher clicks the row, so that one part's lines are hidden and its own part's lines are shown
- **THEN** in both runs the row's top edge stays within 1 CSS px of where it was, no part head and no row moves, and the window scroll does not change
- **AND** the row stays in view and keeps its focus, and no error is shown

#### Scenario: web-content-structure/R9-S39 The tree and the rail item follow the width
- **GIVEN** the lesson page at 80rem and wider, in a second run between 64rem and 80rem and in a third run below 64rem
- **WHEN** the page is shown
- **THEN** the tree is in place from 80rem, is a drawer from 64rem (R9-S11) and is absent below it, where the title bar's back button leads to the course (R9-S13)
- **AND** the rail item "Courses" stays current (`aria-current="page"`) in every run

#### Scenario: web-content-structure/R9-S40 A pointer press on a head revealed only by keyboard focus keeps the head
- **GIVEN** three parts with items, the heads hidden, no item selected, at 80rem and wider, and the head of the second part revealed only by keyboard focus (Tab into its first row), in every browser, also where a clicked button takes no focus (Safari)
- **WHEN** the teacher moves the pointer to that head's "Rename" and clicks it, and in further runs clicks its "Delete" and its "Down"
- **THEN** in every run the head stays rendered while the mouse button is down and the click activates the pressed button: "Rename" opens the rename dialog, "Delete" opens the delete dialog and "Down" moves the part
- **AND** no part head and no row moves from the press to the click
- **AND** from then on the head is held as the part of the last action, as in R9-S34 to R9-S36
- **AND** in a further run the head of a part whose items are loading (R9-S19), with no focus or selection in it, has its "Delete" pressed and the items answer with items before the release: the head stays shown while the button is down, "Delete" does not move, and the click opens the delete dialog

#### Scenario: web-content-structure/R9-S41 A pointer press on a keyboard-revealed head lands while another part's head goes at the top of the page
- **GIVEN** three short parts with items at 64rem and wider (1280 CSS px) that fit the viewport, so the page is at the top and cannot scroll, no item selected, the first part renamed through its dialog so that its head is shown as the part of the last action (R9-S26), and the head of the second part revealed only by keyboard focus (Tab into its first row)
- **WHEN** the teacher moves the pointer to the second part's "Rename" and clicks it, and in further runs clicks its "Delete" and its "Down"
- **THEN** in every run the pressed button stays under the pointer while the mouse button is down, no part head or row moves, the window stays at the top, the first part's head stays shown until the click, and the click activates the pressed button: "Rename" opens the rename dialog, "Delete" opens the delete dialog and "Down" moves the part
- **AND** once the click has landed the second part is the part of the last action and the head of the first part is hidden again, as in R9-S27

#### Scenario: web-content-structure/R9-S42 Titles written for another account are not shown
- **GIVEN** teacher B is logged in in a tab whose history entry `/teacher/courses/c1/lessons/l1` holds the link state with the titles "Greetings" and "English B1" written while teacher A was logged in, in a second run link state with those titles and no user id, and the course, lessons and parts requests are held
- **WHEN** teacher B goes Back to that entry, with the tree shown
- **THEN** while held, in both runs, the `h1` reads "Lesson", the tree shows its label "Course" over an empty name line, and neither "Greetings" nor "English B1" is on the page
- **AND** once the requests answer 404 `NOT_FOUND` the page shows the not-found state of R9-S6
- **AND** for teacher A, going Back to the entry A wrote, or reloading it, shows "Greetings" in the `h1` and "English B1" in the tree while held, also after the page has rewritten that entry (R9-S12, a lesson rename)
- **AND** an entry teacher A's page wrote when A opened another lesson from the tree, and one written by an item push below 64rem, still give teacher A the lesson title in the `h1` and "English B1" as the course name (in the tree, below 64rem on the title bar's parent line) while held
- **AND** in a third run the entry is for teacher B's own lesson, holds a part to pick and another course title, and has no user id: once loaded no part is picked from it, and after teacher B renames the lesson the link state the page writes holds teacher B's id and the new title, and neither that course title nor that part

#### Scenario: web-content-structure/R9-S43 The not-found state closes an open item dialog
- **GIVEN** the lesson page at 80rem and wider with an item selected, the parts list alert "The parts could not be loaded." shown (R12-S8), its "Try again" pressed and the parts request held, and the item delete dialog then opened from the editor head; in a second run, the item having unsaved changes, the "Discard changes?" dialog opened instead by pressing another row
- **WHEN** the held parts request answers 404 `NOT_FOUND`
- **THEN** in both runs the dialog closes, the page shows the not-found state of R9-S6 and focus is on its `h1`, never on `<body>`
- **AND** no `DELETE` is sent
- **AND** in the second run, after the dialog has closed, a rail link leaves the page with no dialog, and a reload raises no browser prompt
- **AND** in a third run "Delete item" is confirmed before the parts answer and the `DELETE` held: the 404 closes the dialog likewise, and the `DELETE` then answering 204 changes nothing, with no "Item deleted." announced

#### Scenario: web-content-structure/R9-S44 Item and part answers that arrive after the not-found state change nothing
- **GIVEN** the lesson page at 80rem and wider with the item B selected, the parts list alert "The parts could not be loaded." shown (R12-S8), its "Try again" pressed and the parts request held, "Theory" then picked in a part's picker and the create held, and the parts request then answered 404 `NOT_FOUND`, so the not-found state of R9-S6 is shown with focus on its `h1`
- **WHEN** the teacher moves focus to the link "Go to the course" and the create then answers 201
- **THEN** the not-found state stays, "Item added." is not announced, the address is the same as before the answer, no request is sent and focus stays on that link
- **AND** in a further run below 64rem the late create adds no history entry
- **AND** in further runs the held request is instead the first Save of a draft answered 201, a Save of B answered 200 or 409 `VERSION_CONFLICT`, or a create answered 404 `NOT_FOUND`: no "Item added." or "Changes saved." is announced, the address stays (`?item=new` for the draft), no request is sent (no items list after the 409, no parts list after the 404) and focus stays on that link
- **AND** in further runs it is a move of B answered 200 or 404 `NOT_FOUND`, or answered 200 before the 404 of the parts request with the items list request after it held: no move is announced, focus stays on that link and, in the runs where the move answers after the not-found state shows, `?item` stays and no request is sent
- **AND** in further runs it is, on the part that holds B, the delete answered 204 or 404 `NOT_FOUND`, the rename answered 200 or 404 `NOT_FOUND`, or the move answered 200 or 404 `NOT_FOUND`, or it is the create of a part answered 201, each held when the parts request answers 404: nothing is announced, the address and `?item` stay, no request is sent and focus stays on that link

#### Scenario: web-content-structure/R9-S45 Selecting an item and moving focus move nothing in the outline
- **GIVEN** three parts with items, one part title long enough to wrap, no item selected, the window tall enough for the whole outline, in the UI language `en` and in a second run `ru`, each at 80rem and wider and at 64rem (1024 CSS px)
- **WHEN** the teacher clicks a row of the second part, then a row of the third, then Tabs into the first part, chooses its row with Enter and in a further run with Space, and then Tabs out of the parts
- **THEN** after every step each part head, row, "Add item" and "Add part" has the top edge and height it had at the start (within 1 CSS px)
- **AND** the window scroll does not change

#### Scenario: web-content-structure/R9-S46 A press below a head shown by keyboard focus lands its click
- **GIVEN** three parts with items at 80rem and wider, no item selected, the page at scroll 0, and the head of the second part shown only by keyboard focus on its first row
- **WHEN** the teacher presses the mouse button on a row of the third part and releases it, and in a further run on the "Add item" of the third part
- **THEN** while the button is down no part head or row moves and the pressed control stays under the pointer
- **AND** the click lands: in the first run `?item` names the pressed row, in the further run the item type picker of that part opens

#### Scenario: web-content-structure/R9-S47 A press the page ignores keeps the head of the pressed button
- **GIVEN** three parts with items at 80rem and wider, "Down" pressed on the first part with the position request held, and then the head of the third part shown only by keyboard focus on its first row
- **WHEN** the teacher clicks that head's "Rename" with the mouse, in a browser that gives a clicked button focus
- **THEN** no dialog opens and no request is sent, the head stays shown and focus is on the pressed "Rename", not on the page body
- **AND** a head whose own button has focus stays shown, with or without a focus ring; once focus leaves it the head is hidden, since the ignored press marked no part as the last action
- **AND** in a browser where a clicked button takes no focus (Safari) the click leaves focus on no control and the head is hidden, and no part head or row moves and the window scroll does not change

#### Scenario: web-content-structure/R9-S48 A press that brings no click holds nothing
- **GIVEN** three parts with items at 80rem and wider, no item selected, and the head of the second part shown only by keyboard focus on its first row
- **WHEN** on a row of the third part, one per run, the teacher presses and releases the right button or the middle button; presses the primary button, moves the pointer away and releases it outside the row, or outside the window; or presses and the browser cancels the press or opens the context menu (Ctrl+click on macOS, a touch long press)
- **THEN** in the right and middle button runs the press holds nothing: also while the button is down, no head is shown where the press takes focus off the second part's row (Chromium focuses the pressed row with no ring, Safari drops focus), and the second part's head alone is shown where the browser leaves focus on that row
- **AND** in the other runs, within 1 second of the release, cancel or menu and with no further click or key, no head is shown where focus has left the second part's row (a mouse press in Chromium and Safari), and the second part's head alone is shown where focus is still on that row (a cancel or menu that moved no focus)
- **AND** in every run no item is chosen, no dialog opens, no request is sent and no part head or row moves

#### Scenario: web-content-structure/R9-S49 Choosing a row below a discarded draft row keeps it in place
- **GIVEN** three parts with items at 80rem and wider, an untouched "Gap fill" draft open as the last row of the first part, and the outline scrolled so that a row of the third part is under the pointer, with room to scroll up and down
- **WHEN** the teacher clicks that row, and in further runs focuses it by Tab and presses Enter or Space
- **THEN** in every run no dialog opens, the draft and its row go, the chosen row is selected and keeps focus, and its top edge stays within 1 CSS px of where it was, at every frame
- **AND** in further runs with the window at scroll 0, and at the end of the document, the window scroll is adjusted as far as the document allows, the row moves by the remaining shortfall at most, stays in view and keeps its focus, and no error is shown

#### Scenario: web-content-structure/R9-S50 Part actions are reachable by touch and by keyboard from 64rem
- **GIVEN** three parts with items, the heads hidden, no item selected, on a touch screen at 80rem and wider and in a second run at 64rem (1024 CSS px), and in a third run with a keyboard only
- **WHEN** on touch the teacher taps a row of the second part and then that head's "Rename", closes the dialog and taps "Delete"; by keyboard Tabs into the first row of the third part, presses Shift+Tab up to "Rename" and presses Enter
- **THEN** on touch the tap on the row shows that head's actions, and each tap on an action opens that part's dialog
- **AND** by keyboard Shift+Tab reaches "Hide from students", "Down" unless disabled, "Up" and "Rename" in turn, Enter opens the rename dialog, and focus returns to "Rename" when it closes

### Requirement: R10 Create a part

"Add part" SHALL open a dialog with one Title field. The dialog SHALL send what was typed to `POST /api/teacher/courses/{courseId}/lessons/{lessonId}/parts` and show the backend's field codes under Title, a 409 `PART_LIMIT_REACHED` as a banner in the dialog, and any other failure as the generic banner. A created part SHALL appear last, and the dialog SHALL be locked while the request runs.

#### Scenario: web-content-structure/R10-S1 The create dialog starts empty
- **GIVEN** the lesson page with three parts
- **WHEN** the teacher presses "Add part"
- **THEN** a dialog titled "Add a part" opens with the empty field "Title" focused and the buttons "Cancel" (secondary) and "Create part" (primary), and no request is sent

#### Scenario: web-content-structure/R10-S2 A part is created and appears last
- **GIVEN** the create dialog is open and the backend answers the create request with 201 and the part at position 4
- **WHEN** the teacher types "Homework" and presses "Create part"
- **THEN** the request body is `{"title": "Homework"}`, the dialog closes, the part "Homework" is last with the actions "Rename", "Up", "Down", "Delete" and "Hide from students", and the status "Part “Homework” added." is shown above the list with `role="status"`
- **AND** focus is on "Add part"

#### Scenario: web-content-structure/R10-S3 The first part replaces the empty state
- **GIVEN** the lesson has no parts, and the create request is answered with 201
- **WHEN** the teacher creates the part "Vocabulary"
- **THEN** the empty text is gone, the list shows the one part, "Add part" stays after it with focus, and the tree shows the part under the current lesson in place of "No parts yet."

#### Scenario: web-content-structure/R10-S4 Title errors are shown by the backend's codes under Title
- **GIVEN** the backend answers 400 with the field code `REQUIRED` for an empty title, in a second run `TOO_LONG`, in a third run `INVALID_FORMAT`
- **WHEN** the teacher presses "Create part" with an empty title, with a title the backend calls too long and with "!!!"
- **THEN** in every run the dialog stays open, the translated message is shown under Title, Title has `aria-invalid="true"` and `aria-describedby` pointing at the message, and focus is on Title
- **AND** no part is added and no client-side rule rejected the title before the request

#### Scenario: web-content-structure/R10-S5 The part limit is shown as a banner
- **GIVEN** the lesson holds 20 parts and the backend answers the create request with 409 `PART_LIMIT_REACHED` and no field errors
- **WHEN** the teacher presses "Create part" with a valid title
- **THEN** the dialog stays open and shows the danger banner "You have reached the part limit." with `role="alert"`, no message is shown under Title, and the button stays enabled

#### Scenario: web-content-structure/R10-S6 Another failure shows the generic banner
- **GIVEN** the backend answers the create request with status 500
- **WHEN** the teacher presses "Create part"
- **THEN** the dialog stays open with the translated generic error banner, the typed title is kept and the list is unchanged

#### Scenario: web-content-structure/R10-S7 The dialog is locked while the request runs
- **GIVEN** the create request is held
- **WHEN** the teacher presses "Create part"
- **THEN** the button is disabled, reads "Creating…", has `aria-busy="true"` and keeps its width, "Cancel" and the close control are disabled, Title is read-only and Escape does nothing

#### Scenario: web-content-structure/R10-S8 Cancel and Escape close the dialog without a request
- **GIVEN** the create dialog is open with a typed title
- **WHEN** the teacher presses "Cancel", and in a second run presses Escape
- **THEN** in both runs the dialog closes, no request is sent, the list is unchanged, and focus is on "Add part"

#### Scenario: web-content-structure/R10-S9 A lesson that is gone when a part is created
- **GIVEN** the backend answers the create request with 404 `NOT_FOUND`
- **WHEN** the teacher presses "Create part"
- **THEN** the dialog closes, the page shows the lesson not-found state of R9-S6, and focus is on its `h1`

#### Scenario: web-content-structure/R10-S10 "Add part" is offered only once the parts have loaded
- **GIVEN** the parts request is held, in a second run it fails
- **WHEN** the teacher opens the lesson page
- **THEN** in both runs there is no "Add part" button, and after a successful retry it appears

#### Scenario: web-content-structure/R10-S11 The create dialog in Russian and on a phone
- **GIVEN** the UI language is `ru` in one run and `en` in another, at 360 CSS px, with a field error and a limit banner shown
- **WHEN** the teacher opens the create dialog
- **THEN** in Russian it reads «Новая часть», «Название», «Отмена», «Создать часть», «Создание…», the status «Часть «…» добавлена.» and the limit banner «Достигнут предел числа частей.»
- **AND** in both languages the dialog fits the screen and scrolls inside itself when taller than the viewport, the buttons are stacked with "Cancel" above the primary, and no text is truncated
- **AND** Tab does not leave the open dialog, the order is Title, "Cancel", "Create part", and the close control is not the first focus

### Requirement: R11 Rename and move a part

"Rename" SHALL open a dialog holding the current title and send `PATCH` on the part. "Up" and "Down" SHALL move a part one position from its index in the shown list (`PATCH` on `/position`), then reload the list, keeping the rows. Until the reload answers, after a move every other part action and "Add part" SHALL be ignored, after a delete "Up" and "Down". "Up" SHALL be disabled on the first part, "Down" on the last. Focus SHALL never fall to `<body>` nor leave an element the person moved it to.

#### Scenario: web-content-structure/R11-S1 The rename dialog starts with the current title
- **GIVEN** the list holds the part "Dialogues"
- **WHEN** the teacher presses "Rename" of "Dialogues"
- **THEN** a dialog titled "Rename part" opens with the field "Title" holding "Dialogues", focused, and the buttons "Cancel" and "Rename", and no request is sent

#### Scenario: web-content-structure/R11-S2 A renamed part changes in place
- **GIVEN** the rename dialog of "Dialogues" is open and the backend answers with 200
- **WHEN** the teacher changes the title to "Dialogues and roleplay" and presses "Rename"
- **THEN** the request is `PATCH` with the body `{"title": "Dialogues and roleplay"}`, the dialog closes, the row shows the new title at the same position, the tree shows it too, and the status "Part renamed to “Dialogues and roleplay”." is shown
- **AND** focus is on the "Rename" button of that part

#### Scenario: web-content-structure/R11-S3 Cancel and Escape close the rename dialog without a request
- **GIVEN** the rename dialog is open with a changed title
- **WHEN** the teacher presses "Cancel", and in a second run presses Escape
- **THEN** in both runs the dialog closes, no request is sent, the title is unchanged, and focus is on the "Rename" button of that part

#### Scenario: web-content-structure/R11-S4 Rename errors and the busy state follow the create dialog
- **GIVEN** the backend answers the rename request with the field code `REQUIRED`, in a second run with status 500, and in a third run the request is held
- **WHEN** the teacher presses "Rename"
- **THEN** in the first run the message is shown under Title with focus on Title; in the second run the generic banner is shown; in both runs the dialog stays open
- **AND** in the third run the button reads "Renaming…", the dialog is locked as in R10-S7

#### Scenario: web-content-structure/R11-S5 A part that no longer exists
- **GIVEN** the backend answers the rename request with 404 `NOT_FOUND`
- **WHEN** the teacher presses "Rename"
- **THEN** the dialog closes, the message "This part no longer exists. The list has been updated." is shown above the list as an alert, and the list is requested again and no longer holds the part
- **AND** focus is on the head of the next part, else the previous part's head, else "Add part"
- **AND** when the open item of that part has unsaved changes, the item keeps the focus and text rules of web-content-items/R1-S42 instead

#### Scenario: web-content-structure/R11-S6 The first part cannot move up and the last cannot move down
- **GIVEN** a lesson with three parts, in a second run with one part
- **WHEN** the teacher opens the lesson page
- **THEN** with three parts the first part's "Up" and the last part's "Down" are disabled and the other move buttons are enabled
- **AND** with one part both "Up" and "Down" are disabled
- **AND** a disabled button is skipped by Tab and shown at reduced opacity

#### Scenario: web-content-structure/R11-S7 A part moves down by one position
- **GIVEN** the list holds "Vocabulary" (1), "Dialogues" (2) and "Quiz" (3), and the backend answers the position request with 200
- **WHEN** the teacher presses "Down" on "Dialogues"
- **THEN** the request body is `{"position": 3}`, the list is requested again and shows "Vocabulary", "Quiz", "Dialogues", and the tree shows the same order
- **AND** the status "“Dialogues” moved to position 3 of 3." is shown above the list with `role="status"`
- **AND** focus is on the "Up" button of the moved part, because its "Down" is now disabled

#### Scenario: web-content-structure/R11-S8 A part moves up and focus stays on the enabled button
- **GIVEN** the list holds "Vocabulary" (1), "Dialogues" (2), "Quiz" (3) and "Review" (4)
- **WHEN** the teacher presses "Up" on "Quiz"
- **THEN** the request body is `{"position": 2}`, the list shows "Vocabulary", "Quiz", "Dialogues", "Review" and the status "“Quiz” moved to position 2 of 4." is shown
- **AND** focus is on the "Up" button of "Quiz", the pressed button, which is still enabled

#### Scenario: web-content-structure/R11-S9 A part moved to the first position moves focus to "Down"
- **GIVEN** the list holds "Vocabulary" (1) and "Dialogues" (2)
- **WHEN** the teacher presses "Up" on "Dialogues"
- **THEN** the request body is `{"position": 1}`, "Dialogues" is first and its "Up" button is now disabled
- **AND** the status "“Dialogues” moved to position 1 of 2." is shown, and focus is on that part's "Down" button, not on `<body>`

#### Scenario: web-content-structure/R11-S10 Repeated presses while a move runs are ignored
- **GIVEN** the position request is held
- **WHEN** the teacher presses "Down" on a part and then presses it or any other move button again, and activates "Rename" or "Delete" of any part and "Add part"
- **THEN** only one position request is sent, and the buttons are not disabled while the request runs
- **AND** no dialog opens and no other request is sent, until the list reload that follows the position answer answers, whether it succeeds or fails
- **AND** after the reload answers the list and the status are updated once, focus is set as R11-S7 to R11-S9 say (or stays where the teacher moved it, R11-S15), and the actions work again

#### Scenario: web-content-structure/R11-S11 A failed move shows an alert and reloads the list
- **GIVEN** the backend answers the position request with status 500, and in a second run with 404 `NOT_FOUND`
- **WHEN** the teacher presses "Down" on a part
- **THEN** in the first run the translated generic error is shown above the list as an alert, the list is requested again, and focus stays on the pressed button
- **AND** in the second run the message "This part no longer exists. The list has been updated." is shown as an alert, the reloaded list no longer holds the part, and focus is on the head of the next part, else the previous part's head, else "Add part"
- **AND** when the reloaded list request answers 404 (the lesson was deleted meanwhile) the page shows the lesson not-found state of R9-S6 with focus on its `h1`

#### Scenario: web-content-structure/R11-S12 A failed reload after a move keeps the rows and focus
- **GIVEN** the move request is answered with success and the following list request fails with status 500
- **WHEN** the teacher presses "Down" on "Dialogues"
- **THEN** the rows that were on screen stay in place, the list is not replaced by "Loading…", and an alert "The parts could not be loaded." with a "Try again" button is shown above the list
- **AND** focus is on the pressed part's "Down" button, or on its "Up" button when "Down" is disabled, and pressing "Try again" loads the list and replaces the rows

#### Scenario: web-content-structure/R11-S13 The rename and move controls in Russian, on phones and by keyboard
- **GIVEN** the UI language is `ru`, in a second run `en`, at 360 CSS px and at 80rem and wider, with a long Cyrillic title
- **WHEN** the teacher opens the rename dialog, moves a part, and tabs through a part head
- **THEN** in Russian the dialog reads «Переименовать часть», «Название», «Отмена», «Переименовать», «Переименование…», the statuses read «Часть переименована: «…».» and «Часть «…» перемещена на позицию 2 из 3.», and the gone message reads «Этой части больше нет. Список обновлён.»
- **AND** at 360 px the dialog fits the screen with stacked buttons, the four Russian words wrap to a second line rather than overflow and no text is truncated
- **AND** Tab reaches "Delete", "Rename", "Up" and "Down" in that order inside each head (the visual order), the name heading is not a tab stop, and after Escape in the rename dialog focus returns to that part's "Rename" button

#### Scenario: web-content-structure/R11-S14 The move target comes from the shown list, not from the stored position
- **GIVEN** the list holds "Vocabulary" (1), "Dialogues" (2) and "Quiz" (3), the delete of "Dialogues" is answered with 204, and the list reload after it is held
- **WHEN** the teacher deletes "Dialogues" and, while the reload is held, presses "Up" on "Quiz", which took its place
- **THEN** the press is ignored, no position request is sent and no status is shown for it
- **AND** in a second run where the reload fails with status 500 and the rows stay, pressing "Up" on "Quiz" sends the body `{"position": 1}`, computed from its index in the shown list (2) minus one, and not from its stored position (3)
- **AND** the alert offers "Try again", which reloads the list

#### Scenario: web-content-structure/R11-S15 Focus stays where the person moved it while a part leaves or moves
- **GIVEN** the parts "Vocabulary", "Dialogues" and "Quiz" with items at 80rem and wider, no unsaved changes, and "Down" pressed on "Dialogues" with the position request held; while it is held the teacher chooses a row of "Quiz" by its press, so focus is on that row
- **WHEN** the position request answers 200, and in a second run 404 `NOT_FOUND`, the reloaded list no longer holding "Dialogues"
- **THEN** in both runs focus stays on the chosen row and `?item` names it; the rows, the status of R11-S7 or the message of R11-S11 and the list request are as those scenarios say
- **AND** in a third run the "Add item" create in "Dialogues" is held, the same row is chosen, and the create answers 404 with the part gone from the list (web-content-items/R2-S27): the part leaves with its message and focus stays on the row
- **AND** in a fourth run the position request answers 200 and the list request that follows is held; the row is chosen only then, and the list then answers 200: focus stays on the row
- **AND** in a fifth run "Down" is pressed on "Vocabulary" with the position request held, and focus is moved to "Up" of "Dialogues", which the new order disables: after the answer focus is on the pressed "Down" of "Vocabulary", as R11-S7 to R11-S9 say
- **AND** "the person moved" means that focus is on an element that is still in the page and not disabled, is not the pressed button and is neither `<body>` nor `main`; in every other case focus goes where R11-S7 to R11-S9, R11-S11 and R11-S12 say

### Requirement: R12 Delete a part

"Delete" SHALL open a confirmation dialog with the safe choice first and send `DELETE` on the part only on confirmation. After the delete the part SHALL leave the list and the tree at once and focus SHALL move on to a named control, never `<body>`. While the list's load alert shows, the outline SHALL show no empty text; its "Try again" SHALL send nothing during an item-guarded request (web-content-items/R2-S26) or the list read after an items 404, and SHALL NOT take focus the person moved.

#### Scenario: web-content-structure/R12-S1 The delete dialog asks first and puts the safe choice first
- **GIVEN** the list holds "Quiz"
- **WHEN** the teacher presses the "Delete" button of "Quiz"
- **THEN** a dialog titled "Delete “Quiz”?" opens with the text "The part and everything in it are deleted. This cannot be undone." and the buttons "Keep part" (secondary) and then "Delete part" (danger), and focus is on "Keep part"
- **AND** no `DELETE` is sent, and on a screen below 64rem the buttons are stacked with "Keep part" first

#### Scenario: web-content-structure/R12-S2 Keeping the part closes the dialog without a request
- **GIVEN** the delete dialog is open
- **WHEN** the teacher presses "Keep part", and in a second run presses Escape
- **THEN** in both runs the dialog closes, no `DELETE` is sent, the list is unchanged, and focus is on the "Delete" button of that part

#### Scenario: web-content-structure/R12-S3 A deleted part is removed and focus moves to the next part's head
- **GIVEN** the list holds "Vocabulary" (1), "Dialogues" (2) and "Quiz" (3), and the backend answers the delete request with 204
- **WHEN** the teacher deletes "Dialogues"
- **THEN** the delete request is `DELETE /api/teacher/courses/c1/lessons/l1/parts/{id}`, the dialog closes, the part is removed at once from the list and the tree, "Vocabulary" (1) and "Quiz" (2) are shown with the status "Part “Dialogues” deleted.", and the list is then requested again and shows the same parts
- **AND** focus is on the name heading of "Quiz", the part that took its place

#### Scenario: web-content-structure/R12-S4 Deleting the last part moves focus to the previous part's head
- **GIVEN** the list holds "Vocabulary" (1) and "Quiz" (2)
- **WHEN** the teacher deletes "Quiz"
- **THEN** "Quiz" is removed and focus is on the name heading of "Vocabulary"

#### Scenario: web-content-structure/R12-S5 Deleting the only part moves focus to "Add part"
- **GIVEN** the list holds only "Vocabulary"
- **WHEN** the teacher deletes it
- **THEN** the empty text of R9-S4 is shown, the tree shows "No parts yet." and focus is on "Add part"

#### Scenario: web-content-structure/R12-S6 The delete dialog is locked while the request runs and failures stay in it
- **GIVEN** the delete request is held, and in a second run it fails with status 500
- **WHEN** the teacher presses "Delete part"
- **THEN** while held, "Delete part" is disabled, reads "Deleting…", has `aria-busy="true"` and keeps its width, "Keep part" and the close control are disabled and Escape does nothing
- **AND** in the second run the generic error banner is shown in the dialog, the dialog stays open, the list is unchanged and no status is shown above the list

#### Scenario: web-content-structure/R12-S7 A part that is already gone
- **GIVEN** the backend answers the delete request with status 404 and code `NOT_FOUND`
- **WHEN** the teacher confirms the deletion
- **THEN** the dialog closes, the part is gone from the list after it is requested again, and the message "This part no longer exists. The list has been updated." is shown above the list as an alert
- **AND** focus is on the name heading of the next part, else the previous part's, else "Add part"
- **AND** when the reloaded list request answers 404 the page shows the lesson not-found state of R9-S6 with focus on its `h1`

#### Scenario: web-content-structure/R12-S8 A failed reload after a delete keeps the rows and focus
- **GIVEN** the list holds "Vocabulary" (1), "Dialogues" (2) and "Quiz" (3), the delete request is answered with 204, and the following list request fails with status 500
- **WHEN** the teacher deletes "Dialogues"
- **THEN** the part is already removed and the remaining rows stay, the status "Part “Dialogues” deleted." is shown at once and is replaced by the alert "The parts could not be loaded." with a "Try again" button when the reload fails, and the list is not replaced by "Loading…"
- **AND** focus is on the name heading of "Quiz", chosen on the local list, and never on `<body>`, and pressing "Try again" loads the list and replaces the rows

#### Scenario: web-content-structure/R12-S9 The delete dialog in Russian, on phones and by keyboard
- **GIVEN** the UI language is `ru`, in a second run `en`, at 360 CSS px, with a long Cyrillic part title
- **WHEN** the teacher opens the delete dialog
- **THEN** in Russian it reads «Удалить «…»?», «Часть и всё её содержимое будут удалены. Это действие нельзя отменить.», «Оставить часть», «Удалить часть», «Удаление…» and the status «Часть «…» удалена.»
- **AND** in both languages the dialog fits the screen, scrolls inside itself when taller than the viewport, the title is not truncated, and the buttons are stacked with "Keep part" above "Delete part"
- **AND** Tab does not leave the open dialog, the order is "Keep part" then "Delete part", and Escape closes it as R12-S2 says

#### Scenario: web-content-structure/R12-S10 No empty text under the load alert
- **GIVEN** the list holds only "Vocabulary", the delete request is answered with 204 and the following list request fails with status 500
- **WHEN** the teacher deletes "Vocabulary"
- **THEN** the alert "The parts could not be loaded." with "Try again" is shown, and the outline does not show the text "No parts yet. Use the button below to add the first one." (Russian «Частей пока нет. Добавьте первую часть кнопкой ниже.»)
- **AND** "Add part" is shown with focus on it, as in R12-S5, and the tree keeps its row "No parts yet."
- **AND** once "Try again" has loaded an empty list, the alert is gone and the text is shown

#### Scenario: web-content-structure/R12-S11 "Try again" of the parts list waits for a running item request or list read
- **GIVEN** the list alert "The parts could not be loaded." with "Try again" shown (R12-S8), and the create of an item in the part "Vocabulary" held
- **WHEN** the teacher presses "Try again"
- **THEN** no parts request is sent by the press, the button is neither `disabled` nor `aria-disabled`, and focus stays on it
- **AND** when "Vocabulary" was deleted elsewhere and the create then answers 404 `NOT_FOUND`, the page reloads the list itself as web-content-items/R2-S27 says, "Vocabulary" leaves with its message, and no generic error banner is shown
- **AND** in a second run the create answers 201, and a press of "Try again" after it sends the parts request
- **AND** in a third run no create runs: the first items request of "Vocabulary" is held since the page opened, the alert comes from the delete of another part whose list reload failed, the held items request then answers 404 because "Vocabulary" was deleted elsewhere, and the parts request that follows is held: a press of the list's "Try again" sends no second parts request, and when the held one answers, "Vocabulary" leaves with its message, and focus, still on that "Try again" when the alert goes, moves to "Add part", never to `<body>`
- **AND** in a fourth run, like the third, the list that answers still holds "Vocabulary": the alert is gone, "Vocabulary" stays, and focus moves from "Try again" to "Add part"

#### Scenario: web-content-structure/R12-S12 Focus after a successful "Try again" of the parts list
- **GIVEN** the list alert with "Try again" shown (R12-S8), "Try again" pressed with focus on it, and the parts request held
- **WHEN** the request answers with the list, and in a second run the teacher first moves focus to a row of an item
- **THEN** in both runs the alert is gone and the rows are replaced; in the first run focus is on "Add part", never on `<body>`, and in the second run it stays on the row
- **AND** in a third run the teacher moves focus to a row of a part that the answered list no longer holds: the row leaves and focus moves to "Add part"
- **AND** in a fourth run "Try again" is the one of a part whose items list failed after a move (web-content-items/R3-S12), and the teacher moves focus to a row that the retried items list no longer holds: the row leaves and focus moves to that part's "Add item"
- **AND** in a fifth run "Try again" is the one of the failed page load (R9-S5, first run), and the teacher moves focus to the tree's "Try again" of the current lesson: that button leaves with the answer and focus moves to "Add part"

### Requirement: R13 The delete dialogs show the affected students

The lesson, part and item delete dialogs (R7, R12, web-content-items R3) SHALL read the affected-student count (content-delete-impact R1, R2) when they open and show it in one line after the body text, looking like it: "Counting students…" while it loads, for n ≥ 1 a sentence that those students lose access and the answers in the content are deleted, nothing for n = 0, and a failure line when the read fails. The count never disables Delete. The line SHALL be a polite status region.

#### Scenario: web-content-structure/R13-S1 While the count loads the dialog says so and Delete stays enabled
- **GIVEN** every count request held; the course c1 lists the lesson "Past simple", in a second run the lesson l1 holds the part "Quiz", and in a third run the item "Theory" of the part "Greetings" (item 1 of 2) is selected
- **WHEN** the teacher presses "Delete" of "Past simple", in the second run "Delete" of "Quiz", and in the third run the editor head's "Delete"
- **THEN** exactly one count request is sent as the dialog opens, `GET /api/teacher/courses/c1/lessons/{lessonId}/delete-impact`, `GET /api/teacher/courses/c1/lessons/l1/parts/{partId}/delete-impact` and `GET /api/teacher/courses/c1/lessons/l1/parts/{partId}/items/{itemId}/delete-impact` respectively, and no `DELETE` is sent
- **AND** the line "Counting students…" is shown as its own paragraph after the body text (in the item dialog after the position line and the body text), before the buttons, with the look of the body text, which is in the normal text colour and not muted (web-client R50-S2), no icon and no banner
- **AND** "Delete lesson", "Delete part" and "Delete item" are enabled and not busy, focus is on "Keep lesson", "Keep part" and "Keep item", and the danger button is the only element of the dialog in a danger colour

#### Scenario: web-content-structure/R13-S2 The count is shown in the line
- **GIVEN** the count request answered 200 `{"affectedStudents": 3}`, UI language `en`
- **WHEN** the teacher opens the lesson, the part and the item delete dialog, one per run
- **THEN** the line reads "3 students lose access to this lesson, and the answers in it are deleted.", "3 students lose access to this part, and the answers in it are deleted." and "3 students lose access to this item, and the answers to it are deleted." respectively, in the place of "Counting students…", with the number and the noun joined by U+00A0
- **AND** the title, the body text, the position line and the buttons are those of R7-S6, R12-S1 and web-content-items/R3-S14, the delete button is enabled, and focus stays on the safe button when the answer arrives
- **AND** in each dialog, at 1280 and at 360 CSS px, the buttons are where they were while "Counting students…" was shown

#### Scenario: web-content-structure/R13-S3 One student and several students in English
- **GIVEN** UI language `en` and the count answered 200 with 1, in a second run with 2
- **WHEN** the teacher opens the lesson, the part and the item delete dialog
- **THEN** with 1 the lines read "1 student loses access to this lesson, and the answers in it are deleted.", "1 student loses access to this part, and the answers in it are deleted." and "1 student loses access to this item, and the answers to it are deleted."
- **AND** with 2 they read "2 students lose access to this lesson, and the answers in it are deleted.", "2 students lose access to this part, and the answers in it are deleted." and "2 students lose access to this item, and the answers to it are deleted."

#### Scenario: web-content-structure/R13-S4 The Russian plural forms
- **GIVEN** UI language `ru` and the count answered 200 with 1, 2, 3, 4, 5, 11, 12, 14, 21 and 22, one per run
- **WHEN** the teacher opens the lesson, the part and the item delete dialog
- **THEN** for 1 and 21 the lesson line reads «1 ученик потеряет доступ к уроку, а ответы в нём будут удалены.» (with 21 for 21); for 2, 3, 4 and 22 «2 ученика потеряют доступ к уроку, а ответы в нём будут удалены.» (with the count's number); for 5, 11, 12 and 14 «5 учеников потеряют доступ к уроку, а ответы в нём будут удалены.» (with the count's number)
- **AND** the part line takes the same forms ending «… доступ к части, а ответы в ней будут удалены.» and the item line «… доступ к элементу, а ответы на него будут удалены.», for example «22 ученика потеряют доступ к элементу, а ответы на него будут удалены.»
- **AND** the number and the noun are joined by U+00A0, the loading line reads «Подсчёт учеников…», the failure line reads «Не удалось подсчитать учеников, которые это видят.», and no text in the dialog is English

#### Scenario: web-content-structure/R13-S5 No affected student, no line
- **GIVEN** the count request answered 200 `{"affectedStudents": 0}`
- **WHEN** the teacher opens the lesson, the part and the item delete dialog, one per run
- **THEN** once the answer arrives no count line is shown: the dialog's paragraphs are exactly those of R7-S6, R12-S1 and web-content-items/R3-S14, with no empty paragraph; the height of the count sentence stays blank above the buttons, so at 1280 and at 360 CSS px, in English and Russian, the buttons are where they were while "Counting students…" was shown
- **AND** the delete button is enabled and focus stays on the safe button

#### Scenario: web-content-structure/R13-S6 A failed count says so and does not block the delete
- **GIVEN** the count request answered 500, in a second run 403, in a third run a network failure, and in a fourth run 200 with a body whose `affectedStudents` is not a non-negative integer (`{}`, `{"affectedStudents": -1}`, `{"affectedStudents": "3"}`, `{"affectedStudents": 1.5}`)
- **WHEN** the teacher opens the lesson, the part and the item delete dialog
- **THEN** the line reads "Could not count the students who see this." in the place of "Counting students…", with the same look, no icon, no banner, no danger colour and no `role="alert"`, and no second count request is sent while the dialog stays open
- **AND** the delete button is enabled, focus stays on the safe button, and confirming sends one `DELETE` and runs the delete as R7-S8, R12-S3 and web-content-items/R3-S17 say
- **AND** at 1280 and at 360 CSS px the buttons are where they were while "Counting students…" was shown

#### Scenario: web-content-structure/R13-S7 The line is announced once in a polite status region
- **GIVEN** the count request held
- **WHEN** the teacher opens the lesson, the part and the item delete dialog, and the count then answers 200 with 3, in a second run 500, and in a third run 0
- **THEN** from the first frame the dialog holds exactly one element with `role="status"`, it holds the text "Counting students…", it is the same element until the dialog closes, it has no `aria-live="assertive"`, and the dialog has no element with `role="alert"` before a delete fails
- **AND** after the answer the region's text is set once, to the count sentence in the first run and to the failure line in the second, and is not cleared or set again while the dialog stays open; in the third run the region stays with no text and no paragraph
- **AND** the dialog has no `aria-describedby`, its accessible name is its title, and focus does not move when the answer arrives

#### Scenario: web-content-structure/R13-S8 The line fits a phone in both languages
- **GIVEN** UI language `ru`, in a second run `en`, at 360 CSS px, a long Cyrillic lesson, part and item title, and the count answered 200 with 3, in a further run 500
- **WHEN** the teacher opens the lesson delete dialog on the course page, the part delete dialog on the lesson page and the item delete dialog from the phone editor view
- **THEN** the count line and the failure line wrap and are never truncated, the page has no horizontal scroll, the dialog fits the screen and scrolls inside itself when it is taller than the viewport, and the buttons are stacked with the safe choice above the danger button, as R8-S2, R12-S9 and web-content-items/R3-S14 say

#### Scenario: web-content-structure/R13-S9 Keyboard and focus do not change
- **GIVEN** the count request held, in a second run answered 200 with 3
- **WHEN** the teacher opens each delete dialog with Enter on its "Delete" button, presses Tab through the dialog, and presses Escape
- **THEN** focus is on the safe button when the dialog opens and stays there when the answer arrives, the line takes no focus, the Tab order inside the dialog is the one of R8-S3, R12-S9 and web-content-items/R3-S14, and Tab does not leave the dialog
- **AND** Escape closes the idle dialog while the count still loads, no `DELETE` is sent, and focus returns to the "Delete" button that opened it, as R7-S7, R12-S2 and web-content-items/R3-S16 say

### Requirement: R14 Timing of the count read

The count SHALL be read on every open of a delete dialog and never cached, and the read SHALL be aborted when the dialog closes; an answer SHALL show only in the open that asked for it. Once Delete is pressed, the count's answer SHALL be held while the delete runs: dropped when the dialog closes, released whenever the confirm's run ends with the dialog still open (a failed delete is one case), so the line never stays on "Counting students…". Two gone flows SHALL never run for one dialog.

#### Scenario: web-content-structure/R14-S1 Delete pressed while the count loads, and the delete succeeds
- **GIVEN** the count request held and the delete answered 204
- **WHEN** in each of the three delete dialogs the teacher presses the delete button while "Counting students…" is shown, and the count then answers 200 with 3 after the delete; in a second run the count answers 404 `NOT_FOUND` after the delete; in a third run the count answers 404 while the delete is still held, and the delete then answers 204
- **THEN** one `DELETE` is sent, the line keeps "Counting students…" while the delete runs, and the delete's success runs as R7-S8, R12-S3 and web-content-items/R3-S17 say (the dialog closes, the row or part is removed, the status "Lesson “…” deleted.", "Part “…” deleted." or "Item deleted." is given)
- **AND** in every run the count's answer is shown nowhere and runs no gone path: the messages "This lesson no longer exists. The list has been updated.", "This part no longer exists. The list has been updated." and "This item no longer exists. The list has been updated." are not shown, and focus is where R7-S8, R12-S3 and web-content-items/R3-S17 put it

#### Scenario: web-content-structure/R14-S2 Delete pressed while the count loads, and the delete fails
- **GIVEN** the count request held and the delete answered 500
- **WHEN** in each of the three delete dialogs the teacher presses the delete button while "Counting students…" is shown, the count answers 200 with 3 while the delete runs, and then the delete answers 500; in a second run the count answers 500 while the delete runs; in a third run the count answers 200 with 3 only after the delete has failed
- **THEN** while the delete runs the line still reads "Counting students…"
- **AND** after the delete's 500 the dialog stays open with the error banner of R7-S9, R12-S6 and web-content-items/R3-S20, and the line reads the count sentence of R13-S2 in the first and third runs and "Could not count the students who see this." in the second, in the order body text, line, buttons, banner
- **AND** the delete button is enabled again, focus is on "Keep lesson" and "Keep part" as today and on "Delete item" (web-content-items/R3-S20) and does not move when the answer is applied, and confirming again sends a second `DELETE` and no second count request

#### Scenario: web-content-structure/R14-S3 A count 404 held during a failed delete runs the gone path once
- **GIVEN** the count request held and the delete answered 500
- **WHEN** in each of the three delete dialogs the teacher presses the delete button, the count answers 404 `NOT_FOUND` while the delete runs, and then the delete answers 500
- **THEN** after the delete's 500 the held 404 runs that dialog's gone path of R15 once: the dialog closes, its gone message is shown once, and focus moves as R15 says
- **AND** no error banner is left on the page and only one `DELETE` was sent

#### Scenario: web-content-structure/R14-S4 A delete answered 404 runs one gone flow
- **GIVEN** the count request held and the delete answered 404 `NOT_FOUND`
- **WHEN** in each of the three delete dialogs the teacher presses the delete button, the delete answers 404 and the count then answers 404; in a second run the count answers 404 while the delete is held and the delete then answers 404
- **THEN** in both runs the delete's own gone path runs once, as R7-S10, R12-S7 and web-content-items/R3-S21 say: the gone message is shown once and the lesson list, the part list or the part's items are requested again once
- **AND** the count's 404 runs nothing

#### Scenario: web-content-structure/R14-S5 A count that answers after the dialog closed is dropped
- **GIVEN** the count request held
- **WHEN** the teacher opens each of the three delete dialogs and closes it with the safe button, in a second run with Escape and in a third run with the close button, and the count then answers 200 with 3; in a fourth run it answers 404 `NOT_FOUND`
- **THEN** the count request is aborted when the dialog closes, and the dialog closes as R7-S7, R12-S2, web-content-items/R3-S15 and R3-S16 say, with no `DELETE`
- **AND** the late answer changes nothing: no dialog, line, alert or gone message appears, the list is not requested again, and focus stays on the "Delete" button that opened the dialog

#### Scenario: web-content-structure/R14-S6 A stale answer never shows in another dialog
- **GIVEN** every count request held, the course lists "Greetings" and "Past simple", in a second run the lesson holds the parts "Vocabulary" and "Quiz", and in a third run the part "Vocabulary" holds the items "Theory" and "Words"
- **WHEN** the teacher opens the delete dialog of the first one ("Greetings", "Vocabulary", "Theory"), closes it with the safe button, opens the delete dialog of the second one ("Past simple", "Quiz", "Words", after selecting it), and then the first count answers 200 with 3 (in a further run 404 `NOT_FOUND`) and the second count answers 200 with 1
- **THEN** two count requests were sent, one per open, each to its own content's endpoint, and the second dialog reads "Counting students…" until its own answer and then "1 student loses access to this lesson, and the answers in it are deleted." (the part and item sentences of R13-S3 in the other runs)
- **AND** the first answer is never shown, and its 404 closes nothing, removes nothing and shows no gone message
- **AND** across dialog kinds on the lesson page, with the parts "Vocabulary" (the items "Theory" and "Words") and "Quiz": in a fourth run the teacher opens the delete dialog of "Quiz", closes it with the safe button, selects "Theory" and opens its delete dialog, and the part's count then answers 404 `NOT_FOUND` (in a further run 200 with 3) and the item's count 200 with 1; in a fifth run the reverse, the item dialog of "Theory" first and then the part dialog of "Quiz", with the item's count answering 404 (in a further run 200 with 3) and the part's 200 with 1
- **AND** in the fourth and fifth runs the first answer is never shown and its 404 runs no gone path: the open dialog stays open, no part and no row leaves, and no alert or gone message is shown; the open dialog reads "Counting students…" until its own answer and then the item or part sentence of R13-S3 for 1

#### Scenario: web-content-structure/R14-S7 Reopening the same dialog reads the count again
- **GIVEN** the count of "Past simple" answered 200 with 3 on the first read, and the second read held and then answered 200 with 0; the same for the part "Quiz" and the item "Theory"
- **WHEN** the teacher opens its delete dialog, closes it with the safe button and opens it again
- **THEN** a second count request is sent on the second open, the reopened dialog reads "Counting students…" and not the earlier count until its own answer arrives, and then shows no count line
- **AND** in a second run the first read is still held when the dialog is closed and reopened, the first read's answer (3) arrives while the second open waits, and it is not shown; only the second read's answer is shown

### Requirement: R15 A count answered 404 or 401

A count answered 404 SHALL be handled as that dialog's delete answered 404, with no `DELETE` sent: the lesson as R7-S10, the part as R12-S7, the item as web-content-items R3-S21, R3-S23 and R3-S28. A count answered 401 SHALL leave the line as it is and run the session-ended flow of web-auth R6.

#### Scenario: web-content-structure/R15-S1 A lesson whose count answers 404 is already gone
- **GIVEN** the list holds "Greetings" (1), "At the market" (2) and "Past simple" (3), and "At the market" was deleted in another tab, so its count answers 404 `NOT_FOUND`
- **WHEN** the teacher presses "Delete" of "At the market"
- **THEN** no `DELETE` is sent, the dialog closes, the list is requested again and no longer holds "At the market", and the message "This lesson no longer exists. The list has been updated." is shown above the table as an alert
- **AND** focus is on the "Rename" button of "Past simple", the next lesson, else the previous one, else "Add lesson", as R7-S10 says
- **AND** in a second run the whole course was deleted, so the course and lesson requests of the reload answer 404 too, and the page shows the course not-found state of R5-S6 with focus on its `h1`, as after a delete answered 404 whose reload answers 404

#### Scenario: web-content-structure/R15-S2 A part whose count answers 404 is already gone
- **GIVEN** the list holds "Vocabulary" (1), "Dialogues" (2) and "Quiz" (3), and "Dialogues" was deleted in another tab, so its count answers 404 `NOT_FOUND`
- **WHEN** the teacher presses "Delete" of "Dialogues"
- **THEN** no `DELETE` is sent, the dialog closes, the part is gone from the list after it is requested again, and the message "This part no longer exists. The list has been updated." is shown above the list as an alert
- **AND** focus is on the name heading of "Quiz", the next part, else the previous part's, else "Add part", as R12-S7 says
- **AND** in a second run the whole lesson was deleted, so the reloaded list request answers 404, and the page shows the lesson not-found state of R9-S6 with focus on its `h1`

#### Scenario: web-content-structure/R15-S3 An item whose count answers 404 is already gone
- **GIVEN** at 80rem and wider the part "Vocabulary" with the items A, B and C, B selected, and B deleted in another tab, so its count answers 404 `NOT_FOUND`; in a second run the same at 360 CSS px in the editor view of B
- **WHEN** the teacher presses the editor head's "Delete"
- **THEN** no `DELETE` is sent, the dialog closes, the alert "This item no longer exists. The list has been updated." of web-content-items/R3-S13 is shown above the rows of "Vocabulary", the row of B is removed, the selection and `?item` are cleared, the editor pane shows its prompt, no status "Item deleted." is given, and the items of "Vocabulary" are requested again, as web-content-items/R3-S21 says
- **AND** focus is on the row of C, the next row, else the previous row, else that part's "Add item"
- **AND** in the second run the outline is shown with `?item` removed, the editor's history entry is replaced by the outline address, and focus is on the row of C, as web-content-items/R3-S23 says

#### Scenario: web-content-structure/R15-S4 An item whose count answers 404 because its part or lesson is gone
- **GIVEN** at 80rem and wider the parts "Vocabulary", "Words" and "Dialogues" with an item of "Words" selected, and "Words" deleted in another tab, so the item's count answers 404 `NOT_FOUND` and the items request of "Words" after it answers 404 too; in a second run the whole lesson deleted, so the parts request answers 404 as well
- **WHEN** the teacher presses the editor head's "Delete"
- **THEN** no `DELETE` is sent, the dialog closes, the row is removed and the items of "Words" are requested again; on their 404 the parts list is requested again and no longer holds "Words", "Words" leaves the outline with its rows and alerts, the message "This part no longer exists. The list has been updated." is shown above the list as an alert, and focus is on the head of "Dialogues", else the previous part's head, else "Add part", as web-content-items/R3-S28 says
- **AND** no alert "The items could not be loaded." is left
- **AND** in the second run the page shows the lesson not-found state of R9-S6 with focus on its `h1`

#### Scenario: web-content-structure/R15-S5 The session ends during the count read
- **GIVEN** a logged-in teacher and the count request answered 401 `UNAUTHENTICATED`
- **WHEN** the teacher opens the lesson, the part and the item delete dialog, one per run
- **THEN** in every run the session-ended flow of web-auth R6 runs and the login page is shown, and no `DELETE` is sent
- **AND** the line is never replaced by "Could not count the students who see this.": it keeps "Counting students…" until the login page replaces the page

### Requirement: R19 The current-part marker in the lesson tree

In the lesson tree, in place and in the drawer, the link of the part that holds the selected item SHALL carry `aria-current="true"` and the current-part look (text colour, weight 600, the accent bar over the guide line), once `?item` resolves to an item. No part SHALL be marked while no item is resolved. The marker SHALL follow the selection and stay on its part through a rename or a move. Picking a part in the tree SHALL mark nothing by itself. Phones have no tree and no marker.

#### Scenario: web-content-structure/R19-S1 Selecting an item marks its part in the tree
- **GIVEN** the lesson "Greetings" with the parts "Vocabulary", "Dialogues" and "Quiz", each with items, at 80rem and wider, no item selected, and the tree showing the three part links under "Greetings"
- **WHEN** the teacher selects an item of "Dialogues" in the outline
- **THEN** the tree's part link "Dialogues" has `aria-current="true"` and is shown in the text colour, weight 600, with the 3px accent bar over the guide line beside it
- **AND** the part links "Vocabulary" and "Quiz" have no `aria-current` and stay muted and regular
- **AND** the lesson link "Greetings" keeps `aria-current="page"`, and exactly one element in the tree has `aria-current="true"`
- **AND** the part rows keep their height and nothing in the tree moves when the marker comes or goes, also for titles that wrap (R19-S19)

#### Scenario: web-content-structure/R19-S2 The marker is not colour alone
- **GIVEN** the marker on "Dialogues" (R19-S1)
- **WHEN** the tree is shown
- **THEN** the marked link differs from the other part links by its weight (600 against regular) and by the bar, a shape, not only by its colour
- **AND** the bar is the same accent bar the design reserves for the current place, with no fill behind the link

#### Scenario: web-content-structure/R19-S3 With no selected item no part is marked
- **GIVEN** the lesson page opened without `?item`, at 80rem and wider, with the current lesson's parts listed in the tree
- **WHEN** the page is shown
- **THEN** no part link has `aria-current` or the bar, every part link is muted and regular, and the lesson link "Greetings" has `aria-current="page"`

#### Scenario: web-content-structure/R19-S4 Selecting an item of another part moves the marker
- **GIVEN** an item of "Vocabulary" selected and the marker on "Vocabulary"
- **WHEN** the teacher selects an item of "Quiz"
- **THEN** "Quiz" has `aria-current="true"` and the bar, "Vocabulary" has neither, and exactly one element in the tree has `aria-current="true"`
- **AND** selecting another item of "Quiz" keeps the marker on "Quiz"

#### Scenario: web-content-structure/R19-S5 The marker goes when the address loses the selection
- **GIVEN** an item of "Dialogues" selected and the marker on "Dialogues"
- **WHEN** the address changes to the same lesson without `?item` while the page stays open (the browser's Back or Forward to such an entry of the app)
- **THEN** no part link has `aria-current` or the bar, and the editor pane shows its prompt (web-content-items R1-S18)

#### Scenario: web-content-structure/R19-S6 Deleting the selected item removes the marker
- **GIVEN** an item of "Dialogues" selected and the marker on "Dialogues"
- **WHEN** the teacher deletes that item and the delete succeeds (the selection is cleared, web-content-items R3)
- **THEN** no part link has `aria-current` or the bar
- **AND** the head of "Dialogues" stays revealed as the part of the last action (R9-S25); that reveal does not mark the part in the tree

#### Scenario: web-content-structure/R19-S7 Deleting the part of the selected item removes the marker
- **GIVEN** an item of "Dialogues" selected and the marker on "Dialogues"
- **WHEN** the teacher deletes the part "Dialogues", and in a second run its delete is answered 404 (the part was already gone)
- **THEN** in both runs the part link "Dialogues" is gone from the tree, `?item` is removed (web-content-items R1-S34), and no part link has `aria-current` or the bar

#### Scenario: web-content-structure/R19-S8 A renamed part keeps the marker
- **GIVEN** an item of "Dialogues" selected and the marker on "Dialogues"
- **WHEN** the teacher renames the part "Dialogues" to "Conversations"
- **THEN** the tree's part link reads "Conversations" and still has `aria-current="true"` and the bar, and the selection is kept (web-content-items R1-S33)

#### Scenario: web-content-structure/R19-S9 A moved part keeps the marker at its new place
- **GIVEN** the parts "Vocabulary", "Dialogues" and "Quiz", an item of "Dialogues" selected and the marker on "Dialogues"
- **WHEN** the teacher moves "Dialogues" up, and in a second run down
- **THEN** once the list has reloaded, the tree lists "Dialogues" at its new place and that link still has `aria-current="true"` and the bar, and no other part link is marked

#### Scenario: web-content-structure/R19-S10 After a reload the marker waits for the item
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=d2`, where `d2` is an item of "Dialogues", and the items request of "Dialogues" is held
- **WHEN** the teacher opens or reloads that address at 80rem and wider
- **THEN** while the request is held no part link has `aria-current` or the bar
- **AND** once the items of "Dialogues" answer and hold `d2`, "Dialogues" has `aria-current="true"` and the bar, also while another part's items are still loading (web-content-items R1-S29)

#### Scenario: web-content-structure/R19-S11 An items load that failed marks nothing
- **GIVEN** the address `?item=d2` and the items request of "Dialogues" failing with a server error, so the id cannot be resolved (web-content-items R1-S30)
- **WHEN** the lesson page is shown
- **THEN** no part link has `aria-current` or the bar
- **AND** after "Try again" of "Dialogues" loads items that hold `d2`, "Dialogues" has `aria-current="true"` and the bar

#### Scenario: web-content-structure/R19-S12 An unknown item id marks nothing
- **GIVEN** the address `?item=zz`, an id that no part holds once every part's items have answered
- **WHEN** the lesson page is shown
- **THEN** the id is dropped (web-content-items R1-S17) and no part link has `aria-current` or the bar at any time

#### Scenario: web-content-structure/R19-S13 Parts of another lesson are never marked
- **GIVEN** an item of "Dialogues" of the current lesson "Greetings" selected, and the lesson "At the market", which also has a part titled "Dialogues"
- **WHEN** the teacher expands "At the market" in the tree
- **THEN** only the part link "Dialogues" under "Greetings" has `aria-current="true"`, none of the part links under "At the market" has `aria-current` or the bar, and exactly one element in the tree has `aria-current="true"`

#### Scenario: web-content-structure/R19-S14 Picking a part in the tree marks nothing by itself
- **GIVEN** an item of "Vocabulary" selected and the marker on "Vocabulary", at 80rem and wider
- **WHEN** the teacher activates the tree's part link "Quiz"
- **THEN** the outline scrolls to the head of "Quiz" and focuses it (R9-S12), `?item` is unchanged, and the marker stays on "Vocabulary"; "Quiz" gets no `aria-current` and no bar

#### Scenario: web-content-structure/R19-S15 A selection change neither expands nor scrolls the tree
- **GIVEN** an item of "Vocabulary" selected, and the teacher has collapsed the current lesson "Greetings" with its chevron
- **WHEN** the teacher selects an item of "Quiz"
- **THEN** "Greetings" stays collapsed, the tree's scroll position does not change, and no part link is shown or marked
- **AND** when the teacher expands "Greetings" again, its part link "Quiz" has `aria-current="true"` and the bar

#### Scenario: web-content-structure/R19-S16 The drawer shows the marker and keeps its focus rule
- **GIVEN** the lesson page at 1024 CSS px with an item of "Dialogues" selected
- **WHEN** the teacher presses "Show lessons"
- **THEN** the drawer's part link "Dialogues" has `aria-current="true"` and the bar, the lesson link keeps `aria-current="page"`, and focus is on the current lesson's link, not on the marked part (R9-S11 unchanged)
- **AND** at 80rem and wider after "Hide" and "Show lessons" the in-place tree shows the marker again on "Dialogues"

#### Scenario: web-content-structure/R19-S17 Phones have no tree and no marker
- **GIVEN** the lesson page at 360 CSS px with `?item` naming an item of "Dialogues", in the editor view, and in a second run in the outline view after the back button
- **WHEN** the page is shown
- **THEN** in both runs there is no lesson tree, no part link, and no element with `aria-current="true"` for a part

#### Scenario: web-content-structure/R19-S18 The marker in Russian with a long part title
- **GIVEN** the UI language `ru`, the parts «Лексика» and a part with a 200-letter Cyrillic title without spaces, at 80rem and wider, and an item of the long-titled part selected
- **WHEN** the tree is shown
- **THEN** the long part link has `aria-current="true"` and the bar, wraps and is never truncated, and the tree has no horizontal scroll
- **AND** «Лексика» has no `aria-current`, and no text in the tree is English
- **AND** the long part link's row is as tall marked as unmarked, and the rows below it do not move when the marker comes or goes

#### Scenario: web-content-structure/R19-S19 Titles near the wrap point keep the rows still
- **GIVEN** the lesson "Greetings" with 17 parts, each with one item, whose titles are words with spaces stepped one character at a time from 18 to 34 characters, so that some of them need one more line in the tree in weight 600 than in regular; at 80rem and wider (the tree in place), and in a second run at 1024 CSS px (the drawer)
- **WHEN** the teacher opens the page with no item selected, and then selects the item of each part in turn, at 1024 CSS px opening the drawer after each selection
- **THEN** at every step every part link has the height and top edge it had with no item selected (within 1 CSS px), so no row below the marked part moves
- **AND** the first line of the marked title stays where it was when the title turns 600, a title whose 600 form needs one more line keeps that line empty while it is not marked, and a single-line title stays vertically centred in its row
- **AND** the marked link's accessible name and text are its title only: the bold copy that keeps the width is hidden from assistive technology

#### Scenario: web-content-structure/R19-S20 A wrapped part name keeps space above and below it
- **GIVEN** a lesson with a part whose title takes two or more lines in the tree and a part whose title takes one line, UI language `ru` with Cyrillic titles and in a second run `en`, at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer), a fine pointer
- **WHEN** the tree is shown, with no item selected and then with an item of the long-titled part selected
- **THEN** the text of the wrapped link is at least `--space-adjacent` below the link's top edge and above its bottom edge (within 1 CSS px)
- **AND** the one-line link is `--row-action-size` high (within 1 CSS px), and no row moves or changes height when the marker comes or goes (R19-S19)

### Requirement: R20 Add a lesson from the tree and rename it from the head

The tree SHALL show a quiet "Add lesson" below loaded lessons, opening the R6 create dialog. Once the page loads, quiet "Rename" under the `h1` SHALL open the R6 rename dialog; select mode (web-homework R1) hides it. The page's quiet button groups and "Assign student" SHALL be shifted: label or glyph on the content edge from 64rem, nearer it below, in the tree on the chevrons' centre line (S1, S12, S13). A 404 on either dialog's request SHALL show lesson not-found. Phones have no "Add lesson".

#### Scenario: web-content-structure/R20-S1 "Add lesson" sits below the lessons in the tree
- **GIVEN** the course "English B1" with the lessons "Greetings" (current, expanded with its parts), "At the market" and "Past simple", at 80rem and wider
- **WHEN** the lesson page has loaded
- **THEN** the tree shows, after the last lesson row and after any parts listed under it, one quiet button with the plus icon and the word "Add lesson", named "Add lesson"
- **AND** it does not touch the last lesson row: the tree's `--space-group` gap separates them
- **AND** it is inside the tree's navigation landmark "Lessons", and the page has no other "Add lesson" button
- **AND** the tree's "Hide" and "Add lesson" have no fill, and the centres of their icons are on the centre line of the lesson chevrons (within 1 CSS px), with a fine pointer and on touch, so their boxes start 4 CSS px left of the tree's content edge with a fine pointer and 2 CSS px right of it on touch (within 1 CSS px)
- **AND** with a fine pointer the left edge of the label "Add lesson" is within 3 CSS px of the left edge of the lesson names

#### Scenario: web-content-structure/R20-S2 "Add lesson" waits for the lessons
- **GIVEN** the lessons request is held, and in a second run it fails with a server error
- **WHEN** the teacher opens the lesson page at 80rem and wider
- **THEN** in both runs the tree shows no "Add lesson" button
- **AND** once the lessons are loaded, by the answer in the first run or by "Try again" in the second, "Add lesson" appears below the lessons

#### Scenario: web-content-structure/R20-S3 "Add lesson" opens the create dialog
- **GIVEN** the lesson page with its lessons loaded, at 80rem and wider
- **WHEN** the teacher presses "Add lesson" in the tree, and in a second run presses it twice quickly
- **THEN** one dialog titled "Add a lesson" opens with one empty Title field and the buttons Cancel and "Create lesson", and focus is on Title (as R6-S1)

#### Scenario: web-content-structure/R20-S4 A lesson created from the tree appears last and the page stays
- **GIVEN** the address `/teacher/courses/c1/lessons/l1?item=v2`, an item of "Vocabulary" selected and marked in the tree (R19), the tree listing "Greetings" and "At the market", and the backend answering `POST /api/teacher/courses/c1/lessons` with 201 and the lesson "Past simple" at position 3
- **WHEN** the teacher presses "Add lesson", enters "Past simple" and presses "Create lesson"
- **THEN** the request body holds only `title` "Past simple", the dialog closes, and the tree shows "Past simple" as the last lesson row, placed by the `position` the response returned, collapsed (its chevron has `aria-expanded="false"`), with its link
- **AND** the page stays on the open lesson: the address, the `h1`, the outline, the selected item, the editor pane and the marker on "Vocabulary" are unchanged
- **AND** while the dialog is open the page's hidden status region (`role="status"`) is in the page and empty, also on the first create of the visit with no earlier item action; after the create it reads "Lesson “Past simple” added.", and focus is on the "Add lesson" button
- **AND** in a further run a second create titled "Past simple" again (titles may repeat, R6-S5) empties the region when its dialog opens, and after that create the region reads "Lesson “Past simple” added." again
- **AND** with the UI language `ru` the status reads «Урок «Прошедшее время» добавлен.» for the title «Прошедшее время»

#### Scenario: web-content-structure/R20-S5 Cancel and Escape close the create dialog without a request
- **GIVEN** the create dialog opened from the tree with a title typed
- **WHEN** the teacher presses Cancel, and in a second run presses Escape
- **THEN** in both runs the dialog closes, no request is sent, the tree is unchanged, and focus is on the tree's "Add lesson"

#### Scenario: web-content-structure/R20-S6 Create errors stay in the dialog as on the course page
- **GIVEN** the create request answered with 400 `VALIDATION_FAILED` and the title codes `REQUIRED`, `TOO_LONG` and `INVALID_FORMAT` one per run, in another run 409 `LESSON_LIMIT_REACHED`, and in another run 500
- **WHEN** the teacher presses "Create lesson" in the dialog opened from the tree
- **THEN** the field-code runs show the translated message under Title with the field marked invalid and focus on it (as R6-S4), the limit run shows the banner "You have reached the lesson limit." (as R6-S6), and the 500 run shows the generic error banner (as R6-S7)
- **AND** in every run the dialog stays open with the entered title, and the tree and the page are unchanged

#### Scenario: web-content-structure/R20-S7 The create dialog is locked while the request runs
- **GIVEN** the create request is held
- **WHEN** the teacher presses "Create lesson", and presses it again
- **THEN** only one request is sent, the submit button is disabled, reads "Creating…", has `aria-busy="true"` and keeps its width, Cancel and the close control are disabled, and Escape does not close the dialog (as R6-S8)

#### Scenario: web-content-structure/R20-S8 A create answered 404 shows the lesson not-found state
- **GIVEN** the backend answers the create request with 404 `NOT_FOUND` (the course was deleted elsewhere)
- **WHEN** the teacher presses "Create lesson" in the dialog opened from the tree
- **THEN** the dialog closes, the page shows the lesson not-found state of R9-S6 with the link "Go to the course", there is no tree, and focus is on its `h1`

#### Scenario: web-content-structure/R20-S9 "Add lesson" in the drawer stacks the dialog over the drawer
- **GIVEN** the lesson page at 1024 CSS px and the drawer opened with "Show lessons"
- **WHEN** the teacher presses the drawer's "Add lesson", and then creates the lesson "Past simple", and in further runs closes the dialog with Cancel and with Escape
- **THEN** the create dialog opens over the open drawer with focus on Title
- **AND** after the create the dialog closes, the drawer stays open and lists "Past simple" last, and focus is on the drawer's "Add lesson"
- **AND** the status "Lesson “Past simple” added." is shown by a status region inside the drawer (`role="status"`, visually hidden), which is in the drawer and empty from the moment the drawer opens, because the page behind the drawer is inert (R9-S11); a second create with the same title from the same open drawer empties it when its dialog opens and then shows the status again
- **AND** after Cancel or one Escape the dialog closes, the drawer stays open, and focus is on the drawer's "Add lesson"; a further Escape closes the drawer and focus returns to "Show lessons" (R9-S11)

#### Scenario: web-content-structure/R20-S10 Focus never falls to the body when the drawer's "Add lesson" is gone
- **GIVEN** the create dialog opened from the drawer at 1024 CSS px
- **WHEN** the window widens to 1280 CSS px while the dialog is open, so the drawer is gone and the tree is in place, and the teacher then creates the lesson "Past simple", and in a second run presses Cancel
- **THEN** in both runs focus is on the in-place tree's "Add lesson", never on `<body>`
- **AND** when the tree is hidden at that width (an earlier "Hide"), focus is on "Show lessons"
- **AND** in a further run, where the window widens to 1280 CSS px and narrows back to 1024 CSS px while the dialog is open, so the drawer is closed and not reopened, focus is on "Show lessons" after the create and after Cancel
- **AND** after every create in this scenario the page's hidden status region (`role="status"`) reads "Lesson “Past simple” added.", and no drawer status region is in the page
- **AND** below 64rem focus goes to the `h1` (R20-S26); for the in-place "Add lesson" and the head's "Rename" gone under their dialogs see R20-S28 and R20-S27

#### Scenario: web-content-structure/R20-S11 Phones have no "Add lesson"
- **GIVEN** the lesson page at 360 CSS px with its lessons loaded, in the outline view and in a second run in the editor view
- **WHEN** the page is shown
- **THEN** in both runs the page has no tree and no button named "Add lesson"

#### Scenario: web-content-structure/R20-S12 "Rename" sits under the lesson title from 64rem
- **GIVEN** the lesson "Greetings" loaded, at 80rem and wider, and in a second run at 1024 CSS px
- **WHEN** the page is shown
- **THEN** in both runs the outline head shows, on its own row under the `h1`, the quiet button with the pencil icon and the word "Rename", named "Rename: Greetings"
- **AND** it does not touch the `h1`; the row wraps, with `--space-button-gap` between buttons, and the head link "Preview" (web-content-items/R21) stands on its right
- **AND** at 1024 CSS px "Show lessons" and the course line stay above the `h1`, as today
- **AND** the pencil icon's box starts `--button-icon-inset` left of the `h1`'s left edge, so the drawn icon is on that edge (within 1 CSS px)
- **AND** the outline's other quiet button groups start on the same edge: the icons of "Show lessons" (at 1024 CSS px), "Add item" and "Add part" measured as the pencil, and the label of the first head action of each part on the left edge of the part's name (within 1 CSS px)
- **AND** in a further run on the course screen at 80rem and wider, the icon of "Assign student" is on the left edge of the "Students" heading, measured the same way

#### Scenario: web-content-structure/R20-S13 On phones "Rename" sits under the title bar in the outline view only
- **GIVEN** the lesson "Greetings" loaded, at 360 CSS px
- **WHEN** the outline view is shown, and in a second run the editor view (`?item` naming an item)
- **THEN** in the outline view the first row under the title bar, before any banner and the parts, holds the quiet button with the pencil icon and the word "Rename", named "Rename: Greetings", with its label shown (never icon-only)
- **AND** in the editor view there is no "Rename" button for the lesson
- **AND** in the outline view the boxes of "Rename", of the first head action of each part, of "Add item" and of "Add part" start `--space-inline` left of the edge of the outline's `--space-group` gutter (within 1 CSS px), and so does "Assign student" on the course screen
- **AND** each of them, focused by keyboard, has its whole focus ring inside the viewport, and the page has no horizontal scroll

#### Scenario: web-content-structure/R20-S14 "Rename" waits for the page, keeps its row on a load error and is absent on not-found
- **GIVEN** the course, lessons and parts requests held, in a second run the parts request failing with a server error, in a third run the lessons request failing with a server error, and in a fourth run the lesson not found (R9-S6)
- **WHEN** the teacher opens the lesson page at 80rem and wider
- **THEN** while held there is no "Rename" button and the space of its row under the `h1` is kept, so the outline content does not move down when it appears (R9-S3 holds)
- **AND** in the second and third runs there is no "Rename" button while the load error is shown, the space of its row stays kept, so the alert starts where "Loading…" did, and "Rename" fills the kept row once "Try again" has loaded the page, with nothing under the `h1` moving
- **AND** in the fourth run there is no "Rename" button and no kept row

#### Scenario: web-content-structure/R20-S15 "Rename" opens the rename dialog with the current title
- **GIVEN** the lesson "Greetings" loaded
- **WHEN** the teacher presses the head's "Rename"
- **THEN** a dialog titled "Rename lesson" opens with one Title field holding "Greetings", the buttons Cancel and "Rename", and focus on Title (as R6-S10)

#### Scenario: web-content-structure/R20-S16 A renamed lesson changes in the head, the tree and the status
- **GIVEN** the lesson "Greetings" open at 80rem and wider, a part status "Part “Homework” added." shown above the parts, and the backend answering `PATCH /api/teacher/courses/c1/lessons/l1` with 200 and the title "Hello and goodbye"
- **WHEN** the teacher renames the lesson to "Hello and goodbye"
- **THEN** the request body holds only `title` "Hello and goodbye", the dialog closes, the `h1` and the tree's lesson link read "Hello and goodbye", and the address is unchanged
- **AND** the status "Lesson renamed to “Hello and goodbye”." is shown above the parts with `role="status"` in place of the earlier part status
- **AND** focus is on "Rename", now named "Rename: Hello and goodbye"
- **AND** the page replaces its history entry with the same path and search, whose router state `title` is now "Hello and goodbye" (the entry's other state kept, except titles and a part written for another account or with no user id), with no view change and no focus move, so a reload, or Back and then Forward to this entry, with the lessons request held shows "Hello and goodbye" in the `h1`, not "Greetings"
- **AND** at 360 CSS px the title bar's `h1` reads the new title, and with the UI language `ru` and the new title «Привет и пока» the status reads «Урок переименован: «Привет и пока».»

#### Scenario: web-content-structure/R20-S17 Cancel and Escape close the rename dialog without a change
- **GIVEN** the rename dialog opened from the head with the title edited
- **WHEN** the teacher presses Cancel, and in a second run presses Escape
- **THEN** in both runs the dialog closes, no request is sent, the `h1` and the tree keep the old title, and focus is on "Rename"

#### Scenario: web-content-structure/R20-S18 A rename to the unchanged title is sent as any rename
- **GIVEN** the rename dialog holding "Greetings" unchanged, and the backend answering the `PATCH` with 200 and the title "Greetings"
- **WHEN** the teacher presses "Rename"
- **THEN** the request is sent with `title` "Greetings" (the dialog runs no title rules), the dialog closes, the title stays "Greetings", the status "Lesson renamed to “Greetings”." is shown, and focus is on "Rename"

#### Scenario: web-content-structure/R20-S19 Rename errors stay in the dialog
- **GIVEN** the rename request answered with 400 `VALIDATION_FAILED` and the title codes `REQUIRED`, `TOO_LONG` and `INVALID_FORMAT` one per run, and in another run with status 500
- **WHEN** the teacher presses "Rename" in the dialog
- **THEN** the field-code runs show the translated message under Title with the field marked invalid and focus on it, and the 500 run shows the generic error banner (as R6-S12)
- **AND** in every run the dialog stays open with the entered title, and the `h1` and the tree keep the old title

#### Scenario: web-content-structure/R20-S20 The rename dialog is locked while the request runs
- **GIVEN** the rename request is held
- **WHEN** the teacher presses "Rename" in the dialog, and presses it again
- **THEN** only one request is sent, the submit button is disabled, reads "Renaming…" and has `aria-busy="true"`, and Cancel, the close control and Escape do nothing (as R6-S12)

#### Scenario: web-content-structure/R20-S21 A rename answered 404 shows the lesson not-found state
- **GIVEN** the backend answers the rename request with 404 `NOT_FOUND`
- **WHEN** the teacher presses "Rename" in the dialog
- **THEN** the dialog closes, the page shows the lesson not-found state of R9-S6, there is no "Rename" button and no tree, and focus is on its `h1`

#### Scenario: web-content-structure/R20-S22 The session ends during a create or rename
- **GIVEN** a logged-in teacher on the lesson page
- **WHEN** the create request from the tree, and in a second run the rename request from the head, is answered with 401
- **THEN** in both runs the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-structure/R20-S23 A rename keeps the selected item and the marker
- **GIVEN** the address `?item=d2`, the item `d2` of "Dialogues" selected, the editor pane showing it, and the marker on "Dialogues"
- **WHEN** the teacher renames the lesson successfully
- **THEN** `?item=d2` stays, the editor pane still shows the item, and the marker stays on "Dialogues"

#### Scenario: web-content-structure/R20-S24 Keyboard order with the new buttons
- **GIVEN** the lessons "Greetings" (current, expanded) and "At the market", the parts "Vocabulary" and "Dialogues" of "Greetings", both empty, and no item selected
- **WHEN** the teacher tabs from the top of the page at 80rem and wider, in a second run at 1024 CSS px with the drawer open and in a third run at 360 CSS px
- **THEN** at 80rem and wider the order is the skip link, the rail item, the tree's "Hide", the chevron and the link of "Greetings", the part links "Vocabulary" and "Dialogues", the chevron and the link of "At the market", "Add lesson", then "Rename: Greetings", then "Preview: Greetings", then "Select", then "Import from a file", then "Start live lesson", then "Delete: Vocabulary", "Rename: Vocabulary", "Down: Vocabulary", "Hide from students: Vocabulary", "Add item", "Delete: Dialogues", "Rename: Dialogues", "Up: Dialogues", "Hide from students: Dialogues", "Add item" and "Add part" (a disabled button skipped), as R9-S15 says
- **AND** at 1024 CSS px with the drawer closed the order is the skip link, the rail item, "Show lessons", "Rename: Greetings", "Preview: Greetings", "Select", "Import from a file", "Start live lesson" and then the outline; inside the open drawer it is "Close the lessons", the lessons' chevrons and links and the part links of the expanded lesson, and "Add lesson" as the last stop
- **AND** at 360 CSS px the order is the title bar's back button, "Rename: Greetings", "Preview: Greetings", "Select", "Import from a file", "Start live lesson", the outline's controls and then the tab bar's items, with no "Add lesson"

#### Scenario: web-content-structure/R20-S25 The buttons read in Russian and fit with a long title
- **GIVEN** the UI language `ru`, a lesson with a 200-letter Cyrillic title without spaces, at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the lesson page is shown, and the teacher opens the create dialog from the tree (1280 only) and the rename dialog from the head
- **THEN** the tree's button reads «Добавить урок», the head's button reads «Переименовать» with the accessible name «Переименовать: » and the lesson title, and the dialogs read «Новый урок» and «Переименовать урок» with the field «Название» and the buttons «Отмена», «Создать урок» and «Переименовать»
- **AND** in both runs the title wraps and is never truncated, «Переименовать» is on its own row under the title and touches neither the title nor another button, the page has no horizontal scroll, and no text is English

#### Scenario: web-content-structure/R20-S26 Focus goes to the h1 when the width drops below 64rem under the create dialog
- **GIVEN** the lesson "Greetings" with no item selected, and the create dialog opened from the drawer at 1024 CSS px
- **WHEN** the window narrows to 900 CSS px while the dialog is open, so neither the drawer's "Add lesson", nor a tree, nor "Show lessons" is in the page, and the teacher then creates the lesson "Past simple", and in a second run presses Cancel
- **THEN** in both runs the dialog stays open until the create or Cancel, then closes, and focus is on the lesson's `h1` "Greetings", never on `<body>`
- **AND** after the create the page stays on "Greetings", the page's hidden status region (`role="status"`) reads "Lesson “Past simple” added.", and no drawer status region is in the page

#### Scenario: web-content-structure/R20-S27 Focus goes to the h1 when "Rename" leaves the page under its dialog
- **GIVEN** the lesson "Greetings" at 1024 CSS px with `?item=d2` naming an item of "Dialogues", and the rename dialog opened from the head's "Rename"
- **WHEN** the window narrows to 900 CSS px while the dialog is open, so the page shows the phone editor view, which has no "Rename", and the teacher then presses Cancel, and in a second run renames the lesson to "Hello and goodbye"; in a third run "Rename" in the dialog is pressed at 1024 CSS px and the `PATCH` held, the window narrows to 900 CSS px, and the `PATCH` then answers 200
- **THEN** in every run the dialog stays open until Cancel or the save, then closes, and focus is on the lesson's `h1` in the title bar, never on `<body>`
- **AND** after the save the `h1` reads "Hello and goodbye" and `?item=d2` stays
- **AND** in the second and third runs the page's hidden status region (`role="status"`) is in the page and empty while the dialog is open and reads "Lesson renamed to “Hello and goodbye”." after the save (Russian «Урок переименован: «…».»), and the editor view shows no visible status line; the phone back button then shows the outline, which has no visible status line either

#### Scenario: web-content-structure/R20-S28 Focus never falls to the body when the in-place "Add lesson" is gone
- **GIVEN** the lesson "Greetings" with no item selected at 1280 CSS px, and the create dialog opened from the in-place tree's "Add lesson"
- **WHEN** the window narrows to 1024 CSS px while the dialog is open, so the tree becomes a closed drawer, and the teacher then creates the lesson "Past simple", and in a second run presses Cancel; in two further runs the window narrows to 900 CSS px instead
- **THEN** in the two runs at 1024 CSS px focus is on "Show lessons", and in the two runs at 900 CSS px focus is on the lesson's `h1` "Greetings", never on `<body>`
- **AND** in every run the dialog stays open until the create or Cancel, and after a create the page stays on "Greetings", the page's hidden status region (`role="status"`) reads "Lesson “Past simple” added.", and no drawer status region is in the page

#### Scenario: web-content-structure/R20-S29 A lesson created during a held retry stays in the tree
- **GIVEN** the parts request failed and the lessons loaded (R9-S5, first run), the tree listing "Greetings" and "At the market" with "Add lesson", and the teacher has pressed "Try again", whose lessons request is held and will answer "Greetings" and "At the market" only
- **WHEN** the teacher creates the lesson "Past simple" from the tree, answered 201 at position 3, and then the held lessons request answers
- **THEN** after that older answer the tree still lists "Past simple" as the last lesson row, placed by its `position`
- **AND** once the retry has loaded the parts, the outline shows them and "Rename" fills its kept row (R20-S14)

#### Scenario: web-content-structure/R20-S30 A load that finds the lesson gone closes an open lesson dialog
- **GIVEN** the parts request failed and the lessons loaded (R9-S5, first run) at 80rem and wider, "Try again" pressed and its requests held, and the create dialog then opened from the tree's "Add lesson" with a title typed
- **WHEN** the held parts request answers 404 `NOT_FOUND`
- **THEN** the dialog closes, the page shows the not-found state of R9-S6 and focus is on its `h1`, never on `<body>`
- **AND** no create request is sent
- **AND** in a second run the parts request fails with 500 again and the lessons request answers 200 without this lesson: the not-found state shows the same way, the dialog closes and focus is on the `h1`

#### Scenario: web-content-structure/R20-S31 A choice from 64rem keeps the titles of the history entry
- **GIVEN** the lesson page opened by the lesson's title link on the course page at 80rem and wider, and the lesson renamed to "Hello and goodbye" (R20-S16)
- **WHEN** the teacher chooses a row, in a second run creates an item from the picker, and in a third run opens a draft of a type with no starting payload (web-content-items/R15-S1)
- **THEN** in every run the history entry is replaced (the history length does not grow) and its router state still holds the title "Hello and goodbye", the course title and the user id, and no item-entry marker (web-content-items/R1-S36)
- **AND** a reload with the lessons request held shows "Hello and goodbye" in the `h1`
- **AND** in a further run the entry carries the marker (an item tapped at 360 CSS px, the window then widened to 1100): choosing another row removes the marker and keeps the rest of the state

### Requirement: R21 Part and item counts on lesson rows

Each lesson row of the lesson page's tree SHALL show under the name a muted line with the lesson's part and item counts, in the UI language, zeros included, from the lessons list. Once the open lesson's parts load, its line SHALL count the parts and items the page shows, with no further request, keeping the last item count while not all items are loaded. A move to another lesson SHALL add one item to its row. A row whose listed counts are missing or invalid SHALL have no line.

#### Scenario: web-content-structure/R21-S1 Every lesson row shows its counts from the lessons list
- **GIVEN** the lessons list answers "Greetings" (current) with `partCount` 3 and `itemCount` 12, "At the market" with 1 and 1, and "Past simple" with 0 and 0, and the loaded parts and items of "Greetings" agree with its counts
- **WHEN** the teacher opens the lesson page of "Greetings" at 80rem and wider, then expands "At the market" and collapses "Greetings"
- **THEN** the rows show under their names "3 parts, 12 items", "1 part, 1 item" and "0 parts, 0 items", on the current and the other rows alike, collapsed or expanded
- **AND** the lessons list was requested once, and no parts or items of another lesson were requested for a count

#### Scenario: web-content-structure/R21-S2 Russian counts use the Russian plural forms
- **GIVEN** the UI language is `ru` and four lessons with the part and item counts 1 and 1, 2 and 3, 5 and 11, and 21 and 22, the first of them open, its loaded parts and items agreeing with its counts
- **WHEN** the tree is shown
- **THEN** the lines read «1 часть, 1 элемент», «2 части, 3 элемента», «5 частей, 11 элементов» and «21 часть, 22 элемента», each with a non-breaking space between the number and its word

#### Scenario: web-content-structure/R21-S3 Adding and deleting a part updates the open lesson's counts
- **GIVEN** the open lesson shows "2 parts, 3 items" and all its items are loaded
- **WHEN** the teacher adds a part, and then deletes a part that holds 2 items
- **THEN** the line reads "3 parts, 3 items" and then "2 parts, 1 item", without another lessons-list request
- **AND** the other rows do not change

#### Scenario: web-content-structure/R21-S4 Adding and deleting an item updates the open lesson's counts
- **GIVEN** the open lesson shows "1 part, 1 item" and its items are loaded
- **WHEN** the teacher adds a ready-made item from the picker, then saves a new drafted item for the first time, then deletes one item
- **THEN** the line reads "1 part, 2 items", "1 part, 3 items" and "1 part, 2 items" in turn, without another lessons-list request

#### Scenario: web-content-structure/R21-S5 A part or item found already gone leaves the count
- **GIVEN** the open lesson shows "2 parts, 4 items" with all items loaded, 2 in each part
- **WHEN** the teacher deletes an item of the first part that the backend answers with 404, and then renames the second part, which the backend answers with 404
- **THEN** once the gone item leaves the rows the line reads "2 parts, 3 items", and once the gone part leaves it reads "1 part, 1 item"
- **AND** the lessons list is not requested again

#### Scenario: web-content-structure/R21-S6 What changes no row changes no count
- **GIVEN** the open lesson shows "2 parts, 3 items" with all items loaded
- **WHEN** the teacher, in separate runs, gets a server error or no answer for adding or deleting a part or an item, moves a part or an item up or down, or starts a new item draft without saving it
- **THEN** the line still reads "2 parts, 3 items" and the lessons list is not requested again

#### Scenario: web-content-structure/R21-S7 Items still loading or failed keep the last item count
- **GIVEN** the list says 2 parts and 5 items for the open lesson, the first part's items load with 2 rows and the second part's request is held, and in a second run fails
- **WHEN** the teacher adds an item to the first part, and later the second part's items load with 3 rows, after "Try again" in the second run
- **THEN** until they load the line reads "2 parts, 5 items", also while the request is retried, with no error or loading state of its own
- **AND** once they load it reads "2 parts, 6 items"

#### Scenario: web-content-structure/R21-S8 A rename keeps the line and a lesson added from the tree shows zeros
- **GIVEN** the open lesson "Greetings" shows "2 parts, 3 items"
- **WHEN** the teacher renames it from the head, and then adds the lesson "Numbers" from the tree, both answered without counts
- **THEN** the renamed row still shows "2 parts, 3 items"
- **AND** the row "Numbers" shows "0 parts, 0 items"
- **AND** in a second run, where the parts request failed and "Try again" is held while the teacher adds "Numbers" from the tree, the row still shows "0 parts, 0 items" after that older lessons request answers without "Numbers"

#### Scenario: web-content-structure/R21-S9 A missing or invalid count hides only that row's line
- **GIVEN** the lessons list answers one lesson with valid counts, and others, one of them the open lesson, with a count that is missing, negative, not an integer or not a number
- **WHEN** the lesson page is shown
- **THEN** the list loads with no error, the valid row has its line, and each of the other rows has its name and chevron and no count line, the open lesson's also after its parts and items load

#### Scenario: web-content-structure/R21-S10 The count is plain text and names of controls do not change
- **GIVEN** the row "Greetings" shows "3 parts, 12 items"
- **WHEN** the tree is read by assistive technology and used by keyboard
- **THEN** the link is still named "Greetings" and the chevron "Show parts: Greetings", neither has a description from the count, and the tab order is unchanged
- **AND** the count is plain text in the lesson's list item after the link, not hidden from assistive technology, not a live region and not a link or button

#### Scenario: web-content-structure/R21-S11 Long names and counts wrap inside the tree
- **GIVEN** the UI language is `ru`, a lesson with a 200-letter Cyrillic title without spaces and a lesson with 20 parts and 1000 items, the long-title one open, its loaded parts and items agreeing with its counts
- **WHEN** the tree is shown in place at 80rem, and in a second run in the drawer at 1024 CSS px
- **THEN** the count starts where the name starts, below it, and name and count wrap without truncation or overlap
- **AND** neither the tree nor the page scrolls horizontally

#### Scenario: web-content-structure/R21-S12 The open lesson shows the list's counts while its parts are not loaded
- **GIVEN** the lessons list says 2 parts and 5 items for the open lesson, and its parts request fails with a server error
- **WHEN** the teacher presses "Try again" (held), the retry answers a list saying 3 parts and 7 items and fails for the parts again, and a later "Try again" loads the parts and items
- **THEN** after the first failure and while the retry is held the line reads "2 parts, 5 items", never zeros
- **AND** after the failed retry it reads the newer list's "3 parts, 7 items"
- **AND** once the parts and items load it counts the rows the page shows

#### Scenario: web-content-structure/R21-S13 Loaded rows win over a list that disagrees
- **GIVEN** the lessons list says 2 parts and 5 items for the open lesson, its parts request answers 3 parts, and their items requests, held at first, answer 7 items in all
- **WHEN** the teacher opens the lesson page, and the items requests then answer
- **THEN** while the items are held the line reads "3 parts, 5 items", and once they load "3 parts, 7 items", without another lessons-list request

#### Scenario: web-content-structure/R21-S14 A failed reload after a delete keeps the new count
- **GIVEN** the open lesson shows "2 parts, 6 items" with all items loaded, and the items request that follows a delete fails with a server error
- **WHEN** the teacher deletes an item
- **THEN** the part keeps its other rows under the reload-failed notice and the line reads "2 parts, 5 items"

#### Scenario: web-content-structure/R21-S15 A move of an item to another lesson updates both rows
- **GIVEN** the open lesson "Greetings" shows "2 parts, 3 items" with all items loaded and "At the market" shows "1 part, 1 item", and in a second run the listed counts of "At the market" are invalid
- **WHEN** the teacher moves an item of "Greetings" to "At the market" (R17-S11)
- **THEN** "Greetings" reads "2 parts, 2 items" and "At the market" "1 part, 2 items", without a lessons-list request
- **AND** in the second run "At the market" still has no count line

### Requirement: R22 Delete a course from the list

Each row of the course list (R1) SHALL have a "Delete" action after "Rename". It SHALL open a confirmation dialog with the safe choice first and focused and the only danger button after it, and SHALL send `DELETE /api/teacher/courses/{courseId}` only on confirmation, once. While the request runs the dialog SHALL be locked. Closing it without confirming SHALL send nothing and return focus to the row's "Delete".

#### Scenario: web-content-structure/R22-S1 Every row has Delete after Rename
- **GIVEN** the backend returns the courses "English B1" and "Reading club"
- **WHEN** the teacher opens `/teacher`
- **THEN** each row has, in this order, the buttons "Rename" and "Delete", each with an icon and its word, with the accessible names "Rename: " and "Delete: " followed by the course title
- **AND** "Delete" has the same quiet look as "Rename" and no danger colour

#### Scenario: web-content-structure/R22-S2 The dialog states what is lost and puts the safe choice first
- **GIVEN** the list holds "English B1"
- **WHEN** the teacher presses "Delete" of "English B1"
- **THEN** a dialog titled "Delete “English B1”?" opens with the text "The course and everything in it are deleted, including students' answers. Every student assigned to it loses access. This cannot be undone.", the count line of R23, and the buttons "Keep course" (secondary) and then "Delete course" (danger)
- **AND** focus is on "Keep course", "Delete course" is the only danger-coloured element of the dialog, and no `DELETE` is sent

#### Scenario: web-content-structure/R22-S3 Keeping the course closes the dialog without a request
- **GIVEN** the delete dialog of "Reading club" is open
- **WHEN** the teacher presses "Keep course", in a second run presses Escape and in a third run presses the close button
- **THEN** in every run the dialog closes, no `DELETE` is sent, the list is unchanged and focus is on the "Delete" button of "Reading club"

#### Scenario: web-content-structure/R22-S4 Confirming sends one request and locks the dialog
- **GIVEN** the delete dialog of the course with id `c1` is open and the `DELETE` request is held
- **WHEN** the teacher presses "Delete course" twice in a row
- **THEN** exactly one `DELETE /api/teacher/courses/c1` is sent
- **AND** the danger button is disabled, reads "Deleting…" and has `aria-busy="true"`, "Keep course" and the close button are disabled, and Escape does not close the dialog

### Requirement: R23 The course delete dialog shows the affected students

The course delete dialog SHALL read `GET /api/teacher/courses/{courseId}/delete-impact` on every open and show it in the count line of R13: a sentence for n ≥ 1 that names students with an open lesson, nothing for n = 0, and the loading and failure lines of R13. The count SHALL never disable "Delete course". Timing SHALL follow R14, and 404 and 401 SHALL follow R15, with the course gone path of R24.

#### Scenario: web-content-structure/R23-S1 The count is read on every open
- **GIVEN** every count request is held
- **WHEN** the teacher opens the delete dialog of the course `c1`, closes it with "Keep course" and opens it again
- **THEN** each open sends one `GET /api/teacher/courses/c1/delete-impact`, and the first read is aborted when its dialog closes
- **AND** each time the line reads "Counting students…" in a polite status region after the body text, "Delete course" is enabled and focus is on "Keep course"

#### Scenario: web-content-structure/R23-S2 One and several students
- **GIVEN** UI language `en` and the count answered 200 with 1, in a second run with 3
- **WHEN** the teacher opens the course delete dialog
- **THEN** the line reads "1 student with an open lesson loses access to this course." and in the second run "3 students with an open lesson lose access to this course.", with the number and the noun joined by U+00A0
- **AND** the line is announced by its polite status region, focus stays on "Keep course" and "Delete course" is enabled

#### Scenario: web-content-structure/R23-S3 No student with an open lesson
- **GIVEN** the count answered 200 with 0
- **WHEN** the teacher opens the course delete dialog
- **THEN** once the answer arrives no count line and no empty paragraph is shown
- **AND** the body text still says that every student assigned to the course loses access, and "Delete course" is enabled

#### Scenario: web-content-structure/R23-S4 A failed count does not block the delete
- **GIVEN** the count request answered 500, in a second run a network failure, and in a third run 200 with `{}`
- **WHEN** the teacher opens the course delete dialog
- **THEN** the line reads "Could not count the students who see this.", with no alert, and no second count request is sent while the dialog stays open
- **AND** "Delete course" is enabled and confirming sends one `DELETE`

#### Scenario: web-content-structure/R23-S5 A count answered 404 means the course is already gone
- **GIVEN** the list holds "English B1" and "Reading club", and "English B1" was deleted in another tab, so its count answers 404 `NOT_FOUND`
- **WHEN** the teacher presses "Delete" of "English B1"
- **THEN** no `DELETE` is sent, the dialog closes and the gone path of R24-S3 runs once

#### Scenario: web-content-structure/R23-S6 The session ends during the count read
- **GIVEN** a logged-in teacher and the count request answered 401
- **WHEN** the teacher opens the course delete dialog
- **THEN** the session-ended flow of web-auth R6 runs, no `DELETE` is sent, and the line is never replaced by the failure line

#### Scenario: web-content-structure/R23-S7 A count that answers while the delete runs
- **GIVEN** the count request and the delete request are held
- **WHEN** the teacher presses "Delete course", the count answers 200 with 3, and the delete then answers 204, in a second run 500; in a third run the count answers 404 and the delete then answers 500; in a fourth run the count answers 404 and the delete then answers 404
- **THEN** while the delete runs the line still reads "Counting students…"
- **AND** in the first run the delete's success of R24 runs and the count is shown nowhere; in the second the dialog stays open and the line reads the sentence for 3; in the third the gone path of R24-S3 runs once after the delete's failure; in the fourth it runs once

#### Scenario: web-content-structure/R23-S8 A count that answers after the dialog closed is dropped
- **GIVEN** the count request of "English B1" is held, and the teacher closes its delete dialog and opens the one of "Reading club", whose count is held too
- **WHEN** the first count answers 200 with 3, in a second run 404
- **THEN** the dialog of "Reading club" still reads "Counting students…", nothing is removed from the list and no message is shown

#### Scenario: web-content-structure/R23-S9 The buttons do not move when the count arrives
- **GIVEN** the count request held, UI language `en` and in a second run `ru`, at 1280 CSS px and at 360 CSS px
- **WHEN** the course delete dialog is open and the count then answers 3, in other runs 0 and a failure
- **THEN** "Keep course" and "Delete course" stay where they were while the line read "Counting students…"

### Requirement: R24 After a course delete

On success, and on 404, the dialog SHALL close, the row SHALL leave the list without a new list read, and focus SHALL move to the next row's "Rename", else the previous row's, else "Add course", never `<body>`. A success SHALL be a status, a 404 an alert. Any other failure SHALL keep the dialog open with its banner and focus on "Keep course". After a course create, rename or delete, a list read in flight MUST NOT undo that change or leave "Try again" busy.

#### Scenario: web-content-structure/R24-S1 A deleted course leaves the list and focus moves to the next row
- **GIVEN** the list holds "Grammar", "English B1" and "Reading club", and the backend answers the delete request with 204
- **WHEN** the teacher deletes "English B1"
- **THEN** the dialog closes, the row "English B1" is removed, the other rows keep their order, and `GET /api/teacher/courses` is not sent again
- **AND** the status "Course “English B1” deleted." is shown above the table and focus is on the "Rename" button of "Reading club"

#### Scenario: web-content-structure/R24-S2 Deleting the last row or the only course
- **GIVEN** the list holds "English B1" and "Reading club", and the delete requests answer 204
- **WHEN** the teacher deletes "Reading club" and then "English B1"
- **THEN** after the first delete focus is on the "Rename" button of "English B1"
- **AND** after the second the table is gone, the text "No courses yet. Use the button above to add the first one." is shown with the status "Course “English B1” deleted.", and focus is on "Add course"

#### Scenario: web-content-structure/R24-S3 A course that is already gone
- **GIVEN** the list holds "Grammar", "English B1" and "Reading club", and the delete of "English B1" answers 404 `NOT_FOUND`
- **WHEN** the teacher confirms the delete
- **THEN** the dialog closes, the row "English B1" is removed with no new list read, and the alert "This course no longer exists. The list has been updated." is shown above the table, with no success status
- **AND** focus is on the "Rename" button of "Reading club", by the rule of R24-S1 and R24-S2

#### Scenario: web-content-structure/R24-S4 Other failures stay in the dialog and can be retried
- **GIVEN** the delete request answers 500, in other runs 403 `FORBIDDEN` with the teacher's role unchanged (web-auth R2), 403 `CSRF_INVALID` and a network failure
- **WHEN** the teacher presses "Delete course"
- **THEN** the dialog stays open with the translated error banner of that failure, focus is on "Keep course", the buttons are enabled again, the list is unchanged and no message is shown above the table
- **AND** pressing "Delete course" again sends a second `DELETE` and no second count request, and a 204 then runs the success of R24-S1

#### Scenario: web-content-structure/R24-S5 The session ends during the delete
- **GIVEN** a logged-in teacher and the delete request answered 401
- **WHEN** the teacher presses "Delete course"
- **THEN** the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-content-structure/R24-S6 A list read in flight does not undo the change
- **GIVEN** the list is shown and the list read sent by an interface language switch is held
- **WHEN** the teacher deletes a course and the held read then answers with the old list, in a second run the delete answers 404
- **THEN** the deleted row does not come back
- **AND** in a further run the held read answers with the old list while the `DELETE` is still held, and the delete then answers 204: the deleted row is not in the list
- **AND** in a third run, where the re-read after a language switch failed and its "Try again" is pending, the delete removes the row, the alert and "Try again" stay, the button is not `aria-disabled`, and pressing it sends the list request again
- **AND** when the retry that was pending during that delete then answers with the old list, the answer is ignored and the row does not come back
- **AND** in further runs, a course added or renamed while that retry is pending leaves "Try again" the same way, not `aria-disabled` and working

#### Scenario: web-content-structure/R24-S7 The message is replaced by the next action
- **GIVEN** the status "Course “Reading club” deleted." is shown, in a second run the alert that a course no longer exists
- **WHEN** the teacher presses "Add course", in other runs "Rename" or "Delete" of a row
- **THEN** the earlier message is gone
- **AND** after a later successful delete the only message above the table is the status of that delete

#### Scenario: web-content-structure/R24-S8 Leaving the page while the delete runs
- **GIVEN** the teacher came to `/teacher` from `/profile` and the delete request is held
- **WHEN** the teacher presses "Delete course", goes back with the browser, and the request then answers 204, in a second run 500
- **THEN** the profile page shows no dialog, message or error from the delete and its focus is not moved
- **AND** opening `/teacher` again reads the list from the backend and shows what it returns

### Requirement: R25 Course delete in Russian, on phones and by keyboard

With the UI language `ru` the row action, the dialog and its messages SHALL show Russian text that follows `design-code.md` "Copy and languages". The rows and the dialog SHALL fit 360 CSS px and 200% zoom in both languages with no label cut and no horizontal scroll. The whole delete SHALL work by keyboard, and its results SHALL be announced by a status region or an alert.

#### Scenario: web-content-structure/R25-S1 The delete reads in Russian
- **GIVEN** the UI language is `ru` and the list holds the course "Чтение"
- **WHEN** the teacher opens its delete dialog, confirms with the request held and then answered 204, and in a second run answered 404
- **THEN** the row button reads «Удалить» with the accessible name «Удалить: Чтение», the dialog is titled «Удалить «Чтение»?» with the text «Курс и всё его содержимое будут удалены, в том числе ответы учеников. Все ученики, которым он назначен, потеряют к нему доступ. Это действие нельзя отменить.», and the buttons read «Оставить курс», «Удалить курс» and, while busy, «Удаление…»
- **AND** the success reads «Курс «Чтение» удалён.», the gone alert «Этого курса больше нет. Список обновлён.», every one-letter word is followed by U+00A0, and no text is English

#### Scenario: web-content-structure/R25-S2 The Russian plural forms
- **GIVEN** UI language `ru` and the count answered 200 with 1, 2, 5, 11 and 21, one per run
- **WHEN** the teacher opens the course delete dialog
- **THEN** for 1 and 21 the line reads «N ученик с открытым уроком потеряет доступ к курсу.», for 2 «2 ученика с открытым уроком потеряют доступ к курсу.», and for 5 and 11 «N учеников с открытым уроком потеряют доступ к курсу.», where N is the count
- **AND** the number and the noun are joined by U+00A0

#### Scenario: web-content-structure/R25-S3 A phone in both languages
- **GIVEN** the UI language is `en` in one run and `ru` in another, at 360 CSS px, a course with a 200-letter Cyrillic title without spaces, and its count answered 5
- **WHEN** the teacher opens `/teacher` and then that course's delete dialog
- **THEN** the page has no horizontal scroll, the title wraps, and both row buttons are reachable with their labels not cut
- **AND** the dialog fits the screen and scrolls inside itself when taller than it, the title is not truncated, and the buttons are stacked with "Keep course" first

#### Scenario: web-content-structure/R25-S4 200% zoom
- **GIVEN** the same courses and count, in both languages, at 1280x800 with 200% zoom (640x400 CSS px)
- **WHEN** the teacher opens `/teacher` and then the delete dialog of the long title
- **THEN** there is no horizontal scroll, both row buttons are reachable with their labels not cut, and the dialog scrolls inside itself so that both its buttons can be reached, "Keep course" above "Delete course"

#### Scenario: web-content-structure/R25-S5 Russian actions on a narrow main area
- **GIVEN** the UI language is `ru` and the backend returns a course
- **WHEN** the teacher opens `/teacher` at 1024 CSS px and, in a second run, at 1920 CSS px
- **THEN** at 1024 px «Переименовать» and «Удалить» are on one line under the title, starting at the title's left edge, and at 1920 px they are beside it
- **AND** neither label is cut and the page has no horizontal scroll

#### Scenario: web-content-structure/R25-S6 The delete by keyboard
- **GIVEN** a teacher on `/teacher` with two courses, the delete answered 204
- **WHEN** the teacher tabs to the first row, opens "Delete" with Enter, presses Escape, opens it again, tabs to "Delete course" and presses Enter
- **THEN** the Tab order in a row is the title link, "Rename", "Delete"; focus is on "Keep course" when the dialog opens, does not leave the dialog by Tab, and returns to "Delete" after Escape
- **AND** after the delete focus is on the "Rename" button of the other course, with a visible focus ring

#### Scenario: web-content-structure/R25-S7 The results are announced
- **GIVEN** the list holds three courses
- **WHEN** one delete succeeds, another answers 404, and a third fails with 500
- **THEN** the success message is in an element with `role="status"`, the gone message in an element with `role="alert"`, and the failure banner in the dialog has `role="alert"`
- **AND** each message carries an icon and words, not colour alone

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

### Requirement: R17 Move an item to another part, lesson or course

The editor head's "Move" SHALL open a dialog with selects of course, lesson and part, offering courses with the current course's instruction and target language and never the item's own part, and SHALL send one `POST .../items/{itemId}/move`, asking to confirm first when the lesson changes. A move inside the lesson into loaded items keeps the item selected; after any other move the page stays and reports it, with a link for another lesson. Failures show in the dialog.

#### Scenario: web-content-structure/R17-S1 The dialog opens with the current course and lesson chosen
- **GIVEN** the open course "English B1" (instruction `en`, target `en`) with the lesson "Greetings", whose parts are "Vocabulary" (with the item "Theory", selected), "Dialogues" and "Quiz", and in a second run an item with no title of the type Theory
- **WHEN** the teacher presses "Move", named "Move: Theory"
- **THEN** a dialog titled "Move “Theory”" (the item's title, else its type's name) opens with the native selects "Course", "Lesson" and "Part" and the buttons "Cancel" and "Move item"
- **AND** "English B1 (this course)" and "Greetings (this lesson)" are preselected, "Part" shows "Choose a part…" and offers "Dialogues" and "Quiz" and not "Vocabulary"
- **AND** no move request has been sent

#### Scenario: web-content-structure/R17-S2 The selects depend on one another
- **GIVEN** the open course "Русский для начинающих" (instruction `en`, target `ru`), the courses "Русский 2" (`en`, `ru`), "English B1" (`en`, `en`), "Литература 9 класс" (`ru`, no target) and "Reading" (`en`, no target), "Русский 2" holding the lessons "Падежи" (parts "Разминка" and "Итоги") and "Слова" (one part, "Новые"), and in a second run the open course "Литература 9 класс" with a second `ru` course without a target
- **WHEN** the teacher opens the dialog, chooses another course, then a lesson, then another lesson, then the current course again
- **THEN** "Course" offers only the current course, first and labelled "(this course)", and the other courses with the same instruction and target language (a course without a target matches only courses without one)
- **AND** choosing a course loads its lessons and resets "Lesson" and "Part", and choosing a lesson loads its parts and resets "Part"; a list with exactly one candidate has it preselected (not after a gone target, R17-S18), else the placeholder "Choose a lesson…" or "Choose a part…" shows, and with no lesson chosen "Part" is disabled and shows "Choose a part…" (likewise "Lesson", with "Choose a lesson…", while no course is chosen)
- **AND** the primary button reads "Move item" while the current lesson is chosen, and "Continue" otherwise
- **AND** an answer for a course or lesson that is no longer chosen changes nothing

#### Scenario: web-content-structure/R17-S3 Lists that are loading
- **GIVEN** the course, lesson and part requests held, and in a second run only the lessons request of a newly chosen course held
- **WHEN** the dialog is open
- **THEN** all three selects are there from the start, each whose list has not arrived is disabled and shows "Loading…", and the primary button is disabled; in the second run "Part", with no lesson chosen, is disabled and shows "Choose a part…"
- **AND** focus is on "Cancel" when the dialog opens with its lists held, and moves to "Course" once it is loaded if focus is still on "Cancel", else it stays

#### Scenario: web-content-structure/R17-S4 A list that fails to load can be retried
- **GIVEN** in a first run the course list request fails with a server error, in a second run the lessons request and in a third run the parts request
- **WHEN** the dialog is opened
- **THEN** an alert stands above the buttons, "Your courses could not be loaded." in the first run and "Lessons and parts could not be loaded." in the others, with a secondary "Try again" in the place of the primary button
- **AND** the select whose list failed is disabled and shows its placeholder ("Choose a course…", "Choose a lesson…" or "Choose a part…"), not "Loading…"; "Part" is disabled while no lesson is chosen
- **AND** while the retry is pending "Try again" has `aria-disabled="true"`, keeps focus and ignores presses, and a retry that fails keeps the alert
- **AND** after a successful retry the alert goes, the primary button is back, and focus moves to "Course" if it is on "Try again" or "Cancel"
- **AND** choosing another course or lesson, where its select is enabled ("Course" in the second run, "Course" and "Lesson" in the third), removes the alert and loads that choice

#### Scenario: web-content-structure/R17-S5 No other part, no lesson, and a press with nothing chosen
- **GIVEN** the current lesson with only the item's part, another lesson with no part, and a matching course with no lesson
- **WHEN** the teacher chooses each in turn and presses the primary button, and in a further run presses it with several candidates and none chosen
- **THEN** a lesson with no candidate part shows the muted line "This lesson has no other part." under "Part", and a course with no lessons shows "This course has no lessons." under "Lesson"
- **AND** the press sends no request and shows "Choose a lesson." under "Lesson" when no lesson is chosen, else "Choose a part." under "Part", with that select `aria-invalid="true"` and focused
- **AND** a new choice removes the field error

#### Scenario: web-content-structure/R17-S6 A move to another part of the same lesson
- **GIVEN** the item "Theory" of "Vocabulary" selected, the part "Dialogues" with its items loaded, holding one item
- **WHEN** the teacher chooses "Dialogues" and presses "Move item"
- **THEN** with no confirm step, one `POST /api/teacher/courses/{courseId}/lessons/{lessonId}/parts/{partId}/items/{itemId}/move` is sent with `targetCourseId`, `targetLessonId` and `targetPartId` and no `position`
- **AND** the dialog closes, the row leaves "Vocabulary" and is last in "Dialogues", both counts change, the item stays selected with `?item` naming it, the head reads "Item 2 of 2 in “Dialogues”", the editor shows the same title and text, and both parts' items are requested again
- **AND** the hidden status "Item moved to “Dialogues”." is announced with no visible banner, and focus is on "Move"

#### Scenario: web-content-structure/R17-S7 A move to another lesson asks to confirm
- **GIVEN** the item "Theory" of the lesson "Greetings", the lesson "At the market" with the part "Dialogues", "Greetings" open for 3 students, in a second run for 1, and in a third run a lesson of another matching course
- **WHEN** the teacher chooses that lesson and part and presses "Continue"
- **THEN** the same dialog title shows the confirm step: "Move to “Dialogues” in “At the market” (English B1)?" (the chosen course's title), then "Moving to another lesson deletes the answers to this item, also of students whose lesson is closed, and removes it from homework.", then the count line "The lesson is open for 3 students. Their answers to this item will be deleted.", in the second run "The lesson is open for 1 student. Their answers to this item will be deleted."
- **AND** the buttons are the secondary "Back", focused, and the danger "Move item"; the two paragraphs above the count line are the dialog's description, they and the count line are in the normal text colour, and the dialog's top is anchored (web-client R50)
- **AND** one `GET .../items/{itemId}/delete-impact` of the item where it is now is sent, and no move request

#### Scenario: web-content-structure/R17-S8 The count never blocks the move
- **GIVEN** the confirm step with the count request held, in a second run answered 0, in a third run answered 500
- **WHEN** the step is shown and, in the first run, the count then answers 3
- **THEN** the line reads "Counting students…" while held, shows no text for 0 students and "Could not count the students who see this." for a failed read, in a polite status region there from the first frame, and the buttons do not move between these states
- **AND** the warning paragraph is shown in every state, "Move item" is enabled in every state, and focus stays on "Back"

#### Scenario: web-content-structure/R17-S9 Leaving the dialog sends nothing
- **GIVEN** the confirm step, and in further runs the first step
- **WHEN** the teacher presses "Back", and in the other runs "Cancel", Escape or the close button, on either step
- **THEN** "Back" returns to the first step with course, lesson and part still chosen and focus on "Continue", and the next "Continue" reads the count again
- **AND** "Cancel", Escape and the close button close the dialog with no move request, the item where it was, and focus on the head's "Move"
- **AND** in a further run the window crosses 64rem while the dialog is open, so the head is built again, and closing the dialog puts focus on that head's "Move", never on `<body>`
- **AND** in a further run on a phone the teacher goes back in the browser while the dialog is open, so no head is left: "Cancel" puts focus on the item's row, and a move that then succeeds puts it as R17-S6 or R17-S11 say, or on the row's neighbour when that place is gone, never on `<body>`

#### Scenario: web-content-structure/R17-S10 The dialog is locked while the move runs
- **GIVEN** the move request held, in a first run from the first step and in a second run from the confirm step
- **WHEN** the teacher double presses "Move item", presses Escape and presses the close button
- **THEN** one request is sent, "Move item" is disabled, reads "Moving…" with `aria-busy="true"` and keeps its width, the selects, "Cancel" or "Back" and the close button are disabled and the dialog stays open

#### Scenario: web-content-structure/R17-S11 After a move to another lesson the page stays
- **GIVEN** the items A, B, C of "Vocabulary" at 80rem and wider, B selected, the lesson "At the market" of the same course showing "1 part, 1 item" in the tree, and in further runs C and the only item of a part
- **WHEN** the teacher confirms the move to "At the market"
- **THEN** the dialog closes, the address keeps the lesson and drops `?item` by replacing the history entry, the row leaves, the pane shows its prompt, the source part's items are requested again, and "At the market" shows "1 part, 2 items" without a lessons-list request
- **AND** a visible success status "Item moved to “At the market”." is shown in the outline's status place above the parts, with the link "Open “At the market”" under it, and no "Item deleted." is announced
- **AND** focus is on the next row in the part, else the previous row, else that part's "Add item"
- **AND** in a further run with an outline longer than the window, scrolled down, and the same on phones, the status and its link are scrolled into the window without moving focus
- **AND** in a further run where the page's lessons list failed to load while the item's editor works, the message is announced through the page's hidden status and focus is on the load alert's "Try again", never on `<body>`

#### Scenario: web-content-structure/R17-S12 A move to a lesson of another course
- **GIVEN** the matching course "English B2" with the lesson "Travel" and the part "Words"
- **WHEN** the teacher confirms the move of an item of "English B1" to it
- **THEN** one `POST .../move` is sent with the ids of "English B2", "Travel" and "Words", the teacher stays on the page of "English B1" with the row gone and focus as in R17-S11, and the tree's lesson counts of this course change only for the open lesson
- **AND** the status reads "Item moved to “Travel”." and its link leads to `/teacher/courses/{c2}/lessons/{travel}?item={id}`

#### Scenario: web-content-structure/R17-S13 The link of the status
- **GIVEN** the status of R17-S11, and in a second run another item open with unsaved changes
- **WHEN** the teacher activates "Open “At the market”"
- **THEN** in the first run the target lesson opens with the moved item selected (on phones its editor view), and focus is on that page's `h1`, never on `<body>`
- **AND** in the second run "Discard changes?" is asked first (web-content-items R8)
- **AND** the status and its link are removed when another status takes their place and when the teacher opens a move dialog again

#### Scenario: web-content-structure/R17-S14 Unsaved changes are asked about first
- **GIVEN** an item with a changed title and text
- **WHEN** the teacher presses "Move", presses "Keep editing", presses "Move" again and presses "Discard changes", and then "Cancel" in the move dialog
- **THEN** the first press opens the "Discard changes?" dialog and no move dialog, and "Keep editing" keeps the typed values with focus on "Move"
- **AND** "Discard changes" shows the saved title and text and opens the move dialog, and after "Cancel" the saved version stays, with focus on "Move"

#### Scenario: web-content-structure/R17-S15 The target part is full
- **GIVEN** the move answered 409 `ITEM_LIMIT_REACHED`, in a first run from the first step and in a second run from the confirm step
- **WHEN** the teacher presses "Move item"
- **THEN** the dialog is on the first step with course, lesson and part still chosen, an alert "“Dialogues” has reached the item limit. Choose another part or delete an item there." stands above the buttons, and focus is on the primary button
- **AND** choosing another part removes the alert

#### Scenario: web-content-structure/R17-S16 The languages do not match
- **GIVEN** the move answered 409 `LANGUAGE_PAIR_MISMATCH` from the confirm step, and in a second run a lesson copy answered with the same code
- **WHEN** the teacher presses "Move item", and in the second run "Copy lesson"
- **THEN** the alert reads "The course languages do not match. Choose a course with the same languages.", in the first run above the buttons of the first step with the choices kept and focus on the primary button, and in the second run in the copy dialog

#### Scenario: web-content-structure/R17-S17 The item is no longer where it was
- **GIVEN** in a first run the move answered 404 `NOT_FOUND` while the chosen course, lesson and part are all still listed, and in a second run the confirm step's count answered 404
- **WHEN** the answer arrives, and the teacher presses "Close", in further runs Escape or the close button
- **THEN** in the first run the course, lesson and part lists are read again while the dialog stays busy, and in both runs the dialog then holds only the alert "This item is no longer in this part. It may have been moved or deleted." and the secondary button "Close", focused
- **AND** closing shows the gone path of web-content-items R3-S21 and R3-S28: the alert "This item no longer exists. The list has been updated.", the row removed, the lists requested again and focus on a neighbour

#### Scenario: web-content-structure/R17-S18 The chosen course, lesson or part is gone
- **GIVEN** the move answered 404 `NOT_FOUND`, one per run because the chosen course, the chosen lesson (of the current course in one run, of another course in a second) or the chosen part was deleted elsewhere: the chosen part from the first step and from the confirm step, a chosen course or lesson from the confirm step
- **WHEN** the answer arrives
- **THEN** the lists are read again, the target first, and the first step is shown with the gone select back to its placeholder, also when exactly one candidate is left (the selects under it reset), its list updated and focus on it
- **AND** an alert stands above the buttons: "“English B2” no longer exists. The list has been updated." for a course, "That choice no longer exists. The list has been updated." for a lesson or part
- **AND** a press of the primary button with that select empty sends no request and shows the field error "Choose a course.", "Choose a lesson." or "Choose a part." under it, as in R17-S5, and a new choice removes the alert
- **AND** a lessons or parts request of a chosen course or lesson other than the current ones (R17-S19) that answers 404 while the dialog loads it does the same

#### Scenario: web-content-structure/R17-S19 The current course or lesson is gone
- **GIVEN** one per run: (1) the dialog's course list lacks the current course; (2) the parts request of the current lesson, sent by the dialog, answers 404; (3) the current course's lesson list, read by the dialog, lacks the current lesson; (4) the move answers 404 with the chosen course the current one, and its lesson list lacks the current lesson, or with any chosen course and the course list lacks the current course; (5) the current lesson is gone while the chosen target is in another course; (6) the page's own parts request, held after "Try again" of its load alert, answers 404 while the move dialog is open; (7) the current course's lessons request, sent after a new choice, answers 404; (8) the move answers 404 with the chosen course the current one, the course list still holds it, and its lessons request answers 404; (9) the current course's lessons request, sent on opening, answers 404 while the course and parts reads succeed; (10) that request fails with a server error and, sent again by "Try again", answers 404; (11) to (13) run 6 with a move sent while its request is held
- **WHEN** the dialog is opened; in runs 4, 5 and 8 "Move item" is pressed, and confirmed where the confirm step shows; in run 5 "Close" is then pressed; in run 6 the held request answers; in run 7 the teacher chooses another course and then the current one again; in run 10 "Try again" is pressed; in runs 11 to 13 "Move item" is pressed, the held request answers and then the move: 200 to a move from the first step in run 11, 200 to a move to another lesson from the confirm step in run 12, 404 `NOT_FOUND` in run 13
- **THEN** in every run but the fifth the dialog closes and the page shows the lesson not-found state of R9-S6 with focus on its `h1`, never on `<body>`
- **AND** in the fifth run the dialog shows the gone state of R17-S17, and after "Close" the page shows the lesson not-found state as in web-content-items R3-S28
- **AND** one rule decides every 404: an answer the dialog still waits for that shows the current course or lesson gone ends in the not-found state; any other 404 it waits for is a gone target (R17-S18) or a gone item (R17-S17)
- **AND** in runs 11 to 13, when the move answers after the not-found state shows, nothing is announced, no request is sent, the address does not change and focus stays on the `h1`

#### Scenario: web-content-structure/R17-S20 The lists cannot be read after a 404
- **GIVEN** the move answered 404 `NOT_FOUND` and the list read that follows fails with a server error
- **WHEN** the teacher presses "Try again"
- **THEN** before it, the dialog shows the load alert of R17-S4 with "Try again" focused, on the first step
- **AND** after a successful retry the dialog tells what is gone as R17-S17 to R17-S19 say
- **AND** in further runs "Try again" is pressed, the course list read of the retry is held and the teacher makes a new choice (another course after a failed lessons read, another lesson after a failed parts read): when the read then fails, the choice and its lists stay, the selects are enabled as for any choice, no alert is shown, the primary button is back and focus stays on the select just used
- **AND** in a further run, after a failed lessons read, the teacher chooses a third course, neither the move's target nor the current one, and the held read answers a list without that third course: the "Course" options and the choice of it stay, and no alert is shown
- **AND** in a further run it answers a list without the current course: the dialog closes and the page shows the not-found state as in R17-S19
- **AND** in a further run after a failed lessons read, the chosen lesson having had two parts to choose from, "Try again" is pressed, the parts read of the retry is held and the teacher chooses the other part: when the read answers, the chosen part stays and no alert is shown

#### Scenario: web-content-structure/R17-S21 Other failures and an ended session
- **GIVEN** the move answered 500, in a second run no answer, in a third run 403 `CSRF_INVALID`, each from the first step and from the confirm step, and in a fourth run a list, count or move request answered 401
- **WHEN** the teacher presses "Move item"
- **THEN** in the first three runs the dialog stays on its step with its choices and the translated error as an alert, above the buttons on the first step and below them on the confirm step, focus is on "Move item", and pressing it again sends the request again with the alert gone while it runs
- **AND** in the fourth run the session-ended flow of web-auth R6 runs and the login page is shown with no dialog left open

#### Scenario: web-content-structure/R17-S22 A move against the real backend
- **GIVEN** a teacher with two `en` courses of one language pair and two `ru` courses without a target, each with a lesson, a part and, in the source, an item, the one of the `ru` pair titled «Слова»
- **WHEN** the teacher moves the item to the other course in each pair and follows the link
- **THEN** the item is last in the target part with its title and text, «Слова» and other Cyrillic text kept, and is gone from the source part, also after a reload

#### Scenario: web-content-structure/R17-S23 A move inside the lesson into a part whose items are not loaded
- **GIVEN** the items A, B, C of "Vocabulary" at 80rem and wider, B selected, the items of "Dialogues" still loading, and in a second run failed to load
- **WHEN** the teacher chooses "Dialogues", presses "Move item" and the move answers
- **THEN** the dialog closes, the row of B leaves "Vocabulary", `?item` is dropped by replacing the history entry, the pane shows its prompt, no "Item deleted." is announced, and the items of "Vocabulary" and "Dialogues" are requested again
- **AND** a visible success status "Item moved to “Dialogues”." is shown in the outline's status place with no link
- **AND** the status is scrolled into the window as in R17-S11
- **AND** focus is on C, the next row, else the previous row, else that part's "Add item"
- **AND** once the items of "Dialogues" load, B is a row there, and the open lesson's count line in the tree never changes, before or after

#### Scenario: web-content-structure/R17-S24 A reload that fails after a move
- **GIVEN** the target part's items loaded and the items requests sent after the move answered 500, in a first run a move inside the lesson and in a second run a move to another lesson
- **WHEN** the move answers and then the reloads fail
- **THEN** the rows as they are after the move stay, under the alert "The items could not be loaded." with "Try again" of each part whose reload failed (web-content-items R3-S12)
- **AND** in the first run the item stays selected with `?item` naming it and focus on "Move"; in the second the status, its link and the focus are as in R17-S11

### Requirement: R26 Item move in Russian, on phones and by keyboard

With the UI language `ru` the move dialog, its messages and the statuses SHALL show Russian text that follows `design-code.md` "Copy and languages". The dialog SHALL fit 360 CSS px in both languages and work at 200% zoom. It SHALL be a native `<dialog>`, usable and closable by keyboard in a meaningful order.

#### Scenario: web-content-structure/R26-S1 The dialog and its results read in Russian
- **GIVEN** the UI language `ru`, the course "Английский B1" with the lesson "Приветствия" and the item «Теория», and the matching course "Английский B2"
- **WHEN** the teacher goes, one run each, through: the first step loading, ready and in each failed load; no other part; no lessons; a press with nothing chosen; the confirm step; a held move; a move inside the lesson and to another lesson; the full part; the language mismatch; each gone state
- **THEN** the title is «Переместить «Теория»», the fields «Курс», «Урок», «Часть», the current options «… (этот курс)» and «… (этот урок)», the buttons «Отмена», «Продолжить», «Переместить элемент», «Перемещение…», «Назад», «Закрыть» and «Повторить попытку»
- **AND** the texts read «Загрузка…», «Выберите курс…», «Выберите урок…», «Выберите часть…», «Выберите курс.», «Выберите урок.», «Выберите часть.», «В этом уроке нет другой части.», «В этом курсе нет уроков.», «Не удалось загрузить список курсов.», «Не удалось загрузить уроки и части.», «Переместить в часть «Диалоги» урока «На рынке» (курс «Английский B1»)?», «При переносе в другой урок ответы на этот элемент удаляются, в том числе у учеников с закрытым уроком, а сам элемент убирается из домашних заданий.», «В части «Диалоги» достигнут предел числа элементов. Выберите другую часть или удалите элемент в этой.», «Языки курсов не совпадают. Выберите курс с теми же языками.», «Этого элемента больше нет в этой части. Возможно, его переместили или удалили.», «Курса «Английский B2» больше нет. Список обновлён.», «Выбранного больше нет. Список обновлён.», «Элемент перемещён в часть «Диалоги».», «Элемент перемещён в урок «На рынке».» and «Открыть урок «На рынке»»
- **AND** each one-letter word is followed by a non-breaking space and no text is English

#### Scenario: web-content-structure/R26-S2 The count sentence in Russian
- **GIVEN** the UI language `ru` and the count answered 1, 2, 5, 11 and 21, one per run
- **WHEN** the confirm step is shown
- **THEN** for 1 and 21 the line reads «Урок открыт для 1 ученика. Ответы на этот элемент будут удалены.» (with 21 for 21), and for 2, 5 and 11 «Урок открыт для 2 учеников. Ответы на этот элемент будут удалены.» (with the count's number)
- **AND** the loading line reads «Подсчёт учеников…» and the failure line «Не удалось подсчитать учеников, которые это видят.»

#### Scenario: web-content-structure/R26-S3 The dialog fits a phone in both languages
- **GIVEN** `en` and `ru` runs at 360 CSS px with 200-letter Cyrillic course, lesson, part and item titles without spaces
- **WHEN** the teacher opens the first step, the confirm step, the limit alert, a failed move on the confirm step and the gone state
- **THEN** the page has no horizontal scroll, the dialog fits the screen and scrolls inside itself when taller than the viewport, two buttons are stacked with "Cancel" or "Back" above the primary or danger one, and texts wrap without truncation (a closed native select may clip its option)

#### Scenario: web-content-structure/R26-S4 Keyboard order, Escape and focus return
- **GIVEN** a teacher with an item open, at 64rem and wider
- **WHEN** the teacher opens the dialog with Enter on "Move", tabs through both steps and presses Escape
- **THEN** the first step's order is the close button, "Course", "Lesson", "Part", "Cancel" and the primary button, and the confirm step's the close button, "Back" and "Move item"
- **AND** Tab does not leave the open dialog, and after Escape focus is on "Move"

#### Scenario: web-content-structure/R26-S5 On phones after a move
- **GIVEN** the editor view at 360 CSS px of the second of three items
- **WHEN** the teacher moves it to another part of the lesson whose items are loaded, in a second run to another lesson, and in a third run to a part of the lesson whose items are not loaded
- **THEN** in the first run the editor view stays on the item with its new position line, the status is announced and focus is on "Move"
- **AND** in the second run the outline is shown with `?item` removed and the editor's history entry replaced, the row is gone, focus is on the next row, else the previous one, else "Add item", and the success status with its link is visible
- **AND** in the third run the outline is shown as in the second, with the success status "Item moved to “Dialogues”." and no link (R17-S23)
- **AND** in the second and third runs that status region is in the outline before the message is put into it

#### Scenario: web-content-structure/R26-S6 The dialog works at 200% zoom
- **GIVEN** a lesson page at 200% browser zoom
- **WHEN** the teacher opens the dialog, reaches the confirm step and moves the item to another lesson
- **THEN** the page has no horizontal scroll and no control or text of the dialog, the status or the link is clipped

### Requirement: R27 The lesson tree's spacing and rows

In the lesson tree, in place and in the drawer, lesson rows SHALL be evenly spaced: one name-to-count distance, the chevron centred on the name's first line, space around a wrapped name and inside the current lesson's block, and a guide line ending at the last part. A lesson's name and count line SHALL be one row for hover, focus and press, which opens the lesson; the link's accessible name and the plain count text SHALL stay as they are.

#### Scenario: web-content-structure/R27-S1 The count stands equally far from one-line and wrapped names
- **GIVEN** a lesson whose name takes one line in the tree and a lesson whose name takes two or more, both with counts, a fine pointer, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is shown
- **THEN** the distance from the last line of the name to the first line of the count is the same for both rows (within 1 CSS px)
- **AND** the count starts where the name starts, and nothing overlaps or is cut

#### Scenario: web-content-structure/R27-S2 A wrapped lesson name has space above and below
- **GIVEN** a lesson whose name takes two or more lines, with counts, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is shown
- **THEN** the name's first line is at least `--space-adjacent` below the top edge of its row, and its last line at least `--space-adjacent` above the count line (within 1 CSS px)

#### Scenario: web-content-structure/R27-S3 The chevron is centred on the first line of the name
- **GIVEN** a lesson whose name takes one line and a lesson whose name takes two or more, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer), once with a fine pointer and once with a coarse pointer
- **WHEN** the tree is shown, collapsed and expanded
- **THEN** in every row the vertical centre of the chevron is at the vertical centre of the first line of the name (within 1 CSS px)

#### Scenario: web-content-structure/R27-S4 The current lesson's block has space above the name and below the last part
- **GIVEN** the current lesson with three parts, expanded, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is shown
- **THEN** the white block has at least `--space-adjacent` between its top edge and the lesson's row, and between the last part row and its bottom edge
- **AND** the guide line ends at the bottom of the last part row, not at the block's edge
- **AND** while the parts are loading, have failed or are none, the row shown in their place has the same space below it

#### Scenario: web-content-structure/R27-S5 A collapsed current lesson keeps the space
- **GIVEN** the current lesson collapsed with its chevron, with a one-line name and in a second case a wrapped one, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is shown
- **THEN** the white block has at least `--space-adjacent` above the lesson's row and below it

#### Scenario: web-content-structure/R27-S6 A row without a count line is the name alone
- **GIVEN** a lesson whose listed counts are invalid (R21-S9), one of them with a wrapped name, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is shown and the row is pointed at and focused by keyboard
- **THEN** the row has no count line and no empty space for one, the chevron is centred on the name's first line and a wrapped name has space above and below
- **AND** the hover fill and the focus ring cover the name's row

#### Scenario: web-content-structure/R27-S7 Hover covers the name and the count as one row
- **GIVEN** a lesson row with a count line, a pointer that can hover, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the pointer is over the name, and in a second run over the count
- **THEN** in both runs one hover fill covers the name and the count line, and not the chevron
- **AND** pointing at the chevron fills the chevron alone, as before

#### Scenario: web-content-structure/R27-S8 The focus ring surrounds the name and the count
- **GIVEN** a lesson row with a count line, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer), and in a further run forced colours
- **WHEN** the lesson link is focused by keyboard
- **THEN** the focus ring runs inside the edges of the same box as the hover fill, around name and count, and is not clipped
- **AND** in forced colours a focus ring is still visible on the row

#### Scenario: web-content-structure/R27-S9 A press on the count opens the lesson
- **GIVEN** a lesson other than the current one with a count line, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the teacher clicks its count line
- **THEN** that lesson's page opens as from its name, in the drawer closing it
- **AND** with unsaved changes the click asks "Discard changes?" first, as on the name (web-content-items R8-S24)
- **AND** a Cmd-click or Ctrl-click on the count opens the lesson in a new tab and leaves the page as it is

#### Scenario: web-content-structure/R27-S10 The row is still one link with the same name
- **GIVEN** the row "Greetings" with "3 parts, 12 items", the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is read by assistive technology and walked with Tab
- **THEN** the row holds one link named by the lesson title, with no description from the count, and one tab stop for it after the chevron
- **AND** the count is plain text after the link, not part of it (R21-S10)

#### Scenario: web-content-structure/R27-S11 A touch screen keeps the geometry
- **GIVEN** a coarse pointer, a lesson with a one-line name and one with a wrapped name, the UI language `en` with Latin titles and in a second run `ru` with Cyrillic titles, each at 80rem and wider (the tree in place) and at 1024 CSS px (the drawer)
- **WHEN** the tree is shown and the teacher taps the count line of another lesson
- **THEN** the name-to-count distance is equal for both rows, the chevron is centred on the first line and a wrapped name has space above and below
- **AND** the tap opens that lesson

### Requirement: R28 A teacher sees which parts are hidden and shows or hides one

The lesson page SHALL mark a part with `hidden` true as "Hidden from students" on its head and in the tree and drawer. Each part head SHALL offer "Show to students" or "Hide from students", with no confirmation. A success SHALL be announced; a failure SHALL keep the state and say so. The answer SHALL change only the part's `hidden` and `updatedAt`. No show or hide, nor the 404 of a deleted part, SHALL drop typed text, an open draft or an unsaved title.

#### Scenario: web-content-structure/R28-S1 A hidden part is marked and shows its actions
- **GIVEN** the lesson page at 80rem and wider, UI language `en`, with the parts "Vocabulary" (`hidden` false), "Page 1" (`hidden` true, two items) and "Dialogues" (no `hidden` property), each with items, nothing selected or focused
- **WHEN** the page is shown
- **THEN** the head of "Page 1" has a neutral badge with the text "Hidden from students" after its count, the `h2` keeps the name "Page 1" and is described by the mark, and the head shows all its actions, the last being "Show to students" named "Show to students: Page 1"
- **AND** in the tree the link of "Page 1" has a muted line "Hidden from students" under the name, the mark being part of the link's name
- **AND** the item rows of "Page 1" have no badge, "Vocabulary" and "Dialogues" have no mark, and their actions follow the reveal rule, "Page 1" not counting to the three of R9-S29
- **AND** in select mode the badge stays and no part has actions

#### Scenario: web-content-structure/R28-S2 Hiding a visible part
- **GIVEN** the part "Vocabulary" that is not hidden, its head revealed
- **WHEN** the teacher presses "Hide from students: Vocabulary" and the `PUT` `.../parts/{partId}/hidden` answers 200 with `hidden` true
- **THEN** exactly one `PUT` with no body was sent and no dialog opened
- **AND** the head and the tree show the mark, the button reads "Show to students" and keeps focus, and the head stays shown when focus leaves it, as that of a hidden part
- **AND** the page's hidden status says "Part “Vocabulary” is hidden from students." and no visible success banner appears

#### Scenario: web-content-structure/R28-S3 Showing a hidden part
- **GIVEN** the hidden part "Page 1" with items, no item selected, at 80rem and wider
- **WHEN** the teacher presses "Show to students: Page 1" and the `DELETE` `.../parts/{partId}/hidden` answers 200 with `hidden` false
- **THEN** exactly one `DELETE` was sent, the mark leaves the head and the tree, and the hidden status says "Part “Page 1” is shown to students."
- **AND** the button reads "Hide from students", keeps focus, and the head stays shown as the part of the last action (R9-S25)

#### Scenario: web-content-structure/R28-S4 While the call runs a second press and other actions are ignored
- **GIVEN** a hidden part whose `DELETE` is held, a part item selected with a typed change, and in a further run a visible part and its held `PUT`
- **WHEN** the teacher presses the pressed button twice more, then "Rename", "Up" and "Delete" of a part, "Add part" and the item's "Save"
- **THEN** one visibility request was sent and nothing else, and no dialog opens
- **AND** the pressed button has `aria-disabled="true"`, keeps its label, its width and focus, and the mark still shows the state before the press
- **AND** in a further run, while another item request is held, a press on "Hide from students" sends nothing

#### Scenario: web-content-structure/R28-S5 A part with an item of an unfinished homework is not hidden
- **GIVEN** the part "Vocabulary" that is not hidden, in `en` and in a second run `ru`
- **WHEN** the teacher presses "Hide from students" and the `PUT` answers 409 `ITEM_IN_HOMEWORK`
- **THEN** an alert in that part, under its action line, reads "An item of this part is in a homework that is not finished." («Задание из этой части есть в незавершённой домашней работе.») and describes the button
- **AND** the part is not marked, focus stays on the button, and the alert goes at the next press of a part action
- **AND** the parts list is read again

#### Scenario: web-content-structure/R28-S6 Any other failure keeps the state and says so
- **GIVEN** a visible part, and in turn its `PUT` answering 500, answering 403 `CSRF_INVALID`, failing on the network, running into the time out, and answering 401
- **WHEN** the teacher presses "Hide from students"
- **THEN** in the first four runs the generic error alert stands in that part, focus stays on the button, the part is not marked and a new press sends again
- **AND** in the first four runs the parts list is read again: when it answers the part with `hidden` true the mark and "Show to students" are shown, the alert staying
- **AND** the 401 runs the session-ended flow of web-auth R6, as for every part action

#### Scenario: web-content-structure/R28-S7 A part or lesson deleted meanwhile
- **GIVEN** the hidden part "Page 1" between two parts, and in turn: the part deleted in another tab; the lesson deleted; a 404 while the list read again still holds the part; a 404 while that read fails
- **WHEN** the teacher presses "Show to students: Page 1" and the `DELETE` answers 404 `NOT_FOUND`
- **THEN** the parts list is read again, the part leaves, "This part no longer exists. The list has been updated." is shown and focus goes to the next part's heading, unless the teacher moved it meanwhile
- **AND** with the lesson gone the page shows the not-found state of R9-S6 with focus on its `h1`
- **AND** with the part still listed it stays, with the generic error alert
- **AND** with the read failed the part stays with the generic error alert, the list's load-failed alert with "Try again" is shown, and a new press of the button sends again

#### Scenario: web-content-structure/R28-S8 The part was already hidden or shown elsewhere
- **GIVEN** a part shown as visible that another tab has hidden, and in a second run a part shown as hidden that another tab has shown
- **WHEN** the teacher presses its button and the call answers 200
- **THEN** the mark and the button show the answered state, the success is announced as after a change, and no error is shown

#### Scenario: web-content-structure/R28-S9 A late answer undoes no newer change of the list
- **GIVEN** the parts "A", "B" and "C", the items request of "C" held and the `PUT` for "A" held
- **WHEN** the items request of "C" answers 404 and the parts read answers "A" renamed to "A2", no "C", a new part "D" and "B" moved first, and the `PUT` then answers 200 with the part under its old title and position, the parts read after it held
- **THEN** the list holds "B", "A2", "D" in the newer order, without "C", and only "A2" is marked as hidden
- **AND** in a second run a parts read that started before the `PUT` answered and answers after it, with "A" not hidden, does not remove the mark

#### Scenario: web-content-structure/R28-S10 Typed text survives a show, a hide and a 404
- **GIVEN,** one per run, an open saved item with a typed, unsaved change of text and title, and an open new draft with typed text and title, in the part "Vocabulary"
- **WHEN** the teacher hides "Vocabulary", shows it again, and in further runs presses the button of another part that another tab has deleted
- **THEN** the typed text and title and the draft stay as typed, the item stays open with "Unsaved changes", and no items request of "Vocabulary" is sent
- **AND** when the pressed part that answers 404 is the one that holds the open changed item, the editor shows the gone state with the typed text kept (web-content-items R1-S39)

#### Scenario: web-content-structure/R28-S11 The pressed button keeps its place
- **GIVEN** a scrolled lesson page and, one per run: no hidden part, so "Show all hidden parts" appears with the answer; one hidden part, so it leaves; a button label that wraps the action line in another way
- **WHEN** the teacher presses a part's show or hide button and the call answers 200 after more than 500 ms
- **THEN** the pressed button keeps its distance to the top of the window, as far as the document allows

### Requirement: R29 A teacher shows all hidden parts of a lesson

While a part is hidden and select mode is off, the lesson page SHALL offer "Show all hidden parts" above the list. A press SHALL send one show-all, busy until answered. A success SHALL remove every mark, say so and focus the `h1`; a failure SHALL keep the marks and say so. The answer SHALL change only `hidden` and `updatedAt` of listed parts, and, unless the lesson is gone, no typed text, draft or unsaved title SHALL be dropped.

#### Scenario: web-content-structure/R29-S1 The button stands only while a part is hidden
- **GIVEN** lessons with one hidden part, with all parts hidden, with none hidden and with no part, and the first also in select mode
- **WHEN** each page is shown
- **THEN** the first two show one secondary button "Show all hidden parts" in its own row above the list, and the others show none

#### Scenario: web-content-structure/R29-S2 Every part is shown and focus goes to the lesson title
- **GIVEN** two hidden and one visible part, and one of the hidden ones already shown in another tab
- **WHEN** the teacher presses "Show all hidden parts" and the `POST` `.../parts/show-all` answers 200 with all parts visible
- **THEN** exactly one `POST` with no body was sent, no dialog opened, no head or tree link has the mark and every button reads "Hide from students"
- **AND** the button is gone, a success banner reads "All parts are shown to students." and focus is on the lesson's `h1`, unless the teacher moved it meanwhile; no button's place is held

#### Scenario: web-content-structure/R29-S3 While the call runs
- **GIVEN** the `POST` held
- **WHEN** the teacher presses the button twice and then "Rename" of a part and "Show to students" of another
- **THEN** one `POST` was sent and nothing else
- **AND** the button reads "Showing…", has `aria-disabled="true"`, keeps its width and focus, and the marks stay

#### Scenario: web-content-structure/R29-S4 Show all that fails
- **GIVEN** two hidden parts and, in turn, the `POST` answering 500, answering 403, failing on the network, running into the time out, answering 404 and answering 401
- **WHEN** the teacher presses the button
- **THEN** after 500, 403, the network failure and the time out the page's danger banner shows the generic error, the marks stay, the button stays with focus, and a new press sends again
- **AND** after each of those four the parts are read again: when all answer as visible, the marks and the button go and focus is on the `h1`, unless the teacher moved it meanwhile
- **AND** the 404 shows the not-found state of R9-S6 with focus on its `h1`, and the 401 runs the session-ended flow of web-auth R6

#### Scenario: web-content-structure/R29-S5 The button goes with the last hidden part
- **GIVEN** two hidden parts
- **WHEN** the teacher shows the first with its own "Show to students", and then the second
- **THEN** after the first the "Show all hidden parts" button is still there
- **AND** after the second it is gone, and focus stays on the pressed part button, which keeps its place (R28-S11)

#### Scenario: web-content-structure/R29-S6 A late show-all answer keeps newer changes and typed text
- **GIVEN** hidden parts "A", "B" and "C", an open item of "A" with typed, unsaved text and title, the items request of "C" held, and the `POST` held
- **WHEN** the items request of "C" answers 404 and the parts read answers "A" renamed, no "C" and a new part "D", and the `POST` then answers the three old parts, the parts read after it held
- **THEN** the list holds "A" under its new title, "B" and "D", without "C", with "A" and "B" not marked
- **AND** the typed text and title of the open item are unchanged

### Requirement: R30 Hidden parts in Russian, on phones and by keyboard

Every string of R28 and R29 SHALL be shown in the UI language, English or Russian. At 360 CSS px the page SHALL have no horizontal scroll, and the marks SHALL wrap and not be cut. Every control SHALL work by keyboard and keep focus after its own press, except "Show all hidden parts", which leaves the page.

#### Scenario: web-content-structure/R30-S1 The Russian texts
- **GIVEN** the UI language `ru`, a hidden part «Страница 1» and a visible part «Разминка» of a lesson with Cyrillic titles
- **WHEN** the teacher shows and hides each, presses the show-all button while it is held, and lets it succeed
- **THEN** the page reads «Скрыто от учеников», «Открыть ученикам», «Скрыть от учеников» (named with «: » and the part title), «Открыть все скрытые части» and «Открытие…»
- **AND** the announcements and banner read «Часть «Страница 1» открыта ученикам.», «Часть «Разминка» скрыта от учеников.» and «Все части открыты ученикам.», with no English text

#### Scenario: web-content-structure/R30-S2 A hidden part with a long title wraps on a phone screen
- **GIVEN** a hidden part with a 200-letter Cyrillic title without spaces and a visible part, at 360 CSS px, in `ru` and in `en`
- **WHEN** the lesson page is shown
- **THEN** the title, the mark and the actions wrap, nothing is cut, the page has no horizontal scroll, and "Show all hidden parts" is shown in full

#### Scenario: web-content-structure/R30-S3 By keyboard
- **GIVEN** a hidden part "Page 1" and a visible part "Vocabulary" at 80rem and wider
- **WHEN** the teacher tabs into the outline and activates "Show to students" with Enter and "Hide from students" with Space
- **THEN** the order is "Show all hidden parts", then each part's "Delete", "Rename", "Up", "Down" and its show or hide button, disabled ones skipped
- **AND** focus stays on the pressed button after each answer

#### Scenario: web-content-structure/R30-S4 At 1024 a hidden part shows its actions without a selection and the drawer marks it
- **GIVEN** a hidden part with items, none selected, at 1024 CSS px on a touch screen, in `ru`
- **WHEN** the page is shown and the drawer is opened
- **THEN** the hidden part's head shows its actions without a selection, "Rename" included
- **AND** the drawer's link of that part has the line «Скрыто от учеников»

### Requirement: R31 Items of a hidden part are treated as teacher-only items

Where the teacher picks items or follows, an item of a hidden part SHALL be treated as teacher-only: not tickable for homework, and on the live page not shown, numbered, counted or followable, the part keeping its heading and mark. The move dialog SHALL say that a chosen part is hidden. A refusal that a hidden part causes SHALL be said, and the page SHALL then show the parts' current `hidden`, keeping what was typed.

#### Scenario: web-content-structure/R31-S1 Select mode cannot tick items of a hidden part
- **GIVEN** a visible part with one item and a hidden part with two items that are not teacher-only
- **WHEN** the teacher enters select mode, and in a second run when every part is hidden
- **THEN** the hidden part's checkboxes are disabled with the reason of a hidden item, "hidden from students", and are not counted in "Selected"
- **AND** in the second run the bar says that nothing can be selected, as for a lesson of hidden items

#### Scenario: web-content-structure/R31-S2 A homework refused for a part hidden meanwhile
- **GIVEN** the homework dialog with a title and a due date typed and items of two parts ticked, one part hidden in another tab
- **WHEN** the create answers 409 `ITEM_TEACHER_ONLY`, in a second run adding to an existing homework does, and in a third the answer is 404
- **THEN** in the first two runs the alert of web-homework R3 gives the reason "The item is hidden from students. Show it, or the part it is in, to students first.", and in the third it reads "The student, the homework or an item is no longer available. Check your choice."
- **AND** in every run the dialog stays open with what was typed, and the parts are read again
- **AND** the part is marked and its items no longer count as ticked, so a further send holds none of them

#### Scenario: web-content-structure/R31-S3 A move into a hidden part with an item of an unfinished homework
- **GIVEN** the move dialog with a chosen part that another tab has hidden since the lesson page read its parts, in `en` and in a second run `ru`
- **WHEN** the move answers 409 `ITEM_IN_HOMEWORK`
- **THEN** the dialog stays with its choice and reads "An item in a homework that is not finished cannot be moved into a hidden part." («Элемент из незавершённого домашнего задания нельзя переместить в скрытую часть.»)
- **AND** the item stays in its part
- **AND** the parts are read again: the answered `hidden` marks that part on the page, and a title that the read answers differently is not taken over

#### Scenario: web-content-structure/R31-S4 The live page keeps the heading of a hidden part only
- **GIVEN** a running live page of a lesson with a visible part, a hidden part with items and a visible empty part
- **WHEN** the page is shown, and in a second run every part is hidden
- **THEN** the hidden part has its heading with the mark "Hidden from students" and no item, no "Bring students here", no "Focus" and no "Nothing in this part yet."
- **AND** the visible parts are as before, the empty one with "Nothing in this part yet." and "Bring students here"
- **AND** in the second run every part is such a heading with its mark

#### Scenario: web-content-structure/R31-S5 Answers of hidden items are not counted but stay in the panel
- **GIVEN** a running live page with a participant who answered an item of a visible part and an item of a hidden part, and in a second run a lesson whose only answerable items are in the hidden part
- **WHEN** in the first run the page is shown, the participant's panel is opened and `answer-saved` names the hidden item, and in the second the page is shown, `state` arrives and 30 s pass
- **THEN** in the first run the counters, the participant's row and the panel's summary count only the items of visible parts, the summary reading the same as the row, and nothing is announced for the hidden item
- **AND** the panel lists the answer of the hidden item under its part's heading, with no number
- **AND** in the second run no read of answers is sent, and there is no item counter, row reading or "Answers" button, as in web-live-lesson/R7-S6

#### Scenario: web-content-structure/R31-S6 Following a part that was hidden meanwhile
- **GIVEN** a running live page whose part «Практика» was hidden in another tab after the load, focus on its "Bring students here"
- **WHEN** the write answers 409 `PART_HIDDEN` and the parts read answers it with `hidden` true and another title
- **THEN** «Практика» keeps its title; the other parts keep their items; «Практика» loses its items and follow buttons, gets the mark and has the alert "This part is hidden from students."
- **AND** focus is on the part's heading, or stays where the teacher moved it meanwhile
- **AND** the next press of a follow button removes the alert as the write is sent
- **AND** in a second run the parts read fails: the page stays as it is and "The change could not be sent. Try again." stands under the button
- **AND** in a third run «Практика» holds the only answerable items and a participant's panel is open: the panel stays with its answers and shows no summary, and `answer-saved` sends no read of answers
- **AND** "Back to students" then puts focus on the "Students" heading, the row having no "Answers" button

#### Scenario: web-content-structure/R31-S7 Focusing an item of a part that was hidden, or an item hidden alone
- **GIVEN** a running live page and "Focus" pressed on an item
- **WHEN** the write answers 409 `ITEM_TEACHER_ONLY` and the parts read answers its part hidden, in a second run not hidden, and in a third fails
- **THEN** the first run shows the state of R31-S6
- **AND** the second shows "That part or item has changed. Reload the page." under the button, as web-live-lesson R10-S8
- **AND** the third keeps the page as it is and shows "The change could not be sent. Try again." under the button

#### Scenario: web-content-structure/R31-S8 The move dialog says that the chosen part is hidden
- **GIVEN** the move dialog with a lesson that has a hidden and a visible part, and in a second run a lesson whose only part is hidden and so chosen by itself, in `en` and in a further run `ru`
- **WHEN** the hidden part is chosen
- **THEN** the "Part" select has the hint "Hidden from students" («Скрыто от учеников»), which describes it
- **AND** with the visible part chosen there is no such hint
