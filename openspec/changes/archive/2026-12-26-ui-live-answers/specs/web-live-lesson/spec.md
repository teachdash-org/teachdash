## ADDED Requirements

### Requirement: R7 Answer counters per item and per participant

A running page SHALL show, for each answerable item it renders, its place among the shown items of its part and how many listed participants answered it, and on each participant's row how many of those items the student answered and how many are correct, not correct and to check. `unchecked` SHALL count as to check, never as not correct. A student not loaded SHALL NOT count as unanswered. With no such item or no participant there SHALL be no answer read, count or "Answers" button.

#### Scenario: web-live-lesson/R7-S1 Counters on the items and on the rows
- **GIVEN** the setup that every scenario of R7, R8 and R9 has unless it says otherwise: the setup of web-live-lesson/R2-S1, with a part «Разминка» that holds, in order, a theory item, a gap-fill item, a free-text item «Мой день», a hidden true-false item and a true-false item
- **AND** "item 2", "item 3" and "item 4" are the gap-fill, the free-text and the shown true-false item; "the answers of" a student is `GET /api/teacher/courses/c1/students/{studentId}/lessons/l1/answers`, where `a` is «Анна Петрова» and `b` is «Борис Ёлкин»
- **AND** the answers of `a` hold item 2 `correct` and item 3 `unchecked`, and those of `b` hold item 2 `wrong`
- **WHEN** the lesson is read, `state` arrives and both reads answer
- **THEN** under their titles the three items show "Item 2", "Item 3" and "Item 4" (the theory item is first in the part, the hidden one is not counted) with "Answered: 2 of 2", "Answered: 1 of 2" and "Answered: 0 of 2"
- **AND** the row of «Анна Петрова» shows "Answered: 2 of 3", "Correct 1", "Not correct 0", "To check 1" and a button "Answers" named "Answers: Анна Петрова"
- **AND** the row of «Борис Ёлкин» shows "Answered: 1 of 3", "Correct 0", "Not correct 1" and "To check 0"
- **AND** the theory item and the hidden item have no number and no counter

#### Scenario: web-live-lesson/R7-S2 Nothing answered yet
- **WHEN** both reads answer an empty list
- **THEN** every item shows "Answered: 0 of 2", and every row "Answered: 0 of 3" with "Correct 0", "Not correct 0" and "To check 0"

#### Scenario: web-live-lesson/R7-S3 While the answers are loading
- **GIVEN** the reads of the answers are held
- **WHEN** the lesson is shown and `state` has arrived, or has not yet
- **THEN** each row says "Loading…" in place of the counts and has the "Answers" button, and each item shows its number with an empty line in place of the count
- **AND** when only the read of `a` has answered, her row shows its counts and the items still show no "Answered:" text
- **AND** when both have answered, the items show their counts

#### Scenario: web-live-lesson/R7-S4 Only the rendered answerable items count
- **GIVEN** the answers of `a` also hold the hidden item, and an item that the page does not render because it was added to the lesson after the page read it
- **AND** one of her entries was sent as homework on an earlier day
- **WHEN** the reads answer
- **THEN** her row and the item counters count the homework entry and neither the hidden item nor the added one

#### Scenario: web-live-lesson/R7-S5 Participants who are not connected count
- **GIVEN** `state` says «Борис Ёлкин» is not connected
- **WHEN** the reads answer
- **THEN** each item's count is "of 2"
- **AND** a later `presence-changed` changes no count and sends no read of answers

#### Scenario: web-live-lesson/R7-S6 No answerable item or no participant
- **GIVEN** in one run a lesson with a theory item and a hidden gap-fill item only, and in a second a session with no participants
- **WHEN** the page is shown, `state` arrives and 30 s pass
- **THEN** no read of answers is sent, and there is no item number, counter, row count or "Answers" button

