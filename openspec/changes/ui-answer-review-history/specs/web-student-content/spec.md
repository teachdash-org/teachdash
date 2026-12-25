## ADDED Requirements

### Requirement: R14 The student sees the earlier check
The student's lesson page and homework page SHALL show an answer's `previous` review (`answers` R22) last in the result block, after the current comment and before "Answer again", in a group titled "Earlier check by your teacher": the date of the answer it was about, the verdict and the comment, each only when there; nothing under the condition of web-course-students R14. It stays while the answer is edited, sent or locked, and goes when the answer is removed.

#### Scenario: web-student-content/R14-S1 After a resubmit the earlier check shows without a reload
- **GIVEN** (Vitest, browser time zone UTC, UI language `en`) a free-text item shown with "Not correct" and the teacher's comment "Say it slowly", a `PUT` answered 200, and the re-read answering `unchecked`, `checkedAt`, `comment` and `commentedAt` null and `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`
- **WHEN** the student changes the text and presses "Send"
- **THEN** with no reload the block reads "Waiting for the teacher" and then a group named "Earlier check by your teacher" with "For the answer sent December 20, 2026", "Not correct" with its icon, "Checked on December 21, 2026", "Comment from December 22, 2026" and "Say it slowly"
- **AND** "Answer again" stands after the block

#### Scenario: web-student-content/R14-S2 A verdict only, a comment only, and nothing
- **GIVEN** (Vitest) stored answers whose `previous` has only a verdict, only a comment (`result` and `checkedAt` null), is null, is a string, and is `{result: "other", comment: "  "}`
- **WHEN** the lesson page is shown
- **THEN** the first group has no comment label and the second no verdict word, icon or "Checked on"
- **AND** the other three show their result block as before, with no group and no error

#### Scenario: web-student-content/R14-S3 The earlier check stands beside a new verdict and comment
- **GIVEN** (Vitest) a stored answer with `result` `correct`, a `checkedAt`, `comment` "Much better" and a `commentedAt`, and `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`
- **WHEN** the lesson page is shown
- **THEN** the block reads, in DOM order, "Correct", the current verdict line, the comment box with "Much better" and then the group with "Not correct" and "Say it slowly"; "Answer again" follows the block

#### Scenario: web-student-content/R14-S4 The block stays while the answer is edited, sent, changed or locked
- **GIVEN** (Vitest) stored answers with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`: one whose text the student then changes without sending, one whose `PUT` is held, one with `itemChanged` true, one with `locked` true
- **WHEN** each is shown
- **THEN** the group is shown in all four: with the typed change below "Result of your previous answer" and keeping its own "For the answer sent" line, with the held send inside the `aria-busy` block, and with the changed item and the locked item unchanged

#### Scenario: web-student-content/R14-S5 The homework page
- **GIVEN** (Vitest) a `returned` homework with a `redo` item checked `wrong` with a comment and `previous` null, and an answered item of a closed lesson with `previous` set; in a second run a `completed` homework with an answer with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}`, and in the first run a `PUT` answered 200 whose re-read gives the `redo` item `previous` with that verdict and comment
- **WHEN** the student saves the `redo` item, and opens the `completed` homework
- **THEN** after the save the `redo` item reads "Waiting for the teacher" and its group "Earlier check by your teacher" with no reload, and before it the item had no group; the item of the closed lesson, which has no frame, shows none
- **AND** the `completed` homework shows the group

#### Scenario: web-student-content/R14-S6 A failed re-read shows no earlier check until a retry succeeds
- **GIVEN** (Vitest) an answer with a current review, a `PUT` answered 200, the re-read failing with 500 and then answering with `previous` set
- **WHEN** the student sends, and then presses "Try again"
- **THEN** first the partial result shows with no group, and after the successful retry the group is shown

#### Scenario: web-student-content/R14-S7 Removing the answer removes the earlier check
- **GIVEN** (Vitest) an answered item with `previous` set, and the `DELETE` answering 204
- **WHEN** the student confirms "Answer again"
- **THEN** the result block and the group are gone, with no re-read

