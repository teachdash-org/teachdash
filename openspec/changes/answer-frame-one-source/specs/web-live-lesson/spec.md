# Spec Delta

## MODIFIED Requirements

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
- **AND** the read an item makes after its send, or by its own "Try again", is not taken when a re-read sent after it was applied: the item keeps what that re-read brought, and the answers are read again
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

#### Scenario: web-live-lesson/R6-S25 The item's own read fails after a newer re-read
- **GIVEN** a running page with an unanswered free-text item `i1`
- **WHEN** in this order: "Send" of `i1` is pressed and the `PUT` answers 200 `unchecked`; the item's own read is held; `answer-updated` arrives, and its re-read, sent after the own read, answers with `i1` checked `correct`; then the own read fails with a server error
- **THEN** `i1` shows "Correct", with no "Waiting for the teacher", no "Your answer was sent, but the details of the result could not be loaded." and no "Try again"
- **AND** "Your teacher reviewed an answer." stands once in the page's status region

#### Scenario: web-live-lesson/R6-S26 A re-read brings the sent answer before the send answers
- **GIVEN** a running page with an unanswered free-text item `i1`
- **WHEN** in this order: "Send" of `i1` is pressed with the `PUT` held; `answer-updated` arrives, and its re-read answers with the sent answer of `i1` checked `correct`; the `PUT` answers 200 `unchecked` with the same `submittedAt`; the item's own read fails with a server error
- **THEN** `i1` shows "Correct", with no "Waiting for the teacher", no "Your answer was sent, but the details of the result could not be loaded." and no "Try again"
- **AND** the live region of `i1` reads "Correct"

#### Scenario: web-live-lesson/R6-S27 A reset between two re-reads during the item's own read
- **GIVEN** a running page with an unanswered free-text item `i1`
- **WHEN** in this order: "Send" of `i1` is pressed with typed text and the `PUT` answers 200; the item's own read is held, its body holding the sent entry; `answer-updated` arrives and its re-read answers with that entry; the teacher resets `i1`; `answer-updated` arrives and its re-read answers with no entry of `i1`; then the own read answers
- **THEN** `i1` shows no result, no "Answer again", no "Your answer was sent, but the details of the result could not be loaded." and no "Try again", its field keeps the typed text, "Answer removed. You can answer again." stands once in the page's status region, and the answers are read again
- **AND** the item shows the same in a second run where the own read fails instead
- **AND** when the live lesson ends, the notice holds "Some answers were not sent."

#### Scenario: web-live-lesson/R6-S28 The item's own read is the first to see a reset
- **GIVEN** a running page with a free-text item `i1` never answered
- **WHEN** in this order: "Send" of `i1` is pressed with typed text and the `PUT` answers 200; the teacher resets `i1`; the item's own read answers with no entry of `i1`; the live lesson ends
- **THEN** `i1` shows no result and no "Answer again", its field keeps the typed text, and the notice holds "Some answers were not sent."
- **AND** in a second run where `answer-updated` arrives instead of the end and its re-read answers with no entry, "Answer removed. You can answer again." stands once in the page's status region
- **AND** in a third run with a photo answer item and a fourth with a voice recording item, the field is left empty after the own read
- **AND** in a fifth run where the own read fails and "Try again" then answers with no entry, the item shows the same as in the first run

#### Scenario: web-live-lesson/R6-S29 A slow read of one item after a "Reload" of another
- **GIVEN** a running page with an unanswered free-text item `i1`, and `i2` showing "Reload" after a `PUT` answering 400 at `answer`
- **WHEN** in this order: "Send" of `i1` is pressed and the `PUT` answers 200; the item's own read is held, its body holding `i1` `unchecked`; "Reload" of `i2` is pressed, and the reads of the lesson and the answers answer with `i1` checked `correct` with a comment; then the own read answers
- **THEN** `i1` shows "Correct" with the comment and no "Waiting for the teacher"
- **AND** the answers are read again

#### Scenario: web-live-lesson/R6-S30 A load sent before the student's own removal
- **GIVEN** a running page with an answered `i1`, and `i2` showing "Reload" after a `PUT` answering 400 at `answer`
- **WHEN** in this order: "Reload" of `i2` is pressed, and its reads of the lesson and the answers are held, the answers holding `i1`; "Answer again" of `i1` is confirmed and the `DELETE` answers 204; `answer-updated` arrives; the held reads answer; the re-read that follows answers with no entry of `i1`
- **THEN** `i1` stays empty with no result and no "Answer again"
- **AND** the page's status region gets no text

