## ADDED Requirements

### Requirement: R7 The teacher reads a homework with the student's answers
The page `/teacher/courses/{courseId}/students/{studentId}/homework/{homeworkId}`, for teachers, SHALL show that homework as its `GET` returns it: a head, the instruction and the items in order, each with the student's answer or "Not answered". Answered items SHALL have the verdict and comment controls of web-course-students R7 and R8, writing to the item's `lessonId` with the answer's `submittedAt` in any status. A name in the link state SHALL be used only when written for the signed-in user.

#### Scenario: web-homework/R7-S1 The page opens from the list with its head and items
- **GIVEN** the course "English B1" (target "en"), the student "Anna Smith", today 2026-03-21, and her `returned` homework "Week 1" with the due date "2026-03-20", the instruction "Do both", the overall comment "Fix two" dated 2026-03-18 and two items, "Fill the gaps" then "Say hi", of the lesson "Greetings", UI language `en`, 64rem and wider
- **WHEN** the teacher follows the link "Week 1" on the homework list
- **THEN** the address is `/teacher/courses/c1/students/s1/homework/{homeworkId}`, the one `h1` reads "Week 1" and has focus, the rail item "Courses" is current, and one homework `GET` and one course `GET` are sent, with no course students and no lesson answers request
- **AND** above the `h1` the link "Back: Homework" stands; under it the head shows "Student: Anna Smith", "English B1", "Overdue: was due March 20, 2026", the badge "Returned", the note of R8-S1, "Overall comment from March 18, 2026" with "Fix two", and "Do both"
- **AND** the items follow as `h2` "1. Fill the gaps" and "2. Say hi", each with the muted line "Lesson: Greetings"

#### Scenario: web-homework/R7-S2 Each answered item shows the answer as it was answered
- **GIVEN** a homework of answered voice-recording, photo-answer, free-text and gap-fill items, the gap-fill item edited after it was answered, one entry with `attempts` 2 of `maxAttempts` 3
- **WHEN** the page is shown
- **THEN** each item shows its result line, the attempts line where the entry has both numbers, and the answer as on the results page (web-course-students R6, R15): the player, the thumbnails, the text and the result per gap
- **AND** the heading of the edited item is the answered snapshot's title, else its type's catalogue name, with the item's number
- **AND** every address of the student's audio and photos on the page starts with `/api/media/`

#### Scenario: web-homework/R7-S3 Unanswered, hidden, unknown, failing and untitled items
- **GIVEN** an `on review` homework with an unanswered item, an unanswered hidden item, an answered item whose entry has `teacherOnly` true, two answered items of one type with no title, an answered item of a type the client does not know, and (with a stub registry) an answered item whose `AnswerResult` throws
- **WHEN** the page is shown
- **THEN** each unanswered item shows "Not answered" in place of a result and an answer, with no verdict or comment control, and keeps "Done" and "Send back"; the unanswered hidden one shows no hidden marker
- **AND** the `teacherOnly` item shows the badge "Hidden from students" and keeps its controls
- **AND** the untitled items take the type's catalogue name after their own numbers, and the unknown type "Other item"
- **AND** the unknown and the throwing items show the heading, the result line and the controls with no answer content and no alert, and the other items are unchanged

#### Scenario: web-homework/R7-S4 Homework with no title, date, instruction or comment
- **GIVEN** a homework with `title`, `dueDate`, `instruction` and `reviewComment` null, created on 2026-12-03, and in further runs homework of each status due yesterday
- **WHEN** the page is shown
- **THEN** the `h1` reads "Homework of December 3, 2026" and the head has no due line, no overall comment and no instruction
- **AND** "Overdue: was due …" shows only for `new` and `returned`; `on review` and `completed` show "Due …"
- **AND** an overall comment that is not null shows in every status

#### Scenario: web-homework/R7-S5 The content language comes from the course
- **GIVEN** a homework of the course "Литература 9 класс" (instruction "ru", no target) with an instruction and answered items, the UI language `en`; in a second run the course "English B1" (target "en") with the UI language `ru`; in a third the course read fails with 500
- **WHEN** the page is shown
- **THEN** the instruction and the sent and right answers carry `lang="ru"` in the first run and `lang="en"` in the second
- **AND** the `h1` title, the item titles and the lesson titles the teacher wrote carry that `lang` too; fallback names, item numbers, labels and accessible names carry none
- **AND** in the third run the page is shown with no course name, no `lang` of its own and no error

#### Scenario: web-homework/R7-S6 Loading, a pasted address and another user's link state
- **GIVEN** the homework request held: in one run the page is opened by a pasted address, in a second with a history state written for another user that holds `studentName` "Boris"
- **WHEN** the page loads and the answer then arrives
- **THEN** while held the `h1` reads "Homework" with the back link and "Loading…", and no item and no closing block
- **AND** once shown, the head names no student in either run, "Boris" is nowhere, no course students request is sent and no focus moves

#### Scenario: web-homework/R7-S7 A failed or unusable response is a load error
- **GIVEN** the homework request fails with status 500; in other runs it answers 200 with a body that is not a homework: no usable id, an unknown `status`, `items` not a list, or one item with no usable `itemId` or `lessonId`, a `lessonTitle` or `type` that is not a string, a `title` neither a string nor null, an unknown `state`, an `answer` neither null nor an object, an `instruction` or `reviewComment` neither a string nor null, a `dueDate` neither a real `YYYY-MM-DD` date nor null, or a `createdAt` that is not a string
- **WHEN** the teacher opens the page and presses "Try again"
- **THEN** before the press an alert "The homework could not be loaded." and "Try again" are shown, with no partial homework
- **AND** while the retry is pending the button is `aria-disabled`, keeps focus and sends no second request; after a success focus is on the `h1` and after a failure on "Try again", only when the teacher has not moved focus meanwhile

#### Scenario: web-homework/R7-S8 The homework is not found
- **GIVEN** the homework request answers 404 `NOT_FOUND`, in one run on the first load from the list and in a second on a re-read after a write
- **WHEN** the answer arrives
- **THEN** the `h1` reads "Homework", one alert reads "This homework is not available. It may have been deleted, or the student unassigned." and the link "Go to homework" leads to `/teacher/courses/c1/students/s1/homework`
- **AND** no item, no closing block, no dialog and no student's name in the body is shown, and focus is on the `h1`
- **AND** leaving it asks nothing and no `beforeunload` is prevented, also when a comment was unsaved before the answer

#### Scenario: web-homework/R7-S9 Only a teacher gets the page
- **GIVEN** a signed-in admin, a signed-in student and a signed-out visitor, one at a time, and a teacher whose homework request answers 401
- **WHEN** each opens the page's address
- **THEN** the admin is sent to `/admin`, the student to `/student` and the visitor to the login page, with no homework request
- **AND** the teacher's 401 runs the session-ended flow of web-auth R6

#### Scenario: web-homework/R7-S10 The way back to the list
- **GIVEN** the page reached from the list, at 64rem and wider and in a second run below 64rem
- **WHEN** the teacher activates the way back
- **THEN** in the first run it is the link "Back: Homework", and in the second the title bar's back button with the parent line "Homework" and no back link in the body
- **AND** both lead to the student's homework list, pass `{studentName, userId}`, so that its `h1` reads "Homework for Anna Smith", and focus that `h1`

#### Scenario: web-homework/R7-S11 Verdict and comment write to the item's lesson in every status
- **GIVEN** homework of each of the four statuses whose items come from the lessons `l1` and `l2`, with an `unchecked` answer, a checked one and an auto-checked one
- **WHEN** the teacher marks, takes back a verdict, and saves and removes a comment on an item of `l2`
- **THEN** the controls are those of web-course-students R7 and R8, named with the item's numbered heading, in every status
- **AND** each write goes to `.../lessons/l2/items/{itemId}/answer/verdict` or `/comment`, the two `PUT` with the entry's `submittedAt` unchanged
- **AND** after its 204 the homework is read again, no "Loading…" is shown and "Saved." appears, with pending, failure and focus as in web-course-students R7 and R8

