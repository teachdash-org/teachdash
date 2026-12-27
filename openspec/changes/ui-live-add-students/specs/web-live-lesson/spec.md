# Spec Delta

## ADDED Requirements

### Requirement: R17 A teacher adds students to a running live lesson

A running page SHALL offer "Add students" by the participants list, not while a student's answers are open. Its dialog lists the course's students not in the session, none ticked; a closed one can have the lesson opened there. "Add" SHALL send one request, within 30 students in all. Success SHALL close the dialog, announce the count and focus the button. An ended session SHALL show the ended state; other refusals stay in the dialog. A pending request SHALL NOT be closable.

#### Scenario: web-live-lesson/R17-S1 The button and its place
- **GIVEN** the setup that every scenario of R17 has unless it says otherwise: "the page" is a running `/teacher/live/s1` of a teacher with the UI in English, after `state`, for the lesson `l1` of the course `c1`, with the participants «Анна Петрова» and «Борис Ёлкин»; `GET /api/teacher/courses/c1/lessons/l1/students` answers, in name order, those two (open), «Вера Щукина» (open), «Глеб Жуков» (closed) and «Дарья Фёдорова» (open); "the button" is "Add students", "the dialog" the one it opens, "Add" its submit and "the add request" `POST /api/teacher/live-sessions/s1/participants`
- **WHEN** the page is shown
- **THEN** a quiet button "Add students" with the `plus` icon stands under the heading "Students" and before the list, and no students request is sent
- **AND** with no participant it stands before "No students in this live lesson."
- **AND** there is no button while a student's answers are open, and it is back with the list
- **AND** the ended state and the not-found state have no button

#### Scenario: web-live-lesson/R17-S2 The dialog opens with nothing ticked
- **WHEN** the teacher presses the button and the students request is pending
- **THEN** a dialog "Add students" shows "Loading…", with focus on "Cancel" and "Add" disabled
- **WHEN** the request answers
- **THEN** it lists under "Students" «Вера Щукина», «Глеб Жуков» and «Дарья Фёдорова», and neither participant
- **AND** no checkbox is ticked and there is no limit hint; «Глеб Жуков» has a disabled checkbox, the badge "Closed" and a button "Open the lesson: Глеб Жуков"
- **AND** the foot holds "Cancel" and then "Add", and focus is still on "Cancel"

#### Scenario: web-live-lesson/R17-S3 The list fails to load
- **GIVEN** the students request answers 500
- **WHEN** the dialog is opened
- **THEN** it shows "The students could not be loaded." with "Try again" in the place of "Add"
- **AND** a failed retry keeps them, and a second press while a retry is pending sends nothing
- **AND** a successful retry shows the list with focus on "Cancel"

#### Scenario: web-live-lesson/R17-S4 Everyone is in, or the course has no students
- **GIVEN** the students request answers the two participants only
- **WHEN** the dialog has loaded
- **THEN** it says "Every student of the course is already in the lesson." and the foot holds "Cancel" only
- **AND** when instead the request answers an empty list, it says "No students are assigned to this course yet.", with a link "Go to the course" to the course page and "Cancel" only

#### Scenario: web-live-lesson/R17-S5 Adding sends one request
- **GIVEN** «Вера Щукина» and «Дарья Фёдорова» are ticked
- **WHEN** the teacher presses "Add" twice before an answer
- **THEN** one add request is sent, with those two ids in `studentIds`, and the button reads "Adding…"
- **AND** every control of the dialog is disabled, and Escape, a second Escape and the close button leave it open
- **WHEN** it answers 200 with the four participants
- **THEN** the dialog closes, the list holds the four names in name order, each once, and focus is on "Add students"
- **AND** one status region of the page reads "Students added: 2.", and the text stands in no other live region

#### Scenario: web-live-lesson/R17-S6 Nothing is ticked at "Add"
- **WHEN** the teacher presses "Add" with nothing ticked
- **THEN** no add request is sent, "Choose at least one student." stands under the list and focus is on the first enabled checkbox
- **AND** the text goes as soon as a student is ticked
- **AND** when the only student to add is closed, "Add" is enabled, and a press shows the same text with focus on "Open the lesson"

