## ADDED Requirements

### Requirement: R13 The student reads and answers a homework

`/student/homework/:homeworkId`, for students only, SHALL show the homework of `GET /api/student/homework/{homeworkId}`: head, items numbered as received with stored answers and results, a "Your answers" panel and a count bar. Each item is saved by its own "Save" to the homework's `courseId` and its `lessonId`; a label-pictures item has no answer form until #1098 (no "Save", never disabled). It SHALL show loading, load-error, not-available and logout-error states.

#### Scenario: web-homework/R13-S1 The page head of a new homework
- **GIVEN** today is 2026-03-21 and a `new` homework "Week 1" of the course "English B1" with the due date "2026-03-20", an instruction of two lines and no `reviewComment`
- **WHEN** the student opens `/student/homework/<id>`
- **THEN** exactly one `GET /api/student/homework/<id>` is sent and the page shows the h1 "Week 1", "English B1", the "New" badge with its icon, "Overdue: was due March 20, 2026" and the instruction with its two lines
- **AND** there is no teacher's comment and no status line, and a homework due 2026-03-25 shows "Due March 25, 2026" instead of the overdue words

#### Scenario: web-homework/R13-S2 A homework without a title or instruction
- **GIVEN** a homework whose `title`, `instruction` and `dueDate` are null, created at "2026-03-09T12:00:00Z", with the browser in UTC
- **WHEN** the page is shown
- **THEN** the h1 is "Homework of March 9, 2026", and there is no instruction, due line or placeholder for them

#### Scenario: web-homework/R13-S3 Items are numbered in the order received
- **GIVEN** a homework of an item of the lesson "Past", an item of the lesson "Food" and a second gap-fill item of "Past", in this order, the first with a title
- **WHEN** the page is shown and the student fills a gap of the third item
- **THEN** the three items appear in that order, each under a level 2 heading "Question 1", "Question 2" and "Question 3", with an item title as a level 3 heading under it
- **AND** the two gap-fill items keep their own inputs: typing in the third changes nothing in the first

#### Scenario: web-homework/R13-S4 Stored answers, results and the teacher's verdict and comment
- **GIVEN** a `new` homework with an answered item with the result `correct`, an answered one that the teacher checked `wrong` with a comment, and an unanswered one, the items arriving with the states `done`, `redo` and `todo`
- **WHEN** the page is shown
- **THEN** the two answered items are filled with their answers and show their result line, the second also "Checked by your teacher" and the comment, as the student's lesson page does
- **AND** the panel says "Answered", "Answered" and "Not answered", and nothing on the page says "Done" or "To redo"

#### Scenario: web-homework/R13-S5 Each item is saved to its own lesson
- **GIVEN** a `new` homework of the course 7 from the teacher "Anna" with unanswered items of the lessons 11 and 12
- **WHEN** the student answers the item of lesson 12 and presses its "Save", with the response held and then 200
- **THEN** one `PUT /api/student/courses/7/lessons/12/items/<itemId>/answer` is sent and the button is disabled, reads "Saving…", is marked `aria-busy` and keeps its width
- **AND** after the homework is read again the item shows its result, the panel says "Answered" for it and the bar "Answered: 1 of 2"
- **AND** the item's button reads "Save", not "Send", and is secondary; in the bar "Send to Anna" is primary

#### Scenario: web-homework/R13-S6 Voice and photo answers are recorded and saved on the page
- **GIVEN** a homework with a voice recording item and a photo answer item, the uploads succeeding
- **WHEN** the student records and attaches a recording and adds a photo, then presses "Save" on each
- **THEN** each sends its own `PUT` to the homework's course and the item's lesson with the uploaded media, and the panel says "Answered" for both

#### Scenario: web-homework/R13-S7 An answered item can be answered again
- **GIVEN** a `new` homework with a saved, unlocked answer
- **WHEN** the student presses "Answer again" and confirms in the dialog
- **THEN** a `DELETE` of the answer goes to the homework's course and the item's lesson, the item is empty, and the panel says "Not answered"
- **AND** a locked item and a read-only page have no "Answer again"
- **AND** the same for a saved voice or photo answer: after the restart the panel says "Not answered", not "Not saved"

#### Scenario: web-homework/R13-S8 A failed save keeps what the student typed
- **GIVEN** a `new` homework with an unanswered item, and a save that fails with a server error
- **WHEN** the student types an answer and presses "Save"
- **THEN** the typed answer stays, "The answer could not be saved. Try again." is shown under the item, "Save" is enabled again, and the panel says "Not saved"
- **AND** a 413 reads "The answer is too large to save. Shorten it and save again.", a 400 naming the answer "This item changed. Reload it and answer again.", and a failed read after a 200 "Your answer was saved, but the details of the result could not be loaded."

