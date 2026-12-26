# Spec Delta

## ADDED Requirements

### Requirement: R1 A teacher starts a live lesson from the lesson page

The loaded lesson page SHALL offer "Start live lesson" in its head. It opens a dialog with a checkbox for each student of the course; a student the lesson is closed for cannot be ticked and can have it opened there. Starting SHALL send one request with at most 30 students and open the live page. A 404 or a closed lesson SHALL re-read the list; a running session SHALL be reported, with its link when readable. A pending start or opening SHALL NOT be closable.

#### Scenario: web-live-lesson/R1-S1 The button and its place
- **GIVEN** the setup that every scenario of R1 has unless it says otherwise: a teacher with the UI in English on the lesson page of the lesson «Прошедшее время» (`l1`) of the course `c1`; `GET /api/teacher/courses/c1/lessons/l1/students` answers, in name order, «Анна Петрова» (`u1`, open), «Борис Ёлкин» (`u2`, closed) and «Вера Щукина» (`u3`, open); "the button" is "Start live lesson" in the page head, "the dialog" is the one it opens and "the submit" is its "Start live lesson"
- **WHEN** the lesson page has loaded
- **THEN** a quiet button "Start live lesson" with the `play` icon and its word is the last one in the head's row, after "Import from a file", and is the next tab stop after it
- **AND** loading the page sends no students request and no live-session request
- **AND** while the page is loading or its load has failed, the head keeps the button's place unseen with the same label, not focusable and not in the accessibility tree
- **AND** there is no button in select mode, on the not-found state and in the editor view below 64rem

#### Scenario: web-live-lesson/R1-S2 A press while the page is busy
- **GIVEN** a move or an item request that holds the page is pending
- **WHEN** the teacher presses the button
- **THEN** no dialog opens and no request is sent

#### Scenario: web-live-lesson/R1-S3 An unsaved item is asked about first
- **GIVEN** a saved item open with unsaved text
- **WHEN** the teacher presses the button
- **THEN** the "Discard changes?" dialog opens and no students request is sent
- **AND** "Keep editing" closes it with the typed text kept and focus on the button, with no start dialog
- **WHEN** the teacher presses the button again and then "Discard changes"
- **THEN** the typed text is dropped and the start dialog opens
- **AND** after "Cancel" the editor shows the saved text with no unsaved changes, and no request to save the item was sent
- **AND** in a second run, with only a typed hint unsaved (web-content-items R33), "Discard changes" drops it: after "Cancel" the editor shows the stored hint with no unsaved changes, and no `hint` or `attempts` request was sent

#### Scenario: web-live-lesson/R1-S4 An unsaved new item is asked about first
- **GIVEN** a draft of a new item open with typed text
- **WHEN** the teacher presses the button and then "Discard changes"
- **THEN** the draft and its row are gone, the address has no `?item` and the start dialog opens
- **AND** after "Cancel" the draft does not come back and no item was created

#### Scenario: web-live-lesson/R1-S5 The list and its default ticks
- **WHEN** the teacher presses the button and the students request is pending, and then it answers
- **THEN** a dialog "Start live lesson" opens with focus on "Cancel", and one students request is sent
- **AND** after the answer it lists under "Students" the three names in that order, with «Анна Петрова» and «Вера Щукина» ticked
- **AND** «Борис Ёлкин» has an unticked, disabled checkbox that is described by the badge "Closed" (with the `lock` icon), and a button "Open the lesson" named "Open the lesson: Борис Ёлкин"
- **AND** the foot holds "Cancel" and then "Start live lesson", there is no limit hint, and focus is still on "Cancel"

#### Scenario: web-live-lesson/R1-S6 More than 30 students
- **GIVEN** the list holds 31 open students
- **WHEN** the dialog has loaded it
- **THEN** no student is ticked and the hint "You can choose up to 30 students." is shown
- **WHEN** the teacher ticks 30 of them
- **THEN** the checkbox of the 31st is disabled, and the ticked ones are not
- **AND** after one is unticked the 31st is enabled again
- **AND** with 30 open students and one closed one, all 30 are ticked and there is no hint