#### Scenario: web-live-lesson/R17-S7 Fewer places than students to add
- **GIVEN** a session with 28 participants and three open students who are not in it
- **WHEN** the dialog has loaded
- **THEN** it says "You can choose up to 2 more students.", with nothing ticked
- **AND** with two ticked the third checkbox is disabled, and unticking one enables it again
- **AND** with 29 participants the text is "You can choose up to 1 more student."

#### Scenario: web-live-lesson/R17-S8 No place left
- **GIVEN** a session with 30 participants, and one open and one closed student who are not in it
- **WHEN** the dialog has loaded
- **THEN** it says "The live lesson already has 30 students.", every checkbox is disabled, "Open the lesson" is offered and the foot holds "Cancel" only
- **AND** after the lesson is opened for the closed student and the list is read again, that student is not ticked and focus is on "Cancel"

#### Scenario: web-live-lesson/R17-S9 The places shrink below the ticks
- **GIVEN** a session with 28 participants, three open students who are not in it, and two of them ticked
- **WHEN** `participant-added` names the third
- **THEN** that student leaves the dialog and both ticks stay
- **WHEN** the teacher presses "Add"
- **THEN** no add request is sent and "You can choose up to 1 more student." stands as the error under the list
- **AND** the text stands once: the hint is hidden while the error stands
- **AND** the error goes once one of the two is unticked, and the hint is back
- **AND** in a run where `participant-added` names one of the two ticked students instead, "Add" sends the other one only
- **AND** in a run with 27 participants, all three ticked and then one participant added elsewhere, "Add" shows "You can choose up to 2 more students.", and after one more is added the error reads "You can choose up to 1 more student."

#### Scenario: web-live-lesson/R17-S10 A student added elsewhere leaves the open dialog
- **GIVEN** «Вера Щукина» is ticked and focus is on the checkbox of «Дарья Фёдорова»
- **WHEN** `participant-added` names «Дарья Фёдорова», before any presence read is answered
- **THEN** her row leaves the dialog, «Вера Щукина» stays ticked and focus is on "Cancel"
- **AND** when `participant-removed` then names her, she is listed again, not ticked
- **AND** when `participant-removed` names «Борис Ёлкин», he is listed, not ticked
- **AND** when every student to add has been named by `participant-added`, the dialog says "Every student of the course is already in the lesson." with focus on "Cancel"
- **AND** in a run with focus on "Add", that last event also leaves focus on "Cancel"

#### Scenario: web-live-lesson/R17-S11 Events while "Add" is pending
- **GIVEN** «Вера Щукина» and «Дарья Фёдорова» are ticked and the add request is pending
- **WHEN** `participant-added` names both
- **THEN** the dialog keeps its rows, ticks and "Adding…", and does not say that everyone is in
- **AND** when the request answers 500, the rows of the two leave the dialog

#### Scenario: web-live-lesson/R17-S12 Opening the lesson for a closed student
- **GIVEN** nothing is ticked, and the list read after the opening says «Глеб Жуков» is open
- **WHEN** the teacher presses "Open the lesson: Глеб Жуков"
- **THEN** one `PUT /api/teacher/courses/c1/students/<his id>/lessons/l1/access` is sent, the button reads "Opening…", "Cancel", the close button and "Add" are disabled and Escape leaves the dialog open
- **WHEN** it answers 204
- **THEN** the list is read once more without "Loading…", «Глеб Жуков» is ticked with focus on his checkbox, and no other student is ticked
- **AND** when instead the `PUT` answers 500, the dialog shows the error for that answer, keeps the ticks and puts focus back on that button
- **AND** when it answers 404, the list is read again and "The list of students has changed. Check your choice and add again." is shown

#### Scenario: web-live-lesson/R17-S13 The session has ended
- **WHEN** the add request answers 409 `LIVE_SESSION_ENDED`
- **THEN** the dialog closes, the page shows the ended state with focus on the `h1`, and no error and no "Students added:" text is shown