#### Scenario: web-homework/R13-S9 A save answered 404 re-reads the homework
- **GIVEN** a `new` homework with typed, unsaved answers in two items, and a save of the second that gets 404, in one run because its lesson was closed and in another because the homework was deleted
- **WHEN** the student presses "Save" on the second item
- **THEN** the homework is read again
- **AND** in the first run the second item shows "Not available now", its question heading takes focus, and the first item keeps what was typed
- **AND** in the second run the not-available page of R13-S20 is shown and its h1 takes focus

#### Scenario: web-homework/R13-S10 A save refused because the homework was sent
- **GIVEN** a `new` homework that has been sent from another tab
- **WHEN** the student presses "Save" on an item and gets 409 `HOMEWORK_LOCKED`
- **THEN** "This item is in homework you sent" takes focus and the homework is read again
- **AND** once it is read the page is read-only as R14-S13, that line and the bar are gone, and the status line takes focus

#### Scenario: web-homework/R13-S11 An item locked elsewhere leaves the others as typed
- **GIVEN** a `new` homework with two items, typed text in the first, and the second locked by a newer homework: already when read in one run, and only after its "Save" got 409 `HOMEWORK_LOCKED` in another
- **WHEN** the page is shown, and in the second run the student saves the second item and the homework is read again
- **THEN** the second item is read-only with no "Save", shows "This item is in homework you sent" and keeps the focus the line took
- **AND** the first item keeps the typed text and "Save", and the status stays "New" with the bar

#### Scenario: web-homework/R13-S12 The panel states of an editable homework
- **GIVEN** a `new` homework with a saved gap-fill item, an unanswered one and one of a closed lesson
- **WHEN** the page is shown, the student types in the saved and in the unanswered item, and then puts both back to what they were
- **THEN** on load the panel "Your answers" lists 1 "Answered", 2 "Not answered" and 3 "Not available now", each with an icon and the word, and no item says "Not saved"
- **AND** after typing 1 and 2 say "Not saved"; put back, they say "Answered" and "Not answered" again

#### Scenario: web-homework/R13-S13 A panel link goes to its question
- **GIVEN** a homework longer than the window
- **WHEN** the student activates the panel link "Question 3", with its state in its accessible name
- **THEN** the heading of question 3 takes focus and is scrolled into view, and the address does not change

#### Scenario: web-homework/R13-S14 The bar counts saved answers and unsaved changes
- **GIVEN** a `new` homework with two saved items, one unanswered item and one item of a closed lesson
- **WHEN** the page is shown, the student types in the unanswered item, and then saves it
- **THEN** the bar reads "Answered: 2 of 3" with no "Not saved", then also "Not saved: 1", then "Answered: 3 of 3" with no "Not saved"

#### Scenario: web-homework/R13-S15 An item of a closed lesson
- **GIVEN** a homework whose second item has `available` false, the title "Colours" and the lesson "Food"
- **WHEN** the page is shown
- **THEN** question 2 shows "Colours", "Lesson: Food", a lock icon and "Not available now", with no input, button, result or "Answered" word
- **AND** the panel still links to it

#### Scenario: web-homework/R13-S16 A homework with no items
- **GIVEN** a `new` homework whose `items` is `[]`
- **WHEN** the page is shown
- **THEN** the head is shown with "This homework has no questions to show.", with no panel, bar or send button

#### Scenario: web-homework/R13-S17 An item of an unsupported type
- **GIVEN** a homework with an item of a type the client does not know, between two others
- **WHEN** the page is shown
- **THEN** question 2 shows "This item cannot be shown yet.", the other items work, and the panel lists it as "Not answered"

#### Scenario: web-homework/R13-S18 The homework is loading
- **GIVEN** the homework response is held
- **WHEN** the student opens the page
- **THEN** the h1 reads "Homework" with "Loading…" under it, with no panel, bar or input

#### Scenario: web-homework/R13-S19 The homework fails to load and Try again works
- **GIVEN** the read fails with a server error
- **WHEN** the student opens the page and presses "Try again"
- **THEN** before the press an alert "The homework could not be loaded." and a secondary "Try again" are shown
- **AND** while the retry is pending the button keeps its label and focus, is `aria-disabled`, and a second press sends nothing
- **AND** a successful retry shows the homework and focuses the h1; a failed one keeps the alert with focus on "Try again"; focus the student has moved meanwhile stays

#### Scenario: web-homework/R13-S20 A homework that is not available
- **GIVEN** the read gets 404
- **WHEN** the student opens the page
- **THEN** the h1 reads "Homework", a danger banner reads "This homework is not available. It may have been deleted." and a link "Go to homework" leads to `/student/homework`, with no panel or bar