#### Scenario: web-live-lesson/R7-S7 The items of a part fail to load
- **GIVEN** a second part «Практика» with one gap-fill item, and an items request of the first part that fails
- **WHEN** every items request has ended and the reads of the answers answer
- **THEN** the second part's item is "Item 1", and the rows count "of 1"
- **AND** after a successful "Try again" of the first part, its items are "Item 2" to "Item 4", the second part's item is still "Item 1" and the rows count "of 4", with no further read of answers
- **AND** while an items request is still pending, no item shows a number and no row shows counts

#### Scenario: web-live-lesson/R7-S8 A student who is not loaded is not counted as unanswered
- **GIVEN** the read of `b` answers 500
- **WHEN** both reads have ended
- **THEN** item 2 shows "Answered: 1 of 2" and "Not loaded: 1", and item 4 shows "Answered: 0 of 2" and "Not loaded: 1"
- **AND** after a successful retry "Not loaded" is gone

#### Scenario: web-live-lesson/R7-S9 The counters in Russian
- **GIVEN** the UI is in Russian and the read of `b` answers 500
- **WHEN** the reads have ended
- **THEN** the page reads «Элемент 2», «Ответили: 1 из 2», «Не загружено: 1», «Отвечено: 2 из 3», «Верно 1», «Неверно 0», «На проверку 1» and «Ответы», the button named «Ответы: Анна Петрова»

#### Scenario: web-live-lesson/R7-S10 Counters and answers on a phone
- **GIVEN** a window 360 CSS px wide, the UI in Russian, the real application, a student with a long Cyrillic name without spaces and an answered free-text item
- **WHEN** the teacher opens the live page, then the student's answers, then the comment editor
- **THEN** the page does not scroll sideways at any of the three steps, and the counts, the "Ответы" button and the editor's buttons are inside the window when scrolled to

### Requirement: R8 Answers are updated by the events of the session

The page SHALL read each listed student's answers at the first `state`, or when the connection is lost before it, re-read only the student an `answer-saved` names, and all after a restore: one read per student at a time, four in all, failed after 20 s. An event during a read SHALL give one more read, and an older result SHALL NOT replace a newer one. A new answer named by an event SHALL be announced once, without answer text; a newer event may replace it. Answers SHALL NOT be logged.

#### Scenario: web-live-lesson/R8-S1 The first reads
- **WHEN** the session and the lesson are read and no `state` has arrived
- **THEN** no read of answers is sent
- **AND** when `state` arrives, one read of the answers of each listed student is sent, and the answer announcement is empty after they answer
- **AND** when `state` arrives before the items of the lesson are read, the reads are sent once the items are read

#### Scenario: web-live-lesson/R8-S2 Lost before the first state
- **GIVEN** a page whose stream never sends `state`
- **WHEN** 8 s pass and the connection is reported lost
- **THEN** one read per listed student is sent and the counts are shown
- **AND** when `state` then arrives, every listed student is read again

#### Scenario: web-live-lesson/R8-S3 One event re-reads one student and is announced
- **GIVEN** the reads have answered, the answers of `b` empty
- **WHEN** `answer-saved` `{"studentId":"b","itemId":"<item 2>"}` arrives and the read of `b` answers with item 2
- **THEN** one read of `b` is sent and none of `a`
- **AND** item 2 and the row of «Борис Ёлкин» show the new counts, and a status region that was already in the page reads "Борис Ёлкин answered item 2 in “Разминка”."
- **AND** an `answer-saved` of a student who is not listed sends no read

#### Scenario: web-live-lesson/R8-S4 Events during a read and in a burst
- **GIVEN** a read of `b` is pending after an `answer-saved`
- **WHEN** five more `answer-saved` events of `b` arrive
- **THEN** no further read of `b` is sent until the pending one answers, and then exactly one
- **AND** when the pending read already holds the answer an event during it named, that answer is announced once

#### Scenario: web-live-lesson/R8-S5 At most four reads at once
- **GIVEN** a session with six students
- **WHEN** `state` arrives and no read answers
- **THEN** four reads are pending, and the fifth is sent when one of them answers

