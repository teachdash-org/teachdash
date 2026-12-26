## MODIFIED Requirements

### Requirement: R10 The teacher brings students to a part or an item

On a running live page each part that is not hidden SHALL offer "Bring students here" and each shown item "Focus", with "Clear" beside "End live lesson" while a part or item is set. The current part and item SHALL be marked. A write SHALL show progress; a failed or 10 s unanswered one SHALL raise an alert. The ended state SHALL have no follow control or mark. It SHALL work by keyboard and at 360 px, in English and Russian. Unlike the preview, a hidden part SHALL keep heading and mark.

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

#### Scenario: web-live-lesson/R10-S24 A part that is refused as hidden and read as not hidden
- **GIVEN** focus on "Bring students here: Практика", and in a second run the alert "This part is hidden from students." of an earlier refused press in another part (web-content-structure/R31-S6)
- **WHEN** the write answers 409 with the code `PART_HIDDEN` and the parts read answers «Практика» with `hidden` false
- **THEN** an alert "The change could not be sent. Try again." stands under the pressed button, the marks are unchanged, «Практика» keeps its items and follow buttons, and focus is on that button unless the teacher moved it meanwhile
- **AND** the next press of a follow button removes the alert as the write is sent
- **AND** in the second run that press removes the part's alert too