#### Scenario: web-student-content/R14-S8 The whole flow against the real backend
- **GIVEN** (Playwright) a student who answered a free-text item of a lesson that is also in a `new` homework, and the teacher then sets `wrong` and the comment "See the second sentence"
- **WHEN** the student sends a new answer on the lesson page, and the teacher opens the results page and the homework review page
- **THEN** the student sees "Waiting for the teacher" and the earlier check with that verdict and comment without a reload, and also after a reload and on the homework page
- **AND** both teacher pages show the group "Earlier check" with the same verdict and comment

### Requirement: R15 The earlier check in Russian, on phones and by keyboard
On the four pages of web-course-students R14 and web-student-content R14 the earlier check SHALL be plain text, never clipped, with long dates in the browser's time zone and the UI language, an unreadable date left out. It SHALL add no interactive element, tab stop, heading or announcement, SHALL be a group named by its title, SHALL read in Russian with the UI language `ru` and SHALL fit 360 and 320 CSS px and 200% zoom.

#### Scenario: web-student-content/R15-S1 It reads in Russian on all four pages
- **GIVEN** (Vitest) the UI language `ru`, the browser time zone UTC, an entry with `previous` `{result: "wrong", checkedAt: "2026-12-21T09:30:00Z", comment: "Say it slowly", commentedAt: "2026-12-22T18:00:00Z", answerSubmittedAt: "2026-12-20T08:00:00Z"}` on the results page, the homework review page, the student's lesson page and homework page, and a second entry whose dates are not dates
- **WHEN** each page is shown
- **THEN** the teacher pages title the group «Прежняя проверка» and the student pages «Прежняя проверка учителя», with «К ответу, отправленному 20 декабря 2026 г.» (U+00A0 after «К»), «Неверно», «Проверено: 21 декабря 2026 г.» and «Комментарий от 22 декабря 2026 г.»
- **AND** the second entry reads «Комментарий», with no sent line and no «Проверено», and no text of the group is English except the teacher's own

#### Scenario: web-student-content/R15-S2 Dates follow the browser's time zone
- **GIVEN** (Vitest) `answerSubmittedAt`, `checkedAt` and `commentedAt` "2026-12-21T23:30:00Z"
- **WHEN** the block is rendered
- **THEN** each date is the long date of that instant in the browser's time zone and UI language, with no time of day

#### Scenario: web-student-content/R15-S3 A long comment is kept whole as plain text
- **GIVEN** (Vitest) an earlier comment of 2000 characters with line breaks, an emoji, a 60-letter word and `<b>bold</b> **x** https://example.com`
- **WHEN** the block is rendered on a teacher page and on a student page
- **THEN** the element holds the text exactly as sent, with no element made of it, no link and no `lang` attribute

#### Scenario: web-student-content/R15-S4 No control, tab stop or announcement, and a named group
- **GIVEN** (Vitest) a student's lesson page and a teacher's results page with an earlier check, and a send on the lesson page
- **WHEN** the accessibility tree is read and the send finishes
- **THEN** the block is a `group` whose accessible name is its title, it holds no link, button, field, heading, `tabindex` or live region, its icon is `aria-hidden`, and the Tab order of each page is that of the same page without it
- **AND** the live region announces only the result word, and the teacher's status line only what it did before

#### Scenario: web-student-content/R15-S5 Phones and zoom
- **GIVEN** (Playwright) at 360 and 320 CSS px and at 200% zoom, in `en` and `ru`, the four pages with an earlier check beside a current review, its comment of 2000 characters with a 60-letter word
- **WHEN** each page is shown
- **THEN** the text wraps and is complete with its line breaks, the comment is at most 50ch wide, the page has no horizontal scroll, and the last control or answer is not hidden by the fixed tab bar

## MODIFIED Requirements

### Requirement: R6 The teacher's verdict and comment on the result

