## ADDED Requirements

### Requirement: R10 The teacher brings students to a part or an item

On a running live page each part SHALL offer "Bring students here" and each shown item "Focus", beside the item and not in it, with "Clear" beside "End live lesson" while a part or item is set. A press SHALL send the live state once. The current part and item SHALL be marked. A write SHALL show progress; a failed or 10 s unanswered one SHALL raise an alert. The ended state SHALL have no follow control or mark. It SHALL work by keyboard and at 360 px, in English and Russian.

#### Scenario: web-live-lesson/R10-S1 The controls on a running page
- **GIVEN** the setup that every scenario of R10 has unless it says otherwise: "the page" is `/teacher/live/s1` of a teacher with the UI in English, the session and the stream as in web-live-lesson/R2-S1; the lesson has the part «Разминка» (`p1`) with a shown item «Мой день» (`i1`) and a hidden item, and the part «Практика» (`p2`) with a shown item without a title (`i3`); "the write" is `PUT /api/teacher/live-sessions/s1/state`
- **WHEN** the page is shown and `state` arrives with `partId` and `itemId` null
- **THEN** each part has a quiet button "Bring students here" under its heading, named "Bring students here: {part title}", and each shown item a quiet button "Focus" directly before the item, not in its block
- **AND** the button of `i1` is named "Focus: Мой день" and that of `i3` "Focus: Практика, item 1", and the hidden item has no button
- **AND** there is no "Clear" button, nothing is marked, and no write is sent

#### Scenario: web-live-lesson/R10-S2 Focusing an item
- **WHEN** the teacher presses "Focus: Мой день"
- **THEN** one write is sent with `{"partId":"p1","itemId":"i1"}`
- **AND** once `state-changed` names them, «Разминка» has the badge "Current part" and `i1` the badge "In focus", each badge in the row of its button; the heading of «Разминка» and the block of `i1` have `aria-current="true"`, and nothing else is marked
- **AND** "Focus: Мой день" is `aria-disabled` and a press on it sends nothing, while "Bring students here: Разминка" and "Clear", which stands before "End live lesson", are usable
- **AND** the page does not scroll

#### Scenario: web-live-lesson/R10-S3 Bringing students to a part
- **GIVEN** `i1` is focused
- **WHEN** the teacher presses "Bring students here: Разминка", and in a second run "Bring students here: Практика"
- **THEN** one write is sent with `itemId` null and that part's id
- **AND** once the event arrives, only that part is marked, its "Bring students here" is `aria-disabled` and a press on it sends nothing

#### Scenario: web-live-lesson/R10-S4 Clearing
- **GIVEN** `i1` is focused
- **WHEN** the teacher presses "Clear"
- **THEN** one write is sent with `{"partId":null,"itemId":null}`
- **AND** after it no block is marked, "Clear" is gone and focus is on the `h1`
- **AND** "Focus: Мой день" is usable again and sends the same write as before the clear

#### Scenario: web-live-lesson/R10-S5 A write in progress
- **GIVEN** «Практика» is current and the write of "Focus: Мой день" is pending
- **THEN** that button reads "Sending…" with `aria-busy` and is disabled
- **AND** a press on any other "Focus", on "Bring students here" or on "Clear" sends nothing, and those buttons are not natively disabled
- **WHEN** the write answers 204
- **THEN** the button reads "Focus" again with focus on it
- **AND** in a second run where the teacher moved focus to another control while it was pending, focus stays there

#### Scenario: web-live-lesson/R10-S6 What was sent is marked without an event
- **GIVEN** no `state` or `state-changed` arrives after the press
- **WHEN** the write answers 204
- **THEN** the sent part and item are marked

#### Scenario: web-live-lesson/R10-S7 An event that arrives before the answer wins
- **GIVEN** the write of "Focus: Мой день" is pending
- **WHEN** `state-changed` names `p2` and `i3`, and the write then answers 204
- **THEN** `i3` stays marked and `i1` is not marked