#### Scenario: web-homework/R7-S12 The student sent a new answer
- **GIVEN** an open comment editor with typed text, a `PUT` answered 409 `ANSWER_CHANGED`, and a homework read giving a new answer and `submittedAt`
- **WHEN** the teacher presses "Save", and after the read presses it again
- **THEN** the homework is read again, the item shows the new answer under the alert "The student sent a new answer", the editor keeps its text and focus stays on "Save"
- **AND** the second `PUT` carries the new `submittedAt` and the same text; nothing was sent without a press

#### Scenario: web-homework/R7-S13 A draft survives a re-read and a restarted answer is announced
- **GIVEN** typed comments on items B and C, and a re-read after a write on item A that in one run changes nothing else, in a second brings `answer` null for B while focus is in B's comment editor, in a third does so while focus is on B's "Done", and also brings it for an item D with no draft and no focus
- **WHEN** the re-read is applied
- **THEN** in the first run both editors keep their text under their own headings
- **AND** in the second B shows "Not answered", the page alert reads "This answer no longer exists. The list has been updated.", focus is on the `h1`, and C keeps its text
- **AND** the third shows the same alert and B "Not answered", and focus stays on B's "Done"
- **AND** D shows "Not answered", and on its own would give no alert and no focus move

#### Scenario: web-homework/R7-S14 A verdict or comment that finds nothing or cannot be read back
- **GIVEN** a verdict `PUT` answered 404 and a re-read that in one run answers 404, in a second lacks the item or brings `answer` null, and in a third still holds the answer; and in a fourth run a comment `PUT` answered 204 and a re-read that fails with 500, then succeeds
- **WHEN** the teacher makes the write, and in the fourth run presses "Try again"
- **THEN** the first run shows the state of R7-S8, the second the page alert "This answer no longer exists. The list has been updated." with focus on the `h1`, and the third "Something went wrong. Please try again." in the item
- **AND** the fourth shows "Your change is saved, but the answers could not be reloaded." with "Try again", which only reads, and then the saved comment

#### Scenario: web-homework/R7-S15 Leaving with an unsaved item comment asks first
- **GIVEN** an open comment editor with changed text
- **WHEN** the teacher presses the back link, the title bar's back button or a rail link, choosing "Keep editing" first and "Discard changes" then, and in a second run reloads the page
- **THEN** each asks "Discard changes?" with "The unsaved comment will be lost.": the first choice keeps the page and the text, the second leaves
- **AND** the reload gets the browser's prompt

### Requirement: R8 The teacher marks the items
While `on review`, each item SHALL have "Done" and "Send back", which set its state to `done` or `redo` with `PUT .../items/{itemId}/state` and then show what the homework read returns. The state SHALL show as icon and word in `on review`, `returned` and `completed`, not in `new`. Items SHALL be independent, one state request each; a refused or failed request SHALL say so. Both buttons SHALL ignore presses while a sent or refused return or completion is not read back.

#### Scenario: web-homework/R8-S1 States, buttons and the note follow the status
- **GIVEN** homework of each of the four statuses with items in the states `todo`, `done` and `redo`
- **WHEN** the page is shown
- **THEN** in `on review`, `returned` and `completed` the badges read "Not marked" (neutral, `todo` icon), "Done" (success, `right` icon) and "Sent back" (neutral, `todo` icon), and `new` shows none
- **AND** only `on review` has "Done" and "Send back" (secondary, after the answer and its controls, named "Done: 1. {title}" and "Send back: 1. {title}", with no `aria-pressed`) and the closing block of R9
- **AND** `new` shows the note "The student has not sent this homework yet.", `returned` "Sent back to the student. You can mark items again after they send it.", `completed` "Completed. These are the student's current answers; they can differ from the ones you reviewed.", and `on review` none

#### Scenario: web-homework/R8-S2 Marking an item, while pending and after
- **GIVEN** an `on review` homework, the state `PUT` and the re-read held, and in a second run a page alert of R9-S8 at the top
- **WHEN** the teacher presses "Done" of item 1, presses it and "Send back" of item 1 again, and the `PUT` then answers 204
- **THEN** one `PUT .../homework/{homeworkId}/items/{itemId}/state` with `{"state": "done"}` is sent; while pending both state buttons of item 1 keep their words, are `aria-disabled` and not natively disabled, the pressed one keeps focus and a `role="status"` line reads "Saving…"
- **AND** the item stays pending until the re-read ends; then its badge reads "Done", the status "Saved.", focus is still on "Done", and no "Loading…" was shown
- **AND** in the second run the press removes the page alert

#### Scenario: web-homework/R8-S3 A state is changed and sent again
- **GIVEN** an item with the state `done`
- **WHEN** the teacher presses "Done", waits, and presses "Send back"
- **THEN** a `PUT` with `done` and then one with `redo` are sent, with no dialog, and the badge then reads "Sent back"
- **AND** no control sends `todo`

#### Scenario: web-homework/R8-S4 Items are independent and the newest read wins
- **GIVEN** two items A and B with typed text in B's comment editor, and the re-reads held
- **WHEN** the teacher marks A, its `PUT` answers 204, marks B, its `PUT` answers 204, and the two reads answer in one run newest first and in a second oldest first
- **THEN** both items stay pending until the newer read answers, then both show their new states, and the older answer never replaces the newer one
- **AND** B's typed text is kept

#### Scenario: web-homework/R8-S5 The homework is no longer on review
- **GIVEN** a `PUT` answered 409 `HOMEWORK_NOT_ON_REVIEW` and a re-read giving the status `returned`
- **WHEN** the teacher presses "Done"
- **THEN** the homework is read again and that item shows the alert "This homework is no longer on review."
- **AND** the state buttons and the closing block are gone, and focus is on that item's `h2`, unless the teacher moved it meanwhile

#### Scenario: web-homework/R8-S6 A state write that finds nothing
- **GIVEN** a `PUT` answered 404, and a re-read that in one run answers 404, in a second lacks that item and in a third still holds it
- **WHEN** the teacher presses "Send back"
- **THEN** the first run shows the state of R7-S8
- **AND** the second shows the page alert "This item is no longer in this homework. The page has been updated.", no such item, and focus on the `h1`, unless the teacher moved it meanwhile
- **AND** the third shows "Something went wrong. Please try again." as an alert under that item's buttons, and no page alert

#### Scenario: web-homework/R8-S7 The homework cannot be read back
- **GIVEN** a re-read that fails with 500 and then succeeds, after a `PUT` answered 204 in one run, 409 `HOMEWORK_NOT_ON_REVIEW` in a second and 404 in a third; and in a fourth run a later verdict write on another item whose re-read succeeds
- **WHEN** the teacher presses "Done" and then "Try again", and in the fourth run makes the verdict write instead
- **THEN** the first run shows "Your change is saved, but the homework could not be reloaded." with "Try again", the second the alert of R8-S5 with "The homework could not be reloaded." and "Try again", the third "The homework could not be reloaded." with "Try again" and nowhere the word "saved"
- **AND** "Try again" is named "Try again: mark of " plus the item's numbered heading, and while the alert stands the closing button whose condition is met is `aria-disabled` and ignores presses, and the other stays natively disabled with its reason (R9-S1)
- **AND** every item stays shown, "Try again" sends no write, is `aria-disabled` and keeps focus while pending, and after its success the read homework is shown and focus never falls on `<body>`
- **AND** in the fourth run the newer read ends the alert and shows the read homework with no press of "Try again"

#### Scenario: web-homework/R8-S8 A refused or failed state write
- **GIVEN** runs in which the `PUT` answers 403, 500 or gets no response
- **WHEN** the teacher presses "Done"
- **THEN** an alert under that item's buttons reads "Something went wrong. Please try again.", the badge is unchanged, no re-read is sent and focus stays on "Done"
- **AND** the next press removes the alert

#### Scenario: web-homework/R8-S9 The session ends or the teacher leaves during a state write
- **GIVEN** in separate runs the state `PUT` and the re-read after it answering 401, and in a further run the `PUT` held and the teacher leaving with the browser's Back
- **WHEN** the answer arrives
- **THEN** the 401 runs the session-ended flow of web-auth R6 with no item alert
- **AND** in the further run no status, alert or focus move happens on the page the teacher is on