#### Scenario: web-homework/R13-S21 An unusable response is a load error
- **GIVEN** the read answers 200 with, in separate runs, a body that is not an object; no usable `id` or `courseId`; a `courseTitle` or `teacherName` that is not a string; a `title`, `instruction`, `sentAt` or `reviewComment` that is neither a string nor null; a `dueDate` that is neither a real `YYYY-MM-DD` date nor null; an unknown `status`; a `createdAt` that is missing or not a date-time; `items` that is not a list; or an item that is not an object, has no usable `id` or `lessonId`, a non-boolean `available` or `locked`, an unknown `state`, or an `answer` that is neither an object nor null
- **WHEN** the student opens the page
- **THEN** the load error of R13-S19 is shown, never a partial homework

#### Scenario: web-homework/R13-S22 Only a student reaches the page, and a session end is handled
- **GIVEN** an admin, a teacher and a signed-out visitor, one at a time, and a student whose "Save" gets 401
- **WHEN** each opens `/student/homework/<id>`, and the student presses "Save"
- **THEN** the admin and the teacher go where the guard sends their role and the visitor to the login page, with no homework request
- **AND** the student's 401 shows the login page with the translated "your session has ended" message

#### Scenario: web-homework/R13-S23 A failed Log out shows the banner on the page
- **GIVEN** a homework is shown and the logout request fails
- **WHEN** the student chooses "Log out" in the Profile menu
- **THEN** the danger banner of web-client R36-S11 is shown on the page and focus is on the Profile button

#### Scenario: web-homework/R13-S24 The item content carries the course language
- **GIVEN** a homework of a course with the target language `en`, shown in the `ru` UI, and in a second run a failing `GET /api/student/courses`
- **WHEN** the page is shown
- **THEN** in the first run the item content has `lang="en"`
- **AND** in the second run the homework is shown with no error and its content is marked with the UI language, as on the student's lesson page

#### Scenario: web-homework/R13-S25 The panel is beside the text or behind a disclosure
- **GIVEN** a homework with three items, at a main area of at least 59rem and at one narrower
- **WHEN** the page is shown
- **THEN** in the wide one "Your answers" and, under it, "When you send" stand beside the text, stay in view while it scrolls, and there is no disclosure button
- **AND** in the narrow one they are under the text: a button "Your answers" with `aria-expanded="false"` and `aria-controls` opens and closes the list

#### Scenario: web-homework/R13-S26 A recording or photo not yet saved is unsaved
- **GIVEN** a `new` homework with an unanswered voice item and an unanswered photo item
- **WHEN** the student, in separate runs, starts a recording, stops it without attaching it, has its upload running or failed, and picks a photo whose upload is running or failed
- **THEN** the panel says "Not saved" for that item and the confirmation counts it as not saved and as unanswered
- **AND** after "Cancel" of a recording not yet made the voice item says "Not answered" again
- **AND** with the recording attached, or the photo uploaded, and not saved, the panel says "Not saved" for that item

#### Scenario: web-homework/R13-S27 An item the student did not touch is never "Not saved"
- **GIVEN** a `new` homework with a saved gap-fill item and an unanswered one, both untouched, whose content the teacher then changes by adding a gap, and a third item
- **WHEN** the student saves the third item, so the page reads the homework again
- **THEN** the items show the new content, and the panel says "Answered" and "Not answered", with no "Not saved" line in the confirmation
- **AND** then typing in either of those two items says "Not saved" for it

#### Scenario: web-homework/R13-S28 The read after a refused save or restart fails
- **GIVEN** a `new` homework with typed text in two items, and a "Save" that gets 404 or 409 `HOMEWORK_LOCKED` while the read of the homework fails
- **WHEN** the student presses that "Save", in separate runs
- **THEN** the page and both typed values stay, with no page banner and no load error
- **AND** after the 404 the item shows "The answer could not be saved. Try again." with "Save" enabled; after the 409 it shows "This item is in homework you sent", which takes focus
- **AND** the next save or send reads the homework again

#### Scenario: web-homework/R13-S29 A restart answered 404
- **GIVEN** a `new` homework with typed text in one item and "Answer again" confirmed on another, whose `DELETE` gets 404
- **WHEN** the read of the homework shows, in separate runs, the lesson closed, the homework 404, the item still there, or fails
- **THEN** with the lesson closed only that item shows "Not available now", its question heading takes focus and the typed text stays
- **AND** with the homework 404 the page of R13-S20 is shown with focus on its h1; with the item there only that item starts again from the stored answer
- **AND** with the read failed the dialog stays with "The answer could not be removed. Try again."

#### Scenario: web-homework/R13-S30 A restart refused because the homework was sent
- **GIVEN** a `new` homework with a saved answer, sent from another tab
- **WHEN** the student confirms "Answer again" and gets 409 `HOMEWORK_LOCKED`
- **THEN** the dialog closes, "This item is in homework you sent" takes focus and the homework is read again
- **AND** once it is read the page is read-only and the status line takes focus