#### Scenario: web-live-lesson/R10-S8 The part or item has changed
- **WHEN** the write answers 404, in a second run 400, and in a third 409 with the code `ITEM_TEACHER_ONLY`
- **THEN** one `GET /api/teacher/live-sessions/s1/state` is sent and the marks become what it answers
- **AND** an alert "That part or item has changed. Reload the page." stands under the pressed button, and focus is on that button
- **AND** the next press of a follow button removes the alert as the write is sent
- **AND** when the state read for a refused "Clear" finds nothing set, "Clear" is gone, the alert stands under the head's buttons and focus is on the `h1`

#### Scenario: web-live-lesson/R10-S9 A write that fails otherwise
- **WHEN** the write answers 500 or fails on the network, and in a second run it answers 404 and the state read after it answers 500
- **THEN** an alert "The change could not be sent. Try again." stands under the pressed button, the marks are unchanged and focus is on that button
- **AND** pressing it again sends one more write
- **AND** for a failed "Clear" the alert stands under the head's buttons

#### Scenario: web-live-lesson/R10-S10 The session is over at a write
- **WHEN** the write answers 409 with the code `LIVE_SESSION_ENDED`, and in a second run it answers 404 and the state read after it answers 404
- **THEN** the page shows the ended state of R3, with no alert

#### Scenario: web-live-lesson/R10-S11 The login session ends at a write
- **WHEN** the write answers 401
- **THEN** the login page is shown with the session-ended message, as for any request

#### Scenario: web-live-lesson/R10-S12 The ended live lesson
- **GIVEN** `i1` is focused, and in one run a write is pending
- **WHEN** `ended` arrives, or the teacher ends the session
- **THEN** there is no "Bring students here", "Focus" or "Clear" button and no mark, as also when an ended session is loaded
- **AND** the late answer of a pending write shows no alert and sends no state read

#### Scenario: web-live-lesson/R10-S13 Two tabs of the teacher
- **GIVEN** the page shows `i1` focused
- **WHEN** `state-changed`, caused by another tab, names `p2` with no item, and later both null
- **THEN** only «Практика» is marked, and then nothing, with no "Clear"
- **AND** no write is sent, no status region gets a new text and focus does not move

#### Scenario: web-live-lesson/R10-S14 The marks come from the first state too
- **GIVEN** the page has read the session and the lesson
- **WHEN** the first `state` carries `p1` and `i1`
- **THEN** both are marked and "Clear" is shown
- **AND** before that `state` nothing is marked, there is no "Clear", "Focus" and "Bring students here" are usable and send their write
- **AND** a first `state` of another session marks nothing

#### Scenario: web-live-lesson/R10-S15 A lost connection
- **GIVEN** `i1` is focused and the page shows "Connection lost. Reconnecting…"
- **THEN** the mark stays, no follow button is newly disabled and focus does not move
- **AND** "Bring students here: Практика" sends its write, and on 204 «Практика» is marked

#### Scenario: web-live-lesson/R10-S16 The teacher's own success is announced
- **WHEN** a write of "Focus: Мой день" answers 204, then one of "Bring students here: Практика"
- **THEN** the page's own follow status region says "Students were brought to: Мой день" and then "Students were brought to: Практика"
- **AND** a successful "Clear", a failed write and an event from another tab announce nothing in it
- **AND** a second success for the same place is announced again

#### Scenario: web-live-lesson/R10-S17 By keyboard
- **WHEN** the teacher reaches "Focus: Мой день" by Tab and presses Enter, then, after the answer, reaches "Clear" by keyboard and presses Enter
- **THEN** each sends its write
- **AND** focus stays on "Focus: Мой день" after the first answer, and is on the `h1` after the second