#### Scenario: web-homework/R8-S10 A re-read takes away the focused control
- **GIVEN** an `on review` homework with one item not `done`, an unanswered item B and an `unchecked` answer, and the re-reads held
- **WHEN** in one run the teacher presses "Done" of that last open item and tabs to "Send back to the student" during "Saving…", and in further runs a verdict re-read brings the status `returned` while focus is on B's "Done", on "Send back to the student", or on the back link; each re-read is then applied
- **THEN** where the read removes or natively disables the focused control, focus goes to B's `h2` from B's "Done" and to the `h1` from the closing block
- **AND** focus on the back link stays, and in no run does focus fall on `<body>`

### Requirement: R9 The teacher returns or completes a homework
An `on review` homework SHALL have after its items "Send back to the student", for an item not `done`, and "Complete", for all `done`. Each SHALL ask in a dialog with an optional comment, then `POST .../return` or `.../complete`, with `comment` only when not blank. Both SHALL ignore presses while an item-state change is pending or not read back. The dialog SHALL stay locked until request and re-read end. A refusal SHALL show on the page and keep the comment. No answer SHALL claim no success.

#### Scenario: web-homework/R9-S1 The closing block says what is missing
- **GIVEN** an `on review` homework of three items: in one run one is `done`, in a second all are, and in a third all but a hidden one
- **WHEN** the page is shown
- **THEN** after the last item stand "Items done: 1 of 3" (second run "3 of 3", third "2 of 3") and the secondary "Send back to the student" before the primary "Complete"
- **AND** in the first and third runs "Complete" is natively disabled with "To complete, mark every item done." linked by `aria-describedby`; in the second "Send back to the student" is, with "To send back, at least one item must not be done."

#### Scenario: web-homework/R9-S2 The return dialog
- **GIVEN** an `on review` homework with two items not `done`; in a second run it also has an earlier overall comment and a changed, unsaved item comment
- **WHEN** the teacher presses "Send back to the student"
- **THEN** a dialog "Send the homework back?" reads "Items to redo: 2. The student can change those answers and send the homework again.", has the field "Comment for the student (optional)" with no `maxlength` and the counter "0 of 2,000", and "Keep reviewing" before "Send back to the student"; focus is in the field and nothing is sent
- **AND** only in the second run it also reads "Your earlier overall comment is removed unless you write a new one." and "Some item comments are not saved. The student will not see them."

#### Scenario: web-homework/R9-S3 The complete dialog
- **GIVEN** an `on review` homework with every item `done`, and in a second run also an earlier overall comment and an unsaved item comment
- **WHEN** the teacher presses "Complete"
- **THEN** a dialog "Complete the homework?" reads "The student can no longer send this homework. This cannot be undone.", with the same field and counter, "Keep reviewing" before the primary, not danger, "Complete", and focus in the field
- **AND** only in the second run it also shows the two lines of R9-S2

#### Scenario: web-homework/R9-S4 Sending, and what the page shows after
- **GIVEN** the return dialog, and in a second run the complete dialog; further runs with the field empty, holding only spaces, and holding two lines with a leading space
- **WHEN** the teacher presses the confirm button and the 204 and the re-read arrive
- **THEN** one `POST .../return` (second run `.../complete`) is sent, with no `comment` for the empty and blank field and otherwise `comment` exactly as typed
- **AND** the dialog closes, the status "Homework sent back to the student." (second "Homework completed.") stands at the top, the badge, note and overall comment are as read, no state button or closing block is left, and focus is on the `h1`
- **AND** the sent comment is dropped: leaving asks nothing about it, and if a later read shows the homework `on review` again the dialog's field is empty
- **AND** a changed item comment that was not saved is still in its editor

#### Scenario: web-homework/R9-S5 While sending, the dialog is locked
- **GIVEN** a confirm dialog and the `POST` held, then answering 204 (in a second run 502) with the re-read held
- **WHEN** the teacher presses the confirm button twice, presses Escape and tries the close button, and meanwhile a verdict re-read begun earlier brings the status `returned`
- **THEN** the button reads "Sending back…" (complete: "Completing…") with `aria-busy="true"` and keeps its width, the field, "Keep reviewing" and the close button are disabled, the dialog stays open and one request has been sent
- **AND** it is the same while the re-read is held, with no status line yet; the dialog then closes (R9-S4) or stays (R9-S9) as that re-read says

#### Scenario: web-homework/R9-S6 The backend refuses the comment
- **GIVEN** the `POST` answered 400 `VALIDATION_FAILED` at `comment` with `TOO_LONG`, in a second run `INVALID_FORMAT`
- **WHEN** the teacher confirms with a comment of 2001 UTF-16 units (second run: a refused character)
- **THEN** the text is sent as typed, and under the field stands "Use at most 2,000 characters." or "This value is not valid. Check it."; the field is `aria-invalid="true"`, described by it and focused
- **AND** the dialog stays with the text, the counter shows its length ("2,001 of 2,000"), and nothing is read again

#### Scenario: web-homework/R9-S7 Closing the dialog keeps the typed comment
- **GIVEN** a confirm dialog with typed text
- **WHEN** the teacher presses "Keep reviewing", in other runs Escape or the close button, opens a closing dialog again, and then tries to leave the page or reload
- **THEN** nothing is sent, no question is asked on closing, focus returns to the button that opened the dialog, and the reopened dialog, of either kind, holds the text
- **AND** leaving inside the app asks "Discard changes?" and a reload gets the browser's prompt

#### Scenario: web-homework/R9-S8 Each refusal closes the dialog and shows on the page
- **GIVEN** a confirm dialog with typed text and the `POST` answering 409 `HOMEWORK_NOT_ON_REVIEW`, `HOMEWORK_ITEMS_ALL_DONE` (return) or `HOMEWORK_ITEMS_OPEN` (complete)
- **WHEN** the teacher confirms
- **THEN** the homework is read again, then the dialog closes, focus is on the `h1` and an alert at the top reads "This homework is no longer on review.", "Every item is done, so the homework cannot be sent back." or "Some items are not done, so the homework cannot be completed."
- **AND** after the last two, the other closing dialog, opened next, holds the typed text, and the press that opens it removes the alert
- **AND** when the teacher instead marks an item, the alert goes; a later successful return or completion shows only its status, and the same refusal met again is shown and announced again
- **AND** after the first, leaving asks nothing about the typed text, and if a later read shows the homework `on review` again, a closing dialog holds it

#### Scenario: web-homework/R9-S9 No answer to a return or completion
- **GIVEN** the `POST` getting no response, or answering 502, and a re-read that in one run gives the target status (`returned`, or `completed`), in a second still `on review`, in a third fails and in a fourth gives any other status
- **WHEN** the teacher confirms
- **THEN** the first run ends as the success of R9-S4
- **AND** the second keeps the dialog and text with "The homework could not be sent back. Try again." (complete: "The homework could not be completed. Try again."), focus on the confirm button
- **AND** the third keeps them with "No answer came from the server. The homework may have been sent back. Trying again is safe." (complete: "… may have been completed. …"), focus on the confirm button; no success is claimed
- **AND** the fourth ends as the `HOMEWORK_NOT_ON_REVIEW` refusal of R9-S8

#### Scenario: web-homework/R9-S10 Another failure stays in the dialog
- **GIVEN** the `POST` answering 403
- **WHEN** the teacher confirms
- **THEN** the dialog stays with the text and the client's usual message for that answer as an alert, focus is on the confirm button and nothing is read again

#### Scenario: web-homework/R9-S11 A return or completion answered 404
- **GIVEN** the `POST` answering 404, and the homework read answering 404 in one run, 200 with the status `on review` in a second and 500 in a third
- **WHEN** the teacher confirms
- **THEN** in the first run the dialog closes and the page shows the state of R7-S8 with focus on the `h1`
- **AND** the second keeps the dialog and typed text with the client's usual message, as in R9-S10
- **AND** the third closes the dialog and goes on as R9-S17, with "The homework could not be reloaded." and no refusal text, and never says the homework was sent back or completed