A correct or wrong result the teacher checked SHALL show a line under the result word saying so, with its date. A teacher's comment SHALL show after the rows in the result block, with its date, whatever the result is. Both are plain text, never clipped, never repeat the result word, and are about the current review only. A new send removes them; the old review is then the earlier check (R14). The comment text is at most 50ch wide (about 80 characters a line).

#### Scenario: web-student-content/R6-S1 A checked result shows the verdict line under the word
- **GIVEN** (a component test, browser time zone UTC, UI language `en`) free-text answers entries with `result` `wrong`, `checkedAt` "2026-12-21T09:30:00Z", and with `result` `correct` and the same `checkedAt`
- **WHEN** the page is shown
- **THEN** under "Not correct" (and under "Correct") a paragraph reads "Checked by your teacher on December 21, 2026" at `--text-base`, weight regular, in `--color-text-muted`, starting at the horizontal position of the result word (the offset of web-student-content/R5-S9)
- **AND** the result word is shown once and the paragraph holds neither "Correct" nor "Not correct"

#### Scenario: web-student-content/R6-S2 A comment follows the rows in a box
- **GIVEN** a gap-fill entry of two gaps with `marks` `["correct", "wrong"]`, `checkedAt` null, `comment` "Check the second gap", `commentedAt` "2026-12-22T18:00:00Z", UI language `en`, time zone UTC, and in a second run the same comment on an item of a type that shows rows (a component test)
- **WHEN** the page is shown
- **THEN** the gap-fill block reads, in this order, the item result "Not correct" and then a box with the label "Comment from your teacher on December 22, 2026" and the text "Check the second gap", with no list "Result per gap" between them (the gaps carry the marks, R5-S2); in the second run the rows stand between the item result and the box
- **AND** the box has the `--color-surface-sunken` fill, `--radius`, padding `--space-group`, no border, no shadow and no side bar, the text is `--text-base` in `--color-text` and the label is muted, and no "Checked by your teacher" line is shown

#### Scenario: web-student-content/R6-S3 No verdict line without a teacher's check
- **GIVEN** entries (a unit test, one case per row): `result` `correct` with `checkedAt` null (auto-checked); `unchecked` with `checkedAt` "2026-12-21T09:30:00Z"; `wrong` with `checkedAt` ""; `wrong` with `checkedAt` 5 (not a string); `wrong` with `checkedAt` absent; `result` "other" with a `checkedAt`
- **WHEN** each is rendered
- **THEN** no case shows a "Checked by your teacher" line, the `unchecked` case reads "Waiting for the teacher" alone, the "other" case shows no result line (web-student-content/R5-S8) and nothing throws

#### Scenario: web-student-content/R6-S4 The comment shows for every result and when the item changed
- **GIVEN** entries with a comment "Well done" and `commentedAt` null, with `result` `unchecked`, `correct` (auto-checked, `checkedAt` null) and `wrong`, and a gap-fill entry with `itemChanged` true, `result` `wrong`, `checkedAt` "2026-12-21T09:30:00Z" and a comment, and an entry with an unknown `result` "other" and a comment
- **WHEN** the page is shown
- **THEN** each shows its box with the label "Comment from your teacher" (no date) and "Well done", the `unchecked` one under "Waiting for the teacher" and with no verdict line
- **AND** the changed item shows the note, the result line, the verdict line "Checked by your teacher on December 21, 2026" (the teacher checked the stored answer), no rows and no marks (web-student-content/R5-S5) and the comment box
- **AND** the "other" entry shows no result line and no verdict line, and shows the comment box

#### Scenario: web-student-content/R6-S5 A blank comment and a malformed date never break the result
- **GIVEN** entries with `comment` null, "", "   \n ", and 7 (not a string); entries with `checkedAt` "not a date" and `commentedAt` "31.31.2026" with a comment; the UI language `en`
- **WHEN** each is rendered
- **THEN** a missing, blank or non-string comment shows no box and no label
- **AND** `checkedAt` "not a date" on a `wrong` result shows the line "Checked by your teacher" without a date, and the comment with `commentedAt` "31.31.2026" shows the label "Comment from your teacher" without a date and the text
- **AND** nothing throws and the result word is shown as usual