#### Scenario: web-live-lesson/R10-S18 The controls in Russian
- **GIVEN** the UI is in Russian
- **WHEN** an item is focused by the teacher, one write is pending and another has failed in each way
- **THEN** the page reads «Привести учеников сюда», «Выделить», «Снять выделение», «Отправка…», «Текущая часть», «Выделено», «Ученики направлены: …», «Эта часть или задание изменились. Обновите страницу.» and «Не удалось отправить изменение. Повторите попытку.»

#### Scenario: web-live-lesson/R10-S19 A narrow window
- **GIVEN** a window 360 CSS px wide, the UI in Russian and long part and item titles without spaces
- **WHEN** the running page is shown with an item focused
- **THEN** the page does not scroll sideways, the head's two buttons and each follow row wrap, and every button and badge is shown in full

#### Scenario: web-live-lesson/R10-S20 "Clear" disappears while it has focus
- **GIVEN** `i1` is focused and focus is on "Clear"
- **WHEN** "Clear" is pressed and its write answers 204, and in a second run `state-changed` names no part and no item, as after another tab's clear or a deleted part
- **THEN** "Clear" is gone and focus is on the `h1`
- **AND** when the teacher had moved focus to another control, focus stays there

#### Scenario: web-live-lesson/R10-S21 "Clear" does not wait for the lesson
- **GIVEN** the session is running and `state` names `p1` and `i1`
- **WHEN** the lesson read is pending, and in further runs has failed, has answered 404 or has no parts
- **THEN** "Clear" stands before "End live lesson", and a press sends the write of web-live-lesson/R10-S4
- **AND** while the session read is pending or has failed there is no "Clear"

#### Scenario: web-live-lesson/R10-S22 A request that is not answered
- **WHEN** the write of "Focus: Мой день" is unanswered for 10 s, and in a second run it answers 404 and the state read after it is unanswered for 10 s
- **THEN** the unanswered request is aborted, the alert "The change could not be sent. Try again." stands under the button, the marks are unchanged and the follow buttons send again
- **AND** a later `state-changed` naming `p1` and `i1` marks them

#### Scenario: web-live-lesson/R10-S23 A state read that is older than an event
- **GIVEN** the write of "Focus: Мой день" answered 404 and the state read after it is pending
- **WHEN** `state-changed` names `p2` and `i3`, and the read then answers `p1` and `i1`
- **THEN** `i3` stays marked and `i1` is not marked
- **AND** the alert "That part or item has changed. Reload the page." is shown

### Requirement: R11 A student follows the teacher to a part or an item

On a running live page a following student SHALL be moved to the teacher's part or item when it changes, see it highlighted and hear it announced, with keyboard focus not moved. A "Following the teacher" checkbox, on by default, SHALL stop the moving; while off and the place differs from the last applied while following, "Go to the teacher's place" SHALL be offered. Both stand in a bottom bar that hides no focused control. At the end they and the highlight SHALL go. 360 px, English and Russian.

#### Scenario: web-live-lesson/R11-S1 Following a focused item
- **GIVEN** the setup that every scenario of R11 and R12 has unless it says otherwise: the page, the reads and the stream as in web-live-lesson/R5-S1, the lesson also with a part «Практика» (`p2`) holding a free-text item without a title (`i3`); "the highlight" is the accent bar, fill, badge "Teacher is here" and `aria-current="true"` of one block; "following" means the checkbox is checked
- **AND** the lesson is shown and `state` has arrived with `partId` and `itemId` null
- **WHEN** `state-changed` names `p1` and `i2`
- **THEN** the item `i2` is scrolled to the start of the window and has the highlight, and no other block does, its part's heading included
- **AND** the page's follow status region says "Your teacher moved to: Мой вечер", and keyboard focus has not moved
- **AND** for `p2` and `i3` the text is "Your teacher moved to: Практика, item 1"

#### Scenario: web-live-lesson/R11-S2 A part without an item
- **WHEN** `state-changed` names `p2` and no item
- **THEN** the heading of «Практика» is scrolled to the start and has the highlight, not the whole part
- **AND** "Your teacher moved to: Практика" is announced

