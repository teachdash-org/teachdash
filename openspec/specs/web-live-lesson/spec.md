# web-live-lesson Specification

## Purpose
Keeps the live lesson pages of the teacher and the student up to date from the server's event stream, and tells the reader when that connection is lost and restored.

In the scenarios, "the stream" is the one for the page's url, "the session read" is a `GET` of the page's session url, and `onLost` and `onRestored` are callbacks the page gives. A `state` event, not the opening of a stream, counts as connected. The browser "gives up" when the stream reports an error and is closed; during its own retry the stream reports an error and is still connecting.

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
