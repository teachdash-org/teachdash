# Spec Delta

## ADDED Requirements

### Requirement: R2 A teacher follows a running live lesson on its page

For teachers only, `/teacher/live/<sessionId>` SHALL show the lesson's title, the start time, the participants by name with marks from the event stream only, and the lesson as its preview shows it, sending nothing entered there. An unknown session SHALL show not found, a failed read an error with retry, an ended one the ended state. It SHALL fit 360 px, in English and Russian.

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

### Requirement: R3 The teacher ends a live lesson and is told about its connection

The teacher SHALL be able to end the session after a confirmation, with one request per confirmation. Whatever ends it, the page SHALL show one ended state: title, start time, notice and a link to the lesson, without list, lesson or end button. A lost and a restored connection SHALL each be announced once. Focus SHALL go to the heading when the focused element is removed and else stay.

#### Scenario: web-live-lesson/R3-S1 Ending after a confirmation
- **GIVEN** a running page
- **WHEN** the teacher presses "End live lesson"
- **THEN** a dialog "End the live lesson?" says "Students will be disconnected. An ended live lesson cannot be resumed.", with "Keep it running" before "End live lesson" and focus on "Keep it running", and nothing is sent
- **WHEN** the teacher confirms and the request is pending
- **THEN** the confirm button reads "Ending…" and the dialog's controls are disabled
- **WHEN** `POST /api/teacher/live-sessions/s1/end` answers 204
- **THEN** the dialog closes and the page shows the lesson title, the start time, "The live lesson has ended." and "Go to the lesson", with focus on the `h1`
- **AND** the list, the lesson and the "End live lesson" button are gone, and the stream is closed

#### Scenario: web-live-lesson/R3-S2 Keeping the lesson running
- **WHEN** the teacher opens the confirmation and presses "Keep it running", or closes it by Escape or the close button
- **THEN** no request is sent, the dialog closes, focus returns to "End live lesson" and the page stays as it was

#### Scenario: web-live-lesson/R3-S3 A double press sends one request
- **WHEN** the teacher presses the confirm button twice before the answer comes
- **THEN** one `POST` is sent

#### Scenario: web-live-lesson/R3-S4 A 404 on ending
- **WHEN** the end request answers 404
- **THEN** the page shows the ended state as after a 204, with no error

#### Scenario: web-live-lesson/R3-S5 A failed end and its retry
- **WHEN** the end request answers 500
- **THEN** the dialog stays with the error for that answer below its buttons, focus on the confirm button, and the page behind is unchanged
- **AND** confirming again sends one more request, and its 204 gives the ended state

#### Scenario: web-live-lesson/R3-S6 Ended from another tab
- **GIVEN** a connected page with focus on a control of the lesson, and no dialog
- **WHEN** the stream sends `ended`
- **THEN** the page shows the ended state with no error, the notice in a status region that was already in the page, and focus on the `h1`
- **AND** no end request and no session read is sent

#### Scenario: web-live-lesson/R3-S7 Ended elsewhere while the confirmation is open
- **GIVEN** the confirmation is open
- **WHEN** the stream sends `ended`
- **THEN** the dialog closes with no error, the page shows the ended state and focus is on the `h1`
- **AND** no end request is sent

#### Scenario: web-live-lesson/R3-S8 The ended event before the answer
- **GIVEN** the end request is pending
- **WHEN** the stream sends `ended`, and the request then answers 204 or fails
- **THEN** the dialog closes at the event, the ended state stays with focus on the `h1`, and no error is shown at any time

#### Scenario: web-live-lesson/R3-S9 The lesson is deleted during the session
- **GIVEN** a running page
- **WHEN** the lesson is deleted, so that the stream sends `ended`, or the browser gives up on the stream and the session read answers 404
- **THEN** the page shows the ended state with the lesson title it had and the "Go to the lesson" link

#### Scenario: web-live-lesson/R3-S10 The session read after a give-up says ended
- **GIVEN** a connected page whose browser gives up on the stream
- **WHEN** the session read answers 200 with `endedAt` set
- **THEN** the page shows the ended state with no error, and no new stream is opened
- **AND** focus that was on the "End live lesson" button is on the `h1`

#### Scenario: web-live-lesson/R3-S11 A lost connection
- **GIVEN** a connected page
- **WHEN** the stream drops and no `state` arrives for 8 s
- **THEN** one notice "Connection lost. Reconnecting…" is shown below the `h1` in a status region, not an alert, and the text stands in no other live region
- **AND** the list keeps its last marks, focus does not move and nothing is disabled
- **AND** further errors add no second notice
- **AND** "End live lesson" still opens the confirmation, and a confirmed end gives the ended state

#### Scenario: web-live-lesson/R3-S12 A restored connection
- **GIVEN** a page that shows the lost notice
- **WHEN** `state` arrives with one participant fewer and new marks
- **THEN** the notice is gone, "Connection restored." stands in one visually hidden status region and in no other place
- **AND** the list and the marks are those of that `state`, no session read is sent and focus does not move
- **AND** a drop shorter than 8 s shows and announces nothing

#### Scenario: web-live-lesson/R3-S13 Focus that stays
- **GIVEN** a connected page with focus on an item of the navigation rail
- **WHEN** the stream sends `ended`
- **THEN** focus stays on that item

#### Scenario: web-live-lesson/R3-S14 Ending by keyboard
- **GIVEN** a running page on the real application
- **WHEN** the teacher presses Enter on the focused "End live lesson", then Escape, then Enter again, and then activates the dialog's "End live lesson" by keyboard
- **THEN** the first Enter opens the confirmation with focus on "Keep it running", and Escape closes it with focus back on "End live lesson"
- **AND** the confirmed end shows "The live lesson has ended." with focus on the `h1`