#### Scenario: web-live-lesson/R8-S6 A read with no answer, and a late one
- **GIVEN** a read of `b` is pending
- **WHEN** 20 s pass
- **THEN** it is aborted and the row of «Борис Ёлкин» shows "The answers could not be loaded." with "Try again"
- **AND** when a later `answer-saved` read of `b` has answered and the aborted read then answers, the later answers stay shown

#### Scenario: web-live-lesson/R8-S7 Several new answers, and a repeated text
- **WHEN** two `answer-saved` events of `b` for items 2 and 4 are covered by one applied read
- **THEN** the region reads "Борис Ёлкин: new answers: 2."
- **AND** when `b` later sends item 2 anew twice, the region is emptied at each event and "Борис Ёлкин answered item 2 in “Разминка”." is written after each read

#### Scenario: web-live-lesson/R8-S8 What is not announced
- **GIVEN** the reads have answered
- **WHEN** in separate runs an `answer-saved` follows: the teacher's own verdict or comment (same `submittedAt`), a reset or restart (the entry is gone), and an answer to the hidden item
- **THEN** the student's counts follow the read and the answer region stays empty
- **AND** a new answer to the item after a reset is announced

#### Scenario: web-live-lesson/R8-S9 A restored connection re-reads all
- **GIVEN** the reads have answered
- **WHEN** the stream drops, and `state` arrives after 5 s, or in a second run after 8 s
- **THEN** every listed student is read again, the old counts stay until each answers with no "Loading…", and nothing is announced about answers, also when an answer is new
- **AND** while the connection is lost the counts stay, with the notice of web-live-lesson/R3-S11

#### Scenario: web-live-lesson/R8-S10 A failed read and a retry announce nothing
- **GIVEN** the read after an `answer-saved` of `b` answered 500
- **WHEN** "Try again" answers with the new answer
- **THEN** the counts show it and the answer region stays empty

#### Scenario: web-live-lesson/R8-S11 Answers stay out of the announcement and the logs
- **GIVEN** an answer of `b` with the text «секретный ответ»
- **WHEN** it arrives by an event, and in a second run its read fails
- **THEN** no status region holds the text, and nothing that holds it is written to the console

#### Scenario: web-live-lesson/R8-S12 Nothing is read after the end or after leaving
- **GIVEN** in one run a read is pending and another waits its turn
- **WHEN** `ended` arrives, or in a second run the page is left
- **THEN** the pending read is aborted, the waiting one is not sent and no further read of answers is sent

#### Scenario: web-live-lesson/R8-S13 A new answer in Russian is announced
- **GIVEN** the UI is in Russian
- **WHEN** one new answer of `b` to item 2 arrives, and later two new ones in one read
- **THEN** the region reads «Борис Ёлкин: получен ответ на элемент 2 в части «Разминка».» and then «Борис Ёлкин: новые ответы: 2.»

#### Scenario: web-live-lesson/R8-S14 An answer sent during the first read
- **GIVEN** the first read of `b` is pending
- **WHEN** `answer-saved` of `b` for item 2 arrives, the first read answers already holding that answer, and the one further read answers the same
- **THEN** the region reads "Борис Ёлкин answered item 2 in “Разминка”." once
- **AND** in a run where the first read does not hold it and the further one does, the region reads the same

### Requirement: R9 A teacher opens a participant's answers

"Answers" SHALL show that student's answers to the lesson, under their part titles, in place of the list, with the results page's review controls; re-reads SHALL keep typed text and focus. A failed read SHALL affect that student only, with a retry. A student gone from the session SHALL leave the list, keeping a panel with unsent text. Leaving that text by the page's controls or closing the tab SHALL ask first. Focus SHALL NOT be left on `<body>`.

