# Spec Delta

## ADDED Requirements

### Requirement: R5 A student follows a running live lesson on its page

For students only, `/student/live` SHALL show the running live lesson: its title, start time, whether the teacher is connected (from the event stream only) and the lesson as the lesson page does, with answers sent by the existing flow. It SHALL keep nothing about other participants. With no live lesson it SHALL say so and SHALL NOT poll. A failed read SHALL offer a retry. It SHALL fit 360 px, in English and Russian.

#### Scenario: web-live-lesson/R5-S1 A running live lesson
- **GIVEN** the setup that every scenario of R5 and R6 has unless it says otherwise: "the page" is `/student/live` of a student with the UI in English; "the session read" is `GET /api/student/live-session`, answering 200 `{"id":"s1","courseId":"c1","lessonId":"l1","lessonTitle":"Прошедшее время","teacherName":"Анна Петрова","startedAt":"2026-03-02T09:00:00Z"}`; "the stream" is the one of `/api/student/live-session/events`
- **AND** the student's courses are "English B1" (`c2`) and «Русский A2» (`c1`, target language `ru`); the lesson `l1` of `c1` has a part «Разминка» with a free-text item `i1` «Мой день» and a free-text item `i2` «Мой вечер», none of them answered
- **WHEN** the student opens the page and `state` arrives with `sessionId` `s1` and `teacherConnected` true
- **THEN** the `h1` is «Прошедшее время», with "Started: " and the start time as a long date and a short time in the browser's time zone, and "Teacher connected"
- **AND** the part «Разминка» and both items are shown with `lang="ru"` content, and the back link "Back: Русский A2" leads to `/student/courses/c1`
- **AND** one stream is open, the lesson and the answers are read from `/api/student/courses/c1/lessons/l1` and `.../answers`, no presence request is sent and there is no "Start the lesson again" button

#### Scenario: web-live-lesson/R5-S2 Loading, and before the first state
- **GIVEN** the session read is pending
- **THEN** the page shows the `h1` "Live lesson" and "Loading…"
- **WHEN** the session read answers and the lesson is still pending
- **THEN** the `h1` is «Прошедшее время», with the "Started: " line, "Loading…", no teacher line and no connection notice
- **AND** the lesson and its answers show only when both have answered

#### Scenario: web-live-lesson/R5-S3 The teacher leaves and returns
- **GIVEN** a page whose `state` says `teacherConnected` false, showing "Teacher not connected"
- **WHEN** `presence-changed` says `{"teacherConnected":true}`, and later `false`
- **THEN** the line reads "Teacher connected" and then "Teacher not connected"
- **AND** no status region gets a new text, and no presence request is sent

#### Scenario: web-live-lesson/R5-S4 Nothing about other participants
- **GIVEN** the session read also carries `"participants":[{"studentId":"u2","name":"Борис Ёлкин"}]`, and the `state` carries `presence.participants` with `u2`
- **WHEN** the running page is shown
- **THEN** «Борис Ёлкин» and `u2` are nowhere in the page
- **AND** what the page's session read returns holds `id`, `courseId`, `lessonId`, `lessonTitle`, `teacherName` and `startedAt` only, with no `participants`

#### Scenario: web-live-lesson/R5-S5 A failed session read and its retry
- **WHEN** the session read answers 500, fails on the network, or answers 200 with a body without `lessonId`
- **THEN** the `h1` is "Live lesson", with the error "The live lesson could not be loaded." and "Try again", and no stream is opened and no lesson is read
- **AND** a second press while the retry is pending sends nothing, and a failed retry keeps the error and the focus on the button
- **AND** a successful retry shows the running page with focus on the `h1`, unless the student has moved focus to another control

#### Scenario: web-live-lesson/R5-S6 No live lesson
- **WHEN** the session read answers 204
- **THEN** the `h1` is "Live lesson", with "There is no live lesson now." and a link "Go to Home" to `/student`
- **AND** no banner, back link or lesson is shown, no stream is opened and no lesson is read
- **AND** after 30 minutes, a window focus and a return to the tab, no further session read is sent

#### Scenario: web-live-lesson/R5-S7 The lesson is not available
- **WHEN** `state` arrives while the first read of the lesson is pending, and that read then answers 404
- **THEN** the page shows "This lesson is not available. It may be closed or removed." with a link "Go to the course" to `/student/courses/c1`
- **AND** no further read of the answers is sent, and no "The live lesson has ended." is shown

#### Scenario: web-live-lesson/R5-S8 The lesson cannot be loaded
- **WHEN** the lesson read answers 500
- **THEN** the page shows "The lesson could not be loaded." with "Try again", as the lesson page does
- **AND** a successful "Try again" shows the lesson and moves focus to the `h1`, with the same stream kept
- **AND** in a second run, a lesson with no parts shows "This lesson has no content yet."

