# Spec Delta

## MODIFIED Requirements

### Requirement: R13 The student reads and answers a homework

`/student/homework/:homeworkId`, for students only, SHALL show the homework of `GET /api/student/homework/{homeworkId}`: head, items numbered as received with stored answers and results, a "Your answers" panel and a count bar. Each item is saved by its own "Save" to the homework's `courseId` and its `lessonId`, a label-pictures item like the others. It SHALL show loading, load-error, not-available and logout-error states.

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

#### Scenario: web-homework/R13-S34 A label-pictures item is answered on the page
- **GIVEN** a `new` homework with an unanswered "type" label-pictures item of two pictures, and an `on review` one with that item answered
- **WHEN** on the first the student presses "Save" with one picture without a label, then labels both and presses "Save", and then the second is opened
- **THEN** the first "Save" sends nothing and marks that picture "Label this picture." with focus on it
- **AND** after the second the panel goes "Not answered", "Not saved", "Answered", and two result rows are shown, one per picture
- **AND** exactly one `PUT` of the two labels goes to the homework's course and the item's lesson
- **AND** on the `on review` page the inputs hold the stored labels and are disabled, the two result rows are shown, and there is no "Save"

#### Scenario: web-homework/R13-S35 An answer saved on another device
- **GIVEN** a `new` homework with a gap-fill item 1 whose stored answer is "cat", and unanswered items 2 and 3, items 1 and 3 untouched
- **WHEN** in this order: the page reads the homework; another device saves "dog" to item 1 and an answer to item 3; the student types in item 2 and presses its "Save", the `PUT` answers 200, and the read of the homework that follows answers with the three answers, those of items 1 and 3 with a newer `submittedAt`; then "Send to Anna" is pressed
- **THEN** item 1 still holds "cat" and shows the result of "dog" with "Result of your previous answer", the panel says "Not saved" for it, the bar has "Not saved: 1", and the dialog says "1 answer is not saved and will not be sent."
- **AND** the empty field of item 3 stays empty, its result is shown with "Result of your previous answer", and the panel says "Answered" for it, not "Not saved"

#### Scenario: web-homework/R13-S36 The read after a save fails after a newer read
- **GIVEN** a `new` homework with an unanswered free-text item A and an unanswered item B
- **WHEN** in this order: "Save" of A is pressed and the `PUT` answers 200; the read of the homework that follows is held; "Save" of B is pressed, its `PUT` answers 200, and the read that follows it answers with A checked `correct`; then the held read fails
- **THEN** A shows "Correct", with no "Your answer was saved, but the details of the result could not be loaded." and no "Try again", and the panel says "Answered" for A

#### Scenario: web-homework/R13-S37 A reset seen by a newer read before the read after a save answers
- **GIVEN** a `new` homework with an unanswered free-text item A and an unanswered item B
- **WHEN** in this order: "Save" of A is pressed with typed text and the `PUT` answers 200; the read of the homework that follows is held, its body holding the answer of A; the teacher resets A; "Save" of B is pressed, its `PUT` answers 200, and the read that follows it answers with no answer of A; then the held read answers
- **THEN** A shows no result and no "Answer again", its field keeps the typed text, and the panel says "Not saved" for A
- **AND** the same holds in a second run where the held read fails, with no "Your answer was saved, but the details of the result could not be loaded."

#### Scenario: web-homework/R13-S38 A reset removes the focused control
- **GIVEN** a `new` homework with an answered item 1 and an unanswered item 2
- **WHEN** in this order: something is typed into item 2 and its "Save" is pressed, the `PUT` answers 200 and the read of the homework that follows is held; focus is moved to "Answer again" of item 1; the teacher has reset item 1, and the read answers with the answer of item 2 only
- **THEN** item 1 shows no result and no "Answer again", and focus is on the heading of question 1, not on `<body>`
- **AND** in a second run where item 1 showed "Your answer was saved, but the details of the result could not be loaded." and focus was moved to its "Try again", the block goes and focus is on the heading of question 1

#### Scenario: web-homework/R13-S39 "Save" of an untouched empty field answered on another device
- **GIVEN** a `new` homework with an unanswered test item 1 that the teacher checks, untouched, and an unanswered free-text item 2
- **WHEN** in this order: another device saves an answer to item 1; something is typed into item 2 and its "Save" is pressed, the `PUT` answers 200 and the read that follows answers with both answers; then "Save" of item 1 is pressed
- **THEN** no `PUT` of item 1 is sent, its "Save" is not busy, focus is on the result line of item 1, which still shows "Waiting for the teacher" with "Result of your previous answer", and the panel says "Answered" for it
- **AND** in a second run with a gap-fill item whose stored answer "cat" is loaded, the student empties the gap and presses "Save": the `PUT` is sent with the empty gap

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

#### Scenario: web-homework/R14-S15 A failed retry keeps the page that another read brought
- **GIVEN** a `new` homework with a saved item and an item whose "Save" is pressed with the `PUT` held
- **WHEN** in this order: "Send" is confirmed and gets 204, and the read after it fails, so the load error of R13-S19 is shown; the held `PUT` answers 200 and the read of the homework that it starts is held; "Try again" is pressed and its read is held; the read of the save answers with the homework `on review`; then the read of "Try again" fails with a server error
- **THEN** the read-only page of R14-S6 stays, with no "The homework could not be loaded.", and focus stays on the status line, not on `<body>`
- **AND** in a second run where the read of "Try again" answers 404, the page of R13-S20 is shown with focus on its h1

#### Scenario: web-homework/R14-S16 A save refused after the homework turned read-only
- **GIVEN** a `new` homework with a free-text item whose stored answer is "cat" and an unanswered photo item
- **WHEN** in this order: "dog" is typed into item 1 and its "Save" is pressed with the `PUT` held; "Send to Anna" is confirmed, gets 204 and the homework is read `on review`; then the `PUT` answers 409 `HOMEWORK_LOCKED`
- **THEN** before the 409 the disabled field of item 1 holds "dog" with no "Save" button
- **AND** after it the disabled field holds "cat", there is no "Not saved" and no error banner, "Sent for review. You cannot change your answers now." stands, and focus does not move
- **AND** in a second run where the `PUT` answers 500 the same holds