#### Scenario: web-homework/R9-S12 Sent, but the homework cannot be read back
- **GIVEN** the `POST` answering 204 and the re-read failing with 500, then succeeding; in a second run the successful read is that of a verdict write on an item
- **WHEN** the teacher confirms, and then presses "Try again" (second run: marks an answer)
- **THEN** the dialog closes, focus returns to the button that opened it, and the closing block shows "Your change is saved, but the homework could not be reloaded." with "Try again", named "Try again: homework"
- **AND** until a read succeeds the item state buttons are `aria-disabled`, not natively disabled, and ignore presses; the closing button whose condition is met is `aria-disabled` and ignores presses, and the other stays natively disabled with its reason (R9-S1); verdict and comment controls work
- **AND** "Try again" sends no `POST`; after it the alert is gone, the status line of R9-S4 and the new status are shown, with focus on the `h1`
- **AND** in the second run the newer read ends the alert and shows that status line, and focus moves to the `h1` only if the read removes the focused control

#### Scenario: web-homework/R9-S13 The session ends on return or completion
- **GIVEN** in separate runs the `POST` and the re-read after its 204 answering 401
- **WHEN** the teacher confirms
- **THEN** each runs the session-ended flow of web-auth R6

#### Scenario: web-homework/R9-S14 A pending state write holds the closing buttons
- **GIVEN** an `on review` homework with a state `PUT` held and then its re-read held; in a second run a verdict `PUT` and a comment `PUT` held; in a third a state `PUT` answered 204 with a re-read that fails, then succeeds on "Try again"
- **WHEN** the teacher presses the enabled closing button
- **THEN** in the first run, through the write and its re-read, the closing button whose condition is met is `aria-disabled` and ignores presses, and the other stays natively disabled with its reason (R9-S1); the press opens no dialog and sends nothing
- **AND** in the second the dialog opens
- **AND** in the third the two buttons stay so while the reload alert stands, and after the successful retry the press opens the dialog

#### Scenario: web-homework/R9-S15 Leaving while a return is pending
- **GIVEN** a confirm dialog with the `POST` held
- **WHEN** the teacher leaves with the browser's Back and the request then answers
- **THEN** no dialog, status, alert or focus move happens on the page the teacher is on

#### Scenario: web-homework/R9-S16 A review from return to completion, end to end
- **GIVEN** (Playwright against the real backend, `desktop-chromium`) a student who sent a homework with a written answer and a voice recording
- **WHEN** the teacher marks one item "Done" and one "Send back" and returns it with a comment, the student sends it again, and the teacher marks both "Done" and completes it
- **THEN** the student sees "Returned" with the comment and then "Completed"
- **AND** the recording is played from `GET /api/media/{id}` with the teacher's session

#### Scenario: web-homework/R9-S17 A refusal that cannot be read back
- **GIVEN** a confirm dialog with typed text, the `POST` answering each 409 refusal of R9-S8, and a re-read that fails with 500, then succeeds
- **WHEN** the teacher confirms, and then presses "Try again"
- **THEN** the dialog closes, focus is on the `h1`, and at the top stand the refusal's alert of R9-S8 and "The homework could not be reloaded." with "Try again"
- **AND** until a read succeeds the item state buttons are `aria-disabled` and ignore presses; the closing button whose condition is met is `aria-disabled` and ignores presses, and the other stays natively disabled with its reason (R9-S1); verdict and comment controls work
- **AND** "Try again" sends no `POST`; after it the read homework is shown, the reload message and button are gone, the refusal alert stays and focus is on the `h1`

### Requirement: R10 Homework review in Russian, on phones and by keyboard
With the UI language `ru` the page, dialogs and messages of R7 to R9 SHALL read in Russian as `design-code.md` "Copy and languages" requires. They SHALL fit 360 and 320 CSS px with long text wrapped, never truncated, and work at 200% zoom. Every control SHALL be native and reachable by keyboard in a meaningful order, with focus visible and never left on `<body>`.

#### Scenario: web-homework/R10-S1 The page reads in Russian
- **GIVEN** the UI language `ru`, the course «Литература 9 класс», the student «Анна Иванова» and homework of each status, one with no title
- **WHEN** the teacher reviews it: sees loading, the load error and the not-found state, marks items, opens both dialogs, and meets each refusal, each reload failure, no answer, a gone item and success
- **THEN** the page reads «Назад: Задания», «Задание», «Ученик: Анна Иванова», «Урок: {title}», «Нет ответа», «Не отмечено», «Принято», «На доработку», the buttons «Принять» and «Вернуть на доработку» (named «Принять: 1. {title}» and «Вернуть на доработку: 1. {title}»), «Вернуть ученику», «Завершить», «Принято элементов: 1 из 3», «Чтобы вернуть, хотя бы один элемент не должен быть принят.» and «Чтобы завершить, примите все элементы.»
- **AND** the notes read «Ученик ещё не отправил это задание.», «Задание возвращено ученику. Отмечать элементы можно после повторной отправки.» and «Задание выполнено. Здесь текущие ответы ученика, они могут отличаться от проверенных вами.», and the overall comment «Общий комментарий» or «Общий комментарий от {date}»
- **AND** the dialogs read «Вернуть задание?», «Завершить задание?», «Элементов на доработку: 2. Ученик сможет изменить эти ответы и отправить задание снова.», «Ученик больше не сможет отправить это задание. Отменить это нельзя.», «Прежний общий комментарий будет удалён, если не написать новый.», «Часть комментариев к элементам не сохранена. Ученик их не увидит.», «Комментарий для ученика (необязательно)», «Продолжить проверку», «Вернуть ученику», «Завершить», busy «Возврат…» and «Завершение…»
- **AND** the outcomes read «Не удалось вернуть задание. Попробуйте ещё раз.», «Не удалось завершить задание. Попробуйте ещё раз.», «Сервер не ответил. Возможно, задание уже возвращено. Повторить безопасно.», «Сервер не ответил. Возможно, задание уже выполнено. Повторить безопасно.», «Задание возвращено ученику.» and «Задание выполнено.»
- **AND** the alerts read «Задание больше не на проверке.», «Все элементы приняты, поэтому вернуть задание нельзя.», «Не все элементы приняты, поэтому завершить задание нельзя.», «Этого элемента больше нет в задании. Страница обновлена.», «Изменение сохранено, но обновить задание не удалось.» and «Не удалось обновить задание.», with «Повторить попытку» named «Повторить попытку: отметка, 1. {title}» or «Повторить попытку: задание»
- **AND** the not-found state reads «Это задание недоступно. Возможно, его удалили или ученика открепили.» with «К заданиям», loading and the load error «Загрузка…», «Не удалось загрузить задание.» and «Повторить попытку», a state write «Сохранение…» and «Сохранено.», and no new UI text is English

#### Scenario: web-homework/R10-S2 The page fits a phone
- **GIVEN** (Playwright) at 360 and 320 CSS px, in `en` and `ru`, a student name, homework title, item title and lesson title of 60 Cyrillic letters without spaces, a long overall comment and an open comment editor
- **WHEN** the teacher sees the page to its end and opens both dialogs
- **THEN** there is no horizontal scroll, nothing is truncated or clipped, buttons never touch, the closing buttons stack at full width, and the last block and a focused control are not hidden by the tab bar

#### Scenario: web-homework/R10-S3 Keyboard order
- **GIVEN** (Playwright) an `on review` homework with an answered `unchecked` item, a checked one with a comment and an unanswered one, with one item not `done`, at 64rem and wider and in a second run below 64rem
- **WHEN** the teacher tabs from the top
- **THEN** the order is the rail and the back link (narrow: the back button), then per item the answer's own controls, "Mark correct", "Mark not correct", "Take back verdict" when shown, the comment controls, "Done" and "Send back", then "Send back to the student" (narrow: then the tab bar); the disabled "Complete" is not a stop
- **AND** each stop shows the `:focus-visible` outline

#### Scenario: web-homework/R10-S4 Marking and returning by keyboard
- **GIVEN** (Playwright) the page of an `on review` homework
- **WHEN** the teacher uses only Tab, Enter, Space and Escape to mark items, open and close each dialog, and return the homework
- **THEN** focus does not leave an open dialog by Tab, goes where R8 and R9 say and is never on `<body>`

#### Scenario: web-homework/R10-S5 The page works at 200% zoom
- **GIVEN** (Playwright) the page with long titles, an item alert and an open dialog, at 200% browser zoom
- **WHEN** the teacher uses them
- **THEN** there is no horizontal scroll and no control or text is clipped

## MODIFIED Requirements