#### Scenario: web-live-lesson/R17-S14 The lesson is closed for a ticked student
- **GIVEN** two open students are ticked, and the next list read says one of them is closed
- **WHEN** the add request answers 409 `LESSON_NOT_OPEN`
- **THEN** the list is read again without "Loading…", with no session read, and the banner "The list of students has changed. Check your choice and add again." is shown
- **AND** the closed student is unticked, the other stays ticked, and focus is on "Add"
- **AND** when that list read fails instead, "The students could not be loaded." is shown with "Try again"

#### Scenario: web-live-lesson/R17-S15 A 404 of the add request
- **WHEN** the add request answers 404 and the session read answers 200 with no `endedAt`
- **THEN** the list is read again, the banner "The list of students has changed. Check your choice and add again." is shown, the ticks of students still open stay and focus is on "Add"
- **AND** when the session read answers 404, or with `endedAt` set, the dialog closes and the page shows the ended state with focus on the `h1`, with no list read
- **AND** when the list read after a running session fails, also with 404, the dialog shows "The students could not be loaded." with "Try again", and the page does not show not found

#### Scenario: web-live-lesson/R17-S16 A 404 of the first list read
- **GIVEN** the first students request answers 404
- **WHEN** the dialog is opened and the session read answers 200 with no `endedAt`
- **THEN** the list is read again, and its answer is shown with no banner
- **AND** when that read answers 404 too, the dialog shows "The students could not be loaded." with "Try again", no further read is sent by itself and the page does not show not found
- **AND** when the session read answers 404, or with `endedAt` set, the dialog closes and the page shows the ended state

#### Scenario: web-live-lesson/R17-S17 Too many students for the server
- **GIVEN** a session that the page knows with 28 participants, three open students who are not in it, and two of them ticked
- **WHEN** the add request answers 400 `VALIDATION_FAILED` with `TOO_LONG` at `studentIds`, and the session read answers 29 participants, the third student among them and neither ticked one
- **THEN** the page lists 29 participants, the third student leaves the dialog and no list read is sent
- **AND** the banner reads "You can choose up to 1 more student.", with no hint beside it, and both ticks stay
- **AND** when `participant-removed` then frees one more place, the banner still stands and reads "You can choose up to 2 more students.", with no hint beside it

#### Scenario: web-live-lesson/R17-S18 Another failure keeps the ticks
- **WHEN** the add request answers 403 or 500, fails on the network, or has no answer for 30 s
- **THEN** the dialog shows the error for that failure above its buttons, keeps the ticks and puts focus on "Add"
- **AND** pressing "Add" again sends one more request
- **AND** when events during the request leave no "Add" (everyone in, or no place left), focus is on "Cancel" instead

#### Scenario: web-live-lesson/R17-S19 Closing without adding
- **GIVEN** a student is ticked
- **WHEN** the teacher presses "Cancel", or closes the dialog by Escape or the close button
- **THEN** no add request is sent, the dialog closes and focus is on "Add students"
- **AND** opening it again reads the list again, with nothing ticked and no banner

#### Scenario: web-live-lesson/R17-S20 The session ends while the dialog is open
- **GIVEN** the dialog is open
- **WHEN** the stream sends `ended`, as also when the lesson is deleted
- **THEN** the dialog is gone, the page shows the ended state and focus is on the `h1`
- **AND** when the add request was pending, its later 200 or failure changes nothing and announces nothing

#### Scenario: web-live-lesson/R17-S21 The dialog in Russian
- **GIVEN** the UI is in Russian, with U+00A0 after a one-letter word and between a number and its noun in every text below
- **WHEN** the teacher opens the dialog from «Добавить учеников», ticks two students and presses «Добавить»
- **THEN** the title is «Добавить учеников», the pending button reads «Добавляем…» and the 200 gives «Добавлены ученики: 2.»
- **AND** with two places and three open students the hint is «Можно выбрать ещё не больше 2 учеников.», and with one place «Можно выбрать ещё не больше 1 ученика.»
- **AND** with no place it is «В онлайн-уроке уже 30 учеников.», with everyone in «Все ученики курса уже на уроке.»
- **AND** a 409 `LESSON_NOT_OPEN` shows «Список учеников изменился. Проверьте выбор и добавьте снова.»

