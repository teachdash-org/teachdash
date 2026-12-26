# web-live-lesson Specification

## Purpose
Lets the teacher start a live lesson from the lesson page by choosing the students, and shows on the teacher's start page that one is running, with a link to it. Gives the teacher a page to follow a running live lesson, with the lesson and who is connected, and to end it. Gives the student a page to follow the running live lesson, answer its items, see the teacher's reviews and resets as they come, and keep reading the lesson after it ends. Shows on every other signed-in page of a student that a live lesson is running, with a link to join it. Keeps the live lesson pages of the teacher and the student up to date from the server's event stream, and tells the reader when that connection is lost and restored.

In the scenarios of R13 and R14, "the stream" is the one for the page's url, "the session read" is a `GET` of the page's session url, and `onLost` and `onRestored` are callbacks the page gives. A `state` event, not the opening of a stream, counts as connected. The browser "gives up" when the stream reports an error and is closed; during its own retry the stream reports an error and is still connecting.

## Requirements

### Requirement: R13 A page receives the events of the live stream and knows its status

A page SHALL keep one event stream open for its url and get each event's parsed data in its newest handler of that name; an event with no handler or malformed data is ignored. Status SHALL be `connecting`, then `connected` on `state`. An `ended` event or another session's `state` SHALL close the stream for good with status `ended`. A null url opens nothing; a changed url or session url starts over; after unmount nothing happens.

#### Scenario: web-live-lesson/R13-S1 The first state event connects
- **GIVEN** a page with the url `student/live-session/events`
- **WHEN** it is rendered
- **THEN** one stream to `/api/student/live-session/events` is open, the status is `connecting`, also after the stream reports that it is open, and the announcement is empty
- **AND** when `state` arrives, the status is `connected`, the `state` handler gets the parsed data, and neither `onLost` nor `onRestored` is called

#### Scenario: web-live-lesson/R13-S2 Each event reaches the handler of its name
- **GIVEN** a connected page with handlers for some events only
- **WHEN** `state-changed`, `presence-changed`, `answer-saved`, `answer-updated`, `draft-changed` and `ended` events arrive
- **THEN** each one with a handler calls it once with the parsed data, each time the event arrives
- **AND** an event without a handler changes nothing and raises no error

#### Scenario: web-live-lesson/R13-S3 A re-render keeps the stream and uses the newest handlers
- **GIVEN** a connected page
- **WHEN** it is rendered again with new handler and callback functions and an event arrives
- **THEN** the same stream is still the only one and only the new handler is called
- **AND** a later restore calls only the new `onRestored`

#### Scenario: web-live-lesson/R13-S4 A malformed event is ignored
- **GIVEN** a page whose stream has sent no event yet
- **WHEN** a `state` with data that is not JSON arrives
- **THEN** no handler is called and the status stays `connecting`
- **AND** after a valid `state`, an `answer-updated` with data that is not JSON calls no handler, the stream stays open and `connected`, and the next valid event is delivered

#### Scenario: web-live-lesson/R13-S5 The ended event closes the stream for good
- **GIVEN** a connected page with an `ended` handler
- **WHEN** `ended` arrives
- **THEN** the handler is called with the parsed data when the stream is already closed, the status is `ended` and the announcement is empty
- **AND** for 30 minutes after it, also on a return to the tab or `online`, no stream is opened, no request is sent and no handler or callback is called, also for a late event or error of the closed stream
- **AND** without an `ended` handler the status and the closing are the same

#### Scenario: web-live-lesson/R13-S6 Another session's state after a reconnect ends the page
- **GIVEN** a page connected to session `s1`
- **WHEN** the stream drops, the browser reconnects and `state` carries session `s2`
- **THEN** the status is `ended` and the stream is closed
- **AND** that `state` reaches no handler, and neither `onRestored` nor the `ended` handler, which gets only the server's `ended` event, is called

#### Scenario: web-live-lesson/R13-S7 Another session in the session read ends the page
- **GIVEN** a page that was connected to session `s1` and whose browser gave up on the stream
- **WHEN** the session read answers 200 with `id` `s2` and no `endedAt`
- **THEN** the status is `ended` and no new stream is opened

#### Scenario: web-live-lesson/R13-S8 A null url opens nothing
- **GIVEN** a page with a null url
- **WHEN** 30 minutes pass
- **THEN** no stream is opened, no request is sent and the status stays `connecting`
- **AND** when the page then gets a url, one stream is opened
- **AND** when its url becomes null again, that stream is closed, the status is `connecting` and no request is sent

