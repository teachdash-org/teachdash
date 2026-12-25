## ADDED Requirements

### Requirement: R7 The teacher sets and takes back a verdict
The results page SHALL give an answered item whose `result` is `unchecked` or whose `checkedAt` is not null the actions "Mark correct" and "Mark not correct", and, only with a `checkedAt`, "Take back verdict". They SHALL write the verdict of `answers` R10 and then show what the server reads back. A re-read that changes an answer, or removes one whose row had focus or a draft, SHALL say so. Focus moves only if the teacher has not moved it or a re-read removes the focused element.

#### Scenario: web-course-students/R7-S1 Which rows have the verdict buttons
- **GIVEN** (Vitest) entries: a `free-text` and a `video` item with `result` `unchecked`; a `photo-answer` item with `result` `correct` and a `checkedAt`; a gap-fill item `correct` and another `wrong`, both with `checkedAt` null; and, with a stub registry, an `unchecked` item whose `AnswerResult` throws
- **WHEN** the results page is shown
- **THEN** the `free-text`, `video` and throwing items have the secondary buttons "Mark correct" and "Mark not correct", named "Mark correct: " and "Mark not correct: " plus the item's heading, and no "Take back verdict"; the `photo-answer` item has both and the muted "Take back verdict" ("Take back verdict: " plus its heading); the two gap-fill items have none of the three
- **AND** the buttons stand after the answer and before the comment block, no result line has a date line, and the text "Checked by your teacher" is nowhere

#### Scenario: web-course-students/R7-S2 Marking an answer, while pending and after
- **GIVEN** (Vitest) two `unchecked` items "Your room" and "Your day", the first with `submittedAt` "2026-12-02T10:00:00.1234567Z", a held `PUT` and a held re-read
- **WHEN** the teacher presses "Mark correct" of "Your room", presses it and "Mark not correct" again, and the `PUT` then answers 204
- **THEN** one `PUT` `/api/teacher/courses/c1/students/s1/lessons/l1/items/{itemId}/answer/verdict` is sent with the body exactly `{"result": "correct", "submittedAt": "2026-12-02T10:00:00.1234567Z"}`; while it is pending the two buttons and "Add comment" of that row keep their words, have `aria-disabled="true"` and no native `disabled`, the pressed button keeps focus, and a `role="status"` line in the row reads "Saving…"
- **AND** the buttons of "Your day" are not `aria-disabled` and a press there sends its own request
- **AND** after the 204 the answers and the list to check are requested again, and the row stays pending until that re-read ends; then the result line reads "Correct", "Take back verdict" appears, the status reads "Saved.", focus is still on "Mark correct", and no "Loading…" was shown

#### Scenario: web-course-students/R7-S3 A verdict is changed and repeated
- **GIVEN** (Vitest) an item with `result` `correct` and a `checkedAt`
- **WHEN** the teacher presses "Mark correct", waits for the re-read, and presses "Mark not correct"
- **THEN** a `PUT` with `result` `correct` is sent for the first press and a `PUT` with `result` `wrong` for the second, each with the `submittedAt` of the latest read
- **AND** no dialog is shown, and after the second re-read the result line reads "Not correct"

#### Scenario: web-course-students/R7-S4 Taking a verdict back
- **GIVEN** (Vitest) two items with a `checkedAt`, a held `DELETE`, and a second run in which the teacher moves focus to the back link while it is held
- **WHEN** the teacher presses "Take back verdict" and the `DELETE` answers 204 with the re-read giving `unchecked` and `checkedAt` null
- **THEN** the request is `DELETE .../items/{itemId}/answer/verdict` with no body, sent with no dialog; the row shows "Waiting for the teacher", no "Take back verdict" and "Saved."
- **AND** focus is on "Mark correct" of that row in the first run, never on `<body>`, and stays on the back link in the second

#### Scenario: web-course-students/R7-S5 Overlapping re-reads never show an old answer
- **GIVEN** (Vitest) two `unchecked` items A and B, and the re-reads held
- **WHEN** the teacher marks A, its `PUT` answers 204, then marks B, its `PUT` answers 204, and the second re-read answers (both checked) before the first one (only A checked); in a second run the first one answers before the second
- **THEN** both rows stay pending until the newer re-read answers, then both show their verdicts and "Saved."
- **AND** in the first run the late older answer changes nothing: B still reads its verdict
- **AND** in the second run, after the older answer alone, both rows are still pending and B reads "Waiting for the teacher"

#### Scenario: web-course-students/R7-S6 The student sent a new answer
- **GIVEN** (Vitest) an `unchecked` item, a `PUT` answered 409 `ANSWER_CHANGED`, and a re-read giving a new answer and `submittedAt` "2026-12-03T09:00:00Z"
- **WHEN** the teacher presses "Mark correct", and after the re-read presses it again
- **THEN** an alert in that row reads "The student sent a new answer", the answers and the list are read again, the new answer is shown, focus stays on "Mark correct", and no `PUT` is sent without a press
- **AND** the second press sends `submittedAt` "2026-12-03T09:00:00Z" and removes the alert

#### Scenario: web-course-students/R7-S7 The new answer cannot be read
- **GIVEN** (Vitest) the `PUT` answers 409 `ANSWER_CHANGED` and the re-read answers 500, then 200; in a second run it answers 500, 500 (held), then 200; in a third the `PUT` answers 404 and the re-read 500, then 200 with the item
- **WHEN** the teacher presses "Mark correct" and then "Try again" in the row
- **THEN** first the row shows "The student sent a new answer", "The answers could not be reloaded." and "Try again", and the rows stay
- **AND** "Try again" is named "Try again: " plus the heading and sends only reads; after it the new answer is shown, the reload message and button are gone, the new-answer alert stays, and focus is on the row's `h2`
- **AND** in the second run, while the retry is held the button is `aria-disabled`, keeps focus and a second press sends nothing; after its 500 the message, the button and focus stay
- **AND** the third shows "The answers could not be reloaded." with "Try again" and nowhere the word "saved"; after the successful retry the row shows the generic error of R7-S8

#### Scenario: web-course-students/R7-S8 The answer is not found
- **GIVEN** (Vitest) a `PUT` answered 404, and a re-read that in one run answers 404, in a second run lacks that item, in a third still holds it, and in a fourth lacks it while held, the teacher having moved focus to the back link
- **WHEN** the teacher presses "Mark correct"
- **THEN** the first run shows the not-found state of R5-S7 with focus on the `h1`
- **AND** the second shows the page alert "This answer no longer exists. The list has been updated.", the other rows, no row for that item, and focus on the `h1`
- **AND** the third shows "Something went wrong. Please try again." as an alert in the row and no page alert
- **AND** the fourth shows what the second shows, with focus still on the back link