#### Scenario: web-live-lesson/R17-S22 No place left with ticks
- **GIVEN** a session with 28 participants, three open students who are not in it, two of them ticked and focus on "Add"
- **WHEN** `participant-added` names the third and one more student
- **THEN** every checkbox is disabled, the two ticks stay shown and the dialog says "The live lesson already has 30 students."
- **AND** the foot holds "Cancel" only, with focus on it, and no text says "up to 0"
- **WHEN** `participant-removed` then names one of the two that event added
- **THEN** the two ticked checkboxes are enabled, still ticked, and "Add" is back
- **AND** in a run where the add request answers 400 `TOO_LONG` and the session read answers 30 participants, neither ticked student among them, the dialog shows the same no-place state with both ticks, and "The live lesson already has 30 students." stands once, as the error banner and not as the hint
- **AND** when `participant-removed` then frees one place in that run, that banner is gone, "You can choose up to 1 more student." stands as the hint and both ticked checkboxes are enabled; when `participant-added` then names a student who is not ticked, "The live lesson already has 30 students." stands as the hint, not as a banner
- **AND** in a run where the limit text stood as the field error or the banner before the places ran out, neither returns when a place is free again
- **AND** in that run, while no place is left, "The live lesson already has 30 students." stands as the hint, not as a banner

#### Scenario: web-live-lesson/R17-S23 A second add of as many students is announced
- **GIVEN** an add of one student has succeeded and a status region reads "Students added: 1."
- **WHEN** the teacher presses the button again
- **THEN** the dialog opens and that region is empty
- **WHEN** one more student is ticked and added with 200
- **THEN** the region reads "Students added: 1." again

### Requirement: R18 The list, counters and panel follow added and removed students

On `participant-added` the page SHALL list the student once when named, by a presence read or the add's answer, with mark and answers. On `participant-removed` the student SHALL leave the list and counters, and their panel as web-live-lesson R9 says. A `state` naming an unlisted student SHALL list them. An older answer SHALL NOT restore a removed student, take an added one's name or replace a newer mark. A failed presence read SHALL be repeated.

#### Scenario: web-live-lesson/R18-S1 A student added elsewhere appears once
- **GIVEN** the setup that every scenario of R18 has unless it says otherwise: a running `/teacher/live/s1` in English of a lesson with answerable items, with the participants «Анна Петрова» (connected) and «Борис Ёлкин» (not connected); "the presence read" is `GET /api/teacher/live-sessions/s1/presence`, which gives each participant's `studentId`, `name` and `connected`
- **WHEN** `participant-added` names «Вера Щукина» and the presence read is pending
- **THEN** one presence read is sent, and the list and the counts are as before
- **WHEN** it answers with all three, her connected
- **THEN** her row stands once, in name order, marked "Connected", the count line is "Connected: 2 of 3" and her answers are read
- **AND** until that read answers, her row says "Loading…" and the items show no "Answered:" text; then they count "of 3"
- **AND** no status region gets a new text, and a second `participant-added` for her leaves one row and sends no second read of her answers

#### Scenario: web-live-lesson/R18-S2 Many students added at once
- **GIVEN** the presence read of the first of 30 `participant-added` events is pending
- **WHEN** the other 29 arrive and the read then answers without them
- **THEN** exactly one more presence read is sent, and its answer lists all of them

#### Scenario: web-live-lesson/R18-S3 A failed presence read is repeated
- **GIVEN** `participant-added` names «Вера Щукина»
- **WHEN** the presence read answers 500, fails on the network, or has no answer for 10 s, which cancels it, again and again
- **THEN** it is sent again after 2 s, 5 s, 10 s, 30 s and then every 30 s, with no row for her and no error text
- **AND** once one succeeds she is listed and no further presence read is sent
- **AND** when the one that succeeds does not contain her, she is not listed and no further presence read is sent
- **AND** when `participant-removed` names her first, no further presence read is sent

#### Scenario: web-live-lesson/R18-S4 An older answer changes no newer fact
- **GIVEN** `participant-added` has named «Вера Щукина» and the presence read is pending
- **WHEN** `presence-changed` says she is connected, and the read then answers her not connected
- **THEN** her row is marked "Connected"
- **AND** when instead `participant-removed` names her before the answer, she is not listed
- **AND** an answer that lacks «Борис Ёлкин» removes no row

