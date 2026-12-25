# Spec Delta

## ADDED Requirements

### Requirement: R10 A student imports words from a pasted list

The student's dictionary page SHALL offer "Import", a dialog that sends a course and the pasted text unchanged to `POST /api/student/vocabulary/import`. The browser SHALL NOT parse a line: it only counts non-blank lines and UTF-16 units, and blocks a blank text, more than 300 such lines or 60,000 units. The answer SHALL be shown as counts, the rejected lines staying in the dialog with their numbers and reasons. A failed request SHALL keep the text.

#### Scenario: web-vocabulary/R10-S1 The Import button follows Add word
- **GIVEN** a student with native language `ru` whose courses are, in separate runs: one suitable; none; one with no target language; one with target `ru`; a held read; a failed read
- **WHEN** the dictionary page is shown
- **THEN** a quiet button "Import" with the `plus` icon stands after "Practise" and before "Add word", enabled only with a suitable course
- **AND** in the three runs with no suitable course "Import" and "Add word" are natively disabled and both described by the one hint of R2-S1, which is shown once
- **AND** while the read is held or after it failed both are disabled with no hint

#### Scenario: web-vocabulary/R10-S2 The dialog's content, order and first focus
- **GIVEN** a student with native language `ru` with, in separate runs: one suitable course with target `en`; two suitable courses; a course whose target language the client has no example word for; and a success message shown on the page
- **WHEN** the student presses "Import", and in the second run chooses a course
- **THEN** the dialog "Import words" has, in this order, "Course", the pair line, a 10-row text area "Words" with `spellcheck="false"`, the hint, the counter "Lines: 0 of 300. Characters: 0 of 60,000.", "Cancel" and "Import", with focus on "Course", and the page's success message is gone
- **AND** the only course is preselected, and with two "Choose a course…" is chosen, with no pair line and no example until one is chosen
- **AND** the pair line reads "English – Russian" and the hint "One word per line: word — translation, with a dash that has a space on each side, or a tab.", followed by the example "apple — яблоко" with `lang="en"` on "apple" and `lang="ru"` on "яблоко"
- **AND** with the unknown target language there is the hint and no example

#### Scenario: web-vocabulary/R10-S3 The counter counts as the backend does
- **GIVEN** the open dialog
- **WHEN** the student enters, in separate runs: a text of spaces, tabs and blank lines only; "apple - яблоко", a blank line and a line of U+00A0; a text pasted with CRLF breaks; a line holding only U+0085 and a line holding only U+FEFF; a line with one emoji
- **THEN** the counter counts only lines with a character that is not Unicode White_Space (U+0085 is white space, U+FEFF is not) and all UTF-16 units of the field, breaks included, an emoji as 2
- **AND** a CRLF text counts as the same text with LF breaks, and "Import" is disabled for the blank text only

#### Scenario: web-vocabulary/R10-S4 Over a limit the counter is an error and Import is disabled
- **GIVEN** the open dialog
- **WHEN** the student enters 300 non-blank lines and then 301, and in a second run 60,000 characters and then 60,001, and then more, then removes the excess and then goes over again
- **THEN** at 300 lines and at 60,000 characters "Import" is enabled and the counter is a muted line
- **AND** at 301 or 60,001 the counter is the field's error, with the same figures and "Import fewer lines at once.", the text area has `aria-invalid="true"` and is described by it, and "Import" is disabled
- **AND** the dialog's over-limit status region, separate from the banner's, gets that text once, when the limit is crossed, and not again while the text stays over it
- **AND** back within the limits the error is gone, "Import" is enabled and that region is emptied, so the second crossing gets the text again

#### Scenario: web-vocabulary/R10-S5 The text is sent as pasted and once
- **GIVEN** the dialog with a text that has leading and trailing spaces, tabs, blank lines and lines with and without a dash, and the response held
- **WHEN** the student presses "Import" twice and Escape
- **THEN** exactly one `POST /api/student/vocabulary/import` is sent with exactly `courseId` and `text`, `text` equal to the field's value, unchanged
- **AND** "Import" reads "Importing…", disabled with `aria-busy="true"`, "Course", the text area, "Cancel" and the close button are disabled, and the dialog stays open

#### Scenario: web-vocabulary/R10-S6 Nothing rejected closes the dialog and shows page 1
- **GIVEN** the page on `?q=a&page=2`, and the dialog with two good lines
- **WHEN** the answer is 200 with 2 added, nothing skipped and nothing rejected
- **THEN** the dialog closes, focus is on "Import" and a status message reads "2 words added. You can find the new words under “Other words”."
- **AND** the URL is replaced with `?q=a`, one list request is sent with `q=a` and `page=0`, no "Page 1 of" text is announced, and the message is still shown after it answers