#### Scenario: web-course-students/R7-S9 Saved, but the answers cannot be reloaded
- **GIVEN** (Vitest) an open comment editor with typed text on item B, and on item A a `PUT` of a verdict answered 204 followed by a re-read answered 500, then 200
- **WHEN** the teacher marks A and then presses "Try again" in A's row
- **THEN** first A's row is no longer pending, "Saving…" is gone and an alert reads "Your change is saved, but the answers could not be reloaded." with "Try again"; every row is still shown, B's text is kept, and no "Loading…" is shown
- **AND** "Try again" sends no `PUT` or `DELETE`, the new verdict is then shown, the alert is gone and focus is on "Mark correct" of A

#### Scenario: web-course-students/R7-S10 A refused or failed verdict
- **GIVEN** (Vitest) runs in which the `PUT` or `DELETE` of a verdict answers 409 `ANSWER_AUTO_CHECKED`, 413, 500 or fails in the network
- **WHEN** the teacher presses the verdict button
- **THEN** in every run an alert in that row reads "Something went wrong. Please try again.", the result line is unchanged, no re-read is sent, the row's buttons are usable again and focus stays on the pressed one
- **AND** the next press removes the alert

#### Scenario: web-course-students/R7-S11 The session ends during a review action
- **GIVEN** (Vitest) runs in which a 401 answers the verdict `PUT`, the verdict `DELETE`, the comment `PUT`, the comment `DELETE` or the re-read after a 204
- **WHEN** the teacher makes that action
- **THEN** in every run the session-ended flow of web-auth R6 runs, the login page is shown and no row error appears

#### Scenario: web-course-students/R7-S12 Review of voice, photo and written answers, end to end
- **GIVEN** (Playwright against the real backend, on `desktop-chromium`) a student who sent a voice recording, a photo answer and a written answer
- **WHEN** the teacher opens the results page, marks the recording correct, the photo not correct and the text correct, takes the last verdict back, and the student then opens the lesson
- **THEN** the teacher has the player, the thumbnails and the text of each answer, and every file request is a `GET /api/media/{id}` answered to the teacher's session
- **AND** after a reload the teacher sees the same verdicts, and the student sees "Correct" and "Not correct" with "Checked by your teacher" and "Waiting for the teacher" for the third

#### Scenario: web-course-students/R7-S13 A re-read brings another answer or drops one
- **GIVEN** (Vitest) `unchecked` items A and B and a checked item C, with no editor open
- **WHEN** in turn: the re-read after a mark of A gives B a new `submittedAt`; the take back of C answers 204 and its re-read gives C a new `submittedAt` and `checkedAt` null; the re-read after a mark of A lacks B while focus is in B's row, and in a last run while focus is elsewhere
- **THEN** B shows its new answer under an alert "The student sent a new answer", focus does not move, and B's next press sends the new `submittedAt` and removes the alert
- **AND** C's row shows that alert instead of "Saved.", and focus is on "Mark correct" of C
- **AND** with focus in B's row the page alert of R7-S8 is shown and focus is on the `h1`; in the last run B goes with no alert and no focus move

### Requirement: R8 The teacher comments on an answer
Every answered item of the results page SHALL show its saved comment and let the teacher add, edit and remove it in the row as plain text (`answers` R12), sending the text as typed and the entry's `submittedAt` unchanged. Unsaved text SHALL survive a re-read, and leaving inside the app or closing the tab SHALL ask first. Saving and failure show in the row. After a request, focus moves only if the teacher has not moved it or a re-read removes the focused element.

#### Scenario: web-course-students/R8-S1 Adding a comment opens an editor in the row
- **GIVEN** (Vitest) an auto-checked gap-fill item and an `unchecked` item, neither with a comment
- **WHEN** the teacher presses "Add comment" on the first and then on the second
- **THEN** each row has had the quiet button "Add comment" named "Add comment: " plus the heading, and now shows in its place a field "Comment" with no `maxlength`, the counter "0 of 2,000", "Save" (enabled with the field empty) and "Cancel"; both editors stay open
- **AND** the accessible names of each field and its buttons are "Comment: ", "Save: " and "Cancel: " plus that row's heading, as in every later scenario
- **AND** focus is in the field of the row just pressed, and typing sends no request

#### Scenario: web-course-students/R8-S2 A saved comment
- **GIVEN** (Vitest) an entry with a two-line `comment`, its second line `**a** <b>b</b> https://example.com`, and `commentedAt` "2026-12-05T10:00:00Z", and another with a `comment` and a `commentedAt` that is not a date
- **WHEN** the results page is shown
- **THEN** the first shows the label "Comment from December 5, 2026", the text with its line break as typed, and the muted buttons "Edit comment" and "Remove comment" named with the heading; the second shows the label "Comment"
- **AND** neither shows "Comment from your teacher" or "Add comment"
- **AND** the second line is shown literally as plain text: no bold, no element made of it and no link

#### Scenario: web-course-students/R8-S3 Saving a comment
- **GIVEN** (Vitest) a saved comment, `submittedAt` "2026-12-02T10:00:00.1234567Z", a held `PUT`, in a second run text typed into the field while it is held, and in a third the teacher moving focus to another row's button while it is held
- **WHEN** the teacher presses "Edit comment", changes the text to two lines with a leading space, and presses "Save" twice
- **THEN** one `PUT .../items/{itemId}/answer/comment` is sent with the body exactly `{"text": <the field's text, unchanged>, "submittedAt": "2026-12-02T10:00:00.1234567Z"}`; while pending "Save" and "Cancel" keep their words and are `aria-disabled` and not natively disabled, "Save" keeps focus, the row's verdict buttons are `aria-disabled`, the status reads "Saving…", and another row is usable
- **AND** after the 204 and the re-read the editor is replaced by the new comment, the status reads "Saved." and focus is on "Edit comment"; in the second run the editor stays open with the later text; in the third the new comment is shown and focus stays on the other row's button