#### Scenario: web-live-lesson/R13-S9 A changed url starts over
- **GIVEN** a page connected to session `s1`, then dropped and `lost`
- **WHEN** its url changes
- **THEN** the old stream is closed, the status is `connecting`, the announcement is empty and only the new url's stream is open
- **AND** nothing of the old url calls a handler or callback or sends a request afterwards, and a `state` of session `s2` on the new stream connects and calls no `onRestored`
- **AND** a changed session url starts over in the same way

#### Scenario: web-live-lesson/R13-S10 A double mount leaves one stream
- **GIVEN** a page under React StrictMode
- **WHEN** it is rendered
- **THEN** exactly one stream is open

#### Scenario: web-live-lesson/R13-S11 Unmounting stops everything
- **GIVEN** three pages: one with an open stream, one waiting to reconnect and one with a session read in progress
- **WHEN** each page is unmounted, then the read is answered and 30 minutes pass
- **THEN** every stream is closed and no new one is opened, no request is sent and no handler or callback is called

### Requirement: R14 A dropped live stream is restored and the reader is told

After a drop the browser's own retry SHALL run; if it gives up, the session read SHALL end the page or a new stream follows. New streams and failed reads SHALL wait 2, 5, 10, then every 30 s, counted apart. With no `state` for 8 s the status SHALL be `lost`. Later connections' `state` SHALL call `onRestored`. Loss and restore SHALL be announced in the UI language. Return to the tab and `online` SHALL re-check the connection. Until ended, `GET /api/me` SHALL be sent every 10 minutes.

#### Scenario: web-live-lesson/R14-S1 A short drop is left to the browser and only restores
- **GIVEN** a connected page
- **WHEN** the browser starts its own retry and `state` arrives within 8 s
- **THEN** the page opens no stream and sends no session read, the status stays `connected`, `onLost` is not called and the announcement stays empty
- **AND** `onRestored` is called once, after the `state` handler
- **AND** after 30 more minutes connected, `onLost` is still not called

#### Scenario: web-live-lesson/R14-S2 A loss of 8 seconds is announced, then the restore
- **GIVEN** a connected page with the UI in English
- **WHEN** the stream drops and no `state` arrives
- **THEN** after 7.9 s the status is still `connected`, and at 8 s it is `lost`, `onLost` has been called once and the announcement is "Connection lost. Reconnecting…"
- **AND** further errors do not call `onLost` again
- **AND** when `state` arrives, the status is `connected`, `onRestored` is called once after the `state` handler and the announcement is "Connection restored.", which stays until the next loss
- **AND** a second drop with no `state` for 8 s makes the status `lost` again, with `onLost` called twice in all and the lost text back, and the next `state` restores and announces the restore again
- **AND** a switch of the UI language changes the announced text and keeps the same stream
- **AND** with the UI in Russian the two texts are «Соединение потеряно. Переподключение…» and «Соединение восстановлено.»

#### Scenario: web-live-lesson/R14-S3 A first connection that fails
- **GIVEN** a page whose stream never sends `state`
- **WHEN** 8 s pass
- **THEN** the status goes from `connecting` to `lost`, `onLost` is called once and the loss is announced
- **AND** a later `state` gives `connected`, calls `onRestored` and announces the restore
- **AND** when instead the first connection drops and the next one sends `state` within 8 s, `onRestored` is called and the announcement stays empty

#### Scenario: web-live-lesson/R14-S4 A stream that closes without an event does not reset the waits
- **GIVEN** a page that has waited 2 s and 5 s, each time after a give-up and a session read of an active session
- **WHEN** the new stream opens, closes without any event and the browser then gives up
- **THEN** the next new stream comes 10 s after the session read
- **AND** repeated closing without an event, with the browser still retrying, sends no session read and makes the status `lost` 8 s after the first drop

#### Scenario: web-live-lesson/R14-S5 The session read ends the page
- **GIVEN** a connected page whose browser gives up on the stream
- **WHEN** the one session read, sent at once, answers 204, 404, 200 with `endedAt` set, 401 or 403
- **THEN** the status is `ended`, the announcement is empty, and no new stream or session read follows
- **AND** a 401 or 403 is also handled as on any other request: sign-in or the role check
- **AND** the page's `ended` handler is not called