#### Scenario: web-live-lesson/R9-S1 Opening a participant's answers
- **GIVEN** the answers of `a` hold item 2 `correct`, item 3 `unchecked` with the text «Я читал» and the hidden item
- **WHEN** the teacher presses "Answers: Анна Петрова"
- **THEN** the panel shows, in place of the list, a "Back to students" button, an `h2` «Анна Петрова», "Answered: 2 of 3" with the three counts, and an `h3` «Разминка» with the three entries under it as web-course-students R6 to R8, R14 and R15 show them, under `h4` headings, those of items 2 and 3 starting "2." and "3.", the hidden one with no number and with "Hidden from students"
- **AND** focus is on the `h2`, no further read of answers is sent, and the lesson and its counters stay

#### Scenario: web-live-lesson/R9-S2 Back to the list, by keyboard
- **GIVEN** the panel of «Анна Петрова» is open with no typed text
- **WHEN** the teacher presses Escape
- **THEN** nothing changes
- **AND** activating "Back to students", a native button reached by Tab, shows the list with focus on "Answers: Анна Петрова"

#### Scenario: web-live-lesson/R9-S3 An answer waiting for check
- **GIVEN** the open panel of `a` with item 3 `unchecked`
- **THEN** its entry says "Waiting for the teacher", and her row counts it under "To check" and not under "Not correct"
- **WHEN** the teacher presses "Mark correct" there
- **THEN** one `PUT` of the verdict is sent with the entry's `submittedAt`, `a` alone is read again, her counts change to "Correct 2" and "To check 0", and the answer region stays empty also after the `answer-saved` that follows

#### Scenario: web-live-lesson/R9-S4 A re-read keeps the typed comment and the focus
- **GIVEN** the teacher types a comment on item 3 in the open panel, the caret in the middle of the text
- **WHEN** `answer-saved` of `a` arrives and the read holds a newer `submittedAt` of item 3 and a new item 4
- **THEN** the panel shows both, with "The student sent a new answer" on item 3, and the text, the focus and the caret are as before
- **AND** an `answer-saved` of `b` changes nothing in the panel

#### Scenario: web-live-lesson/R9-S5 An answer is removed while the teacher is in it
- **GIVEN** focus is in the comment field of item 3
- **WHEN** a re-read of `a` no longer holds item 3
- **THEN** the panel shows "This answer no longer exists. The list has been updated." as an alert, and focus is on the `h2`
- **AND** in a run where focus and typed text are elsewhere, the entry goes with no message and focus does not move

#### Scenario: web-live-lesson/R9-S6 A student who is loading or has no answers
- **GIVEN** the read of `b` is held
- **WHEN** the teacher opens the answers of `b`
- **THEN** the panel shows "Back to students", the `h2` and "Loading…"
- **AND** when the read answers an empty list, it shows "No answers yet."
- **AND** in a run where that first read answers 500 instead, the panel shows "The answers could not be loaded." with "Try again" and neither "Loading…", "No answers yet." nor the two summary lines

#### Scenario: web-live-lesson/R9-S7 A read fails for one student
- **GIVEN** the read of `a` answers 500 and that of `b` succeeds
- **THEN** the row of «Анна Петрова» shows "The answers could not be loaded." and a "Try again" named "Try again: Анна Петрова" in place of her counts and "Answers", and the row of «Борис Ёлкин» is as usual
- **AND** while a retry is pending the button keeps the focus and a second press sends nothing, and a failed retry keeps the error
- **AND** a successful retry shows her counts, with focus on "Answers: Анна Петрова" unless the teacher moved it

#### Scenario: web-live-lesson/R9-S8 A re-read fails while the panel is open
- **GIVEN** the open panel of `a` with typed comment text
- **WHEN** a re-read of `a` answers 500
- **THEN** the entries and the typed text stay, "The answers could not be loaded." with "Try again" stands above the entries in place of the two summary lines, and item 2 counts her under "Not loaded: 1"
- **AND** a successful "Try again" removes the error and shows the summary lines, with focus on the `h2` unless the teacher moved it