#### Scenario: web-vocabulary/R10-S7 Zero counts and plural forms
- **GIVEN** the UI in `en` and in `ru`, and answers with (added, skipped, rejected) counts (0, 3, 0), (1, 0, 1), (0, 2, 2), (5, 1, 5) and (21, 0, 21), one per run
- **WHEN** the answer arrives
- **THEN** (0, 3, 0) closes the dialog with the page message "0 words added, 3 already in your dictionary." (Russian «Добавлено 0 слов, 3 уже в словаре.») and no "Other words" sentence
- **AND** the other runs show in the dialog, in `en`: "1 word added, 1 line not imported.", "0 words added, 2 already in your dictionary, 2 lines not imported.", "5 words added, 1 already in your dictionary, 5 lines not imported." and "21 words added, 21 lines not imported."
- **AND** in `ru`: «Добавлено 1 слово, 1 строка не импортирована.», «Добавлено 0 слов, 2 уже в словаре, 2 строки не импортированы.», «Добавлено 5 слов, 1 уже в словаре, 5 строк не импортировано.» and «Добавлено 21 слово, 21 строка не импортирована.»

#### Scenario: web-vocabulary/R10-S8 A partial result keeps only the rejected lines
- **GIVEN** the text "apple - яблоко", a blank line, "pear -груша", a blank line, "plum - слива", "  fig - "
- **WHEN** the answer is 200 with 2 added and lines 3 and 6 rejected
- **THEN** the dialog stays, a neutral status banner above the text area reads "2 words added, 2 lines not imported.", and the text area holds exactly "pear -груша" and "  fig - " with `aria-invalid="true"`
- **AND** under the counter a list has one item per rejected line, in order, each one string of number, reason and quoted line: "Line 3: … “pear -груша”" and "Line 6: … “  fig - ”"
- **AND** focus is on the text area, which is described by the banner and the list, the list of words is read again for the same view, and the page shows no message

#### Scenario: web-vocabulary/R10-S9 Each reason is said in plain words
- **GIVEN** answers that reject lines as (`field`, `code`): (`line`, `INVALID_FORMAT`), (`text`, `REQUIRED`), (`translation`, `REQUIRED`), (`text`, `TOO_LONG`), (`translation`, `TOO_LONG`) and (`translation`, `SOMETHING_NEW`), in `en` and in `ru`
- **WHEN** the result is shown
- **THEN** the reasons read, in order: "No tab and no dash with spaces around it.", "The word is missing.", "The translation is missing.", "The word is longer than 200 characters.", "The translation is longer than 500 characters." and "This line could not be imported."
- **AND** in `ru`: «Нет табуляции или тире с пробелами вокруг.», «Нет слова.», «Нет перевода.», «Слово длиннее 200 символов.», «Перевод длиннее 500 символов.» and «Эту строку не удалось импортировать.»

#### Scenario: web-vocabulary/R10-S10 Fixing the lines and importing again
- **GIVEN** a first import that added 2, skipped 1 and rejected 2 lines
- **WHEN** the student edits the lines and presses "Import", the answer adds 1 and rejects the second of the two lines, and after one more fix the answer adds 1, skips 1 and rejects nothing
- **THEN** while the text is edited the banner and the list stay, and each submit removes them
- **AND** each request sends the text of the field, and the second result numbers its rejected line "Line 2", as in the text just sent
- **AND** then the dialog closes and the page message reads "4 words added, 2 already in your dictionary. You can find the new words under “Other words”."

#### Scenario: web-vocabulary/R10-S11 Closing after a partial result
- **GIVEN** a partial result
- **WHEN** the student presses Escape, "Cancel" or the close button, in separate runs
- **THEN** the dialog closes with no question and no request, focus is on "Import" and the page shows the words as read after the import and no message
- **AND** a reopened dialog has an empty text area, a zero counter, no banner and no list

#### Scenario: web-vocabulary/R10-S12 The course gives no translation
- **GIVEN** the filled dialog, and courses read again with, in separate runs: the chosen course still suitable, only another suitable course, no suitable course, and a failure
- **WHEN** the backend answers 409 `TRANSLATION_NOT_APPLICABLE`
- **THEN** the courses are read again, the dialog and the text stay and an alert above the buttons reads "Nothing was added. Words cannot be added for this course. It needs a target language other than the native language."
- **AND** a course still offered stays chosen with focus on "Import", and one no longer offered is cleared with focus on "Course"
- **AND** with no suitable course "Import" is removed, focus is on "Cancel", and "Cancel" closes the dialog with focus on the search field
- **AND** when the read fails the courses and the choice are as before, no second alert is shown and focus is on "Import"

#### Scenario: web-vocabulary/R10-S13 The words would take the dictionary over its limit
- **GIVEN** the filled dialog
- **WHEN** the backend answers 409 `VOCABULARY_LIMIT_REACHED`
- **THEN** an alert above the buttons reads "Nothing was added: these words would take the dictionary over its limit. Import fewer lines or delete words.", the text and the choice stay, focus is on "Import" and no course read is sent

#### Scenario: web-vocabulary/R10-S14 A refused field is marked by its code
- **GIVEN** the filled dialog, in separate runs: a 400 on `text` with `TOO_LONG`, with `INVALID_FORMAT` and with `REQUIRED`; and two suitable courses with none chosen and a 400 on `courseId` with `REQUIRED`
- **WHEN** the student presses "Import"
- **THEN** in the last run the request has no `courseId`, and "Course" shows "Choose a course." and has focus
- **AND** `TOO_LONG` shows the counter with "Import fewer lines at once." as the field's error, and the other two codes show under the text area "This value is not valid. Check it." and "Fill this in.", each with focus on the text area
- **AND** after `TOO_LONG` "Import" stays enabled, and editing the text brings back the muted counter unless the browser's own count is over a limit, as in R10-S4
- **AND** the field has `aria-invalid="true"` with the message as its description, there is no form-level alert, the text stays, and editing the field removes its error