#### Scenario: web-course-students/R8-S4 The backend refuses the text
- **GIVEN** (Vitest) an open editor and a `PUT` answered 400 `VALIDATION_FAILED` at the field `text` with `REQUIRED`, `TOO_LONG` and `INVALID_FORMAT` in turn
- **WHEN** the teacher presses "Save" with a blank text, with 2001 UTF-16 units (an emoji counts two) and with a refused character
- **THEN** each text is sent as typed, and under the field stands "Fill this in.", "Use at most 2,000 characters." or "This value is not valid. Check it."; the field is `aria-invalid="true"`, described by the message, and has focus
- **AND** the text is kept, the counter shows its length ("2,001 of 2,000" in the second run), and nothing is read again

#### Scenario: web-course-students/R8-S5 A comment on a replaced answer keeps the draft
- **GIVEN** (Vitest) an open editor with typed text, a `PUT` answered 409 `ANSWER_CHANGED`, and a re-read giving a new answer, `comment` null and a new `submittedAt`
- **WHEN** the teacher presses "Save", and after the re-read presses it again
- **THEN** an alert in the row reads "The student sent a new answer", the editor stays with the same text, focus stays on "Save", and nothing is sent without a press
- **AND** the second `PUT` carries the new `submittedAt` and the same text

#### Scenario: web-course-students/R8-S6 A draft survives another row's re-read
- **GIVEN** (Vitest) an open editor with typed text on the second item, and a re-read, after a verdict on the first, that also holds a newly answered item placed before both
- **WHEN** the teacher marks the first item
- **THEN** after the re-read the editor of the same item is still open with the same text, under its own heading
- **AND** the new item has no editor

#### Scenario: web-course-students/R8-S7 Removing a comment
- **GIVEN** (Vitest) a saved comment, a held `DELETE`, and a second run in which the teacher moves focus to the back link while it is held
- **WHEN** the teacher presses "Remove comment", closes the dialog with "Keep comment", presses it again and confirms
- **THEN** the dialog is titled "Remove the comment?" with "The student will no longer see it." and focus on "Keep comment", before the danger "Remove comment"; keeping or Escape sends nothing and returns focus to the row's button
- **AND** confirming closes the dialog at once, sends one `DELETE .../answer/comment` with no body, the status reads "Saving…", and the row's button keeps focus with `aria-disabled="true"`
- **AND** after the 204 and the re-read the comment is gone and the status reads "Saved."; focus is on "Add comment" in the first run and stays on the back link in the second

#### Scenario: web-course-students/R8-S8 A failed removal shows in the row
- **GIVEN** (Vitest) a saved comment and a `DELETE` answered 500
- **WHEN** the teacher confirms the removal
- **THEN** no dialog is open, an alert in the row reads "Something went wrong. Please try again.", the comment stays and focus is on "Remove comment"

#### Scenario: web-course-students/R8-S9 Cancelling the editor
- **GIVEN** (Vitest) an editor opened by "Add comment", and one opened by "Edit comment"
- **WHEN** the teacher presses "Cancel" with the text unchanged, and in other runs after changing it, choosing "Keep editing" first and "Discard changes" then
- **THEN** unchanged text (also text changed back to the saved one) closes the editor at once with focus on the button that opened it
- **AND** changed text asks "Discard changes?" with "The unsaved comment will be lost.": "Keep editing" keeps the text and returns focus to "Cancel"; "Discard changes" closes the editor and focuses the button that opened it; no request is sent

#### Scenario: web-course-students/R8-S10 Leaving with unsaved text
- **GIVEN** (Vitest) an open editor with changed text on the results page, at 64rem and wider and in a second run below it
- **WHEN** the teacher presses the back link (below 64rem the title bar's back button), a "To check" link of another lesson, a rail or tab bar link, "Log out" in the Profile menu, and reloads or closes the tab
- **THEN** each in-app control asks "Discard changes?" with "The unsaved comment will be lost." and leaves only after "Discard changes"; "Keep editing" keeps the page and the text and returns focus to the control
- **AND** the reload or tab close is met by the browser's prompt (`beforeunload` is prevented)
- **AND** a "To check" link of the same lesson and a modified click ask nothing, and with no changed text nothing asks

#### Scenario: web-course-students/R8-S11 A comment that cannot be saved or reloaded
- **GIVEN** (Vitest) an open editor with typed text, and in turn: the `PUT` answers 500; answers 404 with a re-read lacking the item; answers 204 with a re-read answering 500 and then 200; answers 404 with a re-read answering 500; answers 404 with a re-read answering 404
- **WHEN** the teacher presses "Save" and, in the third run, "Try again"
- **THEN** the first run keeps the editor and text under an alert "Something went wrong. Please try again."
- **AND** the second shows the page alert of R7-S8, no row and no prompt on leaving
- **AND** the third shows "Your change is saved, but the answers could not be reloaded." with the editor and text still there and leaving unasked; "Try again" only reads, then the saved comment replaces the editor and focus is on "Edit comment"
- **AND** the fourth shows "The answers could not be reloaded." with "Try again", not the word "saved", the editor and text stay and leaving asks
- **AND** the fifth shows the not-found state of R5-S7, and leaving it asks nothing and no `beforeunload` is prevented

#### Scenario: web-course-students/R8-S12 A comment from teacher to student
- **GIVEN** (Playwright against the real backend) a student's answered gap-fill item, UI language `en`
- **WHEN** the teacher adds a two-line comment, edits it, and later removes it, the student opening the lesson after each step
- **THEN** the student sees the added and then the edited text under "Comment from your teacher", and no comment after the removal
- **AND** the teacher's page shows the same text after a reload

#### Scenario: web-course-students/R8-S13 A re-read under an open editor or a removed comment
- **GIVEN** (Vitest) an open editor with changed text on item B, focus on a verdict button of item A, and a saved comment on item C
- **WHEN** in turn: the re-read after a mark of A gives B a new `submittedAt` and `comment` null, and B is then saved; the `DELETE` of C's comment answers 204 and its re-read gives C a new `submittedAt` and `comment` null; the re-read after a mark of A lacks B, and in a last run lacks B while focus is in B's field
- **THEN** B shows "The student sent a new answer" with the editor and text kept and focus not moved, and its `PUT` carries the new `submittedAt`
- **AND** C's row shows that alert instead of "Saved.", and focus is on "Add comment" of C
- **AND** when B is removed the page alert of R7-S8 is shown, its draft is forgotten and leaving asks nothing; focus stays on A's button, and in the last run goes to the `h1`

### Requirement: R9 The list of answers to check
The results page, once shown, SHALL hold above the items a section "To check" listing this student's answers in this course that wait for a check (`GET /api/teacher/courses/{courseId}/students/{studentId}/answers/unchecked`), oldest first, each a link to that answered item on the results page of its lesson. A list change after a row's action SHALL NOT move that row on screen, as far as the page can scroll.

#### Scenario: web-course-students/R9-S1 Answers of two lessons
- **GIVEN** (Playwright against the real backend) a student with unchecked answers in the lessons "Greetings" and "Food" of the course, one of them then closed, one item without a title, and an unchecked answer in another course
- **WHEN** the teacher opens the results page of "Greetings"
- **THEN** an `h2` "To check" stands between the `h1` and the first item, with "Answers to check in this course: 3" and one entry per answer of this course, oldest first
- **AND** each entry has a link with the item's title (else the type's catalogue name), named "{item}: {lesson}", then the lesson title and "Sent " with the long date; its `href` is `/teacher/courses/c1/students/s1/lessons/{lessonId}#answer-{itemId}`

