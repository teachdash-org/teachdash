# web-live-lesson Specification

## Purpose
Gives the teacher a page to follow a running live lesson, with the lesson and who is connected, and to end it. Keeps the live lesson pages of the teacher and the student up to date from the server's event stream, and tells the reader when that connection is lost and restored.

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