#### Scenario: web-live-lesson/R5-S9 The earlier answers cannot be loaded
- **WHEN** the lesson is read and the first answers read answers 500
- **THEN** the lesson is shown with "Your earlier answers could not be loaded." and "Try again", and no answer can be typed or sent

#### Scenario: web-live-lesson/R5-S10 Another session before the first state
- **GIVEN** the page has read the session `s1` and no `state` has arrived
- **WHEN** the first `state` carries `sessionId` `s2` and `teacherConnected` true, and the second session read answers `s2` with the lesson `l2` «Будущее время»
- **THEN** the page shows the `h1` «Будущее время», the lesson `l2` with its own answers and "Teacher connected"
- **AND** nothing typed or read for `l1` is kept, and no "The live lesson has ended." is shown
- **AND** what a request of the earlier session brings later changes nothing: a sent answer is not announced as removed, and a 404 does not end the page

#### Scenario: web-live-lesson/R5-S11 Answering on the live page
- **GIVEN** a running page
- **WHEN** the student types «Я читал» into `i1` and presses "Send"
- **THEN** one `PUT /api/student/courses/c1/lessons/l1/items/i1/answer` is sent with `{"answer":"Я читал"}`
- **AND** once it and the answers read after it answer, "Waiting for the teacher" is shown, with the typed text kept
- **AND** on a load where the answers read holds a stored answer of `i1`, its text, result and comment are shown

#### Scenario: web-live-lesson/R5-S12 Only a student gets the page
- **WHEN** a teacher opens `/student/live`, or an admin does, or a visitor who is not logged in
- **THEN** the teacher is sent to `/teacher`, the admin to `/admin` and the visitor to the login page, and no session read and no stream request is sent
- **AND** a session read answered 401 leads to the login page as any request does

#### Scenario: web-live-lesson/R5-S13 The page in Russian
- **GIVEN** the UI is in Russian
- **WHEN** the running page is shown with the teacher connected, then not connected
- **THEN** the page reads «Начало: …», «Учитель в сети» and then «Учитель не в сети», with U+00A0 after «в»
- **AND** in a run where the session read answers 204, it reads «Онлайн-урок», «Сейчас нет онлайн-урока.» and «На главную»

#### Scenario: web-live-lesson/R5-S14 A narrow window
- **GIVEN** a window below 64rem
- **WHEN** the running page is shown
- **THEN** a title bar with a back button and the course «Русский A2» stands in place of the back link, and the button leads to `/student/courses/c1`

#### Scenario: web-live-lesson/R5-S15 A live lesson on the real application
- **GIVEN** a teacher's course with one student and a lesson with a free-text item, and a live session started with that student through the API
- **WHEN** the student opens `/student/live` by its url
- **THEN** the lesson title is the `h1` and "Teacher not connected" is shown
- **WHEN** the student types an answer and sends it by keyboard, and the teacher then sets it "correct" with a comment
- **THEN** "Correct" and the comment appear without a reload
- **WHEN** the teacher ends the session
- **THEN** "The live lesson has ended.", a disabled answer field and "Go to the lesson" are shown, and at 360 CSS px wide the page does not scroll sideways

#### Scenario: web-live-lesson/R5-S16 No session after a foreign first state
- **GIVEN** the page has read the session `s1` and the lesson `l1`, and no `state` has arrived
- **WHEN** the first `state` carries `sessionId` `s2` and the second session read answers 204
- **THEN** "The live lesson has ended." is shown with the lesson `l1` read-only, and the stream is closed
- **AND** in a second run with the lesson read still pending, the page shows "There is no live lesson now." and "Go to Home", with the stream closed

#### Scenario: web-live-lesson/R5-S17 A failed second session read
- **GIVEN** the lesson `l1` is shown, the student has typed into `i2`, and no `state` has arrived
- **WHEN** the first `state` carries `sessionId` `s2` and the second session read answers 500
- **THEN** the lesson `l1` stays with the typed text, and "The live lesson could not be loaded." with "Try again" stands above it
- **AND** a "Try again" that answers `s2` with the lesson `l2` shows `l2` in place of `l1`, the typed text gone
- **AND** when the kept lesson also has its own error (a failed answers read or a failed reload), that error keeps its text and has no "Try again" while the session error stands, so the page has one page-level "Try again" (an item keeps its own)
- **AND** while the second session read is pending or failed, the answers of `l1` are not re-read and a 404 of its send or "Reload" does not end the page: the send shows "The answer could not be sent. Try again.", the "Reload" leaves the lesson as it is
- **AND** a "Try again" that answers `s1` again resumes the re-reads at once