#### Scenario: web-course-students/R9-S2 The cap of 200
- **GIVEN** (Vitest) a list of 199 entries, and in a second run of 200
- **WHEN** the results page is shown
- **THEN** the count line reads "Answers to check in this course: 199" and, in the second, "Answers to check in this course: 200 or more. The oldest 200 are shown."
- **AND** every entry received is listed

#### Scenario: web-course-students/R9-S3 Nothing to check, and no section without results
- **GIVEN** (Vitest) an empty list with answered items, in a second run with no answered item, and runs in which the page is loading (the list held), failed or not found
- **WHEN** the results page is shown
- **THEN** the first two show "To check" with "Nothing to check.", no count line and no list, the second also "No answers yet."
- **AND** the other runs have no "To check" section, and while the list is held the page shows "Loading…" and no items

#### Scenario: web-course-students/R9-S4 The list cannot be loaded
- **GIVEN** (Vitest) the answers answer 200 and the list 500, then in one run 500 again and in another 200
- **WHEN** the teacher presses "Try again" in the section
- **THEN** before the press the section shows an alert "The list to check could not be loaded." with "Try again" and the items are shown
- **AND** the retry requests the list only; while pending the button is `aria-disabled` and keeps focus; a failure keeps the alert and focus; a success shows the entries with focus on the `h2` "To check", unless the teacher moved focus meanwhile

#### Scenario: web-course-students/R9-S5 The list is not found or the session has ended
- **GIVEN** (Vitest) runs in which the list request answers 404, and 401, while the answers answer 200
- **WHEN** the results page loads
- **THEN** the first shows the not-found state of R5-S7 with its one alert and no items
- **AND** the second runs the session-ended flow of web-auth R6

#### Scenario: web-course-students/R9-S6 A link to an item of the same lesson
- **GIVEN** (Playwright against the real backend) the results page with an unchecked answer of this lesson far below the list and typed, unsaved text in another row, and in a Vitest run an entry of this lesson whose item is not on the page
- **WHEN** the teacher activates the entry's link by a plain click or Enter
- **THEN** focus is on that item's `h2`, scrolled into view and clear of the tab bar, the address and the history length are unchanged, no request is sent and nothing asks
- **AND** in the Vitest run nothing happens: focus stays on the link and no error is shown

#### Scenario: web-course-students/R9-S7 A link to an item of another lesson
- **GIVEN** (Playwright against the real backend, the answers of "Food" held by `page.route`) the results page of "Greetings" opened from the link
- **WHEN** the teacher activates the entry of an item of "Food", and in a second run moves focus to the back link while held, and in a third the item is reset before the release
- **THEN** the address is that lesson's results address with the hash, the `h1` reads "Results: Food" with focus, and the back link still names the student (the state holds `lessonTitle`, `studentName`, `userId` only)
- **AND** once shown, focus moves to the item's `h2` scrolled into view; in the second run it stays on the back link, and in the third it stays on the `h1` with no error

#### Scenario: web-course-students/R9-S8 A new tab and a pasted address
- **GIVEN** (Playwright against the real backend; the new tab on the Chromium projects) an entry of another lesson
- **WHEN** the teacher clicks it with Ctrl or Cmd, and in a second run opens its address directly
- **THEN** the click opens a new tab and leaves the first page and its drafts unchanged, without a question
- **AND** on each first load the page scrolls to the item once the answers are shown, the app moves no focus, and the back link reads "Back: Lessons" for the pasted address

#### Scenario: web-course-students/R9-S9 The list follows the review
- **GIVEN** (Playwright against the real backend, on all three projects) two unchecked answers on a page long enough that each row's buttons can stand mid-window with the whole list above it
- **WHEN** the teacher marks one, takes the verdict back, saves a comment on the other, and then marks both
- **THEN** after the mark the entry is gone and the count is 1, after take back it is there again and the count is 2
- **AND** the comment leaves both entries, and after both marks the section reads "Nothing to check."
- **AND** after every verdict press the pressed button (after take back, "Mark correct") is, once "Saved." shows, within 2 CSS px of its place in the window before the press, with no animated scroll

#### Scenario: web-course-students/R9-S10 The list fails or is late on a re-read
- **GIVEN** (Vitest) two `unchecked` items, and after a verdict the answers re-read answering 200 with the list: in one run 500, in a second 404, in a third an older list request (a "Try again" of the section or an earlier re-read) answering after a newer one
- **WHEN** the teacher marks an item
- **THEN** the first run shows the row with its verdict and "Saved.", and in the section, in place of the old list, "The list to check could not be loaded." with "Try again"; focus stays on the pressed button
- **AND** the second shows the not-found state of R5-S7, as does a 404 to the section's "Try again"
- **AND** in the third the older answer changes nothing
- **AND** with focus moved to the marked item's "To check" link while the re-read is held, focus ends on the `h2` "To check", both in the first run and in a further run whose re-read drops that entry
- **AND** in a run where the section already shows that error and focus is moved to its "Try again" while a verdict's re-read is held, the list then answering 200, focus ends on the `h2` "To check"

### Requirement: R10 Answer review in Russian, on phones and by keyboard
With the UI language `ru` the controls, comment, dialogs and list of R7 to R9 SHALL show Russian text that follows `design-code.md` "Copy and languages". They SHALL fit 360 CSS px in both languages, work at 200% zoom and be reachable by keyboard, and no action SHALL leave focus on `<body>`.

