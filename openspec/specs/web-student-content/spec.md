# web-student-content Specification

## Purpose
The student's courses and lessons in the web client: the course list on the student's Home
page, the lesson list of one course with its result counts, and the lesson page. On the lesson
page the student answers items (the button is "Check", or "Send" for a type the teacher checks,
and an item answered right has no button), sees the result, with the marks and the right answers
in place in the item for the types that support it, a line when it belongs to the previous answer,
and the teacher's verdict and comment, and starts an item or the lesson again.
All of it works in English and Russian, on desktop and phones, and by keyboard.

## Requirements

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
- **WHEN** the student presses "Try again", moves focus to the "Teachers" link of the rail, or of the "More" menu below 64rem, while the request runs, and the answer then arrives
- **THEN** focus stays on "Teachers"
- **AND** the first run shows the course list and the second the load-error alert with "Try again"

### Requirement: R2 The lesson list of one course

`/student/courses/<courseId>` SHALL list the lessons from `GET /api/student/courses/<courseId>/lessons` in the backend's order. A closed lesson has the `lock` icon, muted text and "Closed", not a link, not focusable; an open lesson is a link to its lesson page with "Open" inside it. The h1 is the course title (router state, else a lookup, else "Course"); the lessons response alone ends loading; a 404 shows a not-found state. It SHALL fit 360 and 320 CSS px in `en` and `ru`.

#### Scenario: web-student-content/R2-S1 Open and closed lessons are marked
- **GIVEN** the backend returns, in this order, an open lesson "Greetings", a closed lesson "Numbers" and an open lesson "Colours" for a course the student is assigned to
- **WHEN** the student opens the course from the course list
- **THEN** the h1 is the course title and the list shows the three lessons in that order
- **AND** "Greetings" and "Colours" are links to `/student/courses/<courseId>/lessons/<lessonId>` with no `lock` icon: the name has the accent colour, weight 600 and the underline of the course links of R1-S1, and the word "Open" stands inside the link at the end of the row, muted, in regular weight at `--text-base`, so the accessible name of the link is "Greetings Open"
- **AND** "Numbers" shows the `lock` icon, muted text and the word "Closed", and is not a link (Russian «Открыт» and «Закрыт»); the state words are at `--text-base`, not smaller
- **AND** colour is never the only carrier: every row has a word, and the closed row also has the icon

#### Scenario: web-student-content/R2-S2 A closed or open row is not a tab stop
- **GIVEN** the lesson list with open and closed lessons is shown
- **WHEN** the student presses Tab through the page
- **THEN** focus goes through the skip link, the rail or tab bar items and the rest of the frame, and enters each open row once, in the list order, and never a closed row
- **AND** clicking a closed row does nothing and its cursor is the default one, and a screen reader reads a closed row as its title followed by "Closed"

#### Scenario: web-student-content/R2-S3 The title comes from the router state
- **GIVEN** the student opened the course from its link on `/student`
- **WHEN** the lesson page is shown
- **THEN** the h1 is the course title from the link's state (a non-empty string) and no second `GET /api/student/courses` request is sent
- **AND** a state without a non-empty string title is ignored and the lookup of R2-S4 runs