#### Scenario: web-live-lesson/R1-S7 While the list is loading
- **GIVEN** the students request is pending
- **WHEN** the dialog is open
- **THEN** it says "Loading…", with "Cancel" enabled and "Start live lesson" disabled
- **AND** after "Cancel" the late answer changes nothing and no dialog comes back

#### Scenario: web-live-lesson/R1-S8 The list fails to load and is retried
- **WHEN** the students request answers 500
- **THEN** the dialog shows the error "The students could not be loaded." and "Try again" in the place of "Start live lesson"
- **AND** a second press of "Try again" while the retry is pending sends nothing, and a failed retry keeps the error
- **AND** a successful retry shows the list with the default ticks and focus on "Cancel"

#### Scenario: web-live-lesson/R1-S9 The lesson is not found when the list is read
- **WHEN** the first students request, or a retry of it, answers 404
- **THEN** the dialog closes and the page shows its not-found state, "This lesson could not be found.", with focus on the `h1`

#### Scenario: web-live-lesson/R1-S10 A course with no students
- **GIVEN** the list answers empty
- **WHEN** the dialog has loaded it
- **THEN** it shows "No students are assigned to this course yet." and a link "Go to the course" to the course page
- **AND** the foot holds "Cancel" only

#### Scenario: web-live-lesson/R1-S11 The lesson is closed for every student
- **GIVEN** all three students are closed
- **WHEN** the dialog has loaded the list
- **THEN** every checkbox is unticked and disabled, and "Start live lesson" is enabled
- **WHEN** the teacher presses it
- **THEN** no start request is sent, "Choose at least one student." is shown under the list and focus is on the first "Open the lesson"

#### Scenario: web-live-lesson/R1-S12 Nothing is ticked
- **GIVEN** the teacher has unticked both open students
- **WHEN** the teacher presses the submit
- **THEN** no start request is sent, "Choose at least one student." is shown under the list and focus is on the first enabled checkbox, that of «Анна Петрова»
- **AND** that error is gone as soon as a student is ticked

#### Scenario: web-live-lesson/R1-S13 Opening the lesson for a closed student
- **GIVEN** the teacher has unticked «Вера Щукина», and the list read after the opening says all three are open
- **WHEN** the teacher presses "Open the lesson: Борис Ёлкин"
- **THEN** one `PUT /api/teacher/courses/c1/students/u2/lessons/l1/access` is sent, and the pressed button reads "Opening…"
- **AND** while it is pending, the other row buttons, "Cancel", the close button and the submit are disabled, and the checkboxes of open students stay usable
- **WHEN** it answers 204
- **THEN** the list is read once more without "Loading…", «Борис Ёлкин» is ticked and enabled with no "Closed" badge and no button, «Вера Щукина» stays unticked, and focus is on the checkbox of «Борис Ёлкин»
- **AND** when the teacher moved focus to another control while it was pending, focus stays there
- **AND** when 30 students are already ticked, the opened student stays unticked, with a disabled checkbox, and focus is on "Cancel"
- **AND** when the list read after the opening still says «Борис Ёлкин» is closed, or does not list him, focus is on "Cancel"
- **AND** a "Choose at least one student." shown before the press is gone once the opened student is ticked

#### Scenario: web-live-lesson/R1-S14 Opening the lesson fails
- **WHEN** the access request answers 500
- **THEN** the error for that answer is shown in a banner above the foot, focus is on the pressed "Open the lesson", and the list and the ticks are as before
- **AND** pressing it again removes that banner as the request is sent, and sends one more request; a press of the submit removes it too

#### Scenario: web-live-lesson/R1-S15 Opening the lesson answers 404
- **WHEN** the access request answers 404
- **THEN** the list is read again
- **AND** when that answers 200, the dialog shows "The list of students has changed. Check your choice and start again." Focus is on the pressed button when the student is still listed as closed, else on "Cancel".
- **AND** when it answers 404, the dialog closes and the page shows its not-found state