#### Scenario: web-vocabulary/R10-S15 The course is no longer available
- **GIVEN** the filled dialog, and courses read again with, in separate runs: another suitable course, no suitable course, and a failure
- **WHEN** the backend answers 404
- **THEN** the courses are read again, the text stays, the course choice is cleared and an alert reads "This course is no longer available."
- **AND** with another course the select offers it and "Course" has focus
- **AND** with no suitable course "Import" is removed, focus is on "Cancel", and "Cancel" closes the dialog with focus on the search field
- **AND** when the read fails the select offers the courses as before and focus is on "Course"

#### Scenario: web-vocabulary/R10-S16 A failed request offers Try again
- **GIVEN** the filled dialog, in separate runs: a network error, a 500, a 403 `CSRF_INVALID` and a 200 that is not a report
- **WHEN** the student presses "Import"
- **THEN** the translated error alert of the failure (generic for the network error and the bad 200, the server error text for the others) stands above the buttons, the text and the choice stay and focus is on the primary button
- **AND** after the network error and the 500 that button reads "Try again", also after the text is edited, and pressing it sends the request again, reading "Importing…" meanwhile
- **AND** after the 403 and the bad 200 it reads "Import"
- **AND** no list read follows any of these failures
- **AND** after the bad 200, pressing "Import" again sends the request again, and its valid report reads the list

#### Scenario: web-vocabulary/R10-S17 The list is slow or fails to load after an import
- **GIVEN** an import with nothing rejected, over a list with rows on page 1, over page 2 and over an empty dictionary, and a partial one over a list with rows, with the list request that follows held
- **WHEN** the 200 arrives, and the held request then fails
- **THEN** while it is held the success message or the dialog's result is shown, rows already there stay, and with no row "Loading…" is shown and no empty text
- **AND** after the failure the alert "Your dictionary could not be loaded." with "Try again" is shown, with the rows where the view did not change, no empty text and no "Loading…"
- **AND** the message and the dialog's result stay

#### Scenario: web-vocabulary/R10-S18 An idle dialog is dismissed without a question
- **GIVEN** the dialog with typed text, with no request sent, and in a second run after a failed request
- **WHEN** the student presses Escape, "Cancel" or the close button, in separate runs
- **THEN** the dialog closes with no "Discard changes?" question and no further request, focus is on "Import", and a reopened dialog is empty and its primary reads "Import"

#### Scenario: web-vocabulary/R10-S19 The import reads in Russian
- **GIVEN** the UI language is `ru`, a suitable course with target `en` and a student with native language `ru`
- **WHEN** the student opens the dialog, enters "apple - яблоко", then goes over the limit, comes back, gets a network error, then 409 `TRANSLATION_NOT_APPLICABLE` with the course still suitable, then 409 `VOCABULARY_LIMIT_REACHED`, and then a success
- **THEN** the page button reads «Импортировать», the dialog «Импорт слов», «Курс», «Английский – Русский», «Слова», «По одному слову в строке: слово — перевод. Тире с пробелами вокруг или табуляция.», «Отмена» and «Импортировать», and the counter «Строк: 1 из 300. Символов: 14 из 60 000.»
- **AND** over the limit the error ends «Импортируйте меньше строк за раз.», the busy button reads «Импорт…», and after the network error «Повторить попытку»
- **AND** the 409 pair alert reads «Ничего не добавлено. Для этого курса нельзя добавлять слова: изучаемый язык должен отличаться от родного.»
- **AND** the limit alert reads «Ничего не добавлено: с этими словами словарь превысил бы лимит. Импортируйте меньше строк или удалите слова.» and the success message «Добавлено 1 слово. Ищите в разделе «Другие слова».»

### Requirement: R11 A teacher imports words, on any screen and by keyboard

The teacher's page of a student's dictionary SHALL offer the import of R10 over the student's teacher endpoint and courses, with texts that name the student. "Import" SHALL be disabled when "Add word" is, and a student that is not the teacher's SHALL get the not-found page. Below 64rem the import dialog SHALL fill the screen. The dialog SHALL be labelled and described, announce its results and work by keyboard.

#### Scenario: web-vocabulary/R11-S1 The teacher's Import button follows Add word
- **GIVEN** a teacher's page of a student, in separate runs: with a suitable course; with no course; of a deactivated student with courses; with the courses read held; with it failed
- **WHEN** the page is shown
- **THEN** "Import" stands before "Add word", enabled only in the first run
- **AND** with no course both are described by the one teacher hint of R5-S2, and for the deactivated student by the one hint of R5-S5, each shown once

#### Scenario: web-vocabulary/R11-S2 A teacher imports words for a student
- **GIVEN** "Anna Smith" with native language `ru` and a course with target `en`, in the UI `en` and in a second run `ru`
- **WHEN** the teacher opens "Import", pastes two good lines and presses "Import", and 2 words are added, none skipped
- **THEN** the courses offered are those of the student's courses read, the pair line reads "English – Russian" and the example is as in R10-S2
- **AND** one `POST /api/teacher/students/{studentId}/vocabulary/import` is sent with exactly `courseId` and `text`, the dialog closes, focus is on "Import" and the list is read again
- **AND** the message reads "2 words added to Anna Smith's dictionary. You can find the new words under “Other words”." (Russian «Словарь ученика: Анна Иванова. Добавлено 2 слова. Ищите в разделе «Другие слова».» for that student)

