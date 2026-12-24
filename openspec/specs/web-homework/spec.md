# web-homework Specification

## Purpose
Homework in the web client, in English and Russian, on desktop and phones, and by keyboard.

## Requirements

### Requirement: R11 The student's homework list

`/student/homework`, for students only, SHALL show the h1 "Homework" and list the homework of `GET /api/student/homework` in the order received: title, course title, status (icon and word) and due date; a row is not a link. A `new` or `returned` homework past its due date SHALL be marked overdue in words. It SHALL show loading, empty and load-error states and the logout-error banner (web-client R36-S11).

#### Scenario: web-homework/R11-S1 The homework is listed in the backend's order
- **GIVEN** a logged-in student and a backend that returns three homework with titles and course titles, in an order that is not alphabetical and not by due date
- **WHEN** the student activates the "Homework" link of the rail or tab bar
- **THEN** `/student/homework` shows the h1 "Homework", which takes focus (web-client R36-S9), and under it a list named "Your homework" with three rows in the order received, each with the homework title, the course title and one status
- **AND** exactly one `GET /api/student/homework` request is sent
- **AND** no row shows an item or answer count, and the page has no pager, search or action button

#### Scenario: web-homework/R11-S2 Each status has its icon and word
- **GIVEN** four homework with the statuses `new`, `on review`, `returned` and `completed`
- **WHEN** the list is shown
- **THEN** their rows show a badge "New" with the `todo` icon, "On review" with the `send` icon, "Returned" with the `todo` icon and "Completed" with the `right` icon
- **AND** the badges of the first three are neutral and that of "Completed" is success, and each icon is hidden from assistive technology

#### Scenario: web-homework/R11-S3 A homework without a title is called Untitled homework
- **GIVEN** a homework whose `title` is null
- **WHEN** the list is shown
- **THEN** its row shows "Untitled homework" as the title, with its course title and status as any other row

#### Scenario: web-homework/R11-S4 The due date is shown as a long date, and only when there is one
- **GIVEN** today is 2026-03-10, a `new` homework with the `dueDate` "2026-03-20" and a `new` homework whose `dueDate` is null
- **WHEN** the list is shown
- **THEN** the first row shows "Due March 20, 2026"
- **AND** the second row shows no due line, no overdue text and no placeholder

#### Scenario: web-homework/R11-S5 Overdue is said only while the student still has to act
- **GIVEN** today is 2026-03-21 and four homework with the `dueDate` "2026-03-20" and the statuses `new`, `returned`, `on review` and `completed`
- **WHEN** the list is shown
- **THEN** the `new` and `returned` rows show "Overdue: was due March 20, 2026" in place of the due line
- **AND** the `on review` and `completed` rows show "Due March 20, 2026" and no overdue text

#### Scenario: web-homework/R11-S6 The due day itself is not overdue
- **GIVEN** the browser's date is 2026-03-20 and a `new` and a `returned` homework have the `dueDate` "2026-03-20"
- **WHEN** the list is shown
- **THEN** both rows show "Due March 20, 2026" and no overdue text

#### Scenario: web-homework/R11-S7 A browser west of UTC sees the same calendar day
- **GIVEN** the browser's zone is "America/New_York", the clock is at 2026-03-21T02:00:00Z (March 20 there) and a `new` homework has the `dueDate` "2026-03-20"
- **WHEN** the list is shown
- **THEN** the row shows "Due March 20, 2026", not March 19, and no overdue text

#### Scenario: web-homework/R11-S8 A row is not a link
- **GIVEN** the list is shown with homework of every status
- **WHEN** the student clicks a row, and tabs through the page
- **THEN** the address does not change, no row holds a link or a button, and no row is a tab stop

#### Scenario: web-homework/R11-S9 A student with no homework sees a text
- **GIVEN** the backend returns `[]`
- **WHEN** the student opens `/student/homework`
- **THEN** the page shows "You have no homework yet. Your teacher gives it." under the h1, with no list and no button

#### Scenario: web-homework/R11-S10 The homework is loading
- **GIVEN** the homework response is held
- **WHEN** the student opens `/student/homework`
- **THEN** the h1 is shown with the loading text "Loading…" under it, with no list and no empty text

#### Scenario: web-homework/R11-S11 The homework fails to load and Try again works
- **GIVEN** the request fails with a server error
- **WHEN** the student opens `/student/homework` and presses "Try again"
- **THEN** before the press an alert "Your homework could not be loaded." and a separate secondary "Try again" button are shown under the h1, with no list
- **AND** while the retry is pending the alert and the button stay, the button keeps its label, is marked `aria-disabled="true"` (not natively disabled), a press sends no second request, and focus stays on it
- **AND** a successful retry shows the list or the empty text and, when the student has not moved focus meanwhile, moves focus to the h1
- **AND** a failed retry keeps the alert and the button, and, when the student has not moved focus meanwhile, focus is on "Try again"