#### Scenario: web-student-content/R2-S4 A direct open takes the title from a lookup
- **GIVEN** the student opens `/student/courses/<id>` directly or in a new tab, so there is no router state (a reload keeps the browser's history state and so the old title, which is accepted)
- **WHEN** the page loads
- **THEN** a `GET /api/student/courses` lookup runs in parallel with the lessons request and the h1 becomes the title of the course with that id
- **AND** only the pending lessons response keeps the loading text; the lessons list appears as soon as it arrives, with the title from the lookup when that has answered and "Course" until then, and a slow or hanging lookup never blocks the list

#### Scenario: web-student-content/R2-S5 The title falls back to "Course"
- **GIVEN** no router state and a courses lookup that fails or does not contain the id, while the lessons request succeeds
- **WHEN** the page loads
- **THEN** the h1 is "Course" (Russian «Курс»), the lessons are listed, and no extra error is shown for the failed lookup

#### Scenario: web-student-content/R2-S6 A course that is not the student's is not found
- **GIVEN** the lessons request answers 404 (a course not assigned to the student, an unknown id or a malformed id)
- **WHEN** the student opens `/student/courses/<id>`
- **THEN** the page shows the h1 "Course" (Russian «Курс»), also when the student came from the course link with a title in the router state, a danger status message "This course could not be found." (Russian «Курс не найден.») with `role="alert"` and a link "Go to Home" (Russian «На главную») to `/student`, and no list
- **AND** the same state is shown when a retry answers 404, and then, when the student has not moved focus meanwhile, focus is on the h1

#### Scenario: web-student-content/R2-S7 A course with no lessons
- **GIVEN** the lessons request returns `[]`
- **WHEN** the student opens the course
- **THEN** the page shows "This course has no lessons yet." (Russian «В этом курсе пока нет уроков.») under the h1, with no list, no box and no button

#### Scenario: web-student-content/R2-S8 The lessons are loading
- **GIVEN** the lessons response is held
- **WHEN** the student opens the course
- **THEN** the h1 or its fallback is shown with the plain localized loading text under it and no list, and neither the empty nor the not-found text is shown

#### Scenario: web-student-content/R2-S9 The lessons fail to load and Try again works
- **GIVEN** the lessons request fails with a server error
- **WHEN** the student opens the course
- **THEN** an alert "The lessons could not be loaded." (Russian «Не удалось загрузить уроки.») and a separate secondary "Try again" button are shown, with no list
- **AND** while the retry is pending the alert and the button stay, the button keeps its label, is `aria-disabled="true"`, a press sends no second request, and focus stays on it
- **AND** a successful retry shows the list or the empty text and, when the student has not moved focus meanwhile, moves focus to the h1; a failed retry keeps the alert and, on the same condition, focus on "Try again"
- **AND** a 200 whose body is not a list, or whose list holds a malformed lesson (a null entry, no usable id (a non-empty string or a number), or a title that is not a string), is the same load error, never the empty text or a partial list

#### Scenario: web-student-content/R2-S10 The page fits a phone screen and has a back button
- **GIVEN** a course with a 200-character title and lessons with 100-character titles, open and closed
- **WHEN** the lesson page is shown 360 and 320 CSS px wide in English and Russian
- **THEN** the title bar shows a back button to `/student`, the muted parent line "Home" (Russian «Главная») and the wrapping course title, with no ellipsis
- **AND** a lesson title wraps first and the state word stays complete and does not overlap it, the page has no horizontal scroll, and the tab bar has Home current

#### Scenario: web-student-content/R2-S11 The wide page has no back button and Home is current
- **GIVEN** the lesson page at 64rem and wider
- **WHEN** it is shown
- **THEN** the rail's Home item has `aria-current="page"`, no other rail item is current, and there is no back button
- **AND** the list is no wider than `--home-width` plus one `--space-group` on each side

#### Scenario: web-student-content/R2-S12 Only a student reaches the page, and a session end is handled
- **GIVEN** a logged-in admin, a logged-in teacher and a signed-out visitor, one at a time, and a student whose "Try again" gets 401
- **WHEN** each opens `/student/courses/<id>`, and the student presses "Try again"
- **THEN** the admin and the teacher go where the guard sends their role, the visitor goes to the login page, and no lessons request is sent
- **AND** the student's 401 shows the login page with the translated "your session has ended" message

#### Scenario: web-student-content/R2-S13 An open row opens the lesson page
- **GIVEN** the lesson list of R2-S1 is shown for the course "English B1"
- **WHEN** the student activates the "Greetings" link with a plain click or with Enter
- **THEN** `/student/courses/<courseId>/lessons/<lessonId>` is shown without a page reload with its h1 focused (web-client R36-S9), and the link passed the router state `{title: "Greetings", courseTitle: "English B1"}`, which the lesson page uses as web-student-content R3-S7 says
- **AND** a click with Cmd, Ctrl or the middle button is not intercepted, so the browser opens the link itself, and the closed row "Numbers" stays as it is

#### Scenario: web-student-content/R2-S14 A link row has a visible focus ring and a hover fill
- **GIVEN** the lesson list of R2-S1 with the pointer over the "Greetings" row, and in a second run the row focused by Tab, and in a third run the pointer over "Numbers"
- **WHEN** the rows are shown
- **THEN** the hovered open row has the `--color-surface-sunken` fill only where the device can hover, the row has `--radius`, and the focused row shows the focus ring of the course rows (`--border-width-strong`, `--color-focus-ring`, inset by `--border-width-strong`), whole and not clipped by the list
- **AND** the closed row "Numbers" has no hover fill and no focus ring, and at 360 CSS px the link row is as wide as the band and at least `--control-height` high

#### Scenario: web-student-content/R2-S15 A retry of the lessons leaves focus where the student moved it
- **GIVEN** the lessons request failed and the retried one is held, answering 200 in one run, 500 in a second and 404 in a third
- **WHEN** the student presses "Try again", moves focus to the "Teachers" link of the rail, or of the "More" menu below 64rem, while the request runs, and the answer then arrives
- **THEN** focus stays on "Teachers"
- **AND** the first run shows the lesson list, the second the load-error alert with "Try again", and the third the not-found state of R2-S6

### Requirement: R3 The lesson page reads a lesson through the registry views

`/student/courses/<courseId>/lessons/<lessonId>` SHALL show the lesson from `GET /api/student/courses/<courseId>/lessons/<lessonId>`: the h1 is the lesson title, each part is a section headed by its title, and each item shows its title, when it has one, as a heading above the `View` of its registry entry over `items[].content`, in the course language. An item of an unregistered type shows a muted line. The page has a back link to the course and fits 360 and 320 CSS px in `en` and `ru`.

#### Scenario: web-student-content/R3-S1 The lesson is shown in order through the registry views
- **GIVEN** an open lesson "Greetings" of the course "English B1" with the part "Warm-up" holding a theory item titled "Hello" (text "Say **hello**.") and a gap-fill item with no title (content: text "I have a ", gap, text "."), and the part "Practice" holding a gap-fill item titled "Colours" with two gaps
- **WHEN** the student opens the lesson page from the lesson list
- **THEN** the h1 is "Greetings", under it the sections "Warm-up" and "Practice" are h2 headings in the response's order, and each item stays in its part in the response's order
- **AND** the theory item shows an h3 "Hello" and then its Markdown rendered by the registry `View`, the untitled gap-fill item shows no heading and its text with one input "Gap 1", and "Colours" shows an h3 and its text with the inputs "Gap 1" and "Gap 2"
- **AND** exactly one `GET` of the lesson, one `GET` of the answers and one `GET /api/student/courses` are sent, and no accepted answer appears anywhere on the page

#### Scenario: web-student-content/R3-S2 An untitled item, an empty part and an empty lesson
- **GIVEN** a lesson with a part holding no item, an item with the title `null`, and in a second run a lesson with no part
- **WHEN** the page is shown
- **THEN** the empty part shows its h2 and under it the muted `--text-base` line "Nothing in this part yet." (Russian «В этой части пока ничего нет.»), with no box, and the untitled item shows no heading element
- **AND** the lesson with no part shows under the h1 the line "This lesson has no content yet." (Russian «В этом уроке пока нет материалов.»), and no list or button

#### Scenario: web-student-content/R3-S3 An item of an unregistered type is a muted line
- **GIVEN** a lesson holding an item of the type `unregistered-type` titled "Odd" and, after it, an item of the type `theory`, and in a second run the registered type `theory`, which has no `AnswerResult`
- **WHEN** the page is shown
- **THEN** the unregistered item shows its h3 "Odd" and under it the muted `--text-base` line "This item cannot be shown yet." (Russian «Этот элемент пока нельзя показать.»), in the UI language, with no send button and no frame
- **AND** the theory item after it is shown as usual, and an item whose registry entry has no `AnswerResult` is shown through its `View` with no send button

#### Scenario: web-student-content/R3-S4 A view that throws does not take the page down
- **GIVEN** a registry with an entry whose `View` throws while rendering, one whose `AnswerResult` throws, and the working theory entry, and a lesson holding one item of each
- **WHEN** the page is shown, and in a second run an answer with a stored result is shown for the item whose `AnswerResult` throws
- **THEN** the item whose `View` throws shows its title and the line "This item cannot be shown yet." and the other items are shown as usual, with the h1 and the back link still there
- **AND** the item whose `AnswerResult` throws shows its `View` and its item result, and no row of the per-unit result; the page never shows an empty screen, and nothing about the item content is written to the console or a log (constitution section 5)

#### Scenario: web-student-content/R3-S5 The content language is the course's target language, else its instruction language
- **GIVEN** `GET /api/student/courses` returns the course with `instructionLanguage` `ru` and `targetLanguage` `en`, in a second run `targetLanguage` `null` with `instructionLanguage` `ru`, and the UI language is `en`
- **WHEN** the lesson page is shown with a gap-fill item and a theory item
- **THEN** in the first run the `View` of each item receives the `lang` `en` and the item's text and inputs carry `lang="en"` while the page text carries the UI language, and in the second run `ru`
- **AND** the course title in the back link and the lookup for the languages are read from the same `GET /api/student/courses`, which `listMyCourses` in `frontend/src/api/studentCourses.ts` returns with the two language fields

#### Scenario: web-student-content/R3-S6 A slow or failing courses lookup never blocks the page
- **GIVEN** the lesson and the answers responses succeed, and in a first run `GET /api/student/courses` is held, in a second run it fails with a server error, in a third run it does not contain the course
- **WHEN** the student opens the page directly
- **THEN** the lesson is shown as soon as the lesson and the answers have answered, with the UI language as `lang` and the back label "Back: Course" (Russian «Назад: Курс») until the lookup answers
- **AND** in the first run the page updates `lang` and the course title when the lookup answers, in the second and third runs nothing is added, and no message is shown for the lookup

#### Scenario: web-student-content/R3-S7 The back link, the title bar and the title
- **GIVEN** the lesson page opened from the link of web-student-content R2-S13 (router state with the titles), in a second run opened directly with no state, and viewports of 1023 and 1024 CSS px
- **WHEN** the page is shown
- **THEN** from 64rem (1024) a link "Back: English B1" (Russian «Назад: English B1») to `/student/courses/<courseId>` stands above the h1 at `--text-base`, and no title-bar back button is shown; below 64rem (1023) the title bar holds a back button to the same address with the muted parent line "English B1" and the lesson title, and the wide link is not shown, so never both
- **AND** the h1 is the title from the router state when it is a non-empty string, else the title of the lesson response, else "Lesson" (Russian «Урок») while it loads; the course title is from the state, else the lookup, else "Course"
- **AND** the rail's Home item has `aria-current="page"`, and the h1 is `--text-title` wide and `--text-large` in the title bar

#### Scenario: web-student-content/R3-S8 The page waits for the lesson and the answers
- **GIVEN** the lesson response is held, and in a second run the answers response is held while the lesson has answered
- **WHEN** the student opens the page
- **THEN** the h1 (the state title or "Lesson") and the plain localized loading text under it are shown, with no part, no item and no input, until both responses have answered, so no empty input is filled afterwards
- **AND** neither the empty, the not-available nor an error text is shown while loading

#### Scenario: web-student-content/R3-S9 A closed or unknown lesson is not available
- **GIVEN** the lesson request answers 404 (a closed lesson, a lesson removed, a lesson of another course, a malformed id), and in a second run the answers request answers 404
- **WHEN** the student opens the page
- **THEN** the h1 "Lesson" (Russian «Урок»), also when the title came in the router state, a danger status message "This lesson is not available. It may be closed or removed." (Russian «Этот урок недоступен. Возможно, он закрыт или удалён.») with `role="alert"`, and a link "Go to the course" (Russian «К курсу») to `/student/courses/<courseId>` are shown, with no part and no item
- **AND** the same state is shown when a retry answers 404, with focus on the h1 when the student has not moved focus meanwhile

#### Scenario: web-student-content/R3-S10 The lesson fails to load and Try again works
- **GIVEN** the lesson request fails with a server error, and in a second run answers 200 with a body that is not an object
- **WHEN** the student opens the page
- **THEN** an alert "The lesson could not be loaded." (Russian «Не удалось загрузить урок.») and a separate secondary "Try again" button are shown under the h1, with no part
- **AND** while the retry is pending the button keeps its label, is `aria-disabled="true"`, a press sends no second request and focus stays on it; a successful retry shows the lesson and, when the student has not moved focus meanwhile, moves focus to the h1, also when the lesson has no parts and the answers request fails; a failed retry keeps the alert and, on the same condition, focus on "Try again"

#### Scenario: web-student-content/R3-S11 The reading column on a wide screen
- **GIVEN** the lesson page loaded at 1280 and at 1920 CSS px wide, with a gap-fill item and a theory item
- **WHEN** it is shown
- **THEN** the page area beside the rail is white (`--color-surface`), the text column is `--reading-width` (40rem) wide and centred in it, at `--text-reading` on `--line-height-reading`, and no side panel, lesson tree or progress bar is shown
- **AND** the h1 and the sections are in that column, the part headings are `--text-large` at weight 600, and the item titles are `--text-reading` at weight 600

#### Scenario: web-student-content/R3-S12 The page fits a phone screen
- **GIVEN** a lesson with a 200-character title without spaces, a part title of 100 characters, a gap-fill item of 25 gaps and a text segment of 500 letters with no space, in `en` and in `ru`
- **WHEN** the page is shown 360 and 320 CSS px wide with the tab bar below
- **THEN** the titles and the long word wrap and are not clipped, the inputs wrap with the text, and the page has no horizontal scroll
- **AND** the title bar shows the back button and the parent line, and a focused gap input is not hidden by the tab bar (WCAG 2.4.11)

#### Scenario: web-student-content/R3-S13 Only a student reaches the page, and a session end is handled
- **GIVEN** a logged-in admin, a logged-in teacher and a signed-out visitor, one at a time, and a student whose "Try again" gets 401
- **WHEN** each opens `/student/courses/<courseId>/lessons/<lessonId>`, and the student presses "Try again"
- **THEN** the admin and the teacher go where the guard sends their role, the visitor goes to the login page, and no lesson request is sent
- **AND** the student's 401 shows the login page with the translated "your session has ended" message

#### Scenario: web-student-content/R3-S14 An answers entry of an item that is not in the lesson is ignored
- **GIVEN** `GET .../answers` holds an entry for an item of the lesson and an entry whose `itemId` is in no part of the lesson
- **WHEN** the page is shown
- **THEN** the item shows its stored answer and result, and the other entry shows nowhere and raises no error
- **AND** an item of an unknown shape in the lesson is kept as an unregistered item (R3-S3)

#### Scenario: web-student-content/R3-S15 A retry leaves focus where the student moved it
- **GIVEN** the lesson request failed, and in other runs the lesson loaded and the answers request failed (R4-S14), with the retried request held, answering 200 in one run, 500 in a second and 404 in a third, for each of the two "Try again" buttons
- **WHEN** the student presses "Try again", moves focus to the "Teachers" link of the rail, or of the "More" menu below 64rem, while the request runs, and the answer then arrives
- **THEN** focus stays on "Teachers"
- **AND** the first run shows the lesson with its stored answers, the second the alert of the button that was pressed with "Try again", and the third the not-available state of R3-S9

### Requirement: R4 The answer frame sends an answer and keeps it

An item with an `AnswerResult` SHALL be a form of its controlled `View` and a submit button: "Check", or "Send" for a teacher-checked type; none after a right answer (R4-S21). In any capability, "Send"/"Sending…" of an auto-checked type mean "Check"/"Checking…", and R4-S21 wins over a button expected after a result. Stored answers fill it. It `PUT`s `answerBody(value)`, re-reading after a 200. Errors show at units (`answer[i]`, `mediaIds[i]`) or banners; `check(value, content)` may stop it.

#### Scenario: web-student-content/R4-S1 An answerable item has a form with one Send button
- **GIVEN** a lesson holding a gap-fill item (an entry with `AnswerResult`), a theory item and an unregistered item
- **WHEN** the page is shown
- **THEN** the gap-fill item is one `<form>` holding its text, its inputs and one primary text-only button "Check" (Russian «Проверить») directly under the text, start-aligned at its natural width at 1280 and full width at 360 CSS px, with a hidden `role="status"` live region that is always rendered
- **AND** the theory item and the unregistered item have no form, no send button and no live region, and the page has one primary button per answerable item that is neither locked (R8-S8) nor answered right (R4-S21)
- **AND** in a second run the button of an unanswered free-text, voice recording and photo answer item, types the teacher checks, is "Send" (Russian «Отправить»), with the busy label "Sending…" («Отправка…»)

#### Scenario: web-student-content/R4-S2 The gap-fill `View` in controlled mode
- **GIVEN** the gap-fill `View` over the content text "I ", gap, text " and ", gap, text "." (a component test) with `answer` `["go", "x"]`, `onAnswer`, `disabled` false and `errors` `{}`
- **WHEN** it is shown, the student types "y" at the end of "Gap 2", then `disabled` becomes true, then `errors` becomes `{1: ["TOO_LONG"]}`
- **THEN** the inputs "Gap 1" and "Gap 2" show "go" and "x" from `answer` and keep no value of their own, the typing calls `onAnswer` once with `["go", "xy"]`, and with `disabled` every input is natively disabled
- **AND** with `errors` the input "Gap 2" has `aria-invalid="true"` and `aria-describedby` naming a message under the text, "Gap 2: the answer is too long: at most 200 characters." (Russian «Пропуск 2: ответ слишком длинный: не больше 200 символов.», the number and the unit separated by U+00A0), with the alert icon, no `role="alert"`, and the input "Gap 1" is not marked
- **AND** a code other than `TOO_LONG` shows "Gap n: " followed by the text of `fieldErrors.<code>`
- **AND** `answer` missing or with another length than the gap count shows the first answers in the first inputs and empty inputs for the rest (extra answers are ignored), and the `View` reports the fitted array of one string per gap through `onAnswer` when it mounts and when the gap count changes, so a send with nothing typed has `""` for each gap; a keystroke made before that report is not overwritten by it, and while `answer` is still the one the keystroke was made over, a later report carries the typed text at the gaps that remain
- **AND** without `onAnswer` it is the preview of web-content-items R11-S1, whatever the other props

#### Scenario: web-student-content/R4-S3 Stored answers fill the inputs after a reload
- **GIVEN** a lesson with a gap-fill item of two gaps whose `GET .../answers` entry holds `answer` `["go", "walk"]` with the result `wrong`, and a second gap-fill item with no entry, and `[]` in a second run
- **WHEN** the page is shown
- **THEN** the first item's inputs hold "go" and "walk" and the second item's inputs are empty, with no "unsaved" marker
- **AND** `[]` gives empty inputs for every item and no result, and the answers are read once with the lesson and never skipped

#### Scenario: web-student-content/R4-S4 Send sends the answer in gap order, blanks as empty strings
- **GIVEN** a gap-fill item of three gaps, with "kitty" typed into "Gap 1" and "Gap 3" left empty
- **WHEN** the student presses "Check"
- **THEN** exactly one `PUT /api/student/courses/<courseId>/lessons/<lessonId>/items/<itemId>/answer` is sent with the body `{"answer": ["kitty", "", ""]}` (the entry has no `answerBody`, the default `{answer: value}` is used), and the text typed is sent as typed, with no client check of the length
- **AND** the button is enabled whatever the inputs hold, including three empty gaps (sent as `["", "", ""]`), and the page sends nothing else for another item

#### Scenario: web-student-content/R4-S5 The frame is busy until the answers are read again
- **GIVEN** a gap-fill item with a typed answer, the `PUT` held, and in a second run the `PUT` answered and the re-read `GET .../answers` held
- **WHEN** the student presses "Check", and then, while the first send is in flight, a second submit of the form is dispatched in code (a test; a user cannot press Enter in a gap, as the `View` is disabled)
- **THEN** the button reads "Checking…" (Russian «Проверка…») with `aria-busy="true"` and is natively disabled, its width unchanged, the `View` is disabled (`--opacity-disabled`), and the old result block, if any, stays with `aria-busy="true"` and no dimming
- **AND** the frame stays busy through the `PUT` and the re-read, so in the second run the button still reads "Checking…" until the re-read has answered
- **AND** the second submit while busy sends nothing: one `PUT` only, as the ref guard of the frame ignores it

#### Scenario: web-student-content/R4-S6 Enter in a gap sends the form once
- **GIVEN** a gap-fill item with typed gaps and focus in "Gap 2"
- **WHEN** the student presses Enter
- **THEN** the form submits as the "Check" button does, with one `PUT`, and a second submit of the form while the frame is busy sends nothing (R4-S5)
- **AND** no key handler is added to the button or the inputs: the submit is the native one of the form (while the button is not shown, Enter sends nothing: R4-S25)

#### Scenario: web-student-content/R4-S7 After a 200 the answers are read again, focus returns and the result is announced
- **GIVEN** a gap-fill item answered `wrong`, the `PUT` answering 200 `{itemId, result: "wrong", submittedAt}` and the re-read answering the entry with `result` `wrong`, `marks` and `acceptedAnswers`, with focus on "Check", and in a second run with focus in "Gap 2" when Enter sent it
- **WHEN** the student sends and the re-read answers
- **THEN** one `GET .../answers` is sent after the 200, and the result block, the marks and the right answers come from that read, not from the `PUT` response
- **AND** focus is on the control that had it when the send started ("Check", or "Gap 2" in the second run), and on "Check" when that control is gone; nothing is restored when the student moved focus to another control during the request (a result of `correct` takes the button away: R4-S26)
- **AND** the live region of the item is cleared and then written with the result word ("Not correct"), so an identical second result is announced again

#### Scenario: web-student-content/R4-S8 After a result the View stays editable and a new send replaces the answer
- **GIVEN** the item of R4-S7 with its result shown
- **WHEN** the student changes "Gap 2" and presses "Check" again
- **THEN** the inputs stayed editable after the result and hold what was typed, "Check" has the same label and is enabled, and the second `PUT` carries the new answer
- **AND** while it is held the result block of the last stored answer stays under the `View`; when the re-read returns, the result, marks and right answers are replaced together

#### Scenario: web-student-content/R4-S9 The re-read fails after a 200
- **GIVEN** a `PUT` answering 200 `{result: "correct"}`, in a second run `wrong`, in a third `correct` to an answer sent by Enter in "Gap 2", and the re-read `GET .../answers` failing with a server error
- **WHEN** the student sends, with "Check" in the first two runs
- **THEN** the item result of the `PUT` ("Correct", or "Not correct") is shown alone, and under it the text "Your answer was sent, but the details of the result could not be loaded." (Russian «Ответ отправлен, но подробности результата не удалось загрузить.») with a secondary "Try again"
- **AND** the value that was sent and the result of the `PUT` are the checked answer of R4-S21, and such a partial result counts as not `itemChanged`: in the first and third runs no submit button is shown and focus goes as R4-S26 says; in the second "Check" is shown, idle
- **AND** while the retry is pending "Try again" keeps its label, is `aria-disabled="true"`, a press sends no second request and focus stays on it; a successful retry replaces the block with the stored result, marks and right answers and moves focus to the result line in the first and third runs (in the third not back to "Gap 2") and to "Check" in the second, never to `<body>`, unless the student moved focus to another control, an input too, while the retry was pending: then it stays there; a failed retry keeps the text and focus on "Try again"; a retry answering 404 shows the not-available state of R3-S9, with focus on the h1

#### Scenario: web-student-content/R4-S10 A 400 at a gap is shown at that gap
- **GIVEN** a gap-fill item of three gaps and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[1]", "code": "TOO_LONG"}, {"field": "answer[2]", "code": "INVALID_FORMAT"}]`, and in a second run at 360 CSS px with a text long enough that "Gap 2" is above the window when the student sends
- **WHEN** the student sends
- **THEN** the inputs "Gap 2" and "Gap 3" are marked as R4-S2 says, with their messages under the text ("Gap 2: the answer is too long: at most 200 characters." and "Gap 3: This value is not valid. Check it."), focus is on "Gap 2", the first invalid input in document order, which is scrolled into view and not hidden by the tab bar (WCAG 2.4.11), also when it was above the window at the send, and the typed answers stay
- **AND** no banner is shown and the field messages have no `role="alert"`; the marks and messages are cleared when the next send starts
- **AND** a mark and a message are shown only for an `answer[i]` with `i` below the current gap count; an `answer[i]` at or past it shows none (R4-S17)

#### Scenario: web-student-content/R4-S11 A 400 at the answer means the item changed
- **GIVEN** a gap-fill item whose gap count the teacher has changed, and a `PUT` answering 400 with `errors` `[{"field": "answer", "code": "TOO_SHORT"}]`, in a second run `TOO_LONG`
- **WHEN** the student presses "Check"
- **THEN** a danger banner "This item changed. Reload the lesson and answer again." (Russian «Элемент изменился. Загрузите урок заново и ответьте снова.») with `role="alert"` and a secondary "Reload" (Russian «Загрузить заново») is shown between the `View` and the send row, and focus stays on "Check"
- **AND** "Reload" reads the lesson and the answers again as a first open does (R3-S8), shows the lesson with the new content and the stored answers, and moves focus to the h1
- **AND** the typed answers stay until "Reload" is pressed, and a 400 that carries an `answer` code together with `answer[i]` codes is this outcome (R4-S16)

#### Scenario: web-student-content/R4-S12 A 404 on send is read again to tell a closed lesson from a lost item
- **GIVEN** a `PUT` answering 404, and the re-read of the lesson answering 404 in the first run, 200 in the second and a server error or a network failure in the third
- **WHEN** the student sends
- **THEN** in the first run the page shows the not-available state of R3-S9 (the typed answers are lost, as the lesson cannot be answered), and in the second and third runs the banner "The answer could not be sent. Try again." (Russian «Не удалось отправить ответ. Попробуйте ещё раз.») is shown with the typed answers kept; a failed re-read is not read as a closed lesson
- **AND** focus is on the h1 in the first run and on "Check" in the second and third

#### Scenario: web-student-content/R4-S13 A locked answer, a too large body and any other failure are banners
- **GIVEN** a `PUT` answering 409 `HOMEWORK_LOCKED`, in a second run 413 `FILE_TOO_LARGE`, in a third run 500, in a fourth run a network failure
- **WHEN** the student sends
- **THEN** the first run shows the locked state of R8-S8 (no banner: the title names the other failures) and moves focus as R8-S9 says, the second run shows the danger banner "The answer is too large to send. Shorten it and send again." (Russian «Ответ слишком большой для отправки. Сократите его и отправьте снова.») and the third and fourth "The answer could not be sent. Try again.", each `role="alert"` between the `View` and the send row
- **AND** in every run the typed answers stay; in the second to fourth runs focus stays on "Check", the button is idle again and the banner clears when the next send starts
- **AND** a 400 whose errors map to no unit and carry no `answer` code shows the third banner too (R4-S17)

#### Scenario: web-student-content/R4-S14 The stored answers fail to load, so the frames are held
- **GIVEN** the lesson response succeeds and `GET .../answers` fails with a server error
- **WHEN** the page is shown
- **THEN** the lesson text is shown, and above the parts an alert "Your earlier answers could not be loaded." (Russian «Не удалось загрузить ваши прежние ответы.») with a secondary "Try again", and every answer frame is held: its `View` is disabled and its submit button ("Check", or "Send" for a teacher-checked type) is natively `disabled` with no `busy` label, so a press sends nothing (no pending retry keeps focus there, so design-code "States / Disabled" holds without its exception)
- **AND** a successful retry fills the inputs, releases the frames and, when the student has not moved focus meanwhile, moves focus to the h1; a failed retry keeps the alert, and focus is on "Try again" while the retry is pending and, on the same condition, after it
- **AND** a retry answering 404 shows the not-available state of R3-S9, as a 404 of the answers read does on a first open, with focus on the h1 when the student has not moved focus meanwhile

#### Scenario: web-student-content/R4-S15 Keyboard order and the phone
- **GIVEN** the lesson of R3-S1 with a result shown for one gap-fill item, at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the student tabs through the page
- **THEN** the order is the back link (wide only), then for each answerable item its inputs in the order of the text, then its "Check" and, when it shows one, its "Answer again" (R8-S1), and no result row, message or live region is a tab stop
- **AND** at 360 CSS px "Check" is full width and, when focused, is not hidden by the tab bar, and the page has no horizontal scroll
- **AND** in a run where the shown result is `correct` (R4-S21) that item has no submit button: its inputs are followed by its "Answer again"

#### Scenario: web-student-content/R4-S16 A 400 with a code at the answer and codes at the units shows the changed item
- **GIVEN** a gap-fill item of three gaps whose gap count the teacher has changed, and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer", "code": "TOO_SHORT"}, {"field": "answer[1]", "code": "TOO_LONG"}]`
- **WHEN** the student sends
- **THEN** the banner and "Reload" of R4-S11 are shown, focus stays on "Check", and no input is marked and no unit message is shown
- **AND** the typed answers stay

#### Scenario: web-student-content/R4-S17 A 400 that maps to nothing is the generic banner
- **GIVEN** a gap-fill item of three gaps and a `PUT` answering 400 with `errors` `[{"field": "answer[5]", "code": "TOO_LONG"}]`, in a second run a 400 with no `errors` list
- **WHEN** the student sends
- **THEN** the banner "The answer could not be sent. Try again." with `role="alert"` is shown between the `View` and the send row, focus stays on "Check", and no input is marked
- **AND** the typed answers stay and the button is idle again

#### Scenario: web-student-content/R4-S18 An entry's check stops the send and shows its unit errors, and an entry without one is unchanged
- **GIVEN** a lesson of a test registry with two answerable entries (a component test over stubbed requests): entry A has a `check(value, content)` that returns the errors `{1: ["REQUIRED"], 2: ["REQUIRED"]}` when units 1 and 2 of its value are blank and nothing when none is, and entry B, gap fill, has none; the frame of A with value `["x", "", ""]`
- **WHEN** the student presses "Check" in A, then fills the blank units and presses "Check" again, and then presses "Check" in B with its inputs empty
- **THEN** the first press sends no request: the units 1 and 2 of A's `View` get `errors` `{1: ["REQUIRED"], 2: ["REQUIRED"]}` as a 400 at those units would give them (R4-S10), focus goes to the first `[aria-invalid="true"]` control, which is scrolled into view and not hidden by the tab bar as R4-S10 says, no banner is shown, the live region is not written, "Check" keeps its label and is enabled, and the typed answers stay
- **AND** the second press calls `check` with the current value and the current content, finds nothing, clears the errors and sends `answerBody(value)` or `{answer: value}` as R4-S4 says
- **AND** a press whose `check` fails first clears a banner or unit errors left by an earlier send (a `check` result of `{}` or `undefined` counts as nothing: the send goes on), and errors that draw no control are the entry's duty: `check` returns only units its `View` marks, and the frame adds no behaviour for the case (its existing path of R4-S17 applies)
- **AND** the press in B sends `{"answer": ["", "", ""]}` at once: an entry with no `check` behaves exactly as R4-S4 says, with "Check" always enabled and blanks sent, and the gap-fill tests are unchanged

#### Scenario: web-student-content/R4-S19 The View stands apart from the banner and "Send"
- **GIVEN** a lesson with a gap-fill, a dropdown and a matching item, at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** each form is shown idle, then with unit messages after a refused send (gap fill has no client `check`: a stubbed 400 `VALIDATION_FAILED` with `errors` `answer[0]` `TOO_LONG`), and then with a banner (a `PUT` answering 500)
- **THEN** without a banner the send row starts `--space-block` below the end of the `View`, the unit messages under a `View` being part of it, for every answer type
- **AND** with a banner the banner starts `--space-block` below the end of the `View` and the send row starts `--space-group` below the banner
- **AND** in a run where each item has a stored result `wrong`, the result block starts `--space-block` below the send row
- **AND** in a run where each stored result is `correct` (R4-S21) there is no send row and no empty space for it: the result block starts `--space-block` below the end of the `View`

#### Scenario: web-student-content/R4-S20 A 400 at `mediaIds[i]` is shown at unit i like a 400 at `answer[i]`
- **GIVEN** an answerable item of a stub entry in a component test over `LessonItemView`, whose `answerBody` returns `{mediaIds}` and whose View marks the unit of each index it receives in `errors` below its three units (the stub has no `teacherChecked`, so its button is "Check"), and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "mediaIds[1]", "code": "INVALID_FORMAT"}]`; in a second run `mediaIds[5]` `INVALID_FORMAT`, in a third `mediaIds` `TOO_LONG` alone, and in a fourth `mediaIds[1]` `INVALID_FORMAT` together with `answer` `TOO_SHORT`
- **WHEN** the student sends
- **THEN** in the first run the View receives `errors` `{1: ["INVALID_FORMAT"]}`, marks its unit 1, the frame focuses the first `[aria-invalid="true"]`, no banner is shown, the typed answer stays, and the mark and its message leave when the next send starts, as R4-S10 says for `answer[i]`
- **AND** in the second run nothing is drawn, so the generic banner of R4-S17 is shown and focus stays on "Check"
- **AND** in the third run `mediaIds` alone maps to nothing and the generic banner of R4-S17 is shown (only the unit paths `answer[i]` and `mediaIds[i]` are read), and in the fourth the `answer` code wins and the changed-item banner of R4-S11 and R4-S16 is shown
- **AND** `answerProblem` of `api/studentLessons.ts` reads `mediaIds[i]` exactly as `answer[i]` (a unit test): the index is a decimal integer of the path, any other shape of path maps to nothing

#### Scenario: web-student-content/R4-S21 A right answer hides the button, after a send and on first load
- **GIVEN** a gap-fill item, in one run sent and re-read with the result `correct`, in a second run loaded with a stored `correct` answer, both with `itemChanged` false
- **WHEN** the result is shown with the inputs holding the checked answer
- **THEN** no submit button is rendered: not a disabled one, no reserved space and no empty wrapper, so the result line starts `--space-block` below the end of the `View`; "Answer again" is shown as R8 says
- **AND** an answer is right while the stored result is `correct`, the item is not `itemChanged`, the frame holds no banner and no unit errors, no take is pending (R4-S28) and the body of the current answer equals the body of the checked one; a send in flight keeps the button (R4-S5)

#### Scenario: web-student-content/R4-S22 Editing brings the button back and restoring the answer hides it
- **GIVEN** the item of R4-S21 with the checked answer "go"
- **WHEN** the student changes the input to "gone", then back to "go", then to "go " with a trailing space
- **THEN** "Check" is shown and enabled for "gone", is not rendered for "go", and is shown for "go ": the answers are compared as typed, with no trimming
- **AND** no request is sent by any of these changes

#### Scenario: web-student-content/R4-S23 A changed item keeps the button
- **GIVEN** a stored `correct` answer whose entry has `itemChanged` true
- **WHEN** the page is shown with the inputs holding that answer
- **THEN** "Check" is shown under the `View`, with the note of R5-S5 in the result block

#### Scenario: web-student-content/R4-S24 A banner or unit errors keep the button
- **GIVEN** a gap-fill item with the checked answer "go" (`correct`), changed to "gone", and a `PUT` answering 500, in a second run 400 `answer[0]` `TOO_LONG`
- **WHEN** the student presses "Check" and then types "go" again
- **THEN** the banner, or the unit message, stays and "Check" stays shown, although the answer equals the checked one, so "Try again" never stands without a button
- **AND** pressing "Check" now sends one `PUT`

#### Scenario: web-student-content/R4-S25 Enter sends nothing while the button is hidden
- **GIVEN** a gap-fill item of one gap answered right, so with no button, and focus in its input
- **WHEN** the student presses Enter
- **THEN** no `PUT` is sent, the result block is unchanged, the live region is not written and focus stays in the input
- **AND** after the student changes the text, Enter sends one `PUT` (R4-S6)

#### Scenario: web-student-content/R4-S26 Focus is never lost when the button goes
- **GIVEN** a send that ends with the result `correct`: with focus on "Check" at the send; in a second run sent by Enter with focus in an input; in a third with focus moved by the student to the "Teachers" link while the request is held; in a fourth by a mouse click that leaves focus on `main` or `<body>`, as in Safari
- **WHEN** the re-read answers and the button is gone
- **THEN** focus is on the result line in the first and fourth runs, stays in the input in the second and stays on "Teachers" in the third; it is never on `<body>`
- **AND** the result line takes this focus through a wrapper with the global focus ring that is not a tab stop (`tabindex="-1"`)

#### Scenario: web-student-content/R4-S27 A right verdict of the teacher hides "Send"
- **GIVEN** a free-text item whose stored answer the teacher marked `correct`
- **WHEN** the page is shown, the student then edits the text, and then restores it
- **THEN** "Send" is not rendered at first, is shown while the text differs and is not rendered again when it is restored, with no request

#### Scenario: web-student-content/R4-S28 A pending take brings "Send" back
- **GIVEN** a photo answer item and a voice recording item, each with a stored answer the teacher marked `correct`, so with no "Send"
- **WHEN** the student adds a second photo that is still uploading beside the attached one, and in a second run presses "Record" (a stored answer offers "Record") and records a take that is not attached yet
- **THEN** "Send" of that item is shown: a take that is not attached never equals the checked answer
- **AND** when the pending photo is removed, so the photos are the checked ones again, "Send" is not rendered

### Requirement: R5 The result view shows the marks and the right answers

An answered item SHALL show its current result once as an icon and a word, the R14 earlier check aside. Gap fill, and types whose result requirement says so, mark each unit in place; other types and the teacher's page draw `AnswerResult` rows. Null or misaligned `marks`, or `itemChanged` (with a note), give neither. A result mark, unlike the error mark of R4, shows only while its unit holds the checked value with no error, and never on a partial result. An edit adds a "previous answer" line.

#### Scenario: web-student-content/R5-S1 The three results are an icon and a word
- **GIVEN** answers entries with the result `correct`, `wrong` and `unchecked` for three items of a test registry whose entries have an `AnswerResult` (a component test; gap fill never has `unchecked`)
- **WHEN** the page is shown, in `en` and in `ru`
- **THEN** the item result is one line under the send row, or under the `View` when the answer is right and no button is shown (R4-S21): the `right` icon at `--icon-size` and "Correct" (Russian «Верно») in `--color-success-text`, the `wrong` icon and "Not correct" («Неверно») in `--color-danger-text`, the `clock` icon and "Waiting for the teacher" («Ждёт проверки учителем») in `--color-neutral-text`, the word at `--text-base` and weight 600, with no fill
- **AND** each result word is visible once for the item: neither a row of the per-unit result nor a mark in place adds a second visible word

#### Scenario: web-student-content/R5-S2 The gap-fill result has a row for every gap
- **GIVEN** a gap-fill item of two gaps answered `["cat", "dog"]` with `marks` `["correct", "wrong"]` and `acceptedAnswers` `[["cat", "kitty"], ["mat", "rug"]]`, `itemChanged` false, and in a second run a gap answered `""` and marked `wrong`
- **WHEN** the lesson page is shown, in `en` and in `ru`
- **THEN** under the item result "Not correct" there is no list "Result per gap"; in the text, the input "Gap 1" is marked correct (a `--border-width-strong` `--color-success-text` border, the `--color-success-background` fill, and after it the `right` icon at `--icon-size-small`, `aria-hidden`) and "Gap 2" is marked wrong (the same with the danger tokens and the `wrong` icon)
- **AND** directly after the icon of "Gap 2", and before the next word of the text, stands "Right answer: mat or rug" (Russian «Правильный ответ: mat or rug») muted at `--text-base`; nothing of the kind follows "Gap 1"; in the second run the empty input is marked wrong and followed by its right answer
- **AND** marking moves no typed text inside an input
- **AND** the `AnswerResult` of gap fill, drawn by the teacher's results page (a component test over `content`, `answer`, `marks`, `acceptedAnswers` and `lang`), is still an ordered list named "Result per gap" («Результат по пропускам») with a row for every gap, whatever the item result: the mark icon at `--icon-size-small`, the hidden word "Correct" or "Not correct", "Gap n" in weight 600 and the answer sent in the content `lang`; a wrong row adds the muted line "Right answer: mat or rug", a correct row adds none, and an empty sent answer shows the label alone, with its right answer when wrong, and no row is a tab stop
- **AND** with a hover pointer, an input under the pointer keeps its success or danger border colour (computed style)

#### Scenario: web-student-content/R5-S3 The right answers of a gap are listed in the content language
- **GIVEN** a wrong gap with `acceptedAnswers` `[["котёнок", "кот", "кошка"]]` in a course whose content language is `ru` with the UI language `en`, and in a second run one accepted answer, and in a third run an accepted answer of 200 characters without spaces at 360 CSS px
- **WHEN** the result is shown, on the lesson page and by the `AnswerResult` of the teacher's results page
- **THEN** both read "Right answer: котёнок, кот или кошка" (the list joined by `Intl.ListFormat` of the content language, type disjunction, in a span with `lang="ru"`), the second run "Right answer: кот", and the third wraps without a horizontal scroll
- **AND** the answers are never clipped or ended with an ellipsis, they are shown as plain text, and a correct gap shows no right answer
- **AND** a wrong gap, dropdown gap or word-box gap whose accepted list is empty is marked wrong with no right-answer text

#### Scenario: web-student-content/R5-S4 Units that do not line up, or marks that are null, show the item result alone
- **GIVEN** gap fill over content with two gaps (component and unit tests, one case per row): `marks` null; `marks` of one element; `acceptedAnswers` null; `acceptedAnswers` of three arrays; checked `answer` of one string; `marks` not an array; `marks` `["correct", 5]`; `acceptedAnswers` `[["a"], "b"]`; `answer` null; all of them null
- **WHEN** the `AnswerResult`, and the `View` given the same data as its checked result, are rendered for each case
- **THEN** the `AnswerResult` renders nothing and the `View` marks no gap and shows no right answer, and neither throws, so the lesson page keeps the inputs and shows the item result line alone (and the note, if `itemChanged` is true)
- **AND** with `marks` `["correct", "wrong"]`, `acceptedAnswers` of two arrays and `answer` of two strings the `AnswerResult` renders the rows and the `View` the marks of R5-S2

#### Scenario: web-student-content/R5-S5 A changed item shows a note
- **GIVEN** an entry with `itemChanged` true, `marks` and `acceptedAnswers` of one gap and `answer` of one string, while the item now has two gaps, and in a second run the item now has one gap, the same as the stored answer
- **WHEN** the page is shown
- **THEN** a neutral status message with the `info` icon and `role="status"`, "The teacher changed this item after your answer." (Russian «Учитель изменил этот элемент после вашего ответа.»), stands above the result block in both runs
- **AND** both runs show the item result line, no rows, no mark and no right answer, although in the second the units line up; the inputs show the stored answer, in the first run fitted to two gaps (the second empty)
- **AND** with `itemChanged` false no note is shown

#### Scenario: web-student-content/R5-S6 The result belongs to the stored answer, not to what is typed
- **GIVEN** the item of R5-S2 shown with its result, and the student then types "dogs" into "Gap 2" without sending, restores "dog", types "dog " with a trailing space, then "cats" into "Gap 1", then "dogs" into "Gap 2", and presses "Check"
- **WHEN** each of these happens
- **THEN** a gap whose text differs from the checked one, by a trailing space too, has no mark and no right answer, and the other gap keeps its own; restoring the text brings the mark and the right answer back with no request; the result line does not change and the live region is not written
- **AND** while some gap differs, the first line of the result block is "Result of your previous answer" (Russian «Результат предыдущего ответа»), muted (`--color-text-muted`) at `--text-base`, with no role and no live region, and it is absent while every gap holds its checked text; the result line and comment below keep their full colour
- **AND** after the press of "Check" the line stays with the old block while the request is in flight and is gone when the new result is shown

#### Scenario: web-student-content/R5-S7 The result fits a phone screen in Russian
- **GIVEN** a gap-fill item of 25 gaps all wrong with accepted answers of 20 characters each, in `ru`, and in a second run in `en`
- **WHEN** the result is shown at 360 and 320 CSS px
- **THEN** every gap is marked wrong, the inputs, their icons and the lines «Правильный ответ: …» wrap inside the column and are not clipped, the item result «Ждёт проверки учителем» or «Неверно» wraps whole, and the page has no horizontal scroll
- **AND** no mark and no right answer is a tab stop

#### Scenario: web-student-content/R5-S8 A malformed language and an unknown result never break the result
- **GIVEN** a wrong gap with `acceptedAnswers` `[["cat", "kitty"]]` and a content `lang` that is malformed (`"e n"`), the UI language `en`, and in a second run an answers entry whose `result` is the string `"other"`
- **WHEN** the result is shown, on the lesson page and by the `AnswerResult`
- **THEN** in the first run the right answers are listed with the format of the UI language ("Right answer: cat or kitty") and nothing throws
- **AND** in the second run no item result line is shown, the rest of the item is shown as usual, and nothing throws

#### Scenario: web-student-content/R5-S9 The row text starts where the result word starts
- **GIVEN** answered gap-fill, dropdown and matching items with a `correct` and a `wrong` mark in each on the teacher's results page, and on the student's lesson page those of them whose type shows rows there, at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the result is shown
- **THEN** in every row every line (the label line, matching's "Your match" line and, for a wrong mark, the right-answer line) starts at the same horizontal position as the word of the item result line above the rows
- **AND** each row's mark icon stays at `--icon-size-small` and is centred under the icon of the item result line

#### Scenario: web-student-content/R5-S10 A changed gap-fill item shows no rows
- **GIVEN** (Playwright against the real backend) a gap-fill item of two gaps answered `["cat", "dog"]`, and the teacher then swaps the two gaps, so the counts still line up
- **WHEN** the student opens the lesson
- **THEN** the note of R5-S5 and the item result line are shown, with no list "Result per gap", no mark on either input and no "Right answer" text
- **AND** the two inputs still hold "cat" and "dog"

#### Scenario: web-student-content/R5-S11 The previous-answer line for every kind of result
- **GIVEN** in turn: a right answer (R4-S21); a partial `correct` result with a failed re-read (R4-S9); a free-text answer waiting for the teacher with a comment; and an entry with `itemChanged` true
- **WHEN** the student edits the answer
- **THEN** in the first three the line of R5-S6 is first in the result block, above the result line, and the rest of the block is unchanged; in the first two "Check" is back (R4-S22), and restoring the answer removes the line and hides it again
- **AND** in the first, a gap fill of two right gaps, only the edited gap loses its mark
- **AND** with `itemChanged` true only the note of R5-S5 is shown, with no previous-answer line

#### Scenario: web-student-content/R5-S12 A unit error wins over the mark
- **GIVEN** the item of R5-S2 shown with its marks, both inputs unchanged, and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[1]", "code": "TOO_LONG"}]`
- **WHEN** the student presses "Check", and later presses it again with the `PUT` held
- **THEN** after the 400 "Gap 2" shows the error of R4-S10 (`aria-invalid`, its message, focus) and no mark, mark icon or right answer, and "Gap 1" keeps its mark
- **AND** typing another text and restoring "dog" leaves the error and no mark; when the next send starts the error goes and, the text being the checked one, the mark and right answer of "Gap 2" are back