#### Scenario: web-vocabulary/R11-S3 The teacher's partial result and limit
- **GIVEN** the teacher's filled dialog for "Anna Smith", in `en` and `ru`
- **WHEN** the answer adds 1, skips 1 and rejects 1 line, and the next one is 409 `VOCABULARY_LIMIT_REACHED`
- **THEN** the banner reads "1 word added to Anna Smith's dictionary, 1 already there, 1 line not imported." (Russian «Словарь ученика: Анна Иванова. Добавлено 1 слово, 1 уже в словаре, 1 строка не импортирована.» for that student)
- **AND** then the alert reads "Nothing was added: these words would take the student's dictionary over its limit. Import fewer lines or delete words." (Russian «Ничего не добавлено: с этими словами словарь ученика превысил бы лимит. Импортируйте меньше строк или удалите слова.»)

#### Scenario: web-vocabulary/R11-S4 A refusal reads the student and the courses again
- **GIVEN** the teacher's filled dialog, in separate runs: a 404 and a re-read with an active student and another course; a 404 and a re-read with a deactivated student; a 409 `TRANSLATION_NOT_APPLICABLE` and a re-read with a deactivated student
- **WHEN** the refusal arrives
- **THEN** the student and the courses are read again and the text stays
- **AND** in the first run the choice is cleared with "This course is no longer available." and focus on "Course"
- **AND** in the others the dialog's alert reads "This student's account is deactivated, so words cannot be added.", "Import" is removed, focus is on "Cancel", closing focuses the search field, and the page shows the disabled "Import" with that hint

#### Scenario: web-vocabulary/R11-S5 An import that finds the student gone
- **GIVEN** the teacher's filled dialog, and the student removed elsewhere
- **WHEN** the import answers 404 and the re-read answers 404
- **THEN** the dialog is gone and the standard not-found page is shown with focus on its h1

#### Scenario: web-vocabulary/R11-S6 The dialog fills a phone screen
- **GIVEN** both dictionary pages in `en` and `ru`, an answer that rejects 30 lines, one of them 500 characters with no space
- **WHEN** the page, the filled dialog and then its partial result are shown 360 CSS px wide, and the dialog again at 1280 CSS px
- **THEN** the header buttons wrap where they do not fit one row, none leaving the screen, and at 360 the dialog fills the width and height of the screen, scrolls inside itself, and "Cancel" and "Import" are stacked, full width and reachable
- **AND** the long line wraps in the text area and in the list, nothing is truncated and there is no horizontal scroll
- **AND** at 1280 the dialog is centred at the width of the other dialogs, and at 360 the add dialog is not full screen

#### Scenario: web-vocabulary/R11-S7 The dialog is named, announced and used by keyboard
- **GIVEN** a dictionary page at 1280, and two answers in turn with the same counts and one rejected line
- **WHEN** the person opens "Import" with Enter, moves with Tab and Shift+Tab while the text area is empty, types a line, moves with Tab again, presses Enter in the text area, and imports twice by keyboard
- **THEN** the dialog is named "Import words", and the text area is named "Words" and described by the hint and the counter
- **AND** Shift+Tab from "Course" reaches the close button; with the text area empty Tab goes from "Course" to the text area and ends on "Cancel", and with a line in it Tab goes from "Course" to the text area, "Cancel" and "Import"
- **AND** Enter in the text area adds a line and sends nothing
- **AND** the banner's status region is in the dialog before the first answer, is empty while each request runs and gets the counts of each answer, also when they repeat

## MODIFIED Requirements

### Requirement: R3 A student edits and deletes words

Each entry, also a teacher-added one, SHALL have "Edit" and "Delete". Edit is a dialog for the word, translation and sentence, with course, lesson and languages read-only, sending only the changed fields with `PATCH /api/student/vocabulary/{id}`. Delete SHALL ask for confirmation first. An entry that is gone (404) SHALL be reported and the list read again. One success or gone message SHALL show at a time, until the view changes or a dialog opens. Focus SHALL never fall to the body.

#### Scenario: web-vocabulary/R3-S1 The row buttons name their word and work by keyboard
- **GIVEN** a suitable course and 21 entries with "apple" and "Ёлка" on page 1, with the UI in `en`, and in a second run in `ru`
- **WHEN** the student moves through the page with Tab
- **THEN** the order is "Practise", "Import", "Add word", the search field, the top pager, then "Edit" and "Delete" of each row in list order, then the bottom pager
- **AND** the row buttons have the visible words "Edit" and "Delete" and the names "Edit: apple" and "Delete: apple" (Russian «Изменить: apple», «Удалить: apple»), with the `pencil` and `trash` icons, and no danger colour