#### Scenario: web-live-lesson/R18-S5 A state names a student the page does not list
- **GIVEN** the connection was lost while «Вера Щукина» was added
- **WHEN** the next `state` names all three
- **THEN** a presence read is sent, and its answer lists her with the mark of that `state`

#### Scenario: web-live-lesson/R18-S6 A removed student leaves the list
- **GIVEN** focus on "Answers: Борис Ёлкин"
- **WHEN** `participant-removed` names him
- **THEN** his row is gone, the count line is "Connected: 1 of 1", the items count "of 1", focus is on the heading "Students" and no status region gets a new text
- **AND** when `participant-removed` then names «Анна Петрова», the panel says "No students in this live lesson." and "Add students" is offered

#### Scenario: web-live-lesson/R18-S7 The open student is removed
- **GIVEN** the open panel of «Борис Ёлкин»'s answers with no typed text
- **WHEN** `participant-removed` names him
- **THEN** the panel shows the list without him, and the answer region reads "Борис Ёлкин is no longer in this live lesson."
- **AND** in a run with typed comment text, the panel stays with that text and the notice

#### Scenario: web-live-lesson/R18-S8 Removed and added again
- **GIVEN** `participant-removed` has named «Борис Ёлкин»
- **WHEN** `participant-added` names him
- **THEN** he is listed again and his answers are read again
- **AND** a `participant-added` for «Анна Петрова», listed and not removed, keeps her row, her mark "Connected", her counts and the count line, also while the presence read it starts is pending and when that read fails

#### Scenario: web-live-lesson/R18-S9 The answer of an own add and its events
- **GIVEN** the add request of web-live-lesson R17 for «Вера Щукина» is pending
- **WHEN** `participant-added` names her before the 200, or after it
- **THEN** she is listed once
- **AND** when a presence read has marked her "Connected" before the 200, the 200 leaves that mark and the count line unchanged
- **AND** with the connection lost and no event at all, the 200 lists her, with no mark, and her answers are read

#### Scenario: web-live-lesson/R18-S10 A late 200 restores no removed student
- **GIVEN** the add request for «Вера Щукина» is pending
- **WHEN** `participant-removed` names her and the request then answers 200 with her among the participants
- **THEN** she is not listed
- **AND** in a run where the connection is lost, a new `state` that does not name her arrives with no `participant-removed`, and the request then answers 200 with her, she is not listed either

#### Scenario: web-live-lesson/R18-S11 An older session read takes no name away
- **GIVEN** a session read without «Вера Щукина» is pending
- **WHEN** the add of her answers 200, and the session read answers after it
- **THEN** she stays listed

#### Scenario: web-live-lesson/R18-S12 The session ends during the presence read
- **GIVEN** the presence read is pending
- **WHEN** `ended` arrives, and the read then answers
- **THEN** the ended state stays and no further presence read is sent
- **AND** when instead the presence read answers 404 and the session read that follows answers 404, or with `endedAt` set, the page shows the ended state
- **AND** when `ended` arrives while a failed read waits to be repeated, no further presence read is sent
- **AND** when the teacher leaves the page while the read is pending or a repeat waits, no further presence read is sent

#### Scenario: web-live-lesson/R18-S13 An answer saved before the student is named
- **GIVEN** `participant-added` has named «Вера Щукина» and the presence read is pending
- **WHEN** `answer-saved` names her, and then the presence read answers
- **THEN** her first read of answers holds that answer in her counts, and it is not announced

#### Scenario: web-live-lesson/R18-S14 A listed student with no mark is read again
- **GIVEN** `participant-removed` has named «Борис Ёлкин»
- **WHEN** `participant-added` names him and the presence read answers 500
- **THEN** his row stands with no mark
- **AND** the presence read is sent again after 2 s, and once it answers him connected his row is marked "Connected" and no further presence read is sent

## MODIFIED Requirements

### Requirement: R2 A teacher follows a running live lesson on its page

For teachers only, `/teacher/live/<sessionId>` SHALL show the lesson's title, the start time, the participants by name with marks from the event stream, and for an added student from the presence read, and the lesson as its preview shows it, except that a part hidden from students keeps its heading and mark (R10), sending nothing entered there. An unknown session SHALL show not found, a failed read an error with retry, an ended one the ended state. It SHALL fit 360 px, in English and Russian.

