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