#### Scenario: web-live-lesson/R14-S6 An active session gets a new stream
- **GIVEN** a connected page whose browser gives up on the stream
- **WHEN** the session read answers 200 with the same `id` and no `endedAt` (a teacher's read has `endedAt: null`, a student's has none)
- **THEN** one new stream is opened 2 s later and not before
- **AND** its `state` gives `connected` and calls `onRestored`

#### Scenario: web-live-lesson/R14-S7 A failed session read is repeated
- **GIVEN** a page whose browser gave up on the stream
- **WHEN** the session read answers 500, fails on the network, or has no answer for 10 s, which cancels it
- **THEN** no stream is opened and the status is not `ended`
- **AND** the session read is sent again after the next wait

#### Scenario: web-live-lesson/R14-S8 The waits grow and a state resets them
- **GIVEN** a page whose every new stream is refused while the session reads show an active session or fail
- **WHEN** this repeats
- **THEN** the waits before a new stream are 2 s, 5 s, 10 s, 30 s and then 30 s each time, and the waits before a failed read is repeated are the same, counted apart
- **AND** a successful read sets only the read waits back to 2 s: after three failed reads, the first new stream follows the successful one by 2 s, and when that stream is refused and the next read fails, the read is repeated 2 s later
- **AND** after a `state`, both start at 2 s again

#### Scenario: web-live-lesson/R14-S9 The session is kept alive every 10 minutes
- **GIVEN** a page with a url
- **WHEN** 30 minutes pass, part of them with the status `lost`
- **THEN** `GET /api/me` is sent after 10, 20 and 30 minutes
- **AND** a network error, a 500 or a 403 answer of it changes nothing

#### Scenario: web-live-lesson/R14-S10 A 401 of the keep-alive ends the page
- **GIVEN** a connected page
- **WHEN** `GET /api/me` answers 401
- **THEN** the status is `ended`, the stream is closed and no further request is sent
- **AND** the 401 is also handled as on any other request
- **AND** the page's `ended` handler is not called

#### Scenario: web-live-lesson/R14-S11 A return to the tab or to the network replaces the stream
- **GIVEN** a connected page
- **WHEN** the tab becomes visible after 60 s or more hidden, or the browser reports `online`
- **THEN** the old stream is closed and one new one is opened at once, its `state` calls `onRestored`, and with a `state` within 8 s the status stays `connected` and nothing is announced
- **AND** a stream that the browser is still retrying is replaced the same way, the 8 s still counted from the drop: with `online` 7 s after it and no `state`, the status is `lost` 1 s later
- **AND** without a `state` for 8 s the status is `lost`
- **AND** a return after less than 60 s hidden keeps the stream
- **AND** a page rendered while the tab is hidden counts as hidden from then: a return 60 s or more later replaces its stream

#### Scenario: web-live-lesson/R14-S12 A return runs what is waiting and overdue
- **GIVEN** a page waiting to reconnect, more than 10 minutes by the clock after its last `GET /api/me`, the timers not yet run
- **WHEN** the tab becomes visible, after any time hidden, or the browser reports `online`
- **THEN** the waiting reconnect step (a session read or a new stream) runs at once and `GET /api/me` is sent at once
- **AND** a `GET /api/me` that is not yet due is not sent
- **AND** with an open stream and nothing waiting, an overdue one is sent at once too, and the next one 10 minutes after it, not before

#### Scenario: web-live-lesson/R14-S13 A running session read is left alone
- **GIVEN** a page with a session read in progress
- **WHEN** the tab becomes visible after 60 s hidden, or the browser reports `online`
- **THEN** no second session read is sent and no stream is opened until the read is answered

#### Scenario: web-live-lesson/R14-S14 The two events of one wake open one stream
- **GIVEN** two pages, one connected and one waiting to open a new stream, each with an overdue `GET /api/me`
- **WHEN** the tab becomes visible after 60 s hidden and the browser reports `online` right after it
- **THEN** each page opens one new stream and sends one `GET /api/me`
- **AND** a return or `online` less than 5 s after a stream was opened, before its `state`, keeps that stream
- **AND** from 5 s on, still without a `state`, `online` replaces it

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

### Requirement: R4 A student is told of a running live lesson and can join it