#### Scenario: web-course-students/R10-S1 The review reads in Russian
- **GIVEN** (Playwright against the real backend, and `page.route` for the failures) the UI language `ru`, the course «Литература 9 класс» and unchecked and auto-checked answers of «Анна Иванова»
- **WHEN** the teacher marks, takes back, adds, edits and removes a comment, opens both dialogs, and sees the new-answer alert, the gone answer, both reload failures, a blank and a too long text, an empty list and a failed list
- **THEN** the buttons read «Отметить как верный», «Отметить как неверный», «Отменить оценку», «Добавить комментарий», «Изменить комментарий», «Удалить комментарий», «Сохранить», «Отмена», the statuses «Сохранение…» and «Сохранено.», the section «На проверку» with «Ответов на проверку в этом курсе: 2» and «Отправлено: » with the date
- **AND** the field and the row buttons are named «Комментарий: », «Сохранить: », «Отмена: » and «Повторить попытку: » plus the item's heading
- **AND** every other new text is the Russian text of design.md "Copy", and no new text is English

#### Scenario: web-course-students/R10-S2 The review fits a phone
- **GIVEN** (Playwright against the real backend) at 360 CSS px, in `en` and `ru`, item and lesson titles of 60 letters without spaces, a comment with a word of 60 letters and an open editor
- **WHEN** the teacher sees the list, the rows with all three verdict buttons, a saved comment, the editor and both dialogs
- **THEN** there is no horizontal scroll, buttons wrap with a gap between them, titles and comment wrap and are never truncated, and a focused target of a list link is not under the tab bar

#### Scenario: web-course-students/R10-S3 Keyboard order and focus
- **GIVEN** (Playwright against the real backend) the results page with two unchecked answers, one with a comment
- **WHEN** the teacher uses only Tab, Enter, Space and Escape to follow a list link, mark, take back, add, save, edit, cancel and remove
- **THEN** the Tab order is the list links, then per item the answer's own controls, "Mark correct", "Mark not correct", "Take back verdict" when shown, then the comment's controls; each shows the global focus ring
- **AND** after every action focus is where R7 and R8 say and never on `<body>`

#### Scenario: web-course-students/R10-S4 The review works at 200% zoom
- **GIVEN** (Playwright against the real backend) the results page with the list, a saved comment, an open editor and a row alert, at 200% browser zoom
- **WHEN** the teacher uses them
- **THEN** there is no horizontal scroll and no control or text is clipped

## MODIFIED Requirements

### Requirement: R5 The Results link and the results page of one student's lesson

Each row of the student's lessons page (R3) SHALL hold a link "Results" to `/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}`, a page for teachers only that reads that lesson's answers and shows them (R6) below the list to check (R9). The heading and the back link take the lesson title and the student's name from the router state only. The scenarios give the states, access, languages, phones, keyboard and the whole flow.