#### Scenario: web-live-lesson/R9-S9 A 404 for a student still in the session
- **GIVEN** the reads of `a` and `b` answer 404
- **WHEN** the session read that follows answers with both listed, or in a second run fails
- **THEN** one session read is sent for the two, and both rows show "The answers could not be loaded." with "Try again"

#### Scenario: web-live-lesson/R9-S10 A 404 for a student or a session that is gone
- **GIVEN** the read of `b` answers 404
- **WHEN** the session read that follows no longer lists `b`
- **THEN** «Борис Ёлкин» leaves the list and the item counts are "of 1", and if his panel was open with no typed text it closes as in web-live-lesson/R9-S11
- **AND** when that session read answers 404, or with `endedAt` set, the page shows the ended state

#### Scenario: web-live-lesson/R9-S11 The open participant leaves the list
- **GIVEN** the open panel of `b` with focus on "Back to students" and no typed text
- **WHEN** a later `state` carries `a` only
- **THEN** the panel shows the list without «Борис Ёлкин», focus is on the heading "Students", and the answer region reads "Борис Ёлкин is no longer in this live lesson."
- **AND** a `presence-changed` that says `b` is not connected changes only the mark and keeps the panel open

#### Scenario: web-live-lesson/R9-S12 The open participant leaves while a comment is typed
- **GIVEN** the open panel of `b` with typed comment text
- **WHEN** a later `state` carries `a` only
- **THEN** the panel stays with the typed text and a neutral status "Борис Ёлкин is no longer in this live lesson.", and the change sends no read of `b`
- **AND** "Save" answered 404, with the read of `b` that follows also 404, keeps the text, shows the generic error and sends no session read
- **AND** "Back to students" and then "Discard changes" shows the list, with focus on the heading "Students"
- **AND** in a run where the typed text is cancelled in the editor instead, the panel stays until "Back to students", which asks nothing
- **AND** in a run where a later `state` lists `b` again, the status is gone and the panel stays with the typed text

#### Scenario: web-live-lesson/R9-S13 Leaving with typed text asks first
- **GIVEN** the open panel of `a` with typed comment text
- **WHEN** in separate runs the teacher activates "Back to students", the back link, the title bar's back button under 64rem and a link of the navigation rail, each a control of the page
- **THEN** each asks "Discard changes?" with "The unsaved comment will be lost."
- **AND** "Keep editing" keeps the panel and the text and returns focus to that control, and "Discard changes" goes where the control leads
- **AND** closing or reloading the tab gets the browser's question
- **AND** "End live lesson" asks only its own confirmation

#### Scenario: web-live-lesson/R9-S14 A lost connection with the panel open
- **GIVEN** the open panel of `a` with typed comment text
- **WHEN** the connection is lost
- **THEN** the panel, its entries and the text stay, nothing is disabled and "Save" still sends

#### Scenario: web-live-lesson/R9-S15 The panel in Russian
- **GIVEN** the UI is in Russian
- **WHEN** the panel of `a` is open, and later `a` leaves the session while a comment is typed
- **THEN** it reads «К списку учеников», «Отвечено: 2 из 3», «Ждёт проверки учителем» and then «Анна Петрова: ученика больше нет в этом онлайн-уроке.»

#### Scenario: web-live-lesson/R9-S16 An answer comes and is marked on the real application
- **GIVEN** a teacher's live session with one student and a lesson with a free-text item, and the teacher on the live page with "Answered: 0 of 1" under the item
- **WHEN** the student sends an answer through the API
- **THEN** without a reload the item reads "Answered: 1 of 1" and the row "To check 1"
- **AND** when the teacher activates "Answers" by keyboard and then "Mark correct", the row reads "Correct 1" after "Back to students"