#### Scenario: web-student-content/R6-S6 Dates are shown in the browser's time zone
- **GIVEN** `checkedAt` and `commentedAt` "2026-12-21T23:30:00Z", the browser time zone Pacific/Auckland (Playwright `timezoneId`), UI language `en`, and a second run with time zone UTC
- **WHEN** the page is shown
- **THEN** the first run reads "Checked by your teacher on December 22, 2026" and "Comment from your teacher on December 22, 2026", the second the 21st
- **AND** neither shows a time of day

#### Scenario: web-student-content/R6-S7 A long comment is kept whole as text
- **GIVEN** a comment of 2000 characters with line breaks, an emoji, a 60-letter word without spaces, the text `<b>bold</b> **x** https://example.com`, at 360 CSS px
- **WHEN** the page is shown
- **THEN** the text is complete in the box with its line breaks, the long word breaks inside the box, the markup, the asterisks and the address appear as typed (no bold, no link, no new element, no tab stop), the box is no wider than the column, the page has no horizontal scroll, and no part is clipped or ended with an ellipsis
- **AND** the box has no `lang` attribute

#### Scenario: web-student-content/R6-S8 A new send removes the verdict and the comment
- **GIVEN** (Vitest) a free-text item shown with "Not correct", the verdict line and a comment, and the student sends a new answer, the PUT answered 200 and the re-read answer having `result` `unchecked`, `checkedAt`, `comment` and `commentedAt` null and `previous` holding that verdict and comment (backend answers R13, R21, R22), and in a second run `previous` null
- **WHEN** the student presses "Send" and the answers are read again
- **THEN** during the request the old block stays with `aria-busy` as web-student-content/R4-S5 says, and after the re-read the block reads "Waiting for the teacher" with no current verdict line and no comment box, followed by the earlier check of R14 with the old verdict and comment; in the second run it reads "Waiting for the teacher" alone
- **AND** when the PUT answers 200 but the re-read fails, the partial result line shows alone, with no stale verdict line, no box and no earlier check

#### Scenario: web-student-content/R6-S9 The student sees the teacher's verdict and comment from the real backend
- **GIVEN** (Playwright against the real backend) a student who answered a free-text item, and the teacher then sets the result `wrong` and the comment "See the second sentence" for that answer through the teacher's endpoints (answers R10, R12)
- **WHEN** the student opens the lesson
- **THEN** the item shows "Not correct", the line "Checked by your teacher on" and the date of the check, computed in the test with the same `Intl.DateTimeFormat` options (`dateStyle: 'long'`, UI language) in the browser's time zone, and the comment box with "See the second sentence" and its date
- **AND** after the student sends a new answer the block reads "Waiting for the teacher" with no current verdict line and no comment box, and the earlier check of R14 shows "Not correct", "Checked on" with that date and the comment "See the second sentence"

#### Scenario: web-student-content/R6-S10 A long comment keeps a readable line length
- **GIVEN** (Playwright against the real backend, desktop 1280x800, UI language `en` in one run and `ru` in another) a free-text answer with the teacher's comment of several long sentences, about 900 characters in paragraphs
- **WHEN** the student opens the lesson
- **THEN** the comment text is no wider than `50ch` of its own font
- **AND** the box still spans the full text column as web-student-content/R7-S2 says, with the fill and padding of web-student-content/R6-S2

### Requirement: R8 A student starts one item again, and an item in sent homework is read-only

An answered item that is not locked SHALL have a muted "Answer again" button after its result block. It opens a confirmation dialog; confirming sends `DELETE .../items/<itemId>/answer`, and the item can be answered again. An answers entry with `locked` true, or a 409 `HOMEWORK_LOCKED` on a send or a restart, SHALL make the item read-only, with no submit button and no "Answer again", and the line "This item is in homework you sent". A failed request shows its error in the dialog.