While a live session runs, every signed-in student page but `/student/live` SHALL show a bar at the bottom with the lesson title and "Join", a link there. It SHALL read the session as R15 does: at once, then 15 s after each answer and on focus or return to the tab, one at a time, errors silent. In a very small window it SHALL stand at the end of the page (S31). It SHALL move no content, cover no focused control, be announced once per session and never leave focus on `<body>`.

#### Scenario: web-live-lesson/R4-S1 Which pages show it
- **GIVEN** the setup that every scenario of R4 has unless it says otherwise: a student with the UI in English and a visible tab; "the read" is `GET /api/student/live-session`, answering 200 `{"id":"s1","courseId":"c1","lessonId":"l1","lessonTitle":"Прошедшее время","teacherName":"Анна Петрова","startedAt":"2026-03-02T09:00:00Z"}`; "the bar" is what R4 shows
- **WHEN** the student opens, in separate runs, `/student`, a course, a lesson (with its results), the homework list, a homework, the teachers page, the dictionary, practice, `/profile` and an unknown address
- **THEN** each sends the read at once, without waiting for the page's own requests, and shows the bar below the page's content

#### Scenario: web-live-lesson/R4-S2 The text, the link and the icon
- **WHEN** the read answers
- **THEN** the bar says "Your teacher started a lesson: Прошедшее время" in a neutral status region, and holds a link "Join" with the `play` icon to `/student/live`
- **AND** the title has no `lang` attribute, and there is no heading and no close button

#### Scenario: web-live-lesson/R4-S3 Nothing on the live page
- **WHEN** the student is on `/student/live` while it loads, shows the running lesson, the ended lesson, "There is no live lesson now." or the load error, and 60 s, a window focus and a return to the tab pass
- **THEN** there is no bar, and the bar sends no read: the only reads are the page's own

#### Scenario: web-live-lesson/R4-S4 Nobody else gets it
- **WHEN** a teacher, an admin or a visitor who is not logged in opens a page, and a signed-in student opens `/join`, `/verify-email` or `/set-password`
- **THEN** no read is sent and there is no bar

#### Scenario: web-live-lesson/R4-S5 No live lesson
- **WHEN** the read answers 204
- **THEN** no bar, link, border or background is shown, the empty status region takes no space and nothing is reserved at the bottom

#### Scenario: web-live-lesson/R4-S6 The read is repeated every 15 seconds
- **WHEN** a read answers
- **THEN** the next one is sent 15 s after the answer, and not before

#### Scenario: web-live-lesson/R4-S7 A hidden tab
- **WHEN** the tab is hidden and more than 15 s pass
- **THEN** no read is sent
- **WHEN** the tab is visible again
- **THEN** one read is sent at once
- **AND** a page opened in a hidden tab sends its first read when the tab becomes visible

#### Scenario: web-live-lesson/R4-S8 The window gets focus
- **GIVEN** no read is pending
- **WHEN** the window gets focus
- **THEN** one read is sent at once, and the next one 15 s after its answer

#### Scenario: web-live-lesson/R4-S9 One read at a time
- **GIVEN** a read is pending
- **WHEN** the window gets focus and the tab is reported visible
- **THEN** no second read is sent
- **AND** with no read pending, both events together send one read

#### Scenario: web-live-lesson/R4-S10 A read that gets no answer
- **WHEN** a read has no answer for 10 s
- **THEN** it is aborted, what is shown does not change, and the next read is sent 15 s later

#### Scenario: web-live-lesson/R4-S11 A failed read
- **GIVEN** in one run the bar is shown and in a second it is not
- **WHEN** a read answers 500, fails on the network, or answers 200 with a body that is not a session
- **THEN** what is shown does not change and no error is shown
- **AND** the next read is sent 15 s later and its answer is shown

#### Scenario: web-live-lesson/R4-S12 A read answers 401 or 403
- **WHEN** a read answers 401, and in a second run 403
- **THEN** it is handled as on any other request: sign-in in the first run, the role check in the second

#### Scenario: web-live-lesson/R4-S13 The lesson ends while the page is open
- **GIVEN** the bar is shown
- **WHEN** the next read answers 204
- **THEN** the bar is gone and nothing is reserved for it
- **AND** in a second run with focus on "Join", focus is then on the page's `h1`, or on `main` where there is no `h1`, never on `<body>`, and the page has not scrolled

#### Scenario: web-live-lesson/R4-S14 The bar takes no focus
- **GIVEN** focus is on a control of the page that the bar does not cover
- **WHEN** the bar appears, and later disappears
- **THEN** focus stays where it was