#### Scenario: web-live-lesson/R6-S31 An answer changed on another device
- **GIVEN** a running page with a free-text item `i1` whose stored answer "cat" is loaded with the page and untouched
- **WHEN** another device sends "dog", and then in this order: `answer-updated` arrives and its re-read answers with "dog" and a newer `submittedAt`; the live lesson ends
- **THEN** the field of `i1` is the same element and still holds "cat", the item shows the result of "dog" with "Result of your previous answer", the page's status region gets no text from the re-read, and the end notice holds "Some answers were not sent."
- **AND** in a second run with `i1` unanswered and its empty field untouched, the field stays empty, the result is shown with "Result of your previous answer", and the end notice holds no "Some answers were not sent."
- **AND** in a third run: "Send" of "cat" is pressed with the `PUT` held; `answer-updated` arrives and its re-read answers with "dog" and a later `submittedAt`; the `PUT` answers 200 with the earlier `submittedAt`; the own read fails. Then the result of "dog" stays with "Result of your previous answer", the field holds "cat", no "Your answer was sent, but the details of the result could not be loaded." is shown, the live region of `i1` gets no text, and the end notice holds "Some answers were not sent."

#### Scenario: web-live-lesson/R6-S32 A photo or recording replaced on another device
- **GIVEN** a running page with a photo answer item whose stored answer of the photos A and B is loaded and untouched
- **WHEN** another device sends the photos A and C, and then in this order: `answer-updated` arrives and its re-read answers with A and C and a newer `submittedAt`; the live lesson ends
- **THEN** the photo field holds A only: B, whose file is deleted, is gone, and C is not added
- **AND** the end notice holds "Some answers were not sent."
- **AND** in a second run with a voice recording item whose stored recording is replaced by another one, the recording field is left empty and the end notice holds the same sentence
- **AND** in that run "You already sent a recording. A new one replaces it." is still shown under "Record"

#### Scenario: web-live-lesson/R6-S33 An all-blank send stores nothing
- **GIVEN** a running page with an unanswered gap-fill item `i1`
- **WHEN** in this order: "Check" is pressed with every gap empty; the `PUT` answers 200 with `result` and `submittedAt` null; the item's own read fails; `answer-updated` arrives and its re-read answers with no entry of `i1`
- **THEN** `i1` shows no result and no "Your answer was sent, but the details of the result could not be loaded.", and the page's status region has no "Answer removed. You can answer again."
- **AND** the same holds in a second run where the own read answers with no entry of `i1`

#### Scenario: web-live-lesson/R6-S34 A "Reload" while a send is pending
- **GIVEN** a running page with a free-text item `i1` whose stored answer is "cat", and `i2` showing "Reload" after a `PUT` answering 400 at `answer`
- **WHEN** in this order: "dog" is typed into `i1` and "Send" is pressed with the `PUT` held; "Reload" of `i2` is pressed, and the reads of the lesson and the answers answer with `i1` still "cat"
- **THEN** `i1` holds "dog", its "Send" is busy ("Sending…") and disabled, and a submit of its form dispatched in code sends no second `PUT`
- **AND** when the `PUT` answers 200 `unchecked` with a newer `submittedAt` and the item's own read answers with "dog", `i1` holds "dog" and shows "Waiting for the teacher" with no "Result of your previous answer", its live region reads "Waiting for the teacher", and focus stays on the h1
- **AND** in a second run where the `PUT` answers 500, `i1` holds "dog", "The answer could not be sent. Try again." is shown and "Send" is enabled, and when the live lesson ends the notice holds "Some answers were not sent."

#### Scenario: web-live-lesson/R6-S35 A review is announced after a re-read that was refused
- **GIVEN** a running page with an unanswered free-text item `i1`
- **WHEN** in this order: "Send" of `i1` is pressed with the `PUT` held; the teacher marks the answer correct, `answer-updated` arrives and its re-read is sent and held, holding the entry of `i1` checked `correct`; the `PUT` answers 200 `unchecked` with the same `submittedAt`; the item's own read fails with a server error; then the held re-read answers, and the re-read that follows it answers with the same entry
- **THEN** after the held re-read `i1` still shows "Waiting for the teacher", the page's status region has no "Your teacher reviewed an answer.", and the answers are read again
- **AND** after the following re-read `i1` shows "Correct", and "Your teacher reviewed an answer." stands once in the page's status region

#### Scenario: web-live-lesson/R6-S36 A reset seen while a send is pending is not undone by its end
- **GIVEN** a running page with an unanswered free-text item `i1`, and `i2` showing "Reload" after a `PUT` answering 400 at `answer`
- **WHEN** in this order: "Send" of `i1` is pressed with typed text and the `PUT` answers 200; the item's own read is held, its body holding the sent entry; the teacher resets `i1`; `answer-updated` arrives and its re-read answers with no entry of `i1`; "Reload" of `i2` is pressed, and the reads of the lesson and the answers answer with no entry of `i1`; then the own read answers
- **THEN** `i1` holds the typed text and shows no result and no "Answer again", and when the live lesson ends the notice holds "Some answers were not sent."
- **AND** the same holds in a second run where "Reload" is not pressed