#### Scenario: web-student-content/R5-S13 Held-back marks and a partial result show no mark
- **GIVEN** an answered gap-fill item whose entry has `marks` null and `acceptedAnswers` null (the backend holds them back while attempts are left), and in a second run an item with marks shown whose new send answers 200 and whose re-read fails, then succeeds on "Try again"
- **WHEN** each result is shown
- **THEN** in the first run the inputs look as before a send, with no icon, hidden word or right answer, and the result line stands alone, with no list
- **AND** in the second run, after the failed re-read, no input is marked (the older marks belong to an older send) and the partial result of R4-S9 is shown; after "Try again" succeeds the marks and right answers of the new read are shown

#### Scenario: web-student-content/R5-S14 A send keeps the marks of the unchanged units
- **GIVEN** the item of R5-S2 with "Gap 2" changed to "dogs", and in separate runs: the `PUT` held; the `PUT` answering 500; the `PUT` answering 200 and the re-read bringing both gaps `correct`
- **WHEN** the student presses "Check"
- **THEN** while the request is held "Gap 1" keeps its mark and "Gap 2" has none, and after the 500 the same holds with the banner
- **AND** after the 200 and the re-read both inputs are marked from the new read at once

#### Scenario: web-student-content/R5-S15 "Answer again" clears the marks and a locked item keeps them readable
- **GIVEN** the item of R5-S2 shown with its marks, and in a second run the same entry with `locked` true
- **WHEN** in the first run the student confirms "Answer again" and the delete answers 204, and in the second the page is shown
- **THEN** in the first run the empty inputs have no mark, icon, hidden word or right answer, and no accessible description from them
- **AND** in the second run the inputs are disabled and dimmed, each still has its mark, and the icons and the right answer are not dimmed