#### Scenario: web-student-content/R8-S1 "Answer again" stands after the result block of an answered item that is not locked
- **GIVEN** a lesson with a titled gap-fill item "Colours" answered with a stored `wrong` result, a gap-fill item with no title answered with a stored `wrong` result, a gap-fill item with no stored answer, a theory item, and a gap-fill item whose entry has `locked` true; at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the page is shown
- **THEN** "Colours" and the untitled item each have one muted word button "Answer again" (Russian «Ответить заново») inside the form, after the result block and `--space-group` below it, start-aligned at its natural width at both widths, with no icon; "Check" stays the only primary button of the item (R4-S1) and its width and place are unchanged
- **AND** the accessible name of the button of "Colours" is "Answer again: Colours" (Russian «Ответить заново: Colours») and that of the untitled item is "Answer again"
- **AND** the item with no stored answer, the theory item and the locked item have no such button, and nor has an item while its send or its answers read is in flight, or while the frames are held (R4-S14)
- **AND** in a run where a send answered 400 `answer` (R4-S11) and the student presses "Reload" with the answers read held, the button is not shown while the read is in flight, and a restart dialog opened before the remount and confirmed during the read reports nothing to the new frame (the lesson button and the item stay in step)
- **AND** an item answered right (R4-S21) has "Answer again" after its result block and no primary button

#### Scenario: web-student-content/R8-S2 The dialog names what is removed, and Cancel changes nothing
- **GIVEN** the answered item "Colours" of R8-S1 with its result shown, in `en`
- **WHEN** the student presses "Answer again", and then presses "Cancel", in a second run presses Escape, and in a third run presses the head close button
- **THEN** a modal dialog titled "Answer this item again?" opens with the text "Your answer, the teacher's check and the comment will be removed. This cannot be undone. Then you can answer the item again." followed by a second paragraph "Any earlier check by your teacher will be removed too.", a head close button, a secondary "Cancel" (Russian «Отмена») with the first focus, and after it a danger "Answer again"; no request is sent
- **AND** in each of the three runs the dialog closes, focus returns to the "Answer again" button, the typed answer and the result block are as they were, and no request is sent

#### Scenario: web-student-content/R8-S3 While the delete runs the dialog stays open
- **GIVEN** the dialog of R8-S2 open and the `DELETE` held
- **WHEN** the student presses the danger "Answer again", then presses Escape (twice in Chrome), then presses the head close button and "Cancel"
- **THEN** the danger button reads "Removing…" (Russian «Удаление…») with `aria-busy="true"` and is natively disabled with its width unchanged, "Cancel" and the head close button are natively disabled, and the dialog stays open and modal after every Escape, the second included
- **AND** exactly one `DELETE .../items/<itemId>/answer` is sent, with the CSRF header and no body

#### Scenario: web-student-content/R8-S4 A 204 gives the item back unanswered and leaves the rest of the page as it is
- **GIVEN** the dialog of R8-S2 open, the item "Colours" with a stored answer, a result block, marks and right answers, a second answered item with a typed, unsent change, and the `DELETE` answering 204
- **WHEN** the student confirms
- **THEN** the dialog closes, the inputs of "Colours" are empty and editable, its result block and "Answer again" are gone, "Check" is enabled, and focus is on its "Check"
- **AND** in a second run "Colours" was answered right and had no button (R4-S21): after the 204 "Check" is shown again and has focus
- **AND** the live region of "Colours" reads "Answer removed. You can answer again." (Russian «Ответ удалён. Вы можете ответить снова.»), written after being cleared
- **AND** no `GET` of the lesson or of the answers is sent, and the second item keeps its typed text and its result; sending "Colours" now sends a `PUT` as R4-S4 says