#### Scenario: web-vocabulary/R3-S2 The edit dialog shows what can and cannot change
- **GIVEN** an entry with a sentence, a course and a lesson, and in a second run one with all three null
- **WHEN** the student presses its "Edit"
- **THEN** the dialog "Edit word" has the fields "Word or phrase", "Translation" and "Sentence with the word (optional)" with the entry's texts, their `lang` as in R1-S6, and focus on the word
- **AND** above them are the read-only lines "Course: <title>", "Lesson: <title>" and "Languages: English – Russian", with no field for them, and in the second run only the languages line

#### Scenario: web-vocabulary/R3-S3 Saving sends only the changed fields
- **GIVEN** the edit dialog of an entry with a sentence, in separate runs: the translation changed, the sentence cleared, nothing changed
- **WHEN** the student presses "Save"
- **THEN** the `PATCH` body is exactly `{"translation": "<new>"}`, exactly `{"context": ""}`, and exactly `{}`

#### Scenario: web-vocabulary/R3-S4 A saved entry is updated in place
- **GIVEN** the edit dialog with a changed word that no longer matches the search `q`, the response held, and in a second run a response whose `course` and `lesson` are null for an entry that had both
- **WHEN** the student presses "Save" twice and the 200 then arrives
- **THEN** one `PATCH` is sent, "Save" is disabled and reads "Saving…", and the dialog stays
- **AND** then it closes, the row in the same place shows the answer's word, translation and sentence, the list is not read again, focus is on that row's "Edit" and a status message reads "“<word>” saved."
- **AND** the rest of the row and the group headings stay as loaded, also in the second run, so no group is split

#### Scenario: web-vocabulary/R3-S5 A refused edit keeps the dialog
- **GIVEN** the edit dialog with changed texts
- **WHEN** the backend answers, in separate runs, 400 with `text` `REQUIRED`, 409 `DUPLICATE_ENTRY`, a network error and a 500
- **THEN** the 400 marks the word field with its message and focuses it
- **AND** the 409 shows "This word is already in the dictionary." above the buttons, and the last two the translated error alert of the failure (generic for the network error, the server error text for the 500), each of the three with focus on "Save"
- **AND** in each the dialog and the typed texts stay and the row is unchanged

#### Scenario: web-vocabulary/R3-S6 Delete asks first
- **GIVEN** the entry "apple"
- **WHEN** the student presses its "Delete", and then "Keep word" or Escape
- **THEN** the dialog "Delete “apple”?" is described by "The word is removed from your dictionary. This cannot be undone.", with "Keep word" first and focused and then the danger button "Delete word"
- **AND** keeping closes it with no request and focus on that row's "Delete"

#### Scenario: web-vocabulary/R3-S7 A confirmed delete removes the word and moves focus
- **GIVEN** the delete dialog of an entry, with the response held, in separate runs: a row with a next row, the last row with a previous row, the only row, and the only row with "Add word" disabled
- **WHEN** the student presses "Delete word" twice and the 204 arrives
- **THEN** one `DELETE` is sent and meanwhile the button is disabled and reads "Deleting…"
- **AND** then the dialog closes, the row is gone, the list is read again, a status message reads "“apple” deleted."
- **AND** focus is, by run, on the next row's "Edit", the previous row's "Edit", "Add word", and the search field

#### Scenario: web-vocabulary/R3-S8 Deleting the last row of the last page
- **GIVEN** 21 entries and page 2 with its one row
- **WHEN** the student deletes it
- **THEN** the URL is replaced with page 1, its rows are shown and no empty text, the "deleted" message stays, and focus is on "Add word", not on `<body>`

#### Scenario: web-vocabulary/R3-S9 A failed delete keeps the word
- **GIVEN** the delete dialog
- **WHEN** the request fails with a network error or a 500
- **THEN** the translated error alert stands below the buttons, the dialog stays open and the row stays

#### Scenario: web-vocabulary/R3-S10 Saving a word that is gone
- **GIVEN** the edit dialog of an entry that was deleted elsewhere, with a next row in the list
- **WHEN** the backend answers 404 to "Save"
- **THEN** the dialog closes, the row is gone, a danger banner reads "This word no longer exists.", the list is read again and focus is on the next row's "Edit"

#### Scenario: web-vocabulary/R3-S11 Deleting a word that is gone
- **GIVEN** the delete dialog of an entry that was deleted elsewhere, with a next row in the list
- **WHEN** the backend answers 404 to "Delete word"
- **THEN** the outcome is that of R3-S10

#### Scenario: web-vocabulary/R3-S12 A teacher's word can be edited and deleted
- **GIVEN** an entry with `addedBy` "TEACHER"
- **WHEN** the student edits its translation and then deletes it
- **THEN** the `PATCH` and the `DELETE` are sent as for the student's own entry, and after the edit the row keeps the badge

#### Scenario: web-vocabulary/R3-S13 The edit and delete dialogs read in Russian
- **GIVEN** the UI language is `ru`
- **WHEN** the student edits and saves a word, and then deletes it
- **THEN** the dialogs read «Изменение слова», «Курс: <title>», «Урок: <title>», «Языки: Английский – Русский», «Сохранить», «Удалить «apple»?», «Слово будет удалено из словаря. Отменить это нельзя.», «Оставить слово» and «Удалить слово»
- **AND** the messages read «Сохранено: «apple».» and «Удалено: «apple».»