#### Scenario: web-live-lesson/R11-S3 Quick changes
- **WHEN** `state-changed` names `i1`, then `i2`, then `p2` and `i3` one right after another
- **THEN** at the end only `i3` has the highlight, the page was last scrolled to it and the region holds its text only

#### Scenario: web-live-lesson/R11-S4 The page moves under a student who is busy
- **GIVEN** following, with focus in the answer field of `i1` and unsent text there, in a second run with a dialog open, and in a third while a voice recording runs
- **WHEN** `state-changed` names `p2` and `i3`
- **THEN** the page is scrolled to `i3`, focus is still where it was, the typed text is kept, the dialog stays open and the recording goes on

#### Scenario: web-live-lesson/R11-S5 A target that is not on the page
- **GIVEN** `i1` has the highlight
- **WHEN** `state-changed` names `p2` and an item added after the page loaded
- **THEN** the page moves to the heading of «Практика», highlights it and announces "Your teacher moved to: Практика"
- **WHEN** `state-changed` then names a part added after the page loaded
- **THEN** no block is highlighted, the page does not scroll, nothing is announced and there is no "Go to the teacher's place"
- **AND** neither event sends a read of the lesson

#### Scenario: web-live-lesson/R11-S6 Turning following off
- **GIVEN** following, with `i1` highlighted
- **WHEN** the student unticks "Following the teacher", and `state-changed` then names `p1` and `i2`
- **THEN** the page does not scroll and nothing is announced, `i2` has the highlight, and "Go to the teacher's place" is shown
- **AND** the checkbox keeps focus when it was unticked
- **WHEN** `state-changed` names `p1` and `i1` again
- **THEN** "Go to the teacher's place" is gone and nothing scrolls

#### Scenario: web-live-lesson/R11-S7 Going to the teacher's place
- **GIVEN** following is off and "Go to the teacher's place" is shown for `i2`
- **WHEN** the student presses it
- **THEN** the page is scrolled to `i2` and focus is on that item's block, a group named «Мой вечер» (for `i3`: "Практика, item 1"), the button is gone, following stays off and nothing is announced
- **AND** in a second run for a part with no item, focus is on the part's heading

#### Scenario: web-live-lesson/R11-S8 Turning following on again
- **GIVEN** following is off and the teacher is at `i2`
- **WHEN** the student ticks "Following the teacher"
- **THEN** the page is scrolled to `i2` at once, focus stays on the checkbox, "Go to the teacher's place" is gone and nothing is announced
- **AND** it also scrolls when the student only scrolled away while the teacher stayed
- **AND** with no part set, or a part not on the page, nothing scrolls

#### Scenario: web-live-lesson/R11-S9 Scrolling away while following
- **WHEN** the student scrolls away from the highlighted item
- **THEN** no "Go to the teacher's place" is shown, and the next change of the teacher's place moves the page again

#### Scenario: web-live-lesson/R11-S10 The checkbox is not stored
- **GIVEN** the student has unticked "Following the teacher"
- **WHEN** the page is reloaded, or left and opened again
- **THEN** the checkbox is checked and no preference is in the browser's storage

#### Scenario: web-live-lesson/R11-S11 The bar and where it is absent
- **WHEN** the running lesson is shown, before and after the first `state`
- **THEN** a bar holds the checked checkbox "Following the teacher" and no button, with its height reserved for scrolling
- **AND** it stands at the end of a lesson shorter than the window, else at the window's bottom, above the tab bar below 64rem
- **AND** there is no bar while the session or the lesson is loading, after a failed read of the session or one that leaves no lesson shown, with no live lesson, for a lesson that is not available and for a lesson with no parts