#### Scenario: web-student-content/R8-S5 A failed delete shows its error in the dialog and keeps focus there
- **GIVEN** the dialog of R8-S2 open, the `DELETE` answering 500, and in a second run failing at the network
- **WHEN** the student confirms
- **THEN** in each run the dialog stays open and shows a danger message "The answer could not be removed. Try again." (Russian «Не удалось удалить ответ. Попробуйте ещё раз.») with `role="alert"` below its buttons, with no server text, the danger button is idle again with its label "Answer again" and focus is on it, and "Cancel" and the head close button are enabled
- **AND** the item behind the dialog is unchanged, and a second press on the danger button clears the message and sends the request again; its 204 ends as R8-S4 says

#### Scenario: web-student-content/R8-S6 A 404 on the delete is read again to tell a closed lesson from a lost item
- **GIVEN** the dialog of R8-S2 open, the `DELETE` answering 404, and the re-read of the lesson answering 404 in the first run, 200 in the second (the item is gone or no longer answerable, and the lesson is there) and a server error or a network failure in the third
- **WHEN** the student confirms
- **THEN** in the first run the dialog is gone and the page shows the not-available state of R3-S9, with focus on the h1
- **AND** in the second run the dialog closes, the lesson and the answers are read again as "Reload" does (R4-S11), the page shows them with the item as the re-read says (or without it), and focus is on the h1; the student is never left in a dialog whose retry cannot succeed
- **AND** in the third run the dialog stays open with the message of R8-S5 (a failed re-read is not read as a closed lesson)

#### Scenario: web-student-content/R8-S7 A 409 on the delete locks the item
- **GIVEN** the dialog of R8-S2 open for an item whose homework has just been sent from another tab, and the `DELETE` answering 409 `HOMEWORK_LOCKED`
- **WHEN** the student confirms
- **THEN** the dialog closes and the item shows the locked state of R8-S8 with its stored answer and result block as they were, and focus is on the line of that state (R8-S9)
- **AND** the lesson page shows no banner and no other message, and no `GET` is sent

#### Scenario: web-student-content/R8-S8 A locked item is read-only with one line
- **GIVEN** `GET .../answers` holding an entry with `locked` true for a gap-fill item with the result `wrong` and its marks, an entry with `locked` false, an entry without a `locked` property, and a gap-fill item of the same homework with no entry; in `en`, and in a second run in `ru`
- **WHEN** the page is shown
- **THEN** the locked item shows its `View` with every input natively disabled (`--opacity-disabled`) and holding the stored answer, and no "Check" and no "Answer again"; in the place of the send row it shows the neutral status line "This item is in homework you sent" (Russian «Этот элемент входит в отправленное домашнее задание», with U+00A0 after «в») with the info icon, `role="status"`, `--space-block` below the `View`, and its result block `--space-block` below the line
- **AND** the entries with `locked` false and without the property show the normal frame of R4 and "Answer again", and the item with no entry shows the normal frame with "Check", as an unanswered item does
- **AND** the locked item has no tab stop, and when the answers read failed the frames are held as R4-S14 says, with no line

#### Scenario: web-student-content/R8-S9 A 409 on a send switches the item to the locked state
- **GIVEN** a gap-fill item with no stored answer in sent homework, with an answer typed, and a `PUT` answering 409 `HOMEWORK_LOCKED`; in a second run an answered item that was not locked when the page loaded, with its answer changed
- **WHEN** the student presses "Check"
- **THEN** the item shows the locked state of R8-S8 at once: the `View` is disabled and holds the typed text, "Check" and "Answer again" are gone, the line "This item is in homework you sent" is shown, and the second run's result block stays; no banner is shown and no `GET` is sent
- **AND** focus moves to the line (a focusable wrapper that is not a tab stop), never to `<body>`, and no second send is possible, as the item has no "Check"
- **AND** a re-read after a 200, or the "Try again" re-read of R4-S9, that returns the entry with `locked` true is treated like the 409: the locked line is shown and focus goes to its wrapper, never to `<body>`
- **AND** the item frame reports its change to the page at once, so that a stored answer the frame has sent or has locked is counted as the lesson button of R9-S1 needs; the page does no read of its own and the frame reports the change