#### Scenario: web-live-lesson/R2-S1 A running live lesson with a mixed list
- **GIVEN** the setup that every scenario of R2 and R3 has unless it says otherwise: "the page" is `/teacher/live/s1` of a teacher with the UI in English; "the session" is the answer of `GET /api/teacher/live-sessions/s1`, active, started at `2026-03-02T09:00:00Z`, for the lesson «Прошедшее время» of the course "Русский A2", with the participants «Анна Петрова» and «Борис Ёлкин»; "the stream" is the one of `/api/teacher/live-sessions/s1/events`
- **AND** the lesson has a part «Разминка» with a shown item and a hidden item
- **WHEN** the teacher opens the page and `state` arrives with «Анна Петрова» connected and «Борис Ёлкин» not
- **THEN** the `h1` is «Прошедшее время», with "Started: " and the start time as a long date and a short time in the browser's time zone, "Connected: 1 of 2" and an "End live lesson" button
- **AND** under the heading "Students" each name stands once, with the word "Connected" or "Not connected"
- **AND** the page shows "Students do not see what you enter here.", the part «Разминка», its shown item with `lang="ru"`, and not the hidden item
- **AND** the back link "Back: Прошедшее время" leads to the lesson page, and no item of the navigation rail is current
- **AND** one stream is open and no presence request is sent

#### Scenario: web-live-lesson/R2-S2 Before the first state
- **WHEN** the session and the lesson are read and no `state` has arrived
- **THEN** the title, the start time, the button, both names and the lesson are shown, with no mark, no "Connected" line and no connection notice

#### Scenario: web-live-lesson/R2-S3 A student connects and leaves
- **GIVEN** a page whose `state` shows both students not connected
- **WHEN** `presence-changed` says «Анна Петрова» is connected, and later that she is not
- **THEN** her mark and the count follow each time: "Connected: 1 of 2", then "Connected: 0 of 2"
- **AND** no status region gets a new text
- **AND** a `presence-changed` with a student id that is not listed, or with `teacherConnected` only, changes nothing and sends no request

#### Scenario: web-live-lesson/R2-S4 A later state replaces the marks and the list
- **GIVEN** a page with both students listed
- **WHEN** a later `state` carries «Анна Петрова» only, connected
- **THEN** «Борис Ёлкин» leaves the list and the count is "Connected: 1 of 1"
- **AND** no session read is sent
- **AND** a `state` after that which carries both again lists both, with their marks

#### Scenario: web-live-lesson/R2-S5 A state of another session
- **GIVEN** a page that has read the session and has no `state` yet
- **WHEN** the first `state` carries the `sessionId` `s2`
- **THEN** the page reads the session again and applies none of that state's marks
- **AND** a failed second read changes nothing shown
- **AND** a second read answered 404 shows not found, closes an open end confirmation and puts focus on the `h1` when it removed the focused element

#### Scenario: web-live-lesson/R2-S6 No participants
- **GIVEN** a session with no participants
- **WHEN** the page is shown and `state` arrives
- **THEN** the panel says "No students in this live lesson." and the count line is "Connected: 0 of 0"
- **AND** the lesson and the "End live lesson" button are shown

#### Scenario: web-live-lesson/R2-S7 A lesson that is loading or has no parts
- **GIVEN** the lesson has no parts
- **WHEN** the session is read and the lesson is not yet
- **THEN** the `h1` is "Live lesson" and the lesson area says "Loading…", with the names and the button shown
- **AND** the back link reads "Back: Lesson", as also when the lesson answers 404
- **AND** once the lesson is read, the `h1` is its title and the area says "This lesson has no content yet."

#### Scenario: web-live-lesson/R2-S8 A part that fails to load
- **GIVEN** a lesson with two parts whose second items request fails
- **WHEN** the page is shown
- **THEN** the first part shows its items, and the second shows the preview page's error for items with "Try again"
- **AND** a successful "Try again" shows the items and moves focus to that part's heading, with the stream kept