#### Scenario: web-student-content/R5-S16 What a screen reader gets from a mark
- **GIVEN** the item of R5-S2, in `en` and in `ru`, in a course whose content language is the other of the two
- **WHEN** the inputs are read by their accessible name and description
- **THEN** the names are "Gap 1" and "Gap 2" (Russian «Пропуск 1», «Пропуск 2»), as without marks; the description of "Gap 1" is "Correct" («Верно») and that of "Gap 2" is "Not correct" («Неверно») followed by "Right answer: mat or rug"
- **AND** no input has `aria-invalid`, the icons are `aria-hidden`, no element of a mark has `role="alert"` or a live region, the page has the same live regions as without marks, and the marks add no tab stop
- **AND** for every type that marks in place, inside a content paragraph too, the hidden word and the "Right answer" words carry the UI language as `lang`, and the right answers that are content stand in a span with the content `lang`

#### Scenario: web-student-content/R5-S17 Focus and the caret stay when a mark goes and returns
- **GIVEN** (Playwright) the item of R5-S2 with focus in "Gap 2" and the caret after "do"
- **WHEN** the student types "x", then removes it
- **THEN** after "x" the input reads "doxg", its mark and right answer are gone, and the same input element keeps focus with the caret after "x"
- **AND** after the removal the mark and right answer are back and focus and caret are still in that input