#### Scenario: web-course-students/R5-S1 Every row has the link "Results" before its button
- **GIVEN** (Playwright against the real backend; a Vitest test of `StudentLessonsPage` with a memory router and a held `PUT` for the router state and the last point) the course "English B1" (id `c1`), the UI language `en`, 64rem and wider and in a second run 360 CSS px, and the student "Anna Smith" (id `s1`) with the lessons "Greetings" (closed, never opened), "At the market" (open) and "Past simple" (closed)
- **WHEN** the teacher opens `/teacher/courses/c1/students/s1`
- **THEN** the actions cell of each of the three rows holds, in the one row of controls and in this order, a link with the word "Results" and the accessible name "Results: Greetings", "Results: At the market" or "Results: Past simple", then the button "Open" or "Close" of R3-S1, and then the button "All students" of R13-S1; closed and never-opened lessons have the link too
- **AND** the link is an `a` element with the address `/teacher/courses/c1/students/s1/lessons/` followed by the lesson's id, has no icon, the muted look (muted text colour, `--control-height` high, the text colour on hover only where the device can hover) and the global focus ring, and both buttons beside it keep their muted look
- **AND** the link carries the router state `{lessonTitle: "Greetings", studentName: "Anna Smith"}` (the lesson's own title and the student's name), the keys `lessonTitle`, `studentName` and `userId` (the signed-in teacher's id, web-client R49) only
- **AND** while the `PUT` or `DELETE` of a row is held, the link is not `aria-disabled` and a press on it still navigates, and the pending row's button keeps R3-S6 and R3-S8

#### Scenario: web-course-students/R5-S2 Activating the link opens the results page with the names from the state
- **GIVEN** (Playwright against the real backend) the student "Anna Smith" has answered the gap-fill item of the open lesson "Greetings" (course `c1`, student `s1`), UI language `en`, 64rem and wider
- **WHEN** the teacher opens the student's lessons page and activates the link "Results: Greetings" by a click, and in a second run by Enter
- **THEN** in both runs the address is `/teacher/courses/c1/students/s1/lessons/{lessonId}`, the page requests `GET /api/teacher/courses/c1/students/s1/lessons/{lessonId}/answers` once, the course once and `GET /api/teacher/courses/c1/students/s1/answers/unchecked` once, the one `h1` reads "Results: Greetings" and has focus, and the rail item "Courses" has `aria-current="page"`
- **AND** above the `h1` a back link reads "Back: Anna Smith" and leads to `/teacher/courses/c1/students/s1`, the page is the reading layout of the lesson pages (a white reading area with a `--reading-width` column), and no table is shown
- **AND** the page makes no request for the student's lessons and none for the course's students

#### Scenario: web-course-students/R5-S3 A modified click opens the page in a new tab
- **GIVEN** (Playwright against the real backend, on the Chromium projects: WebKit opens no tab on a modified click) the student's lessons page of R5-S2
- **WHEN** the teacher clicks "Results: Greetings" with Ctrl or Cmd held, and in a second run with the middle button
- **THEN** in both runs a new tab opens with the address of R5-S2 and the page of R5-S4 (no names), and the first tab stays on the student's lessons page with its rows unchanged

#### Scenario: web-course-students/R5-S4 A pasted address and a reload
- **GIVEN** (Playwright against the real backend) the answered lesson "Greetings" of "Anna Smith" as in R5-S2, UI language `en`
- **WHEN** the teacher opens the results address directly (a pasted address has no router state), and in a second run opens it from the link and then reloads the page
- **THEN** in the first run the page requests the answers, the course and the list to check (R9) once each, together, and no other request to `/api/teacher` is made; the `h1` reads "Results" before and after the answers arrive, never a student's name or another lesson's title, the back link reads "Back: Lessons" and leads to `/teacher/courses/c1/students/s1`, the items of R6 are shown, and below 64rem the title bar has the back button named "Back: Lessons" and the parent line "Lessons" (`lessonAccess.titleFallback`, as R3-S3 shows "Course")
- **AND** in the second run, after the reload, the `h1` still reads "Results: Greetings" and the back link "Back: Anna Smith" (the browser keeps the history state across a reload)
- **AND** in a Vitest test each key of the signed-in teacher's own router state (web-client R49) is read on its own: a `lessonTitle` or a `studentName` that is missing, empty or not a string is ignored and its fallback of the first run is shown, so such a state with a valid `studentName` and no `lessonTitle` gives the `h1` "Results" and the back link "Back: Anna Smith", and the reverse gives "Results: Greetings" and "Back: Lessons"
- **AND** a first load moves no focus (web-client R36-S17)

#### Scenario: web-course-students/R5-S5 The answers are loading
- **GIVEN** (Playwright with `page.route` holding the answers request, and in a third run only the list request of R9) the results page opened from the link in one run and by a pasted address in a second, UI language `en`
- **WHEN** the page loads
- **THEN** the `h1` reads "Results: Greetings" (first run) or "Results" (second run), the back link is shown, and the body text "Loading…" is shown with no items, no "To check" section, no "No answers yet." and no alert
- **AND** after the held request answers the items are shown, the `h1` is unchanged, and no focus moves

#### Scenario: web-course-students/R5-S6 The results cannot be loaded and the load can be retried
- **GIVEN** (Playwright with `page.route`) the answers request fails with status 500, and in the first run the next request answers 200 with one answered item, in a second run it fails again, and in a third run it answers 404 `NOT_FOUND`
- **WHEN** the teacher opens the results page from the link and presses "Try again"
- **THEN** the page shows the `h1`, the back link and an alert "The results could not be loaded." with a separate secondary "Try again" button, no items and no "To check" section
- **AND** while the retry is pending the button is busy (`aria-disabled="true"`, not natively disabled) and keeps focus; in the first run the item is shown and, when the teacher has not moved focus meanwhile, focus is on the `h1`; in the second run the alert stays and, on the same condition, focus stays on "Try again"
- **AND** in the third run the page shows the not-found state of R5-S7 and, when the teacher has not moved focus meanwhile, focus is on the `h1`

#### Scenario: web-course-students/R5-S7 Not found is one state for every cause
- **GIVEN** (Playwright against the real backend) teacher A's course `c1` with the student "Anna Smith" and the lesson "Greetings", UI language `en`, and the answers request answered 404 `NOT_FOUND` in each of the first four runs: the student was unassigned after the teacher opened the student's page; the lesson was deleted; teacher B (who owns neither) opens the address of teacher A; the address has the malformed lesson id `not-a-uuid`; and in a fifth run the answers request answers 200 with one answered item and the course read answers 404 (as R6-S8 run 4); a sixth run repeats the first at 360 CSS px
- **WHEN** the teacher presses "Results: Greetings" (the first, second and sixth runs) or opens the address (the others)
- **THEN** in every run the page shows the alert "These results are not available. The student may have been unassigned or the lesson removed." and the link "Go to the course" to `/teacher/courses/c1`, no items (the answered item of the fifth run is not shown), no "To check" section and no "No answers yet.", and the `h1` reads "Results" even when the router state holds a title, and no title or name of teacher A's data is shown to teacher B
- **AND** at 64rem and wider the back link reads "Back: Lessons", and below 64rem there is no back link, the parent line reads "Lessons" and the back button is named "Back: Lessons": no student's name is shown, also to the teacher who opened the page from the link
- **AND** when the page was reached from the link, focus is on the `h1`; on a first load (a pasted address) the app moves no focus

#### Scenario: web-course-students/R5-S8 A lesson without answers
- **GIVEN** (Playwright against the real backend) "Anna Smith" has answered nothing in the open lesson "Greetings", and in a second run in the closed lesson "Past simple" (the endpoint answers 200 `[]`), and in a third run she answered "Past simple" while it was open and the teacher then closed it (a student cannot answer a closed lesson; the answers endpoint still returns the entries, answers R9-S3)
- **WHEN** the teacher opens the results page from the link
- **THEN** in the first two runs the page shows the `h1`, the back link, the "To check" section (R9) and, under it, the plain text "No answers yet." in the reading column, and the text element itself has no `role`, no icon, no control, no table and no image, and the text is not announced
- **AND** in the third run the closed lesson's items are shown as in an open one

#### Scenario: web-course-students/R5-S9 The way back
- **GIVEN** (Playwright against the real backend) the results page opened from the link, UI language `en`, at 64rem and wider and in a second run below 64rem
- **WHEN** the teacher presses the back link, and in the second run the back button of the title bar
- **THEN** the address becomes `/teacher/courses/c1/students/s1`, the page shows the lessons of R3 and focus is on its `h1` "Lessons for Anna Smith"
- **AND** below 64rem the title bar shows the back button named "Back: Anna Smith", the parent line "Anna Smith" and the `h1`, and no back link is shown in the page body
- **AND** the back link and the back button carry no router state, so the student's page runs the lookup of R3-S3: it shows "Lessons" until the students request answers, then "Lessons for Anna Smith", and below 64rem its parent line and back button read the word "Course", not the course title

#### Scenario: web-course-students/R5-S10 The session ends
- **GIVEN** (Playwright with `page.route`) a logged-in teacher, with the answers request answered 401 in one run and the retry of R5-S6 answered 401 in a second run
- **WHEN** the page loads or the teacher presses "Try again"
- **THEN** in both runs the session-ended flow of web-auth R6 runs and the login page is shown

#### Scenario: web-course-students/R5-S11 Only a teacher gets the page
- **GIVEN** (Playwright against the real backend) a signed-in admin in one run, a signed-in student in a second and a signed-out visitor in a third
- **WHEN** the person opens `/teacher/courses/c1/students/s1/lessons/l1`
- **THEN** as for every route under `/teacher` (web-auth R2-S1 and R2-S4), the admin is sent to `/admin`, the student to `/student` and the visitor to the login page, and no answers, course or list-to-check request is made in any run

#### Scenario: web-course-students/R5-S12 The link and the page read in Russian
- **GIVEN** (Playwright against the real backend, and `page.route` for the load error) the UI language is `ru`, the course "Английский B1" (instruction language `ru`, no target language), the student «Анна Иванова» and the lesson «Приветствия» with an answered gap-fill item, reached from the link
- **WHEN** the teacher opens the student's lessons page and the results page, the same page by a pasted address, the load error, the not-found state and a lesson without answers
- **THEN** the row link reads «Результаты» with the accessible name «Результаты: Приветствия», the `h1` reads «Результаты: Приветствия» and the back link «Назад: Анна Иванова»; by a pasted address the `h1` reads «Результаты» and the back link «Назад: Уроки»
- **AND** the loading text reads «Загрузка…», the load error «Не удалось загрузить результаты.» with «Повторить попытку», the not-found alert «Эти результаты недоступны. Возможно, ученик откреплён или урок удалён.» with the link «К курсу», and the empty text «Ответов пока нет.»
- **AND** no text on either page is English

#### Scenario: web-course-students/R5-S13 The link and the page fit a phone in both languages
- **GIVEN** (Playwright against the real backend, and `page.route` for the error state) the UI language is `en` in one run and `ru` in another, at 360 CSS px, a student whose name is 60 Cyrillic letters without spaces and a lesson whose title is 60 Cyrillic letters without spaces, answered with long Cyrillic answers
- **WHEN** the teacher opens the student's lessons page, follows "Results", and sees the loading, load-error, not-found and empty states
- **THEN** in every case the page has no horizontal scroll, the long title and name wrap and are never truncated (in the row, in the `h1`, in the title bar, in the parent line and in the accessible names), and on the student's lessons page the link and the two buttons share the row's own line and wrap under each other only when the line is too narrow
- **AND** the last block of the results page is not hidden by the fixed tab bar

#### Scenario: web-course-students/R5-S14 Keyboard order and 200% zoom
- **GIVEN** (Playwright against the real backend) the student's lessons page with three lessons and the results page of an answered lesson, at 64rem and wider and in a second run below 64rem, and each at 200% browser zoom
- **WHEN** the teacher tabs through the rows, presses Enter on a link "Results", and tabs through the results page
- **THEN** on the student's lessons page the order is R4-S3's ("Open all" and "Close all", then for each row the link "Results", the row button and "All students"), and Enter on a link opens the results page with focus on its `h1`
- **AND** on the results page the order is the page controls of the app frame, then (at 64rem and wider) the back link or (below it) the back button, then the controls of the page's content in order (the links of the list to check, R9, then the controls of each item, R7 and R8), then the tab bar below 64rem; "Try again" of R5-S6 is reachable by keyboard
- **AND** at 200% zoom neither page has horizontal scroll and no control or text is clipped

#### Scenario: web-course-students/R5-S15 The whole flow: build, assign, open, answer, result
- **GIVEN** (one Playwright test against the real backend, UI language `en`) a teacher who builds a course "English B1" with a lesson "Greetings" holding a gap-fill item "Cats" with the gaps ("cat", "kitty") and ("mat", "rug"), assigns the student "Anna Smith" and opens the lesson for her, and "Anna Smith" who answers ["kitty", "dog"] in the student UI
- **WHEN** the teacher logs in, opens the course, follows the link "Anna Smith" of the Students table, and activates "Results: Greetings"
- **THEN** the results page shows the `h1` "Results: Greetings", the `h2` "Cats", the result "Not correct", the first gap marked right with "kitty" and the second marked wrong with "dog" and "Right answer:" followed by its accepted answers (R6-S1)
- **AND** the teacher never sees the student's form or a Send button

#### Scenario: web-course-students/R5-S16 A retry leaves focus where the teacher moved it
- **GIVEN** the results page opened from the link, the answers request failed and the retried one held, answering with one answered item in one run and 404 `NOT_FOUND` in a second
- **WHEN** the teacher presses "Try again", moves focus to the back link above the `h1` while the request runs, and the answer then arrives
- **THEN** focus stays on the back link
- **AND** the first run shows the item and the second the not-found state of R5-S7

### Requirement: R6 The result of each answered item

The results page SHALL list the answered items flat, in the answers endpoint's order, each as an `h2` (the snapshot title, else the type's catalogue name), the result line and, when the type's registry entry has an `AnswerResult`, that component over the entry's `project` of the snapshot payload with `answer`, `marks`, `acceptedAnswers` and the content language. An unknown type or a missing or failing `AnswerResult` draws nothing there. The controls of R7 and R8 follow in every case.