#### Scenario: web-live-lesson/R2-S9 The lesson cannot be loaded
- **WHEN** the session is read and the lesson's parts request answers 500
- **THEN** the lesson area shows the preview page's load error with "Try again", and the participants and the "End live lesson" button stay usable
- **AND** a successful "Try again" shows the lesson and moves focus to the `h1`
- **AND** when instead the lesson answers 404, the area shows the preview page's "lesson not found" message

#### Scenario: web-live-lesson/R2-S10 Nothing entered in the lesson is sent
- **GIVEN** a running page whose lesson has answerable items
- **WHEN** the teacher chooses, types and presses in them
- **THEN** no request with a method other than `GET` is sent

#### Scenario: web-live-lesson/R2-S11 An unknown live lesson
- **WHEN** the session read answers 404
- **THEN** the `h1` is "Live lesson", with the error "This live lesson could not be found." and a "Go to courses" link to `/teacher`
- **AND** no list, lesson or button is shown, no stream is opened and no lesson is read

#### Scenario: web-live-lesson/R2-S12 A failed session read and its retry
- **GIVEN** the session read is pending
- **THEN** the page shows the `h1` "Live lesson" and "Loading…"
- **WHEN** the read answers 500
- **THEN** the error "The live lesson could not be loaded." is shown with "Try again", and no stream is opened
- **AND** a failed retry keeps the error and the focus on the button, and a second press while it is pending sends nothing
- **AND** a successful retry shows the running page with focus on the `h1`, unless the teacher has moved focus to another control
- **AND** a retry that answers 404, or with `endedAt` set, shows the not-found or the ended state with focus on the `h1`, on the same condition

#### Scenario: web-live-lesson/R2-S13 An ended live lesson on load
- **WHEN** the session read answers with `endedAt` set
- **THEN** the page shows the `h1` "Live lesson", the start time, the notice "The live lesson has ended." and a "Go to the lesson" link to the lesson page
- **AND** no list, lesson or "End live lesson" button is shown, no stream is opened and no lesson is read

#### Scenario: web-live-lesson/R2-S14 The page in Russian
- **GIVEN** the UI is in Russian
- **WHEN** the running page is shown after a `state` with one of two students connected, and the confirmation is then opened
- **THEN** the page reads «Начало: …», «В сети: 1 из 2», «Ученики», «В сети», «Не в сети», «Ученики не видят то, что вы вводите здесь.» and «Завершить онлайн-урок»
- **AND** the confirmation reads «Завершить онлайн-урок?», «Ученики будут отключены. Завершённый онлайн-урок нельзя продолжить.», «Не завершать» and «Завершить онлайн-урок»

#### Scenario: web-live-lesson/R2-S15 Only a teacher gets the page
- **WHEN** a student opens `/teacher/live/s1`, or an admin does, or a visitor who is not logged in
- **THEN** the student is sent to the student home, the admin to `/admin` and the visitor to the login page
- **AND** no session read and no stream request is sent

#### Scenario: web-live-lesson/R2-S16 Long names on a phone and many names on a desktop
- **GIVEN** a window 360 CSS px wide, a lesson with a long title without spaces and a student with a long Cyrillic name without spaces
- **WHEN** the teacher opens the page
- **THEN** the page does not scroll sideways, and the name and its mark are both shown
- **AND** the "End live lesson" button is shown in the page head, not in a menu, with a gap between it and the line "Students do not see what you enter here."
- **AND** in a window of 1280x800 with 30 participants, the panel named "Students" takes keyboard focus and the arrow keys scroll it to the last name

#### Scenario: web-live-lesson/R2-S17 A student's presence on the real application
- **GIVEN** a teacher's live session with one student, started through the API
- **AND** then the student's browser has opened the student event stream, got its `state` and holds it open
- **WHEN** the teacher opens the page
- **THEN** the page shows the lesson title and "Connected: 1 of 1", with the student's name marked "Connected"

#### Scenario: web-live-lesson/R2-S18 The mark of an added student
- **GIVEN** a running page whose `state` shows «Анна Петрова» connected and «Борис Ёлкин» not
- **WHEN** `participant-added` names «Вера Щукина» and the presence read answers her connected
- **THEN** her name stands with the word "Connected" and the count line is "Connected: 2 of 3"