#### Scenario: web-student-content/R5-S18 A reload shows the marks, and a preview shows none
- **GIVEN** (Playwright against the real backend) a gap-fill item in a course whose content language is `ru`, answered wrongly in one gap, UI language `en`
- **WHEN** the student reloads the lesson, and the teacher opens the lesson preview and the student's results page
- **THEN** after the reload the inputs hold the stored texts and are marked as after the send, the right answer in a span with `lang="ru"`
- **AND** the preview shows no mark, right answer or result, and the results page shows the rows of R5-S2 and no mark on any control

#### Scenario: web-student-content/R5-S19 A type that does not mark in place keeps its result under the word
- **GIVEN** (a component test) answered items of a stub type whose `AnswerResult` draws a list and whose entry does not mark in place, and of gap fill, on one lesson page
- **WHEN** the page is shown
- **THEN** the stub item shows its list under the result word and its `View` is given no checked result, and the gap-fill item shows marks and no list

### Requirement: R6 The teacher's verdict and comment on the result

A correct or wrong result the teacher checked SHALL show a line under the result word saying so, with its date. A teacher's comment SHALL show after the rows in the result block, with its date, whatever the result is. Both are plain text, never clipped, never repeat the result word, and are about the current review only. A new send removes them; the old review is then the earlier check (R14). The comment text is at most 50ch wide (about 80 characters a line).