#### Scenario: web-vocabulary/R3-S14 Add, edit and delete against the real backend
- **GIVEN** (Playwright against the real backend) a logged-in student with native language `en` and an assigned course with target language `ru`, and an empty dictionary
- **WHEN** the student adds "Ёлка" / "fir tree", edits the translation to "spruce", reloads the page, and deletes the word
- **THEN** after each step the list shows what was done: the word under "Other words", then "spruce" also after the reload, then the empty text

#### Scenario: web-vocabulary/R3-S15 A removed row is gone while the list loads
- **GIVEN** a delete answered 204, a "Save" answered 404 and a "Delete word" answered 404, in separate runs, with the list request that follows held, each for a row among others and for the only row of the list
- **WHEN** the answer to the write arrives
- **THEN** the row is dropped at once and the message of R3-S7 or R3-S10 is shown
- **AND** while the list request is held the other rows stay, and with no row left "Loading…" is shown and no empty or no-match text

#### Scenario: web-vocabulary/R3-S16 The list fails to load after a removal
- **GIVEN** the runs of R3-S15
- **WHEN** the held list request fails
- **THEN** the remaining rows and the last count stay, with the alert "Your dictionary could not be loaded." and "Try again" under the header, and with no row left there is only the alert, with no empty text and no "Loading…"
- **AND** the "deleted" or gone message stays, and a successful "Try again" shows the list as received

#### Scenario: web-vocabulary/R3-S17 One message, until the view changes or a dialog opens
- **GIVEN** more than 20 entries and a success message, and in a second run the gone banner, after a search and a page change that Back and Forward can restore
- **WHEN** the student, in separate runs, searches, presses "Next page", goes Back, goes Forward, and opens the add, edit and delete dialogs
- **THEN** in each the message is gone
- **AND** after a later write only that write's message is shown

### Requirement: R5 A teacher adds, edits and deletes a student's words

The page of R4 SHALL offer "Add word" with the dialog and checks of R2, over the student's teacher endpoints and courses, and "Edit" and "Delete" on each entry as in R3, with the teacher's texts where they differ. "Add word" SHALL be disabled, with a described hint, when no course is offered or the student is deactivated. A 404 for the student SHALL show the not-found page. Focus SHALL never fall to the body.

#### Scenario: web-vocabulary/R5-S1 The controls by keyboard
- **GIVEN** a suitable course and 21 entries with "apple" on page 1, at 64rem and wider
- **WHEN** the teacher moves through the page with Tab
- **THEN** the order is "Back: Students", "Import", "Add word", the search field, the top pager, "Edit" and "Delete" of each row in list order, then the bottom pager
- **AND** the row buttons are named "Edit: apple" and "Delete: apple", with the `pencil` and `trash` icons and no danger colour

#### Scenario: web-vocabulary/R5-S2 Without a suitable course the button is disabled with a hint
- **GIVEN** an active student whose courses read answers an empty list, in `en` and in `ru`
- **WHEN** the page is shown
- **THEN** "Add word" is natively disabled and described by the visible hint "To add a word, this student needs one of your courses with a target language other than their native language." (Russian «Чтобы добавить слово, ученику нужен ваш курс, изучаемый язык которого отличается от родного языка ученика.»)
- **AND** the list, search, "Edit" and "Delete" work

#### Scenario: web-vocabulary/R5-S3 The courses or the student fail to load
- **GIVEN** the courses read fails, and in a second run the student read, while the list loads
- **WHEN** the teacher presses "Try again" under "The student's courses could not be loaded."
- **THEN** before the press there is one such alert, "Add word" is disabled with no hint and the list is shown
- **AND** the press reads both the student and the courses again, and success with a course removes the alert, enables "Add word" and focuses it, unless the teacher moved focus
- **AND** in the second run, loaded directly, the h1 is "Dictionary" before the press and "Dictionary for Anna Smith" after a successful one
- **AND** success with no course shows the hint of R5-S2 and focuses the search field, and a failure keeps the alert and the button

#### Scenario: web-vocabulary/R5-S4 Both reads of the page fail
- **GIVEN** the list request and the courses read both fail
- **WHEN** the teacher presses each "Try again" in turn, in separate runs, answered with success
- **THEN** the alerts "The dictionary could not be loaded." and "The student's courses could not be loaded." stand in this order, and each button re-sends only its own reads and leaves the other alert

#### Scenario: web-vocabulary/R5-S5 A deactivated student gets no new word
- **GIVEN** a deactivated student, in one run with suitable courses and in another with none, in `en` and `ru`
- **WHEN** the page is shown, and the teacher edits and deletes a word
- **THEN** "Add word" is disabled and described by the hint "This student's account is deactivated, so words cannot be added." (Russian «Учётная запись ученика деактивирована, поэтому добавлять слова нельзя.») and by no other hint
- **AND** the edit and the delete work as for an active student

#### Scenario: web-vocabulary/R5-S6 The add dialog
- **GIVEN** a student with native language `ru` and suitable courses, one in one run and two in another
- **WHEN** the teacher presses "Add word"
- **THEN** the dialog "Add a word" has "Course", "Word or phrase", "Translation (Russian)" («Перевод (Русский)»), "Sentence with the word (optional)", "Cancel" and "Add", with focus on "Course"
- **AND** the only course is preselected, and with two "Choose a course…" is chosen
- **AND** the word and sentence have the chosen course's target `lang`, the translation `lang="ru"`, the two one-line fields `autocomplete="off"` and no text field has `maxLength`