#### Scenario: web-homework/R13-S31 Reload starts one item again
- **GIVEN** typed text in one item and a "Save" of another that got a 400 naming the answer
- **WHEN** the student presses "Reload" under that item
- **THEN** the homework is read again, that item starts again from its stored answer and its new content, and the other keeps the typed text
- **AND** if the read fails the page stays as it was, with "Reload" usable

#### Scenario: web-homework/R13-S32 The retry of the result details finds a change
- **GIVEN** a save that got 200 while the read after it failed
- **WHEN** the student presses "Try again" under the result and the read gets 404, in one run, or shows the item's lesson closed, in another
- **THEN** the first run shows the page of R13-S20 with focus on its h1
- **AND** the second shows only that item as "Not available now", with focus on its question heading

#### Scenario: web-homework/R13-S33 A change made during a read is not undone
- **GIVEN** a `new` homework where item B has a saved answer, with the read that follows the save of item A held
- **WHEN** "Answer again" is confirmed on B with 204, and then the held read answers with B still answered
- **THEN** the panel says "Not answered" for B, and the bar does not count it as answered

#### Scenario: web-homework/R13-S34 A label-pictures item has no answer form
- **GIVEN** a label-pictures item in a `new` homework and in an `on review` one
- **WHEN** each page is shown
- **THEN** the item has no "Save", its controls are not disabled, and the panel says "Not answered"

### Requirement: R14 The student sends a homework

A `new` or `returned` homework with items SHALL offer "Send to <teacher>" in the bar, with a confirmation that counts unanswered and unsaved answers of available items and still allows the send. Confirming calls `POST /api/student/homework/{homeworkId}/send`, reads the homework again and leaves it read-only, "On review". An `on review` page is read-only, with no item states of the review. The `reviewComment` box shows only in `returned` and `completed`.

#### Scenario: web-homework/R14-S1 The confirmation counts unanswered questions
- **GIVEN** a `new` homework with three available items, one of them answered
- **WHEN** the student presses "Send to Anna"
- **THEN** a dialog "Send the homework?" opens with "After you send it, you cannot change your answers until the homework is returned.", "2 questions have no answer.", "Keep editing", which has focus, and a primary "Send"
- **AND** no request is sent

#### Scenario: web-homework/R14-S2 A complete homework is confirmed without warnings
- **GIVEN** a `new` homework with every available item saved
- **WHEN** the student presses "Send to Anna"
- **THEN** the dialog has no line about unanswered or unsaved answers

#### Scenario: web-homework/R14-S3 Unsaved answers are named, a save in flight included
- **GIVEN** a `new` homework with a saved item that the student changed, and an unanswered item whose "Save" is pressed with the response held
- **WHEN** the student presses "Send to Anna", and the held save then succeeds with the dialog open
- **THEN** the dialog shows "2 answers are not saved and will not be sent." and "1 question has no answer."
- **AND** after the save succeeds it shows "1 answer is not saved and will not be sent." with no line about unanswered questions, and "Send" stays enabled

#### Scenario: web-homework/R14-S4 Items of closed lessons are not counted
- **GIVEN** a `new` homework with one saved item and one item of a closed lesson
- **WHEN** the student presses "Send to Anna"
- **THEN** the dialog has no line about unanswered questions and "Send" is enabled

#### Scenario: web-homework/R14-S5 Cancelling sends nothing
- **GIVEN** the open confirmation
- **WHEN** the student presses "Keep editing", Escape or the close button, in separate runs
- **THEN** the dialog closes, no send request is made, the typed answers stay, and focus is back on "Send to Anna"

#### Scenario: web-homework/R14-S6 A sent homework becomes read-only
- **GIVEN** a `new` homework with a saved item, an unanswered item and a changed, unsaved item
- **WHEN** the student confirms "Send" and gets 204
- **THEN** one `POST /api/student/homework/<id>/send` is sent, the homework is read again and the dialog closes
- **AND** the page shows "On review" and "Sent for review. You cannot change your answers now.", which takes focus, and "Homework sent." is announced
- **AND** every input is disabled and shows the stored answer, not the unsaved one; there is no "Save", "Answer again", bar or "When you send"; the unanswered item says "Not answered"

#### Scenario: web-homework/R14-S7 The send is pending
- **GIVEN** the send response is held
- **WHEN** the student presses "Send" in the dialog, presses it again and presses Escape
- **THEN** the button reads "Sending…", is disabled with `aria-busy`, "Keep editing" and the close button are disabled, the dialog stays open and one request is sent

#### Scenario: web-homework/R14-S8 A failed send can be retried
- **GIVEN** the send fails with a server error and the homework, read again, is still `new`
- **WHEN** the student confirms "Send"
- **THEN** the dialog stays with the alert "The homework could not be sent. Try again." under its buttons, focus on "Send", and the typed answers are kept
- **AND** the same is shown when that read fails too