#### Scenario: web-live-lesson/R1-S16 A successful start
- **WHEN** the teacher presses the submit
- **THEN** one `POST /api/teacher/live-sessions` is sent with the body `{"courseId":"c1","lessonId":"l1","studentIds":["u1","u3"]}`
- **AND** while it is pending the submit reads "Starting…", and every checkbox, every row button, "Cancel" and the close button are disabled
- **WHEN** it answers 201 with the session `s1`
- **THEN** the app opens `/teacher/live/s1`, with focus on its `h1`

#### Scenario: web-live-lesson/R1-S17 A double press
- **WHEN** the teacher presses the submit twice before the answer
- **THEN** one `POST` is sent

#### Scenario: web-live-lesson/R1-S18 A pending request keeps the dialog open
- **GIVEN** in one run a start request and in a second an access request is pending
- **WHEN** the teacher presses Escape, the close button and "Cancel"
- **THEN** the dialog stays open and no further request is sent

#### Scenario: web-live-lesson/R1-S19 The page is left before the answer
- **GIVEN** the start request is pending
- **WHEN** the teacher leaves the lesson page with the browser's Back button, and the request then answers 201
- **THEN** the address does not change and no dialog is shown

#### Scenario: web-live-lesson/R1-S20 Closing without starting
- **WHEN** the teacher closes the dialog by "Cancel", by Escape or by the close button
- **THEN** no start request is sent and focus is on the button
- **AND** when the button is no longer in the page at that moment, focus is on the `h1`

#### Scenario: web-live-lesson/R1-S21 A student is removed while the dialog is open
- **GIVEN** the teacher has unticked «Вера Щукина», the start request answers 404, and the list read after it holds «Борис Ёлкин», «Вера Щукина» and a new open student «Глеб Жуков»
- **WHEN** the teacher presses the submit with «Анна Петрова» ticked
- **THEN** the list is read once more, with no "Loading…" and the rows staying in place
- **AND** «Анна Петрова» is gone, «Вера Щукина» stays unticked and «Глеб Жуков» is not ticked
- **AND** the banner "The list of students has changed. Check your choice and start again." is shown and focus is on the submit
- **AND** the same banner is shown when the list read after a 404 is the same as before

#### Scenario: web-live-lesson/R1-S22 The lesson is gone at the start
- **WHEN** the start request answers 404 and the list read after it answers 404 too
- **THEN** the dialog closes and the page shows its not-found state, with focus on the `h1`

#### Scenario: web-live-lesson/R1-S23 The lesson was closed for a ticked student
- **GIVEN** the start request answers 409 with the code `LESSON_NOT_OPEN`, and the list read after it says «Анна Петрова» is closed
- **WHEN** the teacher presses the submit with «Анна Петрова» and «Вера Щукина» ticked
- **THEN** the list is read once more, «Анна Петрова» is unticked and disabled with the "Closed" badge, and «Вера Щукина» stays ticked
- **AND** the banner "The list of students has changed. Check your choice and start again." is shown and focus is on the submit
- **AND** pressing the submit again sends `"studentIds":["u3"]`

#### Scenario: web-live-lesson/R1-S24 The list cannot be read again
- **GIVEN** the teacher has unticked «Вера Щукина», and a start answered 404 or `LESSON_NOT_OPEN`
- **WHEN** the list read after it answers 500, or has no answer for 10 s and is aborted
- **THEN** the dialog shows "The students could not be loaded." with "Try again" in the place of the submit, and focus is on "Try again"
- **AND** a successful retry keeps the ticks as any later read does: students ticked before and still open stay ticked, closed and removed ones are dropped, and no other student is ticked, «Вера Щукина» included
- **AND** after it the banner "The list of students has changed. Check your choice and start again." is shown again and focus is on "Cancel"

#### Scenario: web-live-lesson/R1-S25 A live lesson is already running
- **GIVEN** the start request answers 409 with the code `LIVE_SESSION_ACTIVE`, and `GET /api/teacher/live-sessions/current` answers 200 with the session `s2`
- **WHEN** the teacher presses the submit
- **THEN** that read is sent once, and the dialog shows "A live lesson is already running." in a banner above the foot, with a link "Go to the live lesson" to `/teacher/live/s2`
- **AND** the ticks are kept, focus is on the submit and the address has not changed