#### Scenario: web-vocabulary/R5-S7 Adding sends the texts as typed and names the student
- **GIVEN** the page on `?q=a&page=2`, the dialog filled with a course, "  apple ", "яблоко" and a sentence, and the response held
- **WHEN** the teacher presses "Add" twice and Escape, and 201 then arrives
- **THEN** one `POST /api/teacher/students/{studentId}/vocabulary` is sent with exactly `courseId`, `text`, `translation` and `context` as typed, "Add" reads "Adding…", disabled with `aria-busy="true"`, "Cancel" is disabled and the dialog stays
- **AND** then it closes, focus is on "Add word", the status message reads "“  apple ” added to Anna Smith's dictionary. You can find it under “Other words”." (Russian «Слово «  apple » добавлено в словарь ученика: Анна Иванова. Ищите в разделе «Другие слова».» for that student), the list is read again and `q` and `page` are kept

#### Scenario: web-vocabulary/R5-S8 Field errors and failures keep the dialog
- **GIVEN** the add dialog, in separate runs with no course and empty fields, too long texts, a network error and a 500
- **WHEN** the teacher presses "Add"
- **THEN** a 400 puts each message under its field with `aria-invalid="true"`, "Choose a course." for a missing course, focus on the topmost and no form-level message, and editing a field removes its error only
- **AND** a network error or a 500 shows the translated error alert above the buttons with focus on "Add", which sends again
- **AND** in each the texts and the choice stay

#### Scenario: web-vocabulary/R5-S9 A duplicate says what the teacher cannot see
- **GIVEN** the filled add dialog, and in a second run the edit dialog, in `en` and `ru`
- **WHEN** the backend answers 409 `DUPLICATE_ENTRY`
- **THEN** an alert above the buttons reads "This student already has this word. If you don't see it in the list, it may belong to a course you don't teach." (Russian «У ученика уже есть это слово. Если его нет в списке, возможно, оно относится к курсу, который ведёте не вы.»)
- **AND** the dialog and texts stay, the row is unchanged and focus is on "Add" or "Save"

#### Scenario: web-vocabulary/R5-S10 A full dictionary
- **GIVEN** the filled add dialog, in `en` and `ru`
- **WHEN** the backend answers 409 `VOCABULARY_LIMIT_REACHED`
- **THEN** the alert reads "The student's dictionary is full. Words need to be deleted before new ones can be added." (Russian «Словарь ученика заполнен. Чтобы добавить новые слова, нужно сначала удалить часть старых.»), the texts stay and focus is on "Add"

#### Scenario: web-vocabulary/R5-S11 The course gives no translation
- **GIVEN** the filled dialog, and courses read again with the chosen course still offered, only another one, none, or a failure, in separate runs
- **WHEN** the backend answers 409 `TRANSLATION_NOT_APPLICABLE`
- **THEN** the student and courses are read again, the dialog and texts stay and the alert reads "Words cannot be added for this course. It needs a target language other than the native language."
- **AND** a course still offered stays chosen with focus on "Add", one no longer offered is cleared with focus on "Course"
- **AND** with none "Add" is removed, focus is on "Cancel" and closing focuses the search field, and after a failed read the choices are as before with focus on "Add"
- **AND** in a run where the student, native `ru` at first, is read again as native `en`, the page's language line says English, the dialog's label is "Translation (English)" and the translation has `lang="en"`

#### Scenario: web-vocabulary/R5-S12 The course is no longer available
- **GIVEN** the filled dialog for an active student, and courses read again with another course, none, or a failure, in separate runs
- **WHEN** the backend answers 404 to "Add"
- **THEN** the student and courses are read again, the texts stay, the course choice is cleared and the alert reads "This course is no longer available."
- **AND** with another course "Course" has focus, with none "Add" is removed and "Cancel" has focus, and after a failed read the courses are as before with focus on "Course"

#### Scenario: web-vocabulary/R5-S13 The student was deactivated while the dialog was open
- **GIVEN** the filled dialog, and a re-read that answers the student as deactivated, in separate runs after a 404 and after a 409 `TRANSLATION_NOT_APPLICABLE`
- **WHEN** the refusal arrives
- **THEN** no course is offered, "Add" is removed, the dialog's alert reads "This student's account is deactivated, so words cannot be added.", and focus is on "Cancel"
- **AND** closing the dialog focuses the search field, and the page shows the disabled "Add word" with the hint of R5-S5

#### Scenario: web-vocabulary/R5-S14 An add that finds the student gone
- **GIVEN** the filled dialog, and the student removed elsewhere
- **WHEN** "Add" answers 404 and the re-read of the student or the courses answers 404
- **THEN** the dialog is gone and the standard not-found page is shown with focus on its h1

#### Scenario: web-vocabulary/R5-S15 An idle dialog is dismissed
- **GIVEN** the add dialog with typed texts
- **WHEN** the teacher presses Escape, "Cancel" or the close button, in separate runs
- **THEN** it closes without a question or request, focus is on "Add word" and a reopened dialog is empty