#### Scenario: web-homework/R14-S9 A homework already sent from elsewhere
- **GIVEN** the homework has been sent from another tab
- **WHEN** the student confirms "Send" and gets 409 `HOMEWORK_NOT_SENDABLE`
- **THEN** the dialog closes, the homework is read again, the page shows its current status read-only, its status line takes focus and "This homework was already sent." is announced

#### Scenario: web-homework/R14-S10 A homework deleted before the send
- **GIVEN** the teacher has deleted the homework
- **WHEN** the student confirms "Send" and gets 404
- **THEN** the dialog closes, the homework is read again and the not-available page of R13-S20 is shown with focus on its h1

#### Scenario: web-homework/R14-S11 A lost response of a send that worked
- **GIVEN** the send request fails with a network error although the homework became `on review`
- **WHEN** the student confirms "Send"
- **THEN** the homework is read again and the page is as after a 204 (R14-S6), with no second `POST`

#### Scenario: web-homework/R14-S12 The read after a send fails
- **GIVEN** the send gets 204 and the read after it fails
- **WHEN** the student confirms "Send"
- **THEN** the dialog closes, the load error of R13-S19 replaces the homework with focus on "Try again", "Homework sent." is announced, and a successful retry shows the read-only page

#### Scenario: web-homework/R14-S13 A homework on review is read-only without the teacher's marks
- **GIVEN** an `on review` homework with a non-null `reviewComment`, an unanswered item and answered items that have the states `done` and `redo`, one with the teacher's comment
- **WHEN** the student opens it
- **THEN** the status line "Sent for review. You cannot change your answers now." is shown, every input is disabled, and there is no "Save", "Answer again", bar, "When you send" or "This item is in homework you sent"
- **AND** the panel says only "Answered" and "Not answered", and nothing says "Done", "To redo" or "Redone"
- **AND** the comment on the answer is shown as on the lesson page, and no `reviewComment` box

#### Scenario: web-homework/R14-S14 A homework with no available item
- **GIVEN** a `new` homework whose items are all of closed lessons
- **WHEN** the student presses "Send to Anna"
- **THEN** the bar shows the button with no "Answered: 0 of 0", and the dialog has no line about unanswered or unsaved answers
- **AND** "Send" is enabled

### Requirement: R15 A returned or completed homework

A `returned` homework SHALL show its status, the teacher's `reviewComment` when present and a mark on each item: `redo` items are editable and marked "To redo", then "Redone" once saved after the send; `done` and locked items are read-only; the student can send it again. A `completed` homework SHALL be read-only with the comment, whatever `locked` says.

#### Scenario: web-homework/R15-S1 A returned homework says what to do
- **GIVEN** a `returned` homework with the `reviewComment` "Check the verbs" of 2026-03-12 and an instruction
- **WHEN** the page is shown
- **THEN** it shows "Returned", "Returned to you. Redo the marked questions and send the homework again.", and above the instruction "Comment from your teacher on March 12, 2026" with "Check the verbs"

#### Scenario: web-homework/R15-S2 A return without a comment
- **GIVEN** a `returned` homework whose `reviewComment` is null
- **WHEN** the page is shown
- **THEN** there is no comment box or placeholder

#### Scenario: web-homework/R15-S3 A redo item is marked until it is saved again
- **GIVEN** a `returned` homework sent at T1 with a `redo` item answered before T1 and an unanswered `redo` item
- **WHEN** the student saves the first item, and then opens the page again
- **THEN** before the save both are editable and say "To redo", in a badge at the item and in the panel
- **AND** after the save the first says "Redone" in both places, also after the page is opened again, because its answer's `submittedAt` is later than `sentAt`; the second still says "To redo"

#### Scenario: web-homework/R15-S4 A done item is read-only
- **GIVEN** a `returned` homework with a `done` item whose `locked` is true in one run and false in another
- **WHEN** the page is shown
- **THEN** its inputs are disabled, it has no "Save", "Answer again" or "This item is in homework you sent", and a badge and the panel say "Done"

#### Scenario: web-homework/R15-S5 A locked redo item is read-only
- **GIVEN** a `returned` homework with a `redo` item locked by a newer homework
- **WHEN** the page is shown
- **THEN** the item is disabled with no "Save", shows "This item is in homework you sent" and keeps its "To redo" mark

#### Scenario: web-homework/R15-S6 A closed item in a returned homework
- **GIVEN** a `returned` homework with a `redo` item whose lesson is closed
- **WHEN** the page is shown
- **THEN** it shows "Not available now" as in R13-S15, with no "To redo" badge, and the panel says "Not available now"

#### Scenario: web-homework/R15-S7 A returned homework is sent again
- **GIVEN** a `returned` homework with a `reviewComment` and one `redo` item saved again
- **WHEN** the student presses "Send to Anna" and confirms
- **THEN** the send is made, and the page becomes read-only with "On review" as in R14-S6
- **AND** the `reviewComment` box is gone