#### Scenario: web-student-content/R6-S1 A checked result shows the verdict line under the word
- **GIVEN** (a component test, browser time zone UTC, UI language `en`) free-text answers entries with `result` `wrong`, `checkedAt` "2026-12-21T09:30:00Z", and with `result` `correct` and the same `checkedAt`
- **WHEN** the page is shown
- **THEN** under "Not correct" (and under "Correct") a paragraph reads "Checked by your teacher on December 21, 2026" at `--text-base`, weight regular, in `--color-text-muted`, starting at the horizontal position of the result word (the offset of web-student-content/R5-S9)
- **AND** the result word is shown once and the paragraph holds neither "Correct" nor "Not correct"

#### Scenario: web-student-content/R6-S2 A comment follows the rows in a box
- **GIVEN** a gap-fill entry of two gaps with `marks` `["correct", "wrong"]`, `checkedAt` null, `comment` "Check the second gap", `commentedAt` "2026-12-22T18:00:00Z", UI language `en`, time zone UTC, and in a second run the same comment on an item of a type that shows rows (a component test)
- **WHEN** the page is shown
- **THEN** the gap-fill block reads, in this order, the item result "Not correct" and then a box with the label "Comment from your teacher on December 22, 2026" and the text "Check the second gap", with no list "Result per gap" between them (the gaps carry the marks, R5-S2); in the second run the rows stand between the item result and the box
- **AND** the box has the `--color-surface-sunken` fill, `--radius`, padding `--space-group`, no border, no shadow and no side bar, the text is `--text-base` in `--color-text` and the label is muted, and no "Checked by your teacher" line is shown

#### Scenario: web-student-content/R6-S3 No verdict line without a teacher's check
- **GIVEN** entries (a unit test, one case per row): `result` `correct` with `checkedAt` null (auto-checked); `unchecked` with `checkedAt` "2026-12-21T09:30:00Z"; `wrong` with `checkedAt` ""; `wrong` with `checkedAt` 5 (not a string); `wrong` with `checkedAt` absent; `result` "other" with a `checkedAt`
- **WHEN** each is rendered
- **THEN** no case shows a "Checked by your teacher" line, the `unchecked` case reads "Waiting for the teacher" alone, the "other" case shows no result line (web-student-content/R5-S8) and nothing throws

#### Scenario: web-student-content/R6-S4 The comment shows for every result and when the item changed
- **GIVEN** entries with a comment "Well done" and `commentedAt` null, with `result` `unchecked`, `correct` (auto-checked, `checkedAt` null) and `wrong`, and a gap-fill entry with `itemChanged` true, `result` `wrong`, `checkedAt` "2026-12-21T09:30:00Z" and a comment, and an entry with an unknown `result` "other" and a comment
- **WHEN** the page is shown
- **THEN** each shows its box with the label "Comment from your teacher" (no date) and "Well done", the `unchecked` one under "Waiting for the teacher" and with no verdict line
- **AND** the changed item shows the note, the result line, the verdict line "Checked by your teacher on December 21, 2026" (the teacher checked the stored answer), no rows and no marks (web-student-content/R5-S5) and the comment box
- **AND** the "other" entry shows no result line and no verdict line, and shows the comment box

#### Scenario: web-student-content/R6-S5 A blank comment and a malformed date never break the result
- **GIVEN** entries with `comment` null, "", "   \n ", and 7 (not a string); entries with `checkedAt` "not a date" and `commentedAt` "31.31.2026" with a comment; the UI language `en`
- **WHEN** each is rendered
- **THEN** a missing, blank or non-string comment shows no box and no label
- **AND** `checkedAt` "not a date" on a `wrong` result shows the line "Checked by your teacher" without a date, and the comment with `commentedAt` "31.31.2026" shows the label "Comment from your teacher" without a date and the text
- **AND** nothing throws and the result word is shown as usual

#### Scenario: web-student-content/R6-S6 Dates are shown in the browser's time zone
- **GIVEN** `checkedAt` and `commentedAt` "2026-12-21T23:30:00Z", the browser time zone Pacific/Auckland (Playwright `timezoneId`), UI language `en`, and a second run with time zone UTC
- **WHEN** the page is shown
- **THEN** the first run reads "Checked by your teacher on December 22, 2026" and "Comment from your teacher on December 22, 2026", the second the 21st
- **AND** neither shows a time of day

#### Scenario: web-student-content/R6-S7 A long comment is kept whole as text
- **GIVEN** a comment of 2000 characters with line breaks, an emoji, a 60-letter word without spaces, the text `<b>bold</b> **x** https://example.com`, at 360 CSS px
- **WHEN** the page is shown
- **THEN** the text is complete in the box with its line breaks, the long word breaks inside the box, the markup, the asterisks and the address appear as typed (no bold, no link, no new element, no tab stop), the box is no wider than the column, the page has no horizontal scroll, and no part is clipped or ended with an ellipsis
- **AND** the box has no `lang` attribute

#### Scenario: web-student-content/R6-S8 A new send removes the verdict and the comment
- **GIVEN** (Vitest) a free-text item shown with "Not correct", the verdict line and a comment, and the student sends a new answer, the PUT answered 200 and the re-read answer having `result` `unchecked`, `checkedAt`, `comment` and `commentedAt` null and `previous` holding that verdict and comment (backend answers R13, R21, R22), and in a second run `previous` null
- **WHEN** the student presses "Send" and the answers are read again
- **THEN** during the request the old block stays with `aria-busy` as web-student-content/R4-S5 says, and after the re-read the block reads "Waiting for the teacher" with no current verdict line and no comment box, followed by the earlier check of R14 with the old verdict and comment; in the second run it reads "Waiting for the teacher" alone
- **AND** when the PUT answers 200 but the re-read fails, the partial result line shows alone, with no stale verdict line, no box and no earlier check

#### Scenario: web-student-content/R6-S9 The student sees the teacher's verdict and comment from the real backend
- **GIVEN** (Playwright against the real backend) a student who answered a free-text item, and the teacher then sets the result `wrong` and the comment "See the second sentence" for that answer through the teacher's endpoints (answers R10, R12)
- **WHEN** the student opens the lesson
- **THEN** the item shows "Not correct", the line "Checked by your teacher on" and the date of the check, computed in the test with the same `Intl.DateTimeFormat` options (`dateStyle: 'long'`, UI language) in the browser's time zone, and the comment box with "See the second sentence" and its date
- **AND** after the student sends a new answer the block reads "Waiting for the teacher" with no current verdict line and no comment box, and the earlier check of R14 shows "Not correct", "Checked on" with that date and the comment "See the second sentence"

#### Scenario: web-student-content/R6-S10 A long comment keeps a readable line length
- **GIVEN** (Playwright against the real backend, desktop 1280x800, UI language `en` in one run and `ru` in another) a free-text answer with the teacher's comment of several long sentences, about 900 characters in paragraphs
- **WHEN** the student opens the lesson
- **THEN** the comment text is no wider than `50ch` of its own font
- **AND** the box still spans the full text column as web-student-content/R7-S2 says, with the fill and padding of web-student-content/R6-S2

### Requirement: R7 The verdict and the comment in Russian, on phones and by keyboard
With the UI language `ru` the verdict line and the comment SHALL read in Russian in neutral tone (`design-code.md` "Copy and languages"). They SHALL fit 360 and 320 CSS px and 200% zoom in both languages, add no tab stop, heading, ARIA role or live region, and read in the order of the result word, the verdict line, the rows and the comment.

#### Scenario: web-student-content/R7-S1 The verdict and the comment read in Russian
- **GIVEN** the UI language `ru`, the browser time zone UTC, a free-text entry `wrong` with `checkedAt` "2026-12-21T09:30:00Z", `comment` "Проверьте второе предложение" and `commentedAt` "2026-12-22T18:00:00Z", and in a second run `checkedAt` "not a date", `commentedAt` null
- **WHEN** the page is shown
- **THEN** the first run reads «Неверно», «Проверено учителем: 21 декабря 2026 г.», the label «Комментарий учителя от 22 декабря 2026 г.» and the text
- **AND** the second run reads «Проверено учителем» and the label «Комментарий учителя», and no text of the lines is English

#### Scenario: web-student-content/R7-S2 The verdict and the comment fit a phone in both languages
- **GIVEN** the UI language `en` in one run and `ru` in another, at 360 and 320 CSS px and at 200% zoom, an answered item with a verdict, the date line and a comment of 2000 characters with a 60-letter word without spaces
- **WHEN** the page is shown
- **THEN** the verdict line wraps under the word's offset, the box fills the column, the text wraps, nothing is clipped, the page has no horizontal scroll, and the last answer is not hidden by the fixed tab bar

#### Scenario: web-student-content/R7-S3 No new tab stop, role or announcement, and the reading order
- **GIVEN** a lesson page with a teacher-checked answer with a comment, once with the keyboard and once as the accessibility tree
- **WHEN** the student tabs through the page, and a re-send runs
- **THEN** the tab order is the same as for the same page without the verdict and the comment, and no tab stop is inside the result block
- **AND** the verdict line and the comment have no heading and no `role` of their own, the DOM order is the result word, the verdict line, the rows and the comment
- **AND** the live region announces only the result word after the send, and no new live region exists

### Requirement: R8 A student starts one item again, and an item in sent homework is read-only

An answered item that is not locked SHALL have a muted "Answer again" button after its result block. It opens a confirmation dialog; confirming sends `DELETE .../items/<itemId>/answer`, and the item can be answered again. An answers entry with `locked` true, or a 409 `HOMEWORK_LOCKED` on a send or a restart, SHALL make the item read-only, with no submit button and no "Answer again", and the line "This item is in homework you sent". A failed request shows its error in the dialog.