#### Scenario: web-live-lesson/R4-S15 Announced once for each session
- **GIVEN** the bar's status region is in the page before the read answers
- **WHEN** the read answers with `s1`
- **THEN** the text arrives in that region
- **AND** a later read with `s1` changes nothing in the region, so nothing is announced again
- **AND** a read with another session `s2` puts new content into the same region, with the new lesson title, and also when the title is the same as before

#### Scenario: web-live-lesson/R4-S16 A page change keeps the bar
- **GIVEN** the bar is shown on `/student`
- **WHEN** the student goes to the homework list, and the window then changes between below and at or above 64rem
- **THEN** the bar is the same element with the same text, no read is sent for either change and nothing is announced again
- **AND** the next read is sent 15 s after the last answer

#### Scenario: web-live-lesson/R4-S17 Leaving the live page
- **GIVEN** the student is on `/student/live` and the lesson runs
- **WHEN** the student goes to `/student`
- **THEN** one read of the bar is sent at once, and the bar appears with its text announced again

#### Scenario: web-live-lesson/R4-S18 Another student signs in
- **GIVEN** the bar of student A is shown
- **WHEN** student B is the signed-in user of the same tab, after a sign-out or after a role check that finds B
- **THEN** A's lesson title is shown nowhere, also before B's read answers
- **AND** B's read is sent at once, and its answer alone decides what B sees

#### Scenario: web-live-lesson/R4-S19 No content moves
- **GIVEN** a page longer than the window, scrolled to its middle
- **WHEN** the bar appears, and later disappears
- **THEN** it stands at the bottom of the window above the tab bar below 64rem, and no element of the page above it changes place or size
- **AND** the scroll position does not change, and the page grows at its end only, so its last line can be scrolled clear of the bar

#### Scenario: web-live-lesson/R4-S20 Above the tab bar and under the homework bar
- **GIVEN** a homework that can be sent, with its side panel, below 64rem and in a second run at 64rem and wider
- **WHEN** the bar appears
- **THEN** from the bottom of the window stand the tab bar (below 64rem), the live bar and the homework bar, none covering another, and no content of the side panel is under the live bar, below 64rem also with the page at its top, under the title bar
- **AND** only in a window at most 30rem high may the live bar with a very long title cover the homework bar, until the page is scrolled
- **AND** the height reserved for scrolling is the sum of the two bars, plus the tab bar's below 64rem
- **AND** when the shown live bar's height changes (a longer title, a narrower window), what is set, what is reserved and what stands above it follow
- **WHEN** the bar goes
- **THEN** the homework bar and the panel are where they were, and only the homework bar's height and the tab bar's are reserved

#### Scenario: web-live-lesson/R4-S21 The translate button stands above the highest bar
- **GIVEN** a homework page at 64rem and wider with the live bar and the homework bar
- **WHEN** words are selected where the translate button would reach the homework bar and there is room above them
- **THEN** the button stands above the selection and covers neither bar

#### Scenario: web-live-lesson/R4-S22 A covered focused field is scrolled clear once
- **GIVEN** focus is in a field of the page's content at the bottom of the window, where its box overlaps the place of the bar
- **WHEN** the bar appears
- **THEN** the page scrolls the field into view once, by no more than is needed, and focus and the caret stay in the field
- **AND** later reads scroll nothing, also when the session changes
- **AND** in a homework run with focus in a field just above the homework bar and clear of the live bar's place, the homework bar moves up over the field, and the field is scrolled clear of both bars once
- **AND** nothing is scrolled when the focused element overlaps no bottom bar, as a field that was scrolled out of the window; when focus is on nothing, on `main` (after the skip link), on a rail or tab bar item, or in a sticky or fixed box such as the homework side panel; or while a modal dialog is open, and in that run the bar is there when the dialog closes

#### Scenario: web-live-lesson/R4-S23 A press already in progress does not join
- **GIVEN** a finger or pointer is down on the page where the bar will stand
- **WHEN** the bar appears and the press ends as a click on "Join"
- **THEN** no navigation happens
- **AND** a press that starts after the bar appeared opens `/student/live`, and so does an activation by keyboard or assistive technology
- **AND** a click whose press the page never saw opens it, whatever its click count, as a screen reader, voice control or an extension may send it
- **AND** a press that ended before the bar appeared, and one under way at that moment that ended elsewhere (a click outside the bar, a cancelled pointer, a key), stops no later click