#### Scenario: web-live-lesson/R9-S17 A focused row control is replaced or removed
- **GIVEN** the list shown and focus on "Answers: Анна Петрова"
- **WHEN** a re-read of `a` after `answer-saved` answers 500
- **THEN** focus is on "Try again: Анна Петрова"
- **AND** when a later `answer-saved` read of `a` succeeds while that button has the focus, focus is on "Answers: Анна Петрова"
- **AND** when instead a read of `a` answers 404 and the session read no longer lists her, the row goes and focus is on the heading "Students"
- **AND** in runs where focus is elsewhere at the change, it does not move

#### Scenario: web-live-lesson/R9-S18 A focused panel control or the dialog's opener is removed
- **GIVEN** the open panel of `a` with typed comment text, a failed re-read and focus on its "Try again"
- **WHEN** an `answer-saved` read of `a` succeeds
- **THEN** the error is gone and focus is on the `h2`
- **AND** when the teacher activates the back link, `ended` arrives with "Discard changes?" open and the teacher presses "Keep editing", focus is on the `h1`, and so in a run with the title bar's back button under 64rem

#### Scenario: web-live-lesson/R9-S19 Entries under their parts
- **GIVEN** a second part «Практика» with a free-text item, the first part's items read failed, and answers of `a` that hold item 2 and the item of «Практика»
- **WHEN** the teacher opens her answers and types a comment on the entry of item 2
- **THEN** the entry of item 2, whose part the page does not know, stands before the part titles under an `h3` with no number, and an `h3` «Практика» holds the other entry under an `h4` starting "1."
- **AND** after a successful "Try again" of the first part, an `h3` «Разминка» precedes «Практика» and holds the entry of item 2 under an `h4` starting "2.", with the typed text kept

#### Scenario: web-live-lesson/R9-S20 A save for a student who has left
- **GIVEN** the open panel of `b` with typed comment text and a later `state` that carries `a` only
- **WHEN** "Save" answers 204 and the one read of `b` that follows answers with the comment
- **THEN** the editor closes, the saved comment and "Saved." are shown, no session read is sent and the panel stays until "Back to students"
- **AND** in a run with no such `state`, `b` still listed, "Save" answers 204, the read of `b` answers 404 and the session read answers with `endedAt`, the ended state is shown with the panel, "Saved." is shown and no button of the entry is pending

## MODIFIED Requirements

### Requirement: R3 The teacher ends a live lesson and is told about its connection

The teacher SHALL be able to end the session after a confirmation, with one request per confirmation. Whatever ends it, the page SHALL show one ended state: title, start time, notice and a lesson link, without list, lesson or end button; only an open participant's answers with unsent comment text SHALL stay beside it until closed. A lost and a restored connection SHALL each be announced once. Focus SHALL go to the heading when the focused element is removed and else stay.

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

#### Scenario: web-live-lesson/R3-S15 The end keeps an answers panel with unsent text
- **GIVEN** the open panel of a participant's answers with typed comment text and focus in that field
- **WHEN** the stream sends `ended`
- **THEN** the ended state is shown with that panel beside it, the text and the focus as before
- **AND** "Save" still sends the comment and reads that student's answers once, no other read of answers is sent, and the panel stays after the save
- **AND** after the teacher's own end by the dialog the panel stays the same way, with focus on the `h1`

#### Scenario: web-live-lesson/R3-S16 Closing the kept panel
- **GIVEN** the ended state with the kept panel and unsent text
- **WHEN** the teacher activates "Back to students", or "Go to the lesson"
- **THEN** "Discard changes?" asks first, and "Keep editing" keeps the panel
- **AND** after "Discard changes" of "Back to students" the panel is gone, no list is shown and focus is on the `h1`
- **AND** after "Discard changes" of "Go to the lesson" the lesson page opens

#### Scenario: web-live-lesson/R3-S17 The end closes a panel with nothing to lose
- **GIVEN** an open panel of answers with no typed text, or with an editor whose text is the saved comment, and focus in it
- **WHEN** the stream sends `ended`
- **THEN** the panel is gone, the ended state is shown and focus is on the `h1`