#### Scenario: web-homework/R15-S8 A completed homework is read-only
- **GIVEN** a `completed` homework with a `reviewComment`, its items `done`, one of them arriving with `locked` false
- **WHEN** the page is shown
- **THEN** it shows "Completed", "Completed. Your answers can no longer be changed." and the comment box
- **AND** every input is disabled, there is no "Save", "Answer again", bar or "When you send", the panel says "Done", and no item has a badge in the text

### Requirement: R16 The homework page in Russian, on phones and by keyboard

The homework page SHALL take every UI text from i18n in `en` and `ru` with correct plural forms, show titles, names and instructions as received, fit 360 and 320 CSS px with long text wrapped and nothing truncated, keep its bar above the tab bar without covering a focused control, and be usable by keyboard.

#### Scenario: web-homework/R16-S1 The page reads in Russian
- **GIVEN** the UI language is `ru`, a `new` homework without a title created on 2026-03-09 from the teacher "Анна Петрова" with one saved, one unanswered and one closed item, then the same homework `on review`, `returned` and `completed`
- **WHEN** the page is shown and the confirmation of the `new` one is opened
- **THEN** the h1 is «Задание от 9 марта 2026 г.», the headings «Вопрос 1», «Ваши ответы», «Когда вы отправите», the buttons «Сохранить», «Отправить: Анна Петрова», «Продолжить» and «Отправить», the bar «Отвечено: 1 из 2» and the states «Есть ответ», «Нет ответа», «Сейчас недоступно»
- **AND** a failed save reads «Не удалось сохранить ответ. Попробуйте ещё раз.»
- **AND** the three other statuses show their Russian status lines and states, and the teacher's texts are unchanged

#### Scenario: web-homework/R16-S2 The counts have Russian plural forms
- **GIVEN** the UI language is `ru` and homework with 1, 2, 5 and 21 unanswered items, each with as many unsaved ones
- **WHEN** the confirmation is opened
- **THEN** the unanswered line reads «Без ответа остался 1 вопрос.», «Без ответа остались 2 вопроса.», «Без ответа осталось 5 вопросов.» and «Без ответа остался 21 вопрос.»
- **AND** the unsaved line reads «1 ответ не сохранён и не будет отправлен.», «2 ответа не сохранены и не будут отправлены.», «5 ответов не сохранены и не будут отправлены.» and «21 ответ не сохранён и не будет отправлен.»

#### Scenario: web-homework/R16-S3 Long text fits a phone screen
- **GIVEN** a homework whose title, teacher name and course title are 200 characters without spaces, with a long instruction
- **WHEN** the page and then the confirmation are shown 360 and 320 CSS px wide in English and Russian
- **THEN** every text wraps and nothing is clipped or truncated, the panel is under the text behind its disclosure, the dialog's buttons are stacked, and neither the page nor the dialog scrolls sideways

#### Scenario: web-homework/R16-S4 The bar stays above the tab bar and never hides focus
- **GIVEN** a `new` homework longer than the window at 360 CSS px
- **WHEN** the student scrolls, and moves through every control with Tab and Shift+Tab
- **THEN** while the questions continue below the window, the bar is in view directly above the tab bar with the counts on their own line and a full-width "Send to" button
- **AND** no focused control is covered by the bar or the tab bar

#### Scenario: web-homework/R16-S5 A homework is done and sent by keyboard
- **GIVEN** a `new` homework with a gap-fill item at 360 CSS px
- **WHEN** the student, by keyboard only, types an answer, saves it, opens and closes the "Your answers" disclosure, follows its link, and sends the homework through the confirmation
- **THEN** every step works, each control has a visible focus outline, the disclosure's `aria-expanded` follows, Tab stays inside the open dialog, and after the send the status line has focus

#### Scenario: web-homework/R16-S6 The tab order follows the page
- **GIVEN** a `new` homework with two items, at a wide and at a narrow window
- **WHEN** the student tabs from the h1
- **THEN** focus goes through the items in order, then "Send to", then the panel: its links when wide, its disclosure button when narrow

## MODIFIED Requirements

### Requirement: R11 The student's homework list

`/student/homework`, for students only, SHALL show the h1 "Homework" and list the homework of `GET /api/student/homework` in the order received: title (else "Homework of <created date>"), course title, status (icon and word) and due date; the title links to `/student/homework/:homeworkId`. A `new` or `returned` homework past its due date SHALL be marked overdue in words. It SHALL show loading, empty and load-error states and the logout-error banner (web-client R36-S11).