#### Scenario: web-live-lesson/R5-S18 A word of a word list is added to the dictionary
- **GIVEN** the lesson `l1` also has a word list item `i3`
- **WHEN** the student presses "Add" on one of its words
- **THEN** one `POST /api/student/courses/c1/lessons/l1/items/i3/vocabulary` is sent with that word

### Requirement: R6 The student's live page reports its connection, keeps the lesson at the end and takes in answer changes

The page SHALL announce a lost and a restored connection once each and stay usable while lost. When the live lesson ends, for any cause, it SHALL keep the loaded lesson read-only, say that it ended and whether answers were not sent, and SHALL NOT redirect. While running it SHALL re-read the answers on stream events, window focus and return to the tab, keeping what is typed, and announce a teacher's review or reset once; the student's own change is not announced.

#### Scenario: web-live-lesson/R6-S1 A lost connection
- **GIVEN** a running page with "Teacher connected", focus on the field of `i1`
- **WHEN** the stream drops and no `state` arrives for 8 s
- **THEN** one notice "Connection lost. Reconnecting…" is shown below the `h1` in a status region, not an alert, and the text stands in no other live region
- **AND** "Teacher connected" stays, the fields and "Send" stay enabled and focus does not move
- **AND** "Send" still sends the answer, and its result is shown

#### Scenario: web-live-lesson/R6-S2 A restored connection
- **GIVEN** a page that shows the lost notice, with unsent text in `i2`
- **WHEN** `state` arrives with `teacherConnected` false
- **THEN** the notice is gone and "Connection restored." stands in one visually hidden status region and in no other place
- **AND** the line reads "Teacher not connected", the answers are read again, the lesson is not, and the unsent text and focus are as before

#### Scenario: web-live-lesson/R6-S3 The teacher ends the live lesson
- **GIVEN** a running page with a checked and commented answer in `i1`, nothing unsent, and focus on the field of `i2`
- **WHEN** the stream sends `ended`
- **THEN** a status region shows "The live lesson has ended.", the stream is closed and focus is on the `h1`
- **AND** the lesson stays with its answer, result and comment; its fields are disabled and no answer button is shown; there is no "Answer again", no "This item is in homework you sent" and no second sentence in the notice
- **AND** the "Started: " line and a link "Go to the lesson" to `/student/courses/c1/lessons/l1` are shown, the teacher line and the back link are gone, and the address stays `/student/live`

#### Scenario: web-live-lesson/R6-S4 Every other cause gives the same ended state
- **GIVEN** a running page with its lesson loaded
- **WHEN** in separate runs: the browser gives up on the stream and the session read answers 204 (also the case of closed access); a `state` of the session `s2` arrives after a `state` of `s1`; a re-read of the answers answers 404; a "Send" answers 404 and the lesson read after it answers 404
- **THEN** each shows "The live lesson has ended." with the loaded lesson read-only and "Go to the lesson"
- **AND** none shows "This lesson is not available. It may be closed or removed." or a cause, and no new stream is opened
- **AND** a later `state` or a change of the stream does not bring the running page back

#### Scenario: web-live-lesson/R6-S5 Unsent answers at the end
- **GIVEN** the student typed «Я читал» into `i2` and has not sent it
- **WHEN** the live lesson ends
- **THEN** the disabled field still shows «Я читал», and the notice reads "The live lesson has ended." and "Some answers were not sent. They stay on this page until you leave it. You may be able to send them from the lesson page."
- **AND** pressing "Go to the lesson" opens the lesson page with no question asked

#### Scenario: web-live-lesson/R6-S6 A send in flight when the lesson ends
- **GIVEN** a "Send" of `i1` is pending, nothing else unsent
- **WHEN** `ended` arrives, and the `PUT` then answers 200 and the answers read after it answers
- **THEN** the result of the answer is shown, and the notice no longer holds "Some answers were not sent."
- **AND** in a second run where the `PUT` answers 500, the typed text stays, the notice keeps the sentence and no "The answer could not be sent. Try again." is shown

#### Scenario: web-live-lesson/R6-S7 Focus that stays
- **GIVEN** a running page at a wide window with focus on a link of the navigation rail
- **WHEN** the stream sends `ended`
- **THEN** focus stays on that link
- **AND** in a second run with focus on `<body>`, focus goes to the `h1`

#### Scenario: web-live-lesson/R6-S8 The login session ends
- **GIVEN** a running page
- **WHEN** the keep-alive `GET /api/me` answers 401
- **THEN** the login page is shown with the session-ended message, as for any request