#### Scenario: web-student-content/R8-S1 "Answer again" stands after the result block of an answered item that is not locked
- **GIVEN** a lesson with a titled gap-fill item "Colours" answered with a stored `wrong` result, a gap-fill item with no title answered with a stored `wrong` result, a gap-fill item with no stored answer, a theory item, and a gap-fill item whose entry has `locked` true; at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the page is shown
- **THEN** "Colours" and the untitled item each have one muted word button "Answer again" (Russian «Ответить заново») inside the form, after the result block and `--space-group` below it, start-aligned at its natural width at both widths, with no icon; "Check" stays the only primary button of the item (R4-S1) and its width and place are unchanged
- **AND** the accessible name of the button of "Colours" is "Answer again: Colours" (Russian «Ответить заново: Colours») and that of the untitled item is "Answer again"
- **AND** the item with no stored answer, the theory item and the locked item have no such button, and nor has an item while its send or its answers read is in flight, or while the frames are held (R4-S14)
- **AND** in a run where a send answered 400 `answer` (R4-S11) and the student presses "Reload" with the answers read held, the button is not shown while the read is in flight, and a restart dialog opened before the remount and confirmed during the read reports nothing to the new frame (the lesson button and the item stay in step)
- **AND** an item answered right (R4-S21) has "Answer again" after its result block and no primary button

#### Scenario: web-student-content/R8-S2 The dialog names what is removed, and Cancel changes nothing
- **GIVEN** the answered item "Colours" of R8-S1 with its result shown, in `en`
- **WHEN** the student presses "Answer again", and then presses "Cancel", in a second run presses Escape, and in a third run presses the head close button
- **THEN** a modal dialog titled "Answer this item again?" opens with the text "Your answer, the teacher's check and the comment will be removed. This cannot be undone. Then you can answer the item again." followed by a second paragraph "Any earlier check by your teacher will be removed too.", a head close button, a secondary "Cancel" (Russian «Отмена») with the first focus, and after it a danger "Answer again"; no request is sent
- **AND** in each of the three runs the dialog closes, focus returns to the "Answer again" button, the typed answer and the result block are as they were, and no request is sent

#### Scenario: web-student-content/R8-S3 While the delete runs the dialog stays open
- **GIVEN** the dialog of R8-S2 open and the `DELETE` held
- **WHEN** the student presses the danger "Answer again", then presses Escape (twice in Chrome), then presses the head close button and "Cancel"
- **THEN** the danger button reads "Removing…" (Russian «Удаление…») with `aria-busy="true"` and is natively disabled with its width unchanged, "Cancel" and the head close button are natively disabled, and the dialog stays open and modal after every Escape, the second included
- **AND** exactly one `DELETE .../items/<itemId>/answer` is sent, with the CSRF header and no body

#### Scenario: web-student-content/R8-S4 A 204 gives the item back unanswered and leaves the rest of the page as it is
- **GIVEN** the dialog of R8-S2 open, the item "Colours" with a stored answer, a result block, marks and right answers, a second answered item with a typed, unsent change, and the `DELETE` answering 204
- **WHEN** the student confirms
- **THEN** the dialog closes, the inputs of "Colours" are empty and editable, its result block and "Answer again" are gone, "Check" is enabled, and focus is on its "Check"
- **AND** in a second run "Colours" was answered right and had no button (R4-S21): after the 204 "Check" is shown again and has focus
- **AND** the live region of "Colours" reads "Answer removed. You can answer again." (Russian «Ответ удалён. Вы можете ответить снова.»), written after being cleared
- **AND** no `GET` of the lesson or of the answers is sent, and the second item keeps its typed text and its result; sending "Colours" now sends a `PUT` as R4-S4 says

#### Scenario: web-student-content/R8-S5 A failed delete shows its error in the dialog and keeps focus there
- **GIVEN** the dialog of R8-S2 open, the `DELETE` answering 500, and in a second run failing at the network
- **WHEN** the student confirms
- **THEN** in each run the dialog stays open and shows a danger message "The answer could not be removed. Try again." (Russian «Не удалось удалить ответ. Попробуйте ещё раз.») with `role="alert"` below its buttons, with no server text, the danger button is idle again with its label "Answer again" and focus is on it, and "Cancel" and the head close button are enabled
- **AND** the item behind the dialog is unchanged, and a second press on the danger button clears the message and sends the request again; its 204 ends as R8-S4 says

#### Scenario: web-student-content/R8-S6 A 404 on the delete is read again to tell a closed lesson from a lost item
- **GIVEN** the dialog of R8-S2 open, the `DELETE` answering 404, and the re-read of the lesson answering 404 in the first run, 200 in the second (the item is gone or no longer answerable, and the lesson is there) and a server error or a network failure in the third
- **WHEN** the student confirms
- **THEN** in the first run the dialog is gone and the page shows the not-available state of R3-S9, with focus on the h1
- **AND** in the second run the dialog closes, the lesson and the answers are read again as "Reload" does (R4-S11), the page shows them with the item as the re-read says (or without it), and focus is on the h1; the student is never left in a dialog whose retry cannot succeed
- **AND** in the third run the dialog stays open with the message of R8-S5 (a failed re-read is not read as a closed lesson)

#### Scenario: web-student-content/R8-S7 A 409 on the delete locks the item
- **GIVEN** the dialog of R8-S2 open for an item whose homework has just been sent from another tab, and the `DELETE` answering 409 `HOMEWORK_LOCKED`
- **WHEN** the student confirms
- **THEN** the dialog closes and the item shows the locked state of R8-S8 with its stored answer and result block as they were, and focus is on the line of that state (R8-S9)
- **AND** the lesson page shows no banner and no other message, and no `GET` is sent

#### Scenario: web-student-content/R8-S8 A locked item is read-only with one line
- **GIVEN** `GET .../answers` holding an entry with `locked` true for a gap-fill item with the result `wrong` and its marks, an entry with `locked` false, an entry without a `locked` property, and a gap-fill item of the same homework with no entry; in `en`, and in a second run in `ru`
- **WHEN** the page is shown
- **THEN** the locked item shows its `View` with every input natively disabled (`--opacity-disabled`) and holding the stored answer, and no "Check" and no "Answer again"; in the place of the send row it shows the neutral status line "This item is in homework you sent" (Russian «Этот элемент входит в отправленное домашнее задание», with U+00A0 after «в») with the info icon, `role="status"`, `--space-block` below the `View`, and its result block `--space-block` below the line
- **AND** the entries with `locked` false and without the property show the normal frame of R4 and "Answer again", and the item with no entry shows the normal frame with "Check", as an unanswered item does
- **AND** the locked item has no tab stop, and when the answers read failed the frames are held as R4-S14 says, with no line

#### Scenario: web-student-content/R8-S9 A 409 on a send switches the item to the locked state
- **GIVEN** a gap-fill item with no stored answer in sent homework, with an answer typed, and a `PUT` answering 409 `HOMEWORK_LOCKED`; in a second run an answered item that was not locked when the page loaded, with its answer changed
- **WHEN** the student presses "Check"
- **THEN** the item shows the locked state of R8-S8 at once: the `View` is disabled and holds the typed text, "Check" and "Answer again" are gone, the line "This item is in homework you sent" is shown, and the second run's result block stays; no banner is shown and no `GET` is sent
- **AND** focus moves to the line (a focusable wrapper that is not a tab stop), never to `<body>`, and no second send is possible, as the item has no "Check"
- **AND** a re-read after a 200, or the "Try again" re-read of R4-S9, that returns the entry with `locked` true is treated like the 409: the locked line is shown and focus goes to its wrapper, never to `<body>`
- **AND** the item frame reports its change to the page at once, so that a stored answer the frame has sent or has locked is counted as the lesson button of R9-S1 needs; the page does no read of its own and the frame reports the change

### Requirement: R9 A student starts the lesson again, in Russian, on phones and by keyboard

The lesson page SHALL have a muted "Start the lesson again" button after its last part while at least one stored answer is not locked. It opens a confirmation dialog; confirming sends `DELETE .../lessons/<lessonId>/answers`, then reads the lesson and the answers again; answers of locked items stay. Both restarts (R8, R9) SHALL read in Russian, fit 360 CSS px and work by keyboard. A failed request shows its error in the dialog.

#### Scenario: web-student-content/R9-S1 The lesson button shows only when there is an answer that can be removed
- **GIVEN** a lesson with two answered items, in runs: (a) both unlocked, (b) one unlocked and one locked, (c) both locked, (d) no stored answer, (e) the answers read failed, (f) as (a) after the student removed the first answer by R8-S4 and then the second, (g) as (d) after the student sent one answer (200) and then removed it by R8-S4, and (h) as (b) after a 409 on a send or on a restart locked the unlocked item; at 1280 CSS px and in a second run of (a) at 360 CSS px
- **WHEN** the page is shown
- **THEN** in (a) and (b) one muted word button "Start the lesson again" (Russian «Начать урок заново») stands after the last part, `--space-section` below it, start-aligned at its natural width, with no icon and no other button of the page changed
- **AND** in (c), (d) and (e) the button is not rendered, and in (f) it is there after the first removal and gone after the second, in (g) it is absent at first, there once the answer is sent and gone after the removal, and in (h) it is there at first and gone after the 409, each with no reload
- **AND** an empty lesson (R3-S2) shows no such button

#### Scenario: web-student-content/R9-S2 The dialog says what is kept, and Cancel changes nothing
- **GIVEN** the lesson of R9-S1 (b), in `en`
- **WHEN** the student presses "Start the lesson again", and then presses "Cancel", in a second run Escape, and in a third run the head close button
- **THEN** a modal dialog titled "Start the lesson again?" opens with the text "All your answers in this lesson, the teacher's checks and comments will be removed. Answers of items in homework you sent are kept. This cannot be undone." followed by a second paragraph "Any earlier check of a removed answer will be removed too.", a head close button, a secondary "Cancel" with the first focus, and after it a danger "Start the lesson again"
- **AND** in each run the dialog closes, focus returns to the lesson button and nothing has changed and no request is sent

#### Scenario: web-student-content/R9-S3 A 204 reads the lesson and the answers again
- **GIVEN** the lesson of R9-S1 (b) with an unlocked answered item, a locked answered item, an unanswered item with a typed, unsent text, the dialog open and the `DELETE` held, then answering 204
- **WHEN** the student confirms, and the lesson and answers reads that follow answer
- **THEN** while held the danger button reads "Removing…" (Russian «Удаление…») with `aria-busy="true"`, natively disabled with its width unchanged, "Cancel" and the head close button are natively disabled, the dialog stays open after Escape (twice in Chrome), and exactly one `DELETE .../lessons/<lessonId>/answers` is sent
- **AND** after the 204 the dialog closes, one `GET` of the lesson and one of the answers are sent, the frames are shown again from them: the unlocked item is empty and answerable with its "Answer again" and result gone, the locked item keeps its answer, result block and line, and the typed, unsent text is gone
- **AND** the lesson button is gone when no unlocked answer is left (R9-S1), focus is on the h1, and a page-level status region, always rendered, reads "Your answers are removed." (Russian «Ваши ответы удалены.»)
- **AND** a re-read that fails shows the failure state of R3-S10, with focus on its "Try again"