### Requirement: R9 A student starts the lesson again, in Russian, on phones and by keyboard

The lesson page SHALL have a muted "Start the lesson again" button after its last part while at least one stored answer is not locked. It opens a confirmation dialog; confirming sends `DELETE .../lessons/<lessonId>/answers`, then reads the lesson and the answers again; answers of locked items stay. Both restarts (R8, R9) SHALL read in Russian, fit 360 CSS px and work by keyboard. A failed request shows its error in the dialog.

#### Scenario: web-student-content/R9-S1 The lesson button shows only when there is an answer that can be removed
- **GIVEN** a lesson with two answered items, in runs: (a) both unlocked, (b) one unlocked and one locked, (c) both locked, (d) no stored answer, (e) the answers read failed, (f) as (a) after the student removed the first answer by R8-S4 and then the second, (g) as (d) after the student sent one answer (200) and then removed it by R8-S4, and (h) as (b) after a 409 on a send or on a restart locked the unlocked item; at 1280 CSS px and in a second run of (a) at 360 CSS px
- **WHEN** the page is shown
- **THEN** in (a) and (b) one muted word button "Start the lesson again" (Russian «Начать урок заново») stands after the last part, `--space-section` below it, start-aligned at its natural width, with no icon and no other button of the page changed
- **AND** in (c), (d) and (e) the button is not rendered, and in (f) it is there after the first removal and gone after the second, in (g) it is absent at first, there once the answer is sent and gone after the removal, and in (h) it is there at first and gone after the 409, each with no reload
- **AND** an empty lesson (R3-S2) shows no such button

#### Scenario: web-student-content/R9-S2 The dialog says what is kept, and Cancel changes nothing
- **GIVEN** the lesson of R9-S1 (b), in `en`
- **WHEN** the student presses "Start the lesson again", and then presses "Cancel", in a second run Escape, and in a third run the head close button
- **THEN** a modal dialog titled "Start the lesson again?" opens with the text "All your answers in this lesson, the teacher's checks and comments will be removed. Answers of items in homework you sent are kept. This cannot be undone." followed by a second paragraph "Any earlier check of a removed answer will be removed too.", a head close button, a secondary "Cancel" with the first focus, and after it a danger "Start the lesson again"
- **AND** in each run the dialog closes, focus returns to the lesson button and nothing has changed and no request is sent

#### Scenario: web-student-content/R9-S3 A 204 reads the lesson and the answers again
- **GIVEN** the lesson of R9-S1 (b) with an unlocked answered item, a locked answered item, an unanswered item with a typed, unsent text, the dialog open and the `DELETE` held, then answering 204
- **WHEN** the student confirms, and the lesson and answers reads that follow answer
- **THEN** while held the danger button reads "Removing…" (Russian «Удаление…») with `aria-busy="true"`, natively disabled with its width unchanged, "Cancel" and the head close button are natively disabled, the dialog stays open after Escape (twice in Chrome), and exactly one `DELETE .../lessons/<lessonId>/answers` is sent
- **AND** after the 204 the dialog closes, one `GET` of the lesson and one of the answers are sent, the frames are shown again from them: the unlocked item is empty and answerable with its "Answer again" and result gone, the locked item keeps its answer, result block and line, and the typed, unsent text is gone
- **AND** the lesson button is gone when no unlocked answer is left (R9-S1), focus is on the h1, and a page-level status region, always rendered, reads "Your answers are removed." (Russian «Ваши ответы удалены.»)
- **AND** a re-read that fails shows the failure state of R3-S10, with focus on its "Try again"