### Requirement: R4 The teacher's list of a student's homework
The lessons page (web-course-students R3), while its table shows, SHALL hold the link "Homework" to `/teacher/courses/{courseId}/students/{studentId}/homework`. That page, for teachers, SHALL list the `GET` of that path under `/api` in the order received: title, due date, status and item count; a `new` row has "Edit" and "Delete" (R5), another says why not. Each title links to that homework's page (R7). A name in the link state SHALL be used only when written for the signed-in user.

#### Scenario: web-homework/R4-S1 The lessons page links to the homework list
- **GIVEN** the teacher's lessons page of "Anna Smith" (course `c1`, student `s1`) with its table shown, UI language `en`; in other runs the lessons request is held, fails with status 500, returns `[]` or answers 404 `NOT_FOUND`
- **WHEN** the teacher looks at the page and activates the link "Homework"
- **THEN** with the table, the accent text link "Homework", with no icon, stands alone on its own line at the top of the page body, before the total and the table; it is not in the header and is the next tab stop after "Close all"
- **AND** its address is `/teacher/courses/c1/students/s1/homework` and it carries the router state `{studentName: "Anna Smith", userId}`, `userId` being the signed-in teacher's id
- **AND** on the homework page the `h1` "Homework for Anna Smith" has focus, the rail item "Courses" is current, and no course students request is sent
- **AND** in the other runs there is no "Homework" link

#### Scenario: web-homework/R4-S2 The homework is listed in the backend's order
- **GIVEN** the course "English B1" (target "en") and three `new` homework of "Anna Smith" returned in an order that is neither alphabetical nor by due date: "Week 2" with due date "2026-03-20" and 3 items, "Week 1" with no due date and 1 item, "Неделя 3" with 2 items; today is 2026-03-10
- **WHEN** the teacher opens her homework page
- **THEN** a table named "Student's homework" has the column headers Homework, Status, Items and Actions and the three rows in the order received, each with its title, the badge "New" and "3 items", "1 item" or "2 items"
- **AND** "Week 2" shows "Due March 20, 2026" under its title, and "Week 1" shows no due line and no placeholder
- **AND** each row has the muted word buttons "Edit" and "Delete", named "Edit: Week 2" and "Delete: Week 2" and so on, and the page has no primary button
- **AND** each title carries `lang="en"`, the course's language (its target language, else its instruction language), from one `GET /api/teacher/courses/c1`; when that read fails the list is shown all the same and no title has a `lang`
- **AND** one homework list request is sent, and no request for a single homework

#### Scenario: web-homework/R4-S3 Statuses have an icon and a word, and a locked row says why
- **GIVEN** four homework with the statuses `new`, `on review`, `returned` and `completed`
- **WHEN** the list is shown
- **THEN** their badges read "New" with the `todo` icon, "On review" with `send`, "Returned" with `todo` and "Completed" with `right`; only "Completed" is success and the others are neutral, and each icon is hidden from assistive technology
- **AND** the `new` row has "Edit" and "Delete"
- **AND** the other three rows have no button and show under the title the muted line "Cannot be edited or deleted: only new homework can be changed."

#### Scenario: web-homework/R4-S4 Overdue is said only while the student still has to act
- **GIVEN** today is 2026-03-21 and four homework with due date "2026-03-20" and the statuses `new`, `returned`, `on review` and `completed`, and in a second run today is 2026-03-20
- **WHEN** the list is shown
- **THEN** in the first run the `new` and `returned` rows show "Overdue: was due March 20, 2026" in place of the due line, and the other two "Due March 20, 2026"
- **AND** in the second run all four show "Due March 20, 2026" and none says overdue

#### Scenario: web-homework/R4-S5 A browser west of UTC sees the same calendar day
- **GIVEN** the browser's zone is "America/New_York", the clock is at 2026-03-21T02:00:00Z (March 20 there) and a `new` homework has the due date "2026-03-20"
- **WHEN** the list is shown
- **THEN** the row shows "Due March 20, 2026", not March 19, and no overdue text

#### Scenario: web-homework/R4-S6 Untitled and repeated titles are told apart
- **GIVEN** one homework with `title` null created on 2026-12-03, and two titled "Week 1" created on 2026-12-03 at different times
- **WHEN** the list is shown
- **THEN** the first is called "Homework of December 3, 2026", and each "Week 1" adds its creation date and time in brackets, with seconds where the minutes do not tell them apart, in the UI language
- **AND** the row titles, the names of "Edit" and "Delete" and the delete dialog's title use the same label, so no two read the same
- **AND** the text "Homework of December 3, 2026" carries no `lang`

#### Scenario: web-homework/R4-S7 A row is not a link
- **GIVEN** the list of "Anna Smith" in a course with target language "en", with homework of every status, among them an untitled one and two titled "Week 1"
- **WHEN** the teacher clicks a row outside its title, tabs through the table, and follows a title link
- **THEN** the click changes nothing, no row is a tab stop, and each row has one link, its title, named by the label of R4-S6, then "Edit" and "Delete" where the row has them; `lang="en"` is on the teacher's own title only
- **AND** the link leads to `/teacher/courses/c1/students/s1/homework/{homeworkId}` in the same tab, with the router state `{studentName: "Anna Smith", userId}`, `userId` being the signed-in teacher's id

#### Scenario: web-homework/R4-S8 The way back to the lessons page
- **GIVEN** the homework page reached from the link of R4-S1, at 64rem and wider and in a second run below 64rem
- **WHEN** the teacher activates the way back
- **THEN** in the first run it is the link "Back: Anna Smith" above the `h1` ("Back: Lessons" while the name is not known and in the not-assigned state), and in the second the title bar's back button, whose parent line is "Anna Smith" (else "Lessons"), with no back link in the page body
- **AND** both lead to `/teacher/courses/c1/students/s1` and focus its `h1`
- **AND** the link passes no router state, so below 64rem that page's parent line reads "Course"

#### Scenario: web-homework/R4-S9 A page opened without the link finds the name itself
- **GIVEN** the address is opened directly, and in a second run with a history state written for another user that holds `studentName` "Boris"; the course students are "Anna Smith" (`s1`) and "Boris Ivanov", with the homework request answered before the students request
- **WHEN** the page loads
- **THEN** in both runs the homework and `GET /api/teacher/courses/c1/students` are requested once each; until both have answered the `h1` reads "Homework" with "Loading…" and no table, and then "Homework for Anna Smith", with no other student's name shown at any time

#### Scenario: web-homework/R4-S10 The list is loading
- **GIVEN** the homework response is held, with the name from the link state
- **WHEN** the teacher opens the page
- **THEN** the `h1` "Homework for Anna Smith" and "Loading…" are shown, with no table and no empty text

#### Scenario: web-homework/R4-S11 A student with no homework
- **GIVEN** the backend returns `[]`
- **WHEN** the teacher opens the page
- **THEN** it shows "This student has no homework in this course yet. To give one, open a lesson of the course, press “Select”, tick the items and press “Add to homework”." and the link "Go to the course" to `/teacher/courses/c1`, with no table

#### Scenario: web-homework/R4-S12 A failed or unusable response is a load error
- **GIVEN** the homework request fails with status 500; in other runs it answers 200 with a body that is not a list, or with one good entry and one malformed entry: null, no usable id, a `title` neither a string nor null, a `dueDate` neither a real `YYYY-MM-DD` date nor null, an unknown `status`, an `itemCount` that is not a non-negative integer, or a `createdAt` that is not a string
- **WHEN** the teacher opens the page and presses "Try again"
- **THEN** before the press an alert "The homework list could not be loaded." and a secondary "Try again" are shown, never the empty text and never a partial list
- **AND** while the retry is pending the button is `aria-disabled="true"`, keeps focus and sends no second request
- **AND** after a success the list is shown with focus on the `h1`, and after another failure focus stays on "Try again", in both only when the teacher has not moved focus meanwhile

#### Scenario: web-homework/R4-S13 The student is not assigned
- **GIVEN** the homework request answers 404 `NOT_FOUND`; in a second run a page opened directly gets a students list without `s1`, in a third the students request answers 404, and in a fourth the page is reached from the link of R4-S1, with the name in the link state, and the homework request answers 404
- **WHEN** the page loads
- **THEN** the `h1` reads "Homework", the alert "This student is no longer assigned to this course." and the link "Go to the course" are shown, with no table and no student's name
- **AND** in the fourth run too "Anna Smith" is nowhere: the back link reads "Back: Lessons", and below 64rem the back button's parent line is "Lessons"