#### Scenario: web-homework/R11-S1 The homework is listed in the backend's order
- **GIVEN** a logged-in student and a backend that returns three homework with titles and course titles, in an order that is not alphabetical and not by due date
- **WHEN** the student activates the "Homework" link of the rail or tab bar
- **THEN** `/student/homework` shows the h1 "Homework", which takes focus (web-client R36-S9), and under it a list named "Your homework" with three rows in the order received, each with the homework title, the course title and one status
- **AND** exactly one `GET /api/student/homework` request is sent
- **AND** no row shows an item or answer count, each row holds one link and no button, and the page has no pager, search or action button

#### Scenario: web-homework/R11-S2 Each status has its icon and word
- **GIVEN** four homework with the statuses `new`, `on review`, `returned` and `completed`
- **WHEN** the list is shown
- **THEN** their rows show a badge "New" with the `todo` icon, "On review" with the `send` icon, "Returned" with the `todo` icon and "Completed" with the `right` icon
- **AND** the badges of the first three are neutral and that of "Completed" is success, and each icon is hidden from assistive technology

#### Scenario: web-homework/R11-S3 A homework without a title is called Untitled homework
- **GIVEN** a homework whose `title` is null and `createdAt` is "2026-03-09T12:00:00Z", with the browser in UTC
- **WHEN** the list is shown
- **THEN** its row shows "Homework of March 9, 2026" as the title, the name of its link, with its course title and status as any other row

#### Scenario: web-homework/R11-S4 The due date is shown as a long date, and only when there is one
- **GIVEN** today is 2026-03-10, a `new` homework with the `dueDate` "2026-03-20" and a `new` homework whose `dueDate` is null
- **WHEN** the list is shown
- **THEN** the first row shows "Due March 20, 2026"
- **AND** the second row shows no due line, no overdue text and no placeholder

#### Scenario: web-homework/R11-S5 Overdue is said only while the student still has to act
- **GIVEN** today is 2026-03-21 and four homework with the `dueDate` "2026-03-20" and the statuses `new`, `returned`, `on review` and `completed`
- **WHEN** the list is shown
- **THEN** the `new` and `returned` rows show "Overdue: was due March 20, 2026" in place of the due line
- **AND** the `on review` and `completed` rows show "Due March 20, 2026" and no overdue text

#### Scenario: web-homework/R11-S6 The due day itself is not overdue
- **GIVEN** the browser's date is 2026-03-20 and a `new` and a `returned` homework have the `dueDate` "2026-03-20"
- **WHEN** the list is shown
- **THEN** both rows show "Due March 20, 2026" and no overdue text

#### Scenario: web-homework/R11-S7 A browser west of UTC sees the same calendar day
- **GIVEN** the browser's zone is "America/New_York", the clock is at 2026-03-21T02:00:00Z (March 20 there) and a `new` homework has the `dueDate` "2026-03-20"
- **WHEN** the list is shown
- **THEN** the row shows "Due March 20, 2026", not March 19, and no overdue text

#### Scenario: web-homework/R11-S8 A row is not a link
- **GIVEN** the list is shown with homework of every status
- **WHEN** the student clicks a row outside its title, on its course line, and in another run its title
- **THEN** each row holds exactly one link, named by the title alone, to `/student/homework/<id>`, and no button
- **AND** either click opens that homework's page

#### Scenario: web-homework/R11-S9 A student with no homework sees a text
- **GIVEN** the backend returns `[]`
- **WHEN** the student opens `/student/homework`
- **THEN** the page shows "You have no homework yet. Your teacher gives it." under the h1, with no list and no button

#### Scenario: web-homework/R11-S10 The homework is loading
- **GIVEN** the homework response is held
- **WHEN** the student opens `/student/homework`
- **THEN** the h1 is shown with the loading text "Loading…" under it, with no list and no empty text

#### Scenario: web-homework/R11-S11 The homework fails to load and Try again works
- **GIVEN** the request fails with a server error
- **WHEN** the student opens `/student/homework` and presses "Try again"
- **THEN** before the press an alert "Your homework could not be loaded." and a separate secondary "Try again" button are shown under the h1, with no list
- **AND** while the retry is pending the alert and the button stay, the button keeps its label, is marked `aria-disabled="true"` (not natively disabled), a press sends no second request, and focus stays on it
- **AND** a successful retry shows the list or the empty text and, when the student has not moved focus meanwhile, moves focus to the h1
- **AND** a failed retry keeps the alert and the button, and, when the student has not moved focus meanwhile, focus is on "Try again"

#### Scenario: web-homework/R11-S12 A retry leaves focus where the student moved it
- **GIVEN** the request failed and the retried one is held, succeeding in one run and failing in a second
- **WHEN** the student presses "Try again", moves focus to the "Teachers" link of the rail, or of the "More" menu below 64rem, while the request runs, and the answer then arrives
- **THEN** focus stays on "Teachers"
- **AND** the first run shows the list and the second the load-error alert with "Try again"