#### Scenario: web-live-lesson/R1-S26 The running lesson cannot be read
- **GIVEN** the start request answers 409 `LIVE_SESSION_ACTIVE`
- **WHEN** the read of the current session answers 204, fails, or has no answer for 10 s and is aborted
- **THEN** the dialog shows "A live lesson is already running." with no link, and it can be closed
- **AND** pressing the submit again sends the start request again, and after a second 409 reads the current session again

#### Scenario: web-live-lesson/R1-S27 The answer of a start is lost
- **GIVEN** the start request fails on the network
- **WHEN** the teacher presses the submit
- **THEN** "Something went wrong. Please try again." is shown, with the ticks kept
- **AND** pressing it again, answered 409 `LIVE_SESSION_ACTIVE` with a readable current session, shows "A live lesson is already running." with the link to it

#### Scenario: web-live-lesson/R1-S28 Another failure of the start
- **WHEN** the start request answers 500
- **THEN** the error for that answer is shown in a banner above the foot, the ticks are kept and focus is on the submit
- **AND** pressing it again sends one more request

#### Scenario: web-live-lesson/R1-S29 The dialog in Russian
- **GIVEN** the UI is in Russian
- **WHEN** the dialog is open with the list, and a student is being opened, and a start is pending
- **THEN** the button, the title and the submit read «Начать онлайн-урок», the foot «Отмена», the legend «Ученики», the badge «Закрыт», the row button «Открыть урок» (named «Открыть урок: Борис Ёлкин»), and the busy labels «Открытие…» and «Запуск…»
- **AND** the other texts are «На этот курс пока не назначены ученики.», «К курсу», «Не удалось загрузить учеников.», «Выберите хотя бы одного ученика.», «Можно выбрать не больше 30 учеников.», «Список учеников изменился. Проверьте выбор и начните снова.», «Онлайн-урок уже идёт.» and «Перейти к онлайн-уроку»

#### Scenario: web-live-lesson/R1-S30 A long name on a phone
- **GIVEN** a window 360 CSS px wide and a student of the course with a long Cyrillic name without spaces, the lesson closed for them
- **WHEN** the teacher opens the dialog
- **THEN** the page, the dialog and the list of students do not scroll sideways, the name is shown in full over more lines inside the window, and "Closed", "Open the lesson", "Cancel" and "Start live lesson" are inside the window

#### Scenario: web-live-lesson/R1-S31 Starting by keyboard on the real application
- **GIVEN** a teacher's course with one student the lesson is open for, and no live session
- **WHEN** the teacher presses Enter on the focused button, then Escape, then Enter again, and then activates the submit by keyboard
- **THEN** the first Enter opens the dialog with focus on "Cancel", and Escape closes it with focus back on the button
- **AND** the start opens the live page of the new session, with the lesson title as its `h1`
- **AND** `/teacher` then shows the running live lesson's banner, and its link leads back to that live page

#### Scenario: web-live-lesson/R1-S32 A later read holds no students
- **GIVEN** a start answered 404 or `LESSON_NOT_OPEN`, or an opening answered 204 or 404
- **WHEN** the list read after it, or the retry of that read, answers empty
- **THEN** the dialog shows the no-students state of web-live-lesson/R1-S10, with focus on "Cancel" and no banner

#### Scenario: web-live-lesson/R1-S33 The list cannot be read after an opening
- **GIVEN** the teacher has unticked «Вера Щукина», and the access request for «Борис Ёлкин» answered 204
- **WHEN** the list read after it answers 500, or has no answer for 10 s and is aborted
- **THEN** the dialog shows "The students could not be loaded." with "Try again" in the place of the submit, and focus is on "Try again"
- **AND** a successful retry that says all three are open shows «Борис Ёлкин» ticked and «Вера Щукина» unticked, with no banner and focus on "Cancel"
- **AND** after an opening answered 404, a successful retry shows no banner either

### Requirement: R15 The teacher's start page shows a running live lesson