#### Scenario: web-homework/R4-S14 Only a teacher gets the page
- **GIVEN** a signed-in admin, a signed-in student and a signed-out visitor, one at a time, and a teacher whose list request answers 401
- **WHEN** each opens `/teacher/courses/c1/students/s1/homework`
- **THEN** the admin is sent to `/admin`, the student to `/student` and the visitor to the login page, with no homework request
- **AND** the teacher's 401 runs the session-ended flow of web-auth R6

### Requirement: R5 The teacher edits and deletes a new homework
"Edit" SHALL open a dialog with the title, instruction, due date and items. "Save" SHALL send `PATCH` only when a field changed or an outcome is unknown, then one item `DELETE` at a time for items marked "Remove", stopping at a failure or a missing unmarked item; the last unmarked item cannot be removed. "Delete" SHALL send `DELETE` only after a confirmation saying answers stay. A homework read as locked, a 409 or a 404 SHALL read the data again. No answer (none, or 5xx) SHALL claim no outcome.

#### Scenario: web-homework/R5-S1 "Edit" opens the dialog on the stored homework
- **GIVEN** the `new` homework "Week 1" with the instruction "Do both", the due date "2026-03-20" and two items: a gap-fill item "Fill the gaps" of the lesson "Greetings" and a voice-recording item with no title of "Урок два", in a course with target language "en", and `GET .../homework/{homeworkId}` held
- **WHEN** the teacher presses "Edit" on its row and the answer then arrives
- **THEN** while held, the dialog "Edit homework" shows "Loading…", "Save" cannot be used and focus is on "Cancel"
- **AND** then it shows "Title (optional)", "Instruction (optional)" and "Due date (optional)" (a native date input) filled with the stored values, and under "Items" an ordered list in the received order, named "Gap fill, Fill the gaps" and "Voice recording", each with its lesson title in muted text and a muted "Remove" named "Remove item 1: Gap fill, Fill the gaps" and "Remove item 2: Voice recording"
- **AND** focus moves to "Title (optional)", unless the teacher moved it from "Cancel", and the title and instruction fields, the item names and the lesson titles carry `lang="en"`
- **AND** in a second run, where the title, instruction and due date are null, one item title is null and one item has a type the client does not know, the dialog opens normally with those fields empty and both items listed

#### Scenario: web-homework/R5-S2 The homework cannot be loaded, or is gone
- **GIVEN** the `GET` of the homework fails with status 500; in other runs it answers 200 with a malformed body: not an object, no usable id, a `title` or `instruction` neither a string nor null, a `dueDate` neither a real `YYYY-MM-DD` date nor null, an unknown `status`, `items` not a list, or an item that is null, has no usable `itemId`, has a `lessonTitle` or `type` that is not a string or a `title` neither a string nor null; and in a last run it answers 404 `NOT_FOUND` and the list read again no longer holds it
- **WHEN** the teacher presses "Edit", and in every run but the last then presses "Try again"
- **THEN** in every run but the last the dialog shows the alert "The homework could not be loaded." with "Try again" in the place of "Save"; the press reads the homework again, with focus on "Cancel" while it loads and then on "Title (optional)"
- **AND** in the last run the dialog closes, the list is read again, the alert "This homework no longer exists." is shown on the page and focus is on the `h1`

#### Scenario: web-homework/R5-S3 "Save" sends the three fields when one changed
- **GIVEN** the dialog of "Week 1"
- **WHEN** the teacher changes the title to "Неделя 2", clears the instruction to spaces and clears the due date, and presses "Save"
- **THEN** one `PATCH .../homework/{homeworkId}` is sent with `{"title": "Неделя 2", "instruction": null, "dueDate": null}`, and no `DELETE`
- **AND** after the 200 the dialog closes, "Homework saved." is shown as a status, focus is on that row's "Edit", and the list is read again, the rows staying until it answers, with the row then showing "Неделя 2" and no due line
- **AND** in further runs where that list read fails, answers 404, or returns that row locked or without it, focus moves to the `h1`, also after a save with removals (R5-S5): the first shows the load error of R4-S12 below "Homework saved.", the second the not-assigned state of R4-S13
- **AND** in all these, focus moves to the `h1` only when it is still on the target row's control or on `<body>`: in a further run where the teacher moves focus to the "Courses" link of the rail while that list read is held and it returns the row locked, focus stays on "Courses"

#### Scenario: web-homework/R5-S4 Nothing changed closes and sends nothing
- **GIVEN** the dialog of a homework with a null title and two items, with no save yet
- **WHEN** the teacher presses "Save" without any change, and in a second run after typing spaces in the title, pressing "Remove" and then "Undo" on an item
- **THEN** the dialog closes with focus on that row's "Edit", no `PATCH` and no `DELETE` is sent, and no status is shown

#### Scenario: web-homework/R5-S5 "Remove" marks an item and "Save" removes it
- **GIVEN** the dialog of a homework with three items, the first `DELETE` held
- **WHEN** the teacher presses "Remove" on the first and third items, and then "Save"
- **THEN** each press sends nothing: the item shows "Will be removed when you save.", which a polite status announces, its button reads "Undo", named "Undo removal of item 1: {name}", and keeps focus
- **AND** on "Save" no `PATCH` is sent; `DELETE .../homework/{homeworkId}/items/{itemId}` is sent for the first item, and for the third only after the 200 of the first
- **AND** after both the dialog closes, "Homework saved." is shown, focus is on the row's "Edit" and the row reads "1 item"

#### Scenario: web-homework/R5-S6 The fields go before the removals
- **GIVEN** the dialog with the title changed and one item marked, and the `PATCH` held
- **WHEN** the teacher presses "Save"
- **THEN** only the `PATCH` is sent, and the item `DELETE` is sent after its 200

#### Scenario: web-homework/R5-S7 The last remaining item cannot be removed
- **GIVEN** the dialog of a homework with one item, and in a second run with two items
- **WHEN** the dialog is shown, and in the second run the teacher presses "Remove" on the first item and then "Undo"
- **THEN** in the first run "Remove" is natively disabled and under the list stands "A homework keeps at least one item. To remove it, delete the homework.", linked to the button by `aria-describedby`
- **AND** in the second run, once the first item is marked, the second's "Remove" is disabled with that reason, and "Undo" enables it and takes the reason away

#### Scenario: web-homework/R5-S8 Cancel, the close button and Escape discard the edits
- **GIVEN** the dialog with a changed title and one item marked
- **WHEN** the teacher presses "Cancel", in a second run the close button and in a third Escape, and opens the dialog again
- **THEN** no question is asked, no `PATCH` or `DELETE` is sent and focus returns to that row's "Edit"
- **AND** the reopened dialog reads the homework again and shows the stored values with nothing marked

#### Scenario: web-homework/R5-S9 A reload with unsaved edits warns
- **GIVEN** the dialog open, in one run with a changed field, in a second with an item marked, in a third unchanged and in a fourth closed after a change
- **WHEN** the teacher reloads the page or closes the tab
- **THEN** the browser asks before leaving in the first two runs and not in the other two

#### Scenario: web-homework/R5-S10 While saving, the dialog is locked
- **GIVEN** the dialog with changes and the request held
- **WHEN** the teacher presses "Save" twice, presses Escape and tries the close button
- **THEN** the button reads "Saving…" with `aria-busy="true"` and keeps its width, the fields, "Remove", "Cancel" and the close button are disabled, the dialog stays open and one request has been sent

#### Scenario: web-homework/R5-S11 Leaving the page stops the requests
- **GIVEN** two items marked and the first `DELETE` held, and in a second run the `PATCH` held with an item marked
- **WHEN** the teacher leaves the page with the browser's Back and the held request then answers
- **THEN** no further request of the save is sent, and no dialog, status or alert appears on the page the teacher is on