#### Scenario: web-course-students/R6-S1 A wrong and a correct gap-fill item
- **GIVEN** (Playwright against the real backend) the course "English B1" (instruction and target language `en`), the lesson "Greetings" with the gap-fill items "Cats" (gaps ("cat", "kitty") and ("mat", "rug")) and "Dogs" (one gap ("dog")), answered by "Anna Smith" with ["kitty", "dog"] and ["dog"], UI language `en`
- **WHEN** the teacher opens the results page
- **THEN** the item "Cats" is an `h2` "Cats" followed by the result line "Not correct" with its icon and the list "Result per gap" with the row "Gap 1" with the sent answer "kitty" and the hidden word "Correct", and the row "Gap 2" with "dog", the hidden word "Not correct" and the line "Right answer:" followed by the accepted answers of that gap; the sentence around the gaps is not shown
- **AND** the item "Dogs" is an `h2` "Dogs" followed by the result line "Correct" and one row "Gap 1" with "dog" and no "Right answer:" line
- **AND** each result line has an icon and a word (never colour alone) in the text colour of its tone, and the list of items has no form and no input, neither item has a verdict button (R7), and the only button under each is "Add comment" (R8)

#### Scenario: web-course-students/R6-S2 A type with no `AnswerResult` shows the heading and the result line only
- **GIVEN** (Playwright with `page.route` answering the answers request) an item of the type `video` (a registered type whose entry has no `AnswerResult`, never answerable) titled "Describe your room" with the result `unchecked`, next to a gap-fill item, and a Vitest test with a stub registry holding an entry with no `AnswerResult` and an item of the type `photo-answer` that the stub registry has no entry for
- **WHEN** the teacher opens the results page, and in the Vitest test the stub entry's item is rendered
- **THEN** the `video` item is an `h2` "Describe your room" followed by the result line "Waiting for the teacher", the buttons "Mark correct" and "Mark not correct" (R7) and "Add comment" (R8), and nothing else: no answer text and no "cannot be shown" line
- **AND** the item of the stub entry and the `photo-answer` item the stub registry has no entry for show the same: the heading, the result line and the controls of R7 and R8, with no other element
- **AND** the neighbouring gap-fill item is shown as in R6-S1