#### Scenario: web-live-lesson/R11-S12 The live lesson ends
- **GIVEN** following is off, `i2` is highlighted and "Go to the teacher's place" has focus
- **WHEN** `ended` arrives
- **THEN** the bar, the checkbox, the button and the highlight are gone, nothing is reserved at the bottom and focus is on the `h1`
- **AND** the follow logic scrolls nothing, and a later event brings none of them back

#### Scenario: web-live-lesson/R11-S13 A lost connection
- **GIVEN** `i2` is highlighted and the page shows "Connection lost. Reconnecting…"
- **THEN** the highlight stays, and the checkbox and a shown "Go to the teacher's place" stay usable

#### Scenario: web-live-lesson/R11-S14 By keyboard
- **GIVEN** the teacher is at `i2`
- **WHEN** the student reaches the checkbox by Tab and presses Space, a change to `p2` arrives, and the student reaches "Go to the teacher's place" by Tab and presses Enter
- **THEN** following goes off, the button appears after the checkbox, and Enter moves the page and focus to the teacher's place

#### Scenario: web-live-lesson/R11-S15 Following in Russian
- **GIVEN** the UI is in Russian
- **WHEN** following is off, the teacher's place differs, and the student then ticks the checkbox and the teacher moves
- **THEN** the page reads «Следовать за учителем», «Перейти к месту учителя» with U+00A0 after «к», «Учитель здесь» and «Учитель перешёл: …»

#### Scenario: web-live-lesson/R11-S16 A phone
- **GIVEN** a window 360 CSS px wide with the UI in Russian, following off and the button shown
- **THEN** the bar stands at the end of a lesson shorter than the window, else at the window's bottom above the tab bar, the label wraps in full, the button is in the window and the page does not scroll sideways
- **AND** a control that takes focus by keyboard or a place the page is moved to is not under the bar or the tab bar

#### Scenario: web-live-lesson/R11-S17 A very small window
- **GIVEN** a window below 40rem wide and at most 30rem high
- **WHEN** the running lesson is shown
- **THEN** the bar stands at the end of the page, after the lesson, not fixed, and nothing is reserved for it

#### Scenario: web-live-lesson/R11-S18 The translate button stands above the bar
- **GIVEN** a running page of a course with translation, at 64rem and wider, with the bar at the bottom
- **WHEN** words are selected where the "Translate" button would reach the bar and there is room above them
- **THEN** the button stands above the selection and does not cover the bar
- **AND** the badge "Teacher is here" is not part of any selected or translated text

#### Scenario: web-live-lesson/R11-S19 Following on the real application
- **GIVEN** a teacher's course with one student and a lesson with two free-text items, the second far below the first, a live session started through the API, and both pages open
- **WHEN** the teacher presses "Focus" on the second item
- **THEN** the student's page shows that item in the window with "Teacher is here", and the teacher's page "In focus"
- **WHEN** the teacher presses "Clear"
- **THEN** neither page has a mark

#### Scenario: web-live-lesson/R11-S20 A focused "Go to the teacher's place" is taken away
- **GIVEN** following is off, and "Go to the teacher's place" is shown and has focus
- **WHEN** `state-changed` names the place last applied while following, and in further runs no part and no item, or a part that is not on the page
- **THEN** the button is gone and focus is on the "Following the teacher" checkbox
- **AND** the page does not scroll

#### Scenario: web-live-lesson/R11-S21 A focused control is not left under the bar
- **GIVEN** the running lesson with the bar at the window's bottom
- **WHEN** an answer field that the bar covers takes focus, also in Safari, or "Go to the teacher's place" makes the bar taller over a focused answer field that it left clear
- **THEN** the page scrolls the field clear of the bar, with room for its focus ring

#### Scenario: web-live-lesson/R11-S22 Following is turned off before the first state
- **GIVEN** the lesson is shown and no `state` has arrived
- **WHEN** the student unticks "Following the teacher", and `state` then names `p1` and `i2`
- **THEN** the page does not scroll and nothing is announced, `i2` has the highlight and "Go to the teacher's place" is shown