#### Scenario: web-vocabulary/R5-S16 The list is slow or fails after an add
- **GIVEN** a list with rows, and in a second run an empty one, with the list request after the add held and then failing
- **WHEN** 201 arrives and the held request then fails
- **THEN** the success message stays and the empty text is never shown
- **AND** while the request is held, with rows they stay and no "Loading…" is shown, and with none "Loading…" is shown
- **AND** after the failure the alert "The dictionary could not be loaded." with "Try again" is shown, with the rows where there were some, and no "Loading…"

#### Scenario: web-vocabulary/R5-S17 Editing a word
- **GIVEN** the edit dialog of an entry added by the student, with course and lesson, its translation changed, the sentence cleared or nothing changed, in separate runs
- **WHEN** the teacher presses "Save"
- **THEN** the dialog "Edit word" had the read-only course, lesson and languages lines and focus on the word, and one `PATCH /api/teacher/students/{studentId}/vocabulary/{id}` is sent with only the changed fields, `{}` when none, "Save" reading "Saving…"
- **AND** then the row in the same place shows the answer's texts with its badge and group unchanged, the list is not read again, focus is on its "Edit" and the message reads "“<word>” saved."

#### Scenario: web-vocabulary/R5-S18 A refused edit keeps the dialog
- **GIVEN** the edit dialog with changed texts
- **WHEN** the backend answers 400 on `text`, a network error or a 500
- **THEN** the 400 marks and focuses the word field, the others show the translated error alert with focus on "Save", and in each the typed texts stay and the row is unchanged

#### Scenario: web-vocabulary/R5-S19 Delete asks first
- **GIVEN** the entry "apple", in `en` and `ru`
- **WHEN** the teacher presses its "Delete", then "Keep word" or Escape
- **THEN** the dialog "Delete “apple”?" is described by "The word is removed from the student's dictionary. This cannot be undone." (Russian «Слово будет удалено из словаря ученика. Отменить это нельзя.»), with "Keep word" first and focused and then "Delete word"
- **AND** keeping sends no request and returns focus to "Delete"

#### Scenario: web-vocabulary/R5-S20 A confirmed delete moves focus
- **GIVEN** the delete dialog with the response held, in separate runs for a row with a next row, a last row with a previous one, the only row, the only row of a deactivated student and the only row of the last page of 21
- **WHEN** the teacher presses "Delete word" twice and 204 arrives
- **THEN** one `DELETE /api/teacher/students/{studentId}/vocabulary/{id}` is sent, the button reading "Deleting…", the row is gone, the list is read again and the message reads "“apple” deleted."
- **AND** focus is, by run, on the next row's "Edit", the previous row's "Edit", "Add word", the search field, and on the previous page's "Add word"

#### Scenario: web-vocabulary/R5-S21 A failed delete keeps the word
- **GIVEN** the delete dialog
- **WHEN** the request fails with a network error or a 500
- **THEN** the translated error alert stands below the buttons, the dialog and the row stay

#### Scenario: web-vocabulary/R5-S22 A word that is gone
- **GIVEN** a word deleted elsewhere, for "Save" and for "Delete word", with a next row
- **WHEN** the backend answers 404
- **THEN** the dialog closes, the row is dropped, a danger banner reads "This word no longer exists.", the list is read again and focus is on the next row's "Edit"

#### Scenario: web-vocabulary/R5-S23 An edit or delete that finds the student gone
- **GIVEN** the edit dialog, and in a second run the delete dialog, of a student removed elsewhere
- **WHEN** the write answers 404 and the list read that follows answers 404
- **THEN** the standard not-found page is shown with focus on its h1, with no retry

#### Scenario: web-vocabulary/R5-S24 One message at a time
- **GIVEN** a success message, and in a second run the gone banner
- **WHEN** the teacher searches, changes the page, goes Back or Forward, or opens a dialog
- **THEN** the message is gone, and after a later write only its message is shown

#### Scenario: web-vocabulary/R5-S25 The dialogs read in Russian
- **GIVEN** the UI language is `ru`
- **WHEN** the teacher adds, edits, saves and deletes a word
- **THEN** the dialogs and messages read «Новое слово», «Курс», «Добавить», «Изменение слова», «Сохранить», «Удалить «apple»?», «Оставить слово», «Удалить слово», «Сохранено: «apple».» and «Удалено: «apple».»

#### Scenario: web-vocabulary/R5-S26 The dialogs fit a phone screen
- **GIVEN** a student with a long name and a word of 200 characters, in `en` and `ru`, 360 CSS px wide
- **WHEN** the add, edit and delete dialogs and the duplicate alert are shown
- **THEN** every text wraps, every button can be reached and there is no horizontal scroll

#### Scenario: web-vocabulary/R5-S27 Add, edit and delete against the real backend
- **GIVEN** (Playwright against the real backend) a teacher and their student with native language `en` with an assigned course with target language `ru` and an empty dictionary
- **WHEN** the teacher opens "Dictionary" from the students page, adds "Ёлка" / "fir tree", edits the translation to "spruce", reloads, and deletes the word
- **THEN** after each step the list shows what was done, with the badge "Added by you", then "spruce" also after the reload, then the empty text