While a live session runs, `/teacher` SHALL show when it started and a link to its page. It SHALL read the current session at once, then 15 s after each answer, and at once when the window gets focus or the tab is visible again, one read at a time and none while the tab is hidden. A failed read SHALL change nothing shown, except a 401 or 403, handled as on any request. The banner SHALL NOT move focus, except to the `h1` when its focused link goes.

#### Scenario: web-live-lesson/R15-S1 The first read
- **GIVEN** the setup that every scenario of R15 has unless it says otherwise: a teacher with the UI in English and a visible tab; "the read" is `GET /api/teacher/live-sessions/current`
- **WHEN** the teacher opens `/teacher`
- **THEN** one read is sent at once, also while the course list has not answered
- **AND** no other page sends it on its own

#### Scenario: web-live-lesson/R15-S2 A running live lesson
- **WHEN** the read answers 200 with the session `s1` started at `2026-03-02T09:00:00Z`
- **THEN** a neutral banner between the page header and the content says "A live lesson has been running since {time}.", with the time as a long date and a short time in the browser's time zone, followed by a link "Go to the live lesson"
- **AND** the link opens `/teacher/live/s1`

#### Scenario: web-live-lesson/R15-S3 No live lesson
- **WHEN** the read answers 204
- **THEN** no banner and no link is shown, and the empty region for it takes no space

#### Scenario: web-live-lesson/R15-S4 The lesson ends while the page is open
- **GIVEN** the banner is shown
- **WHEN** the next read answers 204
- **THEN** the banner is gone
- **AND** in a second run, with focus on the banner's link, focus is then on the page's `h1`

#### Scenario: web-live-lesson/R15-S5 The page reads every 15 seconds
- **WHEN** a read answers
- **THEN** the next one is sent 15 s after the answer, and not before

#### Scenario: web-live-lesson/R15-S6 A hidden tab
- **WHEN** the tab is hidden and more than 15 s pass
- **THEN** no read is sent
- **WHEN** the tab is visible again
- **THEN** one read is sent at once
- **AND** a page opened in a hidden tab sends its first read when the tab becomes visible

#### Scenario: web-live-lesson/R15-S7 The window gets focus
- **GIVEN** no read is pending
- **WHEN** the window gets focus
- **THEN** one read is sent at once, and the next one 15 s after its answer

#### Scenario: web-live-lesson/R15-S8 One read at a time
- **GIVEN** a read is pending
- **WHEN** the window gets focus and the tab is reported visible
- **THEN** no second read is sent
- **AND** with no read pending, both events together send one read

#### Scenario: web-live-lesson/R15-S9 A failed read
- **GIVEN** in one run the banner is shown and in a second it is not
- **WHEN** a read answers 500, fails on the network, or answers 200 with a body that is not a session
- **THEN** what is shown does not change and no error is shown
- **AND** the next read is sent 15 s later and its answer is shown

#### Scenario: web-live-lesson/R15-S10 An answer after the page is left
- **GIVEN** a read is pending
- **WHEN** the teacher leaves `/teacher`, the read then answers and 60 s pass
- **THEN** nothing changes and no further read is sent

#### Scenario: web-live-lesson/R15-S11 A read that gets no answer
- **WHEN** a read has no answer for 10 s
- **THEN** it is aborted, what is shown does not change, and the next read is sent 15 s later

#### Scenario: web-live-lesson/R15-S12 The banner moves no focus
- **GIVEN** focus is on "Add course"
- **WHEN** the banner appears, and later disappears
- **THEN** focus stays where it was, and the text arrives in a status region that was already in the page
- **AND** a later read with the same session changes no text in that region, so nothing is announced again

#### Scenario: web-live-lesson/R15-S13 The banner in Russian
- **GIVEN** the UI is in Russian
- **WHEN** a live session runs
- **THEN** the banner reads «Идёт онлайн-урок, начало: {time}.» with the time formatted for Russian, and the link «Перейти к онлайн-уроку»

#### Scenario: web-live-lesson/R15-S14 A read answers 401 or 403
- **WHEN** a read answers 401, and in a second run 403
- **THEN** it is handled as on any other request: sign-in in the first run, the role check in the second, as in web-live-lesson/R14-S5