### Requirement: R12 A student joining or reconnecting lands where the teacher is

The student's page SHALL take the state of the stream's first event: held until the lesson is shown, then applied once, the latest winning. A later state equal to the last one applied SHALL neither move the page nor be announced. A state with no part and item SHALL remove the highlight without moving. A state SHALL NOT cause a read of the lesson. Every move SHALL be instant, with or without reduced motion.

#### Scenario: web-live-lesson/R12-S1 Joining late
- **GIVEN** the teacher is at `p2` and `i3`
- **WHEN** the student opens the page and, with the lesson shown, the first `state` arrives
- **THEN** the page is scrolled to `i3`, which has the highlight, and "Your teacher moved to: Практика, item 1" is announced
- **AND** keyboard focus does not move

#### Scenario: web-live-lesson/R12-S2 The state arrives before the lesson
- **GIVEN** the lesson read, and in a second run the answers read, is pending
- **WHEN** `state` names `p1` and `i1`, then `state-changed` names `p1` and `i2`, and then the reads answer
- **THEN** once the lesson is shown the page is scrolled once, to `i2`, and only `i2`'s text is announced
- **AND** before that nothing is scrolled or announced
- **AND** when the answers read fails and the lesson is shown without them, it is applied the same way

#### Scenario: web-live-lesson/R12-S3 The same place after a reconnect
- **GIVEN** the page moved to `i2`, the student scrolled away, and the connection was lost
- **WHEN** `state` arrives with `p1` and `i2`, and in a second run the same `state` arrives again with no loss
- **THEN** the page does not scroll, the highlight stays and nothing is announced in the follow status region

#### Scenario: web-live-lesson/R12-S4 Another place after a reconnect
- **GIVEN** the page moved to `i2` and the connection was lost
- **WHEN** `state` arrives with `p2` and `i3`
- **THEN** the page is scrolled to `i3`, which has the highlight, and it is announced
- **AND** with following off the highlight moves, nothing scrolls and "Go to the teacher's place" is shown

#### Scenario: web-live-lesson/R12-S5 A cleared state
- **GIVEN** `i2` is highlighted
- **WHEN** `state-changed` names no part and no item, and in a second run a first `state` after a reconnect does
- **THEN** no block is highlighted, the page does not scroll and nothing is announced
- **AND** there is no "Go to the teacher's place", with following on or off
- **AND** a later change to `p1` and `i2` highlights it again and, when following, moves to it and announces it

#### Scenario: web-live-lesson/R12-S6 The focused item is taken away
- **GIVEN** `i2` is highlighted
- **WHEN** `state-changed` names `p1` and no item, as after the item was deleted or hidden
- **THEN** the highlight is on the heading of «Разминка», the page is scrolled to it and "Your teacher moved to: Разминка" is announced

#### Scenario: web-live-lesson/R12-S7 Another session's state
- **GIVEN** the page has read `s1` and no `state` has arrived
- **WHEN** the first `state` carries `s2` with a part and item of its lesson, and the second session read answers `s2`
- **THEN** nothing of the lesson of `s1` is highlighted or scrolled to, and once the lesson of `s2` is shown its place is applied
- **AND** in a second run, a `state` of `s2` after one of `s1` gives the ended state with no highlight and no bar

#### Scenario: web-live-lesson/R12-S8 A lesson that is read again
- **GIVEN** `i2` is highlighted
- **WHEN** the student's "Reload" or "Try again" shows the lesson anew
- **THEN** `i2` still has the highlight, and the follow logic scrolls and announces nothing

#### Scenario: web-live-lesson/R12-S9 Instant moves
- **GIVEN** a browser that asks for reduced motion, and in a second run one that does not
- **WHEN** the page is moved by a change, by "Go to the teacher's place" and by ticking the checkbox
- **THEN** each move is instant, not animated, and the highlight is shown