#### Scenario: web-homework/R5-S12 Field errors stand under their fields
- **GIVEN** the dialog with the title changed and an item marked, and the `PATCH` answering 400 with `TOO_LONG` for `title` and `instruction`
- **WHEN** the teacher presses "Save"
- **THEN** each field shows its field error, linked by `aria-describedby` with `aria-invalid="true"`, focus is on "Title (optional)", the typed text and the mark are kept and no `DELETE` is sent

#### Scenario: web-homework/R5-S13 A date that is not complete is not sent
- **GIVEN** the dialog with the due date half typed over a stored one, in a second run holding a year of five digits, and in a third half typed over an empty stored date with nothing else changed
- **WHEN** the teacher presses "Save"
- **THEN** "Enter the full date or clear the field." is shown under "Due date (optional)", focus is on that field, nothing is sent and the dialog stays open

#### Scenario: web-homework/R5-S14 The homework became locked
- **GIVEN** the dialog of a homework the student has since sent: in one run a field is changed and the `PATCH` answers 409 `HOMEWORK_LOCKED`; in a second three items are marked, the first `DELETE` answers 200 and the second 409 `HOMEWORK_LOCKED`; and in other runs a row still listed "New" is of a homework whose `GET` answers 200 with the status "on review", "returned" or "completed"
- **WHEN** the teacher presses "Save", and in the other runs "Edit"
- **THEN** no further request of the save is sent, the dialog closes, the list is read again, the alert "This homework can no longer be changed." is shown and focus is on the `h1`
- **AND** the row then shows the new status with no "Edit" or "Delete", and in the second run one item fewer
- **AND** in the other runs no field or item is shown: the dialog closes with the same list read, alert and focus, and no write is sent

#### Scenario: web-homework/R5-S15 The homework no longer exists
- **GIVEN** the dialog, with the `PATCH` answering 404 `NOT_FOUND`, and in a second run the item `DELETE` answering 404; in both the `GET` of the homework then answers 404; in a third run the list read answers 404 too; and in later runs the `GET` after a 404 gets no response, answers 502 or answers 403 `FORBIDDEN`
- **WHEN** the teacher presses "Save"
- **THEN** in the first two runs the dialog closes, the list is read again, the alert "This homework no longer exists." is shown and focus is on the `h1`
- **AND** in the third the page shows the not-assigned state of R4-S13 with focus on the `h1`
- **AND** in a fourth run, where after the `PATCH` 404 the `GET` answers 200 with every item the teacher keeps, the dialog stays with the typed text, shows the client's usual message and focus is on "Save"
- **AND** in a further run where that `GET` answers 200 without an item the teacher keeps, nothing more is sent and the dialog stays with the typed text, showing the items as read with none marked, the alert "An item is no longer in this homework. The items have been updated." and focus on "Save"
- **AND** when the `GET` gets no response or answers 502 the dialog stays with the typed text and marks and the no-answer alert of R5-S16, and when it answers 403 with the client's usual message; focus is on "Save"

#### Scenario: web-homework/R5-S16 A retry after a removal with no answer
- **GIVEN** the title changed and two items marked; the `PATCH` answers 200 and the first `DELETE` gets no response although the backend removed the item
- **WHEN** the teacher presses "Save", then "Save" again when the backend answers
- **THEN** after the first press no second `DELETE` is sent, the dialog stays with both marks and the alert "No answer came from the server. Your changes may have been saved. Saving again is safe.", with focus on "Save"
- **AND** the second press sends the `PATCH` with the shown values; its 200 lacks the first item, which leaves the dialog as removed, the second `DELETE` is sent, and after its 200 the dialog closes with "Homework saved."
- **AND** in a second run, where "Undo" is pressed on the first item before the second press, the `PATCH` is sent and its 200 lacks that item: no `DELETE` is sent, the dialog stays open showing the items as read, without the first and with none marked, with the alert "An item is no longer in this homework. The items have been updated." and focus on "Save"
- **AND** in a further such run on a homework of two items, where only the first was marked at the first press, and before the second press the teacher presses "Undo" on it and "Remove" on the other: no `DELETE` is sent, the other item stays, unmarked, with "Remove" disabled as in R5-S7, and the dialog stays open with that alert and focus on "Save"
- **AND** in a third run, with no save left unanswered, a `DELETE` answers 404 and the `GET` answers 200 without that item: it leaves the dialog as removed and the save goes on
- **AND** in a fourth such run, with A, B and C, where A and B are marked and A and C were removed elsewhere, the `DELETE` of A answers 404 and the `GET` returns only B: no further `DELETE` is sent, the dialog stays open showing B unmarked, with the alert "An item is no longer in this homework. The items have been updated." and focus on "Save"
- **AND** in a fifth such run, with A, B and C and A marked, the `DELETE` of A answers 404 and the `GET` returns A and B without C: nothing more is sent, the dialog shows A and B with none marked, the alert "An item is no longer in this homework. The items have been updated." and focus on "Save"
- **AND** when that `GET` holds A and every item the teacher keeps, the dialog shows the client's usual message instead, with focus on "Save"

#### Scenario: web-homework/R5-S17 A partial failure during the removals
- **GIVEN** a homework of four items with three marked; the first `DELETE` answers 200 and the second 403 `CSRF_INVALID`, in a second run the second answers 500, and in a third the first answers 403
- **WHEN** the teacher presses "Save"
- **THEN** no further `DELETE` is sent, the dialog stays open and focus is on "Save"; in the first two runs the first item has left the dialog and the other two stay marked
- **AND** the first run's alert reads "Removed 1 of 3 items. The others are still in the homework. Save again to remove them.", the second's "No answer came from the server. Your changes may have been saved. Saving again is safe.", and the third's is the client's usual message for that answer, with all three marked
- **AND** pressing "Save" again sends `DELETE` for the items still marked, in order, in the second run after a `PATCH`, its outcome being unknown
- **AND** closing the dialog instead, after anything was saved or a save got no answer, reads the list again, with focus on that row's "Edit", or on the `h1` as in R5-S3

#### Scenario: web-homework/R5-S18 No answer to the change of the fields
- **GIVEN** the title changed and an item marked, and the `PATCH` getting no response, in a second run answering 502
- **WHEN** the teacher presses "Save", and then presses it again when the backend answers
- **THEN** after the first press no `DELETE` is sent, the dialog stays with the typed text and the mark, the alert of R5-S16 is shown and focus is on "Save"
- **AND** the second press sends the `PATCH` again and then the `DELETE`
- **AND** in further runs where the old title is typed back and "Undo" pressed before the second press, the `PATCH` is still sent, with the stored values, no `DELETE` follows and the dialog closes with "Homework saved."
- **AND** in further runs where the teacher presses "Cancel" instead, the list is read again, with focus on that row's "Edit", or on the `h1` as in R5-S3

#### Scenario: web-homework/R5-S19 A removal that answers 204
- **GIVEN** a homework of two items, one marked, whose other item was deleted elsewhere, so the `DELETE` answers 204
- **WHEN** the teacher presses "Save"
- **THEN** the dialog closes, the homework's row is gone, "Homework deleted." is shown, the list is read again and focus moves as R5-S21 says

#### Scenario: web-homework/R5-S20 "Delete" asks first
- **GIVEN** the `new` homework "Week 1"
- **WHEN** the teacher presses "Delete", then "Keep homework"; and in other runs Escape and the close button
- **THEN** a dialog "Delete Week 1?" opens, described by its body "The student no longer sees this homework. Their answers are kept.", with "Keep homework" (focused first) before the danger button "Delete homework"
- **AND** each way of closing sends nothing and returns focus to that row's "Delete"

#### Scenario: web-homework/R5-S21 A confirmed delete removes the row
- **GIVEN** three `new` homework and one `on review` between the second and third, and `DELETE .../homework/{homeworkId}` answering 204: for the second in one run, for the third (the last row) in a second, and for the only homework in a third
- **WHEN** the teacher presses "Delete" and then "Delete homework"
- **THEN** one `DELETE` is sent, the dialog closes, the row is gone, "Homework deleted." is shown as a status and the list is read again
- **AND** focus is on "Edit" of the next row that has buttons (the first run, past the locked row), else of the previous one (the second), else on the `h1`, the page showing the empty text of R4-S11 (the third)
- **AND** in further runs where that list read fails, answers 404, or returns the focused row locked or without it, focus moves to the `h1`, on the condition of R5-S3