#### Scenario: web-homework/R11-S12 A retry leaves focus where the student moved it
- **GIVEN** the request failed and the retried one is held, succeeding in one run and failing in a second
- **WHEN** the student presses "Try again", moves focus to the "Teachers" link of the rail or tab bar while the request runs, and the answer then arrives
- **THEN** focus stays on "Teachers"
- **AND** the first run shows the list and the second the load-error alert with "Try again"

#### Scenario: web-homework/R11-S13 An unusable response is a load error
- **GIVEN** the backend answers 200 with, in separate runs, a body that is not a list, and a list holding one well-formed homework and one malformed entry: a null entry, no usable id (a non-empty string or a number), a `courseTitle` that is not a string, a `title` that is neither a string nor null, a `dueDate` that is neither a real calendar date in `YYYY-MM-DD` nor null (among them "2026-13-01" and "2026-02-30"), or an unknown `status`
- **WHEN** the student opens `/student/homework`
- **THEN** the page shows the load-error alert and "Try again" of R11-S11, never the empty text and never a partial list

#### Scenario: web-homework/R11-S14 Only a student reaches the page, and a session end is handled
- **GIVEN** a logged-in admin, a logged-in teacher and a signed-out visitor, one at a time, and a student whose "Try again" gets 401
- **WHEN** each opens `/student/homework`, and the student presses "Try again"
- **THEN** the admin and the teacher go where the guard sends their role, the visitor goes to the login page, and no homework request is sent
- **AND** the student's 401 shows the login page with the translated "your session has ended" message (web-auth R6)

#### Scenario: web-homework/R11-S15 A failed Log out shows the banner on the page
- **GIVEN** the homework list is shown and the logout request fails
- **WHEN** the student chooses "Log out" in the Profile menu
- **THEN** the danger banner of web-client R36-S11 is shown under the h1, and focus is on the Profile button

### Requirement: R12 The homework list in Russian, on phones and by keyboard

The student's homework list SHALL take every UI text from i18n in `en` and `ru`, show titles and course titles as received, fit 360 and 320 CSS px with long text wrapped and never truncated, and be usable by keyboard. Below 64rem the student's bar SHALL show Home, Homework, Teachers and Profile with no "More" (web-client R47).

#### Scenario: web-homework/R12-S1 The list reads in Russian
- **GIVEN** the UI language is `ru`, today is 2026-03-21, homework of all four statuses, a `new` one due "2026-03-20" among them, a `completed` one due "2026-03-20", an untitled one, and a title and a course title in English
- **WHEN** the student opens `/student/homework`
- **THEN** the h1 is «Задания», the list is named «Ваши задания», and the statuses read «Новое», «На проверке», «Возвращено» and «Выполнено»
- **AND** the overdue row reads «Просрочено. Срок: 20 марта 2026 г.», the completed one «Срок: 20 марта 2026 г.» and the untitled one «Задание без названия»
- **AND** the titles and course titles are shown unchanged

#### Scenario: web-homework/R12-S2 The loading, empty and error states read in Russian
- **GIVEN** the UI language is `ru`, with the response held, then `[]`, and in a separate run a server error
- **WHEN** the student opens `/student/homework`
- **THEN** the page shows «Загрузка…», then «Заданий пока нет. Их даёт учитель.»
- **AND** the failed run shows «Не удалось загрузить задания.» and «Повторить попытку»

#### Scenario: web-homework/R12-S3 Long text fits a phone screen
- **GIVEN** a homework whose title and course title are each 200 characters without spaces, and two ordinary ones, one of them overdue
- **WHEN** `/student/homework` is shown 360 and 320 CSS px wide in English and Russian
- **THEN** the title and the course title wrap inside their row, nothing is truncated or clipped, the status badge stays at the right of the row and whole, the rows form a full-width band with dividers, and the page has no horizontal scroll

#### Scenario: web-homework/R12-S4 The student's tab bar has four columns and no More
- **GIVEN** a logged-in student on `/student/homework` at 360 and 320 CSS px in English and Russian
- **WHEN** the bar is rendered
- **THEN** it shows "Home", "Homework", "Teachers" and "Profile" (ru «Главная», «Задания», «Учителя», «Профиль») in four equal columns on one row, each label whole, with "Homework" current and no "More"

#### Scenario: web-homework/R12-S5 The page works by keyboard
- **GIVEN** a logged-in student below 64rem, with the list shown in one run and the load error in a second
- **WHEN** the student moves through the page with Tab from the h1, and in the second run presses Enter or Space on "Try again"
- **THEN** with the list shown focus goes straight to "Home", "Homework", "Teachers" and "Profile", with no stop on a row
- **AND** with the load error "Try again" is reached before those four, has a visible focus outline and both keys retry the request
- **AND** the "Homework" link, reached with Tab and activated with Enter from `/student`, opens the page and focuses its h1