#### Scenario: web-student-content/R9-S4 A failed delete shows its error in the dialog and keeps focus there
- **GIVEN** the dialog of R9-S2 open, the `DELETE` answering 500, in a second run failing at the network, in a third run answering 404 while the lesson read answers 200, in a fourth run answering 404 while the lesson read answers 404, and in a fifth run answering 404 while the lesson read fails with a server error
- **WHEN** the student confirms
- **THEN** in the first, second and fifth runs the dialog stays open and shows the danger message "The answers could not be removed. Try again." (Russian «Не удалось удалить ответы. Попробуйте ещё раз.») with `role="alert"` below its buttons, with no server text, and focus is on the danger button, which is idle again with its label; nothing behind the dialog has changed, and a second press sends the request again
- **AND** in the third run the dialog closes, the lesson and the answers are read again as "Reload" does (R4-S11), and focus is on the h1
- **AND** in the fourth run the dialog is gone and the page shows the not-available state of R3-S9, with focus on the h1

#### Scenario: web-student-content/R9-S5 Both restarts read in Russian
- **GIVEN** the UI language `ru`, the lesson of R9-S1 (a) with "Colours" titled, and the `DELETE` answering 500 in a second run
- **WHEN** the student opens and confirms the item restart, and then the lesson restart
- **THEN** the buttons read «Ответить заново» (name «Ответить заново: Colours») and «Начать урок заново»; the item dialog reads «Ответить на этот элемент заново?», «Ваш ответ, проверка учителя и комментарий будут удалены. Это нельзя отменить. После этого вы сможете ответить на элемент снова.» with the second paragraph «Прежняя проверка учителя, если она есть, тоже будет удалена.», «Отмена» and «Ответить заново»; the lesson dialog reads «Начать урок заново?», «Все ваши ответы в этом уроке, проверки и комментарии учителя будут удалены. Ответы на элементы из отправленного домашнего задания сохранятся. Это нельзя отменить.» with the second paragraph «Прежняя проверка удаляемого ответа, если она есть, тоже будет удалена.», «Отмена» and «Начать урок заново», each with U+00A0 after «и», «в», «на» and «из»; the busy label reads «Удаление…»
- **AND** the messages read «Ответ удалён. Вы можете ответить снова.», «Ваши ответы удалены.», «Не удалось удалить ответ. Попробуйте ещё раз.» and «Не удалось удалить ответы. Попробуйте ещё раз.», and no text of the restarts is English

#### Scenario: web-student-content/R9-S6 Both restarts fit a phone in both languages
- **GIVEN** the lesson of R9-S1 (a) with an item title of 100 characters and a result, in `en` and in `ru`, at 360 CSS px and 320 CSS px, with the tab bar below
- **WHEN** the page is shown, each dialog is opened, and the dialog error of R8-S5 and R9-S4 is shown
- **THEN** each dialog fits the screen with its text and error wrapping and not clipped, its buttons stacked, "Cancel" first and the danger button after it, `--space-button-gap` apart and not touching the text, and the page has no horizontal scroll
- **AND** "Answer again" and "Start the lesson again" are not hidden by the tab bar when focused (WCAG 2.4.11), the item button wraps its name rather than overflow, and the locked line of R8-S8 wraps in `ru`

#### Scenario: web-student-content/R9-S7 Both restarts work by keyboard
- **GIVEN** the lesson of R9-S1 (a) with a result shown for one gap-fill item, in `en`
- **WHEN** the student tabs through the page, presses Enter on "Answer again", tabs inside the dialog, presses Escape, opens it again and confirms, and later opens the lesson dialog and presses Escape twice with a request held
- **THEN** the order on the page is the back link (wide only), then for the answered item its inputs, its "Send" and its "Answer again", then the next items, and last "Start the lesson again"; no result row, message, live region or locked line is a tab stop
- **AND** in a dialog Tab goes from the head close button to "Cancel" to the danger button and back, focus cannot leave the dialog, and Escape on an idle dialog closes it and returns focus to the button that opened it
- **AND** a failure leaves focus on the danger button, a success of the item restart puts it on that item's "Send" (R8-S4) and a success of the lesson restart on the h1 (R9-S3), never on `<body>`, and a second Escape while the request is held keeps the dialog open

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

### Requirement: R14 The student sees the earlier check
The student's lesson page and homework page SHALL show an answer's `previous` review (`answers` R22) last in the result block, after the current comment and before "Answer again", in a group titled "Earlier check by your teacher": the date of the answer it was about, the verdict and the comment, each only when there; nothing under the condition of web-course-students R14. It stays while the answer is edited, sent or locked, and goes when the answer is removed.

#### Scenario: web-student-content/R14-S1 After a resubmit the earlier check shows without a reload
- **GIVEN** (Vitest, browser time zone UTC, UI language `en`) a free-text item shown with "Not correct" and the teacher's comment "Say it slowly", a `PUT` answered 200, and the re-read answering `unchecked`, `checkedAt`, `comment` and `commentedAt` null and `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`
- **WHEN** the student changes the text and presses "Send"
- **THEN** with no reload the block reads "Waiting for the teacher" and then a group named "Earlier check by your teacher" with "For the answer sent December 20, 2026", "Not correct" with its icon, "Checked on December 21, 2026", "Comment from December 22, 2026" and "Say it slowly"
- **AND** "Answer again" stands after the block

#### Scenario: web-student-content/R14-S2 A verdict only, a comment only, and nothing
- **GIVEN** (Vitest) stored answers whose `previous` has only a verdict, only a comment (`result` and `checkedAt` null), is null, is a string, and is `{result: "other", comment: "  "}`
- **WHEN** the lesson page is shown
- **THEN** the first group has no comment label and the second no verdict word, icon or "Checked on"
- **AND** the other three show their result block as before, with no group and no error

#### Scenario: web-student-content/R14-S3 The earlier check stands beside a new verdict and comment
- **GIVEN** (Vitest) a stored answer with `result` `correct`, a `checkedAt`, `comment` "Much better" and a `commentedAt`, and `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`
- **WHEN** the lesson page is shown
- **THEN** the block reads, in DOM order, "Correct", the current verdict line, the comment box with "Much better" and then the group with "Not correct" and "Say it slowly"; "Answer again" follows the block

#### Scenario: web-student-content/R14-S4 The block stays while the answer is edited, sent, changed or locked
- **GIVEN** (Vitest) stored answers with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`: one whose text the student then changes without sending, one whose `PUT` is held, one with `itemChanged` true, one with `locked` true
- **WHEN** each is shown
- **THEN** the group is shown in all four: with the typed change below "Result of your previous answer" and keeping its own "For the answer sent" line, with the held send inside the `aria-busy` block, and with the changed item and the locked item unchanged

#### Scenario: web-student-content/R14-S5 The homework page
- **GIVEN** (Vitest) a `returned` homework with a `redo` item checked `wrong` with a comment and `previous` null, and an answered item of a closed lesson with `previous` set; in a second run a `completed` homework with an answer with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`, and in the first run a `PUT` answered 200 whose re-read gives the `redo` item `previous` with that verdict and comment
- **WHEN** the student saves the `redo` item, and opens the `completed` homework
- **THEN** after the save the `redo` item reads "Waiting for the teacher" and its group "Earlier check by your teacher" with no reload, and before it the item had no group; the item of the closed lesson, which has no frame, shows none
- **AND** the `completed` homework shows the group

#### Scenario: web-student-content/R14-S6 A failed re-read shows no earlier check until a retry succeeds
- **GIVEN** (Vitest) an answer with a current review, a `PUT` answered 200, the re-read failing with 500 and then answering with `previous` set
- **WHEN** the student sends, and then presses "Try again"
- **THEN** first the partial result shows with no group, and after the successful retry the group is shown

#### Scenario: web-student-content/R14-S7 Removing the answer removes the earlier check
- **GIVEN** (Vitest) an answered item with `previous` set, and the `DELETE` answering 204
- **WHEN** the student confirms "Answer again"
- **THEN** the result block and the group are gone, with no re-read

#### Scenario: web-student-content/R14-S8 The whole flow against the real backend
- **GIVEN** (Playwright) a student who answered a free-text item of a lesson that is also in a `new` homework, and the teacher then sets `wrong` and the comment "See the second sentence"
- **WHEN** the student sends a new answer on the lesson page, and the teacher opens the results page and the homework review page
- **THEN** the student sees "Waiting for the teacher" and the earlier check with that verdict and comment without a reload, and also after a reload and on the homework page
- **AND** both teacher pages show the group "Earlier check" with the same verdict and comment

### Requirement: R15 The earlier check in Russian, on phones and by keyboard
On the four pages of web-course-students R14 and web-student-content R14 the earlier check SHALL be plain text, never clipped, with long dates in the browser's time zone and the UI language, an unreadable date left out. It SHALL add no interactive element, tab stop, heading or announcement, SHALL be a group named by its title, SHALL read in Russian with the UI language `ru` and SHALL fit 360 and 320 CSS px and 200% zoom.

#### Scenario: web-student-content/R15-S1 It reads in Russian on all four pages
- **GIVEN** (Vitest) the UI language `ru`, the browser time zone UTC, an entry with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}` on the results page, the homework review page, the student's lesson page and homework page, and a second entry whose dates are not dates
- **WHEN** each page is shown
- **THEN** the teacher pages title the group «Прежняя проверка» and the student pages «Прежняя проверка учителя», with «К ответу, отправленному 20 декабря 2026 г.» (U+00A0 after «К»), «Неверно», «Проверено: 21 декабря 2026 г.» and «Комментарий от 22 декабря 2026 г.»
- **AND** the second entry reads «Комментарий», with no sent line and no «Проверено», and no text of the group is English except the teacher's own

#### Scenario: web-student-content/R15-S2 Dates follow the browser's time zone
- **GIVEN** (Vitest) `answerSubmittedAt`, `checkedAt` and `commentedAt` "2026-12-21T23:30:00Z", the UI language `en` and the time zone `Pacific/Auckland` (`vi.stubEnv('TZ', ...)`)
- **WHEN** the block is rendered
- **THEN** each of the three dates reads "December 22, 2026", the long date of that instant in the browser's time zone and UI language, with no time of day

#### Scenario: web-student-content/R15-S3 A long comment is kept whole as plain text
- **GIVEN** (Vitest) an earlier comment of 2000 characters with line breaks, an emoji, a 60-letter word and `<b>bold</b> **x** https://example.com`
- **WHEN** the block is rendered on a teacher page and on a student page
- **THEN** the element holds the text exactly as sent, with no element made of it, no link and no `lang` attribute

#### Scenario: web-student-content/R15-S4 No control, tab stop or announcement, and a named group
- **GIVEN** (Vitest) a student's lesson page and a teacher's results page with an earlier check, and a send on the lesson page
- **WHEN** the accessibility tree is read and the send finishes
- **THEN** the block is a `group` whose accessible name is its title, it holds no link, button, field, heading, `tabindex` or live region, its icon is `aria-hidden`, and the Tab order of each page is that of the same page without it
- **AND** the live region announces only the result word, and the teacher's status line only what it did before

#### Scenario: web-student-content/R15-S5 Phones and zoom
- **GIVEN** (Playwright) at 360 and 320 CSS px and at 200% zoom, in `en` and `ru`, the four pages with an earlier check beside a current review, its comment of 2000 characters with a 60-letter word
- **WHEN** each page is shown
- **THEN** the text wraps and is complete with its line breaks, the comment is at most 50ch wide, the page has no horizontal scroll, and the last control or answer is not hidden by the fixed tab bar