#### Scenario: web-homework/R11-S13 An unusable response is a load error
- **GIVEN** the backend answers 200 with, in separate runs, a body that is not a list, and a list holding one well-formed homework and one malformed entry: a null entry, no usable id (a non-empty string or a number), a `courseTitle` that is not a string, a `title` that is neither a string nor null, a `dueDate` that is neither a real calendar date in `YYYY-MM-DD` nor null (among them "2026-13-01" and "2026-02-30"), a `createdAt` that is missing or not a date-time, or an unknown `status`
- **WHEN** the student opens `/student/homework`
- **THEN** the page shows the load-error alert and "Try again" of R11-S11, never the empty text and never a partial list

#### Scenario: web-homework/R11-S14 Only a student reaches the page, and a session end is handled
- **GIVEN** a logged-in admin, a logged-in teacher and a signed-out visitor, one at a time, and a student whose "Try again" gets 401
- **WHEN** each opens `/student/homework`, and the student presses "Try again"
- **THEN** the admin and the teacher go where the guard sends their role, the visitor goes to the login page, and no homework request is sent
- **AND** the student's 401 shows the login page with the translated "your session has ended" message (web-auth R6)

#### Scenario: web-homework/R11-S15 A failed Log out shows the banner on the page
- **GIVEN** the homework list is shown and the logout request fails
- **WHEN** the student chooses "Log out" in the Profile menu
- **THEN** the danger banner of web-client R36-S11 is shown under the h1, and focus is on the Profile button

#### Scenario: web-homework/R11-S16 The created date is the browser's local day
- **GIVEN** the browser's zone is "America/New_York" and an untitled homework has `createdAt` "2026-03-10T02:00:00Z" (March 9 there)
- **WHEN** the list is shown
- **THEN** the row's title is "Homework of March 9, 2026"

### Requirement: R12 The homework list in Russian, on phones and by keyboard

The student's homework list SHALL take every UI text from i18n in `en` and `ru`, show titles and course titles as received, fit 360 and 320 CSS px with long text wrapped and never truncated, and be usable by keyboard. Below 64rem the student's bar SHALL show Home, Homework, "More" and Profile, with Teachers and Dictionary under "More" (web-client R47).

#### Scenario: web-homework/R12-S1 The list reads in Russian
- **GIVEN** the UI language is `ru`, today is 2026-03-21, homework of all four statuses, a `new` one due "2026-03-20" among them, a `completed` one due "2026-03-20", an untitled one, and a title and a course title in English
- **WHEN** the student opens `/student/homework`
- **THEN** the h1 is «Задания», the list is named «Ваши задания», and the statuses read «Новое», «На проверке», «Возвращено» and «Выполнено»
- **AND** the overdue row reads «Просрочено. Срок: 20 марта 2026 г.», the completed one «Срок: 20 марта 2026 г.» and the untitled one, created on 2026-03-09, «Задание от 9 марта 2026 г.»
- **AND** the titles and course titles are shown unchanged

#### Scenario: web-homework/R12-S2 The loading, empty and error states read in Russian
- **GIVEN** the UI language is `ru`, with the response held, then `[]`, and in a separate run a server error
- **WHEN** the student opens `/student/homework`
- **THEN** the page shows «Загрузка…», then «Заданий пока нет. Их даёт учитель.»
- **AND** the failed run shows «Не удалось загрузить задания.» and «Повторить попытку»

#### Scenario: web-homework/R12-S3 Long text fits a phone screen
- **GIVEN** a homework whose title and course title are each 200 characters without spaces, and two ordinary ones, one of them overdue
- **WHEN** `/student/homework` is shown 360 and 320 CSS px wide in English and Russian
- **THEN** the title and the course title wrap inside their row, nothing is truncated or clipped, the status badge stays at the right of the row and whole, the rows form a full-width band with dividers, and the page has no horizontal scroll

#### Scenario: web-homework/R12-S4 The student's tab bar has four columns with More
- **GIVEN** a logged-in student on `/student/homework` at 360 and 320 CSS px in English and Russian
- **WHEN** the bar is rendered
- **THEN** it shows "Home", "Homework", "More" and "Profile" (ru «Главная», «Задания», «Ещё», «Профиль») in four equal columns on one row, each label whole, with "Homework" current and "More" not current

#### Scenario: web-homework/R12-S5 The page works by keyboard
- **GIVEN** a logged-in student below 64rem, with the list shown in one run and the load error in a second
- **WHEN** the student moves through the page with Tab from the h1, presses Enter on a row's link, and in the second run presses Enter or Space on "Try again"
- **THEN** with the list shown focus stops once on each row's title link, in order, with a visible focus outline inside its row, and then on "Home", "Homework", "More" and "Profile"
- **AND** Enter on a row's link opens that homework
- **AND** with the load error "Try again" is reached before those four, has a visible focus outline and both keys retry the request
- **AND** the "Homework" link, reached with Tab and activated with Enter from `/student`, opens the page and focuses its h1