#### Scenario: web-live-lesson/R4-S24 Join by keyboard
- **GIVEN** a lesson page with typed text that is not sent
- **WHEN** the student reaches "Join" with Tab, after the page's content, and presses Enter
- **THEN** `/student/live` opens with no leave question, its `h1` has focus and the bar is gone
- **AND** a press with a modifier key opens `/student/live` in a new tab and leaves this page as it is

#### Scenario: web-live-lesson/R4-S25 Join after the lesson ended
- **GIVEN** the bar is shown and the teacher has ended the lesson since the last read
- **WHEN** the student presses "Join"
- **THEN** `/student/live` shows "There is no live lesson now." and "Go to Home"

#### Scenario: web-live-lesson/R4-S26 The bar in Russian
- **GIVEN** the UI is in Russian
- **WHEN** the bar is shown
- **THEN** it reads «Учитель начал онлайн-урок: Прошедшее время» with the link «Присоединиться»

#### Scenario: web-live-lesson/R4-S27 A long title on a phone
- **GIVEN** a window 360 CSS px wide, the UI in Russian and a lesson title of 200 characters, one of its words longer than the line
- **WHEN** the bar is shown
- **THEN** the title wraps in full, never cut or clamped, "Join" stands full width under it and the page has no horizontal scroll
- **AND** at 64rem and wider, on every page, also a lesson and a homework with centred text, the bar's banner starts at the same left edge as the content of a left-aligned page (Home, teachers, lists), is at most `--reading-width` wide, and "Join" follows it after `--space-button-gap`, not at the far right, wrapping when they do not fit one row
- **AND** from 40rem to below 64rem wide in a window at most 30rem high (a phone held sideways) the text, wrapping in full, and "Join" beside it share one row, and the homework bar there is one row too: the counts and "Send to"

#### Scenario: web-live-lesson/R4-S28 A student joins from Home on the real application
- **GIVEN** a teacher's course with one student, who is on `/student`
- **WHEN** the teacher starts a live lesson for the student through the API
- **THEN** the bar appears within 15 s of the start, without a reload, at the bottom of the window, above the tab bar where there is one
- **WHEN** the student presses "Join"
- **THEN** `/student/live` shows the lesson title as its `h1`
- **WHEN** the student returns to `/student`
- **THEN** the bar is shown on Home again
- **WHEN** the teacher ends the session
- **THEN** the bar is gone from Home without a reload

#### Scenario: web-live-lesson/R4-S29 Focus moves under a shown bar
- **GIVEN** the bar is shown on a lesson page, and in a second run on a homework page with its homework bar, with focus in a field and another field under a bar
- **WHEN** focus moves to that field by Tab, or by the on-screen keyboard's next-field control
- **THEN** the field is scrolled clear of the bars, by no more than is needed, and keeps focus
- **AND** on every student page a control scrolled to stops short of the shown bar, with room for its focus ring
- **AND** focus given by a press that is still under way scrolls nothing, also when the press began before the bar appeared, a control in a sticky or fixed box is not scrolled, and on a lesson page with no bar the frame scrolls nothing

#### Scenario: web-live-lesson/R4-S30 A page shorter than the window
- **GIVEN** Home with one course, shorter than the window by more than the bar's height, below 64rem and in a second run at 64rem and wider
- **WHEN** the bar appears
- **THEN** it stands at the bottom of the window, not directly under the content: above the tab bar below 64rem, and right of the rail across the main column from 64rem
- **AND** no element of the page changes place, width or height, and the page does not become scrollable
- **AND** so it is on a short lesson page and a short homework page, whose white reading area ends where the bar begins

#### Scenario: web-live-lesson/R4-S31 A very small window
- **GIVEN** a window below 40rem wide and at most 30rem high, as 1280x1024 at 400% zoom
- **WHEN** the bar is shown
- **THEN** it stands at the end of the page, after its content, not fixed to the window; its text is announced as elsewhere
- **AND** nothing is reserved or added for it (no `--live-bar-height`), the translate button and the check of a covered focused control do not count it, and it scrolls nothing
- **WHEN** a resize or a rotation changes the window across this limit while the bar is shown
- **THEN** the same bar moves between the end of the page and the bottom of the window, with no read and no second announcement, and at the end of the page nothing is left reserved
- **AND** when it is fixed again it is as S19 to S22 say, a covered focused control scrolled clear once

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