#### Scenario: web-student-content/R9-S4 A failed delete shows its error in the dialog and keeps focus there
- **GIVEN** the dialog of R9-S2 open, the `DELETE` answering 500, in a second run failing at the network, in a third run answering 404 while the lesson read answers 200, in a fourth run answering 404 while the lesson read answers 404, and in a fifth run answering 404 while the lesson read fails with a server error
- **WHEN** the student confirms
- **THEN** in the first, second and fifth runs the dialog stays open and shows the danger message "The answers could not be removed. Try again." (Russian «Не удалось удалить ответы. Попробуйте ещё раз.») with `role="alert"` below its buttons, with no server text, and focus is on the danger button, which is idle again with its label; nothing behind the dialog has changed, and a second press sends the request again
- **AND** in the third run the dialog closes, the lesson and the answers are read again as "Reload" does (R4-S11), and focus is on the h1
- **AND** in the fourth run the dialog is gone and the page shows the not-available state of R3-S9, with focus on the h1

#### Scenario: web-student-content/R9-S5 Both restarts read in Russian
- **GIVEN** the UI language `ru`, the lesson of R9-S1 (a) with "Colours" titled, and the `DELETE` answering 500 in a second run
- **WHEN** the student opens and confirms the item restart, and then the lesson restart
- **THEN** the buttons read «Ответить заново» (name «Ответить заново: Colours») and «Начать урок заново»; the item dialog reads «Ответить на этот элемент заново?», «Ваш ответ, проверка учителя и комментарий будут удалены. Это нельзя отменить. После этого вы сможете ответить на элемент снова.» with the second paragraph «Прежняя проверка учителя, если она есть, тоже будет удалена.», «Отмена» and «Ответить заново»; the lesson dialog reads «Начать урок заново?», «Все ваши ответы в этом уроке, проверки и комментарии учителя будут удалены. Ответы на элементы из отправленного домашнего задания сохранятся. Это нельзя отменить.» with the second paragraph «Прежняя проверка удаляемого ответа, если она есть, тоже будет удалена.», «Отмена» and «Начать урок заново», each with U+00A0 after «и», «в», «на» and «из»; the busy label reads «Удаление…»
- **AND** the messages read «Ответ удалён. Вы можете ответить снова.», «Ваши ответы удалены.», «Не удалось удалить ответ. Попробуйте ещё раз.» and «Не удалось удалить ответы. Попробуйте ещё раз.», and no text of the restarts is English

#### Scenario: web-student-content/R9-S6 Both restarts fit a phone in both languages
- **GIVEN** the lesson of R9-S1 (a) with an item title of 100 characters and a result, in `en` and in `ru`, at 360 CSS px and 320 CSS px, with the tab bar below
- **WHEN** the page is shown, each dialog is opened, and the dialog error of R8-S5 and R9-S4 is shown
- **THEN** each dialog fits the screen with its text and error wrapping and not clipped, its buttons stacked, "Cancel" first and the danger button after it, `--space-button-gap` apart and not touching the text, and the page has no horizontal scroll
- **AND** "Answer again" and "Start the lesson again" are not hidden by the tab bar when focused (WCAG 2.4.11), the item button wraps its name rather than overflow, and the locked line of R8-S8 wraps in `ru`

#### Scenario: web-student-content/R9-S7 Both restarts work by keyboard
- **GIVEN** the lesson of R9-S1 (a) with a result shown for one gap-fill item, in `en`
- **WHEN** the student tabs through the page, presses Enter on "Answer again", tabs inside the dialog, presses Escape, opens it again and confirms, and later opens the lesson dialog and presses Escape twice with a request held
- **THEN** the order on the page is the back link (wide only), then for the answered item its inputs, its "Send" and its "Answer again", then the next items, and last "Start the lesson again"; no result row, message, live region or locked line is a tab stop
- **AND** in a dialog Tab goes from the head close button to "Cancel" to the danger button and back, focus cannot leave the dialog, and Escape on an idle dialog closes it and returns focus to the button that opened it
- **AND** a failure leaves focus on the danger button, a success of the item restart puts it on that item's "Send" (R8-S4) and a success of the lesson restart on the h1 (R9-S3), never on `<body>`, and a second Escape while the request is held keeps the dialog open