#### Scenario: web-homework/R5-S22 While deleting, the dialog is locked
- **GIVEN** the delete dialog and the `DELETE` held
- **WHEN** the teacher presses "Delete homework" twice and presses Escape; and in a second run leaves the page with the browser's Back before the answer
- **THEN** the button reads "Deleting…" with `aria-busy="true"` and keeps its width, both buttons and the close button are disabled, the dialog stays open and one request has been sent
- **AND** in the second run no status or alert appears on the page the teacher is on

#### Scenario: web-homework/R5-S23 A delete refused because the homework is locked or gone
- **GIVEN** the delete dialog, with the `DELETE` answering 409 `HOMEWORK_LOCKED` in one run and 404 `NOT_FOUND` in a second
- **WHEN** the teacher presses "Delete homework"
- **THEN** in the first run the dialog closes, the list is read again, the alert "This homework can no longer be changed." is shown and focus is on the `h1`
- **AND** in the second the outcome is that of a successful delete (R5-S21), with no error

#### Scenario: web-homework/R5-S24 A delete with no answer or another failure
- **GIVEN** the delete dialog, with the `DELETE` getting no response, in a second run answering 500 and in a third 403 `CSRF_INVALID`
- **WHEN** the teacher presses "Delete homework", and then presses it again when it answers 404
- **THEN** after the first press the dialog stays open with the client's usual message for that answer as an alert under the buttons, focus is on "Delete homework" and the row is still listed
- **AND** the second press closes it as a successful delete
- **AND** in further runs where "Keep homework" is pressed instead of the second press, after no response or a 500 the list is read again, with focus on that row's "Delete", or on the `h1` when that read fails, answers 404 or returns the row locked or without it, on the condition of R5-S3; after the 403 no list is read

#### Scenario: web-homework/R5-S25 The session ends in a dialog
- **GIVEN** in separate runs the `GET` of the homework, the `PATCH`, an item `DELETE` and the homework `DELETE` answering 401
- **WHEN** the teacher reaches that request
- **THEN** each runs the session-ended flow of web-auth R6, and no further request of the save is sent

#### Scenario: web-homework/R5-S26 The page shows one message at a time, above the table
- **GIVEN** the list with three `new` homework
- **WHEN** the teacher saves a change to the first, deletes the second, deletes the third, then presses "Edit" on the first, changes it and presses "Save", which answers 409 `HOMEWORK_LOCKED`; and in a second run the list read after a successful save fails
- **THEN** each status or alert stands in one place above the table, and a status line and an alert are never shown together
- **AND** pressing "Edit" or "Delete" clears the message, so the second "Homework deleted." is announced again
- **AND** in the second run "Homework saved." stands above the load error

### Requirement: R6 The teacher's homework list in Russian, on phones and by keyboard
With the UI language `ru` the link, the list, both dialogs and their messages SHALL read in Russian as `design-code.md` "Copy and languages" requires. The list and dialogs SHALL fit 360 and 320 CSS px with long text wrapped, never truncated, and work at 200% zoom. Every control SHALL be native, reachable by keyboard in a meaningful order, with focus visible and never left on `<body>`.

#### Scenario: web-homework/R6-S1 The list reads in Russian
- **GIVEN** the UI language `ru`, today is 2026-03-21, the student «Анна Иванова», and homework of all four statuses: a `new` one due "2026-03-20" with 1 item, an untitled one created on 2026-12-03 with 2 items, one with 5 and one titled "Week 1" with 21
- **WHEN** the teacher opens the page from the link «Задания», and in other runs sees loading, the empty list, the load error and the not-assigned state
- **THEN** the `h1` reads «Задания ученика: Анна Иванова» (without the name «Задания»), the back link «Назад: Анна Иванова» («Назад: Уроки»), the table is named «Задания ученика» with the columns «Задание», «Статус», «Элементы», «Действия»
- **AND** the statuses read «Новое», «На проверке», «Возвращено», «Выполнено»; the counts «1 элемент», «2 элемента», «5 элементов», «21 элемент»; the overdue line «Просрочено. Срок: 20 марта 2026 г.»; the untitled one «Задание от 3 декабря 2026 г.»; the buttons «Изменить» and «Удалить», named «Изменить: {title}» and «Удалить: {title}»; the locked line «Изменить или удалить можно только новое задание.»
- **AND** the other states read «Загрузка…», «У этого ученика пока нет заданий по этому курсу. Чтобы задать, откройте урок курса, нажмите «Выбрать», отметьте элементы и нажмите «Добавить в домашнее задание».» with «К курсу», «Не удалось загрузить список заданий.» with «Повторить попытку», and «Ученик больше не прикреплён к этому курсу.»
- **AND** "Week 1" is shown unchanged and no UI text is English

#### Scenario: web-homework/R6-S2 The dialogs and messages read in Russian
- **GIVEN** the UI language `ru` and a `new` homework "Week 1"
- **WHEN** the teacher uses both dialogs: marks and unmarks an item, saves, deletes, and in other runs meets the load failure, the last item, a half typed date, a partial failure, no answer, an item gone meanwhile, a locked homework and a gone homework
- **THEN** the edit dialog reads «Изменить задание», «Название (необязательно)», «Инструкция (необязательно)», «Срок сдачи (необязательно)», «Элементы», «Убрать» (named «Убрать элемент 1: {name}»), «Вернуть» (named «Вернуть элемент 1: {name}»), «Будет убран после сохранения.», «Отмена», «Сохранить», busy «Сохранение…», and on success «Задание сохранено.»
- **AND** its other messages read «Не удалось загрузить задание.», «В задании должен остаться хотя бы один элемент. Чтобы убрать его, удалите задание.», «Введите дату полностью или очистите поле.», «Убрано элементов: 1 из 2. Остальные ещё в задании. Сохраните ещё раз, чтобы убрать их.», «Сервер не ответил. Возможно, изменения уже сохранены. Сохранить ещё раз безопасно.», «Одного из элементов больше нет в задании. Элементы обновлены.», «Это задание уже нельзя изменить.» and «Этого задания больше нет.»
- **AND** the delete dialog reads «Удалить: Week 1?», «Ученик больше не будет видеть это задание. Его ответы сохранятся.», «Оставить задание», «Удалить задание», busy «Удаление…», then «Задание удалено.»

#### Scenario: web-homework/R6-S3 Long text fits a phone screen and 200% zoom
- **GIVEN** a student name, a homework title, an item title and a lesson title of 60 Cyrillic letters without spaces, a locked homework and 12 items, in `en` and `ru`, at 360 and 320 CSS px and in a further run at 200% browser zoom
- **WHEN** the teacher looks at the list, opens both dialogs and scrolls the edit dialog to its end
- **THEN** the page and the dialogs have no horizontal scroll, nothing is truncated or clipped, the text wraps, and each narrow row shows title and status, then due line and item count, then its actions on their own line
- **AND** the dialogs' buttons stand in a column with "Cancel" or "Keep homework" first, the edit dialog scrolls inside, and the last row is not hidden by the tab bar

#### Scenario: web-homework/R6-S4 The list works by keyboard
- **GIVEN** the list with two `new` rows and a locked one, at 64rem and wider and in a second run below 64rem
- **WHEN** the teacher tabs from the top, presses Enter or Space on "Edit" and "Delete", and presses Enter on a title link
- **THEN** the order is the rail, the back link and then, per row, the title link and, on a `new` row, "Edit" and "Delete"; below 64rem the back button, the rows, then the tab bar; the locked row's only stop is its title link
- **AND** each stop shows the `:focus-visible` outline, both keys open the dialog, and Enter on a title link opens that homework's page (R7)

#### Scenario: web-homework/R6-S5 The dialogs work by keyboard
- **GIVEN** the edit dialog of a homework with two items, and in a second run the delete dialog
- **WHEN** the teacher uses only the keyboard: tabs through, marks an item, saves; and in the second run confirms the delete
- **THEN** the edit order is the close button, title, instruction, due date (with the browser's own stops inside it), each item's "Remove" or "Undo", "Cancel", "Save"; the delete order is the close button, "Keep homework", "Delete homework"
- **AND** focus does not leave the open dialog by Tab and ends on the targets of R5-S5 and R5-S21, never on `<body>`