#### Scenario: web-course-students/R6-S3 The list is flat, in the backend's order, with answered items only
- **GIVEN** (Playwright against the real backend) the lesson "Greetings" with the part "Warm-up" holding the items "A" (answered), "B" (not answered) and the part "Practice" holding the items "C" and "D" (both answered)
- **WHEN** the teacher opens the results page
- **THEN** the page shows the `h2` headings "A", "C" and "D" in this order, no heading for "B", and no part title "Warm-up" or "Practice" anywhere on the page
- **AND** the headings of the page are the `h1`, the `h2` "To check" (R9) and these `h2` only, with no level skipped

#### Scenario: web-course-students/R6-S4 An item with no title takes the type's catalogue name
- **GIVEN** (Playwright with `page.route` answering the answers request) entries whose `item.title` is `null` or an empty string and whose `item.type` is `video` (a registered type with no `AnswerResult`), another with an empty title and the code `free-text` and the answer "A text", and another with the title `null` and the code `x-unknown` that is in no catalogue, UI language `en`, and a second run with `ru`; and a Vitest test with a stub registry that has no `photo-answer` entry and an item of that type with an empty title (a catalogue code with no registry entry), in `en` and in `ru`
- **WHEN** the teacher opens the results page, and in the Vitest test the untitled `photo-answer` item is rendered
- **THEN** the headings read "Video", "Written answer" and "Other item", the first and the third followed by their result line and no answer content and "Written answer" followed by its result line, the label "Sent answer" and the box holding "A text", and in `ru` «Видео», «Письменный ответ» and «Другой элемент» (the label «Отправленный ответ»); the Vitest case shows the heading "Photo answer" («Ответ фотографией») followed by the result line and no answer content
- **AND** a title that is not empty is shown as it is, and no heading is empty

#### Scenario: web-course-students/R6-S5 The item is shown as it was answered
- **GIVEN** (Playwright against the real backend) "Anna Smith" has answered the gap-fill item "Cats" (gaps ("cat", "kitty")) and the teacher then edits the item to the title "Dogs" and the gap ("dog")
- **WHEN** the teacher opens the results page
- **THEN** the heading reads "Cats", the rows and the right answers are those of the answered item ("cat", "kitty"), and nothing says that the item has changed
- **AND** the result line is the result of the answer as it was marked

#### Scenario: web-course-students/R6-S6 The comment and the other fields of the entry are not shown
- **GIVEN** (Playwright with `page.route` answering the answers request) a gap-fill entry with `result` `wrong`, `comment` "Check the spelling", `commentedAt`, `checkedAt`, `itemChanged` true and a `previous` answer set, UI language `en`
- **WHEN** the teacher opens the results page
- **THEN** the comment "Check the spelling" is shown with its date as R8 says, and the buttons "Mark correct", "Mark not correct" and "Take back verdict" are shown because `checkedAt` is set (R7)
- **AND** nothing of `previous` or `itemChanged` is shown, the result line has no date line, and no text "Checked by your teacher" or "Comment from your teacher" is on the page
- **AND** the heading, the result line and the `AnswerResult` rows are those of R6-S1

#### Scenario: web-course-students/R6-S7 A failing item leaves its heading and result line
- **GIVEN** (Vitest tests with a stub registry in `ItemTypesContext`, and Playwright with `page.route` for the data cases) a stub entry whose `project` throws, one whose `AnswerResult` throws, and gap-fill entries with `marks` null, with `marks` of another length than the gaps, and with an `answer` that is not a list of strings
- **WHEN** the results page is rendered with these entries between two normal items
- **THEN** in every case the item keeps its `h2` and its result line, shows no error text and no alert, and in the throwing and the malformed-data cases no list "Result per gap" is shown for it, and the two normal items are shown as in R6-S1
- **AND** nothing is thrown out of the page and the page's `h1`, back link and other items are unchanged

#### Scenario: web-course-students/R6-S8 The content language comes from the course
- **GIVEN** (Playwright against the real backend, and `page.route` for the failing course read) the course "Литература 9 класс" (instruction language `ru`, no target language) with a gap-fill item answered with Cyrillic words, the UI language `en`, in one run; the course "English B1" (target language `en`) with the UI language `ru` in a second run; and in a third run the course read answers 500 and in a fourth 404
- **WHEN** the teacher opens the results page
- **THEN** in the first run the sent answers and the right answers carry `lang="ru"` and in the second `lang="en"` (the target language, else the instruction language), while the page's own text stays in the UI language
- **AND** in the third run the items are shown with the UI language as the content language and no `lang` attribute of their own, with no error or alert shown for the course
- **AND** in the fourth run (the answers request answers 200 with items) the page shows the not-found state of R5-S7 and none of the items, as in its fifth run

#### Scenario: web-course-students/R6-S9 The results read in Russian
- **GIVEN** (Playwright against the real backend) the UI language `ru`, the course «Литература 9 класс» (instruction language `ru`) and the student «Анна Иванова» with the gap-fill item «Лес» (gaps («ёлка») and («ёж»)) answered with ["ёлка", "уж"], and the free-text item «Опишите комнату» answered with «Зелёная дверь»
- **WHEN** the teacher opens the results page
- **THEN** the `h2` «Лес» is followed by the result «Неверно», the list named «Результат по пропускам» with the rows «Пропуск 1» and «Пропуск 2» and, for the wrong gap, «Правильный ответ:» with «ёж», and the free-text item shows «Опишите комнату», the result «Ждёт проверки учителем», the label «Отправленный ответ» and the box with «Зелёная дверь»
- **AND** no text on the page is English

#### Scenario: web-course-students/R6-S10 Many gaps and long answers fit a phone
- **GIVEN** (Playwright against the real backend) at 360 CSS px, in `en` and in `ru`, a gap-fill item whose title is 60 letters without spaces with 25 gaps all answered wrongly with answers of 40 letters without spaces
- **WHEN** the teacher opens the results page
- **THEN** the heading, the sent answers and the right answers wrap and are never truncated, the page has no horizontal scroll, and the last row is not hidden by the fixed tab bar