#### Scenario: web-live-lesson/R6-S9 What makes the answers be read again
- **GIVEN** a running page with its answers read
- **WHEN** in separate runs a `state` arrives, an `answer-updated` `{"itemId":"i1"}` arrives, the window gets focus, and the tab becomes visible
- **THEN** each sends one `GET .../lessons/l1/answers` 300 ms later, and no read of the lesson
- **AND** five `answer-updated` events and a window focus within 300 ms of one another send one read

#### Scenario: web-live-lesson/R6-S10 One read at a time, and a read that fails
- **GIVEN** a re-read of the answers is pending
- **WHEN** two `answer-updated` events arrive
- **THEN** no second read is sent until the first answers, and then exactly one more is sent
- **AND** a read with no answer for 10 s is aborted, and a read answered 500 or failed on the network changes nothing and shows no error
- **AND** the next event sends a read again

#### Scenario: web-live-lesson/R6-S11 An older read is dropped
- **GIVEN** a re-read of the answers is pending, sent before the student's "Send" of `i1`
- **WHEN** the `PUT` answers 200 and the older read then answers with the previous entry of `i1`
- **THEN** that answer is not applied, and the answers are read again
- **AND** the same holds for a read sent before the student's own "Answer again" was stored: the removed result does not come back
- **AND** the read an item makes after its send, or by its own "Try again", is not taken when a re-read was applied while it ran: the item keeps what the re-read brought, and the answers are read again
- **AND** "The answer could not be sent. Try again." goes when a read brings the sent value as the stored answer

#### Scenario: web-live-lesson/R6-S12 What is typed is never overwritten
- **GIVEN** the student has typed «Вечером я» into `i2` without sending, with focus there and the caret after «Вечером», and another tab of the student then sends `i2`
- **WHEN** `answer-updated` arrives and the read holds a verdict "correct" for `i1` and the other tab's answer of `i2`
- **THEN** the verdict of `i1` is shown, and the field of `i2` is the same element, still with «Вечером я», the focus and the caret in place

#### Scenario: web-live-lesson/R6-S13 A teacher's review is announced once
- **GIVEN** an answer of `i1` sent on this page and waiting for the teacher, after the connection was lost and restored
- **WHEN** `answer-updated` arrives and the read holds the same `submittedAt` with `checkedAt` set and `result` `correct`
- **THEN** "Correct" is shown, and "Your teacher reviewed an answer." stands once in the page's visually hidden status region
- **AND** an `answer-updated` whose read is unchanged announces nothing, and a later one with a new comment (`commentedAt` set) announces the text again
- **AND** after a later window focus and its unchanged read, "Connection restored." is not in the status region again
- **AND** a review first seen by a read that a `state` started, with no `answer-updated` since the last applied read, is shown and not announced; with one since then it is announced
- **AND** a verdict or comment of the answer just sent is announced also when the read after the send had failed

#### Scenario: web-live-lesson/R6-S14 The teacher resets an answer
- **GIVEN** an answer of `i1` sent on this page, with its result shown, and new unsent text typed into the field
- **WHEN** `answer-updated` arrives and the read holds no entry for `i1`
- **THEN** the result and "Answer again" of `i1` are gone, the typed text stays
- **AND** "Answer removed. You can answer again." stands once in the page's visually hidden status region
- **AND** the same holds when the answers read after that send had failed and the item shows its result with "Try again" (details not loaded)
- **AND** what is left in the field counts as unsent, also the sent text unedited, and an item locked by a refused send opens again
- **AND** a reset empties a recording or photo field, whose files are deleted; a newer unsent take or photo stays
- **AND** a reset first seen by the item's own read after a send is announced by the next applied re-read after an `answer-updated`

#### Scenario: web-live-lesson/R6-S15 The student's own change is not announced by the page
- **GIVEN** a running page
- **WHEN** the student sends an answer, or removes one with "Answer again", and `answer-updated` follows with a read that shows it
- **THEN** the page's own status region gets no text, and only the item announces its result or removal as on the lesson page
- **AND** a successful "Reload" that shows a sent answer as reviewed leaves nothing to announce later

#### Scenario: web-live-lesson/R6-S16 A later read opens fields held after a failed one
- **GIVEN** the first answers read failed and the fields are held
- **WHEN** an `answer-updated` arrives and the read answers with a stored answer of `i1`
- **THEN** "Your earlier answers could not be loaded." is gone, the field of `i1` shows the stored text with its result, and the fields can be typed in

