## ADDED Requirements

### Requirement: R14 The earlier check on the teacher's pages
Each answered row of the results page and each answered item of the homework review page SHALL show the entry's `previous` review (`answers` R22) after the answer and before the review controls, in a group titled "Earlier check": the date of the answer it was about, the verdict and the comment, each only when there. A `previous` that is null or has neither a verdict `correct` or `wrong` nor a non-blank comment SHALL show nothing. Its form is that of web-student-content R15.

#### Scenario: web-course-students/R14-S1 A waiting answer shows the earlier verdict and comment before the buttons
- **GIVEN** (Vitest, browser time zone UTC, UI language `en`) the results page with a `free-text` entry with `result` `unchecked`, `checkedAt`, `comment` and `commentedAt` null and `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`
- **WHEN** the page is shown
- **THEN** the row reads, in DOM order, the `h2`, "Waiting for the teacher", the answer, a group named "Earlier check" and then the buttons "Mark correct" and "Mark not correct" and "Add comment"
- **AND** the group reads "Earlier check", "For the answer sent December 20, 2026", "Not correct" with its icon, "Checked on December 21, 2026", "Comment from December 22, 2026" and "Say it slowly", in this order

#### Scenario: web-course-students/R14-S2 A verdict only and a comment only
- **GIVEN** (Vitest, UI language `en`) one entry whose `previous` has `result` `correct`, a `checkedAt`, `comment` and `commentedAt` null, and another whose `previous` has `result` and `checkedAt` null, `comment` "Repeat the ending" and a `commentedAt`, both with `answerSubmittedAt`
- **WHEN** the results page is shown
- **THEN** the first group has the title, the sent line, "Correct" and "Checked on" with its date, and no comment label
- **AND** the second has the title, the sent line, "Comment from" with its date and "Repeat the ending", and no verdict word, icon or "Checked on"

#### Scenario: web-course-students/R14-S3 A missing or unusable earlier review shows nothing and breaks nothing
- **GIVEN** (a unit test of the reader and a Vitest test of the page) entries whose `previous` is null, absent, a string, a number, a list, `{}`, `{result: "unchecked", comment: "  "}`, `{result: "other", comment: 7}`, and one with `result` `wrong` and `checkedAt`, `commentedAt` and `answerSubmittedAt` that are not dates, with `comment` "Kept"
- **WHEN** the results page is shown
- **THEN** every entry but the last shows its row as before, with no group "Earlier check" and no error
- **AND** the last shows the group with "Not correct", no "Checked on" and no "For the answer sent" line, the label "Comment" and "Kept", and nothing reads "Invalid Date"

#### Scenario: web-course-students/R14-S4 The earlier check stands beside a new review
- **GIVEN** (Vitest, UI language `en`) an entry with `result` `correct`, a `checkedAt`, `comment` "Much better" and a `commentedAt`, and `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`
- **WHEN** the results page is shown
- **THEN** the row reads, in DOM order, the `h2`, the current result "Correct", the answer, the group "Earlier check" with "Not correct" and "Say it slowly", the three verdict buttons and then "Much better" with its "Edit comment" and "Remove comment"
- **AND** "Say it slowly" is inside the group and "Much better" is not

#### Scenario: web-course-students/R14-S5 The homework review page shows the same
- **GIVEN** (Vitest, UI language `en`) an `on review` homework with an answered `unchecked` item whose `answer.previous` is `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`, an answered item with `previous` null and an unanswered item
- **WHEN** the homework review page is shown
- **THEN** the first item reads, in DOM order, the answer, the group "Earlier check" with the texts of R14-S1, "Mark correct", "Mark not correct", "Add comment", "Done" and "Send back"
- **AND** the other two items have no group "Earlier check"

#### Scenario: web-course-students/R14-S6 The block stays when the type draws nothing or the row has no verdict buttons
- **GIVEN** (Vitest) entries with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`: a `teacherOnly` item, an item of an unknown type, an item whose `AnswerResult` throws, and an auto-checked gap-fill entry (`correct`, `checkedAt` null)
- **WHEN** the results page is shown
- **THEN** each row shows the group "Earlier check"
- **AND** in the auto-checked row, which has no verdict buttons, it stands before "Add comment"

#### Scenario: web-course-students/R14-S7 A re-read brings the earlier check, and a new review keeps it
- **GIVEN** (Vitest) an `unchecked` entry with `previous` null, a verdict `PUT` answered 409 `ANSWER_CHANGED` with a re-read giving a new answer with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`, and then a `PUT` answered 204 with a re-read giving `result` `correct` and the same `previous`
- **WHEN** the teacher presses "Mark correct" twice
- **THEN** after the first re-read the group "Earlier check" appears above "Mark correct" and the row's new-answer alert stays below the buttons, with focus still on "Mark correct"
- **AND** after the second the row reads "Correct" and the group is unchanged

## MODIFIED Requirements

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
- **GIVEN** (Playwright with `page.route` answering the answers request) a gap-fill entry with `result` `wrong`, `comment` "Check the spelling", `commentedAt`, `checkedAt`, `itemChanged` true and `previous` `{result: "correct", checkedAt: "2026-11-20T10:00:00Z", comment: "Earlier note", commentedAt: "2026-11-21T10:00:00Z", answerSubmittedAt: "2026-11-19T10:00:00Z"}`, UI language `en`
- **WHEN** the teacher opens the results page
- **THEN** the comment "Check the spelling" is shown with its date as R8 says, and the buttons "Mark correct", "Mark not correct" and "Take back verdict" are shown because `checkedAt` is set (R7)
- **AND** of `previous` only the earlier check of R14 is shown (the group "Earlier check" with "For the answer sent November 19, 2026", "Correct", "Checked on November 20, 2026", "Comment from November 21, 2026" and "Earlier note"); nothing of `itemChanged` is shown, the result line has no date line, and no text "Checked by your teacher" or "Comment from your teacher" is on the page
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

### Requirement: R9 The list of answers to check
The results page, once shown, SHALL hold above the items a section "To check" listing this student's answers in this course that wait for a check (`GET /api/teacher/courses/{courseId}/students/{studentId}/answers/unchecked`), oldest first, each a link to that answered item on the results page of its lesson. A list change after a row's action SHALL NOT move that row on screen, as far as the page can scroll, except to bring into view focus that the same read moved.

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

#### Scenario: web-course-students/R9-S11 Focus moved by a re-read is brought into view after the row is kept in place
- **GIVEN** (Vitest; `window.scrollBy`, the pressed button's `getBoundingClientRect` with two different tops and `Element.prototype.scrollIntoView` stubbed) two `unchecked` items A and B, A showing "Your change is saved, but the answers could not be reloaded." with "Try again", and in a second run an ordinary mark of B whose re-read moves no focus
- **WHEN** the teacher presses "Mark correct" of B, moves focus to A's "Try again" while the re-read is held, and the re-read then answers and ends A's alert
- **THEN** focus is on A's `h2`, and after the `window.scrollBy` that keeps B's row in place that `h2` receives `scrollIntoView({block: 'nearest', behavior: 'instant'})`
- **AND** in the second run, with focus still on the pressed button, the row is kept in place and `scrollIntoView` is not called