#### Scenario: web-live-lesson/R6-S17 The connection, the end and the review in Russian
- **GIVEN** the UI is in Russian
- **WHEN** the connection is lost and restored, a teacher's review arrives, an answer is reset, and the lesson ends with unsent text
- **THEN** the page reads in turn «Соединение потеряно. Переподключение…», «Соединение восстановлено.», «Учитель проверил ответ.», «Ответ удалён. Вы можете ответить снова.», and at the end «Онлайн-урок завершён.», «Часть ответов не отправлена. Они останутся на этой странице, пока вы её не закроете. Возможно, их получится отправить на странице урока.» and «Перейти к уроку»

#### Scenario: web-live-lesson/R6-S18 A restart dialog when the lesson ends or is closed
- **GIVEN** a running page with an answered `i1` and its "Answer this item again?" dialog open
- **WHEN** the stream sends `ended`
- **THEN** the dialog stays and focus stays in it, and a confirm whose `DELETE` answers 204 leaves `i1` read-only and empty
- **AND** in a second run where the `DELETE` and the lesson read after it answer 404, the dialog shows "The answer could not be removed. Try again." and "Cancel" closes it
- **AND** the same two 404s on a running page also give the ended state, with the loaded lesson

#### Scenario: web-live-lesson/R6-S19 Nothing is re-read after the end
- **GIVEN** in separate runs a re-read of the answers waiting for its 300 ms, and one pending
- **WHEN** `ended` arrives, then the window gets focus and the tab becomes visible
- **THEN** no further read of the answers is sent, and the answer of the pending one is not applied
- **AND** after the student leaves the page, a trigger that waited for a pending read sends nothing

#### Scenario: web-live-lesson/R6-S20 The student's removal seen before it answers
- **GIVEN** a running page with an answered `i1`, and the `DELETE` of its "Answer again" pending
- **WHEN** `answer-updated` arrives, its re-read answers without `i1`, and then the `DELETE` answers 204
- **THEN** the page's own status region gets no text, and the item announces the removal as on the lesson page
- **AND** when the student then sends `i1` again, and a later `answer-updated` read holds no entry for it, "Answer removed. You can answer again." stands once in the page's status region
- **AND** a removal is over once a "Reload" shows an answer of that item again: a later reset is announced

#### Scenario: web-live-lesson/R6-S21 A reload the student asked for
- **GIVEN** a running page with unsent text in `i2`, where a "Send" of `i1` answered 400 and `i1` offers "Reload"
- **WHEN** the student presses "Reload" and the lesson read answers 500
- **THEN** the loaded lesson stays with the typed text, and "The lesson could not be loaded." with "Try again" stands above it
- **AND** the same holds, with the fields not held, when the lesson read answers 200 and the answers read 500, for that press and for a "Try again"
- **AND** a successful "Try again" shows the lesson anew, as the lesson page does, with focus on the `h1`
- **AND** in a second run where the reload answers 404, the ended state is shown with the loaded lesson
- **AND** in a third run, a restart whose reload fails shows "The answer could not be removed. Try again." in its dialog

#### Scenario: web-live-lesson/R6-S22 Re-reads and loads
- **GIVEN** the first read of the lesson is pending
- **WHEN** a `state` and an `answer-updated` arrive, and then the lesson and its answers answer
- **THEN** one more read of the answers is sent after that
- **AND** a re-read sent before a "Reload" or a "Try again" is not applied when it answers after that load started
- **AND** in a second run where the first lesson read answers 500, a window focus and an `answer-updated` send no read of the answers

#### Scenario: web-live-lesson/R6-S23 The end before the lesson has loaded
- **GIVEN** the session is read, and the lesson read is pending
- **WHEN** `ended` arrives, and the lesson and its answers then answer 200
- **THEN** the lesson is shown read-only under "The live lesson has ended.", with "Go to the lesson"
- **AND** in a second run where they answer 404, the notice stays with no "This lesson is not available. It may be closed or removed." and no "Go to the lesson"
- **AND** in a third run where the lesson read answers 500, "The lesson could not be loaded." has "Try again", and a successful press shows the lesson read-only

#### Scenario: web-live-lesson/R6-S24 A re-read takes away or disables the focused control
- **GIVEN** a running page with an answer of `i1` and focus on its "Answer again"
- **WHEN** `answer-updated` arrives and the read holds no entry for `i1`
- **THEN** focus is on the `h1`, and the page has not scrolled
- **AND** the same holds for focus on "Send" of an item that the read sets "correct" or locked by sent homework, and on the "Try again" of a failed first answers read
- **AND** the same holds for focus in a field that the read disables (locked by sent homework)
- **AND** focus on a field that stays enabled, or that a pending send had already disabled, is not moved
